export type CategoryId = "electricity" | "water" | "telecom" | "infrastructure";

export const CATEGORIES: { id: CategoryId; label: string; hint: string }[] = [
  { id: "electricity", label: "Electricity", hint: "Power cuts, fallen lines, faulty transformers" },
  { id: "water", label: "Water supply", hint: "No water, leaks, burst pipes" },
  { id: "telecom", label: "Network and telecommunications", hint: "No signal, internet or phone line faults" },
  { id: "infrastructure", label: "Construction and public infrastructure", hint: "Damaged roads, drainage, public structures" },
];

/** Internal workflow states. Working assumption until requirements are confirmed. */
export type Status =
  | "submitted"
  | "under_review"
  | "incomplete"
  | "duplicate"
  | "assigned"
  | "in_progress"
  | "resolution_submitted"
  | "returned"
  | "closed";

export interface StatusEvent {
  status: Status;
  at: string; // ISO date
}

/** Full record. Only staff-facing code may use this shape. */
export interface Report {
  id: string;
  trackingCode: string;
  category: CategoryId;
  originalCategory?: CategoryId; // what the reporter chose, kept even if the administrator corrects it
  description: string;
  area: string;
  lat?: number;
  lng?: number;
  photoName?: string;
  photoData?: string;
  hidePhoto?: boolean; // administrator hides the photo from the public page
  hideLocation?: boolean; // administrator hides the location link from the public page
  hideDescription?: boolean;
  hideArea?: boolean;
  hideEvidence?: boolean; // administrator hides the provider's repair photo from the public page
  status: Status;
  history: StatusEvent[];
  orgId?: string;
  notes?: { by: string; text: string; at: string }[];
  resolution?: { summary: string; evidenceName?: string; evidenceData?: string; at: string };
  feedback?: { rating: number; comment?: string; at: string };
  createdAt: string;
}

export interface StaffReportListItem {
  id: string;
  category: CategoryId;
  description: string;
  area: string;
  lat?: number | null;
  lng?: number | null;
  status: Status;
  orgId?: string | null;
  organizationName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StaffReportManagementQuery {
  datePreset?: string;
  date?: string;
  weekOf?: string;
  year?: number;
  month?: number;
  day?: number;
  startDate?: string;
  endDate?: string;
  search?: string;
  statuses?: Status[];
  category?: CategoryId | "all";
  institution?: string;
  location?: string;
  resolutionStatus?: "resolved" | "unresolved" | "";
  ordering: string;
  page: number;
}

export interface StaffReportManagementResult {
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
  availableYears: number[];
  reportDates: string[];
  results: StaffReportListItem[];
  summary: {
    submitted: number;
    awaitingReview: number;
    assigned: number;
    inProgress: number;
    awaitingApproval: number;
    returned: number;
    resolved: number;
    byStatus: Partial<Record<Status, number>>;
  };
}

export type ReportDateFilter =
  | { mode: "all" }
  | { mode: "year"; year: number }
  | { mode: "month"; year: number; month: number }
  | { mode: "date"; date: string }
  | { mode: "week"; weekOf: string }
  | { mode: "range"; startDate: string; endDate: string };

export interface NewReportInput {
  category: CategoryId;
  description: string;
  area: string;
  lat?: number;
  lng?: number;
  photoName?: string;
  photoData?: string;
  photoFile?: File;
}

/** What a citizen may see. No internal notes, no staff or institution details. */
export interface PublicReportView {
  id: string;
  category: CategoryId;
  status: Status;
  description: string;
  area: string;
  submittedAt: string;
  lastUpdatedAt: string;
  statusLabel: string;
  organizationName?: string | null;
  isResolved: boolean;
  timeline: { status: Status; label: string; at: string; description: string }[];
  resolution?: string | null;
  resolutionDate?: string | null;
  evidenceUrl?: string | null;
  categoryChanged?: boolean; // true when the administration corrected the category
  feedbackGiven: boolean;
}

export type IssueGroup = "under_review" | "being_fixed" | "solved";

/** One entry on the public issues page. Shows the citizen photo and location; never notes, institutions or contact details. */
export interface PublicIssue {
  id: string;
  category: CategoryId;
  description: string;
  area: string;
  submittedAt: string;
  statusLabel: string;
  group: IssueGroup;
  resolvedAt?: string;
  resolution?: string;
  photo?: string;
  evidencePhoto?: string; // photo of the finished repair, solved issues only
  lat?: number;
  lng?: number;
}

export interface PublicIssuesData {
  stats: { reported: number; underReview: number; beingFixed: number; solved: number };
  issues: PublicIssue[];
}

export const STATUS_LABEL: Record<Status, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  incomplete: "Incomplete",
  duplicate: "Duplicate",
  assigned: "Assigned",
  in_progress: "In progress",
  resolution_submitted: "Resolution submitted",
  returned: "Returned for correction",
  closed: "Closed",
};

