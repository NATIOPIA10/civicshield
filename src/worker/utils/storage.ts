import type { WorkerTaskState } from "../types/worker";

export function isTaskOverdue(dueDate: string | null | undefined, status: WorkerTaskState): boolean {
  return Boolean(dueDate && status !== "completed" && new Date(dueDate).getTime() < Date.now());
}

export const WORKER_STORAGE_KEYS = {
  PROFILE_EXTRAS: "civicshield.worker.profile-extras.v1",
  TASK_META: "civicshield.worker.task-meta.v1",
  REPORTS: "civicshield.worker.reports.v1",
  NOTIFICATIONS: "civicshield.worker.notifications.v1",
} as const;

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeStorage<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
