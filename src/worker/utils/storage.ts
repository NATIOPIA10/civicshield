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
} as const;

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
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