export type StaffRole = "admin" | "provider" | "worker";

export interface Organization {
  id: string;
  name: string;
  category: CategoryId;
  workerCount?: number;
  activeWorkerCount?: number;
  inactiveWorkerCount?: number;
  providerCount?: number;
  createdAt?: string;
}

export type WorkerDutyStatus = "on_duty" | "in_field" | "on_break" | "off_duty" | "on_leave";

export interface StaffUser {
  id: string;
  name: string;
  username: string;
  email?: string;
  phone?: string;
  emergencyContact?: string;
  position?: string;
  role: StaffRole;
  orgId?: string;
  organizationName?: string;
  availability?: WorkerDutyStatus;
  shift?: string;
  kebele?: string;
  isActive?: boolean;
  mustChangePassword?: boolean;
  createdAt?: string;
  lastLogin?: string | null;
}

export interface WorkerWithStats extends StaffUser {
  assignedTasksCount: number;
  pendingTasksCount: number;
  inProgressTasksCount: number;
  completedTasksCount: number;
  overdueTasksCount: number;
}

/** A single worker's performance entry in a provider ranking. */
export interface WorkerPerformanceEntry {
  rank: number;
  worker: WorkerWithStats;
  assignedTasks: number;
  completedTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  overdueTasks: number;
  completionRate: number; // 0..1
}

/** Provider worker performance ranking response. */
export interface WorkerPerformanceResult {
  organizationId: string;
  organizationName: string;
  totalWorkers: number;
  results: WorkerPerformanceEntry[];
}

export type WorkerTaskStatus = "pending" | "in_progress" | "completed";
export type WorkerTaskPriority = "low" | "medium" | "high" | "urgent";

