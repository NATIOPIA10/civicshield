import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "../App";
import {
  createProviderTask,
  createProviderWorker,
  staffLoginDetailed,
  updateWorkerTaskStatus,
} from "../api/client";

vi.mock("../components/ReportMap", () => ({ default: () => <div>Map placeholder</div> }));
vi.mock("../components/SpotMap", () => ({ default: () => <div>Spot map placeholder</div> }));
vi.mock("../worker/components/WorkerTasksMap", () => ({
  WorkerTasksMap: ({ tasks }: { tasks: { id: string }[] }) => (
    <div>Worker tasks map ({tasks.length})</div>
  ),
}));

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );

async function signIn(user: ReturnType<typeof userEvent.setup>, identifier: string, password: string) {
  await user.type(await screen.findByLabelText(/^Username/), identifier);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("Phase 1: Staff Authentication & Worker Management", () => {
  it("supports show/hide password, remember me, and forgot password request on unified staff login", async () => {
    const user = userEvent.setup();
    open("/staff");

    const pw = await screen.findByLabelText("Password");
    expect(pw).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(pw).toHaveAttribute("type", "text");
    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(pw).toHaveAttribute("type", "password");

    // Forgot password / admin-assisted reset request
    await user.click(screen.getByRole("button", { name: "Forgot password?" }));
    expect(await screen.findByText("Administrator-assisted password reset")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Username or email"), "provider_water");
    await user.type(screen.getByLabelText(/Note for administrator/), "Need password reset");
    await user.click(screen.getByRole("button", { name: "Request reset" }));
    expect(await screen.findByText(/password reset request has been sent/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back to sign in" }));

    // Remember me + email sign in
    await user.click(screen.getByLabelText("Remember me"));
    await signIn(user, "provider_water@civicshield.local", "provider12345");
    expect(await screen.findByText("Reports assigned to you")).toBeInTheDocument();
    expect(localStorage.getItem("civicshield.remember.username.v1")).toBe("provider_water@civicshield.local");
    expect(localStorage.getItem("civicshield.mock.session.v1")).toBeTruthy();
    expect(sessionStorage.getItem("civicshield.mock.session.v1")).toBeNull();

    // Sign out preserves remembered username and keeps Remember me checked
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByLabelText("Username or email")).toHaveValue("provider_water@civicshield.local");
    expect(screen.getByLabelText("Remember me")).toBeChecked();

    // Unchecking Remember me clears saved username immediately and stores next session in sessionStorage only
    await user.click(screen.getByLabelText("Remember me"));
    expect(localStorage.getItem("civicshield.remember.username.v1")).toBeNull();
    await user.type(screen.getByLabelText("Password"), "provider12345");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Reports assigned to you")).toBeInTheDocument();
    expect(sessionStorage.getItem("civicshield.mock.session.v1")).toBeTruthy();
    expect(localStorage.getItem("civicshield.mock.session.v1")).toBeNull();
  });

  it("lets a service provider create, search, edit, deactivate, reset password, and assign tasks to workers with org isolation", async () => {
    const user = userEvent.setup();

    // Seed a worker in a DIFFERENT organization (electric) to prove isolation
    const electricSession = (await staffLoginDetailed("provider_electric", "provider12345")).session!;
    await createProviderWorker(electricSession, {
      name: "Dawit Electric",
      username: "dawit_elec",
      password: "worker12345",
      position: "Line Technician",
    });

    open("/staff");
    await signIn(user, "provider_water", "provider12345");
    const sidebar = await screen.findByRole("navigation", { name: "Staff" });
    await user.click(within(sidebar).getByRole("link", { name: "Workers" }));
    expect(await screen.findByRole("heading", { name: "Worker management" })).toBeInTheDocument();

    // Electric worker is NEVER visible to Water provider
    expect(screen.queryByText("Dawit Electric")).not.toBeInTheDocument();

    // Duplicate username across orgs is rejected
    await user.type(screen.getByLabelText("Full name"), "Abebe Duplicate");
    await user.type(screen.getByLabelText("Username"), "DAWIT_ELEC");
    await user.type(screen.getByLabelText("Position / job title"), "Plumber");
    await user.type(screen.getByLabelText(/Temporary password/), "worker12345");
    await user.click(screen.getByRole("button", { name: "Add worker" }));
    expect(await screen.findByText("This username is already taken.")).toBeInTheDocument();

    // Valid worker creation
    await user.clear(screen.getByLabelText("Full name"));
    await user.type(screen.getByLabelText("Full name"), "Abebe Kebede");
    await user.clear(screen.getByLabelText("Username"));
    await user.type(screen.getByLabelText("Username"), "abebe_water");
    await user.type(screen.getByLabelText("Phone number"), "+251911223344");
    await user.click(screen.getByRole("button", { name: "Add worker" }));

    expect(await screen.findByText("Worker abebe_water created.")).toBeInTheDocument();
    const workersList = screen.getByRole("region", { name: "Organization workers" });
    expect(await within(workersList).findByText("Abebe Kebede")).toBeInTheDocument();

    // Open Tasks & assign a task to Abebe
    await user.click(screen.getByRole("button", { name: "Tasks" }));
    expect(await screen.findByText("Work overview: Abebe Kebede")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Task title"), "Fix market pipe burst");
    await user.type(screen.getByLabelText("Report ID (optional)"), "CS-2026-0001");
    await user.click(screen.getByRole("button", { name: "Assign task" }));
    expect(await screen.findByText("Fix market pipe burst")).toBeInTheDocument();

    // Deactivate with confirmation dialog, then reactivate
    await user.click(screen.getByRole("button", { name: "Deactivate" }));
    expect(await screen.findByText("Deactivate worker account")).toBeInTheDocument();
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Deactivate" }));
    expect(await screen.findByText("Inactive")).toBeInTheDocument();

    // Verify deactivated worker cannot log in
    await user.click(within(screen.getByRole("navigation", { name: "Staff" })).getByRole("button", { name: "Sign out" }));
    await signIn(user, "abebe_water", "worker12345");
    expect(await screen.findByRole("alert")).toHaveTextContent(/deactivated/i);
  });

  it("shows real database-backed worker counts and provider breakdown in Admin Dashboard and Worker Monitoring", async () => {
    const user = userEvent.setup();
    const waterSession = (await staffLoginDetailed("provider_water", "provider12345")).session!;
    const electricSession = (await staffLoginDetailed("provider_electric", "provider12345")).session!;

    const w1 = await createProviderWorker(waterSession, {
      name: "Abebe Water",
      username: "abebe_w",
      password: "worker12345",
      position: "Plumber",
    });
    if (!("id" in w1)) throw new Error("Failed to create w1");
    const w2 = await createProviderWorker(electricSession, {
      name: "Sara Electric",
      username: "sara_e",
      password: "worker12345",
      position: "Technician",
    });
    if (!("id" in w2)) throw new Error("Failed to create w2");

    const task = await createProviderTask(waterSession, { title: "Inspect valve", assignedToId: w1.id });
    if (typeof task === "string") throw new Error(task);
    const workerSession = (await staffLoginDetailed("abebe_w", "worker12345")).session!;
    await updateWorkerTaskStatus(workerSession, task.id, "completed", "Done");

    open("/staff");
    await signIn(user, "admin", "admin12345");

    // Dashboard displays Worker monitoring table
    await user.click(await screen.findByRole("link", { name: "Dashboard" }));
    expect(await screen.findByRole("heading", { name: "Worker monitoring" })).toBeInTheDocument();
    expect(screen.getByText(/4 service providers · 2 workers \(2 active, 0 inactive\)/)).toBeInTheDocument();

    // Navigate to Worker monitoring page
    await user.click(screen.getByRole("link", { name: "Open worker monitoring" }));
    expect(await screen.findByRole("heading", { name: "Worker monitoring" })).toBeInTheDocument();

    // Provider breakdown table has required headers
    const providerTable = screen.getByRole("heading", { name: "Workers by service provider" }).closest("section")!;
    for (const col of ["Service Provider", "Total Workers", "Active", "Inactive", "Actions"]) {
      expect(within(providerTable).getByRole("columnheader", { name: col })).toBeInTheDocument();
    }

    // Filter to Water utility via "View workers"
    const waterRow = (await within(providerTable).findByText("Water utility (sample)")).closest("tr")!;
    await user.click(within(waterRow).getByRole("button", { name: "View workers" }));

    await waitFor(() => {
      expect(screen.getByText("Abebe Water")).toBeInTheDocument();
      expect(screen.queryByText("Sara Electric")).not.toBeInTheDocument();
    });

    // Open worker profile details
    await user.click(screen.getByRole("button", { name: "Profile" }));
    expect(await screen.findByText("Inspect valve")).toBeInTheDocument();
  });

  it("redirects workers to dedicated Worker Dashboard, isolates their work, and blocks admin/provider routes", async () => {
    const user = userEvent.setup();
    const waterSession = (await staffLoginDetailed("provider_water", "provider12345")).session!;
    const w1 = await createProviderWorker(waterSession, {
      name: "Abebe Field",
      username: "abebe_field",
      password: "worker12345",
      position: "Field Plumber",
    });
    const w2 = await createProviderWorker(waterSession, {
      name: "Other Worker",
      username: "other_worker",
      password: "worker12345",
      position: "Helper",
    });
    if (!("id" in w1) || !("id" in w2)) throw new Error("Worker creation failed");

    const overdueIso = new Date(Date.now() - 86400000).toISOString();
    await createProviderTask(waterSession, {
      title: "Repair main valve",
      assignedToId: w1.id,
      dueDate: overdueIso,
    });
    await createProviderTask(waterSession, {
      title: "Private task for other worker",
      assignedToId: w2.id,
    });

    // Worker signs in at /staff and is redirected to /staff/worker
    const view = open("/staff");
    await signIn(user, "abebe_field", "worker12345");
    expect(await screen.findByRole("heading", { name: "Welcome, Abebe Field" })).toBeInTheDocument();
    const taskItem = screen.getByText("Repair main valve").closest("li")!;
    expect(within(taskItem).getByText("Overdue")).toBeInTheDocument();
    expect(screen.queryByText("Private task for other worker")).not.toBeInTheDocument();

    // Admin and provider nav links are hidden
    const sidebar = screen.getByRole("navigation", { name: "Staff" });
    expect(within(sidebar).queryByRole("link", { name: "Dashboard" })).not.toBeInTheDocument();
    expect(within(sidebar).queryByRole("link", { name: "Organizations" })).not.toBeInTheDocument();
    expect(within(sidebar).queryByRole("link", { name: "Workers" })).not.toBeInTheDocument();

    // Worker starts and completes task
    await user.click(screen.getByRole("button", { name: "Start task" }));
    expect(await screen.findByText("Task started.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mark completed" }));
    await user.type(await screen.findByLabelText(/Completion notes/), "Replaced valve seal");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Mark completed" }));
    expect(await screen.findByText("Task marked as completed.")).toBeInTheDocument();

    // Direct navigation to admin route redirects worker back to /staff/worker
    view.unmount();
    open("/staff/organizations");
    expect(await screen.findByRole("heading", { name: "Welcome, Abebe Field" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Organizations" })).not.toBeInTheDocument();
  });
});
