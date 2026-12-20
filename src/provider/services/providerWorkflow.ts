import { listOrgNotifications, listProviderTasks, listProviderWorkers, listStaffReports, staffAction } from "../../api/client";
import type { Report, StaffSession, WorkerTask, WorkerWithStats } from "../../types";
import type {
  WorkerCompletionReport,
  WorkerNotificationItem,
  WorkerReportStatus,
} from "../../worker/types/worker";
import { readStorage, WORKER_STORAGE_KEYS, writeStorage } from "../../worker/utils/storage";
import { loadProviderNotifState, saveProviderNotifState } from "../utils/providerStorage";

export interface ProviderWorkerReport extends WorkerCompletionReport {
  workerName: string;
  workerUsername?: string;
}

export type ProviderNotificationKind =
  | "worker_report"
  | "admin_assigned"
  | "admin_reassigned"
  | "admin_returned"
  | "task_overdue";

export interface ProviderNotificationItem {
  id: string;
  title: string;
  message: string;
  kind: ProviderNotificationKind;
  isRead: boolean;
  createdAt: string;
  linkTo: string;
  linkLabel: string;
}

export type ProgressTone = "muted" | "info" | "signal" | "alert" | "civic";

export interface IssueProgress {
  step: number;
  totalSteps: number;
  percent: number;
  fieldPercent: number;
  label: string;
  sublabel: string;
  tone: ProgressTone;
  barClass: string;
  badgeClass: string;
}

const PROGRESS_STYLES: Record<ProgressTone, { barClass: string; badgeClass: string }> = {
  muted: { barClass: "bg-muted/40", badgeClass: "bg-paper text-muted border border-line" },
  info: { barClass: "bg-info", badgeClass: "bg-info-soft text-info" },
  signal: { barClass: "bg-signal", badgeClass: "bg-signal-soft text-signal" },
  alert: { barClass: "bg-alert", badgeClass: "bg-alert-soft text-alert" },
  civic: { barClass: "bg-civic", badgeClass: "bg-civic-soft text-civic-dark" },
};

function getLatestWorkerReportForIssue(
  workerReports: ProviderWorkerReport[],
  reportId: string,
  taskId?: string
): ProviderWorkerReport | undefined {
  const matches = workerReports.filter(
    (wr) => (taskId && wr.taskId === taskId) || wr.reportRef === reportId
  );
  if (matches.length === 0) return undefined;
  return [...matches].sort(
    (a, b) => +new Date(b.updatedAt || b.submittedAt) - +new Date(a.updatedAt || a.submittedAt)
  )[0];
}

/**
 * Computes the true end-to-end progress of a citizen issue on the provider side,
 * distinguishing worker submission (awaiting provider review) from provider approval
 * and City Administration approval.
 */