export interface WorkerTask {
  id: string;
  title: string;
  description: string;
  reportRef?: string;
  reportArea?: string;
  reportDescription?: string;
  reportLat?: number;
  reportLng?: number;
  reportPhoto?: string;
  reportStatus?: Status;
  category?: CategoryId;
  area?: string;
  lat?: number;
  lng?: number;
  shift?: string;
  orgId: string;
  organizationName?: string;
  assignedToId: string;
  assignedToName: string;
  assignedToUsername?: string;
  assignedByName?: string | null;
  status: WorkerTaskStatus;
  priority: WorkerTaskPriority;
  dueDate?: string | null;
  completedAt?: string | null;
  completionNotes?: string;
  progressPercent?: number;
  progressNote?: string;
  checklist?: string[];
  isOverdue: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface WorkerCompletionReport {
  id: string;
  taskId: string;
  taskTitle: string;
  reportRef?: string;
  summary: string;
  technicalAction: string;
  materials: string;
  images: { name: string; data?: string }[];
  submittedAt: string;
  reviewStatus: "pending" | "approved" | "returned";
  statusHistory: { status: string; at: string; note?: string }[];
}

export interface WorkerNotification {
  id: string;
  title: string;
  message: string;
  kind: string;
  relatedTaskId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface WorkerDashboardData {
  profile: StaffUser;
  stats: {
    assigned: number;
    pending: number;
    inProgress: number;
    completed: number;
    overdue: number;
  };
  tasks: WorkerTask[];
  notifications: WorkerNotification[];
  unreadNotificationsCount: number;
}

export interface ProviderWorkerSummaryRow {
  orgId: string;
  organizationName: string;
  category: CategoryId;
  totalWorkers: number;
  activeWorkers: number;
  inactiveWorkers: number;
  workersWithAssignedTasks: number;
  workersWithCompletedTasks: number;
}

export interface AdminWorkersSummary {
  totalOrganizations: number;
  totalWorkers: number;
  activeWorkers: number;
  inactiveWorkers: number;
  workersWithAssignedTasks: number;
  workersWithCompletedTasks: number;
  providers: ProviderWorkerSummaryRow[];
}

export interface PaginatedResult<T> {
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
  results: T[];
}

export interface PasswordResetRequestItem {
  id: string;
  identifier: string;
  reason?: string;
  status: "pending" | "resolved" | "dismissed";
  userId?: string | null;
  userName?: string | null;
  userRole?: StaffRole | null;
  orgId?: string | null;
  resolvedBy?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actorUsername: string;
  actorRole: string;
  orgId?: string | null;
  organizationName?: string | null;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

/** Starting organizations for the mock. Replace with real institutions after requirements gathering. */
export const ORGS: Organization[] = [
  { id: "electric", name: "Electric utility (sample)", category: "electricity" },
  { id: "water", name: "Water utility (sample)", category: "water" },
  { id: "telecom", name: "Telecom provider (sample)", category: "telecom" },
  { id: "roads", name: "Roads and construction office (sample)", category: "infrastructure" },
];

export interface StaffSession {
  id?: string;
  role: StaffRole;
  orgId?: string;
  organizationName?: string;
  name: string;
  username?: string;
  email?: string;
  phone?: string;
  emergencyContact?: string;
  position?: string;
  availability?: WorkerDutyStatus;
  shift?: string;
  kebele?: string;
  mustChangePassword?: boolean;
  rememberMe?: boolean;
}

export type StaffAction =
  | { type: "start_review" }
  | { type: "mark_incomplete"; reason: string }
  | { type: "mark_duplicate"; reason: string }
  | { type: "assign"; orgId: string }
  | { type: "start_work" }
  | { type: "submit_resolution"; summary: string; evidenceName?: string; evidenceData?: string }
  | { type: "approve" }
  | { type: "return"; reason: string }
  | { type: "note"; text: string }
  | { type: "change_category"; category: CategoryId; reason: string }
  | { type: "reassign"; orgId: string }
  | {
      type: "set_visibility";
      hidePhoto: boolean;
      hideLocation: boolean;
      hideDescription?: boolean;
      hideArea?: boolean;
      hideEvidence?: boolean;
    };

/* ---------------- Service Provider Portal Types ---------------- */

export type ProviderReportStatus =
  | "submitted"
  | "under_review"
  | "approved"
  | "rejected"
  | "revision_requested";

export interface ProviderCompletionReport {
  id: string;
  taskId: string;
  taskTitle: string;
  workerId: string;
  workerName: string;
  workerUsername: string;
  orgId: string;
  organizationName: string;
  category: CategoryId;
  area: string;
  summary: string;
  actionTaken: string;
  materialsUsed: string;
  hoursSpent: number;
  completedAt: string;
  submittedAt: string;
  updatedAt: string;
  status: ProviderReportStatus;
  reviewerName?: string | null;
  reviewerComment?: string | null;
  reviewedAt?: string | null;
  images: { id: string; name: string; dataUrl: string; caption: string; uploadedAt: string }[];
  statusHistory: {
    id: string;
    status: ProviderReportStatus;
    timestamp: string;
    actor: string;
    note: string;
  }[];
}

export interface ProviderReportReviewInput {
  action: "approve" | "reject" | "revision_requested";
  feedback: string;
}

export interface ProviderStats {
  totalWorkers: number;
  activeWorkers: number;
  totalAssignments: number;
  pendingAssignments: number;
  inProgressAssignments: number;
  completedAssignments: number;
  overdueAssignments: number;
  reportsAwaitingReview: number;
  reportsApproved: number;
  reportsRejected: number;
  reportsRevisionRequested: number;
  completionRate: number;
}

export interface ProviderAssignment {
  id: string;
  title: string;
  description: string;
  reportRef?: string;
  workerId: string;
  workerName: string;
  workerUsername: string;
  category: CategoryId;
  priority: WorkerTaskPriority;
  status: WorkerTaskStatus;
  dueDate?: string | null;
  completedAt?: string | null;
  createdAt: string;
  isOverdue: boolean;
  completionReportId?: string | null;
}

export interface ProviderNotification {
  id: string;
  title: string;
  message: string;
  kind: string;
  isRead: boolean;
  createdAt: string;
  relatedTaskId?: string | null;
  relatedReportId?: string | null;
}
