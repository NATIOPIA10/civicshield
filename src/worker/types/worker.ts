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
  preferences: WorkerPreferences;
}

export interface TaskChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export type WorkerChecklistItem = TaskChecklistItem;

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
  reportArea?: string;
  reportDescription?: string;
  reportLat?: number;
  reportLng?: number;
  reportPhoto?: string;
  reportStatus?: string;
  title: string;
  description: string;
  category: WorkerCategory;
  priority: WorkerTaskPriority;
  status: TaskStatus;
  progressPercent: number;
  area: string;
  addressDetails: string;
  lat?: number;
  lng?: number;
  shift?: string;
  assignedBy: string;
  assignedAt: string;
  dueDate?: string | null;
  updatedAt: string;
  completedAt?: string;
  safetyEquipment: string[];
  checklist: TaskChecklistItem[];
  updates: TaskProgressUpdate[];
}

export interface ReportAttachmentImage {
  id: string;
  name: string;
  data?: string;
  dataUrl?: string;
  caption?: string;
  type?: string;
  size?: number;
  uploadedAt?: string;
}

export type WorkerReportStatus =
  | "submitted"
  | "under_review"
  | "approved"
  | "revision_requested";

export interface WorkerCompletionReport {
  id: string;
  workerId: string;
  taskId: string;
  taskTitle: string;
  reportRef?: string;
  category: WorkerCategory;
  area: string;
  summary: string;
  actionTaken: string;
  materialsUsed: string;
  hoursSpent: number;
  completedAt: string;
  submittedAt: string;
  updatedAt: string;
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
}

export interface WorkerNotificationItem {
  id: string;
  workerId: string;
  title: string;
  message: string;
  kind: "task_assigned" | "task_due" | "report_status" | "system";
  isRead: boolean;
  createdAt: string;
  relatedTaskId?: string;
  relatedReportId?: string;
}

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
