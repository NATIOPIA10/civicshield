import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  changeOwnPassword,
  getSession,
  staffLogout,
  updateWorkerProfile,
} from "../../api/client";
import type { StaffSession } from "../../types";
import type { WorkerAccount, WorkerAvailability, WorkerCategory } from "../types/worker";
import { WORKER_CATEGORY_META } from "../types/worker";
import { readStorage, WORKER_STORAGE_KEYS, writeStorage } from "../utils/storage";

interface AuthResult {
  ok: boolean;
  error?: string;
}

export interface WorkerProfilePatch {
  phone?: string;
  email?: string;
  emergencyContact?: string;
  assignedZone?: string;
  availability?: WorkerAvailability;
  shiftHours?: string;
  preferences?: WorkerAccount["preferences"];
}

interface WorkerProfileExtras {
  emergencyContact: string;
  assignedZone: string;
  availability: WorkerAvailability;
  shiftHours: string;
  preferences: WorkerAccount["preferences"];
}

const DEFAULT_EXTRAS: WorkerProfileExtras = {
  emergencyContact: "",
  assignedZone: "Dilla City Field Zone",
  availability: "on_duty",
  shiftHours: "08:00 – 17:00",
  preferences: {
    emailAlerts: true,
    urgentPushAlerts: true,
    compactTaskCards: false,
  },
};

interface WorkerAuthContextValue {
  session: StaffSession | null;
  worker: WorkerAccount | null;
  isAuthenticated: boolean;
  logout: () => Promise<void>;
  refreshSession: () => void;
  updateProfile: (patch: WorkerProfilePatch) => Promise<AuthResult>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<AuthResult>;
}

const WorkerAuthContext = createContext<WorkerAuthContextValue | null>(null);

function inferCategory(orgId?: string, orgName?: string): WorkerCategory {
  const hay = `${orgId ?? ""} ${orgName ?? ""}`.toLowerCase();
  if (hay.includes("electric")) return "electricity";
  if (hay.includes("water")) return "water";
  if (hay.includes("telecom")) return "telecom";
  return "infrastructure";
}

function loadExtrasMap(): Record<string, WorkerProfileExtras> {
  return readStorage<Record<string, WorkerProfileExtras>>(
    WORKER_STORAGE_KEYS.PROFILE_EXTRAS,
    {}
  );
}

