/**
 * Single API layer. Screens import ONLY from here.
 *
 * When VITE_API_URL is configured (e.g. http://localhost:8000/api), staff and
 * workflow screens communicate with Django. Citizen report APIs use
 * VITE_PUBLIC_API_URL (or VITE_API_URL), and default to the same-origin /api
 * proxy during local development. Other unimplemented portal features retain
 * their local prototype behavior.
 */
import {
  formatEthiopianPhone,
  validateEmailAddress,
  validateEthiopianPhone,
  validateFullName,
  validateStrongPassword,
  validateUniqueUsername,
} from "../accountValidation";
import { WORKER_STORAGE_KEYS } from "../worker/utils/storage";
import { CATEGORIES, ORGS } from "../types";
import type {
  AdminWorkersSummary,
  AuditLogEntry,
  CategoryId,
  NewReportInput,
  Organization,
  PaginatedResult,
  PasswordResetRequestItem,
  PublicIssue,
  PublicIssuesData,
  PublicReportView,
  Report,
  StaffAction,
  StaffRole,
  StaffReportManagementQuery,
  StaffReportManagementResult,
  StaffReportListItem,
  StaffSession,
  StaffUser,
  Status,
  WorkerCompletionReport,
  WorkerDashboardData,
  WorkerDutyStatus,
  WorkerNotification,
  WorkerPerformanceResult,
  WorkerTask,
  WorkerTaskPriority,
  WorkerTaskStatus,
  WorkerWithStats,
} from "../types";

const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(/\/+$/, "");
const PUBLIC_API_BASE = (
  (import.meta.env.VITE_PUBLIC_API_URL as string | undefined)?.trim()
  || API_BASE
  || (import.meta.env.DEV ? "/api" : "")
).replace(/\/+$/, "");

export function isLiveBackendEnabled(): boolean {
  return Boolean(API_BASE);
}

export function isPublicBackendEnabled(): boolean {
  return Boolean(PUBLIC_API_BASE);
}

const KEY = "civicshield.mock.reports.v1";
const ORG_KEY = "civicshield.mock.orgs.v1";
const USER_KEY = "civicshield.mock.users.v1";
const TASK_KEY = "civicshield.mock.tasks.v1";
const WORKER_REPORT_KEY = "civicshield.mock.worker-reports.v1";
const NOTIF_KEY = "civicshield.mock.notifications.v1";
const RESET_KEY = "civicshield.mock.resets.v1";
const AUDIT_KEY = "civicshield.mock.audit.v1";
const SESSION_KEY = "civicshield.mock.session.v1";
const REMEMBER_USER_KEY = "civicshield.remember.username.v1";

const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));

/* ---------------- In-memory JWT & Live HTTP client ---------------- */

let accessToken: string | null = null;
let refreshToken: string | null = null;
const expiredListeners = new Set<() => void>();

export function subscribeSessionExpired(cb: () => void): () => void {
  expiredListeners.add(cb);
  return () => {
    expiredListeners.delete(cb);
  };
}

function notifySessionExpired() {
  accessToken = null;
  refreshToken = null;
  setSession(null);
  for (const cb of expiredListeners) cb();
}

export function getRememberedUsername(): string {
  try {
    return localStorage.getItem(REMEMBER_USER_KEY) ?? "";
  } catch {
    return "";
  }
}

function saveRememberedUsername(username: string, remember: boolean) {
  try {
    if (remember && username.trim()) localStorage.setItem(REMEMBER_USER_KEY, username.trim());
    else localStorage.removeItem(REMEMBER_USER_KEY);
  } catch {
    /* ignore */
  }
}

interface ApiErrorPayload {
  code?: string;
  message?: string;
  detail?: unknown;
  fields?: Record<string, string>;
}

function getApiErrorMessage(payload: ApiErrorPayload): string {
  if (payload.message) return payload.message;
  if (typeof payload.detail === "string") return payload.detail;
  if (payload.fields) {
    return Object.entries(payload.fields).map(([field, message]) => `${field}: ${message}`).join(" ");
  }
  if (payload.detail && typeof payload.detail === "object") {
    const messages = Object.entries(payload.detail).map(([field, value]) => {
      const text = Array.isArray(value) ? value.join(", ") : String(value);
      return `${field}: ${text}`;
    });
    if (messages.length) return messages.join(" ");
  }
  return "Request failed.";
}

async function refreshLiveAccessToken(): Promise<boolean> {
  if (!API_BASE) return false;
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(refreshToken ? { refresh: refreshToken } : {}),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { access?: string; refresh?: string; user?: StaffUser };
    if (!data.access) return false;
    accessToken = data.access;
    if (data.refresh) refreshToken = data.refresh;
    if (data.user) {
      setSession({
        id: data.user.id,
        role: data.user.role,
        orgId: data.user.orgId,
        organizationName: data.user.organizationName,
        name: data.user.name,
        username: data.user.username,
        email: data.user.email,
        phone: data.user.phone,
        position: data.user.position,
        mustChangePassword: data.user.mustChangePassword,
        availability: data.user.availability,
        shift: data.user.shift,
        kebele: data.user.kebele,
      });
    }
    return true;
  } catch {
    return false;
  }
}

