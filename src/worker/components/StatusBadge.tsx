<<<<<<< HEAD
import type {
  CompletionReportStatus,
  TaskPriority,
  TaskStatus,
  WorkerAvailability,
} from "../types/worker";
import { AVAILABILITY_META } from "../types/worker";

const TASK_STATUS_STYLE: Record<TaskStatus, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-signal-soft text-signal dark:text-amber-200" },
  in_progress: { label: "In Progress", cls: "bg-info-soft text-info dark:text-sky-200" },
  on_hold: { label: "On Hold", cls: "bg-line text-ink" },
  completed: { label: "Completed", cls: "bg-civic-soft text-civic-dark dark:text-emerald-200" },
};

const PRIORITY_STYLE: Record<TaskPriority, { label: string; cls: string }> = {
  low: { label: "Low", cls: "bg-paper text-muted border border-line" },
  medium: { label: "Medium", cls: "bg-info-soft text-info dark:text-sky-200" },
  high: { label: "High", cls: "bg-signal-soft text-signal dark:text-amber-200" },
  urgent: { label: "Urgent", cls: "bg-alert-soft text-alert dark:text-rose-200" },
};

const REPORT_STATUS_STYLE: Record<CompletionReportStatus, { label: string; cls: string }> = {
  submitted: { label: "Submitted", cls: "bg-info-soft text-info dark:text-sky-200" },
  under_review: { label: "Under Review", cls: "bg-signal-soft text-signal dark:text-amber-200" },
  approved: { label: "Approved", cls: "bg-civic-soft text-civic-dark dark:text-emerald-200" },
  rejected: { label: "Rejected", cls: "bg-alert-soft text-alert dark:text-rose-200" },
  revision_requested: {
    label: "Revision Requested",
    cls: "bg-alert-soft text-alert dark:text-rose-200",
  },
};

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const cfg = TASK_STATUS_STYLE[status];
  return <span className={`pill ${cfg.cls}`}>{cfg.label}</span>;
}

export function TaskPriorityBadge({ priority }: { priority: TaskPriority }) {
  const cfg = PRIORITY_STYLE[priority];
  return <span className={`pill ${cfg.cls}`}>{cfg.label}</span>;
}

export function ReportStatusBadge({ status }: { status: CompletionReportStatus }) {
  const cfg = REPORT_STATUS_STYLE[status];
  return <span className={`pill ${cfg.cls}`}>{cfg.label}</span>;
}

export function AvailabilityBadge({ availability }: { availability: WorkerAvailability }) {
  const cfg = AVAILABILITY_META[availability];
  return <span className={`pill ${cfg.toneClass}`}>{cfg.label}</span>;
}
=======
import type { WorkerTaskPriority } from "../../types";
import type { WorkerAvailability, WorkerReportStatus, WorkerTaskState } from "../types/worker";
import { workerPriorityLabel } from "../types/worker";

const PRIORITY_CLASSES: Record<WorkerTaskPriority, string> = {
  low: "bg-paper text-muted",
  medium: "bg-info-soft text-info",
  high: "bg-signal-soft text-signal",
  urgent: "bg-alert-soft text-alert",
};

const STATUS_CLASSES: Record<WorkerTaskState, string> = {
  pending: "bg-signal-soft text-signal",
  in_progress: "bg-info-soft text-info",
  on_hold: "bg-paper text-muted",
  completed: "bg-civic-soft text-civic-dark",
};

export function TaskPriorityBadge({ priority }: { priority: WorkerTaskPriority }) {
  return <span className={`pill ${PRIORITY_CLASSES[priority]}`}>{workerPriorityLabel(priority)}</span>;
}

export function TaskStatusBadge({ status }: { status: WorkerTaskState }) {
  const label = status === "in_progress" ? "In progress" : status === "on_hold" ? "On hold" : status;
  return <span className={`pill ${STATUS_CLASSES[status]}`}>{label}</span>;
}

const AVAILABILITY_LABELS: Record<WorkerAvailability, string> = {
  on_duty: "On Duty",
  in_field: "In Field",
  on_break: "On Break",
  off_duty: "Off Duty",
  on_leave: "On Leave",
};

const AVAILABILITY_CLASSES: Record<WorkerAvailability, string> = {
  on_duty: "bg-civic-soft text-civic-dark",
  in_field: "bg-info-soft text-info",
  on_break: "bg-signal-soft text-signal",
  off_duty: "bg-paper text-muted",
  on_leave: "bg-alert-soft text-alert",
};

export function AvailabilityBadge({ availability }: { availability: WorkerAvailability }) {
  return (
    <span className={`pill ${AVAILABILITY_CLASSES[availability]}`}>
      {AVAILABILITY_LABELS[availability]}
    </span>
  );
}

const REPORT_STATUS_STYLE: Record<WorkerReportStatus, { label: string; cls: string }> = {
  submitted: { label: "Submitted", cls: "bg-info-soft text-info" },
  under_review: { label: "Under Review", cls: "bg-signal-soft text-signal" },
  approved: { label: "Approved", cls: "bg-civic-soft text-civic-dark" },
  revision_requested: { label: "Revision Requested", cls: "bg-alert-soft text-alert" },
};

export function ReportStatusBadge({ status }: { status: WorkerReportStatus }) {
  const cfg = REPORT_STATUS_STYLE[status];
  return <span className={`pill ${cfg.cls}`}>{cfg.label}</span>;
}
>>>>>>> main
