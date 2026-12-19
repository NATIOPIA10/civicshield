import { beforeEach, describe, expect, it } from "vitest";
import {
  createProviderTask,
  createProviderWorker,
  getStaffReport,
  listProviderTasks,
  staffAction,
  staffLoginDetailed,
  updateWorkerTaskProgress,
  updateWorkerTaskStatus,
} from "../api/client";
import {
  computeIssueProgress,
  getTaskProgressDisplay,
  reviewWorkerCompletionReport,
  submitWorkerReportToAdmin,
  type ProviderWorkerReport,
} from "../provider/services/providerWorkflow";
import { WORKER_STORAGE_KEYS, writeStorage } from "../worker/utils/storage";

function seedWaterReport(id: string) {
  const rawReports = JSON.parse(localStorage.getItem("civicshield.mock.reports.v1") || "[]");
  const now = new Date().toISOString();
  const report = {
    id,
    trackingCode: `TRK-${id}`,
    category: "water",
    description: "Water main valve leaking near junction.",
    area: "Kebele 02",
    status: "under_review",
    history: [
      { status: "submitted", at: now },
      { status: "under_review", at: now },
    ],
    createdAt: now,
  };
  localStorage.setItem("civicshield.mock.reports.v1", JSON.stringify([...rawReports, report]));
  return report;
}

describe("1-to-1 issue-worker assignment and live provider progress", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("enforces strict 1-to-1 assignment and reflects accurate worker submission progress", async () => {
    const admin = (await staffLoginDetailed("admin", "admin12345")).session!;
    const provider = (await staffLoginDetailed("provider_water", "provider12345")).session!;

    const w1 = await createProviderWorker(provider, {
      name: "Abebe Kebede",
      username: "abebe_one",
      password: "Strong!Password1",
      phone: "+251911223341",
      email: "abebe.one@example.com",
      position: "Plumber",
    });
    const w2 = await createProviderWorker(provider, {
      name: "Biniyam Alemu",
      username: "biniyam_two",
      password: "Strong!Password2",
      phone: "+251911223342",
      email: "biniyam.two@example.com",
      position: "Technician",
    });
    if (!("id" in w1) || !("id" in w2)) throw new Error("Failed to create workers");

    seedWaterReport("CS-2026-8001");
    seedWaterReport("CS-2026-8002");
    await staffAction(admin, "CS-2026-8001", { type: "assign", orgId: "water" });
    await staffAction(admin, "CS-2026-8002", { type: "assign", orgId: "water" });

    // Assign issue 8001 to worker 1
    const t1 = await createProviderTask(provider, {
      title: "Fix valve 8001",
      reportRef: "CS-2026-8001",
      assignedToId: w1.id,
      priority: "high",
    });
    expect(typeof t1).not.toBe("string");
    if (typeof t1 === "string") throw new Error(t1);

    // Issue 8001 CANNOT be assigned to worker 2 (1 issue -> 1 worker)
    const duplicateIssue = await createProviderTask(provider, {
      title: "Duplicate fix 8001",
      reportRef: "CS-2026-8001",
      assignedToId: w2.id,
    });
    expect(typeof duplicateIssue).toBe("string");
    expect(duplicateIssue).toContain("already assigned");

    // Worker 1 CANNOT be assigned issue 8002 while 8001 is still active (1 worker -> 1 active issue)
    const secondIssueForWorker = await createProviderTask(provider, {
      title: "Fix valve 8002",
      reportRef: "CS-2026-8002",
      assignedToId: w1.id,
    });
    expect(typeof secondIssueForWorker).toBe("string");
    expect(secondIssueForWorker).toContain("already assigned");

    // Worker 1 updates field progress to 50% -> provider sees 50% immediately
    const w1Session = (await staffLoginDetailed("abebe_one", "Strong!Password1")).session!;
    const prog = await updateWorkerTaskProgress(w1Session, t1.id, {
      status: "in_progress",
      progressPercent: 50,
      progressNote: "Excavated valve pit and isolated supply.",
      checklist: ["Inspect site", "Replace seal"],
    });
    expect(typeof prog).not.toBe("string");

    const providerTasksMid = await listProviderTasks(provider);
    const midTask = providerTasksMid.find((t) => t.id === t1.id)!;
    expect(midTask.progressPercent).toBe(50);
    expect(midTask.progressNote).toContain("Excavated valve pit");

    const crMid = (await getStaffReport(provider, "CS-2026-8001"))!;
    const midIssueProgress = computeIssueProgress(crMid, midTask, []);
    expect(midIssueProgress.label).toBe("In progress (50%)");
    expect(midIssueProgress.step).toBe(2);

    // Worker 1 submits completion report and marks task completed
    await updateWorkerTaskStatus(w1Session, t1.id, "completed", "Installed replacement valve.");
    const now = new Date().toISOString();
    const wr: ProviderWorkerReport = {
      id: "WR-8001",
      taskId: t1.id,
      taskTitle: t1.title,
      reportRef: "CS-2026-8001",
      category: "water",
      area: "Kebele 02",
      workerId: w1.id,
      workerName: w1.name,
      summary: "Replaced damaged valve and pressure tested supply line.",
      actionTaken: "Installed new valve collar.",
      materialsUsed: "Valve kit",
      hoursSpent: 2,
      completedAt: now,
      images: [],
      status: "submitted",
      submittedAt: now,
      updatedAt: now,
      statusHistory: [{ id: "ev-1", status: "submitted", timestamp: now, actor: w1.name, note: "Done" }],
    };
    writeStorage(WORKER_STORAGE_KEYS.REPORTS, [wr]);

    // Provider sees accurate awaiting-review progress (NOT falsely 100% approved!)
    const providerTasksAfterSubmit = await listProviderTasks(provider);
    const afterSubmitTask = providerTasksAfterSubmit.find((t) => t.id === t1.id)!;
    const taskDisplay = getTaskProgressDisplay(afterSubmitTask, [wr]);
    expect(taskDisplay.label).toBe("Submitted · Awaiting review");

    const issueAfterSubmit = computeIssueProgress(crMid, afterSubmitTask, [wr]);
    expect(issueAfterSubmit.label).toBe("Submitted · Awaiting approval");
    expect(issueAfterSubmit.percent).toBe(65);
    expect(issueAfterSubmit.fieldPercent).toBe(100);

    // Provider approves -> advances to 75% (step 3/4), ready for admin, and worker 1 is now free for issue 8002
    const approved = await reviewWorkerCompletionReport(provider, wr.id, "approved", "Looks great.");
    expect(approved.ok).toBe(true);
    if (!approved.ok) throw new Error(approved.error);

    const issueAfterApprove = computeIssueProgress(crMid, afterSubmitTask, [approved.report]);
    expect(issueAfterApprove.label).toBe("Approved · Ready for admin");
    expect(issueAfterApprove.percent).toBe(75);
    expect(issueAfterApprove.step).toBe(3);

    // Worker 1 can now be assigned a new issue
    const t2 = await createProviderTask(provider, {
      title: "Fix valve 8002",
      reportRef: "CS-2026-8002",
      assignedToId: w1.id,
    });
    expect(typeof t2).not.toBe("string");

    // Sending approved report to City Administration advances to 85%
    const sent = await submitWorkerReportToAdmin(provider, "CS-2026-8001", approved.report);
    expect(sent.ok).toBe(true);
    if (!sent.ok) throw new Error(sent.error);

    const issueSent = computeIssueProgress(sent.report, afterSubmitTask, [approved.report]);
    expect(issueSent.label).toBe("Sent to City Administration");
    expect(issueSent.percent).toBe(85);
  });
});