async function apiRequest<T>(
  path: string,
  options: RequestInit & { auth?: boolean; retry?: boolean } = {}
): Promise<{ ok: true; data: T; status: number } | { ok: false; status: number; error: ApiErrorPayload }> {
  const { auth = true, retry = true, headers, ...rest } = options;
  const reqHeaders = new Headers(headers);
  if (!(rest.body instanceof FormData) && !reqHeaders.has("Content-Type")) {
    reqHeaders.set("Content-Type", "application/json");
  }
  if (auth && accessToken) {
    reqHeaders.set("Authorization", `Bearer ${accessToken}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    credentials: "include",
    headers: reqHeaders,
  });

  if (res.status === 401 && auth && retry) {
    const refreshed = await refreshLiveAccessToken();
    if (refreshed) {
      return apiRequest<T>(path, { ...options, retry: false });
    }
    notifySessionExpired();
  }

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { message: text };
    }
  }

  if (res.ok) {
    return { ok: true, data: parsed as T, status: res.status };
  }
  const errPayload = (parsed && typeof parsed === "object" ? parsed : {}) as ApiErrorPayload;
  return {
    ok: false,
    status: res.status,
    error: {
      code: errPayload.code,
      message: getApiErrorMessage(errPayload),
      fields: errPayload.fields,
    },
  };
}

/* ---------------- Citizen reports ---------------- */

export const REPORT_SUBMISSION_FAILURE_MESSAGE =
  "Your report could not be submitted. Please review the details and try again.";

export class ReportSubmissionError extends Error {
  constructor(
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "ReportSubmissionError";
  }
}

function publicApiUrl(path: string): string {
  const apiRoot = PUBLIC_API_BASE.endsWith("/api")
    ? PUBLIC_API_BASE.slice(0, -4)
    : PUBLIC_API_BASE;
  return `${apiRoot}${path}`;
}

function reportError(fields: Record<string, string>): ReportSubmissionError {
  return new ReportSubmissionError(REPORT_SUBMISSION_FAILURE_MESSAGE, fields);
}

async function publicJsonRequest<T>(
  path: string,
  body: unknown,
): Promise<
  | { ok: true; data: T; status: number }
  | { ok: false; status: number; error: ApiErrorPayload }
> {
  let response: Response;
  try {
    response = await fetch(publicApiUrl(path), {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Could not connect to CivicShield. Check your connection and try again.");
  }
  const parsed = await response.json().catch(() => null) as ApiErrorPayload | null;
  if (response.ok) {
    return { ok: true, data: parsed as T, status: response.status };
  }
  return {
    ok: false,
    status: response.status,
    error: {
      message: parsed ? getApiErrorMessage(parsed) : "Request failed.",
      fields: parsed?.fields,
    },
  };
}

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
};

const FLOW: Status[] = ["submitted", "under_review", "assigned", "in_progress", "resolution_submitted", "closed"];

function seed(): Report[] {
  const now = Date.now();
  const d = (days: number) => new Date(now - days * 86400000).toISOString();
  return [
    {
      id: "CS-2026-0001",
      trackingCode: "DEMO-1234",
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
    /* storage unavailable */
  }
}

function makeTrackingCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const values = new Uint8Array(8);
  crypto.getRandomValues(values);
  const pick = (start: number) => Array.from(values.slice(start, start + 4), (value) => alphabet[value % alphabet.length]).join("");
  return `${pick(0)}-${pick(4)}`;
}

function toPublic(r: Report): PublicReportView {
  const timeline: PublicReportView["timeline"] = [];
  for (const e of r.history) {
    const label = PUBLIC_LABEL[e.status];
    if (timeline[timeline.length - 1]?.label !== label) {
      timeline.push({
        status: e.status,
        label,
        at: e.at,
        description: label,
      });
    }
  }
  const lastUpdatedAt = r.history[r.history.length - 1]?.at ?? r.createdAt;
  return {
    id: r.id,
    category: r.category,
    status: r.status,
    description: r.hideDescription === false ? r.description : "",
    area: r.hideArea === false ? r.area : "Dilla City",
    submittedAt: r.createdAt,
    lastUpdatedAt,
    statusLabel: PUBLIC_LABEL[r.status],
    organizationName: r.orgId
      ? loadOrgs().find((organization) => organization.id === r.orgId)?.name ?? null
      : null,
    isResolved: r.status === "closed",
    timeline,
    resolution: r.status === "closed" ? r.resolution?.summary : undefined,
    resolutionDate: r.status === "closed" ? r.resolution?.at ?? null : null,
    evidenceUrl: null,
    categoryChanged: Boolean(r.originalCategory) && r.originalCategory !== r.category,
    feedbackGiven: Boolean(r.feedback),
  };
}

function find(reports: Report[], id: string, code: string): Report | undefined {
  return reports.find(
    (r) => r.id.toLowerCase() === id.trim().toLowerCase() && r.trackingCode === code.trim().toUpperCase()
  );
}

async function createReportOnBackend(
  input: NewReportInput,
): Promise<{ reportId: string; trackingCode: string; submittedAt: string }> {
  const form = new FormData();
  form.set("category", input.category);
  form.set("description", input.description);
  form.set("area", input.area);
  if (input.lat !== undefined) form.set("lat", String(input.lat));
  if (input.lng !== undefined) form.set("lng", String(input.lng));
  if (input.photoFile) {
    form.set("photo", input.photoFile, input.photoFile.name);
  } else if (input.photoData) {
    const photoResponse = await fetch(input.photoData);
    const photoBlob = await photoResponse.blob();
    form.set("photo", photoBlob, input.photoName || "report-photo.jpg");
  }

  let response: Response;
  try {
    response = await fetch(publicApiUrl("/public/reports"), {
      method: "POST",
      credentials: "omit",
      body: form,
    });
  } catch (error) {
    if (import.meta.env.DEV) {
      console.error("[CivicShield] Report submission request failed before a response.", error);
    }
    throw new ReportSubmissionError(REPORT_SUBMISSION_FAILURE_MESSAGE);
  }

  const responseText = await response.text();
  let parsedPayload: unknown = null;
  if (responseText) {
    try {
      parsedPayload = JSON.parse(responseText);
    } catch {
      parsedPayload = null;
    }
  }
  const payload = (parsedPayload && typeof parsedPayload === "object" ? parsedPayload : null) as
    | { reportId?: string; trackingCode?: string; submittedAt?: string; message?: string; detail?: string; [key: string]: unknown }
    | null;
  if (!response.ok) {
    const fieldErrors: Record<string, string> = {};
    if (payload) {
      for (const [key, value] of Object.entries(payload)) {
        if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
          fieldErrors[key] = value.join(" ");
        }
      }
    }
    if (import.meta.env.DEV) {
      console.error("[CivicShield] Report submission API error.", {
        status: response.status,
        statusText: response.statusText,
        contentType: response.headers.get("content-type"),
        message: payload?.message,
        detail: payload?.detail,
        fields: fieldErrors,
      });
    }
    throw reportError(fieldErrors);
  }

  if (!payload?.reportId || !payload.trackingCode || !payload.submittedAt || Number.isNaN(Date.parse(payload.submittedAt))) {
    throw new ReportSubmissionError(REPORT_SUBMISSION_FAILURE_MESSAGE);
  }
  return {
    reportId: payload.reportId,
    trackingCode: payload.trackingCode,
    submittedAt: payload.submittedAt,
  };
}

export async function submitReport(input: NewReportInput): Promise<{ reportId: string; trackingCode: string; submittedAt: string }> {
  if (API_BASE) return createReportOnBackend(input);

  await wait(300);
  const reports = load();
  const mockInput = { ...input };
  delete mockInput.photoFile;
  const id = `CS-${new Date().getFullYear()}-${String(reports.length + 1).padStart(4, "0")}`;
  const now = new Date().toISOString();
  const report: Report = {
    ...mockInput,
    originalCategory: input.category,
    hidePhoto: true,
    hideLocation: true,
    hideDescription: true,
    hideArea: true,
    hideEvidence: true,
    id,
    trackingCode: makeTrackingCode(),
    status: "submitted",
    history: [{ status: "submitted", at: now }],
    createdAt: now,
  };
  save([...reports, report]);
  return { reportId: report.id, trackingCode: report.trackingCode, submittedAt: now };
}

export async function submitReportToBackend(
  input: NewReportInput,
): Promise<{ reportId: string; trackingCode: string; submittedAt: string }> {
  if (!isPublicBackendEnabled()) {
    throw new ReportSubmissionError(
      REPORT_SUBMISSION_FAILURE_MESSAGE,
    );
  }
  return createReportOnBackend(input);
}

async function trackReportFromApi(id: string, code: string): Promise<PublicReportView | null> {
  const response = await publicJsonRequest<PublicReportView>("/public/reports/track", { reportId: id, trackingCode: code });
  if (!response.ok) {
    if (response.status === 404) return null;
    throw new Error(response.error.message);
  }
  return response.data;
}

export async function trackReport(id: string, code: string): Promise<PublicReportView | null> {
  if (API_BASE) {
    return trackReportFromApi(id, code);
  }
  await wait();
  const r = find(load(), id, code);
  return r ? toPublic(r) : null;
}

export async function trackReportFromBackend(
  id: string,
  code: string,
): Promise<PublicReportView | null> {
  if (!isPublicBackendEnabled()) {
    throw new Error(
      "Report tracking is unavailable because the CivicShield API is not configured.",
    );
  }
  return trackReportFromApi(id, code);
}

async function submitFeedbackToApi(
  id: string,
  code: string,
  rating: number,
  comment?: string,
): Promise<boolean> {
  const response = await publicJsonRequest<void>("/public/reports/feedback", { reportId: id, trackingCode: code, rating, comment });
  if (response.ok) return true;
  if (response.status === 404 || response.status === 409) return false;
  throw new Error(response.error.message);
}

export async function submitFeedback(id: string, code: string, rating: number, comment?: string): Promise<boolean> {
  if (API_BASE) {
    return submitFeedbackToApi(id, code, rating, comment);
  }
  await wait();
  const reports = load();
  const r = find(reports, id, code);
  if (!r || r.status !== "closed" || r.feedback) return false;
  r.feedback = { rating, comment: comment?.trim() || undefined, at: new Date().toISOString() };
  save(reports);
  return true;
}

export async function submitFeedbackToBackend(
  id: string,
  code: string,
  rating: number,
  comment?: string,
): Promise<boolean> {
  if (!isPublicBackendEnabled()) {
    throw new Error(
      "Feedback is unavailable because the CivicShield API is not configured.",
    );
  }
  return submitFeedbackToApi(id, code, rating, comment);
}

const categoryName = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)?.label ?? id;
const wrongCategory = (org: Organization, reportCategory: CategoryId) =>
  `${org.name} handles ${categoryName(org.category)}, not ${categoryName(reportCategory)}. Choose an organization that handles this category.`;

export async function devAdvanceReport(id: string, code: string): Promise<void> {
  const reports = load();
  const r = find(reports, id, code);
  if (!r) return;
  const next = FLOW[FLOW.indexOf(r.status === "returned" ? "in_progress" : r.status) + 1];
  if (!next) return;
  r.status = next;
  r.history.push({ status: next, at: new Date().toISOString() });
  save(reports);
}

/* ---------------- Session helpers ---------------- */

export function getSession(): StaffSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) ?? localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as StaffSession) : null;
  } catch {
    return null;
  }
}

export function setSession(s: StaffSession | null) {
  try {
    if (!s) {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
      return;
    }
    const serialized = JSON.stringify(s);
    if (s.rememberMe) {
      localStorage.setItem(SESSION_KEY, serialized);
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, serialized);
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    /* ignore */
  }
}

export async function restoreSession(): Promise<StaffSession | null> {
  if (!API_BASE) return getSession();
  if (accessToken) {
    const res = await apiRequest<StaffUser>("/auth/me");
    if (res.ok) {
      const s: StaffSession = {
        id: res.data.id,
        role: res.data.role,
        orgId: res.data.orgId,
        organizationName: res.data.organizationName,
        name: res.data.name,
        username: res.data.username,
        email: res.data.email,
        phone: res.data.phone,
        position: res.data.position,
        mustChangePassword: res.data.mustChangePassword,
        availability: res.data.availability,
        shift: res.data.shift,
        kebele: res.data.kebele,
      };
      setSession(s);
      return s;
    }
  }
  const ok = await refreshLiveAccessToken();
  return ok ? getSession() : null;
}

/* ---------------- Staff reports (mock) ---------------- */

function visible(s: StaffSession, r: Report) {
  if (s.role === "worker") return false;
  if (s.role === "admin") return true;
  if (!s.orgId || !r.orgId || r.orgId !== s.orgId) return false;
  const org = loadOrgs().find((o) => o.id === s.orgId);
  if (!org) return false;
  return r.category === org.category;
}

export async function listStaffReports(s: StaffSession): Promise<Report[]> {
  if (API_BASE) {
    const res = await apiRequest<Report[]>("/staff/reports");
    if (!res.ok) return [];
    return res.data;
  }
  await wait(150);
  if (s.role === "worker") return [];
  return load().filter((r) => visible(s, r)).reverse();
}

function dillaDateKey(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function shiftDateKey(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function managementDateRange(query: StaffReportManagementQuery) {
  if (query.date) return { start: query.date, end: query.date };
  if (query.year !== undefined && query.month !== undefined && query.day !== undefined) {
    const selectedDate = `${query.year}-${String(query.month).padStart(2, "0")}-${String(query.day).padStart(2, "0")}`;
    return { start: selectedDate, end: selectedDate };
  }
  if (query.weekOf) {
    const weekday = new Date(`${query.weekOf}T00:00:00Z`).getUTCDay();
    const start = shiftDateKey(query.weekOf, -((weekday + 6) % 7));
    return { start, end: shiftDateKey(start, 6) };
  }
  if (query.year !== undefined) {
    const start = `${query.year}-01-01`;
    const nextMonth = query.month === 12
      ? `${query.year + 1}-01-01`
      : query.month !== undefined
        ? `${query.year}-${String(query.month + 1).padStart(2, "0")}-01`
        : "";
    const end = query.month !== undefined ? shiftDateKey(nextMonth, -1) : `${query.year}-12-31`;
    return {
      start: query.month !== undefined ? `${query.year}-${String(query.month).padStart(2, "0")}-01` : start,
      end,
    };
  }
  if (query.startDate || query.endDate) {
    return { start: query.startDate ?? "", end: query.endDate ?? "" };
  }
  const preset = query.datePreset ?? "all";
  const today = dillaDateKey(new Date());
  if (preset === "all") return null;
  if (preset === "today") return { start: today, end: today };
  if (preset === "yesterday") {
    const yesterday = shiftDateKey(today, -1);
    return { start: yesterday, end: yesterday };
  }
  if (preset === "this_week" || preset === "last_week") {
    const day = new Date(`${today}T00:00:00Z`).getUTCDay();
    let start = shiftDateKey(today, -((day + 6) % 7));
    if (preset === "last_week") start = shiftDateKey(start, -7);
    return { start, end: shiftDateKey(start, 6) };
  }
  if (preset === "this_month" || preset === "last_month") {
    const first = `${today.slice(0, 7)}-01`;
    const end = shiftDateKey(first, -1);
    return preset === "this_month"
      ? { start: first, end: shiftDateKey(shiftDateKey(first, 32).slice(0, 7) + "-01", -1) }
      : { start: `${end.slice(0, 7)}-01`, end };
  }
  if (preset === "this_year" || preset === "last_year") {
    const year = Number(today.slice(0, 4)) - (preset === "last_year" ? 1 : 0);
    return { start: `${year}-01-01`, end: `${year}-12-31` };
  }
  return null;
}

export async function listManagedStaffReports(
  session: StaffSession,
  query: StaffReportManagementQuery,
): Promise<StaffReportManagementResult> {
  if (API_BASE) {
    const params = new URLSearchParams({
      manage: "1",
      page: String(query.page),
      ordering: query.ordering,
    });
    if (query.datePreset && !query.date && !query.weekOf && query.year === undefined && !query.startDate && !query.endDate) {
      params.set("date_preset", query.datePreset);
    }
    if (query.date) params.set("date", query.date);
    if (query.weekOf) params.set("week_of", query.weekOf);
    if (query.year !== undefined) params.set("year", String(query.year));
    if (query.month !== undefined) params.set("month", String(query.month));
    if (query.day !== undefined) params.set("day", String(query.day));
    if (query.startDate) params.set("start_date", query.startDate);
    if (query.endDate) params.set("end_date", query.endDate);
    if (query.search?.trim()) params.set("search", query.search.trim());
    if (query.statuses?.length) params.set("status", query.statuses.join(","));
    if (query.category && query.category !== "all") params.set("category", query.category);
    if (query.institution) params.set("institution", query.institution);
    if (query.location?.trim()) params.set("location", query.location.trim());
    if (query.resolutionStatus) params.set("resolution_status", query.resolutionStatus);
    const response = await apiRequest<StaffReportManagementResult>(
      `/staff/reports?${params.toString()}`,
    );
    if (!response.ok) {
      throw new Error(response.error.message || "Could not load reports.");
    }
    return response.data;
  }

  const reports = session.role === "worker" ? [] : load().filter((report) => visible(session, report));
  const range = managementDateRange(query);
  const availableYears = [...new Set(reports.map((report) => Number(dillaDateKey(report.createdAt).slice(0, 4))))]
    .sort((left, right) => right - left);
  const organizationName = (id?: string) => loadOrgs().find((item) => item.id === id)?.name ?? "";
  const search = query.search?.trim().toLocaleLowerCase() ?? "";
  const matching = reports
    .map<StaffReportListItem>((report) => ({
      id: report.id,
      category: report.category,
      description: report.description,
      area: report.area,
      lat: report.lat,
      lng: report.lng,
      status: report.status,
      orgId: report.orgId,
      organizationName: organizationName(report.orgId),
      createdAt: report.createdAt,
      updatedAt: report.createdAt,
    }))
    .filter((report) => {
      const submittedDate = dillaDateKey(report.createdAt);
      if (range && (submittedDate < range.start || submittedDate > range.end)) return false;
      if (search && ![
        report.id,
        report.category,
        report.description,
        report.area,
        report.organizationName ?? "",
      ].some((value) => value.toLocaleLowerCase().includes(search))) return false;
      if (query.category && query.category !== "all" && report.category !== query.category) return false;
      if (query.institution && report.orgId !== query.institution) return false;
      if (query.location?.trim() && !report.area.toLocaleLowerCase().includes(query.location.trim().toLocaleLowerCase())) return false;
      return true;
    });
  const summaryReports = matching.filter((report) => {
    if (query.resolutionStatus === "resolved" && report.status !== "closed") return false;
    if (query.resolutionStatus === "unresolved" && report.status === "closed") return false;
    return true;
  });
  const byStatus: Partial<Record<Status, number>> = {};
  for (const report of summaryReports) byStatus[report.status] = (byStatus[report.status] ?? 0) + 1;
  const filteredReports = summaryReports.filter((report) =>
    !query.statuses?.length || query.statuses.includes(report.status),
  );
  const direction = query.ordering.startsWith("-") ? -1 : 1;
  const orderField = query.ordering.replace(/^-/, "");
  const sorted = filteredReports.sort((left, right) => {
    const a = orderField === "submitted_at" ? left.createdAt : orderField === "updated_at" ? left.updatedAt : orderField === "status" ? left.status : orderField === "category" ? left.category : orderField === "area" ? left.area : left.id;
    const b = orderField === "submitted_at" ? right.createdAt : orderField === "updated_at" ? right.updatedAt : orderField === "status" ? right.status : orderField === "category" ? right.category : orderField === "area" ? right.area : right.id;
    return (orderField === "submitted_at" || orderField === "updated_at"
      ? Date.parse(a) - Date.parse(b)
      : a.localeCompare(b)) * direction;
  });
  const pageSize = 25;
  const totalPages = Math.ceil(sorted.length / pageSize);
  const reportDates = query.year !== undefined && query.month !== undefined
    ? [...new Set(filteredReports.map((report) => dillaDateKey(report.createdAt)))].sort()
    : [];
  return {
    count: sorted.length,
    page: query.page,
    pageSize,
    totalPages,
    availableYears,
    reportDates,
    results: sorted.slice((query.page - 1) * pageSize, query.page * pageSize),
    summary: {
      submitted: byStatus.submitted ?? 0,
      awaitingReview: byStatus.under_review ?? 0,
      assigned: byStatus.assigned ?? 0,
      inProgress: byStatus.in_progress ?? 0,
      awaitingApproval: byStatus.resolution_submitted ?? 0,
      returned: byStatus.returned ?? 0,
      resolved: byStatus.closed ?? 0,
      byStatus,
    },
  };
}

export async function getStaffReport(s: StaffSession, id: string): Promise<Report | null> {
  if (API_BASE) {
    const res = await apiRequest<Report>(`/staff/reports/${encodeURIComponent(id)}`);
    return res.ok ? res.data : null;
  }
  await wait(120);
  if (s.role === "worker") return null;
  const r = load().find((x) => x.id === id);
  return r && visible(s, r) ? r : null;
}

const RULES: Record<StaffAction["type"], { role: "admin" | "provider" | "both"; from: Status[]; to?: Status }> = {
  start_review: { role: "admin", from: ["submitted"], to: "under_review" },
  mark_incomplete: { role: "admin", from: ["under_review"], to: "incomplete" },
  mark_duplicate: { role: "admin", from: ["under_review"], to: "duplicate" },
  assign: { role: "admin", from: ["under_review"], to: "assigned" },
  start_work: { role: "provider", from: ["assigned"], to: "in_progress" },
  submit_resolution: { role: "provider", from: ["in_progress", "returned"], to: "resolution_submitted" },
  approve: { role: "admin", from: ["resolution_submitted"], to: "closed" },
  return: { role: "admin", from: ["resolution_submitted"], to: "returned" },
  set_visibility: { role: "admin", from: ["under_review", "assigned", "in_progress", "resolution_submitted", "returned", "closed"] },
  change_category: { role: "admin", from: ["submitted", "under_review", "assigned", "in_progress", "returned"] },
  reassign: { role: "admin", from: ["assigned", "in_progress", "returned"], to: "assigned" },
  note: { role: "both", from: ["submitted", "under_review", "incomplete", "duplicate", "assigned", "in_progress", "resolution_submitted", "returned", "closed"] },
};

export async function staffAction(s: StaffSession, id: string, a: StaffAction): Promise<Report | string> {
  if (API_BASE) {
    const res = await apiRequest<Report>(`/staff/reports/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(a),
    });
    if (res.ok) return res.data;
    return res.error.message || "The action could not be completed.";
  }
  await wait(150);
  if (s.role === "worker") return "Your role cannot do this.";
  const reports = load();
  const r = reports.find((x) => x.id === id);
  if (!r || !visible(s, r)) return "Report not found.";
  const rule = RULES[a.type];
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
    if (!r.originalCategory) r.originalCategory = r.category;
    r.category = a.category;
    r.notes.push({ by: s.name, text: `Category changed from ${was} to ${next.label}. Reason: ${why}${/[.!?]$/.test(why) ? "" : "."}`, at: now });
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
    r.hideDescription = a.hideDescription ?? r.hideDescription ?? true;
    r.hideArea = a.hideArea ?? r.hideArea ?? true;
    if (a.hideEvidence !== undefined) r.hideEvidence = a.hideEvidence;
    r.notes.push({
      by: s.name,
      text: `Public visibility changed: description ${r.hideDescription ? "hidden" : "shown"}, location description ${r.hideArea ? "hidden" : "shown"}, photo ${a.hidePhoto ? "hidden" : "shown"}, exact map pin ${a.hideLocation ? "hidden" : "shown"}${a.hideEvidence === undefined ? "" : `, repair photo ${a.hideEvidence ? "hidden" : "shown"}`}.`,
      at: now,
    });
  } else if (a.type === "mark_incomplete" || a.type === "mark_duplicate") {
    r.status = rule.to!;
    r.history.push({ status: r.status, at: now });
    r.notes.push({
      by: s.name,
      text: `${a.type === "mark_incomplete" ? "Marked incomplete" : "Marked duplicate"}. Reason: ${a.reason.trim()}`,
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
      if (!API_BASE) {
        const orgWorkerIds = new Set(
          loadUsers()
            .filter((u) => u.role === "worker" && u.orgId === s.orgId)
            .map((u) => u.id)
        );
        let workerReports: Array<{ workerId?: string; reportRef?: string; status?: string }> = [];
        try {
          const raw = localStorage.getItem(WORKER_STORAGE_KEYS.REPORTS);
          const parsed = raw ? JSON.parse(raw) : [];
          workerReports = Array.isArray(parsed) ? parsed : [];
        } catch {
          workerReports = [];
        }
        const hasApprovedWorkerReport = workerReports.some(
          (wr) =>
            wr.reportRef === r.id &&
            wr.status === "approved" &&
            Boolean(wr.workerId && orgWorkerIds.has(wr.workerId))
        );
        if (!hasApprovedWorkerReport) {
          return "A field worker must submit the solved issue report and you must approve it before sending to City Administration.";
        }
      }
      r.resolution = { summary: a.summary.trim(), evidenceName: a.evidenceName, evidenceData: a.evidenceData, at: now };
    }
    if (a.type === "return") {
      if (!a.reason.trim()) return "Say what must be corrected.";
      r.notes.push({ by: s.name, text: `Returned for correction: ${a.reason.trim()}`, at: now });
    }
    r.status = rule.to!;
    r.history.push({ status: r.status, at: now });
  }
  save(reports);
  return r;
}

