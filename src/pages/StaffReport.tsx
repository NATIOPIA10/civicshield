import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getSession, getStaffReport, isMockApi, staffAction } from "../api/client";
import PhotoUpload, { PhotoValue } from "../components/PhotoUpload";
import SpotMap from "../components/SpotMap";
import { directionsLink, mapLink } from "../mapLinks";
import { CATEGORIES, CategoryId, Report, STATUS_LABEL, StaffAction, Status } from "../types";
import { useOrganizations } from "../useOrganizations";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { sessionPortalPath } from "../portalRoutes";

/** Plain-language guidance: what should this person do with the report right now? */
function nextStep(t: TFunction<"staff">, status: Status, admin: boolean, org: string): { title: string; text: string; waiting?: boolean } {
  if (admin) {
    switch (status) {
      case "submitted": return { title: t("Next: review this report"), text: t("Read the details, then click Start review.") };
      case "under_review": return { title: t("Next: assess this report"), text: t("Confirm the category and validity. Accept it, request clarification, reject it with a reason, or link a duplicate.") };
      case "needs_clarification": return { title: t("Waiting for citizen clarification"), text: t("The citizen can respond using their secure tracking credentials."), waiting: true };
      case "accepted": return { title: t("Next: plan the work"), text: t("Assign the accepted report to the responsible organization and set its priority and deadline.") };
      case "work_planning": return { title: t("Waiting for the provider"), text: t("The provider must acknowledge the assignment and start the work."), waiting: true };
      case "assigned": return { title: t("Waiting for the provider"), text: t("Waiting for {{org}} to start work.", { org }), waiting: true };
      case "in_progress": return { title: t("Waiting for the provider"), text: t("{{org}} is working on this report. You can review it once they submit the resolution.", { org }), waiting: true };
      case "pending_inspection": return { title: t("Next: inspect the submitted work"), text: t("Review the provider's report and evidence. Approve the resolution or request further evidence.") };
      case "more_evidence_required": return { title: t("Waiting for the provider"), text: t("The provider must address the review feedback and submit updated evidence."), waiting: true };
      case "reopened": return { title: t("Next: plan the reopened work"), text: t("Assign the reopened issue to a service provider.") };
      case "returned": return { title: t("Waiting for the provider"), text: t("Returned to {{org}} for correction. Waiting for a new resolution.", { org }), waiting: true };
      case "resolution_submitted": return { title: t("Next: check the evidence"), text: t("Read the resolution and look at the repair photo. Approve to close the report, or return it with what must be corrected.") };
      case "resolved": return { title: t("Finished"), text: t("This report is resolved. It can be reopened if the reported issue remains."), waiting: true };
      case "rejected": return { title: t("Finished"), text: t("This report was rejected with a recorded reason."), waiting: true };
      case "duplicate_linked": return { title: t("Finished"), text: t("This report is linked to an existing report."), waiting: true };
      case "withdrawn": return { title: t("Finished"), text: t("The citizen withdrew this report."), waiting: true };
      case "closed": return { title: t("Finished"), text: t("This report is closed. The citizen can now rate the result."), waiting: true };
      case "incomplete": return { title: t("Finished"), text: t("This report was marked incomplete. No further steps."), waiting: true };
      case "duplicate": return { title: t("Finished"), text: t("This report was marked as a duplicate. No further steps."), waiting: true };
    }
  }
  switch (status) {
    case "assigned":
    case "work_planning": return { title: t("Next: acknowledge and start work"), text: t("Acknowledge this assignment, then start work when your team begins.") };
    case "in_progress": return { title: t("Next: finish and report"), text: t("Do the repair, then describe what you did and add a photo of the finished work.") };
    case "more_evidence_required": return { title: t("Next: correct and send again"), text: t("Read the review notes, address the request, then submit updated evidence.") };
    case "returned": return { title: t("Next: correct and send again"), text: t("The administrator asked for a correction. Read the internal notes, fix it, then submit again.") };
    case "pending_inspection": return { title: t("Waiting for the administrator"), text: t("Waiting for the administrator to inspect your submitted evidence."), waiting: true };
    case "resolution_submitted": return { title: t("Waiting for the administrator"), text: t("Waiting for the administrator to review your resolution."), waiting: true };
    default: return { title: t("Finished"), text: t("No further steps for this report."), waiting: true };
  }
}