export function computeIssueProgress(
  citizenReport: Report,
  task: WorkerTask | undefined,
  workerReports: ProviderWorkerReport[]
): IssueProgress {
  const latestWr = getLatestWorkerReportForIssue(workerReports, citizenReport.id, task?.id);
  const rawFieldPct =
    task?.status === "completed"
      ? 100
      : Math.min(100, Math.max(0, Math.round(task?.progressPercent ?? (task?.status === "in_progress" ? 35 : 0))));

  if (citizenReport.status === "closed") {
    return {
      step: 4,
      totalSteps: 4,
      percent: 100,
      fieldPercent: 100,
      label: "Closed & verified",
      sublabel: "Approved by City Administration",
      tone: "civic",
      ...PROGRESS_STYLES.civic,
    };
  }

  if (citizenReport.status === "resolution_submitted") {
    return {
      step: 3,
      totalSteps: 4,
      percent: 85,
      fieldPercent: 100,
      label: "Sent to City Administration",
      sublabel: "Awaiting final administrator approval",
      tone: "civic",
      ...PROGRESS_STYLES.civic,
    };
  }

  if (latestWr?.status === "approved") {
    return {
      step: 3,
      totalSteps: 4,
      percent: 75,
      fieldPercent: 100,
      label: "Approved · Ready for admin",
      sublabel: `Approved report ${latestWr.id} from ${latestWr.workerName}`,
      tone: "civic",
      ...PROGRESS_STYLES.civic,
    };
  }

  if (latestWr?.status === "revision_requested") {
    return {
      step: 2,
      totalSteps: 4,
      percent: 50,
      fieldPercent: rawFieldPct,
      label: "Revision requested",
      sublabel: `Waiting for ${latestWr.workerName} to resubmit ${latestWr.id}`,
      tone: "alert",
      ...PROGRESS_STYLES.alert,
    };
  }

  if (latestWr?.status === "submitted" || latestWr?.status === "under_review") {
    return {
      step: 2,
      totalSteps: 4,
      percent: 65,
      fieldPercent: 100,
      label:
        latestWr.status === "under_review"
          ? "Under provider review"
          : "Submitted · Awaiting approval",
      sublabel: `${latestWr.workerName} submitted ${latestWr.id} (100% field work)`,
      tone: "signal",
      ...PROGRESS_STYLES.signal,
    };
  }

  if (citizenReport.status === "returned") {
    return {
      step: 2,
      totalSteps: 4,
      percent: task ? Math.max(40, 20 + Math.round(rawFieldPct * 0.35)) : 20,
      fieldPercent: rawFieldPct,
      label: "Returned by admin",
      sublabel: task
        ? `Needs correction from ${task.assignedToName}`
        : "Needs correction before resubmitting",
      tone: "alert",
      ...PROGRESS_STYLES.alert,
    };
  }

  if (task) {
    if (task.status === "completed") {
      return {
        step: 2,
        totalSteps: 4,
        percent: 65,
        fieldPercent: 100,
        label: "Field work completed",
        sublabel: `${task.assignedToName} marked task done · awaiting report submission`,
        tone: "signal",
        ...PROGRESS_STYLES.signal,
      };
    }
    const scaledPct = Math.min(55, 20 + Math.round(rawFieldPct * 0.35));
    return {
      step: rawFieldPct > 0 || task.status === "in_progress" ? 2 : 1,
      totalSteps: 4,
      percent: scaledPct,
      fieldPercent: rawFieldPct,
      label:
        rawFieldPct > 0 || task.status === "in_progress"
          ? `In progress (${rawFieldPct}%)`
          : "Assigned to worker",
      sublabel: `${task.assignedToName}${task.progressNote ? ` · ${task.progressNote}` : ""}`,
      tone: "info",
      ...PROGRESS_STYLES.info,
    };
  }

  return {
    step: 0,
    totalSteps: 4,
    percent: 10,
    fieldPercent: 0,
    label: "Unassigned",
    sublabel: "Assign one field worker to begin (1-to-1)",
    tone: "muted",
    ...PROGRESS_STYLES.muted,
  };
}

export interface TaskProgressDisplay {
  percent: number;
  label: string;
  tone: ProgressTone;
  barClass: string;
  badgeClass: string;
  workerReport?: ProviderWorkerReport;
}

/**
 * Computes accurate task progress for the provider task list, reflecting both
 * live worker progress percentage and any submitted completion report status.
 */
export function getTaskProgressDisplay(
  task: WorkerTask,
  workerReports: ProviderWorkerReport[]
): TaskProgressDisplay {
  const wr = [...workerReports]
    .filter((r) => r.taskId === task.id)
    .sort((a, b) => +new Date(b.updatedAt || b.submittedAt) - +new Date(a.updatedAt || a.submittedAt))[0];

  if (wr?.status === "approved") {
    return {
      percent: 100,
      label: "Approved by provider",
      tone: "civic",
      ...PROGRESS_STYLES.civic,
      workerReport: wr,
    };
  }
  if (wr?.status === "revision_requested") {
    return {
      percent: 60,
      label: "Revision requested",
      tone: "alert",
      ...PROGRESS_STYLES.alert,
      workerReport: wr,
    };
  }
  if (wr?.status === "submitted" || wr?.status === "under_review") {
    return {
      percent: 100,
      label: wr.status === "under_review" ? "Under review" : "Submitted · Awaiting review",
      tone: "signal",
      ...PROGRESS_STYLES.signal,
      workerReport: wr,
    };
  }

  const pct =
    task.status === "completed"
      ? 100
      : Math.min(100, Math.max(0, Math.round(task.progressPercent ?? (task.status === "in_progress" ? 35 : 0))));

  if (task.status === "completed") {
    return {
      percent: 100,
      label: "Field work completed",
      tone: "civic",
      ...PROGRESS_STYLES.civic,
    };
  }
  if (task.status === "in_progress" || pct > 0) {
    return {
      percent: pct,
      label: `In progress · ${pct}%`,
      tone: "info",
      ...PROGRESS_STYLES.info,
    };
  }
  return {
    percent: 0,
    label: "Pending",
    tone: "signal",
    ...PROGRESS_STYLES.signal,
  };
}

