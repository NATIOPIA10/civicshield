import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import type { PublicReportView } from "../types";

const { trackFromBackend, feedbackToBackend } = vi.hoisted(() => ({
  trackFromBackend: vi.fn(),
  feedbackToBackend: vi.fn(),
}));

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    isPublicBackendEnabled: () => true,
    trackReportFromBackend: trackFromBackend,
    submitFeedbackToBackend: feedbackToBackend,
  };
});

const report = (overrides: Partial<PublicReportView> = {}): PublicReportView => ({
  id: "CS-2026-5831",
  category: "water",
  status: "under_review",
  description: "A pipe has been leaking beside the school since this morning.",
  area: "School road near the main gate",
  submittedAt: "2026-12-16T08:30:00+03:00",
  lastUpdatedAt: "2026-12-17T09:00:00+03:00",
  statusLabel: "Under review",
  organizationName: null,
  isResolved: false,
  timeline: [
    {
      status: "submitted",
      label: "Received",
      at: "2026-12-16T08:30:00+03:00",
      description: "Your report was received and is waiting for City Administration review.",
    },
    {
      status: "under_review",
      label: "Under review",
      at: "2026-12-17T09:00:00+03:00",
      description: "The City Administration is reviewing your report.",
    },
  ],
  resolution: null,
  resolutionDate: null,
  evidenceUrl: null,
  categoryChanged: false,
  feedbackGiven: false,
  ...overrides,
});

function openTrackingPage() {
  return render(
    <MemoryRouter initialEntries={["/track?id=CS-2026-5831"]}>
      <App />
    </MemoryRouter>,
  );
}

async function enterTrackingCode(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Tracking code"), "ABCD-2345");
  await user.click(screen.getByRole("button", { name: "Track report" }));
}

describe("citizen report tracking", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    trackFromBackend.mockReset();
    feedbackToBackend.mockReset();
  });

  afterEach(() => cleanup());

  it("authenticates through the backend and shows safe status history", async () => {
    trackFromBackend.mockResolvedValue(report());
    const user = userEvent.setup();
    openTrackingPage();

    expect(screen.getByLabelText("Tracking code")).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Show tracking code" }));
    expect(screen.getByLabelText("Tracking code")).toHaveAttribute("type", "text");
    await user.click(screen.getByRole("button", { name: "Hide tracking code" }));
    expect(screen.getByLabelText("Tracking code")).toHaveAttribute("type", "password");
    await user.type(screen.getByLabelText("Tracking code"), "ABCD-2345");
    await user.click(screen.getByRole("button", { name: "Track report" }));

    expect(await screen.findByRole("heading", { name: "Report overview" })).toBeInTheDocument();
    expect(trackFromBackend).toHaveBeenCalledWith("CS-2026-5831", "ABCD-2345");
    expect(screen.getByText("School road near the main gate")).toBeInTheDocument();
    expect(screen.getByText("A pipe has been leaking beside the school since this morning.")).toBeInTheDocument();
    expect(screen.getByText("City Administration review")).toBeInTheDocument();
    expect(screen.getByText("The City Administration is reviewing your report.")).toBeInTheDocument();
    expect(screen.queryByText("ABCD-2345")).not.toBeInTheDocument();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);

    await user.click(screen.getByRole("button", { name: "Refresh progress" }));
    await waitFor(() => expect(trackFromBackend).toHaveBeenCalledTimes(2));
  });

  it("shows assigned institution and approved resolution details with feedback", async () => {
    trackFromBackend.mockResolvedValue(report({
      status: "closed",
      statusLabel: "Resolved",
      organizationName: "Dilla Water Service",
      isResolved: true,
      resolution: "The damaged pipe section was replaced and water service restored.",
      resolutionDate: "2026-12-17T08:00:00+03:00",
      evidenceUrl: "https://storage.example/signed-evidence",
      feedbackGiven: false,
      timeline: [
        {
          status: "closed",
          label: "Resolved",
          at: "2026-12-17T08:00:00+03:00",
          description: "The City Administration approved the resolution.",
        },
      ],
    }));
    feedbackToBackend.mockResolvedValue(true);
    const user = userEvent.setup();
    openTrackingPage();
    await enterTrackingCode(user);

    expect(await screen.findByText("Dilla Water Service")).toBeInTheDocument();
    expect(screen.getByText("The damaged pipe section was replaced and water service restored.")).toBeInTheDocument();
    expect(screen.getByAltText("Approved resolution evidence")).toHaveAttribute("src", "https://storage.example/signed-evidence");
    await user.click(screen.getByRole("radio", { name: "Rating 5" }));
    await user.type(screen.getByLabelText("Comment (optional)"), "The water service is restored.");
    await user.click(screen.getByRole("button", { name: "Send feedback" }));

    expect(feedbackToBackend).toHaveBeenCalledWith("CS-2026-5831", "ABCD-2345", 5, "The water service is restored.");
    expect(await screen.findByText("Feedback received. Thank you.")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Report progress" })).toBeInTheDocument();
  });

  it("shows an indistinguishable not-found message for invalid credentials", async () => {
    trackFromBackend.mockResolvedValue(null);
    const user = userEvent.setup();
    openTrackingPage();
    await enterTrackingCode(user);

    expect(await screen.findByRole("alert")).toHaveTextContent("No report matches that Report ID and tracking code.");
    expect(screen.queryByRole("heading", { name: "Report overview" })).not.toBeInTheDocument();
  });

  it("supports expanding prior activity entries", async () => {
    trackFromBackend.mockResolvedValue(report());
    const user = userEvent.setup();
    openTrackingPage();
    await enterTrackingCode(user);

    const activity = await screen.findByRole("list", { name: "Report activity" });
    const firstActivity = within(activity).getByText("Received").closest("details");
    expect(firstActivity).not.toHaveAttribute("open");
    await user.click(within(firstActivity!).getByText("Received"));
    expect(firstActivity).toHaveAttribute("open");
    expect(within(firstActivity!).getByText(/waiting for City Administration review/)).toBeInTheDocument();
  });
});