export function WorkerAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<StaffSession | null>(() => {
<<<<<<< HEAD
    const s = getSession();
    return s?.role === "worker" ? s : null;
=======
    const current = getSession();
    return current?.role === "worker" ? current : null;
>>>>>>> main
  });
  const [extrasMap, setExtrasMap] = useState<Record<string, WorkerProfileExtras>>(loadExtrasMap);

  const refreshSession = useCallback(() => {
<<<<<<< HEAD
    const s = getSession();
    setSessionState(s?.role === "worker" ? s : null);
=======
    const current = getSession();
    setSessionState(current?.role === "worker" ? current : null);
>>>>>>> main
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const workerId = session?.id ?? session?.username ?? "";
<<<<<<< HEAD

=======
>>>>>>> main
  const worker = useMemo<WorkerAccount | null>(() => {
    if (!session || session.role !== "worker") return null;
    const category = inferCategory(session.orgId, session.organizationName);
    const extras = extrasMap[workerId] ?? DEFAULT_EXTRAS;
    const badgeSuffix = (session.id ?? session.username ?? "01").slice(-4).toUpperCase();

    return {
      id: workerId,
      badgeNumber: `CS-W-${badgeSuffix}`,
      name: session.name,
      username: session.username ?? session.name,
      email: session.email ?? "",
      phone: session.phone ?? "",
      emergencyContact: extras.emergencyContact,
      department: session.organizationName || WORKER_CATEGORY_META[category].department,
      category,
      position: session.position || "Field Worker",
<<<<<<< HEAD
      assignedZone: extras.assignedZone,
      availability: extras.availability,
      shiftHours: extras.shiftHours,
=======
      assignedZone: session.kebele || extras.assignedZone,
      availability: session.availability ?? extras.availability,
      shiftHours: session.shift || extras.shiftHours,
>>>>>>> main
      joinedAt: new Date().toISOString(),
      preferences: extras.preferences,
    };
  }, [session, extrasMap, workerId]);

  const logout = useCallback(async () => {
    await staffLogout();
    setSessionState(null);
  }, []);

  const updateProfile = useCallback(
    async (patch: WorkerProfilePatch): Promise<AuthResult> => {
      if (!session || session.role !== "worker") {
        return { ok: false, error: "No active worker session." };
      }

<<<<<<< HEAD
      if (patch.phone !== undefined || patch.email !== undefined) {
        const res = await updateWorkerProfile(session, {
          phone: patch.phone,
          email: patch.email,
        });
        if (typeof res === "string") {
          return { ok: false, error: res };
=======
      if (
        patch.phone !== undefined ||
        patch.email !== undefined ||
        patch.emergencyContact !== undefined ||
        patch.availability !== undefined
      ) {
        const result = await updateWorkerProfile(session, {
          phone: patch.phone,
          email: patch.email,
          emergencyContact: patch.emergencyContact,
          availability: patch.availability,
        });
        if (typeof result === "string") {
          return { ok: false, error: result };
>>>>>>> main
        }
        refreshSession();
      }

      const currentExtras = extrasMap[workerId] ?? DEFAULT_EXTRAS;
      const nextExtras: WorkerProfileExtras = {
        ...currentExtras,
        emergencyContact:
          patch.emergencyContact !== undefined
            ? patch.emergencyContact.trim()
            : currentExtras.emergencyContact,
        assignedZone:
          patch.assignedZone !== undefined
            ? patch.assignedZone.trim() || DEFAULT_EXTRAS.assignedZone
            : currentExtras.assignedZone,
        availability: patch.availability ?? currentExtras.availability,
        shiftHours:
          patch.shiftHours !== undefined
            ? patch.shiftHours.trim() || DEFAULT_EXTRAS.shiftHours
            : currentExtras.shiftHours,
        preferences: patch.preferences
          ? { ...currentExtras.preferences, ...patch.preferences }
          : currentExtras.preferences,
      };

      const nextMap = { ...extrasMap, [workerId]: nextExtras };
<<<<<<< HEAD
      setExtrasMap(nextMap);
      writeStorage(WORKER_STORAGE_KEYS.PROFILE_EXTRAS, nextMap);

=======
      if (!writeStorage(WORKER_STORAGE_KEYS.PROFILE_EXTRAS, nextMap)) {
        return { ok: false, error: "Could not save worker profile preferences to browser storage." };
      }
      setExtrasMap(nextMap);
>>>>>>> main
      return { ok: true };
    },
    [extrasMap, refreshSession, session, workerId]
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<AuthResult> => {
      if (!session || session.role !== "worker") {
        return { ok: false, error: "No active worker session." };
      }
<<<<<<< HEAD
      const res = await changeOwnPassword(session, currentPassword, newPassword);
      if (!res.ok) {
        return { ok: false, error: res.error };
=======
      const result = await changeOwnPassword(session, currentPassword, newPassword);
      if (!result.ok) {
        return { ok: false, error: result.error };
>>>>>>> main
      }
      refreshSession();
      return { ok: true };
    },
    [refreshSession, session]
  );

  const value = useMemo<WorkerAuthContextValue>(
    () => ({
      session,
      worker,
      isAuthenticated: Boolean(worker),
      logout,
      refreshSession,
      updateProfile,
      changePassword,
    }),
    [session, worker, logout, refreshSession, updateProfile, changePassword]
  );

  return <WorkerAuthContext.Provider value={value}>{children}</WorkerAuthContext.Provider>;
}

export function useWorkerAuth(): WorkerAuthContextValue {
<<<<<<< HEAD
  const ctx = useContext(WorkerAuthContext);
  if (!ctx) {
    throw new Error("useWorkerAuth must be used inside WorkerAuthProvider.");
  }
  return ctx;
=======
  const context = useContext(WorkerAuthContext);
  if (!context) {
    throw new Error("useWorkerAuth must be used inside WorkerAuthProvider.");
  }
  return context;
>>>>>>> main
}
