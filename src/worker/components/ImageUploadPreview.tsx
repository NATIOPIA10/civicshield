import { useRef, useState } from "react";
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
  const [error, setError] = useState("");
  const [previewModal, setPreviewModal] = useState<ReportAttachmentImage | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError("");

    const remainingSlots = MAX_IMAGES - images.length;
    if (remainingSlots <= 0) {
      setError(`Maximum ${MAX_IMAGES} images allowed per completion report.`);
      return;
    }

    const incoming = Array.from(fileList).slice(0, remainingSlots);
    const created: ReportAttachmentImage[] = [];

    for (const file of incoming) {
      if (!ACCEPTED_TYPES.includes(file.type)) {
        setError("Only JPG, PNG, or WebP images are supported.");
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setError(`"${file.name}" exceeds 4 MB (${formatSize(file.size)}).`);
        continue;
      }

      try {
        const dataUrl = await readAsDataUrl(file);
        created.push({
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          size: file.size,
          dataUrl,
          caption: "",
          uploadedAt: new Date().toISOString(),
        });
      } catch {
        setError(`Could not read "${file.name}". Please choose another image.`);
      }
    }

    if (created.length > 0) {
      onChange([...images, ...created]);
    }
  };

  const removeImage = (id: string) => {
    onChange(images.filter((img) => img.id !== id));
    setError("");
  };

  const updateCaption = (id: string, caption: string) => {
    onChange(images.map((img) => (img.id === id ? { ...img, caption } : img)));
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="worker-report-images" className="block text-sm font-semibold">
          Completion Evidence Photos{" "}
          <span className="font-normal text-muted">
            ({images.length}/{MAX_IMAGES} uploaded)
          </span>
        </label>
        {images.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-xs font-semibold text-alert hover:underline"
          >
            Clear all photos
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
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      <div
        role="button"
        tabIndex={0}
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
          handleFiles(e.dataTransfer.files);
        }}
        className={`mt-2 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
          dragging
            ? "border-civic bg-civic-soft/60"
            : "border-line bg-paper hover:border-civic hover:bg-civic-soft/20"
        }`}
      >
        <span className="grid h-11 w-11 place-items-center rounded-full bg-civic-soft text-civic">
          <Icon name="camera" className="h-5 w-5" />
        </span>
        <p className="mt-2.5 text-sm font-semibold">
          Drag field photos here, or <span className="text-civic underline">browse files</span>
        </p>
        <p className="mt-1 text-xs text-muted">
          Supports JPG, PNG, WebP up to 4 MB each. Live previews are saved locally.
        </p>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-alert">
          {error}
        </p>
      )}

      {images.length > 0 && (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {images.map((img) => (
            <li
              key={img.id}
              className="rounded-xl border border-line bg-paper p-3"
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => setPreviewModal(img)}
                  aria-label={`Preview ${img.name}`}
                  className="group relative h-20 w-24 shrink-0 overflow-hidden rounded-lg border border-line bg-surface"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.caption || img.name}
                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                  />
                </button>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{img.name}</p>
                  <p className="text-xs text-muted">
                    {img.size === undefined ? "Size unavailable" : formatSize(img.size)}
                  </p>
                  <div className="mt-2 flex items-center gap-3 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setPreviewModal(img)}
                      className="text-civic hover:underline"
                    >
                      Enlarge
                    </button>
                    <button
                      type="button"
                      onClick={() => removeImage(img.id)}
                      className="text-alert hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>

              <input
                type="text"
                value={img.caption}
                onChange={(e) => updateCaption(img.id, e.target.value)}
                placeholder="Optional photo caption (e.g., After valve clamp install)"
                aria-label={`Caption for ${img.name}`}
                className="input mt-2.5 py-1.5 text-xs"
              />
            </li>
          ))}
        </ul>
      )}

      {previewModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Image preview: ${previewModal.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4"
          onClick={() => setPreviewModal(null)}
        >
          <div
            className="card max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-2xl p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-3">
              <p className="truncate text-sm font-bold">{previewModal.name}</p>
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                className="btn btn-ghost btn-sm"
                aria-label="Close image preview"
              >
                <Icon name="close" className="h-4 w-4" />
                Close
              </button>
            </div>
            <img
              src={previewModal.dataUrl}
              alt={previewModal.caption || previewModal.name}
              className="max-h-[70vh] w-full rounded-xl bg-paper object-contain"
            />
            {previewModal.caption && (
              <p className="mt-2 text-sm text-muted">{previewModal.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
