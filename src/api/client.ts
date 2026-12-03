/**
 * Single API layer. Screens import ONLY from here.
 * The Django API is used in HTTP mode. The in-browser adapter remains available
 * only for local UI development and tests.
 */
import { CATEGORIES, ORGS } from "../types";
import type { CategoryId, NewReportInput, Organization, PublicIssuesData, PublicReportView, Report, StaffAction, StaffSession, StaffUser, Status } from "../types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api").replace(/\/+$/, "");
export const isMockApi = import.meta.env.VITE_API_MODE === "mock" || (!import.meta.env.VITE_API_MODE && import.meta.env.DEV);
let accessToken: string | null = null;
let refreshToken: string | null = null;
let memorySession: StaffSession | null = null;
let refreshInFlight: Promise<boolean> | null = null;

class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly fields?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
  }
}

function firstFieldMessage(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const message = firstFieldMessage(item);
      if (message) return message;
    }
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) {
      const message = firstFieldMessage(item);
      if (message) return message;
    }
  }
  return undefined;
}

async function refreshAccessToken(): Promise<boolean> {
  if (!refreshToken) return false;
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const response = await fetch(`${API_BASE}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh: refreshToken }),
        });
        if (!response.ok) return false;
        const data = await response.json() as { access: string; refresh?: string };
        accessToken = data.access;
        if (data.refresh) refreshToken = data.refresh;
        return true;
      } catch {
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

async function apiRequest(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const headers = new Headers(init.headers);
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (response.status === 401 && retry && !path.includes("/auth/")) {
    if (await refreshAccessToken()) return apiRequest(path, init, false);
  }
  if (!response.ok) {
    let payload: { message?: string; detail?: string; fields?: Record<string, unknown> } = {};
    try { payload = await response.json(); } catch { /* use the standard response message below */ }
    throw new ApiError(firstFieldMessage(payload.fields) || payload.message || payload.detail || `The server returned ${response.status}.`, response.status, payload.fields);
  }
  return response;
}

async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiRequest(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}

function apiErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The request could not be completed.";
}

interface ApiReport extends Omit<Report, "orgId" | "trackingCode"> {
  orgId?: string | number | null;
  trackingCode?: never;
}

export interface StaffNotification {
  id: number;
  reportId: string | null;
  message: string;
  event: string;
  readAt: string | null;
  createdAt: string;
}

export interface PublicAnnouncement {
  id: number;
  title: string;
  body: string;
  publishedAt: string;
}

export interface AdminAnnouncement {
  id: number;
  title: string;
  body: string;
  isPublished: boolean;
  publishedAt: string | null;
}

export interface AuditLogRecord {
  id: number;
  actor: string | null;
  reportId: string | null;
  action: string;
  details: Record<string, unknown>;
  createdAt: string;
}

function normalizeReport(report: ApiReport): Report {
  return {
    ...report,
    id: String(report.id),
    orgId: report.orgId == null ? undefined : String(report.orgId),
    trackingCode: undefined,
    photoData: undefined,
    photoUrl: report.photoUrl,
    resolution: report.resolution ? { ...report.resolution, evidenceData: undefined } : undefined,
  };
}

async function listAllHttpReports(path: string): Promise<Report[]> {
  const pageSize = 100;
  const first = await apiJson<{ count: number; results: ApiReport[] }>(`${path}?page=1&pageSize=${pageSize}`);
  const reports = first.results.map(normalizeReport);
  const pages = Math.ceil(first.count / pageSize);
  for (let page = 2; page <= pages; page++) {
    const data = await apiJson<{ results: ApiReport[] }>(`${path}?page=${page}&pageSize=${pageSize}`);
    reports.push(...data.results.map(normalizeReport));
  }
  return reports;
}

const KEY = "civicshield.mock.reports.v1";
const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));

const PUBLIC_LABEL: Record<Status, string> = {
  submitted: "Received",
  under_review: "Under review",
  incomplete: "More information needed",
  duplicate: "Merged with an existing report",
  assigned: "Assigned to a service provider",
  in_progress: "Work in progress",
  resolution_submitted: "Work in progress", // resolution is not public until approved
  returned: "Work in progress",
  closed: "Resolved",
  needs_clarification: "More information needed",
  accepted: "Accepted",
  work_planning: "Work planning",
  pending_inspection: "Work in progress",
  more_evidence_required: "Work in progress",
  resolved: "Resolved",
  reopened: "Work in progress",
  rejected: "Rejected",
  duplicate_linked: "Linked to an existing report",
  withdrawn: "Withdrawn",
};

const FLOW: Status[] = ["submitted", "under_review", "assigned", "in_progress", "resolution_submitted", "closed"];

function seed(): Report[] {
  const now = Date.now();
  const d = (days: number) => new Date(now - days * 86400000).toISOString();
  return [
    {
      id: "CS-2026-0001",
      trackingCode: "DEMO-1234",
      title: "Water pipe burst near the market junction",
      category: "water",
      description: "Water pipe burst near the market junction; water has been running onto the road since morning.",
      area: "Dilla, near the main market",
      status: "in_progress",
      orgId: "water",
      history: [
        { status: "submitted", at: d(3) },
        { status: "under_review", at: d(2.5) },
        { status: "assigned", at: d(2) },
        { status: "in_progress", at: d(1) },
      ],
      createdAt: d(3),
    },
  ];
}

/**
 * A report that is assigned or being worked on must have an organization. Older saved demo data (the sample report)
 * did not, so give those reports the organization that handles their category.
 */
function repair(reports: Report[]): Report[] {
  const working: Status[] = ["assigned", "in_progress", "resolution_submitted", "returned"];
  const orgs = loadOrgs();
  let changed = false;
  for (const r of reports) {
    if (!r.orgId && working.includes(r.status)) {
      const match = orgs.find((o) => o.category === r.category);
      if (match) {
        r.orgId = match.id;
        changed = true;
      }
    }
  }
  if (changed) save(reports);
  return reports;
}

function load(): Report[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return repair(JSON.parse(raw) as Report[]);
  } catch {
    /* fall through to seed */
  }
  const s = seed();
  save(s);
  return s;
}

function save(reports: Report[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(reports));
  } catch {
    /* storage unavailable: mock state is not persisted */
  }
}

function makeTrackingCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no look-alike characters
  const pick = () => Array.from({ length: 4 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  return `${pick()}-${pick()}`;
}

function toPublic(r: Report): PublicReportView {
  const timeline: { label: string; at: string }[] = [];
  for (const e of r.history) {
    const label = PUBLIC_LABEL[e.status];
    if (timeline[timeline.length - 1]?.label !== label) timeline.push({ label, at: e.at });
  }
  return {
    id: r.id,
    category: r.category,
    description: r.description,
    area: r.area,
    submittedAt: r.createdAt,
    statusLabel: PUBLIC_LABEL[r.status],
    isResolved: r.status === "closed",
    timeline,
    resolution: r.status === "closed" ? r.resolution?.summary : undefined,
    categoryChanged: Boolean(r.originalCategory) && r.originalCategory !== r.category,
    feedbackGiven: Boolean(r.feedback),
  };
}

function find(reports: Report[], id: string, code: string): Report | undefined {
  return reports.find(
    (r) => r.id.toLowerCase() === id.trim().toLowerCase() && r.trackingCode === code.trim().toUpperCase()
  );
}

export async function submitReport(input: NewReportInput): Promise<{ reportId: string; trackingCode: string }> {
  if (!isMockApi) {
    const body = new FormData();
    body.set("title", input.title?.trim() || input.description.trim().slice(0, 120));
    body.set("category", input.category);
    body.set("description", input.description);
    body.set("area", input.area);
    if (input.lat !== undefined && input.lng !== undefined) {
      body.set("lat", String(input.lat));
      body.set("lng", String(input.lng));
    }
    if (input.photoData) {
      const blob = await (await fetch(input.photoData)).blob();
      body.set("photo", new File([blob], input.photoName || "report-photo", { type: blob.type }));
    }
    return await (await apiRequest("/public/reports", { method: "POST", body })).json() as { reportId: string; trackingCode: string };
  }
  await wait(600);
  const reports = load();
  const id = `CS-${new Date().getFullYear()}-${String(reports.length + 1).padStart(4, "0")}`;
  const now = new Date().toISOString();
  const trackingCode = makeTrackingCode();
  const report: Report = {
    ...input,
    title: input.title?.trim() || input.description.trim().slice(0, 120),
    originalCategory: input.category,
    id,
    trackingCode,
    status: "submitted",
    history: [{ status: "submitted", at: now }],
    createdAt: now,
  };
  save([...reports, report]);
  return { reportId: report.id, trackingCode };
}

export async function trackReport(id: string, code: string): Promise<PublicReportView | null> {
  if (!isMockApi) {
    try {
      return await apiJson<PublicReportView>("/public/reports/track", {
        method: "POST",
        body: JSON.stringify({ reportId: id, trackingCode: code }),
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }
  await wait();
  const r = find(load(), id, code);
  return r ? toPublic(r) : null;
}

export async function submitFeedback(id: string, code: string, rating: number, comment?: string): Promise<boolean> {
  if (!isMockApi) {
    try {
      await apiJson<void>("/public/reports/feedback", {
        method: "POST",
        body: JSON.stringify({ reportId: id, trackingCode: code, rating, comment }),
      });
      return true;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 409)) return false;
      throw error;
    }
  }
  await wait();
  const reports = load();
  const r = find(reports, id, code);
  if (!r || r.status !== "closed" || r.feedback) return false;
  r.feedback = { rating, comment: comment?.trim() || undefined, at: new Date().toISOString() };
  save(reports);
  return true;
}

export async function respondToClarification(id: string, code: string, message: string): Promise<boolean> {
  if (!isMockApi) {
    try {
      await apiJson("/public/reports/clarification", {
        method: "POST",
        body: JSON.stringify({ reportId: id, trackingCode: code, message }),
      });
      return true;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 409)) return false;
      throw error;
    }
  }
  const reports = load();
  const report = find(reports, id, code);
  if (!report || report.status !== "needs_clarification" || message.trim().length < 5) return false;
  report.citizenReplies = [...(report.citizenReplies ?? []), { message: message.trim(), at: new Date().toISOString() }];
  report.status = "under_review";
  report.history.push({ status: "under_review", at: new Date().toISOString(), reason: "Citizen provided clarification." });
  save(reports);
  return true;
}

const categoryName = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)?.label ?? id;
const wrongCategory = (org: Organization, reportCategory: CategoryId) =>
  `${org.name} handles ${categoryName(org.category)}, not ${categoryName(reportCategory)}. Choose an organization that handles this category.`;

/** Development helper only: moves a report to its next step so the timeline can be demonstrated. */
export async function devAdvanceReport(id: string, code: string): Promise<void> {
  if (!isMockApi) throw new Error("Demo report progression is disabled when the live backend is selected.");
  const reports = load();
  const r = find(reports, id, code);
  if (!r) return;
  const next = FLOW[FLOW.indexOf(r.status === "returned" ? "in_progress" : r.status) + 1];
  if (!next) return;
  r.status = next;
  r.history.push({ status: next, at: new Date().toISOString() });
  save(reports);
}

/* ---------------- Staff side (mock) ---------------- */

const SESSION_KEY = "civicshield.mock.session.v1";

export function getSession(): StaffSession | null {
  if (!isMockApi) return memorySession;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as StaffSession) : null;
  } catch {
    return null;
  }
}
export function setSession(s: StaffSession | null) {
  if (!isMockApi) {
    memorySession = s;
    if (!s) {
      accessToken = null;
      refreshToken = null;
    }
    return;
  }
  try {
    if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

/** Providers only ever see reports assigned to their own organization. */
function visible(s: StaffSession, r: Report) {
  return s.role === "admin" || r.orgId === s.orgId;
}

export async function listStaffReports(s: StaffSession): Promise<Report[]> {
  if (!isMockApi) {
    if (!getSession()) return [];
    return listAllHttpReports("/staff/reports");
  }
  await wait(200);
  return load().filter((r) => visible(s, r)).reverse();
}

export async function getStaffReport(s: StaffSession, id: string): Promise<Report | null> {
  if (!isMockApi) {
    if (!getSession()) return null;
    try {
      return normalizeReport(await apiJson<ApiReport>(`/staff/reports/${encodeURIComponent(id)}`));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }
  await wait(150);
  const r = load().find((x) => x.id === id);
  return r && visible(s, r) ? r : null;
}

const RULES: Partial<Record<StaffAction["type"], { role: "admin" | "provider" | "both"; from: Status[]; to?: Status }>> = {
  start_review: { role: "admin", from: ["submitted"], to: "under_review" },
  mark_incomplete: { role: "admin", from: ["under_review"], to: "incomplete" },
  request_clarification: { role: "admin", from: ["under_review"], to: "needs_clarification" },
  reject: { role: "admin", from: ["under_review", "needs_clarification"], to: "rejected" },
  mark_duplicate: { role: "admin", from: ["under_review"], to: "duplicate_linked" },
  accept: { role: "admin", from: ["under_review"], to: "accepted" },
  assign: { role: "admin", from: ["under_review", "accepted", "work_planning", "reopened"], to: "assigned" },
  acknowledge: { role: "provider", from: ["assigned", "work_planning"] },
  start_work: { role: "provider", from: ["assigned"], to: "in_progress" },
  progress: { role: "provider", from: ["in_progress"] },
  submit_resolution: { role: "provider", from: ["in_progress", "returned"], to: "resolution_submitted" },
  approve: { role: "admin", from: ["resolution_submitted", "pending_inspection"], to: "closed" },
  return: { role: "admin", from: ["resolution_submitted"], to: "returned" },
  request_evidence: { role: "admin", from: ["resolution_submitted", "pending_inspection"], to: "more_evidence_required" },
  reopen: { role: "admin", from: ["closed", "resolved"], to: "reopened" },
  set_visibility: { role: "admin", from: ["submitted", "under_review", "incomplete", "duplicate", "assigned", "in_progress", "resolution_submitted", "returned", "closed"] },
  change_category: { role: "admin", from: ["submitted", "under_review", "assigned", "in_progress", "returned"] },
  reassign: { role: "admin", from: ["assigned", "in_progress", "returned"], to: "assigned" },
  note: { role: "both", from: ["submitted", "under_review", "incomplete", "duplicate", "assigned", "in_progress", "resolution_submitted", "returned", "closed"] },
};

/** Returns the updated report, or an error message. The real backend must enforce the same rules. */
export async function staffAction(s: StaffSession, id: string, a: StaffAction): Promise<Report | string> {
  if (!isMockApi) {
    if (!getSession()) return "Your staff session has expired. Sign in again.";
    try {
      if (a.type === "submit_resolution") {
        const body = new FormData();
        body.set("summary", a.summary);
        if (a.evidenceData) {
          const blob = await (await fetch(a.evidenceData)).blob();
          body.set("evidence", new File([blob], a.evidenceName || "resolution-evidence", { type: blob.type }));
        }
        return normalizeReport(await (await apiRequest(`/staff/reports/${encodeURIComponent(id)}/resolution`, { method: "POST", body })).json() as ApiReport);
      }
      const body = a.type === "mark_incomplete"
        ? { type: "request_clarification", reason: "Please provide more information about this report." }
        : a;
      return normalizeReport(await apiJson<ApiReport>(`/staff/reports/${encodeURIComponent(id)}/actions`, {
        method: "POST",
        body: JSON.stringify(body),
      }));
    } catch (error) {
      return apiErrorMessage(error);
    }
  }
  await wait(250);
  const reports = load();
  const r = reports.find((x) => x.id === id);
  if (!r || !visible(s, r)) return "Report not found.";
  const rule = RULES[a.type];
  if (!rule) return "This action is not available in the prototype.";
  if (rule.role !== "both" && rule.role !== s.role) return "Your role cannot do this.";
  if (!rule.from.includes(r.status)) return "This action is not available at the report's current step.";
  const now = new Date().toISOString();
  r.notes = r.notes ?? [];
  if (a.type === "note") {
    if (!a.text.trim()) return "Write a note first.";
    r.notes.push({ by: s.name, text: a.text.trim(), at: now });
  } else if (a.type === "change_category") {
    const next = CATEGORIES.find((c) => c.id === a.category);
    if (!next) return "Choose a category.";
    if (a.category === r.category) return "The report already has this category.";
    const why = a.reason.trim();
    if (why.length < 5) return "Give a short reason for the change (at least 5 characters).";
    const was = CATEGORIES.find((c) => c.id === r.category)?.label ?? r.category;
    if (!r.originalCategory) r.originalCategory = r.category; // reports saved before this feature keep the earliest known choice
    r.category = a.category;
    r.notes.push({ by: s.name, text: `Category changed from ${was} to ${next.label}. Reason: ${why}${/[.!?]$/.test(why) ? "" : "."}`, at: now });
    // An assigned organization must always handle the report's category, so a mismatch takes the report back to review.
    const org = r.orgId ? loadOrgs().find((o) => o.id === r.orgId) : undefined;
    if (org && org.category !== a.category) {
      r.orgId = undefined;
      r.status = "under_review";
      r.history.push({ status: "under_review", at: now });
      r.notes.push({ by: s.name, text: `Taken back to review: ${org.name} does not handle ${next.label}. Assign an organization that handles it.`, at: now });
    }
  } else if (a.type === "set_visibility") {
    r.hidePhoto = a.hidePhoto;
    r.hideLocation = a.hideLocation;
    if (a.hideEvidence !== undefined) r.hideEvidence = a.hideEvidence;
    r.notes.push({
      by: s.name,
      text: `Public visibility changed: photo ${a.hidePhoto ? "hidden" : "shown"}, location ${a.hideLocation ? "hidden" : "shown"}${a.hideEvidence === undefined ? "" : `, repair photo ${a.hideEvidence ? "hidden" : "shown"}`}.`,
      at: now,
    });
  } else {
    if (a.type === "assign") {
      const target = loadOrgs().find((o) => o.id === a.orgId);
      if (!target) return "Choose an organization.";
      if (target.category !== r.category) return wrongCategory(target, r.category);
      r.orgId = target.id;
    }
    if (a.type === "reassign") {
      const all = loadOrgs();
      const target = all.find((o) => o.id === a.orgId);
      if (!target) return "Choose an organization.";
      if (target.id === r.orgId) return "The report is already assigned to this organization.";
      if (target.category !== r.category) return wrongCategory(target, r.category);
      const from = all.find((o) => o.id === r.orgId)?.name ?? "no organization";
      r.orgId = target.id;
      r.notes.push({ by: s.name, text: `Reassigned from ${from} to ${target.name}.`, at: now });
    }
    if (a.type === "submit_resolution") {
      if (a.summary.trim().length < 10) return "Describe the action taken (at least 10 characters).";
      r.resolution = { summary: a.summary.trim(), evidenceName: a.evidenceName, evidenceData: a.evidenceData, at: now };
    }
    if (a.type === "return" || a.type === "request_evidence" || a.type === "request_clarification" || a.type === "reject" || a.type === "reopen") {
      if (!a.reason.trim()) return "Say what must be corrected.";
      r.notes.push({ by: s.name, text: `${a.type}: ${a.reason.trim()}`, at: now });
    }
    if (a.type === "progress") {
      if (!a.text.trim()) return "Describe the progress update.";
      r.notes.push({ by: s.name, text: `${a.blocked ? "Blocker" : "Progress"}: ${a.text.trim()}`, at: now });
    }
    if (a.type === "acknowledge") {
      r.notes.push({ by: s.name, text: "Assignment acknowledged.", at: now });
    }
    if (a.type === "mark_duplicate" && a.duplicateOf) {
      r.notes.push({ by: s.name, text: `Linked to report ${a.duplicateOf}.`, at: now });
    }
    if (rule.to) {
      r.status = rule.to;
      r.history.push({ status: r.status, at: now });
    }
  }
  save(reports);
  return r;
}

export async function listAllReportsForDashboard(s: StaffSession): Promise<Report[]> {
  if (!isMockApi) {
    if (s.role !== "admin" || !getSession()) return [];
    return listAllHttpReports("/staff/reports");
  }
  await wait(200);
  return s.role === "admin" ? load() : [];
}

/** Development helper only: adds sample reports so the dashboard and map have something to show. */
export async function devSeedDemoReports(): Promise<void> {
  if (!isMockApi) throw new Error("Demo seeding is disabled when the live backend is selected.");
  const reports = load();
  const cats = ["electricity", "water", "telecom", "infrastructure"] as const;
  const weighted: Status[] = ["submitted", "under_review", "assigned", "in_progress", "in_progress", "resolution_submitted", "closed", "closed", "closed", "closed"];
  const places = ["Main market area", "Near the hospital", "Kebele 02 road", "University road", "Bus station", "Church street"];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const now = Date.now();
  for (let i = 0; i < 24; i++) {
    const category = cats[i % 4];
    const status = weighted[Math.floor(rnd() * weighted.length)];
    const target = FLOW.indexOf(status);
    const ageMs = (1 + rnd() * 40) * 86400000;
    const created = now - ageMs;
    const history = FLOW.slice(0, target + 1).map((st, k) => ({
      status: st,
      at: new Date(created + (ageMs * k) / (target + 1) * 0.9).toISOString(),
    }));
    const allOrgs = loadOrgs();
    const org = allOrgs.find((o) => o.category === category) ?? allOrgs[0];
    const r: Report = {
      id: `CS-${new Date().getFullYear()}-${String(reports.length + 1).padStart(4, "0")}`,
      trackingCode: makeTrackingCode(),
      title: `Sample report ${i + 1}`,
      category,
      originalCategory: category,
      description: `Sample report ${i + 1}: a ${category} problem that needs attention.`,
      area: places[Math.floor(rnd() * places.length)],
      lat: 6.4089 + (rnd() - 0.5) * 0.05,
      lng: 38.31 + (rnd() - 0.5) * 0.05,
      status,
      history,
      createdAt: new Date(created).toISOString(),
      orgId: target >= 2 ? org.id : undefined,
      resolution: target >= 4 ? { summary: "Sample repair completed.", at: history[4].at } : undefined,
      feedback: status === "closed" && rnd() > 0.4 ? { rating: 3 + Math.floor(rnd() * 3), at: history[5].at } : undefined,
    };
    reports.push(r);
  }
  save(reports);
}

/* ---------------- Organizations and staff accounts (mock) ---------------- */

const ORG_KEY = "civicshield.mock.orgs.v1";
const USER_KEY = "civicshield.mock.users.v1";
type StoredUser = StaffUser & { password: string }; // mock only: the real backend stores password hashes

function loadOrgs(): Organization[] {
  try {
    const raw = localStorage.getItem(ORG_KEY);
    if (raw) return JSON.parse(raw) as Organization[];
  } catch {
    /* use defaults */
  }
  localStorage.setItem(ORG_KEY, JSON.stringify(ORGS));
  return [...ORGS];
}

function loadUsers(): StoredUser[] {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (raw) return JSON.parse(raw) as StoredUser[];
  } catch {
    /* use defaults */
  }
  const seedUsers: StoredUser[] = [
    { id: "u-admin", name: "City administrator", username: "admin", role: "admin", password: "admin12345" },
    ...ORGS.map((o) => ({ id: `u-${o.id}`, name: o.name, username: `provider_${o.id}`, role: "provider" as const, orgId: o.id, password: "provider12345" })),
  ];
  localStorage.setItem(USER_KEY, JSON.stringify(seedUsers));
  return seedUsers;
}

const publicUser = ({ password: _p, ...u }: StoredUser): StaffUser => u;

function staffRoleFromBackend(role: string): StaffSession["role"] {
  if (role === "admin" || role === "provider") return role;
  throw new Error("This staff role does not have a configured CivicShield dashboard.");
}

export async function staffLogin(username: string, password: string): Promise<StaffSession | null> {
  if (!isMockApi) {
    try {
      const result = await apiJson<{
        access: string; refresh: string;
        user: { id: string | number; name: string; username: string; role: string; orgId?: string | number | null; organizationName?: string | null; organizationCategories?: CategoryId[] };
      }>("/auth/login", { method: "POST", body: JSON.stringify({ username, password }) });
      const role = staffRoleFromBackend(result.user.role);
      accessToken = result.access;
      refreshToken = result.refresh;
      const session = {
        id: String(result.user.id),
        username: result.user.username,
        role,
        orgId: result.user.orgId == null ? undefined : String(result.user.orgId),
        organizationName: result.user.organizationName ?? undefined,
        organizationCategories: result.user.organizationCategories ?? [],
        name: result.user.name,
      };
      memorySession = session;
      return session;
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) return null;
      throw error;
    }
  }
  await wait(300);
  const u = loadUsers().find((x) => x.isActive !== false && x.username.toLowerCase() === username.trim().toLowerCase() && x.password === password);
  return u ? { role: u.role, orgId: u.orgId, name: u.name } : null;
}

export async function listOrganizations(): Promise<Organization[]> {
  if (!isMockApi) {
    const session = getSession();
    if (session?.role === "provider") {
      if (!session.orgId) return [];
      return [{
        id: session.orgId,
        name: session.organizationName || "Your institution",
        category: session.organizationCategories?.[0] ?? "infrastructure",
        categories: session.organizationCategories ?? [],
        isActive: true,
      }];
    }
    const organizations = await apiJson<{ id: number | string; name: string; categories: CategoryId[]; isActive: boolean }[]>("/admin/organizations");
    return organizations.map((organization) => ({
      id: String(organization.id),
      name: organization.name,
      category: organization.categories[0] ?? "infrastructure",
      categories: organization.categories,
      isActive: organization.isActive,
    }));
  }
  await wait(100);
  return loadOrgs();
}

export async function createOrganization(name: string, category: CategoryId): Promise<Organization | string> {
  if (!isMockApi) {
    try {
      const organization = await apiJson<{ id: number | string; name: string; categories: CategoryId[]; isActive: boolean }>("/admin/organizations", {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), categories: [category] }),
      });
      return { id: String(organization.id), name: organization.name, category, categories: organization.categories, isActive: organization.isActive };
    } catch (error) {
      return apiErrorMessage(error);
    }
  }
  await wait(200);
  const orgs = loadOrgs();
  const clean = name.trim();
  if (!clean) return "Enter the organization's name.";
  if (orgs.some((o) => o.name.toLowerCase() === clean.toLowerCase())) return "An organization with this name already exists.";
  const base = clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "org";
  let id = base;
  for (let n = 2; orgs.some((o) => o.id === id); n++) id = `${base}-${n}`;
  const org: Organization = { id, name: clean, category, isActive: true };
  localStorage.setItem(ORG_KEY, JSON.stringify([...orgs, org]));
  return org;
}

export async function setOrganizationActive(orgId: string, isActive: boolean): Promise<Organization | string> {
  if (!isMockApi) {
    try {
      const organization = await apiJson<{ id: number | string; name: string; categories: CategoryId[]; isActive: boolean }>(`/admin/organizations/${encodeURIComponent(orgId)}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive }),
      });
      return {
        id: String(organization.id),
        name: organization.name,
        category: organization.categories[0] ?? "infrastructure",
        categories: organization.categories,
        isActive: organization.isActive,
      };
    } catch (error) {
      return apiErrorMessage(error);
    }
  }
  const orgs = loadOrgs();
  const organization = orgs.find((item) => item.id === orgId);
  if (!organization) return "Organization not found.";
  if (!isActive && load().some((report) => report.orgId === orgId && !["resolved", "rejected", "duplicate_linked", "withdrawn", "closed", "duplicate"].includes(report.status))) {
    return "Reassign or resolve this organization's open reports before deactivating it.";
  }
  organization.isActive = isActive;
  localStorage.setItem(ORG_KEY, JSON.stringify(orgs));
  return organization;
}

