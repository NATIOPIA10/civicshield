import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  getWorkerDashboard,
  markAllWorkerNotificationsRead,
  markWorkerNotificationRead,
  updateWorkerTaskStatus,
} from "../../api/client";
import type { WorkerDashboardData, WorkerTask, WorkerTaskStatus } from "../../types";
import type {
  ReportAttachmentImage,
  TaskChecklistItem,
  TaskProgressUpdate,
  TaskStatus,
  WorkerAssignedTask,
  WorkerCategory,
  WorkerCompletionReport,
  WorkerNotificationItem,
} from "../types/worker";
import { isTaskOverdue, readStorage, WORKER_STORAGE_KEYS, writeStorage } from "../utils/storage";
import { useWorkerAuth } from "./WorkerAuthContext";

interface StoredTaskMeta {
  status?: TaskStatus;
  progressPercent?: number;
  checklist?: TaskChecklistItem[];
  updates?: TaskProgressUpdate[];
}

export interface UpdateTaskProgressInput {
  taskId: string;
  status?: TaskStatus;
  progressPercent?: number;
  note?: string;
  checklist?: TaskChecklistItem[];
}

export interface SubmitCompletionReportInput {
  taskId: string;
  summary: string;
  actionTaken: string;
  materialsUsed: string;
  hoursSpent: number;
  images: ReportAttachmentImage[];
  markTaskCompleted?: boolean;
}

export interface ResubmitReportInput {
  reportId: string;
  summary: string;
  actionTaken: string;
  materialsUsed: string;
  hoursSpent: number;
  images: ReportAttachmentImage[];
  revisionNote: string;
}

export interface WorkerPortalStats {
  totalTasks: number;
  pendingCount: number;
  inProgressCount: number;
  onHoldCount: number;
  completedCount: number;
  overdueCount: number;
  completionRate: number;
  reportsSubmittedCount: number;
  reportsApprovedCount: number;
  reportsPendingReviewCount: number;
  reportsRevisionCount: number;
}

interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface WorkerDataContextValue {
  loading: boolean;
  dashboard: WorkerDashboardData | null;
  tasks: WorkerAssignedTask[];
  reports: WorkerCompletionReport[];
  notifications: WorkerNotificationItem[];
  unreadNotificationsCount: number;
  stats: WorkerPortalStats;
  refreshData: () => Promise<void>;
  getTaskById: (taskId: string) => WorkerAssignedTask | undefined;
  getReportById: (reportId: string) => WorkerCompletionReport | undefined;
  updateTaskProgress: (input: UpdateTaskProgressInput) => Promise<ActionResult<WorkerAssignedTask>>;
  toggleChecklistItem: (taskId: string, itemId: string) => ActionResult<WorkerAssignedTask>;
  submitCompletionReport: (
    input: SubmitCompletionReportInput
  ) => Promise<ActionResult<WorkerCompletionReport>>;
  resubmitCompletionReport: (input: ResubmitReportInput) => ActionResult<WorkerCompletionReport>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  clearLocalNotifications: () => void;
}

const WorkerDataContext = createContext<WorkerDataContextValue | null>(null);

function inferCategory(orgId?: string, orgName?: string): WorkerCategory {
  const hay = `${orgId ?? ""} ${orgName ?? ""}`.toLowerCase();
  if (hay.includes("electric")) return "electricity";
  if (hay.includes("water")) return "water";
  if (hay.includes("telecom")) return "telecom";
  return "infrastructure";
}

function defaultChecklistForTask(task: WorkerTask): TaskChecklistItem[] {
  const completed = task.status === "completed";
  return [
    { id: `${task.id}-chk-1`, label: "Inspect site & verify safety perimeter", done: task.status !== "pending" },
    { id: `${task.id}-chk-2`, label: "Perform required field repair or service", done: completed },
    { id: `${task.id}-chk-3`, label: "Verify restoration & capture evidence photo", done: completed },
  ];
}

