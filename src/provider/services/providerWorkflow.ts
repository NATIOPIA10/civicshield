import { listProviderTasks, listProviderWorkers, listStaffReports, staffAction } from "../../api/client";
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

/**
 * Lists all worker completion reports submitted by workers belonging to
 * the signed-in service provider's organization (org-isolated).
 */
export async function listOrgWorkerCompletionReports(
  session: StaffSession
): Promise<ProviderWorkerReport[]> {
  if (session.role !== "provider" || !session.orgId) return [];

  const workers: WorkerWithStats[] = await listProviderWorkers(session, { status: "all" });
  const workerMap = new Map(workers.map((w) => [w.id, w]));

  const allReports = readStorage<WorkerCompletionReport[]>(WORKER_STORAGE_KEYS.REPORTS, []);
  return allReports
    .filter((r) => workerMap.has(r.workerId))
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
