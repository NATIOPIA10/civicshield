import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ReportCalendarFilter } from "../components/ReportCalendarFilter";
import type { ReportDateFilter } from "../types";

function renderDateFilter(onApply = vi.fn<(filter: ReportDateFilter) => void>()) {
  render(
    <ReportCalendarFilter
      availableYears={[2026, 2025, 2024]}
      value={{ mode: "all" }}
      onApply={onApply}
    />,
  );
  return onApply;
}

describe("ReportCalendarFilter", () => {
  it("applies a year and month selected from the dropdowns", async () => {
    const user = userEvent.setup();
    const onApply = renderDateFilter();
    await user.selectOptions(screen.getByLabelText("Period"), "month");
    await user.selectOptions(screen.getByLabelText("Year"), "2025");
    await user.selectOptions(screen.getByLabelText("Month"), "3");
    await user.click(screen.getByRole("button", { name: "Apply Filter" }));
    expect(onApply).toHaveBeenCalledWith({ mode: "month", year: 2025, month: 3 });
  });

  it("offers leap day for leap years and filters a specific date", async () => {
    const user = userEvent.setup();
    const onApply = renderDateFilter();
    await user.selectOptions(screen.getByLabelText("Period"), "date");
    await user.selectOptions(screen.getByLabelText("Year"), "2024");
    await user.selectOptions(screen.getByLabelText("Month"), "2");
    expect(screen.getByRole("option", { name: "29" })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Date"), "29");
    await user.click(screen.getByRole("button", { name: "Apply Filter" }));
    expect(onApply).toHaveBeenCalledWith({ mode: "date", date: "2024-02-29" });
  });

  it("updates available dates when the selected month changes", async () => {
    const user = userEvent.setup();
    renderDateFilter();
    await user.selectOptions(screen.getByLabelText("Period"), "date");
    await user.selectOptions(screen.getByLabelText("Year"), "2025");
    await user.selectOptions(screen.getByLabelText("Month"), "3");
    expect(screen.getByRole("option", { name: "31" })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Month"), "2");
    expect(screen.queryByRole("option", { name: "29" })).not.toBeInTheDocument();
  });

  it("applies a week using the selected date", async () => {
    const user = userEvent.setup();
    const onApply = renderDateFilter();
    await user.selectOptions(screen.getByLabelText("Period"), "week");
    await user.selectOptions(screen.getByLabelText("Year"), "2025");
    await user.selectOptions(screen.getByLabelText("Month"), "3");
    await user.selectOptions(screen.getByLabelText("Date within week"), "16");
    await user.click(screen.getByRole("button", { name: "Apply Filter" }));
    expect(onApply).toHaveBeenCalledWith({ mode: "week", weekOf: "2025-03-16" });
  });

  it("requires both dates and applies a custom dropdown range", async () => {
    const user = userEvent.setup();
    const onApply = renderDateFilter();
    await user.selectOptions(screen.getByLabelText("Period"), "range");
    await user.click(screen.getByRole("button", { name: "Apply Filter" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose both a start date and an end date.");
    expect(onApply).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText("Year", { selector: "#range-start-year" }), "2025");
    await user.selectOptions(screen.getByLabelText("Month", { selector: "#range-start-month" }), "3");
    await user.selectOptions(screen.getByLabelText("Date", { selector: "#range-start-day" }), "15");
    await user.selectOptions(screen.getByLabelText("Year", { selector: "#range-end-year" }), "2025");
    await user.selectOptions(screen.getByLabelText("Month", { selector: "#range-end-month" }), "3");
    await user.selectOptions(screen.getByLabelText("Date", { selector: "#range-end-day" }), "20");
    await user.click(screen.getByRole("button", { name: "Apply Filter" }));
    expect(onApply).toHaveBeenCalledWith({
      mode: "range",
      startDate: "2025-03-15",
      endDate: "2025-03-20",
    });
  });

  it("resets the applied date filter to all dates", async () => {
    const user = userEvent.setup();
    const onApply = renderDateFilter();
    await user.selectOptions(screen.getByLabelText("Period"), "year");
    await user.selectOptions(screen.getByLabelText("Year"), "2025");
    await user.click(screen.getByRole("button", { name: "Apply Filter" }));
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(onApply).toHaveBeenLastCalledWith({ mode: "all" });
  });
});
