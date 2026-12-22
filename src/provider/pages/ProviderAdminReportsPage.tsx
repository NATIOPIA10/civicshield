import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSession, listProviderTasks, listStaffReports } from "../../api/client";
import { Alert, PageHeader, StatusPill, ToastList, ToastMessage } from "../../components/ui";
import type { Report, WorkerTask } from "../../types";
import { usePageTitle } from "../../usePageTitle";
import { ReportStatusBadge } from "../../worker/components/StatusBadge";
import {
  computeIssueProgress,
  listOrgWorkerCompletionReports,
  submitWorkerReportToAdmin,
  type ProviderWorkerReport,
} from "../services/providerWorkflow";

type TabKey = "ready" | "awaiting" | "returned" | "closed";

export function ProviderAdminReportsPage() {
  usePageTitle("Submit to admin");
  const [session] = useState(getSession);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [tasks, setTasks] = useState<WorkerTask[]>([]);
  const [workerReports, setWorkerReports] = useState<ProviderWorkerReport[]>([]);
  const [tab, setTab] = useState<TabKey>("ready");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Active submission modal for a citizen report
  const [submittingFor, setSubmittingFor] = useState<Report | null>(null);
  const [selectedWorkerReportId, setSelectedWorkerReportId] = useState("");
  const [summary, setSummary] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const pushToast = useCallback((tone: ToastMessage["tone"], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, tone, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const load = useCallback(async () => {
    if (!session || session.role !== "provider") return;
    const [repList, wrList, taskList] = await Promise.all([
      listStaffReports(session),
      listOrgWorkerCompletionReports(session),
      listProviderTasks(session),
    ]);
    setReports(repList);
    setWorkerReports(wrList);
    setTasks(taskList);
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const list = reports ?? [];
    return {
      ready: list.filter((r) => ["assigned", "in_progress", "returned"].includes(r.status)).length,
      awaiting: list.filter((r) => r.status === "resolution_submitted").length,
      returned: list.filter((r) => r.status === "returned").length,
      closed: list.filter((r) => r.status === "closed").length,
    };
  }, [reports]);

  const visibleReports = useMemo(() => {
    const list = reports ?? [];
    if (tab === "ready") {
      return list.filter((r) => ["assigned", "in_progress", "returned"].includes(r.status));
    }
    if (tab === "awaiting") return list.filter((r) => r.status === "resolution_submitted");
    if (tab === "returned") return list.filter((r) => r.status === "returned");
    return list.filter((r) => r.status === "closed");
  }, [reports, tab]);

  if (!session || session.role !== "provider") {
    return (
      <div className="card p-6">
        <Alert tone="error" role="alert">
          This page is only for service providers.{" "}
          <Link className="link" to="/staff">
            Back to staff home
          </Link>
        </Alert>
      </div>
    );
  }

  const openSubmitDialog = (citizenReport: Report) => {
    const approvedWrs = workerReports.filter(
      (wr) => wr.reportRef === citizenReport.id && wr.status === "approved"
    );
    const preferredWr = approvedWrs[0] ?? null;
    if (!preferredWr) return;

    setSubmittingFor(citizenReport);
    setSelectedWorkerReportId(preferredWr.id);
    setSummary(
      `${preferredWr.summary}${preferredWr.actionTaken ? ` Technical action: ${preferredWr.actionTaken}.` : ""}`
    );
    setFormError("");
  };

  const handleWorkerReportPick = (wrId: string) => {
    setSelectedWorkerReportId(wrId);
    const wr = workerReports.find((item) => item.id === wrId && item.status === "approved");
    if (wr) {
      setSummary(
        `${wr.summary}${wr.actionTaken ? ` Technical action: ${wr.actionTaken}.` : ""}`
      );
    }
  };

  const handleSubmitToAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!submittingFor) return;
    setFormError("");

    const chosenWr = workerReports.find(
      (wr) =>
        wr.id === selectedWorkerReportId &&
        wr.reportRef === submittingFor.id &&
        wr.status === "approved"
    );
    if (!chosenWr) {
      setFormError(
        "Select an approved worker completion report before sending to City Administration."
      );
      return;
    }

    setBusy(true);
    const res = await submitWorkerReportToAdmin(session, submittingFor.id, chosenWr, summary);
    setBusy(false);
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    pushToast("success", `Approved resolution for ${submittingFor.id} sent to City Administration.`);
    setSubmittingFor(null);
    await load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Provider Reports to City Administrator"
        subtitle="Workers submit solved issues first. Approve a worker completion report before forwarding it to City Administration."
      />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter admin submission status">
        {(
          [
            ["ready", "Ready to submit", counts.ready],
            ["awaiting", "Awaiting admin approval", counts.awaiting],
            ["returned", "Returned by admin", counts.returned],
            ["closed", "Approved & closed", counts.closed],
          ] as const
        ).map(([key, label, count]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                active
                  ? "bg-civic text-white"
                  : "border border-line bg-surface text-ink hover:bg-civic-soft"
              }`}
            >
              <span>{label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  active ? "bg-white/20 text-white" : "bg-paper text-muted"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {reports === null ? (
        <p className="text-muted">Loading citizen reports...</p>
      ) : visibleReports.length === 0 ? (
        <div className="card rounded-2xl p-10 text-center">
          <p className="font-semibold text-ink">No reports in this category.</p>
          <p className="mt-1 text-sm text-muted">
            Switch tabs above to review other organization reports.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleReports.map((r) => {
            const matchingWrs = workerReports.filter((wr) => wr.reportRef === r.id);
            const assignedTask = tasks.find((t) => t.reportRef === r.id);
            const progress = computeIssueProgress(r, assignedTask, workerReports);
            const approvedCount = matchingWrs.filter((wr) => wr.status === "approved").length;
            const latestNote = r.notes?.[r.notes.length - 1];
            const canSubmit = ["assigned", "in_progress", "returned"].includes(r.status);

            return (
              <article key={r.id} className="card rounded-2xl p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Link to={`/staff/report/${r.id}`} className="link font-mono font-bold">
                        {r.id}
                      </Link>
                      <span>·</span>
                      <span className="font-semibold text-ink">{r.area}</span>
                      <span>·</span>
                      <span>Submitted {new Date(r.createdAt).toLocaleDateString()}</span>
                      {assignedTask && (
                        <>
                          <span>·</span>
                          <span className="font-semibold text-civic">
                            Assigned: {assignedTask.assignedToName} (1-to-1)
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-ink">{r.description}</p>

                    <div className="mt-3 max-w-md">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className={`pill ${progress.badgeClass}`}>{progress.label}</span>
                        <span className="font-bold text-ink">
                          Step {progress.step}/{progress.totalSteps} · {progress.percent}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${progress.barClass}`}
                          style={{ width: `${progress.percent}%` }}
                        />
                      </div>
                    </div>

                    {matchingWrs.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-muted">Worker evidence:</span>
                        {matchingWrs.map((wr) => (
                          <Link
                            key={wr.id}
                            to={`/staff/provider/worker-reports/${wr.id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 py-1 hover:border-civic"
                          >
                            <span className="font-mono font-semibold text-civic">{wr.id}</span>
                            <span>({wr.workerName})</span>
                            <ReportStatusBadge status={wr.status} />
                          </Link>
                        ))}
                      </div>
                    )}

                    {r.status === "returned" && latestNote && (
                      <div className="mt-3 rounded-xl border border-alert/30 bg-alert-soft px-3.5 py-2.5 text-xs text-alert">
                        <span className="font-bold">Admin return note: </span>
                        {latestNote.text}
                      </div>
                    )}

                    {r.resolution && (
                      <div className="mt-3 rounded-xl border border-line bg-paper px-3.5 py-2.5 text-xs">
                        <span className="font-semibold text-muted">Submitted resolution: </span>
                        <span className="text-ink">{r.resolution.summary}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={r.status} />
                    <Link to={`/staff/report/${r.id}`} className="btn btn-secondary btn-sm">
                      Open detail
                    </Link>
                    {canSubmit && (
                      approvedCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => openSubmitDialog(r)}
                          className="btn btn-primary btn-sm"
                        >
                          Send approved report to admin
                        </button>
                      ) : matchingWrs.length > 0 ? (
                        <Link
                          to={`/staff/provider/worker-reports/${matchingWrs[0].id}`}
                          className="btn btn-primary btn-sm"
                        >
                          Review worker report
                        </Link>
                      ) : (
                        <Link to={`/staff/report/${r.id}`} className="btn btn-secondary btn-sm">
                          Assign worker
                        </Link>
                      )
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Submit Resolution to Admin Modal */}
      {submittingFor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Submit resolution for ${submittingFor.id} to admin`}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/55 p-4"
        >
          <form
            onSubmit={handleSubmitToAdmin}
            className="card my-8 w-full max-w-xl space-y-4 rounded-2xl p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-ink">
                  Submit Report to City Administrator · {submittingFor.id}
                </h2>
                <p className="text-xs text-muted">{submittingFor.area}</p>
              </div>
              <button
                type="button"
                onClick={() => setSubmittingFor(null)}
                className="btn btn-ghost btn-sm"
              >
                Close
              </button>
            </div>

            <div>
              <label htmlFor="ar-wr-pick" className="block text-xs font-semibold">
                Approved worker completion report <span className="text-alert">*</span>
              </label>
              <select
                id="ar-wr-pick"
                value={selectedWorkerReportId}
                onChange={(e) => handleWorkerReportPick(e.target.value)}
                className="input mt-1 text-sm"
              >
                {workerReports
                  .filter((wr) => wr.reportRef === submittingFor.id && wr.status === "approved")
                  .map((wr) => (
                    <option key={wr.id} value={wr.id}>
                      {wr.id} · {wr.workerName} (Approved)
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label htmlFor="ar-summary" className="block text-sm font-semibold">
                Resolution summary for City Administration <span className="text-alert">*</span>
              </label>
              <textarea
                id="ar-summary"
                rows={4}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Approved worker completion summary..."
                className="input mt-1 text-sm"
              />
            </div>

            {(() => {
              const selectedWr = workerReports.find((wr) => wr.id === selectedWorkerReportId);
              const firstPhoto = selectedWr?.images[0];
              return firstPhoto ? (
                <p className="rounded-lg border border-civic/30 bg-civic-soft/40 px-3 py-2 text-xs text-ink">
                  Worker evidence photo attached:{" "}
                  <span className="font-semibold">{firstPhoto.name}</span>
                </p>
              ) : null;
            })()}

            {formError && (
              <Alert tone="error" role="alert">
                {formError}
              </Alert>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSubmittingFor(null)}
                className="btn btn-ghost btn-sm"
              >
                Cancel
              </button>
              <button type="submit" disabled={busy} className="btn btn-primary btn-sm">
                {busy ? "Sending..." : "Send approved report to admin"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ToastList toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
    </div>
  );
}
