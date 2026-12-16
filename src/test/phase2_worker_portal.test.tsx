import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import {
  createProviderTask,
  createProviderWorker,
  staffLoginDetailed,
  submitReport,
} from "../api/client";

vi.mock("../components/ReportMap", () => ({ default: () => <div>Map placeholder</div> }));
vi.mock("../components/SpotMap", () => ({ default: () => <div>Spot map placeholder</div> }));
vi.mock("../worker/components/WorkerTasksMap", () => ({
  WorkerTasksMap: ({ tasks }: { tasks: { id: string; title: string; area: string; lat?: number; lng?: number }[] }) => (
    <div>
      <div>Worker tasks map ({tasks.length})</div>
      {tasks.map((t) => (
        <div key={t.id}>
          <span>{t.title}</span>
          <span>{t.area}</span>
        </div>
      ))}
    </div>
  ),
}));

const renderApp = (initialPath = "/staff") =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <App />
    </MemoryRouter>
  );

async function signInAtStaff(
  user: ReturnType<typeof userEvent.setup>,
  identifier: string,
  password: string
) {
  await user.type(await screen.findByLabelText(/^Username/), identifier);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

async function seedMammeWithTasks() {
  const waterProvider = (await staffLoginDetailed("provider_water", "provider12345")).session!;
  const electricProvider = (await staffLoginDetailed("provider_electric", "provider12345")).session!;

  const mamme = await createProviderWorker(waterProvider, {
    name: "Mamme Bekele",
    username: "mamme",
    password: "worker12345",
    position: "Field Technician",
    phone: "+251911223344",
    email: "mamme@civicshield.local",
  });
  if (!("id" in mamme)) throw new Error("Failed to create worker mamme");

  const otherWorker = await createProviderWorker(electricProvider, {
    name: "Other Tech",
    username: "other_tech",
    password: "worker12345",
    position: "Electrician",
  });
  if (!("id" in otherWorker)) throw new Error("Failed to create other worker");

  const task1 = await createProviderTask(waterProvider, {
    title: "Fix burst pipe at Market Junction",
    description: "Replace 110mm coupling and verify pressure.",
    reportRef: "CS-2026-0001",
    area: "Kebele 02 · Central Market",
    lat: 6.4102,
    lng: 38.3114,
    priority: "urgent",
    dueDate: new Date(Date.now() - 3600 * 1000).toISOString(),
    assignedToId: mamme.id,
  });
  const task2 = await createProviderTask(waterProvider, {
    title: "Inspect Kebele 04 reservoir valve",
    description: "Routine pressure check and valve lubrication.",
    reportRef: "CS-2026-0002",
    priority: "medium",
    dueDate: new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString(),
    assignedToId: mamme.id,
  });
  await createProviderTask(electricProvider, {
    title: "Private electric pole repair",
    assignedToId: otherWorker.id,
  });

  // Same-organization peer worker with their own pinned task (must NEVER appear on mamme's map)
  const sameOrgPeer = await createProviderWorker(waterProvider, {
    name: "Peer Water Tech",
    username: "peer_water",
    password: "worker12345",
    position: "Plumber",
  });
  if (!("id" in sameOrgPeer)) throw new Error("Failed to create same-org peer worker");
  await createProviderTask(waterProvider, {
    title: "Peer-only Kebele 06 pump map",
    area: "Kebele 06 · Hillside",
    lat: 6.4188,
    lng: 38.3222,
    assignedToId: sameOrgPeer.id,
  });

  // Submitted citizen report with its own GPS report map assigned to mamme
  const citizenRep = await submitReport({
    category: "water",
    description: "Main line valve leaking beside Dilla University east gate.",
    area: "University Corridor",
    lat: 6.4125,
    lng: 38.3185,
  });
  const taskFromReport = await createProviderTask(waterProvider, {
    title: `Resolve ${citizenRep.reportId}: University Corridor`,
    reportRef: citizenRep.reportId,
    assignedToId: mamme.id,
  });
  if (typeof taskFromReport === "string") throw new Error("Failed to assign citizen report task");

  if (typeof task1 === "string" || typeof task2 === "string") {
    throw new Error("Failed to assign tasks");
  }
  return { mamme, task1, task2, taskFromReport, citizenReportId: citizenRep.reportId };
}

describe("Phase 2: Worker Portal Integrated with Unified Staff Sign In", () => {
  beforeEach(() => {
    document.documentElement.dataset.theme = "light";
    document.documentElement.style.colorScheme = "light";
  });

  it("keeps public navigation unified on Staff sign in and routes /worker/login to /staff", async () => {
    renderApp("/");
    expect(
      await screen.findByRole("heading", { name: "Reported and solved in Dilla" })
    ).toBeInTheDocument();

    const header = document.querySelector("header")!;
    expect(within(header).getByRole("link", { name: "Sign in / Sign up" })).toHaveAttribute("href", "/staff");
    expect(within(header).queryByRole("link", { name: "Worker portal" })).not.toBeInTheDocument();

    renderApp("/worker/login");
    expect(await screen.findByRole("heading", { name: "Staff sign in" })).toBeInTheDocument();
  });

  it("lets worker mamme sign in at /staff, isolates tasks, and updates progress & checklist", async () => {
    const user = userEvent.setup();
    const { task1, task2, taskFromReport, citizenReportId } = await seedMammeWithTasks();

    renderApp("/staff");
    await signInAtStaff(user, "mamme", "worker12345");

    expect(
      await screen.findByRole("heading", { name: "Welcome, Mamme Bekele" }, { timeout: 4000 })
    ).toBeInTheDocument();
    expect(screen.getAllByText(task1.title).length).toBeGreaterThan(0);
    expect(screen.getAllByText(task2.title).length).toBeGreaterThan(0);
    expect(screen.getAllByText(taskFromReport.title).length).toBeGreaterThan(0);
    expect(screen.queryByText("Private electric pole repair")).not.toBeInTheDocument();
    expect(screen.queryByText("Peer-only Kebele 06 pump map")).not.toBeInTheDocument();
    expect(screen.getByText("Worker tasks map (3)")).toBeInTheDocument();

    const sidebar = screen.getByRole("navigation", { name: "Staff" });
    expect(within(sidebar).getByRole("link", { name: /Assigned tasks/i })).toBeInTheDocument();
    expect(within(sidebar).getByRole("link", { name: /Work map/i })).toBeInTheDocument();
    expect(within(sidebar).getByRole("link", { name: /Submit report/i })).toBeInTheDocument();
    expect(within(sidebar).getByRole("link", { name: /Report history/i })).toBeInTheDocument();
    expect(within(sidebar).getByRole("link", { name: /Notifications/i })).toBeInTheDocument();
    expect(within(sidebar).getByRole("link", { name: /Profile/i })).toBeInTheDocument();
    expect(within(sidebar).queryByRole("link", { name: "Dashboard" })).not.toBeInTheDocument();
    expect(within(sidebar).queryByRole("link", { name: "Organizations" })).not.toBeInTheDocument();
    expect(within(sidebar).queryByRole("link", { name: "Workers" })).not.toBeInTheDocument();

    await user.click(within(sidebar).getByRole("link", { name: /Work map/i }));
    expect(await screen.findByRole("heading", { name: "Assigned Work Map" })).toBeInTheDocument();
    expect(screen.getByText("Worker tasks map (3)")).toBeInTheDocument();
    expect(screen.queryByText("Peer-only Kebele 06 pump map")).not.toBeInTheDocument();
    const goToMapLinks = screen.getAllByRole("link", { name: "Go to map" });
    expect(
      goToMapLinks.some((link) =>
        (link.getAttribute("href") ?? "").includes(
          "https://www.google.com/maps/dir/?api=1&destination=6.410200,38.311400"
        )
      )
    ).toBe(true);
    expect(
      goToMapLinks.some((link) =>
        (link.getAttribute("href") ?? "").includes(
          "https://www.google.com/maps/dir/?api=1&destination=6.412500,38.318500"
        )
      )
    ).toBe(true);

    // Worker opens the task linked to a citizen report and sees the citizen report map + description
    const reportCard = screen
      .getByRole("heading", { name: `Resolve ${citizenReportId}: University Corridor` })
      .closest("li")!;
    await user.click(within(reportCard).getByRole("link", { name: "Open work" }));
    expect(
      await screen.findByText(`Assigned Citizen Report Map · ${citizenReportId}`)
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/Main line valve leaking beside Dilla University east gate/i).length
    ).toBeGreaterThan(0);
    expect(screen.getByText("Spot map placeholder")).toBeInTheDocument();

    await user.click(within(sidebar).getByRole("link", { name: /Assigned tasks/i }));
    expect(await screen.findByRole("heading", { name: "Assigned Tasks" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Overdue/i }));
    expect(screen.getByText(task1.title)).toBeInTheDocument();
    expect(screen.queryByText(task2.title)).not.toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: task1.title }));
    expect(await screen.findByText("Update Progress & Status")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Task Status"), "in_progress");
    await user.click(screen.getByRole("button", { name: "50%" }));
    await user.type(screen.getByLabelText("Field Progress Note"), "Excavated joint and clamped leak.");
    await user.click(screen.getByRole("button", { name: "Save Progress Update" }));

    expect(await screen.findByText("Task progress and field log updated.")).toBeInTheDocument();
    expect(screen.getByText("Excavated joint and clamped leak.")).toBeInTheDocument();

    const firstStep = screen.getByLabelText("Inspect site & verify safety perimeter");
    await user.click(firstStep);
    expect(firstStep).toBeChecked();
  });

  it("lets worker mamme submit a completion report with image preview and track report history", async () => {
    const user = userEvent.setup();
    const { task1 } = await seedMammeWithTasks();

    renderApp("/staff");
    await signInAtStaff(user, "mamme", "worker12345");

    const sidebar = await screen.findByRole("navigation", { name: "Staff" });
    await user.click(within(sidebar).getByRole("link", { name: /Submit report/i }));
    expect(await screen.findByRole("heading", { name: "Submit Completion Report" })).toBeInTheDocument();

    await user.selectOptions(await screen.findByLabelText("Select Assigned Task"), task1.id);
    await user.type(
      screen.getByLabelText(/Work Completion Summary/i),
      "Installed stainless 110mm repair clamp and verified zero leaks."
    );
    await user.type(screen.getByLabelText("Technical Action Taken"), "Shut valve, clamped joint, flushed line");
    await user.type(screen.getByLabelText("Materials & Parts Used"), "110mm stainless clamp");

    const fileInput = document.getElementById("worker-report-images") as HTMLInputElement;
    const mockFile = new File(["png-bytes"], "pipe-repaired.png", { type: "image/png" });
    await user.upload(fileInput, mockFile);

    expect(await screen.findByText("pipe-repaired.png")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Submit Completion Report" }));

    expect(await screen.findByRole("heading", { name: "Report History & Status Tracking" })).toBeInTheDocument();
    expect(screen.getByText(/Installed stainless 110mm repair clamp/i)).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "View report" }));
    expect(await screen.findByText("Review Status Tracker")).toBeInTheDocument();
    expect(screen.getByText("Status History Log")).toBeInTheDocument();
  });

  it("supports worker notifications, profile/password updates, theme toggle, and dashboard overview", async () => {
    const user = userEvent.setup();
    await seedMammeWithTasks();

    renderApp("/staff");
    await signInAtStaff(user, "mamme", "worker12345");
    const sidebar = await screen.findByRole("navigation", { name: "Staff" });

    await user.click(within(sidebar).getByRole("link", { name: /Notifications/i }));
    expect(await screen.findByRole("heading", { name: "Notifications" })).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Mark all read" }));
    expect(screen.queryByRole("button", { name: "Mark all read" })).not.toBeInTheDocument();

    await user.click(within(sidebar).getByRole("link", { name: "Profile" }));
    expect(await screen.findByRole("heading", { name: "Mamme Bekele" })).toBeInTheDocument();

    const header = document.querySelector("header")!;
    await user.click(within(header).getByRole("button", { name: "Switch to dark mode" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("civicshield-theme")).toBe("dark");

    await user.type(screen.getByLabelText("Emergency Contact"), "Abeba (+251911000000)");
    await user.click(screen.getByRole("button", { name: "Save Profile Changes" }));
    expect(await screen.findByText("Worker profile and preferences saved.")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Current Password"), "worker12345");
    await user.type(screen.getByLabelText("New Password (min 8 chars)"), "mammeNewPass8");
    await user.type(screen.getByLabelText("Confirm New Password"), "mammeNewPass8");
    await user.click(screen.getByRole("button", { name: "Change Password" }));
    expect(await screen.findByText("Password updated successfully.")).toBeInTheDocument();
  });

  it("offers optional citizen sign up under Sign in / Sign up while keeping /report and /track open without an account", async () => {
    const user = userEvent.setup();
    renderApp("/staff");

    // Citizens see direct no-account options right on Sign in / Sign up
    expect(screen.getByText("No account needed for citizens")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Sign up" }));
    expect(
      await screen.findByRole("heading", { name: "Sign up" })
    ).toBeInTheDocument();

    // Prevent registering over reserved staff usernames
    await user.type(screen.getByLabelText("Full name"), "Selam Tadesse");
    await user.type(screen.getByLabelText("Username"), "admin");
    await user.type(screen.getByLabelText("Password (min 6 chars)"), "citizen123");
    await user.type(screen.getByLabelText("Confirm password"), "citizen123");
    await user.click(screen.getByRole("button", { name: "Sign up" }));
    expect(await screen.findByText(/already taken/i)).toBeInTheDocument();

    // Register new optional citizen account
    const usernameInput = screen.getByLabelText("Username");
    await user.clear(usernameInput);
    await user.type(usernameInput, "selam_dilla");
    await user.click(screen.getByRole("button", { name: "Sign up" }));

    expect(
      await screen.findByRole("heading", { name: "Welcome, Selam Tadesse" })
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(
      await screen.findByRole("heading", { name: "Reported and solved in Dilla" })
    ).toBeInTheDocument();
  });
});
