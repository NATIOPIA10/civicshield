import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ReportDateFilter } from "../types";

type FilterMode = ReportDateFilter["mode"];

const SELECT =
  "min-w-32 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-civic focus:outline-none focus:ring-2 focus:ring-civic/20";

function monthsForLocale(locale: string) {
  return Array.from({ length: 12 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(
      new Date(Date.UTC(2024, index, 1)),
    ),
  );
}

function dillaToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function dateKey(year: number, month: number, day: number) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function dateFromKey(value: string) {
  return new Date(`${value}T12:00:00Z`);
}

function weekDateRange(value: string) {
  const date = dateFromKey(value);
  const weekday = date.getUTCDay();
  const start = new Date(date);
  start.setUTCDate(date.getUTCDate() - ((weekday + 6) % 7));
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  return [start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)] as const;
}

function formatDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeZone: "Africa/Addis_Ababa",
  }).format(dateFromKey(value));
}

function weekRange(value: string, locale: string) {
  const [start, end] = weekDateRange(value);
  return `${formatDate(start, locale)} – ${formatDate(end, locale)}`;
}

export function reportDateFilterLabel(filter: ReportDateFilter, locale = "en") {
  if (filter.mode === "all") return "All Dates";
  if (filter.mode === "year") return String(filter.year);
  if (filter.mode === "month") {
    return `${monthsForLocale(locale)[filter.month - 1]} ${filter.year}`;
  }
  if (filter.mode === "date") return formatDate(filter.date, locale);
  if (filter.mode === "week") return weekRange(filter.weekOf, locale);
  return `${formatDate(filter.startDate, locale)} – ${formatDate(filter.endDate, locale)}`;
}

interface ReportCalendarFilterProps {
  availableYears: number[];
  value: ReportDateFilter;
  onApply: (filter: ReportDateFilter) => void;
}

