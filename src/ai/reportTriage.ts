import type {
  CategoryId,
  Report,
  WorkerDutyStatus,
  WorkerTask,
  WorkerTaskPriority,
  WorkerWithStats,
} from "../types";

export interface AiReportAssessment {
  isUrgent: boolean;
  priority: WorkerTaskPriority;
  verdictLabel: "Urgent" | "Not urgent";
  score: number;
  reasons: string[];
  signals: string[];
  recommendedDueHours: number;
}

export type WorkerReadinessState = "ready" | "busy" | "off_duty" | "inactive";

export interface WorkerReadinessCheck {
  worker: WorkerWithStats;
  state: WorkerReadinessState;
  isOnDuty: boolean;
  hasFinishedPreviousWork: boolean;
  unfinishedTasksCount: number;
  completedTasksCount: number;
  isEligibleForAutoAssign: boolean;
  score: number;
  reason: string;
}

export interface AutoAssignPlanItem {
  report: Report;
  assessment: AiReportAssessment;
  worker: WorkerWithStats;
  matchScore: number;
  matchReason: string;
}

const CRITICAL_KEYWORDS: { pattern: RegExp; weight: number; label: string }[] = [
  { pattern: /\blive\s+wire|fallen\s+(power\s+)?line|spark(s|ing)?|electrocut|fire|burn/i, weight: 65, label: "electrical hazard / live power risk" },
  { pattern: /\bburst\b|broken\s+(main|pipe)|flood(ing|ed)?|gushing|overflow(ing)?/i, weight: 60, label: "major pipe burst or flooding" },
  { pattern: /\bcollaps(e|ed|ing)|sinkhole|cave[\s-]?in|blocked\s+(main\s+)?road|washed\s+out/i, weight: 62, label: "structural or road collapse" },
  { pattern: /\bsewage|contaminat|pollut|raw\s+water/i, weight: 52, label: "sanitation or water safety risk" },
  { pattern: /\bemergency|urgent|danger|hazard|injur(y|ed)|blackout|transformer/i, weight: 55, label: "emergency safety keyword" },
  { pattern: /\bno\s+water|leak(ing|s)?|outage|cut\s+off|damaged|broken/i, weight: 28, label: "active service disruption" },
];

const HIGH_IMPACT_LOCATIONS: { pattern: RegExp; weight: number; label: string }[] = [
  { pattern: /\bhospital|clinic|health\s*center/i, weight: 26, label: "critical medical facility zone" },
  { pattern: /\bschool|university|college|campus/i, weight: 20, label: "school or campus corridor" },
  { pattern: /\bmarket|junction|highway|main\s+road|bus\s+station|bridge/i, weight: 18, label: "high-traffic public hub" },
];

const CATEGORY_POSITION_HINTS: Record<CategoryId, RegExp> = {
  electricity: /electr|power|line|grid|tech/i,
  water: /water|plumb|pipe|hydr|sewer|tech/i,
  telecom: /telecom|net|fiber|signal|cable|tech/i,
  infrastructure: /road|civil|construct|mason|infra|maint/i,
};

function isDutyActive(duty?: WorkerDutyStatus): boolean {
  const status = duty ?? "on_duty";
  return status === "on_duty" || status === "in_field";
}

/**
 * Classifies whether a citizen report is urgent or not using safety hazard signals,
 * sensitive locations, workflow status, and open duration.
 */
