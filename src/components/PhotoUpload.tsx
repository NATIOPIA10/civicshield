import { useRef, useState } from "react";
import { formatSize, readAsDataUrl, shrink } from "../imageUtils";
import { useTranslation } from "react-i18next";

export interface PhotoValue {
  name: string;
  size: number;
  preview: string; // data URL of the original, for the preview only
  data: Promise<string | null>; // reduced copy that the mock keeps
  file: File;
}

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;

interface Props {
  id: string;
  label: string;
  hint: string;
  optional?: boolean;
  value: PhotoValue | null;
  onChange: (v: PhotoValue | null) => void;
}

export default function PhotoUpload({ id, label, hint, optional = true, value, onChange }: Props) {
  const { t } = useTranslation("public");
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const take = async (file?: File | null) => {
    if (!file) return;
    if (!TYPES.includes(file.type)) return setError(t("Use a JPG, PNG or WebP photo."));
    const extension = file.name.split(".").pop()?.toLowerCase();
    const expectedExtension = file.type === "image/jpeg"
      ? ["jpg", "jpeg"]
      : file.type === "image/png"
        ? ["png"]
        : ["webp"];
    if (!extension || !expectedExtension.includes(extension)) {
      return setError(t("The file extension does not match the image type."));
    }
    if (file.size > MAX_BYTES) return setError(t("That photo is {{size}}. Choose one smaller than 5 MB.", { size: formatSize(file.size) }));
    if (file.size === 0) return setError(t("That file could not be read. Try another photo."));
    setError("");
    setBusy(true);
    try {
      const preview = await readAsDataUrl(file);
      onChange({ name: file.name, size: file.size, preview, data: shrink(preview), file });
    } catch {
      setError(t("That file could not be read. Try another photo."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p id={`${id}-label`} className="font-semibold">
        {label}
        {optional && <span className="ml-1 font-normal text-muted">{t("(optional)")}</span>}
      </p>

      <input
        ref={input}
        id={id}
        type="file"
        accept={TYPES.join(",")}
        aria-labelledby={`${id}-label`}
        className="peer sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // lets the same file be chosen again after removing it
          take(file);
        }}
      />

      {value ? (
        <div className="mt-3 flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-line bg-paper p-3">
          <img
            src={value.preview}
            alt={t("Selected photo preview")}
            className="h-20 w-20 shrink-0 rounded-lg border border-line object-cover"
          />
          <div className="min-w-0 flex-1 overflow-hidden">
            <p
              title={value.name}
              className="line-clamp-2 break-all text-sm font-medium leading-snug text-ink"
            >
              {value.name}
            </p>
            <p className="mt-1 text-xs tabular-nums text-muted">{formatSize(value.size)}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5 text-sm">
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="link whitespace-nowrap font-medium"
            >
              {t("Replace")}
            </button>
            <button
              type="button"
              onClick={() => { onChange(null); setError(""); }}
              className="whitespace-nowrap font-medium text-alert underline"
            >
              {t("Remove")}
            </button>
          </div>
        </div>
      ) : (
        <label
          htmlFor={id}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); take(e.dataTransfer.files?.[0]); }}
          className={`mt-3 flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-civic ${
            dragging ? "border-civic bg-civic-soft/40" : "border-line bg-paper/60 hover:border-civic hover:bg-paper"
          }`}
        >
          <span className="grid h-11 w-11 place-items-center rounded-full bg-civic-soft text-civic" aria-hidden>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5V18a2 2 0 002 2h14a2 2 0 002-2v-1.5M12 15V4m0 0L8 8m4-4l4 4" />
            </svg>
          </span>
          <span className="text-sm font-medium">{t("Drag a photo here, or")} <span className="link">{t("choose a file")}</span></span>
          <span className="max-w-sm text-xs leading-relaxed text-muted">{hint}</span>
        </label>
      )}

      {busy && <p className="mt-2 text-sm text-muted" aria-live="polite">{t("Preparing photo...")}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-alert">{error}</p>}
    </div>
  );
}
