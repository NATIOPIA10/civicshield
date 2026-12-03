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
  needs_clarification: "bg-alert-soft text-alert",
  accepted: "bg-info-soft text-info",
  work_planning: "bg-info-soft text-info",
  pending_inspection: "bg-signal-soft text-signal",
  more_evidence_required: "bg-alert-soft text-alert",
  resolved: "bg-civic-soft text-civic-dark",
  reopened: "bg-alert-soft text-alert",
  rejected: "bg-alert-soft text-alert",
  duplicate_linked: "bg-line text-ink",
  withdrawn: "bg-line text-muted",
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
