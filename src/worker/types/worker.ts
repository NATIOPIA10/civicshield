export type WorkerCategory = "electricity" | "water" | "telecom" | "infrastructure";

export type WorkerAvailability = "on_duty" | "in_field" | "on_break" | "off_duty";

export type TaskStatus = "pending" | "in_progress" | "on_hold" | "completed";

export type TaskPriority = "low" | "medium" | "high" | "urgent";

export type CompletionReportStatus =
  | "submitted"
  | "under_review"
  | "approved"
  | "rejected"
  | "revision_requested";

export type NotificationKind = "task_assigned" | "task_due" | "report_status" | "system";

export interface WorkerAccount {
  id: string;
  badgeNumber: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  emergencyContact: string;
  department: string;
  category: WorkerCategory;
  position: string;
  assignedZone: string;
  availability: WorkerAvailability;
  shiftHours: string;
  joinedAt: string;
  preferences: {
    emailAlerts: boolean;
    urgentPushAlerts: boolean;
    compactTaskCards: boolean;
  };
}

export interface StoredWorkerAccount extends WorkerAccount {
  password: string;
}

export interface TaskChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface TaskProgressUpdate {
  id: string;
  timestamp: string;
  status: TaskStatus;
  progressPercent: number;
  note: string;
  authorName: string;
}

export interface WorkerAssignedTask {
  id: string;
  workerId: string;
  reportRef: string;
  title: string;
  description: string;
  category: WorkerCategory;
  priority: TaskPriority;
  status: TaskStatus;
  progressPercent: number;
  area: string;
  addressDetails: string;
  coordinates?: { lat: number; lng: number };
  assignedBy: string;
  assignedAt: string;
  dueDate: string;
  updatedAt: string;
  completedAt?: string;
  safetyEquipment: string[];
  checklist: TaskChecklistItem[];
  updates: TaskProgressUpdate[];
}

export interface ReportAttachmentImage {
  id: string;
  name: string;
  size: number;
  dataUrl: string;
  caption: string;
  uploadedAt: string;
}

export interface ReportStatusEvent {
  id: string;
  status: CompletionReportStatus;
  timestamp: string;
  actor: string;
  note: string;
}

export interface WorkerCompletionReport {
  id: string;
  workerId: string;
  taskId: string;
  taskTitle: string;
  reportRef: string;
  category: WorkerCategory;
  area: string;
  summary: string;
  actionTaken: string;
  materialsUsed: string;
  hoursSpent: number;
  completedAt: string;
  submittedAt: string;
  updatedAt: string;
  status: CompletionReportStatus;
  reviewerName?: string;
  reviewerComment?: string;
  images: ReportAttachmentImage[];
  statusHistory: ReportStatusEvent[];
}

export interface WorkerNotificationItem {
  id: string;
  workerId: string;
  title: string;
  message: string;
  kind: NotificationKind;
  isRead: boolean;
  createdAt: string;
  relatedTaskId?: string;
  relatedReportId?: string;
}

export const WORKER_CATEGORY_META: Record<
  WorkerCategory,
  { label: string; department: string }
> = {
  electricity: { label: "Electricity", department: "Dilla Electric Utility" },
  water: { label: "Water Supply", department: "Dilla Water & Sewerage" },
  telecom: { label: "Telecommunications", department: "Dilla Telecom Field Ops" },
  infrastructure: { label: "Roads & Infrastructure", department: "City Civil Maintenance" },
};

export const AVAILABILITY_META: Record<
  WorkerAvailability,
  { label: string; toneClass: string }
> = {
  on_duty: { label: "On Duty", toneClass: "bg-civic-soft text-civic-dark" },
  in_field: { label: "In the Field", toneClass: "bg-info-soft text-info" },
  on_break: { label: "On Break", toneClass: "bg-signal-soft text-signal" },
  off_duty: { label: "Off Duty", toneClass: "bg-line text-muted" },
};
