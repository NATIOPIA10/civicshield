import { beforeEach, describe, expect, it } from "vitest";
import {
  createProviderTask,
  createProviderWorker,
  devSeedDemoReports,
  getStaffReport,
  staffAction,
  staffLoginDetailed,
} from "../api/client";
import {
  reviewWorkerCompletionReport,
  submitWorkerReportToAdmin,
  type ProviderWorkerReport,
} from "../provider/services/providerWorkflow";
import { WORKER_STORAGE_KEYS, writeStorage } from "../worker/utils/storage";

describe("Worker submission and provider approval workflow", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("requires worker assignment, worker submission, and provider approval before sending to admin", async () => {
    await devSeedDemoReports();
    const admin = (await staffLoginDetailed("admin", "admin12345")).session!;
    const provider = (await staffLoginDetailed("provider_water", "provider12345")).session!;

    const workerRes = await createProviderWorker(provider, {
      name: "Abebe Kebede",
      username: "abebe_flow",
      password: "Strong!Password1",
      phone: "+251911223344",
      email: "abebe.flow@example.com",
      position: "Field Plumber",
    });
    expect("id" in workerRes).toBe(true);
    if (!("id" in workerRes)) throw new Error("Failed to create worker");

    // Pick or create a citizen report assigned to water provider
    const rawReports = JSON.parse(localStorage.getItem("civicshield.mock.reports.v1") || "[]");
    const waterReport = {
      id: "CS-2026-9001",
      trackingCode: "TEST-9001",
      category: "water",
      description: "Main pipe leak near market junction.",
      area: "Dilla Market",
      status: "under_review",
      history: [{ status: "submitted", at: new Date().toISOString() }, { status: "under_review", at: new Date().toISOString() }],
      createdAt: new Date().toISOString(),
    };
    localStorage.setItem("civicshield.mock.reports.v1", JSON.stringify([...rawReports, waterReport]));

    const assigned = await staffAction(admin, waterReport.id, { type: "assign", orgId: "water" });
    expect(typeof assigned).not.toBe("string");

    // 1. Provider assigns field worker -> auto-starts citizen report to in_progress
    const task = await createProviderTask(provider, {
      title: "Fix market pipe",
      reportRef: waterReport.id,
      assignedToId: workerRes.id,
      priority: "high",
    });
    expect(typeof task).not.toBe("string");
    if (typeof task === "string") throw new Error(task);

    const afterAssign = await getStaffReport(provider, waterReport.id);
    expect(afterAssign?.status).toBe("in_progress");

    // 2. Direct provider resolution WITHOUT worker submission & approval is blocked
    const directAttempt = await staffAction(provider, waterReport.id, {
      type: "submit_resolution",
      summary: "Fixed directly without worker report submission.",
    });
    expect(typeof directAttempt).toBe("string");

    // 3. Worker submits solved issue report (status: submitted)
    const now = new Date().toISOString();
    const workerReport: ProviderWorkerReport = {
      id: "WR-9001",
      taskId: task.id,
      taskTitle: task.title,
      reportRef: waterReport.id,
      category: "water",
      area: waterReport.area,
      workerId: workerRes.id,
      workerName: workerRes.name,
      summary: "Replaced damaged 4-inch pipe joint and pressure tested.",
      actionTaken: "Excavated joint and installed new collar.",
      materialsUsed: "4-inch collar, bolts",
      hoursSpent: 2,
      completedAt: now,
      images: [{ id: "img-1", name: "after-repair.jpg", dataUrl: "data:image/jpeg;base64,abc", size: 100 }],
      status: "submitted",
      submittedAt: now,
      updatedAt: now,
      statusHistory: [{ id: "ev-1", status: "submitted", timestamp: now, actor: workerRes.name, note: "Submitted." }],
    };
    writeStorage(WORKER_STORAGE_KEYS.REPORTS, [workerReport]);

    // 4. Sending UNAPPROVED worker report to admin is blocked
    const unapprovedSend = await submitWorkerReportToAdmin(provider, waterReport.id, workerReport);
    expect(unapprovedSend.ok).toBe(false);

    // 5. Provider approves worker report
    const approved = await reviewWorkerCompletionReport(provider, workerReport.id, "approved", "Verified photo.");
    expect(approved.ok).toBe(true);
    if (!approved.ok) throw new Error(approved.error);

    // 6. Now sending approved worker report to City Administration succeeds
    const sent = await submitWorkerReportToAdmin(provider, waterReport.id, approved.report);
    expect(sent.ok).toBe(true);
    if (!sent.ok) throw new Error(sent.error);
    expect(sent.report.status).toBe("resolution_submitted");
  });
});
