import { beforeEach, describe, expect, it } from "vitest";
import {
  createProviderTask,
  createProviderWorker,
  getStaffReport,
  listProviderTasks,
  listStaffReports,
  staffLoginDetailed,
} from "../api/client";
import { listOrgWorkerCompletionReports } from "../provider/services/providerWorkflow";
import { WORKER_STORAGE_KEYS, writeStorage } from "../worker/utils/storage";
import type { Report, StaffSession } from "../types";

function saveReports(reports: Report[]) {
  localStorage.setItem("civicshield.mock.reports.v1", JSON.stringify(reports));
}

describe("Provider report isolation", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("shows only reports assigned to the provider's organization and matching category", async () => {
    const now = new Date().toISOString();
    saveReports([
      {
        id: "CS-WATER-OWNED",
        trackingCode: "W-1",
        category: "water",
        description: "Burst water pipe assigned to water.",
        area: "Kebele 01",
        status: "assigned",
        orgId: "water",
        history: [{ status: "submitted", at: now }, { status: "assigned", at: now }],
        createdAt: now,
      },
      {
        id: "CS-WATER-UNASSIGNED",
        trackingCode: "W-2",
        category: "water",
        description: "Unassigned water report still under review.",
        area: "Kebele 02",
        status: "under_review",
        history: [{ status: "submitted", at: now }, { status: "under_review", at: now }],
        createdAt: now,
      },
      {
        id: "CS-ELECTRIC-OTHER",
        trackingCode: "E-1",
        category: "electricity",
        description: "Power outage assigned to electric.",
        area: "Kebele 03",
        status: "assigned",
        orgId: "electric",
        history: [{ status: "submitted", at: now }, { status: "assigned", at: now }],
        createdAt: now,
      },
      {
        id: "CS-MISMATCH-CAT",
        trackingCode: "M-1",
        category: "electricity",
        description: "Category does not match water org.",
        area: "Kebele 04",
        status: "assigned",
        orgId: "water",
        history: [{ status: "submitted", at: now }, { status: "assigned", at: now }],
        createdAt: now,
      },
    ]);

    const water = (await staffLoginDetailed("provider_water", "provider12345")).session!;
    const electric = (await staffLoginDetailed("provider_electric", "provider12345")).session!;
    const orphanProvider: StaffSession = {
      ...water,
      id: "u-orphan",
      username: "orphan_provider",
      orgId: undefined,
    };

    const waterList = await listStaffReports(water);
    expect(waterList.map((r) => r.id)).toEqual(["CS-WATER-OWNED"]);

    const electricList = await listStaffReports(electric);
    expect(electricList.map((r) => r.id)).toEqual(["CS-ELECTRIC-OTHER"]);

    // Provider with missing orgId must NEVER see unassigned reports (undefined === undefined)
    expect(await listStaffReports(orphanProvider)).toEqual([]);
    expect(await getStaffReport(orphanProvider, "CS-WATER-UNASSIGNED")).toBeNull();

    // Direct detail lookup rejects unrelated, unassigned, and mismatched reports
    expect(await getStaffReport(water, "CS-ELECTRIC-OTHER")).toBeNull();
    expect(await getStaffReport(water, "CS-WATER-UNASSIGNED")).toBeNull();
    expect(await getStaffReport(water, "CS-MISMATCH-CAT")).toBeNull();

    // Provider cannot create a task linked to another org's report or an unassigned report
    const worker = await createProviderWorker(water, {
      name: "Abebe Kebede",
      username: "abebe_iso",
      password: "Strong!Password1",
      phone: "+251911223344",
      email: "abebe.iso@example.com",
      position: "Field Technician",
    });
    if (!("id" in worker)) throw new Error("Failed to create worker");

    const crossOrgTask = await createProviderTask(water, {
      title: "Unauthorized electric fix",
      reportRef: "CS-ELECTRIC-OTHER",
      assignedToId: worker.id,
    });
    expect(typeof crossOrgTask).toBe("string");

    const unassignedTask = await createProviderTask(water, {
      title: "Unassigned water fix",
      reportRef: "CS-WATER-UNASSIGNED",
      assignedToId: worker.id,
    });
    expect(typeof unassignedTask).toBe("string");

    // Seed a stray completion report pointing to another org's issue -> hidden from water provider
    writeStorage(WORKER_STORAGE_KEYS.REPORTS, [
      {
        id: "WR-STRAY",
        workerId: worker.id,
        taskId: "t-stray",
        taskTitle: "Stray task",
        reportRef: "CS-ELECTRIC-OTHER",
        category: "electricity",
        area: "Kebele 03",
        summary: "Unrelated electric report.",
        actionTaken: "None",
        materialsUsed: "",
        hoursSpent: 1,
        completedAt: now,
        submittedAt: now,
        updatedAt: now,
        status: "submitted",
        images: [],
        statusHistory: [],
      },
    ]);
    expect(await listOrgWorkerCompletionReports(water)).toEqual([]);

    // Valid own report task is allowed and visible
    const validTask = await createProviderTask(water, {
      title: "Fix owned water pipe",
      reportRef: "CS-WATER-OWNED",
      assignedToId: worker.id,
    });
    expect(typeof validTask).not.toBe("string");
    const tasks = await listProviderTasks(water);
    expect(tasks.map((t) => t.reportRef)).toEqual(["CS-WATER-OWNED"]);
  });
});