export function ReportCalendarFilter({
  availableYears,
  value,
  onApply,
}: ReportCalendarFilterProps) {
  const { t, i18n } = useTranslation("staff");
  const months = monthsForLocale(i18n.language);
  const today = dillaToday();
  const defaultYear = availableYears[0] ?? Number(today.slice(0, 4));
  const [mode, setMode] = useState<FilterMode>("all");
  const [year, setYear] = useState(defaultYear);
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [day, setDay] = useState("");
  const [startYear, setStartYear] = useState(defaultYear);
  const [startMonth, setStartMonth] = useState(1);
  const [startDay, setStartDay] = useState("");
  const [endYear, setEndYear] = useState(defaultYear);
  const [endMonth, setEndMonth] = useState(1);
  const [endDay, setEndDay] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!availableYears.length) return;
    if (!availableYears.includes(year)) setYear(availableYears[0]);
    if (!availableYears.includes(startYear)) setStartYear(availableYears[0]);
    if (!availableYears.includes(endYear)) setEndYear(availableYears[0]);
  }, [availableYears, endYear, startYear, year]);

  useEffect(() => {
    setMode(value.mode);
    if (value.mode === "year" || value.mode === "month") {
      setYear(value.year);
      if (value.mode === "month") setMonth(value.month);
    } else if (value.mode === "date" || value.mode === "week") {
      const selectedDate = value.mode === "date" ? value.date : value.weekOf;
      setYear(Number(selectedDate.slice(0, 4)));
      setMonth(Number(selectedDate.slice(5, 7)));
      setDay(String(Number(selectedDate.slice(8, 10))));
    } else if (value.mode === "range") {
      setStartYear(Number(value.startDate.slice(0, 4)));
      setStartMonth(Number(value.startDate.slice(5, 7)));
      setStartDay(String(Number(value.startDate.slice(8, 10))));
      setEndYear(Number(value.endDate.slice(0, 4)));
      setEndMonth(Number(value.endDate.slice(5, 7)));
      setEndDay(String(Number(value.endDate.slice(8, 10))));
    } else {
      setDay("");
      setStartDay("");
      setEndDay("");
    }
  }, [value]);

  const daysInMonth = (selectedYear: number, selectedMonth: number) =>
    new Date(Date.UTC(selectedYear, selectedMonth, 0)).getUTCDate();
  const dateOptions = (selectedYear: number, selectedMonth: number) =>
    Array.from({ length: daysInMonth(selectedYear, selectedMonth) }, (_, index) => index + 1);
  const selectedDate = year && month && day ? dateKey(year, month, Number(day)) : "";
  const rangeStart = startYear && startMonth && startDay
    ? dateKey(startYear, startMonth, Number(startDay))
    : "";
  const rangeEnd = endYear && endMonth && endDay
    ? dateKey(endYear, endMonth, Number(endDay))
    : "";

  const applyFilter = () => {
    setError("");
    if (mode === "all") {
      onApply({ mode: "all" });
    } else if (mode === "year") {
      if (!year) {
        setError(t("Choose a year."));
        return;
      }
      onApply({ mode: "year", year });
    } else if (mode === "month") {
      if (!year || !month) {
        setError(t("Choose a year and month."));
        return;
      }
      onApply({ mode: "month", year, month });
    } else if (mode === "date") {
      if (!selectedDate) {
        setError(t("Choose a year, month, and date."));
        return;
      }
      onApply({ mode: "date", date: selectedDate });
    } else if (mode === "week") {
      if (!selectedDate) {
        setError(t("Choose a year, month, and date within the week."));
        return;
      }
      onApply({ mode: "week", weekOf: selectedDate });
    } else {
      if (!rangeStart || !rangeEnd) {
        setError(t("Choose both a start date and an end date."));
        return;
      }
      if (rangeStart > rangeEnd) {
        setError(t("Start date must be on or before end date."));
        return;
      }
      onApply({ mode: "range", startDate: rangeStart, endDate: rangeEnd });
    }
  };

  const reset = () => {
    setMode("all");
    setDay("");
    setStartDay("");
    setEndDay("");
    setError("");
    onApply({ mode: "all" });
  };

  const renderYear = (
    id: string,
    selectedYear: number,
    onChange: (value: number) => void,
  ) => (
    <select
      id={id}
      aria-label={t("Year")}
      value={selectedYear}
      onChange={(event) => onChange(Number(event.target.value))}
      className={SELECT}
    >
      {availableYears.map((availableYear) => (
        <option key={availableYear} value={availableYear}>{availableYear}</option>
      ))}
    </select>
  );

  const renderMonth = (
    id: string,
    selectedMonth: number,
    onChange: (value: number) => void,
  ) => (
    <select
      id={id}
      aria-label={t("Month")}
      value={selectedMonth}
      onChange={(event) => onChange(Number(event.target.value))}
      className={SELECT}
    >
      {months.map((monthName, index) => (
        <option key={index + 1} value={index + 1}>{monthName}</option>
      ))}
    </select>
  );

  const renderDay = (
    id: string,
    selectedDay: string,
    selectedYear: number,
    selectedMonth: number,
    onChange: (value: string) => void,
    accessibleLabel = t("Date"),
  ) => (
    <select
      id={id}
      aria-label={accessibleLabel}
      value={selectedDay}
      onChange={(event) => onChange(event.target.value)}
      className={SELECT}
    >
      <option value="">{t("Select date")}</option>
      {dateOptions(selectedYear, selectedMonth).map((date) => (
        <option key={date} value={date}>{date}</option>
      ))}
    </select>
  );

  return (
    <section aria-label={t("Report Date Filter")} className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-3">
        <h2 className="text-sm font-bold text-ink">{t("Report Date Filter")}</h2>
        <p className="mt-1 text-xs text-muted" aria-live="polite">
          {t("Date period")}: {t(reportDateFilterLabel(value, i18n.language))}
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="report-period" className="mb-1 block text-xs font-semibold text-muted">{t("Period")}</label>
          <select
            id="report-period"
            value={mode}
            onChange={(event) => {
              setMode(event.target.value as FilterMode);
              setDay("");
              setError("");
            }}
            className={SELECT}
          >
            <option value="all">{t("All Dates")}</option>
            <option value="year">{t("Yearly")}</option>
            <option value="month">{t("Monthly")}</option>
            <option value="week">{t("Weekly")}</option>
            <option value="date">{t("Specific Date")}</option>
            <option value="range">{t("Custom Range")}</option>
          </select>
        </div>

        {(mode === "year" || mode === "month" || mode === "date" || mode === "week") && (
          <div>
            <label htmlFor="report-year" className="mb-1 block text-xs font-semibold text-muted">{t("Year")}</label>
            {renderYear("report-year", year, (nextYear) => {
              setYear(nextYear);
              setDay("");
            })}
          </div>
        )}

        {(mode === "month" || mode === "date" || mode === "week") && (
          <div>
            <label htmlFor="report-month" className="mb-1 block text-xs font-semibold text-muted">{t("Month")}</label>
            {renderMonth("report-month", month, (nextMonth) => {
              setMonth(nextMonth);
              setDay("");
            })}
          </div>
        )}

        {(mode === "date" || mode === "week") && (
          <div>
            <label htmlFor="report-day" className="mb-1 block text-xs font-semibold text-muted">
              {mode === "week" ? t("Date within week") : t("Date")}
            </label>
            {renderDay(
              "report-day",
              day,
              year,
              month,
              setDay,
              mode === "week" ? t("Date within week") : t("Date"),
            )}
          </div>
        )}

        {mode === "range" && (
          <>
            <fieldset className="flex flex-wrap items-end gap-2">
              <legend className="mb-1 text-xs font-semibold text-muted">{t("Start Date")}</legend>
              <div>
                <label htmlFor="range-start-year" className="mb-1 block text-[10px] font-semibold text-muted">{t("Year")}</label>
                {renderYear("range-start-year", startYear, (nextYear) => {
                  setStartYear(nextYear);
                  setStartDay("");
                })}
              </div>
              <div>
                <label htmlFor="range-start-month" className="mb-1 block text-[10px] font-semibold text-muted">{t("Month")}</label>
                {renderMonth("range-start-month", startMonth, (nextMonth) => {
                  setStartMonth(nextMonth);
                  setStartDay("");
                })}
              </div>
              <div>
                <label htmlFor="range-start-day" className="mb-1 block text-[10px] font-semibold text-muted">{t("Date")}</label>
                {renderDay("range-start-day", startDay, startYear, startMonth, setStartDay)}
              </div>
            </fieldset>
            <fieldset className="flex flex-wrap items-end gap-2">
              <legend className="mb-1 text-xs font-semibold text-muted">{t("End Date")}</legend>
              <div>
                <label htmlFor="range-end-year" className="mb-1 block text-[10px] font-semibold text-muted">{t("Year")}</label>
                {renderYear("range-end-year", endYear, (nextYear) => {
                  setEndYear(nextYear);
                  setEndDay("");
                })}
              </div>
              <div>
                <label htmlFor="range-end-month" className="mb-1 block text-[10px] font-semibold text-muted">{t("Month")}</label>
                {renderMonth("range-end-month", endMonth, (nextMonth) => {
                  setEndMonth(nextMonth);
                  setEndDay("");
                })}
              </div>
              <div>
                <label htmlFor="range-end-day" className="mb-1 block text-[10px] font-semibold text-muted">{t("Date")}</label>
                {renderDay("range-end-day", endDay, endYear, endMonth, setEndDay)}
              </div>
            </fieldset>
          </>
        )}

        <button type="button" onClick={applyFilter} className="btn btn-primary btn-sm">
          {t("Apply Filter")}
        </button>
        <button type="button" onClick={reset} className="btn btn-secondary btn-sm">
          {t("Reset")}
        </button>
      </div>
      {error && <p role="alert" className="mt-3 text-sm font-medium text-alert">{error}</p>}
    </section>
  );
}
