<<<<<<< HEAD
import { FormEvent, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Alert } from "../../components/ui";
import { ImageUploadPreview } from "../components/ImageUploadPreview";
import { ReportStatusBadge } from "../components/StatusBadge";
import { useWorkerData } from "../context/WorkerDataContext";
import type { CompletionReportStatus, ReportAttachmentImage } from "../types/worker";
import { WORKER_CATEGORY_META } from "../types/worker";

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

export function WorkerReportDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const { getReportById, resubmitCompletionReport } = useWorkerData();
  const report = getReportById(id);

  const [lightboxImage, setLightboxImage] = useState<ReportAttachmentImage | null>(null);
  const [editingRevision, setEditingRevision] = useState(false);
  const [revSummary, setRevSummary] = useState(report?.summary ?? "");
  const [revAction, setRevAction] = useState(report?.actionTaken ?? "");
  const [revMaterials, setRevMaterials] = useState(report?.materialsUsed ?? "");
  const [revHours, setRevHours] = useState(String(report?.hoursSpent ?? 1));
  const [revImages, setRevImages] = useState<ReportAttachmentImage[]>(report?.images ?? []);
  const [revNote, setRevNote] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(
    null
  );

  if (!report) {
    return (
      <div className="card rounded-2xl p-8 text-center">
        <h1 className="text-xl font-bold text-ink">Completion report not found</h1>
        <p className="mt-2 text-sm text-muted">
          The requested report does not exist or belongs to a different worker account.
        </p>
        <Link to="/staff/worker/reports" className="btn btn-primary btn-sm mt-5">
          Back to Report History
        </Link>
      </div>
    );
  }

  const activeStep = getStepIndex(report.status);

  const startRevisionEdit = () => {
    setRevSummary(report.summary);
    setRevAction(report.actionTaken);
    setRevMaterials(report.materialsUsed);
    setRevHours(String(report.hoursSpent));
    setRevImages(report.images);
    setRevNote("");
    setEditingRevision(true);
  };

  const handleResubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = resubmitCompletionReport({
      reportId: report.id,
      summary: revSummary,
      actionTaken: revAction,
      materialsUsed: revMaterials,
      hoursSpent: Number(revHours),
      images: revImages,
      revisionNote: revNote,
    });
    if (!res.ok) {
      setFeedback({ tone: "error", text: res.error ?? "Could not resubmit report." });
      return;
    }
    setEditingRevision(false);
    setFeedback({
      tone: "success",
      text: `Report ${report.id} updated and resubmitted for supervisor review.`,
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/staff/worker/reports" className="link inline-flex items-center gap-1.5 text-sm">
          &larr; Back to Report History
        </Link>
        <Link to={`/staff/worker/tasks/${report.taskId}`} className="btn btn-secondary btn-sm">
          Open Task {report.taskId}
        </Link>
      </div>

      {feedback && (
        <Alert tone={feedback.tone} role={feedback.tone === "error" ? "alert" : "status"}>
          {feedback.text}
        </Alert>
      )}

      {/* Header & Review Stepper */}
      <section className="card rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span className="font-mono font-bold text-civic">{report.id}</span>
              <span>·</span>
              <span>Citizen Ref {report.reportRef}</span>
              <span>·</span>
              <span>{WORKER_CATEGORY_META[report.category].label}</span>
            </div>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink">
              {report.taskTitle}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {report.area} · Submitted {new Date(report.submittedAt).toLocaleString()}
            </p>
          </div>
          <ReportStatusBadge status={report.status} />
        </div>

        <div className="mt-6 rounded-xl border border-line bg-paper p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
            Review Status Tracker
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {TRACKING_STEPS.map((step, index) => {
              const reached = index <= activeStep;
              const isRevisionStop =
                report.status === "revision_requested" && step.key === "under_review";
              const label =
                step.key === "approved" && report.status === "revision_requested"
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
                      {label}
                    </p>
                    <p className="text-[11px] text-muted">
                      {index === 0
                        ? new Date(report.submittedAt).toLocaleDateString()
                        : index === 1 && reached
                          ? report.reviewerName || "Supervisor"
                          : report.status === "approved"
                            ? "Verified & approved"
                            : "Awaiting completion"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Work Details & Photos */}
        <section className="card space-y-5 rounded-2xl p-6 lg:col-span-7">
          <div>
            <h2 className="text-lg font-bold text-ink">Work Summary</h2>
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
              <dt className="text-xs font-semibold text-muted">Last Updated</dt>
              <dd className="mt-1 text-ink">{new Date(report.updatedAt).toLocaleString()}</dd>
            </div>
          </dl>

          {report.reviewerComment && (
            <div
              className={`rounded-xl border px-4 py-3 text-sm ${
                report.status === "revision_requested"
                  ? "border-alert/30 bg-alert-soft text-alert"
                  : "border-civic/30 bg-civic-soft/50 text-ink"
              }`}
            >
              <p className="font-bold">
                Supervisor Note ({report.reviewerName || "Supervisor"}):
              </p>
              <p className="mt-0.5">{report.reviewerComment}</p>
              {report.status === "revision_requested" && !editingRevision && (
                <button
                  type="button"
                  onClick={startRevisionEdit}
                  className="btn btn-primary btn-sm mt-3"
                >
                  Update & Resubmit Report
                </button>
              )}
            </div>
          )}

          {editingRevision && (
            <form
              onSubmit={handleResubmit}
              className="space-y-4 rounded-xl border border-line bg-paper p-4"
            >
              <h3 className="text-base font-bold text-ink">Revise & Resubmit Report</h3>
              <div>
                <label htmlFor="detail-rev-summary" className="block text-sm font-semibold">
                  Updated Work Summary
                </label>
                <textarea
                  id="detail-rev-summary"
                  rows={3}
                  value={revSummary}
                  onChange={(e) => setRevSummary(e.target.value)}
                  className="input mt-1 text-sm"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="detail-rev-action" className="block text-sm font-semibold">
                    Technical Action Taken
                  </label>
                  <input
                    id="detail-rev-action"
                    value={revAction}
                    onChange={(e) => setRevAction(e.target.value)}
                    className="input mt-1 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="detail-rev-hours" className="block text-sm font-semibold">
                    Hours Spent
                  </label>
                  <input
                    id="detail-rev-hours"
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
                <label htmlFor="detail-rev-materials" className="block text-sm font-semibold">
                  Materials Used
                </label>
                <input
                  id="detail-rev-materials"
                  value={revMaterials}
                  onChange={(e) => setRevMaterials(e.target.value)}
                  className="input mt-1 text-sm"
                />
              </div>
              <ImageUploadPreview images={revImages} onChange={setRevImages} />
              <div>
                <label htmlFor="detail-rev-note" className="block text-sm font-semibold">
                  Response Note to Supervisor
                </label>
                <input
                  id="detail-rev-note"
                  value={revNote}
                  onChange={(e) => setRevNote(e.target.value)}
                  placeholder="Describe what was updated..."
                  className="input mt-1 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRevision(false)}
                  className="btn btn-ghost btn-sm"
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Resubmit Report
                </button>
              </div>
            </form>
          )}

          <div className="border-t border-line pt-4">
            <h3 className="text-sm font-bold text-ink">
              Evidence Photos ({report.images.length})
            </h3>
            {report.images.length === 0 ? (
              <p className="mt-2 text-xs text-muted">No photo attachments included.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-3">
                {report.images.map((img) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setLightboxImage(img)}
                    className="group overflow-hidden rounded-xl border border-line bg-paper text-left transition-shadow hover:shadow-md"
                  >
                    <img
                      src={img.dataUrl}
                      alt={img.caption || img.name}
                      className="h-28 w-40 object-cover transition-transform group-hover:scale-105"
                    />
                    <p className="max-w-40 truncate px-2.5 py-1.5 text-xs font-medium text-muted">
                      {img.caption || img.name}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Status History Timeline */}
        <section className="card rounded-2xl p-6 lg:col-span-5">
          <h2 className="text-lg font-bold text-ink">Status History Log</h2>
          <ol className="mt-4 space-y-4 border-l-2 border-line pl-4">
            {report.statusHistory.map((ev) => (
              <li key={ev.id} className="relative text-sm">
                <span
                  aria-hidden
                  className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-civic"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <ReportStatusBadge status={ev.status} />
                  <span className="text-xs font-semibold text-ink">{ev.actor}</span>
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  {new Date(ev.timestamp).toLocaleString()}
                </p>
                <p className="mt-1 text-xs text-ink">{ev.note}</p>
              </li>
            ))}
          </ol>
        </section>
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
=======
import { Link, useParams } from "react-router-dom";
import { Alert } from "../../components/ui";
import { useWorkerData } from "../context/WorkerDataContext";

export function WorkerReportDetailPage() {
  const { id = "" } = useParams();
  const { loading, getReportById } = useWorkerData();
  const report = getReportById(id);

  if (loading) return <p className="text-muted">Loading report...</p>;
  if (!report) return <Alert tone="error" role="alert">Report not found.</Alert>;

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/staff/worker/reports" className="link text-sm">Back to report history</Link>
      <h1 className="mt-2 text-3xl font-bold">{report.taskTitle}</h1>
      <p className="mt-2 text-muted">Submitted {new Date(report.submittedAt).toLocaleString()}</p>

      <section className="card mt-6 p-5">
        <h2 className="text-xl font-bold">Review Status Tracker</h2>
        <p className="mt-2">
          Current status: <span className="font-semibold">{report.status.replace("_", " ")}</span>
        </p>
        {report.reviewerComment && (
          <div className="mt-3 rounded-lg border border-line bg-paper p-3 text-sm">
            <p className="font-semibold">
              Reviewer Note ({report.reviewerName || "Service Provider"}):
            </p>
            <p className="mt-1 text-muted">{report.reviewerComment}</p>
          </div>
        )}
        <h3 className="mt-5 font-semibold">Status History Log</h3>
        <ol className="mt-3 grid gap-3 border-l-2 border-line pl-4">
          {report.statusHistory.map((event) => (
            <li key={event.id}>
              <p className="font-medium">{event.status.replace("_", " ")}</p>
              <p className="text-sm text-muted">{new Date(event.timestamp).toLocaleString()}</p>
              <p className="text-sm">{event.note}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="card mt-4 grid gap-4 p-5">
        <div>
          <h2 className="font-semibold">Work Completion Summary</h2>
          <p className="mt-1">{report.summary}</p>
        </div>
        <div>
          <h2 className="font-semibold">Technical Action Taken</h2>
          <p className="mt-1">{report.actionTaken || "—"}</p>
        </div>
        <div>
          <h2 className="font-semibold">Materials &amp; Parts Used</h2>
          <p className="mt-1">{report.materialsUsed || "—"}</p>
        </div>
        <p>Hours spent: {report.hoursSpent}</p>
        {report.images.length > 0 && (
          <div>
            <h2 className="font-semibold">Repair photos</h2>
            <ul className="mt-2 grid gap-3 sm:grid-cols-2">
              {report.images.map((image) => (
                <li key={image.id}>
                  {(image.dataUrl || image.data) && (
                    <img
                      src={image.dataUrl || image.data}
                      alt={image.name}
                      className="max-h-56 rounded object-cover"
                    />
                  )}
                  <p className="mt-1 text-sm">{image.name}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
>>>>>>> main
    </div>
  );
}