export default function StaffReport() {
  const { t } = useTranslation("staff");
  const { id = "" } = useParams();
  const session = getSession();
  const portalHome = session ? sessionPortalPath(session) : "/staff";
  const [r, setR] = useState<Report | null | undefined>(undefined);
  const [loadError, setLoadError] = useState("");
  const [msg, setMsg] = useState("");
  const [orgId, setOrgId] = useState("");
  const [summary, setSummary] = useState("");
  const [progressText, setProgressText] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [reason, setReason] = useState("");
  const [duplicateOf, setDuplicateOf] = useState("");
  const [workDescription, setWorkDescription] = useState("");
  const [priority, setPriority] = useState("normal");
  const [deadline, setDeadline] = useState("");
  const [note, setNote] = useState("");
  const [evidence, setEvidence] = useState<PhotoValue | null>(null);
  const { orgs, orgName } = useOrganizations();
  const [hidePhoto, setHidePhoto] = useState(false);
  const [hideLocation, setHideLocation] = useState(false);
  const [hideEvidence, setHideEvidence] = useState(false);
  const [category, setCategory] = useState<CategoryId>("electricity");
  const [categoryReason, setCategoryReason] = useState("");
  const [reorg, setReorg] = useState("");

  useEffect(() => {
    if (!session) return;
    let active = true;
    setLoadError("");
    setR(undefined);
    getStaffReport(session, id)
      .then((report) => { if (active) setR(report); })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : "The report could not be loaded.");
      });
    return () => { active = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (r) {
      setHidePhoto(Boolean(r.hidePhoto));
      setHideLocation(Boolean(r.hideLocation));
      setHideEvidence(Boolean(r.hideEvidence));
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
    setProgressText("");
    setReason("");
    setNote("");
    setEvidence(null);
    setCategoryReason("");
    setR({ ...res });
  }, [session, id, t]);

  if (!session) return <p>{t("Please")} <Link className="link" to="/staff">{t("sign in")}</Link> {t("first.")}</p>;
  if (loadError) return <p role="alert" className="text-alert">{loadError}</p>;
  if (r === undefined) return <p className="text-muted">{t("Loading...")}</p>;
  if (r === null) return <p>{t("Report not found, or it is not assigned to your organization.")} <Link className="link" to={`${portalHome}/reports`}>{t("Back to list")}</Link></p>;

  const admin = session.role === "admin";
  const btn = "btn btn-secondary";
  const solid = "btn btn-primary";
  const box = "input mt-1";
  // Tell the person why there is no button for them yet, instead of leaving the panel looking empty.
  const org = t(orgName(r.orgId) ?? "the service provider");
  const step = nextStep(t, r.status, admin, org);
  const categoryLabel = (id: CategoryId) => t(CATEGORIES.find((c) => c.id === id)?.label ?? id);
  const canEditRouting = admin && ["submitted", "under_review", "needs_clarification", "accepted", "work_planning", "in_progress", "more_evidence_required", "reopened"].includes(r.status);
  const canReassign = admin && [
    "work_planning", "in_progress", "more_evidence_required", "reopened",
    ...(isMockApi ? ["assigned", "returned"] : []),
  ].includes(r.status);
  const reportedAs = r.originalCategory && r.originalCategory !== r.category ? r.originalCategory : null;
  const currentOrg = orgs.find((o) => o.id === r.orgId);
  const handles = (org: typeof orgs[number], categoryId: CategoryId) => org.categories?.includes(categoryId) ?? org.category === categoryId;
  const mismatch = currentOrg && !handles(currentOrg, r.category)
    ? t("{{organization}} handles {{currentCategory}}, but this report is in {{reportCategory}}. Move it to an organization that handles {{reportCategory}}.", { organization: t(currentOrg.name), currentCategory: categoryLabel(currentOrg.category), reportCategory: categoryLabel(r.category) })
    : "";
  const otherOrgs = orgs.filter((o) => o.isActive !== false && o.id !== r.orgId && handles(o, r.category));
  const willUnassign = Boolean(currentOrg && category !== r.category && !handles(currentOrg, category));
  const matching = orgs.filter((o) => o.isActive !== false && handles(o, r.category));

  return (
    <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <section>
        <Link to={`${portalHome}/reports`} className="link text-sm">{t("Back to list")}</Link>
        <p className="mt-4 font-mono text-sm text-muted">{r.id}</p>
        <h1 className="text-3xl font-bold tracking-tight">{t(STATUS_LABEL[r.status])}</h1>
        <p className="mt-1 text-sm text-muted">
          {categoryLabel(r.category)} - {r.area}
          {reportedAs && <span className="ml-3 font-medium text-signal">{t("Reporter chose {{category}}", { category: categoryLabel(reportedAs) })}</span>}
        </p>
        {r.title && <h2 className="mt-4 text-xl font-semibold">{r.title}</h2>}
        <p className="mt-2 max-w-prose">{r.description}</p>
        {r.photoUrl || r.photoData ? (
          <figure className="mt-4">
            <img src={r.photoUrl || r.photoData} alt={t("Photo from the citizen")} className="max-h-72 rounded-lg border border-line object-contain" />
            <figcaption className="mt-1 text-sm text-muted">{t("Citizen photo")}{r.photoName ? `: ${r.photoName}` : ""}{r.hidePhoto ? ` - ${t("hidden from the public page")}` : ""}</figcaption>
          </figure>
        ) : (
          r.photoName && <p className="mt-2 text-sm text-muted">{t("Citizen photo: {{name}}", { name: r.photoName })}</p>
        )}
        <section className="mt-6" aria-labelledby="loc-heading">
          <h2 id="loc-heading" className="font-semibold">{t("Location")}</h2>
          <p className="text-sm text-muted">{r.area}</p>
          {r.lat !== undefined && r.lng !== undefined ? (
            <div className="mt-2">
              <SpotMap lat={r.lat} lng={r.lng} label={t("Map showing where {{id}} was reported", { id: r.id })} />
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
                <a href={mapLink(r.lat, r.lng)} target="_blank" rel="noopener noreferrer" className="link">
                  {t("Open in OpenStreetMap")}<span className="sr-only"> ({t("opens in a new tab")})</span>
                </a>
                <a href={directionsLink(r.lat, r.lng)} target="_blank" rel="noopener noreferrer" className="link">
                  {t("Get directions")}<span className="sr-only"> ({t("opens in a new tab")})</span>
                </a>
                <span className="font-mono text-muted">{r.lat.toFixed(5)}, {r.lng.toFixed(5)}</span>
                {r.hideLocation && <span className="text-muted">{t("Hidden from the public page")}</span>}
              </div>
            </div>
          ) : (
            <p className="mt-1 text-sm text-muted">{t("The citizen did not mark an exact spot. Use the area description above.")}</p>
          )}
        </section>
        <p className="mt-4 text-sm">{t("Assigned to: {{organization}}", { organization: orgName(r.orgId) ? t(orgName(r.orgId)!) : t("Not assigned") })}</p>

        {r.resolution && (
          <div className="mt-6 card p-4">
            <h2 className="font-semibold">{t("Resolution from provider")}</h2>
            <p className="mt-1">{r.resolution.summary}</p>
            {r.resolution.evidenceUrl || r.resolution.evidenceData ? (
              <figure className="mt-3">
                <img src={r.resolution.evidenceUrl || r.resolution.evidenceData} alt={t("Evidence photo from the provider")} className="max-h-72 rounded-lg border border-line object-contain" />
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
            <li key={i} className="flex flex-col justify-between gap-1 py-2 sm:flex-row">
              <span>{t(STATUS_LABEL[h.status])}{h.reason ? ` — ${h.reason}` : ""}</span>
              <span className="shrink-0 text-muted">{h.actor ? `${h.actor}, ` : ""}{new Date(h.at).toLocaleString()}</span>
            </li>
          ))}
        </ol>

        {(r.citizenReplies ?? []).length > 0 && (
          <>
            <h2 className="mt-8 font-semibold">{t("Citizen clarification")}</h2>
            <ul className="mt-2 grid gap-2">
              {r.citizenReplies?.map((reply, index) => (
                <li key={`${reply.at}-${index}`} className="rounded-lg border border-info/30 bg-info-soft p-3 text-sm">
                  <p>{reply.message}</p><p className="mt-1 text-muted">{new Date(reply.at).toLocaleString()}</p>
                </li>
              ))}
            </ul>
          </>
        )}

        {(r.workOrders ?? []).length > 0 && (
          <>
            <h2 className="mt-8 font-semibold">{t("Work orders and progress")}</h2>
            <div className="mt-2 grid gap-3">
              {r.workOrders?.map((work) => (
                <article key={work.id} className="rounded-lg border border-line bg-white p-3 text-sm">
                  <p className="font-medium">{work.description}</p>
                  <p className="mt-1 text-muted">{t(work.status)} · {t(work.priority)}{work.deadlineAt ? ` · ${new Date(work.deadlineAt).toLocaleDateString()}` : ""}</p>
                  {work.progress.map((entry, index) => (
                    <p key={`${entry.at}-${index}`} className={`mt-2 rounded-md p-2 ${entry.blocker ? "bg-alert-soft text-alert" : "bg-paper"}`}>
                      {entry.blocker ? `${t("Blocker")}: ` : ""}{entry.update}<span className="mt-1 block text-xs text-muted">{entry.by}, {new Date(entry.at).toLocaleString()}</span>
                    </p>
                  ))}
                </article>
              ))}
            </div>
          </>
        )}

        <h2 className="mt-8 font-semibold">{t("Internal notes")}</h2>
        <p className="text-sm text-muted">{t("Never shown to citizens.")}</p>
        <ul className="mt-2 grid gap-2">
          {(r.notes ?? []).length === 0 && <li className="text-sm text-muted">{t("No notes yet.")}</li>}
          {(r.notes ?? []).map((n, i) => (
            <li key={i} className="rounded-lg border border-line bg-white p-3 text-sm"><p>{t(n.text)}</p><p className="mt-1 text-muted">{n.by}, {new Date(n.at).toLocaleString()}</p></li>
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
            <div className="grid gap-3">
              {!isMockApi && <button className={solid} onClick={() => run({ type: "accept" })}>{t("Accept report")}</button>}
              <label htmlFor="review-reason" className="text-sm font-medium">{t("Reason or clarification (required for these actions)")}</label>
              <textarea id="review-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={box} />
              <div className="flex flex-wrap gap-2">
                <button className={btn} disabled={reason.trim().length < 5} onClick={() => run({ type: "request_clarification", reason })}>{t("Request clarification")}</button>
                <button className={btn} disabled={reason.trim().length < 5} onClick={() => run({ type: "reject", reason })}>{t("Reject report")}</button>
              </div>
              <label htmlFor="duplicate-id" className="text-sm font-medium">{t("Link duplicate to original Report ID")}</label>
              <input id="duplicate-id" value={duplicateOf} onChange={(e) => setDuplicateOf(e.target.value)} className={box} />
              <button className={btn} disabled={!duplicateOf.trim()} onClick={() => run({ type: "mark_duplicate", duplicateOf: duplicateOf.trim() })}>{t("Link duplicate")}</button>
            </div>
          )}

          {admin && (r.status === "accepted" || r.status === "reopened" || (isMockApi && r.status === "under_review")) && (
            <div>
              <label htmlFor="org" className="text-sm font-medium">{t("Assign to organization")}</label>
              <select id="org" value={orgId} onChange={(e) => setOrgId(e.target.value)} className={box} disabled={matching.length === 0}>
                <option value="">{t("Choose...")}</option>
                {matching.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
              </select>
              {matching.length === 0 ? (
                <p className="mt-2 text-xs font-medium text-signal">
                  {t("No organization handles {{category}} yet.", { category: categoryLabel(r.category) })} <Link to={sessionPortalPath(session, "organizations")} className="link">{t("Add one under Organizations")}</Link>.
                </p>
              ) : (
                <p className="mt-1 text-xs text-muted">{t("Only organizations that handle {{category}} are listed.", { category: categoryLabel(r.category) })}</p>
              )}
              <label htmlFor="work-description" className="mt-3 block text-sm font-medium">{t("Work description")}</label>
              <textarea id="work-description" rows={2} value={workDescription || r.title || r.description} onChange={(e) => setWorkDescription(e.target.value)} className={box} />
              <label htmlFor="work-priority" className="mt-3 block text-sm font-medium">{t("Priority")}</label>
              <select id="work-priority" value={priority} onChange={(e) => setPriority(e.target.value)} className={box}>
                {["low", "normal", "high", "urgent"].map((item) => <option key={item} value={item}>{t(item)}</option>)}
              </select>
              <label htmlFor="work-deadline" className="mt-3 block text-sm font-medium">{t("Deadline (optional)")}</label>
              <input id="work-deadline" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={box} />
              <button className={`${solid} mt-3`} disabled={matching.length === 0 || !orgId} onClick={() => run({
                type: "assign", orgId, description: workDescription || r.title || r.description, priority,
                deadline: deadline ? new Date(`${deadline}T23:59:59`).toISOString() : undefined,
              })}>{t("Assign report")}</button>
            </div>
          )}

          {!admin && r.status === "work_planning" && (
            <div className="grid gap-2">
              {r.workOrders?.[0]?.status !== "acknowledged" && <button className={btn} onClick={() => run({ type: "acknowledge" })}>{t("Acknowledge assignment")}</button>}
              <button className={solid} onClick={() => run({ type: "start_work" })}>{t("Start work")}</button>
            </div>
          )}
          {!admin && r.status === "assigned" && <button className={solid} onClick={() => run({ type: "start_work" })}>{t("Start work")}</button>}

          {!admin && r.status === "in_progress" && (
            <div className="rounded-lg border border-line p-3">
              <label htmlFor="progress-update" className="text-sm font-medium">{t("Progress update or blocker")}</label>
              <textarea id="progress-update" rows={2} value={progressText} onChange={(e) => setProgressText(e.target.value)} className={box} />
              <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={blocked} onChange={(e) => setBlocked(e.target.checked)} />{t("This is a blocker")}</label>
              <button className={`${btn} mt-2`} disabled={progressText.trim().length < 5} onClick={() => run({ type: "progress", text: progressText, blocked })}>{t("Record update")}</button>
            </div>
          )}

          {!admin && (r.status === "in_progress" || r.status === "more_evidence_required" || r.status === "returned") && (
            <div>
              <label htmlFor="sum" className="text-sm font-medium">{t("Action taken")}</label>
              <textarea id="sum" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} className={box} />
              <div className="mt-4">
                <PhotoUpload id="ev" label={t("Evidence photo")} hint={t(isMockApi ? "Show the finished repair. JPG, PNG or WebP, up to 5 MB." : "Required. Show the finished repair. JPG, PNG or WebP, up to 5 MB.")} value={evidence} onChange={setEvidence} />
              </div>
              <button
                className={`${solid} mt-3`}
                disabled={!isMockApi && !evidence}
                onClick={async () => run({ type: "submit_resolution", summary, evidenceName: evidence?.name, evidenceData: evidence ? (await evidence.data) ?? undefined : undefined })}
              >
                {t("Submit resolution")}
              </button>
            </div>
          )}

          {admin && (r.status === "pending_inspection" || r.status === "resolution_submitted") && (
            <div>
              <button className={solid} onClick={() => run({ type: "approve" })}>{t("Approve resolution")}</button>
              <label htmlFor="ret" className="mt-4 block text-sm font-medium">{t("Request correction or further evidence")}</label>
              <textarea id="ret" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("What must be corrected?")} className={box} />
              <button className={`${btn} mt-2`} disabled={reason.trim().length < 5} onClick={() => run(isMockApi
                ? { type: "return", reason }
                : { type: "request_evidence", reason })}>{t("Send back to provider")}</button>
            </div>
          )}

          {admin && r.status === "resolved" && (
            <div>
              <label htmlFor="reopen-reason" className="text-sm font-medium">{t("Reason to reopen")}</label>
              <textarea id="reopen-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={box} />
              <button className={`${btn} mt-2`} disabled={reason.trim().length < 5} onClick={() => run({ type: "reopen", reason })}>{t("Reopen report")}</button>
            </div>
          )}


          {canEditRouting && (
            <fieldset className="border-t border-line pt-4">
              <legend className="text-sm font-medium">{t("Category and organization")}</legend>
              <p className="mt-1 text-xs text-muted">
                {canReassign
                  ? t("Fix the category if the citizen chose the wrong one, or move the report to a different organization. Each change is recorded in the internal notes.")
                  : t("Fix the category if the citizen chose the wrong one. Each change is recorded in the internal notes.")}
              </p>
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
                      ? t("No other organization handles {{category}}. Add one under Organizations, or change the category.", { category: categoryLabel(r.category) })
                      : t("Only organizations that handle {{category}} are listed. The report goes back to Assigned, and the new organization must start the work.", { category: categoryLabel(r.category) })}
                  </p>
                  <button className={`${btn} mt-2`} disabled={!reorg} onClick={() => run({ type: "reassign", orgId: reorg })}>{t("Reassign report")}</button>
                </>
              )}
            </fieldset>
          )}

          {admin && (r.photoName || r.photoData || r.lat !== undefined || r.resolution?.evidenceName || r.resolution?.evidenceData) && (
            <fieldset className="border-t border-line pt-4">
              <legend className="text-sm font-medium">{t("Public visibility")}</legend>
              <p className="mt-1 text-xs text-muted">
                {t("The photo, the location and, once solved, the repair photo appear on the public issues page. Hide any of them if they show people, a home or private details.")}
              </p>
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
              <button className={`${btn} mt-3`} onClick={() => run({ type: "set_visibility", hidePhoto, hideLocation, hideEvidence })}>{t("Save visibility")}</button>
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
