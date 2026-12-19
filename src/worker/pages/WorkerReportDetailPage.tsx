import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Icon } from "../../components/icons";
import { Alert } from "../../components/ui";
import { formatSize } from "../../imageUtils";
import { useWorkerData } from "../context/WorkerDataContext";

export function WorkerReportDetailPage() {
  const { id = "" } = useParams();
  const { loading, getReportById } = useWorkerData();
  const report = getReportById(id);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const images = report?.images ?? [];
  const previewImage =
    previewIndex !== null && images[previewIndex] ? images[previewIndex] : null;

  useEffect(() => {
    if (previewIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPreviewIndex(null);
      } else if (event.key === "ArrowRight" && images.length > 1) {
        setPreviewIndex((current) =>
          current === null ? null : (current + 1) % images.length
        );
      } else if (event.key === "ArrowLeft" && images.length > 1) {
        setPreviewIndex((current) =>
          current === null ? null : (current - 1 + images.length) % images.length
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [images.length, previewIndex]);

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
        {images.length > 0 && (
          <div className="border-t border-line pt-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Repair photos</h2>
              <span className="pill bg-civic-soft text-civic-dark">
                {images.length} {images.length === 1 ? "photo" : "photos"}
              </span>
            </div>
            <ul className="mt-3 grid gap-3.5 sm:grid-cols-2">
              {images.map((image, index) => {
                const src = image.dataUrl || image.data || "";
                return (
                  <li
                    key={image.id}
                    className="overflow-hidden rounded-2xl border border-line bg-paper shadow-sm transition-shadow hover:shadow-md"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewIndex(index)}
                      aria-label={`Preview ${image.name}`}
                      className="group relative block aspect-[16/10] w-full overflow-hidden bg-surface text-left"
                    >
                      {src ? (
                        <img
                          src={src}
                          alt={image.caption || image.name}
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-muted">
                          <Icon name="camera" className="h-6 w-6" />
                        </div>
                      )}
                      {index === 0 && (
                        <span className="absolute left-2.5 top-2.5 rounded-full bg-civic px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm">
                          Main evidence
                        </span>
                      )}
                    </button>
                    <div className="p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-ink">{image.name}</p>
                        {image.size !== undefined && (
                          <span className="shrink-0 text-xs text-muted">{formatSize(image.size)}</span>
                        )}
                      </div>
                      {image.caption && (
                        <p className="mt-1 text-xs text-muted">{image.caption}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {previewImage && previewIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Image preview: ${previewImage.name}`}
          onClick={() => setPreviewIndex(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/75 p-4 backdrop-blur-sm"
        >
          <div
            className="card max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{previewImage.name}</p>
                <p className="text-xs text-muted">
                  Photo {previewIndex + 1} of {images.length}
                  {previewImage.size !== undefined ? ` · ${formatSize(previewImage.size)}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewIndex(null)}
                className="btn btn-ghost btn-sm shrink-0"
              >
                <Icon name="close" className="h-4 w-4" />
                Close
              </button>
            </div>
            <div className="relative overflow-hidden rounded-xl bg-paper">
              <img
                src={previewImage.dataUrl || previewImage.data || ""}
                alt={previewImage.caption || previewImage.name}
                className="max-h-[65vh] w-full object-contain"
              />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photo"
                    onClick={() =>
                      setPreviewIndex((previewIndex - 1 + images.length) % images.length)
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-ink/70 px-3 py-2 text-sm font-bold text-white backdrop-blur-sm hover:bg-ink"
                  >
                    &larr;
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    onClick={() => setPreviewIndex((previewIndex + 1) % images.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-ink/70 px-3 py-2 text-sm font-bold text-white backdrop-blur-sm hover:bg-ink"
                  >
                    &rarr;
                  </button>
                </>
              )}
            </div>
            {previewImage.caption && (
              <p className="mt-3 text-sm text-ink">{previewImage.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
