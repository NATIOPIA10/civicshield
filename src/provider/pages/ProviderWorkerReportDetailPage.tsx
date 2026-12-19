import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getSession, listStaffReports } from "../../api/client";
import { Alert, PageHeader, StatusPill } from "../../components/ui";
import type { Report } from "../../types";
import { usePageTitle } from "../../usePageTitle";
import { ReportStatusBadge } from "../../worker/components/StatusBadge";
import type { ReportAttachmentImage } from "../../worker/types/worker";
import {
  getOrgWorkerCompletionReport,
  reviewWorkerCompletionReport,
  submitWorkerReportToAdmin,
  type ProviderWorkerReport,
} from "../services/providerWorkflow";

export function ProviderWorkerReportDetailPage() {
  usePageTitle("Review worker report");
  const { id = "" } = useParams<{ id: string }>();
  const [session] = useState(getSession);
  const [report, setReport] = useState<ProviderWorkerReport | null | undefined>(undefined);
  const [citizenReport, setCitizenReport] = useState<Report | null>(null);
  const [lightboxImage, setLightboxImage] = useState<ReportAttachmentImage | null>(null);

  const [reviewComment, setReviewComment] = useState("");
  const [adminSummary, setAdminSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(
    null
  );

  const load = useCallback(async () => {
    if (!session || session.role !== "provider") {
      setReport(null);
      return;
    }
    const found = await getOrgWorkerCompletionReport(session, id);
    setReport(found);
    if (found) {
      setAdminSummary(
        `${found.summary}${found.actionTaken ? ` Technical action: ${found.actionTaken}.` : ""}`
      );
      if (found.reportRef && found.reportRef !== "Direct Assignment") {
        const staffReports = await listStaffReports(session);
        setCitizenReport(staffReports.find((r) => r.id === found.reportRef) ?? null);
      } else {
        setCitizenReport(null);
      }
    }
  }, [id, session]);

  useEffect(() => {
    void load();
  }, [load]);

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

  if (report === undefined) {
    return <p className="text-muted">Loading worker completion report...</p>;
  }

  if (report === null) {
    return (
      <div className="card rounded-2xl p-8 text-center">
        <h1 className="text-xl font-bold text-ink">Worker report not found</h1>
        <p className="mt-2 text-sm text-muted">
          This completion report does not exist or belongs to another organization.
        </p>
        <Link to="/staff/provider/worker-reports" className="btn btn-primary btn-sm mt-5">
          Back to Worker Reports
        </Link>
      </div>
    );
  }

  const handleDecision = async (
    decision: "under_review" | "approved" | "revision_requested"
  ) => {
    setBusy(true);
    setFeedback(null);
    const res = await reviewWorkerCompletionReport(session, report.id, decision, reviewComment);
    setBusy(false);
    if (!res.ok) {
      setFeedback({ tone: "error", text: res.error });
      return;
    }
    setReport(res.report);
    setReviewComment("");
    setFeedback({
      tone: "success",
      text:
        decision === "under_review"
          ? "Report marked as Under Review."
          : decision === "approved"
            ? "Worker completion report approved. The worker has been notified."
            : "Revision requested. Your feedback was sent to the worker.",
    });
  };

  const handleSubmitToAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!citizenReport) return;
    setBusy(true);
    setFeedback(null);
    const res = await submitWorkerReportToAdmin(session, citizenReport.id, report, adminSummary);
    setBusy(false);
    if (!res.ok) {
      setFeedback({ tone: "error", text: res.error });
      return;
    }
    setCitizenReport(res.report);
    setFeedback({
      tone: "success",
      text: `Resolution for ${citizenReport.id} submitted to the City Administrator for approval.`,
    });
  };

  const canSubmitToAdmin =
    Boolean(citizenReport) &&
    report.status === "approved" &&
    ["assigned", "in_progress", "returned"].includes(citizenReport?.status ?? "");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/staff/provider/worker-reports"
          className="link inline-flex items-center gap-1.5 text-sm"
        >
          &larr; Back to Worker Reports
        </Link>
        {citizenReport && (
          <Link to={`/staff/report/${citizenReport.id}`} className="btn btn-secondary btn-sm">
            Open Citizen Report {citizenReport.id}
          </Link>
        )}
      </div>

      <PageHeader
        title={`${report.id} · ${report.taskTitle}`}
        subtitle={`Submitted by ${report.workerName}${report.workerUsername ? ` (@${report.workerUsername})` : ""} · ${new Date(report.submittedAt).toLocaleString()}`}
        actions={<ReportStatusBadge status={report.status} />}
      />

      {feedback && (
        <Alert tone={feedback.tone} role={feedback.tone === "error" ? "alert" : "status"}>
          {feedback.text}
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Worker Evidence & Summary */}
        <section className="card space-y-5 rounded-2xl p-6 lg:col-span-7">
          <div>
            <h2 className="text-lg font-bold text-ink">Worker Completion Summary</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink">{report.summary}</p>
          </div>

          <dl className="grid gap-4 border-t border-line pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold text-muted">Technical Action Taken</dt>
              <dd className="mt-1 text-ink">{report.actionTaken || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-muted">Materials & Parts Used</dt>
              <dd className="mt-1 text-ink">{report.materialsUsed || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-muted">Hours Logged</dt>
              <dd className="mt-1 font-semibold text-ink">{report.hoursSpent} hours</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-muted">Linked Citizen Report</dt>
              <dd className="mt-1 font-mono text-ink">{report.reportRef || "Direct task"}</dd>
            </div>
          </dl>

          <div className="border-t border-line pt-4">
            <h3 className="text-sm font-bold text-ink">
              Field Evidence Photos ({report.images.length})
            </h3>
            {report.images.length === 0 ? (
              <p className="mt-2 text-xs text-muted">No photo evidence attached by the worker.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-3">
                {report.images.map((img) => {
                  const src = img.dataUrl ?? img.data ?? "";
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setLightboxImage(img)}
                      className="group overflow-hidden rounded-xl border border-line bg-paper text-left transition-shadow hover:shadow-md"
                    >
                      {src && (
                        <img
                          src={src}
                          alt={img.caption || img.name}
                          className="h-28 w-40 object-cover transition-transform group-hover:scale-105"
                        />
                      )}
                      <p className="max-w-40 truncate px-2.5 py-1.5 text-xs font-medium text-muted">
                        {img.caption || img.name}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-line pt-4">
            <h3 className="text-sm font-bold text-ink">Status History</h3>
            <ol className="mt-3 space-y-3 border-l-2 border-line pl-4">
              {report.statusHistory.map((ev) => (
                <li key={ev.id} className="relative text-sm">
                  <span
                    aria-hidden
                    className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-civic"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <ReportStatusBadge status={ev.status} />
                    <span className="text-xs font-semibold text-ink">{ev.actor}</span>
                    <span className="text-xs text-muted">
                      {new Date(ev.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted">{ev.note}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Provider Review & Submit to Admin Actions */}
        <aside className="space-y-6 lg:col-span-5">
          <section className="card space-y-4 rounded-2xl p-6">
            <h2 className="text-lg font-bold text-ink">Provider Review</h2>
            <p className="text-xs text-muted">
              Verify the worker&apos;s evidence and approve the report or send it back for revision.
            </p>

            <div>
              <label htmlFor="pr-review-note" className="block text-xs font-semibold">
                Reviewer note / revision instructions
              </label>
              <textarea
                id="pr-review-note"
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Optional note when approving, or explain what needs correction..."
                className="input mt-1 text-sm"
              />
            </div>

            <div className="grid gap-2.5">
              {report.status === "submitted" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDecision("under_review")}
                  className="btn btn-secondary btn-sm w-full"
                >
                  Start review
                </button>
              )}
              <button
                type="button"
                disabled={busy || report.status === "approved"}
                onClick={() => void handleDecision("approved")}
                className="btn btn-primary btn-sm w-full"
              >
                {report.status === "approved" ? "Approved" : "Approve worker report"}
              </button>
              {citizenReport &&
                report.status !== "approved" &&
                ["assigned", "in_progress", "returned"].includes(citizenReport.status) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setFeedback(null);
                      const approved = await reviewWorkerCompletionReport(
                        session,
                        report.id,
                        "approved",
                        reviewComment
                      );
                      if (!approved.ok) {
                        setBusy(false);
                        setFeedback({ tone: "error", text: approved.error });
                        return;
                      }
                      setReport(approved.report);
                      setReviewComment("");
                      const sent = await submitWorkerReportToAdmin(
                        session,
                        citizenReport.id,
                        approved.report,
                        adminSummary
                      );
                      setBusy(false);
                      if (!sent.ok) {
                        setFeedback({ tone: "error", text: sent.error });
                        return;
                      }
                      setCitizenReport(sent.report);
                      setFeedback({
                        tone: "success",
                        text: `Approved worker report and sent ${citizenReport.id} to City Administration.`,
                      });
                    }}
                    className="btn btn-secondary btn-sm w-full"
                  >
                    Approve &amp; send to admin
                  </button>
                )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDecision("revision_requested")}
                className="btn btn-danger btn-sm w-full"
              >
                Request revision
              </button>
            </div>
          </section>

          {citizenReport && (
            <section className="card space-y-4 rounded-2xl p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-ink">Submit to City Administrator</h2>
                <StatusPill status={citizenReport.status} />
              </div>

              <p className="text-xs text-muted">
                Linked citizen report <span className="font-mono font-bold">{citizenReport.id}</span>{" "}
                ({citizenReport.area}).
              </p>

              {report.status !== "approved" ? (
                <Alert tone="info" role="status">
                  Approve this worker completion report first before submitting its resolution to the
                  City Administrator.
                </Alert>
              ) : citizenReport.status === "resolution_submitted" ? (
                <Alert tone="success" role="status">
                  Resolution already submitted to the City Administrator and awaiting final approval.
                </Alert>
              ) : citizenReport.status === "closed" ? (
                <Alert tone="success" role="status">
                  This citizen report has been approved and closed by the City Administrator.
                </Alert>
              ) : canSubmitToAdmin ? (
                <form onSubmit={handleSubmitToAdmin} className="space-y-3">
                  <div>
                    <label htmlFor="admin-res-summary" className="block text-xs font-semibold">
                      Resolution summary for City Administrator
                    </label>
                    <textarea
                      id="admin-res-summary"
                      rows={3}
                      value={adminSummary}
                      onChange={(e) => setAdminSummary(e.target.value)}
                      className="input mt-1 text-sm"
                    />
                  </div>
                  {report.images[0] && (
                    <p className="text-xs text-muted">
                      Will attach worker evidence photo:{" "}
                      <span className="font-semibold text-ink">{report.images[0].name}</span>
                    </p>
                  )}
                  <button type="submit" disabled={busy} className="btn btn-primary btn-sm w-full">
                    {busy ? "Submitting..." : "Submit resolution to admin"}
                  </button>
                </form>
              ) : null}
            </section>
          )}
        </aside>
      </div>

      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Photo preview: ${lightboxImage.name}`}
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4"
        >
          <div
            className="card max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-2xl p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3">
              <p className="truncate text-sm font-bold">{lightboxImage.name}</p>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="btn btn-ghost btn-sm"
              >
                Close
              </button>
            </div>
            <img
              src={lightboxImage.dataUrl ?? lightboxImage.data ?? ""}
              alt={lightboxImage.caption || lightboxImage.name}
              className="max-h-[70vh] w-full rounded-xl bg-paper object-contain"
            />
            {lightboxImage.caption && (
              <p className="mt-2 text-sm text-muted">{lightboxImage.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
