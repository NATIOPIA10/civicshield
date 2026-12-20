import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  getSession,
  getStaffReport,
  listProviderTasks,
  listProviderWorkers,
  listStaffReports,
  staffAction,
  createProviderTask,
} from "../api/client";
import RichLocationPanel from "../components/RichLocationPanel";
import {
  computeIssueProgress,
  getWorkerActiveIssueMap,
  listOrgWorkerCompletionReports,
  submitWorkerReportToAdmin,
  type ProviderWorkerReport,
} from "../provider/services/providerWorkflow";
import {
  CATEGORIES,
  CategoryId,
  Report,
  STATUS_LABEL,
  StaffAction,
  Status,
  WorkerTask,
  WorkerTaskPriority,
  WorkerWithStats,
} from "../types";
import { useOrganizations } from "../useOrganizations";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";

/** Plain-language guidance: what should this person do with the report right now? */
function nextStep(t: TFunction<"staff">, status: Status, admin: boolean, org: string): { title: string; text: string; waiting?: boolean } {
  if (admin) {
    switch (status) {
      case "submitted": return { title: t("Next: review this report"), text: t("Read the details, then click Start review.") };
      case "under_review": return { title: t("Next: decide what to do"), text: t("Check that the category is right (you can change it below), then assign it to the responsible organization, or mark it incomplete or duplicate.") };
      case "assigned": return { title: t("Waiting for the provider"), text: t("Waiting for {{org}} to start work.", { org }), waiting: true };
      case "in_progress": return { title: t("Waiting for the provider"), text: t("{{org}} is working on this report. You can review it once they submit the resolution.", { org }), waiting: true };
      case "returned": return { title: t("Waiting for the provider"), text: t("Returned to {{org}} for correction. Waiting for a new resolution.", { org }), waiting: true };
      case "resolution_submitted": return { title: t("Next: check the evidence"), text: t("Read the resolution and look at the repair photo. Approve to close the report, or return it with what must be corrected.") };
      case "closed": return { title: t("Finished"), text: t("This report is closed. The citizen can now rate the result."), waiting: true };
      case "incomplete": return { title: t("Finished"), text: t("This report was marked incomplete. No further steps."), waiting: true };
      case "duplicate": return { title: t("Finished"), text: t("This report was marked as a duplicate. No further steps."), waiting: true };
    }
  }
  switch (status) {
    case "assigned": return { title: t("Next: assign a field worker"), text: t("Assign a worker below to handle this issue. Once the worker submits the solved issue report, approve it to send to City Administration.") };
    case "in_progress": return { title: t("Next: review worker submission"), text: t("The assigned field worker must submit the solved issue report. Review and approve it below before sending to City Administration.") };
    case "returned": return { title: t("Next: assign or request revision"), text: t("City Administration returned this report for correction. Assign your worker to fix and resubmit, then approve the updated report to send to City Administration.") };
    case "resolution_submitted": return { title: t("Waiting for the administrator"), text: t("Your approved worker report has been sent to City Administration for final review."), waiting: true };
    default: return { title: t("Finished"), text: t("No further steps for this report."), waiting: true };
  }
}