export async function listStaffUsers(): Promise<StaffUser[]> {
  if (!isMockApi) {
    const users = await apiJson<{ id: string | number; name: string; username: string; role: "admin" | "provider"; orgId?: string | number | null; isActive?: boolean }[]>("/admin/users");
    return users.map((user) => ({
      id: String(user.id), name: user.name, username: user.username, role: user.role,
      orgId: user.orgId == null ? undefined : String(user.orgId),
      isActive: user.isActive,
    }));
  }
  await wait(100);
  return loadUsers().map(publicUser);
}

export async function listStaffNotifications(): Promise<StaffNotification[]> {
  if (isMockApi) return [];
  return await apiJson<StaffNotification[]>("/staff/notifications");
}

export async function markStaffNotificationRead(id: number): Promise<void> {
  if (!isMockApi) {
    await apiJson<void>(`/staff/notifications/${id}/read`, { method: "POST" });
  }
}

export async function listAuditLogs(): Promise<AuditLogRecord[]> {
  if (isMockApi) return [];
  return await apiJson<AuditLogRecord[]>("/staff/audit-logs");
}

export async function setStaffUserActive(userId: string, isActive: boolean): Promise<StaffUser | string> {
  if (!isMockApi) {
    try {
      const user = await apiJson<{ id: string | number; name: string; username: string; role: "admin" | "provider"; orgId?: string | number | null; isActive?: boolean }>(`/admin/users/${encodeURIComponent(userId)}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive }),
      });
      return { id: String(user.id), name: user.name, username: user.username, role: user.role, orgId: user.orgId == null ? undefined : String(user.orgId), isActive: user.isActive };
    } catch (error) {
      return apiErrorMessage(error);
    }
  }
  const users = loadUsers();
  const user = users.find((item) => item.id === userId);
  if (!user) return "Staff account not found.";
  if (!isActive && user.role === "admin" && users.filter((item) => item.role === "admin" && item.isActive !== false).length <= 1) {
    return "The last active administrator cannot be disabled.";
  }
  user.isActive = isActive;
  localStorage.setItem(USER_KEY, JSON.stringify(users));
  return publicUser(user);
}

export async function createStaffUser(input: {
  name: string; username: string; password: string; role: "admin" | "provider"; orgId?: string;
}): Promise<StaffUser | Record<string, string>> {
  if (!isMockApi) {
    const [firstName, ...lastParts] = input.name.trim().split(/\s+/);
    try {
      const user = await apiJson<{ id: string | number; name: string; username: string; role: "admin" | "provider"; orgId?: string | number | null; isActive?: boolean }>("/admin/users", {
        method: "POST",
        body: JSON.stringify({
          username: input.username.trim(),
          password: input.password,
          firstName: firstName || "",
          lastName: lastParts.join(" "),
          role: input.role,
          organizationId: input.role === "provider" && input.orgId ? Number(input.orgId) : null,
        }),
      });
      return { id: String(user.id), name: user.name, username: user.username, role: user.role, orgId: user.orgId == null ? undefined : String(user.orgId), isActive: user.isActive };
    } catch (error) {
      if (error instanceof ApiError && error.fields) {
        const aliases: Record<string, string> = { organizationId: "orgId", firstName: "name", lastName: "name" };
        const mapped: Record<string, string> = {};
        for (const [field, value] of Object.entries(error.fields)) {
          mapped[aliases[field] ?? field] = firstFieldMessage(value) ?? error.message;
        }
        return Object.keys(mapped).length ? mapped : { form: error.message };
      }
      return { form: apiErrorMessage(error) };
    }
  }
  await wait(250);
  const users = loadUsers();
  const errors: Record<string, string> = {};
  if (!input.name.trim()) errors.name = "Enter the person's name.";
  if (!input.username.trim()) errors.username = "Enter a username.";
  else if (users.some((u) => u.username.toLowerCase() === input.username.trim().toLowerCase())) errors.username = "This username is already taken.";
  if (input.password.length < 8) errors.password = "Use at least 8 characters.";
  if (input.role === "provider" && !loadOrgs().some((o) => o.id === input.orgId)) errors.orgId = "Choose an organization for a service-provider account.";
  if (Object.keys(errors).length) return errors;
  const user: StoredUser = {
    id: `u-${Date.now()}`, name: input.name.trim(), username: input.username.trim(), role: input.role,
    orgId: input.role === "provider" ? input.orgId : undefined, password: input.password, isActive: true,
  };
  localStorage.setItem(USER_KEY, JSON.stringify([...users, user]));
  return publicUser(user);
}

/* ---------------- Public issues page (mock) ---------------- */

/** A report becomes public once the administration has reviewed it. Unreviewed, incomplete and duplicate reports stay private. */
const PUBLIC_STATUSES: Status[] = [
  "under_review", "accepted", "work_planning", "in_progress",
  "pending_inspection", "more_evidence_required", "reopened", "resolved", "closed",
];

export async function listPublicIssues(): Promise<PublicIssuesData> {
  if (!isMockApi) {
    return await apiJson<PublicIssuesData>("/public/issues");
  }
  await wait(150);
  const visibleReports = load().filter((r) => PUBLIC_STATUSES.includes(r.status));
  const count = (statuses: Status[]) => visibleReports.filter((report) => statuses.includes(report.status)).length;
  const byCategory: PublicIssuesData["byCategory"] = {};
  for (const report of visibleReports) byCategory[report.category] = (byCategory[report.category] ?? 0) + 1;
  return {
    stats: {
      reported: visibleReports.length,
      underReview: count(["under_review", "accepted"]),
      beingFixed: count(["work_planning", "assigned", "in_progress", "resolution_submitted", "pending_inspection", "more_evidence_required", "reopened", "returned"]),
      solved: count(["closed", "resolved"]),
    },
    byCategory,
  };
}

const MOCK_ANNOUNCEMENTS_KEY = "civicshield.mock.announcements.v1";

function loadMockAnnouncements(): AdminAnnouncement[] {
  try {
    const raw = localStorage.getItem(MOCK_ANNOUNCEMENTS_KEY);
    return raw ? JSON.parse(raw) as AdminAnnouncement[] : [];
  } catch {
    return [];
  }
}

function saveMockAnnouncements(items: AdminAnnouncement[]) {
  localStorage.setItem(MOCK_ANNOUNCEMENTS_KEY, JSON.stringify(items));
}

export async function listPublicAnnouncements(): Promise<PublicAnnouncement[]> {
  if (isMockApi) return loadMockAnnouncements().flatMap((item) =>
    item.isPublished && item.publishedAt
      ? [{ id: item.id, title: item.title, body: item.body, publishedAt: item.publishedAt }]
      : []
  );
  return await apiJson<PublicAnnouncement[]>("/public/announcements");
}

export async function listAdminAnnouncements(): Promise<AdminAnnouncement[]> {
  if (isMockApi) return loadMockAnnouncements();
  return await apiJson<AdminAnnouncement[]>("/admin/announcements");
}

export async function saveAdminAnnouncement(
  input: { title: string; body: string; isPublished: boolean },
  id?: number,
): Promise<AdminAnnouncement> {
  if (!isMockApi) {
    return await apiJson<AdminAnnouncement>(id ? `/admin/announcements/${id}` : "/admin/announcements", {
      method: id ? "PATCH" : "POST",
      body: JSON.stringify(input),
    });
  }
  const items = loadMockAnnouncements();
  const existing = id ? items.find((item) => item.id === id) : undefined;
  const announcement: AdminAnnouncement = {
    id: id ?? Date.now(),
    ...input,
    publishedAt: input.isPublished ? existing?.publishedAt || new Date().toISOString() : null,
  };
  const next = existing
    ? items.map((item) => item.id === id ? announcement : item)
    : [announcement, ...items];
  saveMockAnnouncements(next);
  return announcement;
}

export async function askSupportQuestion(message: string): Promise<{ text: string; links?: { label: string; to: string }[]; source?: string }> {
  return await apiJson("/public/chat", {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}