/**
 * Maps each worker ID to their currently active 1-to-1 assigned citizen issue task.
 */
export function getWorkerActiveIssueMap(
  tasks: WorkerTask[],
  reports: Report[],
  workerReports: ProviderWorkerReport[]
): Map<string, WorkerTask> {
  const reportById = new Map(reports.map((r) => [r.id, r]));
  const map = new Map<string, WorkerTask>();
  for (const t of tasks) {
    if (t.reassignedOut) continue;
    const ref = t.reportRef?.trim();
    if (!ref || ref === "Direct Assignment") continue;
    const cr = reportById.get(ref);
    if (cr && (cr.status === "closed" || cr.status === "incomplete" || cr.status === "duplicate")) {
      continue;
    }
    const approved = workerReports.some(
      (wr) => (wr.taskId === t.id || wr.reportRef === ref) && wr.status === "approved"
    );
    if (approved) continue;
    if (!map.has(t.assignedToId)) {
      map.set(t.assignedToId, t);
    }
  }
  return map;
}

/**
 * Lists all worker completion reports submitted by workers belonging to
 * the signed-in service provider's organization (org-isolated).
 */
export async function listOrgWorkerCompletionReports(
  session: StaffSession
): Promise<ProviderWorkerReport[]> {
  if (session.role !== "provider" || !session.orgId) return [];

  const [workers, visibleReports]: [WorkerWithStats[], Report[]] = await Promise.all([
    listProviderWorkers(session, { status: "all" }),
    listStaffReports(session),
  ]);
  const workerMap = new Map(workers.map((w) => [w.id, w]));
  const visibleReportIds = new Set(visibleReports.map((r) => r.id));

  const allReports = readStorage<WorkerCompletionReport[]>(WORKER_STORAGE_KEYS.REPORTS, []);
  return allReports
    .filter((r) => {
      if (!workerMap.has(r.workerId)) return false;
      const ref = r.reportRef?.trim();
      if (ref && ref !== "Direct Assignment" && !visibleReportIds.has(ref)) return false;
      return true;
    })
    .map((r) => {
      const w = workerMap.get(r.workerId)!;
      return {
        ...r,
        workerName: w.name,
        workerUsername: w.username,
      };
    })
    .sort((a, b) => +new Date(b.updatedAt || b.submittedAt) - +new Date(a.updatedAt || a.submittedAt));
}

export async function getOrgWorkerCompletionReport(
  session: StaffSession,
  reportId: string
): Promise<ProviderWorkerReport | null> {
  const list = await listOrgWorkerCompletionReports(session);
  return list.find((r) => r.id === reportId) ?? null;
}

