import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSession, listStaffReports, staffAction } from "../../api/client";
import PhotoUpload, { PhotoValue } from "../../components/PhotoUpload";
import { Alert, PageHeader, StatusPill, ToastList, ToastMessage } from "../../components/ui";
import type { Report } from "../../types";
import { usePageTitle } from "../../usePageTitle";
import { ReportStatusBadge } from "../../worker/components/StatusBadge";
import {
  listOrgWorkerCompletionReports,
  submitWorkerReportToAdmin,
  type ProviderWorkerReport,
} from "../services/providerWorkflow";

type TabKey = "ready" | "awaiting" | "returned" | "closed";

export function ProviderAdminReportsPage() {
  usePageTitle("Submit to admin");
  const [session] = useState(getSession);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [workerReports, setWorkerReports] = useState<ProviderWorkerReport[]>([]);
  const [tab, setTab] = useState<TabKey>("ready");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Active submission modal for a citizen report
  const [submittingFor, setSubmittingFor] = useState<Report | null>(null);
  const [selectedWorkerReportId, setSelectedWorkerReportId] = useState("");
  const [summary, setSummary] = useState("");
  const [evidence, setEvidence] = useState<PhotoValue | null>(null);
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
    const [repList, wrList] = await Promise.all([
      listStaffReports(session),
      listOrgWorkerCompletionReports(session),
    ]);
    setReports(repList);
    setWorkerReports(wrList);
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
    const matchingWr = workerReports.filter((wr) => wr.reportRef === citizenReport.id);
    const preferredWr =
      matchingWr.find((wr) => wr.status === "approved") ?? matchingWr[0] ?? null;

    setSubmittingFor(citizenReport);
    setSelectedWorkerReportId(preferredWr?.id ?? "");
    setSummary(
      preferredWr
        ? `${preferredWr.summary}${preferredWr.actionTaken ? ` Technical action: ${preferredWr.actionTaken}.` : ""}`
        : citizenReport.resolution?.summary ?? ""
    );
    setEvidence(null);
    setFormError("");
  };

  const handleWorkerReportPick = (wrId: string) => {
    setSelectedWorkerReportId(wrId);
    const wr = workerReports.find((item) => item.id === wrId);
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

    const chosenWr = workerReports.find((wr) => wr.id === selectedWorkerReportId);
    setBusy(true);

    if (chosenWr && !evidence) {
      const res = await submitWorkerReportToAdmin(session, submittingFor.id, chosenWr, summary);
      setBusy(false);
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      pushToast("success", `Submitted resolution for ${submittingFor.id} to City Administrator.`);
      setSubmittingFor(null);
      await load();
      return;
    }

    if (submittingFor.status === "assigned") {
      const started = await staffAction(session, submittingFor.id, { type: "start_work" });
      if (typeof started === "string") {
        setBusy(false);
        setFormError(started);
        return;
      }
    }

    const res = await staffAction(session, submittingFor.id, {
      type: "submit_resolution",
      summary,
      evidenceName: evidence?.name,
      evidenceData: evidence ? (await evidence.data) ?? undefined : undefined,
    });
    setBusy(false);

    if (typeof res === "string") {
      setFormError(res);
      return;
    }
    pushToast("success", `Submitted resolution for ${submittingFor.id} to City Administrator.`);
    setSubmittingFor(null);
    await load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Provider Reports to City Administrator"
        subtitle="Compile verified worker evidence and submit final completion resolutions to the City Administrator, track pending approvals, and resolve returned items."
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
                    </div>
                    <p className="mt-2 text-sm text-ink">{r.description}</p>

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
                      <button
                        type="button"
                        onClick={() => openSubmitDialog(r)}
                        className="btn btn-primary btn-sm"
                      >
                        {approvedCount > 0 ? "Submit with worker evidence" : "Submit to admin"}
                      </button>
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

            {workerReports.filter((wr) => wr.reportRef === submittingFor.id).length > 0 && (
              <div>
                <label htmlFor="ar-wr-pick" className="block text-xs font-semibold">
                  Import from worker completion report (optional)
                </label>
                <select
                  id="ar-wr-pick"
                  value={selectedWorkerReportId}
                  onChange={(e) => handleWorkerReportPick(e.target.value)}
                  className="input mt-1 text-sm"
                >
                  <option value="">Write custom summary</option>
                  {workerReports
                    .filter((wr) => wr.reportRef === submittingFor.id)
                    .map((wr) => (
                      <option key={wr.id} value={wr.id}>
                        {wr.id} · {wr.workerName} ({wr.status.replace("_", " ")})
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="ar-summary" className="block text-sm font-semibold">
                Action taken / resolution summary <span className="text-alert">*</span>
              </label>
              <textarea
                id="ar-summary"
                rows={4}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe the verified repair completed by your team (at least 10 characters)..."
                className="input mt-1 text-sm"
              />
            </div>

            <PhotoUpload
              id="ar-photo"
              label="Final repair photo"
              hint="Optional if importing a photo from the selected worker completion report."
              value={evidence}
              onChange={setEvidence}
            />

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
                {busy ? "Submitting..." : "Submit to admin"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ToastList toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
    </div>
  );
}
