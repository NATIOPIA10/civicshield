import type { StaffSession } from "./types";

export type StaffPortal = "admin" | "institution";

export function portalRoot(portal: StaffPortal): string {
  return portal === "admin" ? "/city-admin" : "/institution";
}

export function sessionPortal(session: StaffSession): StaffPortal {
  return session.role === "admin" ? "admin" : "institution";
}

export function sessionPortalPath(session: StaffSession, path = ""): string {
  const suffix = path.replace(/^\/+/, "");
  return suffix ? `${portalRoot(sessionPortal(session))}/${suffix}` : portalRoot(sessionPortal(session));
}
