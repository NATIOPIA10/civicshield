<<<<<<< HEAD
import { FormEvent, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Icon } from "../../components/icons";
import { ImageUploadPreview } from "../components/ImageUploadPreview";
import { ReportStatusBadge } from "../components/StatusBadge";
import { useWorkerData } from "../context/WorkerDataContext";
import type {
  CompletionReportStatus,
  ReportAttachmentImage,
  WorkerCompletionReport,
} from "../types/worker";
import { WORKER_CATEGORY_META } from "../types/worker";

type ReportStatusFilter = "all" | CompletionReportStatus;

const TRACKING_STEPS: { key: CompletionReportStatus; label: string }[] = [
  { key: "submitted", label: "Submitted" },
  { key: "under_review", label: "Supervisor Review" },
  { key: "approved", label: "Approved" },
];

function getStepIndex(status: CompletionReportStatus): number {
  if (status === "submitted") return 0;
  if (status === "under_review" || status === "revision_requested") return 1;
  return 2;
}

export function WorkerReportsPage() {
  const { reports, resubmitCompletionReport } = useWorkerData();
  const [searchParams] = useSearchParams();
  const newlyCreatedId = searchParams.get("created");

  const [statusFilter, setStatusFilter] = useState<ReportStatusFilter>("all");
  const [query, setQuery] = useState("");
  const [lightboxImage, setLightboxImage] = useState<ReportAttachmentImage | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(newlyCreatedId);

  // Revision resubmit modal state
  const [revisingReport, setRevisingReport] = useState<WorkerCompletionReport | null>(null);
  const [revSummary, setRevSummary] = useState("");
  const [revAction, setRevAction] = useState("");
  const [revMaterials, setRevMaterials] = useState("");
  const [revHours, setRevHours] = useState("1");
  const [revImages, setRevImages] = useState<ReportAttachmentImage[]>([]);
  const [revNote, setRevNote] = useState("");
  const [revError, setRevError] = useState("");
  const [bannerMessage, setBannerMessage] = useState(
    newlyCreatedId ? `Completion report ${newlyCreatedId} submitted and added to your history.` : ""
  );

  const filteredReports = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (needle) {
        const hay = [r.id, r.taskId, r.taskTitle, r.reportRef, r.area, r.summary]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [reports, statusFilter, query]);

  const counts = {
    all: reports.length,
    submitted: reports.filter((r) => r.status === "submitted").length,
    under_review: reports.filter((r) => r.status === "under_review").length,
    approved: reports.filter((r) => r.status === "approved").length,
    revision_requested: reports.filter((r) => r.status === "revision_requested").length,
  };

  const openRevisionForm = (rpt: WorkerCompletionReport) => {
    setRevisingReport(rpt);
    setRevSummary(rpt.summary);
    setRevAction(rpt.actionTaken);
    setRevMaterials(rpt.materialsUsed);
    setRevHours(String(rpt.hoursSpent));
    setRevImages(rpt.images);
    setRevNote("");
    setRevError("");
  };

  const handleResubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!revisingReport) return;
    const res = resubmitCompletionReport({
      reportId: revisingReport.id,
      summary: revSummary,
      actionTaken: revAction,
      materialsUsed: revMaterials,
      hoursSpent: Number(revHours),
      images: revImages,
      revisionNote: revNote,
    });
    if (!res.ok) {
      setRevError(res.error ?? "Could not resubmit report.");
      return;
    }
    setBannerMessage(`Report ${revisingReport.id} updated and resubmitted for review.`);
    setRevisingReport(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Report History & Status Tracking
          </h1>
          <p className="mt-1 text-sm text-muted">
            Track review progress, supervisor feedback, and photo attachments for submitted reports.
          </p>
        </div>
        <Link to="/staff/worker/submit-report" className="btn btn-primary btn-sm">
          <Icon name="plus" className="h-4 w-4" />
          New Completion Report
        </Link>
      </div>

      {bannerMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-civic/30 bg-civic-soft px-4 py-3 text-sm font-medium text-civic-dark dark:text-civic-light"
        >
          <span>{bannerMessage}</span>
          <button
            type="button"
            onClick={() => setBannerMessage("")}
            className="text-xs font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter & Search */}
      <section className="card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter reports by status">
            {(
              [
                ["all", "All Reports", counts.all],
                ["submitted", "Submitted", counts.submitted],
                ["under_review", "Under Review", counts.under_review],
                ["approved", "Approved", counts.approved],
                ["revision_requested", "Revision Requested", counts.revision_requested],
              ] as const
            ).map(([key, label, count]) => {
              const active = statusFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(key)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-civic text-white"
                      : "border border-line bg-paper text-ink hover:bg-civic-soft"
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      active ? "bg-white/20 text-white" : "bg-surface text-muted"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <label htmlFor="worker-reports-search" className="sr-only">
              Search reports
            </label>
            <Icon
              name="search"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            />
            <input
              id="worker-reports-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search report ID, task, area..."
              className="input pl-9 text-sm"
            />
          </div>
        </div>
      </section>

      {/* Report List */}
      {filteredReports.length === 0 ? (
        <div className="card rounded-2xl p-10 text-center">
          <p className="text-base font-semibold text-ink">No completion reports found.</p>
          <p className="mt-1 text-sm text-muted">
            {reports.length === 0
              ? "Submit your first field completion report to track its approval status here."
              : "Try clearing the search query or choosing another status filter."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReports.map((rpt) => {
            const activeStep = getStepIndex(rpt.status);
            const isExpanded = expandedId === rpt.id;

            return (
              <article key={rpt.id} className="card rounded-2xl p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Link to={`/staff/worker/reports/${rpt.id}`} className="link font-mono font-bold">
                        {rpt.id}
                      </Link>
                      <span>·</span>
                      <Link to={`/staff/worker/tasks/${rpt.taskId}`} className="link font-mono">
                        {rpt.taskId}
                      </Link>
                      <span>·</span>
                      <span>{WORKER_CATEGORY_META[rpt.category].label}</span>
                      <span>·</span>
                      <span>Submitted {new Date(rpt.submittedAt).toLocaleString()}</span>
                    </div>
                    <h2 className="mt-1.5 text-lg font-bold text-ink">
                      <Link to={`/staff/worker/reports/${rpt.id}`} className="hover:text-civic hover:underline">
                        {rpt.taskTitle}
                      </Link>
                    </h2>
                    <p className="mt-0.5 text-xs text-muted">
                      {rpt.area} · {rpt.hoursSpent}h logged · {rpt.images.length} evidence photo(s)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <ReportStatusBadge status={rpt.status} />
                    <Link to={`/staff/worker/reports/${rpt.id}`} className="btn btn-secondary btn-sm">
                      View report
                    </Link>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : rpt.id)}
                      className="btn btn-ghost btn-sm"
                      aria-expanded={isExpanded}
                    >
                      {isExpanded ? "Hide timeline" : "Track status"}
                    </button>
                  </div>
                </div>

                {/* Status Tracking Stepper */}
                <div className="mt-5 rounded-xl border border-line bg-paper p-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    {TRACKING_STEPS.map((step, index) => {
                      const reached = index <= activeStep;
                      const isRevisionStop =
                        rpt.status === "revision_requested" && step.key === "under_review";
                      const finalLabel =
                        step.key === "approved" && rpt.status === "revision_requested"
                          ? "Needs Revision"
                          : step.label;

                      return (
                        <div key={step.key} className="flex items-center gap-3">
                          <span
                            className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                              isRevisionStop
                                ? "bg-alert text-white"
                                : reached
                                  ? "bg-civic text-white"
                                  : "border border-line bg-surface text-muted"
                            }`}
                          >
                            {index + 1}
                          </span>
                          <div>
                            <p
                              className={`text-xs font-bold ${
                                isRevisionStop
                                  ? "text-alert"
                                  : reached
                                    ? "text-ink"
                                    : "text-muted"
                              }`}
                            >
                              {finalLabel}
                            </p>
                            <p className="text-[11px] text-muted">
                              {index === 0
                                ? new Date(rpt.submittedAt).toLocaleDateString()
                                : index === 1 && reached
                                  ? rpt.reviewerName || "Supervisor"
                                  : rpt.status === "approved"
                                    ? "Verified & closed"
                                    : "Pending"}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <p className="mt-4 text-sm text-ink">{rpt.summary}</p>

                {(rpt.actionTaken || rpt.materialsUsed) && (
                  <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                    {rpt.actionTaken && (
                      <div className="rounded-lg bg-paper p-3">
                        <dt className="font-semibold text-muted">Action Taken</dt>
                        <dd className="mt-1 text-ink">{rpt.actionTaken}</dd>
                      </div>
                    )}
                    {rpt.materialsUsed && (
                      <div className="rounded-lg bg-paper p-3">
                        <dt className="font-semibold text-muted">Materials Used</dt>
                        <dd className="mt-1 text-ink">{rpt.materialsUsed}</dd>
                      </div>
                    )}
                  </dl>
                )}

                {rpt.reviewerComment && (
                  <div
                    className={`mt-4 rounded-xl border px-4 py-3 text-sm ${
                      rpt.status === "revision_requested"
                        ? "border-alert/30 bg-alert-soft text-alert"
                        : "border-civic/30 bg-civic-soft/50 text-ink"
                    }`}
                  >
                    <p className="font-bold">
                      Supervisor Note ({rpt.reviewerName || "Supervisor"}):
                    </p>
                    <p className="mt-0.5">{rpt.reviewerComment}</p>
                    {rpt.status === "revision_requested" && (
                      <button
                        type="button"
                        onClick={() => openRevisionForm(rpt)}
                        className="btn btn-primary btn-sm mt-3"
                      >
                        Update & Resubmit Report
                      </button>
                    )}
                  </div>
                )}

                {rpt.images.length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold text-muted">Attached Evidence Photos</p>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {rpt.images.map((img) => (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() => setLightboxImage(img)}
                          className="group overflow-hidden rounded-xl border border-line bg-paper text-left transition-shadow hover:shadow-md"
                        >
                          <img
                            src={img.dataUrl}
                            alt={img.caption || img.name}
                            className="h-24 w-36 object-cover transition-transform group-hover:scale-105"
                          />
                          <p className="max-w-36 truncate px-2 py-1 text-[11px] font-medium text-muted">
                            {img.caption || img.name}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {isExpanded && (
                  <div className="mt-5 border-t border-line pt-4">
                    <h3 className="text-sm font-bold text-ink">Status History Log</h3>
                    <ol className="mt-3 space-y-3 border-l-2 border-line pl-4">
                      {rpt.statusHistory.map((ev) => (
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
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Photo Lightbox */}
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
              src={lightboxImage.dataUrl}
              alt={lightboxImage.caption || lightboxImage.name}
              className="max-h-[70vh] w-full rounded-xl bg-paper object-contain"
            />
            {lightboxImage.caption && (
              <p className="mt-2 text-sm text-muted">{lightboxImage.caption}</p>
            )}
          </div>
        </div>
      )}

      {/* Resubmit Revision Modal */}
      {revisingReport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Resubmit ${revisingReport.id}`}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/60 p-4"
        >
          <form
            onSubmit={handleResubmit}
            className="card my-8 w-full max-w-2xl space-y-4 rounded-2xl p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-ink">
                  Update & Resubmit {revisingReport.id}
                </h2>
                <p className="text-xs text-muted">{revisingReport.taskTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setRevisingReport(null)}
                className="btn btn-ghost btn-sm"
              >
                Close
              </button>
            </div>

            <div>
              <label htmlFor="rev-summary" className="block text-sm font-semibold">
                Updated Work Summary
              </label>
              <textarea
                id="rev-summary"
                rows={3}
                value={revSummary}
                onChange={(e) => setRevSummary(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="rev-action" className="block text-sm font-semibold">
                  Technical Action Taken
                </label>
                <input
                  id="rev-action"
                  value={revAction}
                  onChange={(e) => setRevAction(e.target.value)}
                  className="input mt-1 text-sm"
                />
              </div>
              <div>
                <label htmlFor="rev-hours" className="block text-sm font-semibold">
                  Hours Spent
                </label>
                <input
                  id="rev-hours"
                  type="number"
                  min={0.25}
                  step={0.25}
                  value={revHours}
                  onChange={(e) => setRevHours(e.target.value)}
                  className="input mt-1 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="rev-materials" className="block text-sm font-semibold">
                Materials Used
              </label>
              <input
                id="rev-materials"
                value={revMaterials}
                onChange={(e) => setRevMaterials(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>

            <ImageUploadPreview images={revImages} onChange={setRevImages} />

            <div>
              <label htmlFor="rev-note" className="block text-sm font-semibold">
                Response Note to Supervisor
              </label>
              <input
                id="rev-note"
                value={revNote}
                onChange={(e) => setRevNote(e.target.value)}
                placeholder="e.g., Added ohm meter readings for pits A, B, and C."
                className="input mt-1 text-sm"
              />
            </div>

            {revError && (
              <p role="alert" className="text-sm font-medium text-alert">
                {revError}
              </p>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRevisingReport(null)}
                className="btn btn-ghost btn-sm"
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Resubmit Report
              </button>
            </div>
          </form>
        </div>
=======
import { Link } from "react-router-dom";
import { PageHeader } from "../../components/ui";
import { useWorkerData } from "../context/WorkerDataContext";

export function WorkerReportsPage() {
  const { loading, reports } = useWorkerData();

  if (loading) return <p className="text-muted">Loading reports...</p>;

  return (
    <div>
      <PageHeader title="Report History & Status Tracking" />
      {reports.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="text-muted">No completion reports submitted yet.</p>
          <Link to="/staff/worker/submit-report" className="btn btn-primary btn-sm mt-4">
            Submit a report
          </Link>
        </div>
      ) : (
        <ul className="grid gap-4">
          {reports.map((report) => (
            <li key={report.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{report.taskTitle}</h2>
                  <p className="mt-1 text-sm text-muted">
                    {new Date(report.submittedAt).toLocaleString()}
                    {report.reportRef ? ` · ${report.reportRef}` : ""}
                  </p>
                </div>
                <span className="pill bg-signal-soft text-signal">
                  {report.status.replace("_", " ")}
                </span>
              </div>
              <p className="mt-3">{report.summary}</p>
              <Link to={`/staff/worker/reports/${report.id}`} className="btn btn-ghost btn-sm mt-4">
                View report
              </Link>
            </li>
          ))}
        </ul>
>>>>>>> main
      )}
    </div>
  );
}