export function analyzeReportUrgency(report: Report): AiReportAssessment {
  const text = `${report.description} ${report.area}`;
  let score = 12;
  const reasons: string[] = [];
  const signals: string[] = [];

  for (const rule of CRITICAL_KEYWORDS) {
    if (rule.pattern.test(text)) {
      score += rule.weight;
      signals.push(rule.label);
    }
  }

  for (const loc of HIGH_IMPACT_LOCATIONS) {
    if (loc.pattern.test(report.area) || loc.pattern.test(report.description)) {
      score += loc.weight;
      signals.push(loc.label);
    }
  }

  if (report.status === "returned") {
    score += 34;
    signals.push("returned by administrator");
    reasons.push("Returned by the City Administrator for immediate correction.");
  }

  const ageHours = Math.max(0, (Date.now() - new Date(report.createdAt).getTime()) / 3600000);
  if (report.status !== "closed" && report.status !== "resolution_submitted") {
    if (ageHours >= 72) {
      score += 22;
      signals.push(`open ${Math.floor(ageHours / 24)}+ days`);
    } else if (ageHours >= 24) {
      score += 10;
    }
  }

  if (report.category === "electricity" && /spark|wire|pole|line/i.test(text)) {
    score += 12;
  }

  const clamped = Math.min(100, Math.round(score));
  const isUrgent = clamped >= 60;
  const priority: WorkerTaskPriority = isUrgent
    ? "urgent"
    : clamped >= 38
      ? "high"
      : clamped >= 20
        ? "medium"
        : "low";

  if (signals.length > 0) {
    const uniqueSignals = Array.from(new Set(signals)).slice(0, 3);
    if (reasons.length === 0) {
      reasons.push(
        isUrgent
          ? `Detected urgent issue signals: ${uniqueSignals.join(", ")}.`
          : `Standard priority signals: ${uniqueSignals.join(", ")}.`
      );
    }
  } else {
    reasons.push("No emergency hazard or critical-zone keywords detected — not urgent.");
  }

  const recommendedDueHours =
    priority === "urgent" ? 4 : priority === "high" ? 24 : priority === "medium" ? 48 : 72;

  return {
    isUrgent,
    priority,
    verdictLabel: isUrgent ? "Urgent" : "Not urgent",
    score: clamped,
    reasons,
    signals: Array.from(new Set(signals)),
    recommendedDueHours,
  };
}

/**
 * Evaluates every worker's duty status AND whether they have finished all
 * previously assigned work (0 active pending/in-progress tasks).
 */
export function evaluateWorkerReadiness(
  workers: WorkerWithStats[],
  tasks: WorkerTask[],
  targetReport?: Report | null
): WorkerReadinessCheck[] {
  return workers
    .map((worker) => {
      const active = worker.isActive !== false;
      const duty = worker.availability ?? "on_duty";
      const onDuty = isDutyActive(duty);

      const workerTasks = tasks.filter((t) => t.assignedToId === worker.id);
      const unfinishedFromList = workerTasks.filter((t) => t.status !== "completed").length;
      const unfinishedFromStats = worker.pendingTasksCount + worker.inProgressTasksCount;
      const unfinishedTasksCount = tasks.length > 0 ? unfinishedFromList : unfinishedFromStats;
      const completedTasksCount = Math.max(
        worker.completedTasksCount,
        workerTasks.filter((t) => t.status === "completed").length
      );
      const hasFinishedPreviousWork = unfinishedTasksCount === 0;

      let state: WorkerReadinessState;
      let reason: string;
      if (!active) {
        state = "inactive";
        reason = "Account deactivated";
      } else if (!onDuty) {
        state = "off_duty";
        reason = `Currently ${duty.replace("_", " ")} (not on duty)`;
      } else if (!hasFinishedPreviousWork) {
        state = "busy";
        reason = `On duty, still working on ${unfinishedTasksCount} unfinished task(s)`;
      } else {
        state = "ready";
        reason =
          completedTasksCount > 0
            ? `On duty & finished all ${completedTasksCount} prior task(s)`
            : "On duty & available (no pending tasks)";
      }

      const eligible = state === "ready";
      let score = eligible ? 60 : state === "busy" ? 20 : 0;

      if (eligible) {
        if (duty === "on_duty") score += 10;
        if (completedTasksCount > 0) score += Math.min(15, completedTasksCount * 3);
        if (targetReport) {
          const areaTokens = targetReport.area
            .toLowerCase()
            .split(/[\s,·/-]+/)
            .filter((tok) => tok.length >= 2);
          const kebeleLower = (worker.kebele ?? "").toLowerCase();
          if (kebeleLower && areaTokens.some((tok) => kebeleLower.includes(tok))) {
            score += 20;
            reason = `${reason} · Kebele match (${worker.kebele})`;
          }
          const pos = worker.position ?? "";
          if (CATEGORY_POSITION_HINTS[targetReport.category]?.test(pos)) {
            score += 8;
          }
        }
      }

      return {
        worker,
        state,
        isOnDuty: onDuty,
        hasFinishedPreviousWork,
        unfinishedTasksCount,
        completedTasksCount,
        isEligibleForAutoAssign: eligible,
        score: Math.min(100, score),
        reason,
      };
    })
    .sort((a, b) => {
      if (a.isEligibleForAutoAssign !== b.isEligibleForAutoAssign) {
        return a.isEligibleForAutoAssign ? -1 : 1;
      }
      if (b.score !== a.score) return b.score - a.score;
      return b.completedTasksCount - a.completedTasksCount;
    });
}