export default function StaffReport() {
  const { t } = useTranslation("staff");
  const { id = "" } = useParams();
  const session = getSession();
  const [r, setR] = useState<Report | null | undefined>(undefined);
  const [msg, setMsg] = useState("");
  const [orgId, setOrgId] = useState("");
  const [summary, setSummary] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const { orgs, orgName } = useOrganizations();
  const [hidePhoto, setHidePhoto] = useState(false);
  const [hideLocation, setHideLocation] = useState(false);
  const [hideDescription, setHideDescription] = useState(true);
  const [hideArea, setHideArea] = useState(true);
  const [hideEvidence, setHideEvidence] = useState(false);
  const [category, setCategory] = useState<CategoryId>("electricity");
  const [categoryReason, setCategoryReason] = useState("");
  const [reorg, setReorg] = useState("");
  const [reassignReason, setReassignReason] = useState("");

  // Provider worker dispatch & completion report integration
  const [orgWorkers, setOrgWorkers] = useState<WorkerWithStats[]>([]);
  const [allOrgTasks, setAllOrgTasks] = useState<WorkerTask[]>([]);
  const [allOrgReports, setAllOrgReports] = useState<Report[]>([]);
  const [allOrgWorkerReports, setAllOrgWorkerReports] = useState<ProviderWorkerReport[]>([]);
  const [linkedTasks, setLinkedTasks] = useState<WorkerTask[]>([]);
  const [linkedWorkerReports, setLinkedWorkerReports] = useState<ProviderWorkerReport[]>([]);
  const [selectedWorkerId, setSelectedWorkerId] = useState("");
  const [assignPriority, setAssignPriority] = useState<WorkerTaskPriority>("medium");
  const [assignDue, setAssignDue] = useState("");
  const [assignNote, setAssignNote] = useState("");
  const [assignStatusMsg, setAssignStatusMsg] = useState("");
  const [selectedApprovedWrId, setSelectedApprovedWrId] = useState("");
  const [sendingToAdmin, setSendingToAdmin] = useState(false);

  const loadProviderExtras = useCallback(async () => {
    if (!session || session.role !== "provider") return;
    const [wList, tList, wrList, rList] = await Promise.all([
      listProviderWorkers(session, { status: "active" }),
      listProviderTasks(session),
      listOrgWorkerCompletionReports(session),
      listStaffReports(session),
    ]);
    setOrgWorkers(wList);
    setAllOrgTasks(tList);
    setAllOrgReports(rList);
    setAllOrgWorkerReports(wrList);
    const busyMap = getWorkerActiveIssueMap(tList, rList, wrList);
    const firstFree = wList.find((w) => !busyMap.has(w.id));
    setSelectedWorkerId((prev) =>
      prev && wList.some((w) => w.id === prev && !busyMap.has(w.id))
        ? prev
        : firstFree?.id ?? ""
    );
    setLinkedTasks(tList.filter((item) => item.reportRef === id));
    const matchingWrs = wrList.filter((item) => item.reportRef === id);
    setLinkedWorkerReports(matchingWrs);
    const firstApproved = matchingWrs.find((item) => item.status === "approved");
    setSelectedApprovedWrId((prev) =>
      prev && matchingWrs.some((item) => item.id === prev && item.status === "approved")
        ? prev
        : firstApproved?.id ?? ""
    );
  }, [id, session]);

  useEffect(() => { if (session) getStaffReport(session, id).then(setR); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void loadProviderExtras(); }, [loadProviderExtras]);
  useEffect(() => {
    if (r) {
      setHidePhoto(Boolean(r.hidePhoto));
      setHideLocation(Boolean(r.hideLocation));
      setHideDescription(r.hideDescription !== false);
      setHideArea(r.hideArea !== false);
      setHideEvidence(r.hideEvidence !== false);
      setCategory(r.category);
      setReorg("");
    }
  }, [r]);

  const run = useCallback(async (a: StaffAction) => {
    if (!session) return;
    const res = await staffAction(session, id, a);
    if (typeof res === "string") return setMsg(t(res));
    setMsg("");
    setSummary("");
    setReason("");
    setNote("");
    setCategoryReason("");
    setReassignReason("");
    setR({ ...res });
  }, [session, id, t]);

  const handleAssignToWorker = async (e: FormEvent) => {
    e.preventDefault();
    if (!session || !r || !selectedWorkerId) return;
    setAssignStatusMsg("");
    const chosenWorker = orgWorkers.find((w) => w.id === selectedWorkerId);
    const res = await createProviderTask(session, {
      title: `Resolve ${r.id}: ${r.area}`,
      description: assignNote.trim() || r.description,
      reportRef: r.id,
      area: r.area,
      lat: r.lat,
      lng: r.lng,
      category: r.category,
      shift: chosenWorker?.shift,
      assignedToId: selectedWorkerId,
      priority: assignPriority,
      dueDate: assignDue ? new Date(assignDue).toISOString() : null,
    });
    if (typeof res === "string") {
      setAssignStatusMsg(res);
      return;
    }
    setAssignNote("");
    setAssignStatusMsg(`Assigned task to ${res.assignedToName} (${r.area}).`);
    const refreshed = await getStaffReport(session, id);
    if (refreshed) setR(refreshed);
    await loadProviderExtras();
  };

  const handleSendApprovedToAdmin = async () => {
    if (!session || !r) return;
    const approvedWr = linkedWorkerReports.find(
      (wr) => wr.id === selectedApprovedWrId && wr.status === "approved"
    );
    if (!approvedWr) {
      setMsg("Approve a worker completion report before sending to City Administration.");
      return;
    }
    setSendingToAdmin(true);
    setMsg("");
    const res = await submitWorkerReportToAdmin(session, r.id, approvedWr, summary || undefined);
    setSendingToAdmin(false);
    if (!res.ok) {
      setMsg(res.error);
      return;
    }
    setSummary("");
    setR({ ...res.report });
    await loadProviderExtras();
  };

  if (!session) return <p>{t("Please")} <Link className="link" to="/staff">{t("sign in")}</Link> {t("first.")}</p>;
  if (session.role === "worker") {
    return <p>{t("This page is not available for workers.")} <Link className="link" to="/staff/worker">{t("Go to my dashboard")}</Link></p>;
  }
  if (r === undefined) return <p className="text-muted">{t("Loading...")}</p>;
  if (r === null) return <p>{t("Report not found, or it is not assigned to your organization.")} <Link className="link" to="/staff">{t("Back to list")}</Link></p>;

  const admin = session.role === "admin";
  const btn = "btn btn-secondary";
  const solid = "btn btn-primary";
  const box = "input mt-1";
  // Tell the person why there is no button for them yet, instead of leaving the panel looking empty.
  const org = t(orgName(r.orgId) ?? "the service provider");
  const step = nextStep(t, r.status, admin, org);
  const categoryLabel = (id: CategoryId) => t(CATEGORIES.find((c) => c.id === id)?.label ?? id);
  const canEditCategory = admin && ["submitted", "under_review"].includes(r.status);
  const canReassign = admin && ["assigned", "in_progress", "returned"].includes(r.status);
  const canEditRouting = canEditCategory || canReassign;
  const reportedAs = r.originalCategory && r.originalCategory !== r.category ? r.originalCategory : null;
  const currentOrg = orgs.find((o) => o.id === r.orgId);
  const mismatch = currentOrg && currentOrg.category !== r.category
    ? t("{{organization}} handles {{currentCategory}}, but this report is in {{reportCategory}}. Move it to an organization that handles {{reportCategory}}.", { organization: t(currentOrg.name), currentCategory: categoryLabel(currentOrg.category), reportCategory: categoryLabel(r.category) })
    : "";
  const otherOrgs = orgs.filter((o) => o.id !== r.orgId && o.category === r.category);
  const willUnassign = Boolean(currentOrg && category !== r.category && currentOrg.category !== category);
  const matching = orgs.filter((o) => o.category === r.category);

  return (
    <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <section>
        <Link to="/staff" className="link text-sm">{t("Back to list")}</Link>
        <p className="mt-4 font-mono text-sm text-muted">{r.id}</p>
        <h1 className="text-3xl font-bold tracking-tight">{t(STATUS_LABEL[r.status])}</h1>
        <p className="mt-1 text-sm text-muted">
          {categoryLabel(r.category)} - {r.area}
          {reportedAs && <span className="ml-3 font-medium text-signal">{t("Reporter chose {{category}}", { category: categoryLabel(reportedAs) })}</span>}
        </p>
        <dl className="mt-5 grid gap-3 rounded-xl border border-line bg-paper/60 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Report ID")}</dt>
            <dd className="mt-0.5 font-mono font-semibold">{r.id}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Category")}</dt>
            <dd className="mt-0.5 font-semibold">{categoryLabel(r.category)}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Status")}</dt>
            <dd className="mt-0.5 font-semibold">{t(STATUS_LABEL[r.status])}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Submitted")}</dt>
            <dd className="mt-0.5">{new Date(r.createdAt).toLocaleString()}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Area")}</dt>
            <dd className="mt-0.5">{r.area}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Assigned to")}</dt>
            <dd className="mt-0.5">{orgName(r.orgId) ? t(orgName(r.orgId)!) : t("Not assigned")}</dd>
          </div>
        </dl>

        <section className="mt-6">
          <h2 className="font-semibold">{t("Description")}</h2>
          <p className="mt-1.5 max-w-prose whitespace-pre-wrap">{r.description}</p>
        </section>

        {r.photoData ? (
          <figure className="mt-4">
            <img src={r.photoData} alt={t("Photo from the citizen")} className="max-h-80 rounded-xl border border-line object-contain" />
            <figcaption className="mt-1.5 text-sm text-muted">{t("Citizen photo")}{r.photoName ? `: ${r.photoName}` : ""}{r.hidePhoto ? ` - ${t("hidden from the public page")}` : ""}</figcaption>
          </figure>
        ) : (
          r.photoName && <p className="mt-2 text-sm text-muted">{t("Citizen photo: {{name}}", { name: r.photoName })}</p>
        )}

        <section className="card mt-6 rounded-2xl p-5 sm:p-6" aria-labelledby="loc-heading">
          <RichLocationPanel
            area={r.area}
            lat={r.lat}
            lng={r.lng}
            heading={t("Location")}
            mapLabel={t("Map showing where {{id}} was reported", { id: r.id })}
            title={r.id}
            subtitle={`${categoryLabel(r.category)} · ${t(STATUS_LABEL[r.status])}`}
            visibilityNote={r.hideLocation ? t("Hidden from the public page") : undefined}
          />
        </section>
        <p className="mt-4 text-sm">{t("Assigned to: {{organization}}", { organization: orgName(r.orgId) ? t(orgName(r.orgId)!) : t("Not assigned") })}</p>

        {r.resolution && (
          <div className="mt-6 card p-4">
            <h2 className="font-semibold">{t("Resolution from provider")}</h2>
            <p className="mt-1">{r.resolution.summary}</p>
            {r.resolution.evidenceData ? (
              <figure className="mt-3">
                <img src={r.resolution.evidenceData} alt={t("Evidence photo from the provider")} className="max-h-72 rounded-lg border border-line object-contain" />
                <figcaption className="mt-1 text-sm text-muted">{t("Evidence")}{r.resolution.evidenceName ? `: ${r.resolution.evidenceName}` : ""}{r.hideEvidence ? ` - ${t("hidden from the public page")}` : ""}</figcaption>
              </figure>
            ) : (
              r.resolution.evidenceName && <p className="mt-1 text-sm text-muted">{t("Evidence: {{name}}", { name: r.resolution.evidenceName })}</p>
            )}
          </div>
        )}

        <h2 className="mt-8 font-semibold">{t("History")}</h2>
        <ol className="mt-2 divide-y divide-line border-y border-line text-sm">
          {r.history.map((h, i) => (
            <li key={i} className="flex justify-between py-2"><span>{t(STATUS_LABEL[h.status])}</span><span className="text-muted">{new Date(h.at).toLocaleString()}</span></li>
          ))}
        </ol>

        <h2 className="mt-8 font-semibold">{t("Internal notes")}</h2>
        <p className="text-sm text-muted">{t("Never shown to citizens.")}</p>
        <ul className="mt-2 grid gap-2">
          {(r.notes ?? []).length === 0 && <li className="text-sm text-muted">{t("No notes yet.")}</li>}
          {(r.notes ?? []).map((n, i) => (
            <li key={i} className="rounded-lg border border-line bg-surface p-3 text-sm"><p>{t(n.text)}</p><p className="mt-1 text-muted">{n.by}, {new Date(n.at).toLocaleString()}</p></li>
          ))}
        </ul>
      </section>

      <aside className="h-fit card p-6">
        <h2 className="text-lg font-semibold">{t("Actions")}</h2>
        {msg && <p role="alert" className="mt-2 text-sm text-alert">{msg}</p>}
        <div className="mt-4 grid gap-4">
          <div className={`rounded-lg p-4 ${step.waiting ? "bg-paper" : "bg-civic-soft"}`}>
            <p className={`text-sm font-semibold ${step.waiting ? "text-ink" : "text-civic-dark"}`}>{step.title}</p>
            <p className="mt-1 text-sm">{step.text}</p>
          </div>
          {admin && r.status === "submitted" && <button className={solid} onClick={() => run({ type: "start_review" })}>{t("Start review")}</button>}

          {admin && r.status === "under_review" && (
            <>
              <div>
                <label htmlFor="org" className="text-sm font-medium">{t("Assign to organization")}</label>
                <select id="org" value={orgId} onChange={(e) => setOrgId(e.target.value)} className={box} disabled={matching.length === 0}>
                  <option value="">{t("Choose...")}</option>
                  {matching.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                </select>
                {matching.length === 0 ? (
                  <p className="mt-2 text-xs font-medium text-signal">
                    {t("No organization handles {{category}} yet.", { category: categoryLabel(r.category) })} <Link to="/staff/organizations" className="link">{t("Add one under Organizations")}</Link>.
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-muted">{t("Only organizations that handle {{category}} are listed. To use a different one, change the category first.", { category: categoryLabel(r.category) })}</p>
                )}
                <button className={`${solid} mt-2`} disabled={matching.length === 0} onClick={() => run({ type: "assign", orgId })}>{t("Assign report")}</button>
              </div>
              <div>
                <label htmlFor="status-reason" className="text-sm font-medium">{t("Reason for incomplete or duplicate")}</label>
                <textarea
                  id="status-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className={box}
                  rows={3}
                  placeholder={t("Explain the decision so it is recorded in the audit log.")}
                />
              </div>
              <div className="flex gap-2">
                <button className={btn} disabled={!reason.trim()} onClick={() => run({ type: "mark_incomplete", reason: reason.trim() })}>{t("Mark incomplete")}</button>
                <button className={btn} disabled={!reason.trim()} onClick={() => run({ type: "mark_duplicate", reason: reason.trim() })}>{t("Mark duplicate")}</button>
              </div>
            </>
          )}

          {!admin && ["assigned", "in_progress", "returned"].includes(r.status) && (() => {
            const primaryTask = linkedTasks[0];
            const issueProgress = computeIssueProgress(r, primaryTask, linkedWorkerReports);
            const busyMap = getWorkerActiveIssueMap(allOrgTasks, allOrgReports, allOrgWorkerReports);
            const freeWorkers = orgWorkers.filter((w) => !busyMap.has(w.id));
            return (
            <>
              <div className="rounded-xl border border-line bg-paper p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Issue Progress · Step {issueProgress.step}/{issueProgress.totalSteps}
                  </p>
                  <span className={`pill ${issueProgress.badgeClass}`}>{issueProgress.label}</span>
                </div>
                <div className="mt-2.5 flex items-center gap-3">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-line">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${issueProgress.barClass}`}
                      style={{ width: `${issueProgress.percent}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold text-ink">{issueProgress.percent}%</span>
                </div>
                <p className="mt-1.5 text-xs text-muted">{issueProgress.sublabel}</p>
              </div>

              <fieldset className="border-t border-line pt-4">
                <legend className="text-sm font-semibold">1. Assign to field worker (1-to-1)</legend>
                <p className="mt-1 text-xs text-muted">
                  Each issue can only be assigned to one worker, and each worker handles one active issue at a time.
                </p>

                {primaryTask ? (
                  <div className="mt-3 rounded-xl border border-civic/30 bg-civic-soft/30 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-ink">
                          {primaryTask.assignedToName}
                          {primaryTask.assignedToUsername ? ` (@${primaryTask.assignedToUsername})` : ""}
                        </p>
                        <p className="mt-0.5 text-muted">
                          Assigned {new Date(primaryTask.createdAt).toLocaleDateString()} · Locked 1-to-1
                        </p>
                      </div>
                      <span className={`pill ${issueProgress.badgeClass}`}>
                        {issueProgress.fieldPercent}% field work
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-line">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${issueProgress.barClass}`}
                        style={{ width: `${issueProgress.fieldPercent}%` }}
                      />
                    </div>
                    {primaryTask.progressNote && (
                      <p className="mt-2 text-ink">
                        <span className="font-semibold text-muted">Latest worker note: </span>
                        {primaryTask.progressNote}
                      </p>
                    )}
                    <p className="mt-2 font-medium text-muted">
                      This issue is already assigned to {primaryTask.assignedToName} and cannot be assigned to another worker.
                    </p>
                  </div>
                ) : orgWorkers.length === 0 ? (
                  <p className="mt-3 text-xs text-muted">
                    No active workers yet.{" "}
                    <Link to="/staff/provider/workers" className="link">
                      Add a worker
                    </Link>
                  </p>
                ) : freeWorkers.length === 0 ? (
                  <p className="mt-3 rounded-lg border border-signal/30 bg-signal-soft/50 p-3 text-xs text-signal">
                    All active workers are currently assigned to an open issue (1-to-1). Wait for a worker&apos;s report to be approved before assigning a new issue.
                  </p>
                ) : (
                  <form onSubmit={handleAssignToWorker} className="mt-3 space-y-2.5">
                    <div>
                      <label htmlFor="sr-worker" className="block text-xs font-semibold">
                        Field worker
                      </label>
                      <select
                        id="sr-worker"
                        value={selectedWorkerId}
                        onChange={(e) => setSelectedWorkerId(e.target.value)}
                        className={box}
                      >
                        <option value="">Choose an available worker...</option>
                        {orgWorkers.map((w) => {
                          const busyTask = busyMap.get(w.id);
                          return (
                            <option key={w.id} value={w.id} disabled={Boolean(busyTask)}>
                              {w.name} · {(w.availability ?? "on_duty").replace("_", " ")}
                              {w.kebele ? ` · ${w.kebele}` : ""}
                              {busyTask ? ` (Busy · ${busyTask.reportRef})` : " (Available)"}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="sr-prio" className="block text-xs font-semibold">
                          Priority
                        </label>
                        <select
                          id="sr-prio"
                          value={assignPriority}
                          onChange={(e) => setAssignPriority(e.target.value as WorkerTaskPriority)}
                          className={box}
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                          <option value="urgent">Urgent</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="sr-due" className="block text-xs font-semibold">
                          Due date
                        </label>
                        <input
                          id="sr-due"
                          type="date"
                          value={assignDue}
                          onChange={(e) => setAssignDue(e.target.value)}
                          className={box}
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="sr-note" className="block text-xs font-semibold">
                        Worker instructions (optional)
                      </label>
                      <input
                        id="sr-note"
                        value={assignNote}
                        onChange={(e) => setAssignNote(e.target.value)}
                        placeholder="Specific repair instructions..."
                        className={box}
                      />
                    </div>
                    {assignStatusMsg && (
                      <p role="status" className="text-xs font-medium text-civic">
                        {assignStatusMsg}
                      </p>
                    )}
                    <button type="submit" disabled={!selectedWorkerId} className={`${btn} w-full`}>
                      Assign to worker
                    </button>
                  </form>
                )}
              </fieldset>

              <fieldset className="border-t border-line pt-4">
                <legend className="text-sm font-semibold">2. Worker solved issue reports</legend>
                {linkedWorkerReports.length === 0 ? (
                  <p className="mt-2 rounded-lg border border-line bg-paper p-3 text-xs text-muted">
                    {linkedTasks.length === 0
                      ? "Assign a field worker first. Only field workers can submit the solved issue report."
                      : "Waiting for the assigned field worker to complete the work and submit the solved issue report."}
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {linkedWorkerReports.map((wr) => (
                      <li
                        key={wr.id}
                        className="rounded-lg border border-line bg-paper p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-ink">
                            <span className="font-mono">{wr.id}</span> · {wr.workerName}
                          </span>
                          <span
                            className={`pill ${
                              wr.status === "approved"
                                ? "bg-civic-soft text-civic-dark"
                                : wr.status === "revision_requested"
                                  ? "bg-alert-soft text-alert"
                                  : "bg-signal-soft text-signal"
                            }`}
                          >
                            {wr.status.replace("_", " ")}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-muted">{wr.summary}</p>
                        <Link
                          to={`/staff/provider/worker-reports/${wr.id}`}
                          className="link mt-2 inline-block font-semibold"
                        >
                          {wr.status === "approved" ? "View approved report" : "Review & approve"}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </fieldset>

              <fieldset className="border-t border-line pt-4">
                <legend className="text-sm font-semibold">3. Send approved report to City Administration</legend>
                {(() => {
                  const approvedReports = linkedWorkerReports.filter((wr) => wr.status === "approved");
                  if (approvedReports.length === 0) {
                    return (
                      <p className="mt-2 rounded-lg border border-line bg-paper p-3 text-xs text-muted">
                        Locked until a field worker submits the solved issue report and you approve it.
                      </p>
                    );
                  }
                  const chosen =
                    approvedReports.find((wr) => wr.id === selectedApprovedWrId) ?? approvedReports[0];
                  return (
                    <div className="mt-3 space-y-3">
                      {approvedReports.length > 1 && (
                        <div>
                          <label htmlFor="sr-approved-wr" className="block text-xs font-semibold">
                            Approved worker report
                          </label>
                          <select
                            id="sr-approved-wr"
                            value={chosen.id}
                            onChange={(e) => setSelectedApprovedWrId(e.target.value)}
                            className={box}
                          >
                            {approvedReports.map((wr) => (
                              <option key={wr.id} value={wr.id}>
                                {wr.id} · {wr.workerName}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div className="rounded-lg border border-civic/30 bg-civic-soft/40 p-3 text-xs">
                        <p className="font-semibold text-civic-dark">
                          Approved submission: {chosen.id} ({chosen.workerName})
                        </p>
                        <p className="mt-1 text-ink">{chosen.summary}</p>
                        {chosen.images[0] && (
                          <p className="mt-1 text-muted">Evidence photo: {chosen.images[0].name}</p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="sum" className="block text-xs font-semibold">
                          Optional cover note for City Administration
                        </label>
                        <textarea
                          id="sum"
                          rows={2}
                          value={summary}
                          onChange={(e) => setSummary(e.target.value)}
                          placeholder="Leave blank to send the approved worker summary as-is."
                          className={box}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={sendingToAdmin}
                        onClick={() => void handleSendApprovedToAdmin()}
                        className={`${solid} w-full`}
                      >
                        {sendingToAdmin ? "Sending..." : "Approve & send to City Administration"}
                      </button>
                    </div>
                  );
                })()}
              </fieldset>
            </>
            );
          })()}

          {admin && r.status === "resolution_submitted" && (
            <div>
              <button className={solid} onClick={() => run({ type: "approve" })}>{t("Approve and close")}</button>
              <label htmlFor="ret" className="mt-4 block text-sm font-medium">{t("Or return for correction")}</label>
              <textarea id="ret" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("What must be corrected?")} className={box} />
              <button className={`${btn} mt-2`} onClick={() => run({ type: "return", reason })}>{t("Return to provider")}</button>
            </div>
          )}


          {canEditRouting && (
            <fieldset className="border-t border-line pt-4">
              <legend className="text-sm font-medium">
                {canEditCategory ? t("Category and organization") : t("Organization reassignment")}
              </legend>
              <p className="mt-1 text-xs text-muted">
                {canEditCategory
                  ? t("Fix the category if the citizen chose the wrong one before assigning. Each change is recorded in the internal notes.")
                  : t("Category is locked after a report is assigned to an organization.")}
              </p>
              {canEditCategory && (
                <>
                  {reportedAs && (
                    <div className="mt-3 rounded-lg bg-paper p-3 text-sm">
                      <p>{t("The reporter chose {{category}}.", { category: categoryLabel(reportedAs) })}</p>
                      <button
                        type="button"
                        className="link mt-1 text-sm"
                        onClick={() => run({ type: "change_category", category: reportedAs, reason: "Restored the category chosen by the reporter." })}
                      >
                        {t("Restore the reporter's choice")}
                      </button>
                    </div>
                  )}
                  <label htmlFor="route-cat" className="mt-3 block text-sm font-medium">{t("Category")}</label>
                  <select id="route-cat" value={category} onChange={(e) => setCategory(e.target.value as CategoryId)} className={box}>
                    {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(c.label)}</option>)}
                  </select>
                  {category !== r.category && (
                    <>
                      <label htmlFor="route-reason" className="mt-3 block text-sm font-medium">{t("Why is the category changing?")}</label>
                      <input id="route-reason" value={categoryReason} onChange={(e) => setCategoryReason(e.target.value)} placeholder={t("For example: pipe burst, not an electrical fault")} className={box} />
                      <p className="mt-1 text-xs text-muted">{t("The reason is saved in the internal notes. The citizen is told only that the category was updated.")}</p>
                      {willUnassign && (
                        <p className="mt-2 rounded-lg bg-signal-soft p-3 text-xs font-medium text-signal">
                          {t("This report is assigned to {{organization}}, which does not handle {{category}}. Saving takes it back to review so you can assign an organization that does.", {
                            organization: t(currentOrg?.name ?? ""), category: categoryLabel(category),
                          })}
                        </p>
                      )}
                    </>
                  )}
                  <button className={`${btn} mt-2`} disabled={category === r.category} onClick={() => run({ type: "change_category", category, reason: categoryReason })}>{t("Save category")}</button>
                </>
              )}
              {mismatch && <p className="mt-2 text-xs font-medium text-signal">{mismatch}</p>}
              {canReassign && (
                <>
                  <label htmlFor="route-org" className="mt-4 block text-sm font-medium">{t("Move to another organization")}</label>
                  <select id="route-org" value={reorg} onChange={(e) => setReorg(e.target.value)} className={box}>
                    <option value="">{t("Choose...")}</option>
                    {otherOrgs.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                  </select>
                  <p className="mt-1 text-xs text-muted">
                    {otherOrgs.length === 0
                      ? t("No other organization handles {{category}}. Add one under Organizations.", { category: categoryLabel(r.category) })
                      : t("Only organizations that handle {{category}} are listed. The report goes back to Assigned, and the new organization must start the work.", { category: categoryLabel(r.category) })}
                  </p>
                  {otherOrgs.length > 0 && (
                    <>
                      <label htmlFor="reassign-reason" className="mt-3 block text-sm font-medium">{t("Why is this report being reassigned?")}</label>
                      <textarea
                        id="reassign-reason"
                        rows={3}
                        value={reassignReason}
                        onChange={(e) => setReassignReason(e.target.value)}
                        placeholder={t("Explain why this report is being moved to another organization")}
                        className={box}
                      />
                      <p className="mt-1 text-xs text-muted">
                        {t("This message is sent to the previous organization and its assigned worker.")}
                      </p>
                    </>
                  )}
                  <button
                    className={`${btn} mt-2`}
                    disabled={!reorg || reassignReason.trim().length < 5}
                    onClick={() => run({ type: "reassign", orgId: reorg, reason: reassignReason.trim() })}
                  >
                    {t("Reassign report")}
                  </button>
                </>
              )}
            </fieldset>
          )}

          {admin && (
            <fieldset className="border-t border-line pt-4">
              <legend className="text-sm font-medium">{t("Public visibility")}</legend>
              <p className="mt-1 text-xs text-muted">
                {t("Descriptions, location details, photos, exact map pins, and repair evidence are private by default. After privacy review, uncheck only the items approved for public display.")}
              </p>
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={hideDescription} onChange={(e) => setHideDescription(e.target.checked)} />
                {t("Hide description from the public page")}
              </label>
              <label className="mt-2 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={hideArea} onChange={(e) => setHideArea(e.target.checked)} />
                {t("Hide location description from the public page")}
              </label>
              {r.photoData && (
                <img
                  src={r.photoData}
                  alt={t("Thumbnail of the citizen photo")}
                  className={`mt-3 h-24 w-24 rounded-lg border border-line object-cover ${hidePhoto ? "opacity-40" : ""}`}
                />
              )}
              {(r.photoName || r.photoData) && (
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={hidePhoto} onChange={(e) => setHidePhoto(e.target.checked)} />
                  {t("Hide photo from the public page")}
                </label>
              )}
              {r.lat !== undefined && (
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={hideLocation} onChange={(e) => setHideLocation(e.target.checked)} />
                  {t("Hide location from the public page")}
                </label>
              )}
              {(r.resolution?.evidenceName || r.resolution?.evidenceData) && (
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={hideEvidence} onChange={(e) => setHideEvidence(e.target.checked)} />
                  {t("Hide repair photo from the public page")}
                </label>
              )}
              <button className={`${btn} mt-3`} onClick={() => run({ type: "set_visibility", hidePhoto, hideLocation, hideDescription, hideArea, hideEvidence })}>{t("Save visibility")}</button>
            </fieldset>
          )}

          <div className="border-t border-line pt-4">
            <label htmlFor="note" className="text-sm font-medium">{t("Add internal note")}</label>
            <textarea id="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={box} />
            <button className={`${btn} mt-2`} onClick={() => run({ type: "note", text: note })}>{t("Save note")}</button>
          </div>
        </div>
      </aside>
    </div>
  );
}