export async function listAllReportsForDashboard(s: StaffSession): Promise<Report[]> {
  if (API_BASE) {
    const res = await apiRequest<Report[]>("/staff/reports");
    if (!res.ok) throw new Error(res.error.message || "Could not load reports.");
    return res.data;
  }
  await wait(150);
  return s.role === "admin" ? load() : [];
}

export async function devSeedDemoReports(): Promise<void> {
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

/* ---------------- Phase 1 Mock Store (Organizations, Users, Workers, Tasks, Notifications, Audit) ---------------- */

type StoredUser = StaffUser & { passwordHash: string };

function mockHashPassword(raw: string): string {
  // Deterministic non-plaintext digest for browser mock only. Real backend uses Django PBKDF2.
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `mockhash$${(h >>> 0).toString(16)}`;
}

function checkMockPassword(user: StoredUser & { password?: string }, candidate: string): boolean {
  if (user.passwordHash) return user.passwordHash === mockHashPassword(candidate);
  return user.password === candidate;
}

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

function buildSeedUsers(now: string): StoredUser[] {
  return [
    {
      id: "u-admin",
      name: "City administrator",
      username: "admin",
      email: "admin@civicshield.local",
      role: "admin",
      position: "City Administrator",
      isActive: true,
      mustChangePassword: false,
      createdAt: now,
      lastLogin: null,
      passwordHash: mockHashPassword("admin12345"),
    },
    ...ORGS.map((o) => ({
      id: `u-${o.id}`,
      name: o.name,
      username: `provider_${o.id}`,
      email: `provider_${o.id}@civicshield.local`,
      role: "provider" as const,
      orgId: o.id,
      position: "Service Provider Manager",
      isActive: true,
      mustChangePassword: false,
      createdAt: now,
      lastLogin: null,
      passwordHash: mockHashPassword("provider12345"),
    })),
  ];
}

function loadUsers(): StoredUser[] {
  const now = new Date().toISOString();
  const seedUsers = buildSeedUsers(now);
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as (StoredUser & { password?: string })[];
      if (Array.isArray(parsed)) {
        let migrated = false;
        const seedByUsername = new Map(seedUsers.map((s) => [s.username.toLowerCase(), s]));
        const normalized = parsed.map((u) => {
          const seedMatch = seedByUsername.get((u.username ?? "").toLowerCase());
          const passwordHash =
            u.passwordHash ||
            (u.password ? mockHashPassword(u.password) : "") ||
            seedMatch?.passwordHash ||
            "";
          if (!u.passwordHash && passwordHash) migrated = true;
          const next: StoredUser = {
            id: u.id,
            name: u.name,
            username: u.username,
            email: u.email ?? "",
            phone: u.phone ?? "",
            position: u.position ?? "",
            role: u.role,
            orgId: u.orgId,
            availability: u.availability ?? (u.role === "worker" ? "on_duty" : undefined),
            shift: u.shift ?? (u.role === "worker" ? "Day (08:00 – 17:00)" : undefined),
            kebele: u.kebele ?? "",
            isActive: u.isActive ?? true,
            mustChangePassword: u.mustChangePassword ?? false,
            createdAt: u.createdAt ?? now,
            lastLogin: u.lastLogin ?? null,
            passwordHash,
          };
          if (u.password || u.isActive === undefined) migrated = true;
          return next;
        });

        const existingUsernames = new Set(normalized.map((u) => u.username.toLowerCase()));
        for (const seedUser of seedUsers) {
          if (!existingUsernames.has(seedUser.username.toLowerCase())) {
            normalized.push(seedUser);
            migrated = true;
          }
        }

        if (migrated) saveUsers(normalized);
        return normalized;
      }
    }
  } catch {
    /* use defaults */
  }
  saveUsers(seedUsers);
  return seedUsers;
}

function saveUsers(users: StoredUser[]) {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(users));
  } catch {
    /* ignore */
  }
}