export async function reviewWorkerCompletionReport(
  session: StaffSession,
  reportId: string,
  decision: "under_review" | "approved" | "revision_requested",
  comment = ""
): Promise<{ ok: true; report: ProviderWorkerReport } | { ok: false; error: string }> {
  if (session.role !== "provider" || !session.orgId) {
    return { ok: false, error: "Only service providers can review worker reports." };
  }

  const cleanComment = comment.trim();
  if (decision === "revision_requested" && cleanComment.length < 5) {
    return { ok: false, error: "Explain what the worker must revise (at least 5 characters)." };
  }

  const orgReport = await getOrgWorkerCompletionReport(session, reportId);
  if (!orgReport) {
    return { ok: false, error: "Worker report not found in your organization." };
  }
  if (decision === "under_review" && orgReport.status === "approved") {
    return { ok: false, error: "This worker report has already been approved." };
  }

  const now = new Date().toISOString();
  const nextStatus: WorkerReportStatus = decision;
  const noteText =
    decision === "under_review"
      ? "Service provider started reviewing submitted evidence."
      : decision === "approved"
        ? cleanComment || "Completion report approved by service provider."
        : cleanComment;

  const allReports = readStorage<WorkerCompletionReport[]>(WORKER_STORAGE_KEYS.REPORTS, []);
  let updatedCore: WorkerCompletionReport | null = null;

  const nextAll = allReports.map((r) => {
    if (r.id !== reportId) return r;
    const next: WorkerCompletionReport = {
      ...r,
      status: nextStatus,
      reviewerName: session.name,
      reviewerComment:
        decision === "under_review" ? r.reviewerComment : cleanComment || r.reviewerComment,
      updatedAt: now,
      statusHistory: [
        ...r.statusHistory,
        {
          id: `ev-${Date.now()}`,
          status: nextStatus,
          timestamp: now,
          actor: session.name,
          note: noteText,
        },
      ],
    };
    updatedCore = next;
    return next;
  });

  if (!updatedCore) {
    return { ok: false, error: "Worker report record could not be updated." };
  }

  writeStorage(WORKER_STORAGE_KEYS.REPORTS, nextAll);

  // Notify the worker about the review update
  if (decision === "approved" || decision === "revision_requested") {
    const existingNotifs = readStorage<WorkerNotificationItem[]>(
      WORKER_STORAGE_KEYS.NOTIFICATIONS,
      []
    );
    const notif: WorkerNotificationItem = {
      id: `NTF-LOC-${Date.now()}`,
      workerId: orgReport.workerId,
      title:
        decision === "approved"
          ? `Report ${orgReport.id} approved`
          : `Revision requested on ${orgReport.id}`,
      message:
        decision === "approved"
          ? `${session.name} approved your completion report for "${orgReport.taskTitle}".`
          : `${session.name} requested a revision: ${cleanComment}`,
      kind: "report_status",
      isRead: false,
      createdAt: now,
      relatedTaskId: orgReport.taskId,
      relatedReportId: orgReport.id,
    };
    writeStorage(WORKER_STORAGE_KEYS.NOTIFICATIONS, [notif, ...existingNotifs]);
  }

  return {
    ok: true,
    report: {
      ...(updatedCore as WorkerCompletionReport),
      workerName: orgReport.workerName,
      workerUsername: orgReport.workerUsername,
    },
  };
}

/**
 * Submits a citizen report resolution to the City Administrator using an
 * approved worker completion report (automatically starting work first if the
 * citizen report is still in `assigned` state).
 */
export async function submitWorkerReportToAdmin(
  session: StaffSession,
  citizenReportId: string,
  workerReport: ProviderWorkerReport,
  customSummary?: string
): Promise<{ ok: true; report: Report } | { ok: false; error: string }> {
  if (session.role !== "provider" || !session.orgId) {
    return { ok: false, error: "Only service providers can submit resolutions to admin." };
  }
  if (workerReport.status !== "approved") {
    return {
      ok: false,
      error: "Approve the worker completion report before sending it to City Administration.",
    };
  }
  if (!workerReport.reportRef || workerReport.reportRef !== citizenReportId) {
    return {
      ok: false,
      error: "This worker completion report is not linked to the selected citizen report.",
    };
  }

  const reports = await listStaffReports(session);
  const target = reports.find((r) => r.id === citizenReportId);
  if (!target) {
    return { ok: false, error: "Citizen report not found or not assigned to your organization." };
  }

  if (target.status === "assigned") {
    const started = await staffAction(session, target.id, { type: "start_work" });
    if (typeof started === "string") {
      return { ok: false, error: started };
    }
  } else if (target.status !== "in_progress" && target.status !== "returned") {
    return {
      ok: false,
      error: `Cannot submit resolution while citizen report is "${target.status.replace("_", " ")}".`,
    };
  }

  const composedSummary = (
    customSummary?.trim() ||
    `${workerReport.summary}${workerReport.actionTaken ? ` Action: ${workerReport.actionTaken}.` : ""}`
  ).trim();

  const firstPhoto = workerReport.images[0];
  const res = await staffAction(session, target.id, {
    type: "submit_resolution",
    summary: composedSummary,
    evidenceName: firstPhoto?.name,
    evidenceData: firstPhoto?.dataUrl ?? firstPhoto?.data,
  });

  if (typeof res === "string") {
    return { ok: false, error: res };
  }
  return { ok: true, report: res };
}