function toAssignedTask(
  task: WorkerTask,
  meta: StoredTaskMeta | undefined,
  fallbackCategory: WorkerCategory
): WorkerAssignedTask {
  const category = inferCategory(task.orgId, task.organizationName) || fallbackCategory;
  const effectiveStatus: TaskStatus =
    task.status === "completed"
      ? "completed"
      : meta?.status && meta.status !== "completed"
        ? meta.status
        : task.status;

  const defaultProgress =
    effectiveStatus === "completed"
      ? 100
      : effectiveStatus === "in_progress"
        ? 35
        : effectiveStatus === "on_hold"
          ? 25
          : 0;

  return {
    id: task.id,
    workerId: task.assignedToId,
    reportRef: task.reportRef || "Direct Assignment",
    title: task.title,
    description: task.description || "Assigned by your service provider.",
    category,
    priority: task.priority,
    status: effectiveStatus,
    progressPercent:
      effectiveStatus === "completed"
        ? 100
        : meta?.progressPercent !== undefined
          ? meta.progressPercent
          : defaultProgress,
<<<<<<< HEAD
    area: task.organizationName || "Dilla City Service Area",
    addressDetails: task.reportRef
      ? `Linked to citizen report ${task.reportRef}`
      : "Field dispatch assignment",
=======
    area: task.area || task.organizationName || "Dilla City Service Area",
    addressDetails: task.reportRef
      ? `Linked to citizen report ${task.reportRef}`
      : "Field dispatch assignment",
    lat: task.lat,
    lng: task.lng,
    shift: task.shift,
>>>>>>> main
    assignedBy: task.assignedByName || "Service Provider",
    assignedAt: task.createdAt,
    dueDate: task.dueDate || new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString(),
    updatedAt: task.updatedAt || task.createdAt,
    completedAt: task.completedAt ?? undefined,
    safetyEquipment: ["Safety vest", "Protective gloves", "Inspection toolkit"],
    checklist: meta?.checklist ?? defaultChecklistForTask(task),
    updates:
      meta?.updates && meta.updates.length > 0
        ? meta.updates
        : task.completionNotes
          ? [
              {
                id: `${task.id}-upd-init`,
                timestamp: task.completedAt || task.updatedAt || task.createdAt,
                status: effectiveStatus,
                progressPercent: effectiveStatus === "completed" ? 100 : defaultProgress,
                note: task.completionNotes,
                authorName: task.assignedToName,
              },
            ]
          : [],
  };
}