/**
 * Picks the single best eligible worker (must be On Duty / In Field AND finished previous work).
 */
export function pickBestWorkerForReport(
  workers: WorkerWithStats[],
  tasks: WorkerTask[],
  report?: Report | null
): { pick: WorkerReadinessCheck | null; readiness: WorkerReadinessCheck[]; blockerReason?: string } {
  const readiness = evaluateWorkerReadiness(workers, tasks, report);
  const pick = readiness.find((item) => item.isEligibleForAutoAssign) ?? null;

  if (pick) {
    return { pick, readiness };
  }

  if (workers.filter((w) => w.isActive !== false).length === 0) {
    return {
      pick: null,
      readiness,
      blockerReason: "No active workers exist in this organization yet.",
    };
  }

  const onDutyWorkers = readiness.filter((r) => r.worker.isActive !== false && r.isOnDuty);
  if (onDutyWorkers.length === 0) {
    return {
      pick: null,
      readiness,
      blockerReason: "No worker is currently On Duty or In Field.",
    };
  }

  return {
    pick: null,
    readiness,
    blockerReason:
      "All on-duty workers still have unfinished previously assigned tasks. Wait until a worker finishes their current work or set another worker On Duty.",
  };
}

/**
 * Plans automatic assignments for unassigned citizen reports:
 * sorts Urgent reports first, then assigns to workers who are On Duty and have finished previous work.
 */
export function planAutoAssignments(
  reports: Report[],
  workers: WorkerWithStats[],
  existingTasks: WorkerTask[]
): { plans: AutoAssignPlanItem[]; unassignedUrgentCount: number; skippedReason?: string } {
  const simulatedTasks = [...existingTasks];
  const openReportRefsWithActiveTask = new Set(
    existingTasks
      .filter((t) => Boolean(t.reportRef) && t.status !== "completed")
      .map((t) => t.reportRef!)
  );

  const candidates = reports
    .filter(
      (r) =>
        (r.status === "assigned" || r.status === "in_progress" || r.status === "returned") &&
        !openReportRefsWithActiveTask.has(r.id)
    )
    .map((report) => ({ report, assessment: analyzeReportUrgency(report) }))
    .sort((a, b) => b.assessment.score - a.assessment.score);

  const plans: AutoAssignPlanItem[] = [];
  let blockerReason: string | undefined;

  for (const item of candidates) {
    const { pick, blockerReason: blocker } = pickBestWorkerForReport(
      workers,
      simulatedTasks,
      item.report
    );
    if (!pick) {
      blockerReason = blocker;
      continue;
    }

    plans.push({
      report: item.report,
      assessment: item.assessment,
      worker: pick.worker,
      matchScore: pick.score,
      matchReason: pick.reason,
    });

    // Mark this worker as having an active unfinished task so AI won't double-assign in one batch
    simulatedTasks.push({
      id: `sim-${item.report.id}`,
      title: item.report.id,
      description: item.report.description,
      reportRef: item.report.id,
      orgId: pick.worker.orgId ?? "",
      assignedToId: pick.worker.id,
      assignedToName: pick.worker.name,
      status: "pending",
      priority: item.assessment.priority,
      isOverdue: false,
      createdAt: new Date().toISOString(),
    });
  }

  return {
    plans,
    unassignedUrgentCount: candidates.filter((c) => c.assessment.isUrgent).length,
    skippedReason: plans.length === 0 ? blockerReason : undefined,
  };
}
