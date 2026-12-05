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
    area: task.organizationName || "Dilla City Service Area",
    addressDetails: task.reportRef
      ? `Linked to citizen report ${task.reportRef}`
      : "Field dispatch assignment",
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
    const res = await getWorkerDashboard(session);
    setDashboard(res);
    setLoading(false);
  }, [session]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const persistTaskMeta = useCallback((next: Record<string, StoredTaskMeta>) => {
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
  }, []);

  const tasks = useMemo<WorkerAssignedTask[]>(() => {
    if (!dashboard || !worker) return [];
    return dashboard.tasks.map((t) => toAssignedTask(t, taskMetaMap[t.id], worker.category));
  }, [dashboard, taskMetaMap, worker]);

  const reports = useMemo<WorkerCompletionReport[]>(() => {
    if (!worker) return [];
    return [...allReports]
      .filter((r) => r.workerId === worker.id)
      .sort((a, b) => +new Date(b.submittedAt) - +new Date(a.submittedAt));
  }, [allReports, worker]);

  const notifications = useMemo<WorkerNotificationItem[]>(() => {
    if (!worker) return [];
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
      (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)
    );
  }, [dashboard, localNotifications, worker]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const stats = useMemo<WorkerPortalStats>(() => {
    const totalTasks = tasks.length;
    const pendingCount = tasks.filter((t) => t.status === "pending").length;
    const inProgressCount = tasks.filter((t) => t.status === "in_progress").length;
    const onHoldCount = tasks.filter((t) => t.status === "on_hold").length;
    const completedCount = tasks.filter((t) => t.status === "completed").length;
    const overdueCount = tasks.filter((t) =>
      dashboard?.tasks.find((raw) => raw.id === t.id)?.isOverdue ??
      isTaskOverdue(t.dueDate, t.status)
    ).length;
    const completionRate = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

    return {
      totalTasks,
      pendingCount,
      inProgressCount,
      onHoldCount,
      completedCount,
      overdueCount,
      completionRate,
      reportsSubmittedCount: reports.length,
      reportsApprovedCount: reports.filter((r) => r.status === "approved").length,
      reportsPendingReviewCount: reports.filter(
        (r) => r.status === "submitted" || r.status === "under_review"
      ).length,
      reportsRevisionCount: reports.filter((r) => r.status === "revision_requested").length,
    };
  }, [dashboard, reports, tasks]);

  const getTaskById = useCallback(
    (taskId: string) => tasks.find((t) => t.id === taskId),
    [tasks]
  );

  const getReportById = useCallback(
    (reportId: string) => reports.find((r) => r.id === reportId),
    [reports]
  );

  const updateTaskProgress = useCallback(
    async (input: UpdateTaskProgressInput): Promise<ActionResult<WorkerAssignedTask>> => {
      if (!session || !worker) return { ok: false, error: "Sign in to update tasks." };
      const existing = tasks.find((t) => t.id === input.taskId);
      if (!existing) return { ok: false, error: "Assigned task not found." };

      const nextStatus = input.status ?? existing.status;
      const backendStatus: WorkerTaskStatus =
        nextStatus === "on_hold" ? "in_progress" : nextStatus;

      const clampedProgress =
        input.progressPercent !== undefined
          ? Math.min(100, Math.max(0, Math.round(input.progressPercent)))
          : nextStatus === "completed"
            ? 100
            : existing.progressPercent;

      if (existing.status !== "completed" || nextStatus === "completed") {
        const res = await updateWorkerTaskStatus(
          session,
          existing.id,
          backendStatus,
          input.note?.trim() ?? ""
        );
        if (typeof res === "string") {
          return { ok: false, error: res };
        }
      }

      const now = new Date().toISOString();
      const trimmedNote = input.note?.trim();
      const newUpdate: TaskProgressUpdate[] = trimmedNote
        ? [
            {
              id: `upd-${Date.now()}`,
              timestamp: now,
              status: nextStatus,
              progressPercent: clampedProgress,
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
      const existing = tasks.find((t) => t.id === taskId);
      if (!existing) return { ok: false, error: "Task not found." };

      const nextChecklist = existing.checklist.map((item) =>
        item.id === itemId ? { ...item, done: !item.done } : item
      );
      const doneCount = nextChecklist.filter((c) => c.done).length;
      const computedProgress =
        nextChecklist.length > 0
          ? Math.round((doneCount / nextChecklist.length) * 100)
          : existing.progressPercent;

      const prevMeta = taskMetaMap[taskId] ?? {};
      const nextMeta: StoredTaskMeta = {
        ...prevMeta,
        status: existing.status === "pending" && doneCount > 0 ? "in_progress" : existing.status,
        progressPercent: existing.status === "completed" ? 100 : computedProgress,
        checklist: nextChecklist,
        updates: existing.updates,
      };
      persistTaskMeta({ ...taskMetaMap, [taskId]: nextMeta });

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
      const task = tasks.find((t) => t.id === input.taskId);
      if (!task) return { ok: false, error: "Select a valid assigned task." };
      if (input.summary.trim().length < 10) {
        return { ok: false, error: "Enter a work summary of at least 10 characters." };
      }
      if (input.hoursSpent <= 0 || Number.isNaN(input.hoursSpent)) {
        return { ok: false, error: "Enter valid hours spent (greater than 0)." };
      }

      const now = new Date().toISOString();
      const reportId = `RPT-${Math.floor(1000 + Math.random() * 9000)}`;
      const newReport: WorkerCompletionReport = {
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
        await refreshData();
      }

      const notif: WorkerNotificationItem = {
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
      persistLocalNotifications([notif, ...localNotifications]);

      return { ok: true, data: newReport };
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
        (r) => r.id === input.reportId && r.workerId === worker.id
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

      const saved = persistReports(
        allReports.map((r) => (r.id === updatedReport.id ? updatedReport : r))
      );
      if (!saved) {
        return {
          ok: false,
          error: "Browser storage quota exceeded. Remove or resize large images and try again.",
        };
      }

      return { ok: true, data: updatedReport };
    },
    [allReports, persistReports, worker]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!session || !worker) return;
      if (notificationId.startsWith("NTF-LOC-")) {
        persistLocalNotifications(
          localNotifications.map((n) =>
            n.id === notificationId && n.workerId === worker.id ? { ...n, isRead: true } : n
          )
        );
        return;
      }
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              notifications: prev.notifications.map((n) =>
                n.id === notificationId ? { ...n, isRead: true } : n
              ),
            }
          : prev
      );
      await markWorkerNotificationRead(session, notificationId);
      await refreshData();
    },
    [localNotifications, persistLocalNotifications, refreshData, session, worker]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!session || !worker) return;
    persistLocalNotifications(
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
    );
    await markAllWorkerNotificationsRead(session);
    await refreshData();
  }, [localNotifications, persistLocalNotifications, refreshData, session, worker]);

  const clearLocalNotifications = useCallback(() => {
    if (!worker) return;
    persistLocalNotifications(
      localNotifications.filter((n) => !(n.workerId === worker.id && n.isRead))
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
  const ctx = useContext(WorkerDataContext);
  if (!ctx) {
    throw new Error("useWorkerData must be used inside WorkerDataProvider.");
  }
  return ctx;
}
