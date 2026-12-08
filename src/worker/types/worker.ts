<<<<<<< HEAD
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
=======
import { CATEGORIES } from "../../types";
import type { CategoryId, WorkerTaskPriority, WorkerTaskStatus } from "../../types";

export type WorkerCategory = CategoryId;
export type WorkerAvailability = "on_duty" | "in_field" | "on_break" | "off_duty" | "on_leave";
export type TaskStatus = WorkerTaskStatus | "on_hold";
export type WorkerTaskState = TaskStatus;

export interface WorkerPreferences {
  emailAlerts: boolean;
  urgentPushAlerts: boolean;
  compactTaskCards: boolean;
}
>>>>>>> main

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
<<<<<<< HEAD
  preferences: {
    emailAlerts: boolean;
    urgentPushAlerts: boolean;
    compactTaskCards: boolean;
  };
}

export interface StoredWorkerAccount extends WorkerAccount {
  password: string;
=======
  preferences: WorkerPreferences;
>>>>>>> main
}

export interface TaskChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

<<<<<<< HEAD
=======
export type WorkerChecklistItem = TaskChecklistItem;

>>>>>>> main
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
<<<<<<< HEAD
  priority: TaskPriority;
=======
  priority: WorkerTaskPriority;
>>>>>>> main
  status: TaskStatus;
  progressPercent: number;
  area: string;
  addressDetails: string;
<<<<<<< HEAD
  coordinates?: { lat: number; lng: number };
  assignedBy: string;
  assignedAt: string;
  dueDate: string;
=======
  lat?: number;
  lng?: number;
  shift?: string;
  assignedBy: string;
  assignedAt: string;
  dueDate?: string | null;
>>>>>>> main
  updatedAt: string;
  completedAt?: string;
  safetyEquipment: string[];
  checklist: TaskChecklistItem[];
  updates: TaskProgressUpdate[];
}

export interface ReportAttachmentImage {
  id: string;
  name: string;
<<<<<<< HEAD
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
=======
  data?: string;
  dataUrl?: string;
  caption?: string;
  type?: string;
  size?: number;
}

export type WorkerReportStatus =
  | "submitted"
  | "under_review"
  | "approved"
  | "revision_requested";
>>>>>>> main

export interface WorkerCompletionReport {
  id: string;
  workerId: string;
  taskId: string;
  taskTitle: string;
<<<<<<< HEAD
  reportRef: string;
=======
  reportRef?: string;
>>>>>>> main
  category: WorkerCategory;
  area: string;
  summary: string;
  actionTaken: string;
  materialsUsed: string;
  hoursSpent: number;
  completedAt: string;
  submittedAt: string;
  updatedAt: string;
<<<<<<< HEAD
  status: CompletionReportStatus;
  reviewerName?: string;
  reviewerComment?: string;
  images: ReportAttachmentImage[];
  statusHistory: ReportStatusEvent[];
=======
  status: WorkerReportStatus;
  reviewerName?: string;
  reviewerComment?: string;
  images: ReportAttachmentImage[];
  statusHistory: {
    id: string;
    status: WorkerReportStatus;
    timestamp: string;
    actor: string;
    note: string;
  }[];
>>>>>>> main
}

export interface WorkerNotificationItem {
  id: string;
  workerId: string;
  title: string;
  message: string;
<<<<<<< HEAD
  kind: NotificationKind;
=======
  kind: "task_assigned" | "task_due" | "report_status" | "system";
>>>>>>> main
  isRead: boolean;
  createdAt: string;
  relatedTaskId?: string;
  relatedReportId?: string;
}

<<<<<<< HEAD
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
=======
export interface WorkerCategoryMeta {
  label: string;
  department: string;
}

const DEPARTMENTS: Record<CategoryId, string> = {
  electricity: "Electricity Services",
  water: "Water Services",
  telecom: "Telecommunications",
  infrastructure: "Public Infrastructure",
};

export const WORKER_CATEGORY_META: Record<CategoryId, WorkerCategoryMeta> =
  Object.fromEntries(
    CATEGORIES.map((category) => [
      category.id,
      { label: category.label, department: DEPARTMENTS[category.id] },
    ])
  ) as Record<CategoryId, WorkerCategoryMeta>;

export function isWorkerTaskOverdue(
  dueDate: string | null | undefined,
  status: TaskStatus
): boolean {
  return Boolean(dueDate && status !== "completed" && new Date(dueDate).getTime() < Date.now());
}

export function workerPriorityLabel(priority: WorkerTaskPriority): string {
  return priority.charAt(0).toUpperCase() + priority.slice(1);
}
>>>>>>> main