export async function listProviderNotifications(
  session: StaffSession
): Promise<ProviderNotificationItem[]> {
  if (session.role !== "provider" || !session.orgId) return [];

  const providerKey = session.id || session.username || session.orgId;
  const { readIds, dismissedIds } = loadProviderNotifState(providerKey);
  const readSet = new Set(readIds);
  const dismissedSet = new Set(dismissedIds);

  const [reports, tasks, workerReports] = await Promise.all([
    listStaffReports(session),
    listProviderTasks(session),
    listOrgWorkerCompletionReports(session),
  ]);

  const items: ProviderNotificationItem[] = [];

  for (const wr of workerReports) {
    if (wr.status === "submitted" || wr.status === "under_review") {
      const id = `pn-wr-${wr.id}-${wr.updatedAt}`;
      items.push({
        id,
        title: `Worker report ${wr.id} awaiting review`,
        message: `${wr.workerName} submitted completion evidence for "${wr.taskTitle}".`,
        kind: "worker_report",
        isRead: readSet.has(id),
        createdAt: wr.updatedAt || wr.submittedAt,
        linkTo: `/staff/provider/worker-reports/${wr.id}`,
        linkLabel: "Review worker report",
      });
    }
  }

  for (const r of reports) {
    if (r.status === "assigned") {
      const at = r.history.find((h) => h.status === "assigned")?.at ?? r.createdAt;
      const id = `pn-rep-assigned-${r.id}`;
      items.push({
        id,
        title: `New citizen report assigned: ${r.id}`,
        message: `${r.area} — ${r.description.slice(0, 90)}${r.description.length > 90 ? "…" : ""}`,
        kind: "admin_assigned",
        isRead: readSet.has(id),
        createdAt: at,
        linkTo: `/staff/report/${r.id}`,
        linkLabel: "Open report",
      });
    } else if (r.status === "returned") {
      const at = r.history[r.history.length - 1]?.at ?? r.createdAt;
      const id = `pn-rep-returned-${r.id}-${at}`;
      items.push({
        id,
        title: `Report ${r.id} returned by administrator`,
        message: "The city administrator requested corrections before closing this report.",
        kind: "admin_returned",
        isRead: readSet.has(id),
        createdAt: at,
        linkTo: `/staff/report/${r.id}`,
        linkLabel: "Review feedback",
      });
    }
  }

  for (const t of tasks as WorkerTask[]) {
    if (t.reassignedOut) continue;
    if (t.isOverdue && t.status !== "completed") {
      const id = `pn-task-overdue-${t.id}`;
      items.push({
        id,
        title: `Overdue worker task: ${t.title}`,
        message: `Assigned to ${t.assignedToName}. Follow up or reassign if needed.`,
        kind: "task_overdue",
        isRead: readSet.has(id),
        createdAt: t.dueDate || t.updatedAt || t.createdAt,
        linkTo: "/staff/provider/tasks",
        linkLabel: "View task assignments",
      });
    }
  }

  for (const n of listOrgNotifications(session.orgId)) {
    const isOut = n.kind === "admin_reassigned";
    items.push({
      id: n.id,
      title: n.title,
      message: n.message,
      kind: isOut ? "admin_reassigned" : "admin_assigned",
      isRead: n.isRead || readSet.has(n.id),
      createdAt: n.createdAt,
      linkTo: isOut || !n.relatedTaskId ? "/staff/provider/tasks" : `/staff/report/${n.relatedTaskId}`,
      linkLabel: isOut || !n.relatedTaskId ? "View task assignments" : "Open report",
    });
  }

  return items
    .filter((item) => !dismissedSet.has(item.id))
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
}

export function markProviderNotificationsRead(session: StaffSession, ids: string[]): void {
  const providerKey = session.id || session.username || session.orgId || "provider";
  const current = loadProviderNotifState(providerKey);
  const nextRead = Array.from(new Set([...current.readIds, ...ids]));
  saveProviderNotifState(providerKey, nextRead, current.dismissedIds);
}

export function dismissProviderNotifications(session: StaffSession, ids: string[]): void {
  const providerKey = session.id || session.username || session.orgId || "provider";
  const current = loadProviderNotifState(providerKey);
  const nextDismissed = Array.from(new Set([...current.dismissedIds, ...ids]));
  saveProviderNotifState(providerKey, current.readIds, nextDismissed);
}