export function WorkerDataProvider({ children }: { children: ReactNode }) {
  const { session, worker } = useWorkerAuth();
<<<<<<< HEAD

=======
>>>>>>> main
  const [dashboard, setDashboard] = useState<WorkerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [taskMetaMap, setTaskMetaMap] = useState<Record<string, StoredTaskMeta>>(() =>
    readStorage<Record<string, StoredTaskMeta>>(WORKER_STORAGE_KEYS.TASK_META, {})
  );
  const [allReports, setAllReports] = useState<WorkerCompletionReport[]>(() =>
    readStorage<WorkerCompletionReport[]>(WORKER_STORAGE_KEYS.REPORTS, [])
  );
  const [localNotifications, setLocalNotifications] = useState<WorkerNotificationItem[]>(() =>
    readStorage<WorkerNotificationItem[]>(WORKER_STORAGE_KEYS.NOTIFICATIONS, [])
  );

  const refreshData = useCallback(async () => {
    if (!session || session.role !== "worker") {
      setDashboard(null);
      setLoading(false);
      return;
    }
<<<<<<< HEAD
    const res = await getWorkerDashboard(session);
    setDashboard(res);
=======
    const result = await getWorkerDashboard(session);
    setDashboard(result);
>>>>>>> main
    setLoading(false);
  }, [session]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const persistTaskMeta = useCallback((next: Record<string, StoredTaskMeta>) => {
<<<<<<< HEAD
    setTaskMetaMap(next);
    writeStorage(WORKER_STORAGE_KEYS.TASK_META, next);
  }, []);

  const persistReports = useCallback((next: WorkerCompletionReport[]) => {
    setAllReports(next);
    return writeStorage(WORKER_STORAGE_KEYS.REPORTS, next);
  }, []);

  const persistLocalNotifications = useCallback((next: WorkerNotificationItem[]) => {
    setLocalNotifications(next);
    writeStorage(WORKER_STORAGE_KEYS.NOTIFICATIONS, next);
=======
    if (!writeStorage(WORKER_STORAGE_KEYS.TASK_META, next)) return false;
    setTaskMetaMap(next);
    return true;
  }, []);

  const persistReports = useCallback((next: WorkerCompletionReport[]) => {
    if (!writeStorage(WORKER_STORAGE_KEYS.REPORTS, next)) return false;
    setAllReports(next);
    return true;
  }, []);

  const persistLocalNotifications = useCallback((next: WorkerNotificationItem[]) => {
    if (!writeStorage(WORKER_STORAGE_KEYS.NOTIFICATIONS, next)) return false;
    setLocalNotifications(next);
    return true;
>>>>>>> main
  }, []);

  const tasks = useMemo<WorkerAssignedTask[]>(() => {
    if (!dashboard || !worker) return [];
<<<<<<< HEAD
    return dashboard.tasks.map((t) => toAssignedTask(t, taskMetaMap[t.id], worker.category));
=======
    return dashboard.tasks.map((task) =>
      toAssignedTask(task, taskMetaMap[task.id], worker.category)
    );
>>>>>>> main
  }, [dashboard, taskMetaMap, worker]);

  const reports = useMemo<WorkerCompletionReport[]>(() => {
    if (!worker) return [];
    return [...allReports]
<<<<<<< HEAD
      .filter((r) => r.workerId === worker.id)
=======
      .filter((report) => report.workerId === worker.id)
>>>>>>> main
      .sort((a, b) => +new Date(b.submittedAt) - +new Date(a.submittedAt));
  }, [allReports, worker]);

  const notifications = useMemo<WorkerNotificationItem[]>(() => {
    if (!worker) return [];
<<<<<<< HEAD
    const baseNotifs: WorkerNotificationItem[] = (dashboard?.notifications ?? []).map((n) => ({
      id: n.id,
      workerId: worker.id,
      title: n.title,
      message: n.message,
      kind:
        n.kind === "task_due"
          ? "task_due"
          : n.kind === "task_assigned"
            ? "task_assigned"
            : n.kind === "report_status"
              ? "report_status"
              : "system",
      isRead: n.isRead,
      createdAt: n.createdAt,
      relatedTaskId: n.relatedTaskId ?? undefined,
    }));

    const workerLocal = localNotifications.filter((n) => n.workerId === worker.id);
    return [...workerLocal, ...baseNotifs].sort(
=======
    const baseNotifications: WorkerNotificationItem[] = (dashboard?.notifications ?? []).map((item) => ({
      id: item.id,
      workerId: worker.id,
      title: item.title,
      message: item.message,
      kind:
        item.kind === "task_due"
          ? "task_due"
          : item.kind === "task_assigned"
            ? "task_assigned"
            : item.kind === "report_status"
              ? "report_status"
              : "system",
      isRead: item.isRead,
      createdAt: item.createdAt,
      relatedTaskId: item.relatedTaskId ?? undefined,
    }));
    const workerLocal = localNotifications.filter((item) => item.workerId === worker.id);
    return [...workerLocal, ...baseNotifications].sort(
>>>>>>> main
      (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)
    );
  }, [dashboard, localNotifications, worker]);

  const unreadNotificationsCount = useMemo(
<<<<<<< HEAD
    () => notifications.filter((n) => !n.isRead).length,
=======
    () => notifications.filter((item) => !item.isRead).length,
>>>>>>> main
    [notifications]
  );

  const stats = useMemo<WorkerPortalStats>(() => {
    const totalTasks = tasks.length;
<<<<<<< HEAD
    const pendingCount = tasks.filter((t) => t.status === "pending").length;
    const inProgressCount = tasks.filter((t) => t.status === "in_progress").length;
    const onHoldCount = tasks.filter((t) => t.status === "on_hold").length;
    const completedCount = tasks.filter((t) => t.status === "completed").length;
    const overdueCount = tasks.filter((t) =>
      dashboard?.tasks.find((raw) => raw.id === t.id)?.isOverdue ??
      isTaskOverdue(t.dueDate, t.status)
    ).length;
    const completionRate = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;
=======
    const pendingCount = tasks.filter((task) => task.status === "pending").length;
    const inProgressCount = tasks.filter((task) => task.status === "in_progress").length;
    const onHoldCount = tasks.filter((task) => task.status === "on_hold").length;
    const completedCount = tasks.filter((task) => task.status === "completed").length;
    const overdueCount = tasks.filter((task) =>
      dashboard?.tasks.find((raw) => raw.id === task.id)?.isOverdue ??
      isTaskOverdue(task.dueDate, task.status)
    ).length;
>>>>>>> main

    return {
      totalTasks,
      pendingCount,
      inProgressCount,
      onHoldCount,
      completedCount,
      overdueCount,
<<<<<<< HEAD
      completionRate,
      reportsSubmittedCount: reports.length,
      reportsApprovedCount: reports.filter((r) => r.status === "approved").length,
      reportsPendingReviewCount: reports.filter(
        (r) => r.status === "submitted" || r.status === "under_review"
      ).length,
      reportsRevisionCount: reports.filter((r) => r.status === "revision_requested").length,
=======
      completionRate: totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0,
      reportsSubmittedCount: reports.length,
      reportsApprovedCount: reports.filter((report) => report.status === "approved").length,
      reportsPendingReviewCount: reports.filter(
        (report) => report.status === "submitted" || report.status === "under_review"
      ).length,
      reportsRevisionCount: reports.filter((report) => report.status === "revision_requested").length,
>>>>>>> main
    };
  }, [dashboard, reports, tasks]);

  const getTaskById = useCallback(
<<<<<<< HEAD
    (taskId: string) => tasks.find((t) => t.id === taskId),
=======
    (taskId: string) => tasks.find((task) => task.id === taskId),
>>>>>>> main
    [tasks]
  );

  const getReportById = useCallback(
<<<<<<< HEAD
    (reportId: string) => reports.find((r) => r.id === reportId),
=======
    (reportId: string) => reports.find((report) => report.id === reportId),
>>>>>>> main
    [reports]
  );

  const updateTaskProgress = useCallback(
    async (input: UpdateTaskProgressInput): Promise<ActionResult<WorkerAssignedTask>> => {
      if (!session || !worker) return { ok: false, error: "Sign in to update tasks." };
<<<<<<< HEAD
      const existing = tasks.find((t) => t.id === input.taskId);
=======
      const existing = tasks.find((task) => task.id === input.taskId);
>>>>>>> main
      if (!existing) return { ok: false, error: "Assigned task not found." };

      const nextStatus = input.status ?? existing.status;
      const backendStatus: WorkerTaskStatus =
        nextStatus === "on_hold" ? "in_progress" : nextStatus;
<<<<<<< HEAD

=======
>>>>>>> main
      const clampedProgress =
        input.progressPercent !== undefined
          ? Math.min(100, Math.max(0, Math.round(input.progressPercent)))
          : nextStatus === "completed"
            ? 100
            : existing.progressPercent;

      if (existing.status !== "completed" || nextStatus === "completed") {
<<<<<<< HEAD
        const res = await updateWorkerTaskStatus(
=======
        const result = await updateWorkerTaskStatus(
>>>>>>> main
          session,
          existing.id,
          backendStatus,
          input.note?.trim() ?? ""
        );
<<<<<<< HEAD
        if (typeof res === "string") {
          return { ok: false, error: res };
        }
=======
        if (typeof result === "string") return { ok: false, error: result };
>>>>>>> main
      }

      const now = new Date().toISOString();
      const trimmedNote = input.note?.trim();
<<<<<<< HEAD
      const newUpdate: TaskProgressUpdate[] = trimmedNote
        ? [
            {
=======
      const newUpdates: TaskProgressUpdate[] = trimmedNote
        ? [{
            id: `upd-${Date.now()}`,
            timestamp: now,
            status: nextStatus,
            progressPercent: clampedProgress,
            note: trimmedNote,
            authorName: worker.name,
          }]
        : nextStatus !== existing.status || clampedProgress !== existing.progressPercent
          ? [{
>>>>>>> main
              id: `upd-${Date.now()}`,
              timestamp: now,
              status: nextStatus,
              progressPercent: clampedProgress,
<<<<<<< HEAD
              note: trimmedNote,
              authorName: worker.name,
            },
          ]
        : nextStatus !== existing.status || clampedProgress !== existing.progressPercent
          ? [
              {
                id: `upd-${Date.now()}`,
                timestamp: now,
                status: nextStatus,
                progressPercent: clampedProgress,
                note: `Status updated to ${nextStatus.replace("_", " ")} (${clampedProgress}%).`,
                authorName: worker.name,
              },
            ]
          : [];

      const prevMeta = taskMetaMap[existing.id] ?? {};
      const nextMeta: StoredTaskMeta = {
        ...prevMeta,
        status: nextStatus,
        progressPercent: clampedProgress,
        checklist: input.checklist ?? existing.checklist,
        updates: [...existing.updates, ...newUpdate],
      };

      persistTaskMeta({ ...taskMetaMap, [existing.id]: nextMeta });
=======
              note: `Status updated to ${nextStatus.replace("_", " ")} (${clampedProgress}%).`,
              authorName: worker.name,
            }]
          : [];

      const previousMeta = taskMetaMap[existing.id] ?? {};
      const nextMeta: StoredTaskMeta = {
        ...previousMeta,
        status: nextStatus,
        progressPercent: clampedProgress,
        checklist: input.checklist ?? existing.checklist,
        updates: [...existing.updates, ...newUpdates],
      };
      if (!persistTaskMeta({ ...taskMetaMap, [existing.id]: nextMeta })) {
        return { ok: false, error: "Could not save task progress to browser storage." };
      }
>>>>>>> main
      await refreshData();

      return {
        ok: true,
        data: {
          ...existing,
          status: nextStatus,
          progressPercent: clampedProgress,
          checklist: nextMeta.checklist ?? existing.checklist,
          updates: nextMeta.updates ?? existing.updates,
          updatedAt: now,
        },
      };
    },
    [persistTaskMeta, refreshData, session, taskMetaMap, tasks, worker]
  );

  const toggleChecklistItem = useCallback(
    (taskId: string, itemId: string): ActionResult<WorkerAssignedTask> => {
      if (!worker) return { ok: false, error: "Sign in to update checklist items." };
<<<<<<< HEAD
      const existing = tasks.find((t) => t.id === taskId);
=======
      const existing = tasks.find((task) => task.id === taskId);
>>>>>>> main
      if (!existing) return { ok: false, error: "Task not found." };

      const nextChecklist = existing.checklist.map((item) =>
        item.id === itemId ? { ...item, done: !item.done } : item
      );
<<<<<<< HEAD
      const doneCount = nextChecklist.filter((c) => c.done).length;
=======
      const doneCount = nextChecklist.filter((item) => item.done).length;
>>>>>>> main
      const computedProgress =
        nextChecklist.length > 0
          ? Math.round((doneCount / nextChecklist.length) * 100)
          : existing.progressPercent;
<<<<<<< HEAD

      const prevMeta = taskMetaMap[taskId] ?? {};
      const nextMeta: StoredTaskMeta = {
        ...prevMeta,
=======
      const previousMeta = taskMetaMap[taskId] ?? {};
      const nextMeta: StoredTaskMeta = {
        ...previousMeta,
>>>>>>> main
        status: existing.status === "pending" && doneCount > 0 ? "in_progress" : existing.status,
        progressPercent: existing.status === "completed" ? 100 : computedProgress,
        checklist: nextChecklist,
        updates: existing.updates,
      };
<<<<<<< HEAD
      persistTaskMeta({ ...taskMetaMap, [taskId]: nextMeta });

=======

      if (!persistTaskMeta({ ...taskMetaMap, [taskId]: nextMeta })) {
        return { ok: false, error: "Could not save checklist to browser storage." };
      }
>>>>>>> main
      if (session && existing.status === "pending" && doneCount > 0) {
        void updateWorkerTaskStatus(session, taskId, "in_progress").then(() => refreshData());
      }

      return {
        ok: true,
        data: {
          ...existing,
          status: nextMeta.status ?? existing.status,
          progressPercent: nextMeta.progressPercent ?? existing.progressPercent,
          checklist: nextChecklist,
        },
      };
    },
    [persistTaskMeta, refreshData, session, taskMetaMap, tasks, worker]
  );

  const submitCompletionReport = useCallback(
    async (
      input: SubmitCompletionReportInput
    ): Promise<ActionResult<WorkerCompletionReport>> => {
      if (!session || !worker) return { ok: false, error: "Sign in to submit a completion report." };
<<<<<<< HEAD
      const task = tasks.find((t) => t.id === input.taskId);
=======
      const task = tasks.find((item) => item.id === input.taskId);
>>>>>>> main
      if (!task) return { ok: false, error: "Select a valid assigned task." };
      if (input.summary.trim().length < 10) {
        return { ok: false, error: "Enter a work summary of at least 10 characters." };
      }
      if (input.hoursSpent <= 0 || Number.isNaN(input.hoursSpent)) {
        return { ok: false, error: "Enter valid hours spent (greater than 0)." };
      }

      const now = new Date().toISOString();
      const reportId = `RPT-${Math.floor(1000 + Math.random() * 9000)}`;
<<<<<<< HEAD
      const newReport: WorkerCompletionReport = {
=======
      const report: WorkerCompletionReport = {
>>>>>>> main
        id: reportId,
        workerId: worker.id,
        taskId: task.id,
        taskTitle: task.title,
        reportRef: task.reportRef,
        category: task.category,
        area: task.area,
        summary: input.summary.trim(),
        actionTaken: input.actionTaken.trim(),
        materialsUsed: input.materialsUsed.trim(),
        hoursSpent: Number(input.hoursSpent),
        completedAt: now,
        submittedAt: now,
        updatedAt: now,
        status: "submitted",
        images: input.images,
<<<<<<< HEAD
        statusHistory: [
          {
            id: `ev-${Date.now()}`,
            status: "submitted",
            timestamp: now,
            actor: worker.name,
            note: `Completion report submitted with ${input.images.length} photo(s).`,
          },
        ],
      };

      const saved = persistReports([newReport, ...allReports]);
      if (!saved) {
        return {
          ok: false,
          error: "Browser storage quota exceeded. Remove or resize large images and try again.",
        };
      }

      if (input.markTaskCompleted !== false) {
        await updateWorkerTaskStatus(session, task.id, "completed", input.summary.trim());
        const prevMeta = taskMetaMap[task.id] ?? {};
        persistTaskMeta({
          ...taskMetaMap,
          [task.id]: {
            ...prevMeta,
=======
        statusHistory: [{
          id: `ev-${Date.now()}`,
          status: "submitted",
          timestamp: now,
          actor: worker.name,
          note: `Completion report submitted with ${input.images.length} photo(s).`,
        }],
      };
      if (!persistReports([report, ...allReports])) {
        return { ok: false, error: "Browser storage quota exceeded. Remove or resize large images and try again." };
      }

      if (input.markTaskCompleted !== false) {
        const result = await updateWorkerTaskStatus(session, task.id, "completed", input.summary.trim());
        if (typeof result === "string") return { ok: false, error: result };
        const previousMeta = taskMetaMap[task.id] ?? {};
        const updated = persistTaskMeta({
          ...taskMetaMap,
          [task.id]: {
            ...previousMeta,
>>>>>>> main
            status: "completed",
            progressPercent: 100,
            checklist: task.checklist.map((item) => ({ ...item, done: true })),
            updates: [
              ...task.updates,
              {
                id: `upd-${Date.now()}`,
                timestamp: now,
                status: "completed",
                progressPercent: 100,
                note: `Submitted completion report ${reportId}.`,
                authorName: worker.name,
              },
            ],
          },
        });
<<<<<<< HEAD
        await refreshData();
      }

      const notif: WorkerNotificationItem = {
=======
        if (!updated) return { ok: false, error: "Report was saved, but task progress could not be saved." };
        await refreshData();
      }

      const notification: WorkerNotificationItem = {
>>>>>>> main
        id: `NTF-LOC-${Date.now()}`,
        workerId: worker.id,
        title: `Completion report ${reportId} submitted`,
        message: `Your report for "${task.title}" has been saved and queued for review.`,
        kind: "report_status",
        isRead: false,
        createdAt: now,
        relatedTaskId: task.id,
        relatedReportId: reportId,
      };
<<<<<<< HEAD
      persistLocalNotifications([notif, ...localNotifications]);

      return { ok: true, data: newReport };
=======
      if (!persistLocalNotifications([notification, ...localNotifications])) {
        return { ok: false, error: "Report was saved, but its notification could not be stored." };
      }
      return { ok: true, data: report };
>>>>>>> main
    },
    [
      allReports,
      localNotifications,
      persistLocalNotifications,
      persistReports,
      persistTaskMeta,
      refreshData,
      session,
      taskMetaMap,
      tasks,
      worker,
    ]
  );

  const resubmitCompletionReport = useCallback(
    (input: ResubmitReportInput): ActionResult<WorkerCompletionReport> => {
      if (!worker) return { ok: false, error: "Sign in to resubmit a report." };
      const existing = allReports.find(
<<<<<<< HEAD
        (r) => r.id === input.reportId && r.workerId === worker.id
=======
        (report) => report.id === input.reportId && report.workerId === worker.id
>>>>>>> main
      );
      if (!existing) return { ok: false, error: "Report not found." };
      if (input.summary.trim().length < 10) {
        return { ok: false, error: "Work summary must be at least 10 characters." };
      }

      const now = new Date().toISOString();
      const updatedReport: WorkerCompletionReport = {
        ...existing,
        summary: input.summary.trim(),
        actionTaken: input.actionTaken.trim(),
        materialsUsed: input.materialsUsed.trim(),
        hoursSpent: Number(input.hoursSpent) || existing.hoursSpent,
        images: input.images,
        updatedAt: now,
        status: "submitted",
        statusHistory: [
          ...existing.statusHistory,
          {
            id: `ev-${Date.now()}`,
            status: "submitted",
            timestamp: now,
            actor: worker.name,
            note: input.revisionNote.trim() || "Updated report resubmitted after revision.",
          },
        ],
      };
<<<<<<< HEAD

      const saved = persistReports(
        allReports.map((r) => (r.id === updatedReport.id ? updatedReport : r))
      );
      if (!saved) {
        return {
          ok: false,
          error: "Browser storage quota exceeded. Remove or resize large images and try again.",
        };
      }

=======
      const saved = persistReports(
        allReports.map((report) => report.id === updatedReport.id ? updatedReport : report)
      );
      if (!saved) {
        return { ok: false, error: "Browser storage quota exceeded. Remove or resize large images and try again." };
      }
>>>>>>> main
      return { ok: true, data: updatedReport };
    },
    [allReports, persistReports, worker]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!session || !worker) return;
      if (notificationId.startsWith("NTF-LOC-")) {
        persistLocalNotifications(
<<<<<<< HEAD
          localNotifications.map((n) =>
            n.id === notificationId && n.workerId === worker.id ? { ...n, isRead: true } : n
=======
          localNotifications.map((item) =>
            item.id === notificationId && item.workerId === worker.id
              ? { ...item, isRead: true }
              : item
>>>>>>> main
          )
        );
        return;
      }
<<<<<<< HEAD
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              notifications: prev.notifications.map((n) =>
                n.id === notificationId ? { ...n, isRead: true } : n
              ),
            }
          : prev
=======
      setDashboard((previous) =>
        previous
          ? {
              ...previous,
              notifications: previous.notifications.map((item) =>
                item.id === notificationId ? { ...item, isRead: true } : item
              ),
            }
          : previous
>>>>>>> main
      );
      await markWorkerNotificationRead(session, notificationId);
      await refreshData();
    },
    [localNotifications, persistLocalNotifications, refreshData, session, worker]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!session || !worker) return;
    persistLocalNotifications(
<<<<<<< HEAD
      localNotifications.map((n) => (n.workerId === worker.id ? { ...n, isRead: true } : n))
    );
    setDashboard((prev) =>
      prev
        ? {
            ...prev,
            notifications: prev.notifications.map((n) => ({ ...n, isRead: true })),
            unreadNotificationsCount: 0,
          }
        : prev
=======
      localNotifications.map((item) =>
        item.workerId === worker.id ? { ...item, isRead: true } : item
      )
    );
    setDashboard((previous) =>
      previous
        ? {
            ...previous,
            notifications: previous.notifications.map((item) => ({ ...item, isRead: true })),
            unreadNotificationsCount: 0,
          }
        : previous
>>>>>>> main
    );
    await markAllWorkerNotificationsRead(session);
    await refreshData();
  }, [localNotifications, persistLocalNotifications, refreshData, session, worker]);

  const clearLocalNotifications = useCallback(() => {
    if (!worker) return;
    persistLocalNotifications(
<<<<<<< HEAD
      localNotifications.filter((n) => !(n.workerId === worker.id && n.isRead))
=======
      localNotifications.filter((item) => !(item.workerId === worker.id && item.isRead))
>>>>>>> main
    );
  }, [localNotifications, persistLocalNotifications, worker]);

  const value = useMemo<WorkerDataContextValue>(
    () => ({
      loading,
      dashboard,
      tasks,
      reports,
      notifications,
      unreadNotificationsCount,
      stats,
      refreshData,
      getTaskById,
      getReportById,
      updateTaskProgress,
      toggleChecklistItem,
      submitCompletionReport,
      resubmitCompletionReport,
      markNotificationRead,
      markAllNotificationsRead,
      clearLocalNotifications,
    }),
    [
      loading,
      dashboard,
      tasks,
      reports,
      notifications,
      unreadNotificationsCount,
      stats,
      refreshData,
      getTaskById,
      getReportById,
      updateTaskProgress,
      toggleChecklistItem,
      submitCompletionReport,
      resubmitCompletionReport,
      markNotificationRead,
      markAllNotificationsRead,
      clearLocalNotifications,
    ]
  );

  return <WorkerDataContext.Provider value={value}>{children}</WorkerDataContext.Provider>;
}

export function useWorkerData(): WorkerDataContextValue {
<<<<<<< HEAD
  const ctx = useContext(WorkerDataContext);
  if (!ctx) {
    throw new Error("useWorkerData must be used inside WorkerDataProvider.");
  }
  return ctx;
=======
  const context = useContext(WorkerDataContext);
  if (!context) {
    throw new Error("useWorkerData must be used inside WorkerDataProvider.");
  }
  return context;
>>>>>>> main
}
