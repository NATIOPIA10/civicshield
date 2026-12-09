import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { createProviderWorker, staffLoginDetailed } from "../api/client";

vi.mock("../components/ReportMap", () => ({ default: () => <div>Map placeholder</div> }));
vi.mock("../components/SpotMap", () => ({ default: () => <div>Spot map placeholder</div> }));
vi.mock("../components/LocationPicker", () => ({
  default: () => <div>Location picker placeholder</div>,
}));

const renderApp = (initialPath = "/staff") =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <App />
    </MemoryRouter>
  );

async function signIn(
  user: ReturnType<typeof userEvent.setup>,
  identifier: string,
  password: string
) {
  await user.type(await screen.findByLabelText(/^Username/), identifier);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("Phase 2: Service Provider Full Workflow (Assign, Review Worker Report, Submit to Admin, Profile & Notifications)", () => {
  beforeEach(() => {
    document.documentElement.dataset.theme = "light";
    document.documentElement.style.colorScheme = "light";
  });

  it("lets a provider assign citizen report to worker mamme, review worker report, and submit resolution to admin", async () => {
    const user = userEvent.setup();

    // Seed worker mamme under Water utility
    const waterSession = (await staffLoginDetailed("provider_water", "provider12345")).session!;
    await createProviderWorker(waterSession, {
      name: "Mamme Bekele",
      username: "mamme",
      password: "worker12345",
      position: "Field Plumber",
    });

    // 1. Provider signs in and assigns CS-2026-0001 to mamme from report detail
    const view1 = renderApp("/staff");
    await signIn(user, "provider_water", "provider12345");
    await user.click(await screen.findByRole("link", { name: "CS-2026-0001" }));
    expect(await screen.findByText("Assign to field worker")).toBeInTheDocument();

    await user.selectOptions(await screen.findByLabelText("Priority"), "urgent");
    await user.type(screen.getByLabelText(/Worker instructions/i), "Clamp pipe near market");
    await user.click(screen.getByRole("button", { name: "Assign to worker" }));
    expect(await screen.findByText(/Assigned task to Mamme Bekele/i)).toBeInTheDocument();

    // Sign out provider
    await user.click(
      within(screen.getByRole("navigation", { name: "Staff" })).getByRole("button", {
        name: "Sign out",
      })
    );

    // 2. Worker mamme signs in and submits a completion report with photo evidence
    await signIn(user, "mamme", "worker12345");
    const workerNav = await screen.findByRole("navigation", { name: "Staff" });
    await user.click(within(workerNav).getByRole("link", { name: /Submit report/i }));
    const taskSelect = await screen.findByLabelText("Select Assigned Task");
    await user.selectOptions(taskSelect, "Resolve CS-2026-0001: Dilla, near the main market");
    await user.type(
      screen.getByLabelText(/Work Completion Summary/i),
      "Installed 110mm stainless repair clamp and tested line pressure."
    );
    await user.type(screen.getByLabelText("Technical Action Taken"), "Clamped pipe joint");

    const fileInput = document.getElementById("worker-report-images") as HTMLInputElement;
    await user.upload(fileInput, new File(["png"], "valve-done.png", { type: "image/png" }));
    expect(await screen.findByText("valve-done.png")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Submit Completion Report" }));
    expect(await screen.findByRole("heading", { name: "Report History & Status Tracking" })).toBeInTheDocument();

    // Sign out worker
    await user.click(
      within(screen.getByRole("navigation", { name: "Staff" })).getByRole("button", {
        name: "Sign out",
      })
    );

    // 3. Electric provider CANNOT see Water worker's completion report (org isolation)
    await signIn(user, "provider_electric", "provider12345");
    const elecNav = await screen.findByRole("navigation", { name: "Staff" });
    await user.click(within(elecNav).getByRole("link", { name: "Worker reports" }));
    expect(await screen.findByText("No worker completion reports found.")).toBeInTheDocument();
    await user.click(
      within(screen.getByRole("navigation", { name: "Staff" })).getByRole("button", {
        name: "Sign out",
      })
    );
    view1.unmount();

    // 4. Water provider reviews mamme's completion report, approves it, and submits resolution to Admin
    renderApp("/staff");
    await signIn(user, "provider_water", "provider12345");
    const providerNav = await screen.findByRole("navigation", { name: "Staff" });

    // Check Overview + Set Shift & Kebele + Duty Status
    await user.click(within(providerNav).getByRole("link", { name: "Overview" }));
    expect(await screen.findByRole("heading", { name: /Provider Overview/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Set shift & kebele" }));
    const shiftInput = await screen.findByLabelText("Assigned shift");
    await user.clear(shiftInput);
    await user.type(shiftInput, "Morning (06:00 – 14:00)");
    const kebeleInput = screen.getByLabelText("Assigned Place / Kebele");
    await user.clear(kebeleInput);
    await user.type(kebeleInput, "Kebele 02 · Central Market");
    await user.click(screen.getByRole("button", { name: "Save schedule" }));
    expect(await screen.findByText(/Morning \(06:00 – 14:00\)/i)).toBeInTheDocument();
    expect(screen.getByText("Kebele 02 · Central Market")).toBeInTheDocument();

    // Open Worker reports -> Review & Action
    await user.click(within(providerNav).getByRole("link", { name: "Worker reports" }));
    expect(await screen.findByText(/Installed 110mm stainless repair clamp/i)).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Review & Action" }));

    expect(await screen.findByText("Provider Review")).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Reviewer note/i), "Verified photo evidence.");
    await user.click(screen.getByRole("button", { name: "Approve worker report" }));
    expect(await screen.findByText(/Worker completion report approved/i)).toBeInTheDocument();

    // Submit approved report to City Administrator
    await user.click(screen.getByRole("button", { name: "Submit resolution to admin" }));
    expect(
      await screen.findByText(/Resolution for CS-2026-0001 submitted to the City Administrator/i)
    ).toBeInTheDocument();
  });

  it("supports provider task assignments, notifications, profile updates, theme switch, and password change", async () => {
    const user = userEvent.setup();
    const waterSession = (await staffLoginDetailed("provider_water", "provider12345")).session!;
    await createProviderWorker(waterSession, {
      name: "Mamme Bekele",
      username: "mamme",
      password: "worker12345",
      position: "Field Plumber",
    });

    renderApp("/staff");
    await signIn(user, "provider_water", "provider12345");
    const sidebar = await screen.findByRole("navigation", { name: "Staff" });

    // Task assignments page with citizen-report auto-fill
    await user.click(within(sidebar).getByRole("link", { name: "Task assignments" }));
    expect(
      await screen.findByRole("heading", { name: "Task Assignments & Dispatch" })
    ).toBeInTheDocument();
    await user.selectOptions(
      await screen.findByLabelText(/Citizen Report \(auto-fills/i),
      "CS-2026-0001"
    );
    expect(screen.getByLabelText("Task title")).toHaveValue(
      "Resolve CS-2026-0001: Dilla, near the main market"
    );
    expect(screen.getByLabelText("Place / Kebele")).toHaveValue("Dilla, near the main market");
    await user.click(screen.getByRole("button", { name: "Assign task to worker" }));
    expect(
      await screen.findByText(/Assigned "Resolve CS-2026-0001: Dilla, near the main market" to Mamme Bekele/i)
    ).toBeInTheDocument();

    // Submit to admin page
    await user.click(within(sidebar).getByRole("link", { name: "Submit to admin" }));
    expect(
      await screen.findByRole("heading", { name: "Provider Reports to City Administrator" })
    ).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "CS-2026-0001" })).toBeInTheDocument();

    // Notifications page
    await user.click(within(sidebar).getByRole("link", { name: "Notifications" }));
    expect(await screen.findByRole("heading", { name: "Provider Notifications" })).toBeInTheDocument();
    const markAll = screen.queryByRole("button", { name: "Mark all read" });
    if (markAll) {
      await user.click(markAll);
      await waitFor(() =>
        expect(screen.queryByRole("button", { name: "Mark all read" })).not.toBeInTheDocument()
      );
    }

    // Profile & Theme Toggle
    await user.click(within(sidebar).getByRole("link", { name: "Profile" }));
    expect(await screen.findByText("Contact Details & Preferences")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reviewing" }));
    expect(screen.getByText("Reviewing Reports")).toBeInTheDocument();

    const header = document.querySelector("header")!;
    await user.click(within(header).getByRole("button", { name: "Switch to dark mode" }));
    expect(document.documentElement.dataset.theme).toBe("dark");

    const phone = screen.getByLabelText("Phone Number");
    await user.clear(phone);
    await user.type(phone, "+251 911 55 66 77");
    await user.click(screen.getByRole("button", { name: "Save Profile Changes" }));
    expect(await screen.findByText("Provider profile and preferences saved.")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Current Password"), "provider12345");
    await user.type(screen.getByLabelText("New Password (min 8 chars)"), "providerNew88");
    await user.type(screen.getByLabelText("Confirm New Password"), "providerNew88");
    await user.click(screen.getByRole("button", { name: "Change Password" }));
    expect(await screen.findByText("Password updated successfully.")).toBeInTheDocument();
  });

  it("lets the city administrator open Admin Profile, update details, and change password", async () => {
    const user = userEvent.setup();
    renderApp("/staff");

    await signIn(user, "admin", "admin12345");
    const sidebar = await screen.findByRole("navigation", { name: "Staff" });
    await user.click(within(sidebar).getByRole("link", { name: "Profile" }));

    expect(await screen.findByRole("heading", { name: "Administrator Profile" })).toBeInTheDocument();
    expect(screen.getByText("City Administrator")).toBeInTheDocument();

    const phone = screen.getByLabelText("Phone Number");
    await user.clear(phone);
    await user.type(phone, "+251 46 331 0011");
    await user.click(screen.getByRole("button", { name: "Save Profile Changes" }));
    expect(await screen.findByText("Administrator profile and preferences saved.")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Current Password"), "admin12345");
    await user.type(screen.getByLabelText("New Password (min 8 chars)"), "adminNew99");
    await user.type(screen.getByLabelText("Confirm New Password"), "adminNew99");
    await user.click(screen.getByRole("button", { name: "Change Password" }));
    expect(await screen.findByText("Password updated successfully.")).toBeInTheDocument();
  });
});
