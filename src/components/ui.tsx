import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Status } from "../types";

const TONE: Record<Status, string> = {
  submitted: "bg-line text-ink",
  under_review: "bg-info-soft text-info",
  incomplete: "bg-alert-soft text-alert",
  duplicate: "bg-line text-ink",
  assigned: "bg-info-soft text-info",
  in_progress: "bg-signal-soft text-signal",
  resolution_submitted: "bg-signal-soft text-signal",
  returned: "bg-alert-soft text-alert",
  closed: "bg-civic-soft text-civic-dark",
};

/** Soft colours for round initials (organizations, people). Pick one by index. */
export const AVATAR_TONES = ["bg-civic-soft text-civic-dark", "bg-info-soft text-info", "bg-signal-soft text-signal", "bg-alert-soft text-alert"];

export function StatusPill({ status }: { status: Status }) {
  const { t } = useTranslation();
  return <span className={`pill ${TONE[status]}`}>{t(`status.${status}`)}</span>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-prose text-muted">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

const ALERT: Record<"error" | "info" | "success", string> = {
  error: "border-alert/30 bg-alert-soft text-alert",
  info: "border-info/30 bg-info-soft text-info",
  success: "border-civic/30 bg-civic-soft text-civic-dark",
};

export function Alert({ tone = "info", role, children }: { tone?: "error" | "info" | "success"; role?: "alert" | "status"; children: ReactNode }) {
  return <div role={role} className={`rounded-lg border px-4 py-3 text-sm font-medium ${ALERT[tone]}`}>{children}</div>;
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="card flex min-h-32 items-center justify-center rounded-2xl p-6" role="status" aria-live="polite">
      <span className="mr-3 h-5 w-5 animate-spin rounded-full border-2 border-navy-soft border-t-navy" aria-hidden="true" />
      <span className="text-sm font-medium text-muted">{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-paper/60 px-6 py-10 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-navy-soft text-navy" aria-hidden="true">
        <span className="h-2.5 w-2.5 rounded-full bg-civic" />
      </span>
      <h2 className="mt-3 text-base font-bold">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-base font-bold">{title}</h2>
        {description && <div className="mt-1 text-sm text-muted">{description}</div>}
      </div>
      {action}
    </div>
  );
}

export interface ToastMessage {
  id: number;
  tone: "success" | "error" | "info";
  text: string;
}

export function ToastList({ toasts, onDismiss }: { toasts: ToastMessage[]; onDismiss: (id: number) => void }) {
  if (toasts.length === 0) return null;
  return (
    <div aria-live="polite" className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.tone === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${ALERT[toast.tone]}`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
            className="rounded px-1.5 py-0.5 text-xs font-bold opacity-75 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
      <div className="card w-full max-w-md rounded-2xl p-6 shadow-xl">
        <h2 id="confirm-dialog-title" className="text-lg font-bold">{title}</h2>
        <p className="mt-2 text-sm text-muted">{message}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCancel} disabled={busy} className="btn btn-ghost btn-sm">
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`btn btn-sm ${danger ? "btn-danger" : "btn-primary"}`}
          >
            {busy ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