function loadTasks(): WorkerTask[] {
  try {
    const raw = localStorage.getItem(TASK_KEY);
    if (raw) return JSON.parse(raw) as WorkerTask[];
  } catch {
    /* empty */
  }
  return [];
}

function saveTasks(tasks: WorkerTask[]) {
  try {
    localStorage.setItem(TASK_KEY, JSON.stringify(tasks));
  } catch {
    /* ignore */
  }
}

function loadNotifications(): (WorkerNotification & { recipientId: string })[] {
  try {
    const raw = localStorage.getItem(NOTIF_KEY);
    if (raw) return JSON.parse(raw) as (WorkerNotification & { recipientId: string })[];
  } catch {
    /* empty */
  }
  return [];
}

function saveNotifications(list: (WorkerNotification & { recipientId: string })[]) {
  try {
    localStorage.setItem(NOTIF_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

function loadWorkerReports(): (WorkerCompletionReport & { workerId: string })[] {
  try {
    const raw = localStorage.getItem(WORKER_REPORT_KEY);
    if (raw) return JSON.parse(raw) as (WorkerCompletionReport & { workerId: string })[];
  } catch {
    /* empty */
  }
  return [];
}

function saveWorkerReports(reports: (WorkerCompletionReport & { workerId: string })[]) {
  try {
    localStorage.setItem(WORKER_REPORT_KEY, JSON.stringify(reports));
  } catch {
    /* ignore */
  }
}

function loadResets(): PasswordResetRequestItem[] {
  try {
    const raw = localStorage.getItem(RESET_KEY);
    if (raw) return JSON.parse(raw) as PasswordResetRequestItem[];
  } catch {
    /* empty */
  }
  return [];
}

function saveResets(list: PasswordResetRequestItem[]) {
  try {
    localStorage.setItem(RESET_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

function loadAudit(): AuditLogEntry[] {
  try {
    const raw = localStorage.getItem(AUDIT_KEY);
    if (raw) return JSON.parse(raw) as AuditLogEntry[];
  } catch {
    /* empty */
  }
  return [];
}

function recordMockAudit(
  actor: Pick<StaffSession, "username" | "role" | "orgId"> | null,
  action: string,
  targetType: string,
  targetId: string,
  details: Record<string, unknown> = {}
) {
  const orgs = loadOrgs();
  const org = actor?.orgId ? orgs.find((o) => o.id === actor.orgId) : undefined;
  const entry: AuditLogEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action,
    actorUsername: actor?.username ?? "",
    actorRole: actor?.role ?? "",
    orgId: actor?.orgId ?? null,
    organizationName: org?.name ?? null,
    targetType,
    targetId,
    details,
    createdAt: new Date().toISOString(),
  };
  const all = loadAudit();
  try {
    localStorage.setItem(AUDIT_KEY, JSON.stringify([entry, ...all].slice(0, 200)));
  } catch {
    /* ignore */
  }
}

function publicUser(u: StoredUser): StaffUser {
  const { passwordHash: _p, ...rest } = u;
  const orgs = loadOrgs();
  const orgName = rest.orgId ? orgs.find((o) => o.id === rest.orgId)?.name : undefined;
  return {
    ...rest,
    organizationName: orgName,
    isActive: rest.isActive ?? true,
  };
}

interface StoredWorkerTaskMetaEntry {
  status?: string;
  progressPercent?: number;
  checklist?: Array<{ id?: string; label?: string; done?: boolean }>;
  updates?: Array<{ note?: string; timestamp?: string; status?: string; progressPercent?: number }>;
}

interface StoredCompletionReportEntry {
  id?: string;
  taskId?: string;
  workerId?: string;
  reportRef?: string;
  status?: string;
}

function readStoredTaskMetaMap(): Record<string, StoredWorkerTaskMetaEntry> {
  try {
    const raw = localStorage.getItem(WORKER_STORAGE_KEYS.TASK_META);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function readStoredCompletionReports(): StoredCompletionReportEntry[] {
  try {
    const raw = localStorage.getItem(WORKER_STORAGE_KEYS.REPORTS);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function computeTaskOverdue(t: WorkerTask): WorkerTask {
  const overdue = Boolean(
    t.status !== "completed" && t.dueDate && new Date(t.dueDate).getTime() < Date.now()
  );
  return { ...t, isOverdue: overdue };
}

function enrichTaskProgress(
  t: WorkerTask,
  metaMap: Record<string, StoredWorkerTaskMetaEntry>,
  completionReports: StoredCompletionReportEntry[]
): WorkerTask {
  const meta = metaMap[t.id];
  const linkedReport = completionReports.find((r) => r.taskId === t.id);

  let status: WorkerTaskStatus = t.status;
  if (t.status !== "completed") {
    if (meta?.status === "completed" || linkedReport?.status === "approved") {
      status = "completed";
    } else if (meta?.status === "in_progress" || meta?.status === "on_hold") {
      status = "in_progress";
    }
  }

  const defaultPct = status === "completed" ? 100 : status === "in_progress" ? 35 : 0;
  const metaPct = typeof meta?.progressPercent === "number" ? meta.progressPercent : undefined;
  const taskPct = typeof t.progressPercent === "number" ? t.progressPercent : undefined;
  const progressPercent =
    status === "completed"
      ? 100
      : Math.min(100, Math.max(0, Math.round(metaPct ?? taskPct ?? defaultPct)));

  const latestMetaNote =
    meta?.updates && meta.updates.length > 0
      ? [...meta.updates].reverse().find((u) => u.note?.trim())?.note?.trim()
      : undefined;
  const checklist =
    meta?.checklist && meta.checklist.length > 0
      ? meta.checklist.map((item) => item.label || "").filter(Boolean)
      : t.checklist;

  return computeTaskOverdue({
    ...t,
    status,
    progressPercent,
    progressNote: latestMetaNote || t.progressNote || t.completionNotes || "",
    checklist,
  });
}

function isCitizenReportFinal(status?: Status): boolean {
  return status === "closed" || status === "incomplete" || status === "duplicate";
}

function findActiveIssueTaskForWorker(
  workerId: string,
  tasks: WorkerTask[],
  reports: Report[],
  completionReports: StoredCompletionReportEntry[]
): WorkerTask | undefined {
  const reportById = new Map(reports.map((r) => [r.id, r]));
  return tasks.find((t) => {
    if (t.assignedToId !== workerId) return false;
    const ref = t.reportRef?.trim();
    if (!ref || ref === "Direct Assignment") return false;
    const citizenReport = reportById.get(ref);
    if (citizenReport && isCitizenReportFinal(citizenReport.status)) return false;
    const wrApproved = completionReports.some(
      (wr) => (wr.taskId === t.id || wr.reportRef === ref) && wr.status === "approved"
    );
    return !wrApproved;
  });
}

function toWorkerWithStats(u: StoredUser, tasks: WorkerTask[]): WorkerWithStats {
  const mine = tasks.filter((t) => t.assignedToId === u.id).map(computeTaskOverdue);
  return {
    ...publicUser(u),
    assignedTasksCount: mine.length,
    pendingTasksCount: mine.filter((t) => t.status === "pending").length,
    inProgressTasksCount: mine.filter((t) => t.status === "in_progress").length,
    completedTasksCount: mine.filter((t) => t.status === "completed").length,
    overdueTasksCount: mine.filter((t) => t.isOverdue).length,
  };
}

/* ---------------- Authentication ---------------- */

export async function staffLoginDetailed(
  usernameOrEmail: string,
  password: string,
  rememberMe = false
): Promise<{ session?: StaffSession; error?: string }> {
  const cleanId = usernameOrEmail.trim();
  if (!cleanId) return { error: "Enter your username or email." };
  if (!password) return { error: "Enter your password." };

  if (API_BASE) {
    const res = await apiRequest<{ access: string; refresh: string; user: StaffUser; rememberMe?: boolean }>(
      "/auth/login",
      {
        method: "POST",
        auth: false,
        body: JSON.stringify({ usernameOrEmail: cleanId, password, rememberMe }),
      }
    );
    if (!res.ok) {
      return { error: res.error.message || "Wrong username or password." };
    }
    accessToken = res.data.access;
    refreshToken = res.data.refresh;
    saveRememberedUsername(cleanId, rememberMe);
    const u = res.data.user;
    const session: StaffSession = {
      id: u.id,
      role: u.role,
      orgId: u.orgId,
      organizationName: u.organizationName,
      name: u.name,
      username: u.username,
      email: u.email,
      phone: u.phone,
      position: u.position,
      mustChangePassword: u.mustChangePassword,
      availability: u.availability,
      shift: u.shift,
      kebele: u.kebele,
      rememberMe,
    };
    setSession(session);
    return { session };
  }

  await wait(200);
  const users = loadUsers();
  const needle = cleanId.toLowerCase();
  const u = users.find(
    (x) =>
      x.username.toLowerCase() === needle ||
      (Boolean(x.email) && x.email!.toLowerCase() === needle)
  );
  if (!u || !checkMockPassword(u, password)) {
    recordMockAudit(null, "login_failed", "user", u?.id ?? "", { identifier: cleanId });
    return { error: "Wrong username or password." };
  }
  if (u.isActive === false) {
    recordMockAudit({ username: u.username, role: u.role, orgId: u.orgId }, "login_failed", "user", u.id, {
      reason: "inactive",
    });
    return { error: "This account is deactivated. Contact your administrator or service provider." };
  }

  u.lastLogin = new Date().toISOString();
  saveUsers(users);
  saveRememberedUsername(cleanId, rememberMe);

  const orgs = loadOrgs();
  const session: StaffSession = {
    id: u.id,
    role: u.role,
    orgId: u.orgId,
    organizationName: u.orgId ? orgs.find((o) => o.id === u.orgId)?.name : undefined,
    name: u.name,
    username: u.username,
    email: u.email,
    phone: u.phone,
    emergencyContact: u.emergencyContact,
    position: u.position,
    availability: u.availability,
    shift: u.shift,
    kebele: u.kebele,
    mustChangePassword: u.mustChangePassword,
    rememberMe,
  };
  recordMockAudit(session, "login_success", "user", u.id, { rememberMe });
  return { session };
}

export async function staffLogin(username: string, password: string): Promise<StaffSession | null> {
  const res = await staffLoginDetailed(username, password, false);
  return res.session ?? null;
}

export async function staffLogout(): Promise<void> {
  const current = getSession();
  if (API_BASE) {
    await apiRequest("/auth/logout", {
      method: "POST",
      auth: true,
      retry: false,
      body: JSON.stringify(refreshToken ? { refresh: refreshToken } : {}),
    }).catch(() => undefined);
    accessToken = null;
    refreshToken = null;
    setSession(null);
    return;
  }
  if (current) {
    recordMockAudit(current, "logout", "user", current.id ?? "");
  }
  setSession(null);
}

export async function changeOwnPassword(
  session: StaffSession,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: true; session: StaffSession } | { ok: false; error: string; fields?: Record<string, string> }> {
  if (API_BASE) {
    const res = await apiRequest<{ user: StaffUser }>("/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (!res.ok) return { ok: false, error: res.error.message || "Could not update password.", fields: res.error.fields };
    const updated: StaffSession = { ...session, mustChangePassword: false };
    setSession(updated);
    return { ok: true, session: updated };
  }

  await wait(150);
  if (newPassword.length < 8) {
    return { ok: false, error: "Use at least 8 characters.", fields: { newPassword: "Use at least 8 characters." } };
  }
  const users = loadUsers();
  const user = users.find((u) => u.id === session.id || u.username === session.username);
  if (!user || !checkMockPassword(user, currentPassword)) {
    return { ok: false, error: "Current password is incorrect.", fields: { currentPassword: "Current password is incorrect." } };
  }
  user.passwordHash = mockHashPassword(newPassword);
  user.mustChangePassword = false;
  saveUsers(users);
  const updated: StaffSession = { ...session, mustChangePassword: false };
  setSession(updated);
  recordMockAudit(session, "password_changed", "user", user.id);
  return { ok: true, session: updated };
}

export async function requestPasswordReset(identifier: string, reason = ""): Promise<{ ok: boolean; message: string }> {
  const clean = identifier.trim();
  if (!clean) return { ok: false, message: "Enter your username or email." };

  if (API_BASE) {
    const res = await apiRequest<{ message: string }>("/auth/forgot-password", {
      method: "POST",
      auth: false,
      body: JSON.stringify({ identifier: clean, reason: reason.trim() }),
    });
    if (!res.ok) return { ok: false, message: res.error.message || "Could not submit reset request." };
    return { ok: true, message: res.data.message };
  }

  await wait(150);
  const users = loadUsers();
  const needle = clean.toLowerCase();
  const matched = users.find(
    (u) => u.username.toLowerCase() === needle || (Boolean(u.email) && u.email!.toLowerCase() === needle)
  );
  const resets = loadResets();
  const item: PasswordResetRequestItem = {
    id: `rst-${Date.now()}`,
    identifier: clean,
    reason: reason.trim(),
    status: "pending",
    userId: matched?.id ?? null,
    userName: matched?.name ?? null,
    userRole: matched?.role ?? null,
    orgId: matched?.orgId ?? null,
    resolvedBy: null,
    createdAt: new Date().toISOString(),
    resolvedAt: null,
  };
  saveResets([item, ...resets]);
  recordMockAudit(
    matched ? { username: matched.username, role: matched.role, orgId: matched.orgId } : null,
    "password_reset_requested",
    "password_reset_request",
    item.id,
    { identifier: clean }
  );
  return {
    ok: true,
    message: "If a matching staff account exists, a password reset request has been sent to your administrator.",
  };
}

/* ---------------- Organizations & Admin Staff Users ---------------- */

export async function listOrganizations(): Promise<Organization[]> {
  if (API_BASE) {
    const res = await apiRequest<Organization[]>("/organizations");
    return res.ok ? res.data : [];
  }
  await wait(80);
  return loadOrgs();
}

export async function createOrganization(name: string, category: CategoryId): Promise<Organization | string> {
  if (API_BASE) {
    const res = await apiRequest<Organization>("/admin/organizations", {
      method: "POST",
      body: JSON.stringify({ name, category }),
    });
    if (!res.ok) return res.error.fields?.name || res.error.message || "Could not create organization.";
    return res.data;
  }

  await wait(120);
  const orgs = loadOrgs();
  const clean = name.trim();
  if (!clean) return "Enter the organization's name.";
  if (orgs.some((o) => o.name.toLowerCase() === clean.toLowerCase())) return "An organization with this name already exists.";
  const base = clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "org";
  let id = base;
  for (let n = 2; orgs.some((o) => o.id === id); n++) id = `${base}-${n}`;
  const org: Organization = { id, name: clean, category, createdAt: new Date().toISOString() };
  localStorage.setItem(ORG_KEY, JSON.stringify([...orgs, org]));
  recordMockAudit(getSession(), "organization_created", "organization", org.id, { name: clean, category });
  return org;
}

export async function listStaffUsers(): Promise<StaffUser[]> {
  if (API_BASE) {
    const res = await apiRequest<StaffUser[]>("/admin/users");
    return res.ok ? res.data : [];
  }
  await wait(80);
  return loadUsers().map(publicUser);
}

export function isUsernameAvailable(username: string): boolean {
  const clean = username.trim();
  if (!clean || /\s/.test(clean)) return false;
  if (API_BASE) return true; // Verified server-side when live backend is connected.
  return !loadUsers().some((u) => u.username.toLowerCase() === clean.toLowerCase());
}

export async function createStaffUser(input: {
  name: string;
  username: string;
  password: string;
  role: StaffRole;
  orgId?: string;
  email?: string;
  phone?: string;
  position?: string;
}): Promise<StaffUser | Record<string, string>> {
  if (API_BASE) {
    const res = await apiRequest<StaffUser>("/admin/users", {
      method: "POST",
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      return res.error.fields ?? { non_field_errors: res.error.message || "Validation failed." };
    }
    return res.data;
  }

  await wait(150);
  const users = loadUsers();
  const errors: Record<string, string> = {};
  const existingUsernames = users.map((u) => u.username);
  const existingEmails = users.map((u) => u.email ?? "").filter(Boolean);
  const formattedPhone = formatEthiopianPhone(input.phone ?? "");

  const nameErr = validateFullName(input.name);
  if (nameErr) errors.name = nameErr;

  const usernameErr = validateUniqueUsername(input.username, existingUsernames);
  if (usernameErr) errors.username = usernameErr;

  const phoneErr = validateEthiopianPhone(formattedPhone, true);
  if (phoneErr) errors.phone = phoneErr;

  const emailErr = validateEmailAddress(input.email ?? "", existingEmails, true);
  if (emailErr) errors.email = emailErr;

  const passwordErr = validateStrongPassword(input.password);
  if (passwordErr) errors.password = passwordErr;

  if ((input.role === "provider" || input.role === "worker") && !loadOrgs().some((o) => o.id === input.orgId)) {
    errors.orgId = "Choose an organization for a service-provider account.";
  }
  if (Object.keys(errors).length) return errors;

  const user: StoredUser = {
    id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: input.name.trim(),
    username: input.username.trim(),
    email: input.email!.trim().toLowerCase(),
    phone: formattedPhone,
    position: input.position?.trim() ?? "",
    role: input.role,
    orgId: input.role === "admin" ? undefined : input.orgId,
    isActive: true,
    mustChangePassword: input.role === "worker",
    createdAt: new Date().toISOString(),
    lastLogin: null,
    passwordHash: mockHashPassword(input.password),
  };
  saveUsers([...users, user]);
  recordMockAudit(getSession(), "staff_account_created", "user", user.id, { username: user.username, role: user.role });
  return publicUser(user);
}

/* ---------------- Admin Worker Monitoring & User Management ---------------- */

export async function updateAdminUser(
  session: StaffSession,
  userId: string,
  patch: { name?: string; email?: string; phone?: string; position?: string; isActive?: boolean }
): Promise<StaffUser | string> {
  if (session.role !== "admin") return "Your role cannot do this.";
  if (API_BASE) {
    const res = await apiRequest<StaffUser>(`/admin/users/${encodeURIComponent(userId)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    if (!res.ok) return res.error.message || "Could not update user.";
    return res.data;
  }

  await wait(120);
  const users = loadUsers();
  const target = users.find((u) => u.id === userId);
  if (!target) return "User not found.";
  if (patch.isActive === false && (target.id === session.id || target.username === session.username)) {
    return "You cannot deactivate your own administrator account.";
  }
  const wasActive = target.isActive ?? true;
  if (patch.name !== undefined) {
    const nameErr = validateFullName(patch.name);
    if (nameErr) return nameErr;
    target.name = patch.name.trim();
  }
  if (patch.email !== undefined) {
    const existingEmails = users.filter((u) => u.id !== target.id).map((u) => u.email ?? "").filter(Boolean);
    const emailErr = validateEmailAddress(patch.email, existingEmails, false, target.email);
    if (emailErr) return emailErr;
    target.email = patch.email.trim().toLowerCase();
  }
  if (patch.phone !== undefined) {
    const formattedPhone = patch.phone.trim() ? formatEthiopianPhone(patch.phone) : "";
    const phoneErr = validateEthiopianPhone(formattedPhone, false);
    if (phoneErr) return phoneErr;
    target.phone = formattedPhone;
  }
  if (patch.position !== undefined) target.position = patch.position.trim();
  if (patch.isActive !== undefined) target.isActive = patch.isActive;
  saveUsers(users);

  const action =
    patch.isActive !== undefined && patch.isActive !== wasActive
      ? target.isActive
        ? "staff_account_activated"
        : "staff_account_deactivated"
      : "staff_account_updated";
  recordMockAudit(session, action, "user", target.id, { username: target.username, isActive: target.isActive });
  return publicUser(target);
}

export async function resetAdminUserPassword(
  session: StaffSession,
  userId: string,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (session.role !== "admin") return { ok: false, error: "Your role cannot do this." };
  if (API_BASE) {
    const res = await apiRequest(`/admin/users/${encodeURIComponent(userId)}/reset-password`, {
      method: "POST",
      body: JSON.stringify({ newPassword }),
    });
    if (!res.ok) return { ok: false, error: res.error.fields?.newPassword || res.error.message || "Reset failed." };
    return { ok: true };
  }

  await wait(120);
  const passwordErr = validateStrongPassword(newPassword);
  if (passwordErr) return { ok: false, error: passwordErr };
  const users = loadUsers();
  const target = users.find((u) => u.id === userId);
  if (!target) return { ok: false, error: "User not found." };
  target.passwordHash = mockHashPassword(newPassword);
  target.mustChangePassword = true;
  saveUsers(users);
  const resets = loadResets().map((r) =>
    r.userId === target.id && r.status === "pending"
      ? { ...r, status: "resolved" as const, resolvedBy: session.name, resolvedAt: new Date().toISOString() }
      : r
  );
  saveResets(resets);
  recordMockAudit(session, "password_reset_by_admin", "user", target.id, { username: target.username });
  return { ok: true };
}

export async function getAdminWorkersSummary(session: StaffSession): Promise<AdminWorkersSummary | null> {
  if (session.role !== "admin") return null;
  if (API_BASE) {
    const res = await apiRequest<AdminWorkersSummary>("/admin/workers/summary");
    return res.ok ? res.data : null;
  }

  await wait(100);
  const orgs = loadOrgs();
  const workers = loadUsers().filter((u) => u.role === "worker");
  const tasks = loadTasks();

  const providers = orgs.map((org) => {
    const orgWorkers = workers.filter((w) => w.orgId === org.id);
    const activeWorkers = orgWorkers.filter((w) => w.isActive !== false).length;
    const inactiveWorkers = orgWorkers.length - activeWorkers;
    const workersWithAssignedTasks = orgWorkers.filter((w) =>
      tasks.some((t) => t.assignedToId === w.id)
    ).length;
    const workersWithCompletedTasks = orgWorkers.filter((w) =>
      tasks.some((t) => t.assignedToId === w.id && t.status === "completed")
    ).length;

    return {
      orgId: org.id,
      organizationName: org.name,
      category: org.category,
      totalWorkers: orgWorkers.length,
      activeWorkers,
      inactiveWorkers,
      workersWithAssignedTasks,
      workersWithCompletedTasks,
    };
  });

  return {
    totalOrganizations: orgs.length,
    totalWorkers: workers.length,
    activeWorkers: workers.filter((w) => w.isActive !== false).length,
    inactiveWorkers: workers.filter((w) => w.isActive === false).length,
    workersWithAssignedTasks: workers.filter((w) => tasks.some((t) => t.assignedToId === w.id)).length,
    workersWithCompletedTasks: workers.filter((w) =>
      tasks.some((t) => t.assignedToId === w.id && t.status === "completed")
    ).length,
    providers,
  };
}

export async function listAdminWorkers(
  session: StaffSession,
  params: { q?: string; orgId?: string; status?: "all" | "active" | "inactive"; taskFilter?: "all" | "with_assigned" | "with_completed"; page?: number; pageSize?: number } = {}
): Promise<PaginatedResult<WorkerWithStats>> {
  if (session.role !== "admin") return { count: 0, page: 1, pageSize: 10, totalPages: 1, results: [] };
  if (API_BASE) {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.orgId && params.orgId !== "all") qs.set("orgId", params.orgId);
    if (params.status && params.status !== "all") qs.set("status", params.status);
    if (params.taskFilter && params.taskFilter !== "all") qs.set("taskFilter", params.taskFilter);
    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("pageSize", String(params.pageSize));
    const res = await apiRequest<PaginatedResult<WorkerWithStats>>(`/admin/workers?${qs.toString()}`);
    return res.ok ? res.data : { count: 0, page: 1, pageSize: 10, totalPages: 1, results: [] };
  }

  await wait(80);
  const tasks = loadTasks();
  let rows = loadUsers()
    .filter((u) => u.role === "worker")
    .map((u) => toWorkerWithStats(u, tasks));

  if (params.orgId && params.orgId !== "all") {
    rows = rows.filter((w) => w.orgId === params.orgId);
  }
  if (params.status === "active") rows = rows.filter((w) => w.isActive !== false);
  if (params.status === "inactive") rows = rows.filter((w) => w.isActive === false);
  if (params.taskFilter === "with_assigned") rows = rows.filter((w) => w.assignedTasksCount > 0);
  if (params.taskFilter === "with_completed") rows = rows.filter((w) => w.completedTasksCount > 0);
  if (params.q?.trim()) {
    const q = params.q.trim().toLowerCase();
    rows = rows.filter((w) =>
      [w.name, w.username, w.email ?? "", w.phone ?? "", w.position ?? ""].some((v) =>
        v.toLowerCase().includes(q)
      )
    );
  }
  rows.sort((a, b) => a.name.localeCompare(b.name));

  const pageSize = Math.max(1, params.pageSize ?? 10);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(totalPages, Math.max(1, params.page ?? 1));
  const start = (page - 1) * pageSize;
  return {
    count: rows.length,
    page,
    pageSize,
    totalPages,
    results: rows.slice(start, start + pageSize),
  };
}

export async function getAdminWorkerDetail(
  session: StaffSession,
  workerId: string
): Promise<{ worker: WorkerWithStats; tasks: WorkerTask[] } | null> {
  if (session.role !== "admin") return null;
  if (API_BASE) {
    const res = await apiRequest<{ worker: WorkerWithStats; tasks: WorkerTask[] }>(
      `/admin/workers/${encodeURIComponent(workerId)}`
    );
    return res.ok ? res.data : null;
  }

  await wait(80);
  const u = loadUsers().find((x) => x.id === workerId && x.role === "worker");
  if (!u) return null;
  const allTasks = loadTasks();
  return {
    worker: toWorkerWithStats(u, allTasks),
    tasks: allTasks.filter((t) => t.assignedToId === u.id).map(computeTaskOverdue),
  };
}

export async function listAdminPasswordResets(session: StaffSession): Promise<PasswordResetRequestItem[]> {
  if (session.role !== "admin") return [];
  if (API_BASE) {
    const res = await apiRequest<PasswordResetRequestItem[]>("/admin/password-resets?status=pending");
    return res.ok ? res.data : [];
  }
  await wait(80);
  return loadResets().filter((r) => r.status === "pending");
}

export async function dismissAdminPasswordReset(session: StaffSession, resetId: string): Promise<boolean> {
  if (session.role !== "admin") return false;
  if (API_BASE) {
    const res = await apiRequest(`/admin/password-resets/${encodeURIComponent(resetId)}/dismiss`, {
      method: "POST",
    });
    return res.ok;
  }
  const list = loadResets().map((r) =>
    r.id === resetId ? { ...r, status: "dismissed" as const, resolvedBy: session.name, resolvedAt: new Date().toISOString() } : r
  );
  saveResets(list);
  return true;
}

export async function listAdminAuditLogs(session: StaffSession): Promise<AuditLogEntry[]> {
  if (session.role !== "admin") return [];
  if (API_BASE) {
    const res = await apiRequest<PaginatedResult<AuditLogEntry>>("/admin/audit-logs");
    return res.ok ? res.data.results : [];
  }
  await wait(80);
  return loadAudit();
}

/* ---------------- Service Provider Worker Management (Org-Isolated) ---------------- */

export async function listProviderWorkers(
  session: StaffSession,
  params: { q?: string; status?: "all" | "active" | "inactive" } = {}
): Promise<WorkerWithStats[]> {
  if (session.role !== "provider" || !session.orgId) return [];
  if (API_BASE) {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.status && params.status !== "all") qs.set("status", params.status);
    const res = await apiRequest<WorkerWithStats[]>(`/provider/workers?${qs.toString()}`);
    return res.ok ? res.data : [];
  }

  await wait(80);
  const tasks = loadTasks();
  let rows = loadUsers()
    .filter((u) => u.role === "worker" && u.orgId === session.orgId)
    .map((u) => toWorkerWithStats(u, tasks));

  if (params.status === "active") rows = rows.filter((w) => w.isActive !== false);
  if (params.status === "inactive") rows = rows.filter((w) => w.isActive === false);
  if (params.q?.trim()) {
    const q = params.q.trim().toLowerCase();
    rows = rows.filter((w) =>
      [w.name, w.username, w.position ?? "", w.email ?? "", w.phone ?? ""].some((v) =>
        v.toLowerCase().includes(q)
      )
    );
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

export async function listProviderWorkerPerformance(
  session: StaffSession
): Promise<WorkerPerformanceResult | null> {
  if (session.role !== "provider" || !session.orgId) return null;
  if (API_BASE) {
    const res = await apiRequest<WorkerPerformanceResult>(
      "/provider/workers/performance"
    );
    return res.ok ? res.data : null;
  }

  await wait(80);
  const tasks = loadTasks();
  let rows = loadUsers()
    .filter((u) => u.role === "worker" && u.orgId === session.orgId && u.isActive !== false)
    .map((u) => toWorkerWithStats(u, tasks));

  const ranked = rows.map((w) => {
    const assigned = w.assignedTasksCount;
    const completed = w.completedTasksCount;
    const overdue = w.overdueTasksCount;
    const completionRate = assigned > 0 ? completed / assigned : 0;
    return {
      rank: 0,
      worker: w,
      assignedTasks: assigned,
      completedTasks: completed,
      pendingTasks: w.pendingTasksCount,
      inProgressTasks: w.inProgressTasksCount,
      overdueTasks: overdue,
      completionRate,
    };
  });

  ranked.sort(
    (a, b) =>
      b.completionRate - a.completionRate ||
      b.completedTasks - a.completedTasks ||
      a.overdueTasks - b.overdueTasks ||
      a.worker.name.localeCompare(b.worker.name)
  );

  ranked.forEach((item, i) => {
    item.rank = i + 1;
  });

  const orgs = loadOrgs();
  const orgName = orgs.find((o) => o.id === session.orgId)?.name ?? session.orgId;

  return {
    organizationId: session.orgId,
    organizationName: orgName,
    totalWorkers: ranked.length,
    results: ranked,
  };
}

export async function createProviderWorker(
  session: StaffSession,
  input: { name: string; username: string; password: string; email?: string; phone?: string; position: string }
): Promise<WorkerWithStats | Record<string, string>> {
  if (session.role !== "provider" || !session.orgId) {
    return { non_field_errors: "Your role cannot do this." };
  }
  if (API_BASE) {
    const res = await apiRequest<WorkerWithStats>("/provider/workers", {
      method: "POST",
      body: JSON.stringify(input),
    });
    if (!res.ok) return res.error.fields ?? { non_field_errors: res.error.message || "Validation failed." };
    return res.data;
  }

  await wait(150);
  const users = loadUsers();
  const errors: Record<string, string> = {};
  const existingUsernames = users.map((u) => u.username);
  const existingEmails = users.map((u) => u.email ?? "").filter(Boolean);
  const formattedPhone = formatEthiopianPhone(input.phone ?? "");

  const nameErr = validateFullName(input.name);
  if (nameErr) errors.name = nameErr;

  const usernameErr = validateUniqueUsername(input.username, existingUsernames);
  if (usernameErr) errors.username = usernameErr;

  if (!input.position.trim()) errors.position = "Enter a worker position or job title.";

  const phoneErr = validateEthiopianPhone(formattedPhone, true);
  if (phoneErr) errors.phone = phoneErr;

  const emailErr = validateEmailAddress(input.email ?? "", existingEmails, true);
  if (emailErr) errors.email = emailErr;

  const passwordErr = validateStrongPassword(input.password);
  if (passwordErr) errors.password = passwordErr;

  if (Object.keys(errors).length) return errors;

  const orgName = loadOrgs().find((o) => o.id === session.orgId)?.name ?? session.orgId;
  const worker: StoredUser = {
    id: `u-w-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: input.name.trim(),
    username: input.username.trim(),
    email: input.email!.trim().toLowerCase(),
    phone: formattedPhone,
    position: input.position.trim(),
    role: "worker",
    orgId: session.orgId,
    isActive: true,
    mustChangePassword: true,
    createdAt: new Date().toISOString(),
    lastLogin: null,
    passwordHash: mockHashPassword(input.password),
  };
  saveUsers([...users, worker]);

  const notifs = loadNotifications();
  saveNotifications([
    {
      id: `n-${Date.now()}`,
      recipientId: worker.id,
      title: "Welcome to CivicShield",
      message: `Your worker account for ${orgName} has been created. Please update your temporary password.`,
      kind: "account_notice",
      isRead: false,
      createdAt: new Date().toISOString(),
    },
    ...notifs,
  ]);

  recordMockAudit(session, "worker_created", "user", worker.id, {
    username: worker.username,
    position: worker.position,
  });
  return toWorkerWithStats(worker, loadTasks());
}

export async function getProviderWorkerDetail(
  session: StaffSession,
  workerId: string
): Promise<{ worker: WorkerWithStats; tasks: WorkerTask[] } | null> {
  if (session.role !== "provider" || !session.orgId) return null;
  if (API_BASE) {
    const res = await apiRequest<{ worker: WorkerWithStats; tasks: WorkerTask[] }>(
      `/provider/workers/${encodeURIComponent(workerId)}`
    );
    return res.ok ? res.data : null;
  }

  await wait(80);
  const u = loadUsers().find(
    (x) => x.id === workerId && x.role === "worker" && x.orgId === session.orgId
  );
  if (!u) return null;
  const tasks = loadTasks();
  return {
    worker: toWorkerWithStats(u, tasks),
    tasks: tasks.filter((t) => t.assignedToId === u.id && t.orgId === session.orgId).map(computeTaskOverdue),
  };
}

export async function updateProviderWorker(
  session: StaffSession,
  workerId: string,
  patch: {
    name?: string;
    email?: string;
    phone?: string;
    position?: string;
    isActive?: boolean;
    availability?: WorkerDutyStatus;
    shift?: string;
    kebele?: string;
  }
): Promise<WorkerWithStats | string> {
  if (session.role !== "provider" || !session.orgId) return "Your role cannot do this.";
  if (API_BASE) {
    const res = await apiRequest<WorkerWithStats>(`/provider/workers/${encodeURIComponent(workerId)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    if (!res.ok) return res.error.message || "Could not update worker.";
    return res.data;
  }

  await wait(120);
  const users = loadUsers();
  const worker = users.find(
    (x) => x.id === workerId && x.role === "worker" && x.orgId === session.orgId
  );
  if (!worker) return "Worker not found.";
  const wasActive = worker.isActive ?? true;
  if (patch.name !== undefined) {
    const nameErr = validateFullName(patch.name);
    if (nameErr) return nameErr;
    worker.name = patch.name.trim();
  }
  if (patch.position !== undefined) {
    if (!patch.position.trim()) return "Enter a worker position or job title.";
    worker.position = patch.position.trim();
  }
  if (patch.email !== undefined) {
    const existingEmails = users.filter((u) => u.id !== worker.id).map((u) => u.email ?? "").filter(Boolean);
    const emailErr = validateEmailAddress(patch.email, existingEmails, false, worker.email);
    if (emailErr) return emailErr;
    worker.email = patch.email.trim().toLowerCase();
  }
  if (patch.phone !== undefined) {
    const formattedPhone = patch.phone.trim() ? formatEthiopianPhone(patch.phone) : "";
    const phoneErr = validateEthiopianPhone(formattedPhone, false);
    if (phoneErr) return phoneErr;
    worker.phone = formattedPhone;
  }
  if (patch.isActive !== undefined) worker.isActive = patch.isActive;
  if (patch.availability !== undefined) worker.availability = patch.availability;
  if (patch.shift !== undefined) worker.shift = patch.shift.trim();
  if (patch.kebele !== undefined) worker.kebele = patch.kebele.trim();
  saveUsers(users);

  const action =
    patch.isActive !== undefined && patch.isActive !== wasActive
      ? worker.isActive
        ? "worker_activated"
        : "worker_deactivated"
      : "worker_updated";
  recordMockAudit(session, action, "user", worker.id, { username: worker.username, isActive: worker.isActive });
  return toWorkerWithStats(worker, loadTasks());
}

export async function resetProviderWorkerPassword(
  session: StaffSession,
  workerId: string,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (session.role !== "provider" || !session.orgId) return { ok: false, error: "Your role cannot do this." };
  if (API_BASE) {
    const res = await apiRequest(`/provider/workers/${encodeURIComponent(workerId)}/reset-password`, {
      method: "POST",
      body: JSON.stringify({ newPassword }),
    });
    if (!res.ok) return { ok: false, error: res.error.fields?.newPassword || res.error.message || "Reset failed." };
    return { ok: true };
  }

  await wait(120);
  const passwordErr = validateStrongPassword(newPassword);
  if (passwordErr) return { ok: false, error: passwordErr };
  const users = loadUsers();
  const worker = users.find(
    (x) => x.id === workerId && x.role === "worker" && x.orgId === session.orgId
  );
  if (!worker) return { ok: false, error: "Worker not found." };
  worker.passwordHash = mockHashPassword(newPassword);
  worker.mustChangePassword = true;
  saveUsers(users);

  const resets = loadResets().map((r) =>
    r.userId === worker.id && r.status === "pending"
      ? { ...r, status: "resolved" as const, resolvedBy: session.name, resolvedAt: new Date().toISOString() }
      : r
  );
  saveResets(resets);

  saveNotifications([
    {
      id: `n-${Date.now()}`,
      recipientId: worker.id,
      title: "Password reset",
      message: "Your service provider reset your password. Please sign in and set a new personal password.",
      kind: "account_notice",
      isRead: false,
      createdAt: new Date().toISOString(),
    },
    ...loadNotifications(),
  ]);
  recordMockAudit(session, "password_reset_by_provider", "user", worker.id, { username: worker.username });
  return { ok: true };
}

export async function listProviderTasks(session: StaffSession): Promise<WorkerTask[]> {
  if (session.role !== "provider" || !session.orgId) return [];
  if (API_BASE) {
    const res = await apiRequest<WorkerTask[]>("/provider/tasks");
    return res.ok ? res.data : [];
  }

  await wait(80);
  const metaMap = readStoredTaskMetaMap();
  const completionReports = readStoredCompletionReports();
  const reportsById = new Map(load().map((r) => [r.id, r]));
  return loadTasks()
    .filter((t) => {
      if (t.orgId !== session.orgId) return false;
      const ref = t.reportRef?.trim();
      if (!ref || ref === "Direct Assignment") return true;
      const linked = reportsById.get(ref);
      return Boolean(linked && visible(session, linked));
    })
    .map((t) => enrichTaskProgress(t, metaMap, completionReports));
}

export async function createProviderTask(
  session: StaffSession,
  input: {
    title: string;
    description?: string;
    reportRef?: string;
    area?: string;
    lat?: number;
    lng?: number;
    category?: CategoryId;
    shift?: string;
    assignedToId: string;
    priority?: WorkerTaskPriority;
    dueDate?: string | null;
  }
): Promise<WorkerTask | string> {
  if (session.role !== "provider" || !session.orgId) return "Your role cannot do this.";
  if (API_BASE) {
    const res = await apiRequest<WorkerTask>("/provider/tasks", {
      method: "POST",
      body: JSON.stringify(input),
    });
    if (!res.ok) return res.error.message || "Could not create task.";
    return res.data;
  }

  await wait(120);
  if (!input.title.trim()) return "Enter a task title.";
  const worker = loadUsers().find(
    (u) => u.id === input.assignedToId && u.role === "worker" && u.orgId === session.orgId
  );
  if (!worker) return "Worker not found in your organization.";
  if (worker.isActive === false) return "Cannot assign a task to an inactive worker.";

  const cleanRef = input.reportRef?.trim() ?? "";
  const allTasks = loadTasks();
  const allReports = load();
  const completionReports = readStoredCompletionReports();
  const linkedReport = cleanRef ? allReports.find((r) => r.id === cleanRef) : undefined;

  if (cleanRef && cleanRef !== "Direct Assignment") {
    if (!linkedReport || !visible(session, linkedReport)) {
      return "This report is not assigned to your organization or does not match your service category.";
    }
    const existingForIssue = allTasks.find((t) => t.reportRef?.trim() === cleanRef);
    if (existingForIssue) {
      return `Issue ${cleanRef} is already assigned to ${existingForIssue.assignedToName}. Each issue can only be assigned to one worker.`;
    }
    const busyTask = findActiveIssueTaskForWorker(worker.id, allTasks, allReports, completionReports);
    if (busyTask) {
      return `${worker.name} is already assigned to issue ${busyTask.reportRef}. Each worker can handle only one active issue at a time.`;
    }
  }

  const orgName = loadOrgs().find((o) => o.id === session.orgId)?.name ?? session.orgId;
  const now = new Date().toISOString();
  const task: WorkerTask = {
    id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    title: input.title.trim(),
    description: input.description?.trim() ?? linkedReport?.description ?? "",
    reportRef: cleanRef,
    category: input.category ?? linkedReport?.category,
    area: input.area?.trim() || linkedReport?.area || worker.kebele || orgName,
    lat: input.lat ?? linkedReport?.lat,
    lng: input.lng ?? linkedReport?.lng,
    shift: input.shift?.trim() || worker.shift || "",
    orgId: session.orgId,
    organizationName: orgName,
    assignedToId: worker.id,
    assignedToName: worker.name,
    assignedToUsername: worker.username,
    assignedByName: session.name,
    status: "pending",
    progressPercent: 0,
    progressNote: "",
    priority: input.priority ?? "medium",
    dueDate: input.dueDate || null,
    completedAt: null,
    completionNotes: "",
    isOverdue: false,
    createdAt: now,
    updatedAt: now,
  };
  saveTasks([task, ...allTasks]);
  if (linkedReport && linkedReport.orgId === session.orgId) {
    const reports = load();
    const targetReport = reports.find((r) => r.id === linkedReport.id);
    if (targetReport) {
      targetReport.notes = targetReport.notes ?? [];
      targetReport.notes.push({
        by: session.name,
        text: `Assigned field worker ${worker.name} (@${worker.username}) to resolve this issue.`,
        at: now,
      });
      if (targetReport.status === "assigned") {
        targetReport.status = "in_progress";
        targetReport.history.push({ status: "in_progress", at: now });
      }
      save(reports);
    }
  }
  saveNotifications([
    {
      id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      recipientId: worker.id,
      title: `New task assigned: ${task.title}`,
      message: `You have been assigned '${task.title}' by ${session.name}.`,
      kind: "task_assigned",
      relatedTaskId: task.id,
      isRead: false,
      createdAt: now,
    },
    ...loadNotifications(),
  ]);
  recordMockAudit(session, "task_created", "task", task.id, { title: task.title, assignedTo: worker.username });
  return computeTaskOverdue(task);
}

export async function listProviderPasswordResets(session: StaffSession): Promise<PasswordResetRequestItem[]> {
  if (session.role !== "provider" || !session.orgId) return [];
  if (API_BASE) {
    const res = await apiRequest<PasswordResetRequestItem[]>("/provider/password-resets");
    return res.ok ? res.data : [];
  }
  await wait(80);
  return loadResets().filter(
    (r) => r.status === "pending" && r.userRole === "worker" && r.orgId === session.orgId
  );
}

/* ---------------- Worker Dashboard, Tasks, Notifications, Profile ---------------- */

export async function getWorkerDashboard(session: StaffSession): Promise<WorkerDashboardData | null> {
  if (session.role !== "worker") return null;
  if (API_BASE) {
    const res = await apiRequest<WorkerDashboardData>("/worker/dashboard");
    return res.ok ? res.data : null;
  }

  await wait(100);
  const users = loadUsers();
  const me = users.find((u) => u.id === session.id || u.username === session.username);
  if (!me) return null;
  const allReports = load();
  const reportById = new Map(allReports.map((r) => [r.id, r]));
  const tasks = loadTasks()
    .filter((t) => t.assignedToId === me.id)
    .map((t) => {
      const linked = t.reportRef ? reportById.get(t.reportRef) : undefined;
      if (!linked) return computeTaskOverdue(t);
      return computeTaskOverdue({
        ...t,
        area: t.area || linked.area,
        lat: t.lat ?? linked.lat,
        lng: t.lng ?? linked.lng,
        category: t.category ?? linked.category,
        reportArea: linked.area,
        reportDescription: linked.description,
        reportLat: linked.lat,
        reportLng: linked.lng,
        reportPhoto: linked.photoData,
        reportStatus: linked.status,
      });
    });
  const notifications = loadNotifications()
    .filter((n) => n.recipientId === me.id)
    .map(({ recipientId: _r, ...rest }) => rest);

  return {
    profile: publicUser(me),
    stats: {
      assigned: tasks.length,
      pending: tasks.filter((t) => t.status === "pending").length,
      inProgress: tasks.filter((t) => t.status === "in_progress").length,
      completed: tasks.filter((t) => t.status === "completed").length,
      overdue: tasks.filter((t) => t.isOverdue).length,
    },
    tasks,
    notifications,
    unreadNotificationsCount: notifications.filter((n) => !n.isRead).length,
  };
}

export async function listWorkerTasks(session: StaffSession): Promise<WorkerTask[]> {
  if (session.role !== "worker") return [];
  if (API_BASE) {
    const res = await apiRequest<WorkerTask[]>("/worker/tasks");
    return res.ok ? res.data : [];
  }
  const dashboard = await getWorkerDashboard(session);
  return dashboard?.tasks ?? [];
}

export async function getWorkerTask(session: StaffSession, taskId: string): Promise<WorkerTask | null> {
  const tasks = await listWorkerTasks(session);
  return tasks.find((task) => task.id === taskId) ?? null;
}

export async function updateWorkerTaskProgress(
  session: StaffSession,
  taskId: string,
  update: {
    status: WorkerTaskStatus;
    progressPercent: number;
    progressNote: string;
    checklist: string[];
  }
): Promise<WorkerTask | string> {
  if (session.role !== "worker") return "Your role cannot do this.";
  if (API_BASE) {
    const res = await apiRequest<WorkerTask>(`/worker/tasks/${encodeURIComponent(taskId)}`, {
      method: "PATCH",
      body: JSON.stringify(update),
    });
    if (!res.ok) return res.error.message || "Could not update task progress.";
    return res.data;
  }

  await wait(120);
  const tasks = loadTasks();
  const task = tasks.find((item) => item.id === taskId && item.assignedToId === session.id);
  if (!task) return "Task not found.";
  if (task.status === "completed" && update.status !== "completed") {
    return "Completed tasks cannot be reopened.";
  }
  task.status = update.status;
  task.progressPercent =
    update.status === "completed"
      ? 100
      : Math.min(100, Math.max(0, Math.round(update.progressPercent)));
  if (update.progressNote.trim()) {
    task.progressNote = update.progressNote.trim();
  }
  task.checklist = [...update.checklist];
  if (update.status === "completed" && !task.completedAt) task.completedAt = new Date().toISOString();
  task.updatedAt = new Date().toISOString();
  saveTasks(tasks);
  recordMockAudit(session, "worker_task_progress_updated", "task", task.id);
  return computeTaskOverdue(task);
}

export async function updateWorkerTaskStatus(
  session: StaffSession,
  taskId: string,
  status: WorkerTaskStatus,
  completionNotes = ""
): Promise<WorkerTask | string> {
  if (session.role !== "worker") return "Your role cannot do this.";
  if (API_BASE) {
    const res = await apiRequest<WorkerTask>(`/worker/tasks/${encodeURIComponent(taskId)}`, {
      method: "PATCH",
      body: JSON.stringify({ status, completionNotes }),
    });
    if (!res.ok) return res.error.message || "Could not update task.";
    return res.data;
  }

  await wait(120);
  const tasks = loadTasks();
  const task = tasks.find((t) => t.id === taskId && t.assignedToId === session.id);
  if (!task) return "Task not found.";
  if (task.status === "completed" && status !== "completed") {
    return "Completed tasks cannot be reopened.";
  }
  const oldStatus = task.status;
  const now = new Date().toISOString();
  task.status = status;
  if (status === "completed") {
    task.progressPercent = 100;
  } else if (status === "in_progress" && (!task.progressPercent || task.progressPercent === 0)) {
    task.progressPercent = 35;
  } else if (status === "pending") {
    task.progressPercent = 0;
  }
  if (completionNotes.trim()) {
    task.completionNotes = completionNotes.trim();
    task.progressNote = completionNotes.trim();
  }
  if (status === "completed" && !task.completedAt) task.completedAt = now;
  task.updatedAt = now;
  saveTasks(tasks);
  if (status === "completed" && oldStatus !== "completed" && task.reportRef && task.reportRef !== "Direct Assignment") {
    const reports = load();
    const targetReport = reports.find((r) => r.id === task.reportRef);
    if (targetReport) {
      targetReport.notes = targetReport.notes ?? [];
      targetReport.notes.push({
        by: task.assignedToName,
        text: `Worker ${task.assignedToName} completed field work and submitted a report awaiting provider review.`,
        at: now,
      });
      save(reports);
    }
  }
  recordMockAudit(session, "task_status_changed", "task", task.id, { from: oldStatus, to: status });
  return computeTaskOverdue(task);
}

export async function listWorkerReports(session: StaffSession): Promise<WorkerCompletionReport[]> {
  if (session.role !== "worker") return [];
  if (API_BASE) {
    const res = await apiRequest<WorkerCompletionReport[]>("/worker/reports");
    return res.ok ? res.data : [];
  }
  await wait(80);
  return loadWorkerReports()
    .filter((report) => report.workerId === session.id)
    .map(({ workerId: _workerId, ...report }) => report);
}

export async function getWorkerReport(
  session: StaffSession,
  reportId: string
): Promise<WorkerCompletionReport | null> {
  if (session.role !== "worker") return null;
  if (API_BASE) {
    const res = await apiRequest<WorkerCompletionReport>(`/worker/reports/${encodeURIComponent(reportId)}`);
    return res.ok ? res.data : null;
  }
  const report = loadWorkerReports().find(
    (item) => item.id === reportId && item.workerId === session.id
  );
  if (!report) return null;
  const { workerId: _workerId, ...result } = report;
  return result;
}

export async function submitWorkerReport(
  session: StaffSession,
  input: {
    taskId: string;
    summary: string;
    technicalAction: string;
    materials: string;
    images: { name: string; data?: string }[];
  }
): Promise<WorkerCompletionReport | string> {
  if (session.role !== "worker") return "Your role cannot do this.";
  if (API_BASE) {
    const res = await apiRequest<WorkerCompletionReport>("/worker/reports", {
      method: "POST",
      body: JSON.stringify(input),
    });
    if (!res.ok) return res.error.message || "Could not submit the completion report.";
    return res.data;
  }

  await wait(120);
  const task = loadTasks().find(
    (item) => item.id === input.taskId && item.assignedToId === session.id
  );
  if (!task) return "Task not found.";
  if (!input.summary.trim()) return "Enter a work completion summary.";

  const submittedAt = new Date().toISOString();
  const report: WorkerCompletionReport = {
    id: `wr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    taskId: task.id,
    taskTitle: task.title,
    reportRef: task.reportRef,
    summary: input.summary.trim(),
    technicalAction: input.technicalAction.trim(),
    materials: input.materials.trim(),
    images: input.images,
    submittedAt,
    reviewStatus: "pending",
    statusHistory: [{ status: "Submitted for review", at: submittedAt }],
  };
  saveWorkerReports([{ ...report, workerId: session.id ?? "" }, ...loadWorkerReports()]);
  recordMockAudit(session, "worker_report_submitted", "worker_report", report.id, {
    taskId: task.id,
  });
  return report;
}

export async function markWorkerNotificationRead(session: StaffSession, notificationId: string): Promise<boolean> {
  if (session.role !== "worker") return false;
  if (API_BASE) {
    const res = await apiRequest(`/worker/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: "POST",
    });
    return res.ok;
  }
  const list = loadNotifications().map((n) =>
    n.id === notificationId && n.recipientId === session.id ? { ...n, isRead: true } : n
  );
  saveNotifications(list);
  return true;
}

export async function markAllWorkerNotificationsRead(session: StaffSession): Promise<boolean> {
  if (session.role !== "worker") return false;
  if (API_BASE) {
    const res = await apiRequest("/worker/notifications/read-all", { method: "POST" });
    return res.ok;
  }
  const list = loadNotifications().map((n) =>
    n.recipientId === session.id ? { ...n, isRead: true } : n
  );
  saveNotifications(list);
  return true;
}

export async function updateWorkerProfile(
  session: StaffSession,
  patch: { phone?: string; email?: string; emergencyContact?: string; availability?: WorkerDutyStatus }
): Promise<StaffUser | string> {
  if (session.role !== "worker") return "Your role cannot do this.";
  if (API_BASE) {
    const res = await apiRequest<StaffUser>("/worker/profile", {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    if (!res.ok) return res.error.fields?.email || res.error.message || "Could not update profile.";
    const updatedSession = {
      ...session,
      phone: res.data.phone,
      email: res.data.email,
      emergencyContact: res.data.emergencyContact,
      availability: res.data.availability,
      shift: res.data.shift,
      kebele: res.data.kebele,
    };
    setSession(updatedSession);
    return res.data;
  }

  await wait(120);
  const users = loadUsers();
  const me = users.find((u) => u.id === session.id && u.role === "worker");
  if (!me) return "Worker not found.";
  if (patch.email !== undefined) {
    const cleanEmail = patch.email.trim().toLowerCase();
    if (cleanEmail && users.some((u) => u.id !== me.id && u.email?.toLowerCase() === cleanEmail)) {
      return "This email address is already in use.";
    }
    me.email = cleanEmail;
  }
  if (patch.phone !== undefined) me.phone = patch.phone.trim();
  if (patch.emergencyContact !== undefined) me.emergencyContact = patch.emergencyContact.trim();
  if (patch.availability !== undefined) me.availability = patch.availability;
  saveUsers(users);
  setSession({
    ...session,
    phone: me.phone,
    email: me.email,
    emergencyContact: me.emergencyContact,
    availability: me.availability,
  });
  recordMockAudit(session, "worker_profile_updated", "user", me.id);
  return publicUser(me);
}

async function updateStaffContactProfile(
  session: StaffSession,
  allowedRole: "provider" | "admin",
  auditAction: string,
  patch: { name?: string; phone?: string; email?: string; emergencyContact?: string }
): Promise<StaffUser | string> {
  if (session.role !== allowedRole) return "Your role cannot do this.";
  await wait(120);
  const users = loadUsers();
  const me = users.find(
    (u) => (u.id === session.id || u.username === session.username) && u.role === allowedRole
  );
  if (!me) return "Account not found.";
  if (patch.name !== undefined) {
    if (!patch.name.trim()) return "Enter your display name.";
    me.name = patch.name.trim();
  }
  if (patch.email !== undefined) {
    const cleanEmail = patch.email.trim().toLowerCase();
    if (cleanEmail && users.some((u) => u.id !== me.id && u.email?.toLowerCase() === cleanEmail)) {
      return "This email address is already in use.";
    }
    me.email = cleanEmail;
  }
  if (patch.phone !== undefined) me.phone = patch.phone.trim();
  if (patch.emergencyContact !== undefined) me.emergencyContact = patch.emergencyContact.trim();
  saveUsers(users);
  setSession({
    ...session,
    name: me.name,
    phone: me.phone,
    email: me.email,
    emergencyContact: me.emergencyContact,
  });
  recordMockAudit(session, auditAction, "user", me.id);
  return publicUser(me);
}

export async function updateProviderProfile(
  session: StaffSession,
  patch: { name?: string; phone?: string; email?: string; emergencyContact?: string }
): Promise<StaffUser | string> {
  return updateStaffContactProfile(session, "provider", "provider_profile_updated", patch);
}

export async function updateAdminProfile(
  session: StaffSession,
  patch: { name?: string; phone?: string; email?: string; emergencyContact?: string }
): Promise<StaffUser | string> {
  return updateStaffContactProfile(session, "admin", "admin_profile_updated", patch);
}

/* ---------------- Public issues page (mock) ---------------- */

const PUBLIC_STATUSES: Status[] = ["assigned", "in_progress", "resolution_submitted", "returned", "closed"];

function toIssue(r: Report): PublicIssue {
  const closedAt = r.history.find((h) => h.status === "closed")?.at;
  return {
    id: r.id,
    category: r.category,
    description: r.hideDescription === false ? r.description : "",
    area: r.hideArea === false ? r.area : "Dilla City",
    submittedAt: r.createdAt,
    statusLabel: PUBLIC_LABEL[r.status],
    group: r.status === "closed" ? "solved" : r.status === "under_review" ? "under_review" : "being_fixed",
    resolvedAt: closedAt,
    resolution: r.status === "closed" ? r.resolution?.summary : undefined,
    photo: r.hidePhoto === false ? r.photoData : undefined,
    evidencePhoto: r.status === "closed" && r.hideEvidence === false ? r.resolution?.evidenceData : undefined,
    lat: r.hideLocation === false ? r.lat : undefined,
    lng: r.hideLocation === false ? r.lng : undefined,
  };
}

export async function listPublicIssues(): Promise<PublicIssuesData> {
  await wait(150);
  const visibleReports = load().filter((r) => PUBLIC_STATUSES.includes(r.status));
  const lastActivity = (r: Report) => +new Date(r.history[r.history.length - 1]?.at ?? r.createdAt);
  const issues = [...visibleReports].sort((a, b) => lastActivity(b) - lastActivity(a)).map(toIssue);
  const count = (g: PublicIssue["group"]) => issues.filter((i) => i.group === g).length;
  return {
    stats: { reported: issues.length, underReview: count("under_review"), beingFixed: count("being_fixed"), solved: count("solved") },
    issues,
  };
}
