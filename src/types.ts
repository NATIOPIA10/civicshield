export type CategoryId = "electricity" | "water" | "telecom" | "infrastructure";

export const CATEGORIES: { id: CategoryId; label: string; hint: string }[] = [
  { id: "electricity", label: "Electricity", hint: "Power cuts, fallen lines, faulty transformers" },
  { id: "water", label: "Water supply", hint: "No water, leaks, burst pipes" },
  { id: "telecom", label: "Network and telecommunications", hint: "No signal, internet or phone line faults" },
  { id: "infrastructure", label: "Construction and public infrastructure", hint: "Damaged roads, drainage, public structures" },
];

/** Internal workflow states. Working assumption until requirements are confirmed. */
export type Status =
  // Legacy labels remain for the in-browser demonstration adapter.
  | "submitted"
  | "under_review"
  | "incomplete"
  | "duplicate"
  | "assigned"
  | "in_progress"
  | "resolution_submitted"
  | "returned"
  | "closed"
  | "needs_clarification"
  | "accepted"
  | "work_planning"
  | "pending_inspection"
  | "more_evidence_required"
  | "resolved"
  | "reopened"
  | "rejected"
  | "duplicate_linked"
  | "withdrawn";

export interface StatusEvent {
  status: Status;
  at: string; // ISO date
  previousStatus?: Status;
  actor?: string;
  reason?: string;
}

/** Full record. Only staff-facing code may use this shape. */
export interface Report {
  id: string;
  trackingCode?: string;
  title?: string;
  category: CategoryId;
  originalCategory?: CategoryId; // what the reporter chose, kept even if the administrator corrects it
  description: string;
  area: string;
  lat?: number;
  lng?: number;
  photoName?: string;
  photoData?: string;
  photoUrl?: string;
  hidePhoto?: boolean; // administrator hides the photo from the public page
  hideLocation?: boolean; // administrator hides the location link from the public page
  hideEvidence?: boolean; // administrator hides the provider's repair photo from the public page
  status: Status;
  history: StatusEvent[];
  orgId?: string;
  notes?: { by: string; text: string; at: string }[];
  citizenReplies?: { message: string; at: string }[];
  workOrders?: {
    id: number;
    status: string;
    description: string;
    priority: string;
    deadlineAt?: string | null;
    progress: { update: string; blocker: boolean; by: string; at: string }[];
    evidence: { name: string; url: string; at: string }[];
  }[];
  resolution?: { summary: string; evidenceName?: string; evidenceData?: string; evidenceUrl?: string; at: string };
  feedback?: { rating: number; comment?: string; at: string };
  createdAt: string;
  overdue?: boolean;
}

export interface NewReportInput {
  title?: string;
  category: CategoryId;
  description: string;
  area: string;
  lat?: number;
  lng?: number;
  photoName?: string;
  photoData?: string;
}

/** What a citizen may see. No internal notes, no staff or institution details. */
export interface PublicReportView {
  id: string;
  title?: string;
  status?: Status;
  category: CategoryId;
  description: string;
  area: string;
  submittedAt: string;
  statusLabel: string;
  isResolved: boolean;
  timeline: { label: string; at: string; reason?: string }[];
  resolution?: string;
  categoryChanged?: boolean; // true when the administration corrected the category
  feedbackGiven: boolean;
  canRespond?: boolean;
  clarificationRequest?: string | null;
}

export type IssueGroup = "under_review" | "being_fixed" | "solved";

/** One entry on the public issues page. Shows the citizen photo and location; never notes, institutions or contact details. */
export interface PublicIssue {
  id: string;
  title?: string;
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
  byCategory: Partial<Record<CategoryId, number>>;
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
  needs_clarification: "Needs clarification",
  accepted: "Accepted",
  work_planning: "Work planning",
  pending_inspection: "Pending inspection",
  more_evidence_required: "More evidence required",
  resolved: "Resolved",
  reopened: "Reopened",
  rejected: "Rejected",
  duplicate_linked: "Duplicate linked",
  withdrawn: "Withdrawn",
};

export interface Organization {
  id: string;
  name: string;
  category: CategoryId;
  categories?: CategoryId[];
  isActive?: boolean;
}

export interface StaffUser {
  id: string;
  name: string;
  username: string;
  role: "admin" | "provider";
  orgId?: string;
  isActive?: boolean;
}

/** Starting organizations for the mock. Replace with real institutions after requirements gathering. */
export const ORGS: Organization[] = [
  { id: "electric", name: "Electric utility (sample)", category: "electricity" },
  { id: "water", name: "Water utility (sample)", category: "water" },
  { id: "telecom", name: "Telecom provider (sample)", category: "telecom" },
  { id: "roads", name: "Roads and construction office (sample)", category: "infrastructure" },
];

export interface StaffSession {
  role: "admin" | "provider";
  orgId?: string;
  organizationName?: string;
  organizationCategories?: CategoryId[];
  name: string;
  id?: string;
  username?: string;
}

export type StaffAction =
  | { type: "start_review" }
  | { type: "mark_incomplete" }
  | { type: "request_clarification"; reason: string }
  | { type: "reject"; reason: string }
  | { type: "mark_duplicate"; duplicateOf?: string }
  | { type: "accept" }
  | { type: "assign"; orgId: string; description?: string; priority?: string; deadline?: string }
  | { type: "acknowledge" }
  | { type: "start_work" }
  | { type: "submit_resolution"; summary: string; evidenceName?: string; evidenceData?: string }
  | { type: "approve" }
  | { type: "return"; reason: string }
  | { type: "request_evidence"; reason: string }
  | { type: "reopen"; reason: string }
  | { type: "progress"; text: string; blocked?: boolean }
  | { type: "note"; text: string }
  | { type: "change_category"; category: CategoryId; reason: string }
  | { type: "reassign"; orgId: string }
  | { type: "set_visibility"; hidePhoto: boolean; hideLocation: boolean; hideEvidence?: boolean };
