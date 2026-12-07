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
