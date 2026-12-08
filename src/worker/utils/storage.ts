<<<<<<< HEAD
/**
 * Isolated localStorage persistence for Phase 2 Worker Portal extensions
 * (task progress checklists/logs, completion reports with image previews,
 * worker-only profile preferences, and local report notifications).
 *
 * Authentication and provider-assigned tasks/notifications stay unified
 * with CivicShield's StaffSession (`src/api/client.ts`).
 */

export const WORKER_STORAGE_KEYS = {
  PROFILE_EXTRAS: "civicshield.worker_portal.profile_extras.v1",
  TASK_META: "civicshield.worker_portal.task_meta.v1",
  REPORTS: "civicshield.worker_portal.reports.v1",
  NOTIFICATIONS: "civicshield.worker_portal.notifications.v1",
=======
import type { WorkerTaskState } from "../types/worker";

export function isTaskOverdue(dueDate: string | null | undefined, status: WorkerTaskState): boolean {
  return Boolean(dueDate && status !== "completed" && new Date(dueDate).getTime() < Date.now());
}

export const WORKER_STORAGE_KEYS = {
  PROFILE_EXTRAS: "civicshield.worker.profile-extras.v1",
  TASK_META: "civicshield.worker.task-meta.v1",
  REPORTS: "civicshield.worker.reports.v1",
  NOTIFICATIONS: "civicshield.worker.notifications.v1",
>>>>>>> main
} as const;

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
<<<<<<< HEAD
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
=======
    return raw === null ? fallback : (JSON.parse(raw) as T);
>>>>>>> main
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
<<<<<<< HEAD

export function removeStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore storage cleanup errors */
  }
}

export function clearAllWorkerPortalStorage(): void {
  Object.values(WORKER_STORAGE_KEYS).forEach(removeStorage);
}

export function isTaskOverdue(dueDate: string, status: string): boolean {
  if (status === "completed") return false;
  const due = new Date(dueDate).getTime();
  return Number.isFinite(due) && due < Date.now();
}
=======
>>>>>>> main
