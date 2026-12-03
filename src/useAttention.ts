import { useEffect, useState } from "react";
import { listStaffReports } from "./api/client";
import { OVERDUE_DAYS, isOpen } from "./analytics";
import type { StaffSession } from "./types";
import { sessionPortalPath } from "./portalRoutes";

export interface AttentionItem { label: string; count: number; to: string }

/** What needs this person's attention right now. Refreshes whenever `refreshKey` changes (for example after a page change). */
export function useAttention(session: StaffSession | null, refreshKey: string) {
  const [items, setItems] = useState<AttentionItem[]>([]);
  const [overdue, setOverdue] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session) return;
    let stale = false;
    const reportsPath = sessionPortalPath(session, "reports");
    listStaffReports(session).then((reports) => {
      if (stale) return;
      setError("");
      const n = (...statuses: string[]) => reports.filter((r) => statuses.includes(r.status)).length;
      setItems(
        session.role === "admin"
          ? [
              { label: "To review", count: n("submitted"), to: `${reportsPath}?filter=new` },
              { label: "Ready to assign", count: n("accepted", "reopened"), to: `${reportsPath}?filter=assign` },
              { label: "Needs clarification", count: n("needs_clarification"), to: `${reportsPath}?filter=clarify` },
              { label: "Awaiting inspection", count: n("pending_inspection"), to: `${reportsPath}?filter=approve` },
            ]
          : [
              { label: "To start", count: n("assigned", "work_planning"), to: `${reportsPath}?filter=start` },
              { label: "Sent back for correction", count: n("returned", "more_evidence_required"), to: `${reportsPath}?filter=doing` },
            ]
      );
      const limit = OVERDUE_DAYS * 86400000;
      setOverdue(reports.filter((r) => isOpen(r.status) && (r.overdue ?? (Date.now() - +new Date(r.createdAt) > limit))).length);
    }).catch((cause: unknown) => {
      if (!stale) setError(cause instanceof Error ? cause.message : "Report attention data could not be loaded.");
    });
    return () => { stale = true; };
  }, [session, refreshKey]);

  return { items, overdue, total: items.reduce((sum, i) => sum + i.count, 0), error };
}
