import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/icons";
import { formatSize, readAsDataUrl } from "../../imageUtils";
import type { ReportAttachmentImage } from "../types/worker";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_IMAGES = 5;

interface ImageUploadPreviewProps {
  images: ReportAttachmentImage[];
  onChange: (next: ReportAttachmentImage[]) => void;
}

export function ImageUploadPreview({ images, onChange }: ImageUploadPreviewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const previewModal =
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

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError("");

    const remainingSlots = MAX_IMAGES - images.length;
    if (remainingSlots <= 0) {
      setError(`Maximum ${MAX_IMAGES} repair photos allowed per report.`);
      return;
    }

    const incoming = Array.from(fileList).slice(0, remainingSlots);
    const created: ReportAttachmentImage[] = [];
    const errors: string[] = [];

    if (fileList.length > remainingSlots) {
      errors.push(
        `Only ${remainingSlots} more photo${remainingSlots === 1 ? "" : "s"} could be added (max ${MAX_IMAGES}).`
      );
    }

    setBusy(true);
    try {
      for (const file of incoming) {
        if (!ACCEPTED_TYPES.includes(file.type)) {
          errors.push(`"${file.name}" skipped — use JPG, PNG, or WebP.`);
          continue;
        }
        if (file.size > MAX_FILE_BYTES) {
          errors.push(
            `"${file.name}" exceeds 4 MB (${formatSize(file.size)}).`
          );
          continue;
        }

        try {
          const dataUrl = await readAsDataUrl(file);
          created.push({
            id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            type: file.type,
            size: file.size,
            data: dataUrl,
            dataUrl,
            caption: "",
            uploadedAt: new Date().toISOString(),
          });
        } catch {
          errors.push(`Could not read "${file.name}". Please choose another image.`);
        }
      }
    } finally {
      setBusy(false);
    }

    if (errors.length > 0) {
      setError(errors[0]);
    }
    if (created.length > 0) {
      onChange([...images, ...created]);
    }
  };

  const removeImage = (id: string) => {
    const next = images.filter((img) => img.id !== id);
    onChange(next);
    setError("");
    if (previewIndex !== null && previewIndex >= next.length) {
      setPreviewIndex(next.length > 0 ? next.length - 1 : null);
    }
  };

  const makeCover = (id: string) => {
    const index = images.findIndex((img) => img.id === id);
    if (index <= 0) return;
    const picked = images[index];
    onChange([picked, ...images.filter((img) => img.id !== id)]);
  };

  const updateCaption = (id: string, caption: string) => {
    onChange(images.map((img) => (img.id === id ? { ...img, caption } : img)));
  };

  const getSrc = (img: ReportAttachmentImage) => img.dataUrl ?? img.data ?? "";
  const isFull = images.length >= MAX_IMAGES;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label htmlFor="worker-report-images" className="block text-sm font-semibold text-ink">
            Repair photos
          </label>
          <span
            className={`pill ${
              isFull ? "bg-signal-soft text-signal" : "bg-civic-soft text-civic-dark"
            }`}
          >
            {images.length}/{MAX_IMAGES}
          </span>
        </div>
        {images.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange([]);
              setPreviewIndex(null);
              setError("");
            }}
            className="text-xs font-semibold text-alert hover:underline"
          >
            Clear all
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        id="worker-report-images"
        type="file"
        multiple
        accept={ACCEPTED_TYPES.join(",")}
        className="sr-only"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Upload Dropzone */}
      {!isFull && (
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload repair photos"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 text-center transition-all ${
            images.length === 0 ? "py-9" : "py-5"
          } ${
            dragging
              ? "scale-[1.01] border-civic bg-civic-soft/60 shadow-sm"
              : "border-line bg-paper hover:border-civic hover:bg-civic-soft/25"
          }`}
        >
          <span
            className={`grid h-12 w-12 place-items-center rounded-2xl transition-colors ${
              dragging ? "bg-civic text-white" : "bg-civic-soft text-civic"
            }`}
          >
            <Icon name="camera" className="h-6 w-6" />
          </span>
          <p className="mt-3 text-sm font-semibold text-ink">
            {dragging
              ? "Drop photos here to attach"
              : images.length === 0
                ? "Add photos of the completed repair"
                : "Add more repair photos"}
          </p>
          <p className="mt-1 text-xs text-muted">
            Drag &amp; drop here, or <span className="font-semibold text-civic underline">browse files</span>
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-muted">
            <span className="rounded-md border border-line bg-surface px-2 py-0.5">JPG · PNG · WebP</span>
            <span className="rounded-md border border-line bg-surface px-2 py-0.5">Max 4 MB each</span>
            <span className="rounded-md border border-line bg-surface px-2 py-0.5">Up to {MAX_IMAGES} photos</span>
          </div>
        </div>
      )}

      {busy && (
        <div className="flex items-center gap-2 text-xs font-medium text-muted" aria-live="polite">
          <span
            aria-hidden="true"
            className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-civic border-t-transparent"
          />
          <span>Preparing photos...</span>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-alert/25 bg-alert-soft px-3 py-2 text-xs font-medium text-alert"
        >
          {error}
        </p>
      )}

      {/* Photo Grid */}
      {images.length > 0 && (
        <ul className="grid gap-3.5 sm:grid-cols-2">
          {images.map((img, index) => {
            const src = getSrc(img);
            const isCover = index === 0;
            return (
              <li
                key={img.id}
                className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-paper">
                  {src ? (
                    <button
                      type="button"
                      onClick={() => setPreviewIndex(index)}
                      aria-label={`Preview ${img.name}`}
                      className="group block h-full w-full text-left"
                    >
                      <img
                        src={src}
                        alt={img.caption || img.name}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    </button>
                  ) : (
                    <div className="grid h-full w-full place-items-center text-muted">
                      <Icon name="camera" className="h-6 w-6" />
                    </div>
                  )}

                  {isCover && (
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-civic px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm">
                      Main evidence
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => removeImage(img.id)}
                    aria-label={`Remove ${img.name}`}
                    className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-ink/70 text-white backdrop-blur-sm transition-colors hover:bg-alert"
                  >
                    <Icon name="close" className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-2.5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{img.name}</p>
                      <p className="text-xs text-muted">
                        {img.size === undefined ? "Image attached" : formatSize(img.size)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setPreviewIndex(index)}
                        className="text-civic hover:underline"
                      >
                        View
                      </button>
                      {!isCover && (
                        <button
                          type="button"
                          onClick={() => makeCover(img.id)}
                          className="text-navy hover:underline"
                        >
                          Set main
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={img.caption ?? ""}
                    onChange={(e) => updateCaption(img.id, e.target.value)}
                    placeholder="Add caption (e.g., After pipe joint repair)"
                    aria-label={`Caption for ${img.name}`}
                    className="input py-1.5 text-xs"
                  />
                </div>
              </li>
            );
          })}

          {!isFull && (
            <li>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="flex h-full min-h-[190px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-paper p-4 text-center text-muted transition-colors hover:border-civic hover:bg-civic-soft/25 hover:text-civic"
              >
                <span className="grid h-10 w-10 place-items-center rounded-full bg-surface shadow-sm">
                  <Icon name="plus" className="h-5 w-5" />
                </span>
                <span className="text-sm font-semibold">Add another photo</span>
                <span className="text-xs">{MAX_IMAGES - images.length} remaining</span>
              </button>
            </li>
          )}
        </ul>
      )}

      {/* Fullscreen Lightbox Preview */}
      {previewModal && previewIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Image preview: ${previewModal.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/75 p-4 backdrop-blur-sm"
          onClick={() => setPreviewIndex(null)}
        >
          <div
            className="card max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{previewModal.name}</p>
                <p className="text-xs text-muted">
                  Photo {previewIndex + 1} of {images.length}
                  {previewModal.size !== undefined ? ` · ${formatSize(previewModal.size)}` : ""}
                  {previewIndex === 0 ? " · Main evidence photo" : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewIndex(null)}
                className="btn btn-ghost btn-sm shrink-0"
                aria-label="Close image preview"
              >
                <Icon name="close" className="h-4 w-4" />
                Close
              </button>
            </div>

            <div className="relative overflow-hidden rounded-xl bg-paper">
              <img
                src={getSrc(previewModal)}
                alt={previewModal.caption || previewModal.name}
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

            {previewModal.caption && (
              <p className="mt-3 text-sm text-ink">{previewModal.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
