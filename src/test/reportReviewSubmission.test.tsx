import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";

const { submitToBackend } = vi.hoisted(() => ({
  submitToBackend: vi.fn(),
}));

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    isPublicBackendEnabled: () => true,
    submitReportToBackend: submitToBackend,
  };
});

function openReportForm() {
  return render(
    <MemoryRouter initialEntries={["/report"]}>
      <App />
    </MemoryRouter>,
  );
}

async function completeReview(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("radio", { name: /^Water supply/ }));
  await user.type(screen.getByLabelText("Describe what happened"), "A pipe has been leaking beside the school since this morning.");
  await user.click(screen.getByRole("button", { name: "Continue to location" }));
  await user.type(screen.getByLabelText("Location description"), "School road near the main gate");
  await user.click(screen.getByRole("button", { name: "Review report" }));
}

describe("report review submission", () => {
  beforeEach(() => {
    localStorage.clear();
    submitToBackend.mockReset();
  });

  it("shows success and private tracking details only after backend confirmation", async () => {
    submitToBackend.mockResolvedValue({
      reportId: "CS-2026-5831",
      trackingCode: "ABCD-2345",
      submittedAt: "2026-12-17T04:30:00Z",
    });
    const user = userEvent.setup();
    openReportForm();
    await completeReview(user);

    await user.click(screen.getByRole("button", { name: "Submit Report" }));

    expect(await screen.findByRole("heading", { name: "Your report has been submitted" })).toBeInTheDocument();
    expect(screen.getByText("CS-2026-5831")).toBeInTheDocument();
    expect(screen.getByText("ABCD-2345")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Track this report" })).toHaveAttribute("href", "/track?id=CS-2026-5831");
    expect(screen.queryByText(/Preview mode/)).not.toBeInTheDocument();
    expect(submitToBackend).toHaveBeenCalledTimes(1);
    expect(submitToBackend).toHaveBeenCalledWith(expect.objectContaining({
      category: "water",
      description: "A pipe has been leaking beside the school since this morning.",
      area: "School road near the main gate",
    }));
  });

  it("keeps all entered data and allows retry after a backend error", async () => {
    submitToBackend.mockRejectedValue(new Error("network unavailable"));
    const user = userEvent.setup();
    openReportForm();
    await completeReview(user);

    await user.click(screen.getByRole("button", { name: "Submit Report" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your report could not be submitted. Please review the details and try again.",
    );
    expect(screen.queryByText("network unavailable")).not.toBeInTheDocument();
    expect(screen.getByText("A pipe has been leaking beside the school since this morning.")).toBeInTheDocument();
    expect(screen.getByText("School road near the main gate")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit Report" })).toBeEnabled();
    expect(screen.queryByRole("heading", { name: "Your report has been submitted" })).not.toBeInTheDocument();
  });
});
