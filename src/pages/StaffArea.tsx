import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getSession, listManagedStaffReports } from "../api/client";
import { CATEGORY_ICON, Icon, type IconName } from "../components/icons";
import { ReportCalendarFilter, reportDateFilterLabel } from "../components/ReportCalendarFilter";
import ReportMap from "../components/ReportMap";
import { Alert, EmptyState, PageHeader } from "../components/ui";
import { CATEGORIES, CategoryId, ReportDateFilter, STATUS_LABEL, Status } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useOrganizations } from "../useOrganizations";
import { useTranslation } from "react-i18next";

interface Filter {
  key: string;
  label: string;
  hint: string;
  statuses: Status[] | null;
  icon: IconName;
}

const ADMIN_FILTERS: Filter[] = [
  { key: "all", label: "All reports", hint: "Everything in your city", statuses: null, icon: "clipboard" },
  { key: "new", label: "To review", hint: "New reports not yet reviewed", statuses: ["submitted"], icon: "eye" },
  { key: "assign", label: "Ready to assign", hint: "Reviewed and awaiting an institution", statuses: ["under_review"], icon: "building" },
  { key: "approve", label: "Awaiting approval", hint: "Provider submitted a resolution", statuses: ["resolution_submitted"], icon: "checkCircle" },
  { key: "closed", label: "Closed", hint: "Resolved or administratively closed", statuses: ["closed", "incomplete", "duplicate"], icon: "check" },
];

const PROVIDER_FILTERS: Filter[] = [
  { key: "all", label: "All assigned", hint: "Everything assigned to your institution", statuses: null, icon: "clipboard" },
  { key: "start", label: "To start", hint: "Assigned and awaiting work", statuses: ["assigned"], icon: "clock" },
  { key: "doing", label: "In progress", hint: "Being worked on or returned", statuses: ["in_progress", "returned"], icon: "briefcase" },
  { key: "wait", label: "Waiting for approval", hint: "Resolution submitted for review", statuses: ["resolution_submitted"], icon: "checkCircle" },
  { key: "closed", label: "Closed", hint: "Finished reports", statuses: ["closed"], icon: "check" },
];

const STATUSES: Status[] = [
  "submitted",
  "under_review",
  "incomplete",
  "duplicate",
  "assigned",
  "in_progress",
  "resolution_submitted",
  "returned",
  "closed",
];

const sel = "rounded-xl border border-line bg-surface px-3 py-2 text-sm focus:border-civic";

function sumStatuses(counts: Partial<Record<Status, number>>, statuses: Status[]) {
  return statuses.reduce((total, status) => total + (counts[status] ?? 0), 0);
}

function formatDillaDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { timeZone: "Africa/Addis_Ababa" }).format(new Date(value));
}

export default function StaffReports() {
  const { t, i18n } = useTranslation("staff");
  usePageTitle(t("Report Management"));
  const [session] = useState(getSession);
  const [searchParams] = useSearchParams();
  const searchFromUrl = (searchParams.get("q") ?? "").trim();
  const filterFromUrl = searchParams.get("filter") ?? "all";
  const [result, setResult] = useState<Awaited<ReturnType<typeof listManagedStaffReports>> | null>(null);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState(searchFromUrl);
  const [debouncedSearch, setDebouncedSearch] = useState(searchFromUrl);
  const [filterKey, setFilterKey] = useState(filterFromUrl);
  const [category, setCategory] = useState<CategoryId | "all">("all");
  const [organization, setOrganization] = useState("all");
  const [location, setLocation] = useState("");
  const [dateFilter, setDateFilter] = useState<ReportDateFilter>({ mode: "all" });
  const [advancedStatus, setAdvancedStatus] = useState<Status | "all">("all");
  const [resolutionStatus, setResolutionStatus] = useState<"all" | "resolved" | "unresolved">("all");
  const [ordering, setOrdering] = useState("-submitted_at");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<"list" | "map">("list");
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const { orgs, orgName, loaded: organizationsLoaded } = useOrganizations();

  const admin = session?.role === "admin";
  const filters = admin ? ADMIN_FILTERS : PROVIDER_FILTERS;
  const active = filters.find((filter) => filter.key === filterKey) ?? filters[0];
  const requestedStatuses = useMemo(() => {
    const statuses = active.statuses ? [...active.statuses] : [];
    if (advancedStatus !== "all") statuses.push(advancedStatus);
    return [...new Set(statuses)];
  }, [active, advancedStatus]);

  useEffect(() => {
    setSearch(searchFromUrl);
    setDebouncedSearch(searchFromUrl);
    setPage(1);
  }, [searchFromUrl]);

  useEffect(() => {
    setFilterKey(filterFromUrl);
    setPage(1);
  }, [filterFromUrl]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!session || session.role === "worker" || (session.role === "admin" && !organizationsLoaded)) return;
    let current = true;
    setLoading(true);
    setLoadError("");
    listManagedStaffReports(session, {
      datePreset: dateFilter.mode === "all" ? "all" : undefined,
      weekOf: dateFilter.mode === "week" ? dateFilter.weekOf : undefined,
      year: dateFilter.mode === "year" || dateFilter.mode === "month"
        ? dateFilter.year
        : dateFilter.mode === "date"
          ? Number(dateFilter.date.slice(0, 4))
          : undefined,
      month: dateFilter.mode === "month"
        ? dateFilter.month
        : dateFilter.mode === "date"
          ? Number(dateFilter.date.slice(5, 7))
          : undefined,
      day: dateFilter.mode === "date" ? Number(dateFilter.date.slice(8, 10)) : undefined,
      startDate: dateFilter.mode === "range" ? dateFilter.startDate : undefined,
      endDate: dateFilter.mode === "range" ? dateFilter.endDate : undefined,
      search: debouncedSearch,
      statuses: requestedStatuses,
      category,
      institution: admin && organization !== "all" ? organization : undefined,
      location,
      resolutionStatus: resolutionStatus === "all" ? "" : resolutionStatus,
      ordering,
      page,
    }).then((data) => {
      if (current) setResult(data);
    }).catch((error: unknown) => {
      if (current) setLoadError(error instanceof Error ? error.message : "Could not load reports.");
    }).finally(() => {
      if (current) setLoading(false);
    });

    return () => {
      current = false;
    };
  }, [
    session,
    dateFilter,
    debouncedSearch,
    requestedStatuses,
    category,
    admin,
    organization,
    location,
    resolutionStatus,
    ordering,
    page,
    reloadKey,
    organizationsLoaded,
  ]);

  if (!session) return null;
  if (session.role === "worker") {
    return (
      <p>
        {t("Workers use the dedicated Worker Dashboard.")}{" "}
        <Link className="link" to="/staff/worker">
          {t("Go to my dashboard")}
        </Link>
      </p>
    );
  }
  const admin = session.role === "admin";
  const filters = admin ? ADMIN_FILTERS : PROVIDER_FILTERS;
  const active = filters.find((f) => f.key === filterKey) ?? filters[0];
  const countOf = (f: Filter) => (reports ?? []).filter((r) => !f.statuses || f.statuses.includes(r.status)).length;
  const matches = (r: Report) =>
    !q ||
    [r.id, r.area, r.description, CATEGORIES.find((c) => c.id === r.category)?.label ?? ""].some((v) => v.toLowerCase().includes(q.toLowerCase()));
  const rows = (reports ?? []).filter(
    (r) =>
      (!active.statuses || active.statuses.includes(r.status)) &&
      (!admin || category === "all" || r.category === category) &&
      (!admin || org === "all" || r.orgId === org) &&
      matches(r)
  );
  const filtering = admin && (category !== "all" || org !== "all");
  const orgIndex = (id?: string) => Math.max(0, orgs.findIndex((o) => o.id === id));

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-civic">
          {admin ? t("City administrator") : t("Reports assigned to you")}
        </p>
        <PageHeader
          title={t("Report Management")}
          subtitle={admin
            ? t("Find, review, assign, and monitor citizen reports across Dilla City.")
            : t("Search and manage reports assigned to your service institution.")}
        />
      </div>

      <section aria-label={t("Report search and date filters")} className="card space-y-4 rounded-2xl p-4 md:p-5">
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            setDebouncedSearch(search.trim());
            setPage(1);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <label htmlFor="report-search" className="sr-only">{t("Search current reports")}</label>
          <div className="relative min-w-0 flex-1">
            <Icon name="search" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="report-search"
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder={t("Search by report ID, description, category, location, or institution")}
              className="input w-full pl-10"
            />
          </div>
          {search && (
            <button type="button" className="btn btn-secondary" onClick={() => { setSearch(""); setDebouncedSearch(""); }}>
              {t("Clear search")}
            </button>
          )}
          <button type="submit" className="btn btn-primary">{t("Search")}</button>
        </form>

        <ReportCalendarFilter
          availableYears={result?.availableYears ?? []}
          value={dateFilter}
          onApply={(filter) => {
            setDateFilter(filter);
            setPage(1);
          }}
        />
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" role="group" aria-label={t("Show reports")}>
        {filters.map((filter) => {
          const count = result ? cardCount(filter) : null;
          const selected = filter.key === active.key;
          return (
            <button
              key={filter.key}
              type="button"
              aria-pressed={selected}
              onClick={() => setStatusFilter(filter.key)}
              className={`relative min-h-32 rounded-2xl p-4 text-left transition-all ${
                selected ? "card-hero border-navy-dark text-white shadow-md" : "card hover:-translate-y-0.5 hover:border-civic/40 hover:shadow-md"
              }`}
            >
              <span className="flex items-start justify-between gap-3">
                <span className="text-sm font-bold leading-tight">{t(filter.label)}</span>
                <span aria-hidden className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${selected ? "bg-white/15 text-white" : "bg-navy-soft text-navy"}`}>
                  <Icon name={filter.icon} className="h-4 w-4" />
                </span>
              </span>
              <span className="mt-3 block text-3xl font-bold leading-none tracking-tight">{count ?? "–"}</span>
              <span className={`mt-2 block text-xs leading-4 ${selected ? "text-white/75" : "text-muted"}`}>{t(filter.hint)}</span>
            </button>
          );
        })}
      </div>

      <section className="card overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-4 border-b border-line p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold">{t("Report list")}</h2>
                {result && (
                  <span className="rounded-full bg-navy-soft px-2.5 py-1 text-xs font-bold text-navy">
                    {result.count}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-muted" aria-live="polite">
                {loading && !result
                  ? t("Loading...")
                  : `${t(result?.count === 1 ? "{{count}} report" : "{{count}} reports", { count: result?.count ?? 0 })} · ${t(active.label)}`}
              </p>
              <p className="mt-1 text-xs text-muted">
                {t("Date period")}: {t(reportDateFilterLabel(dateFilter, i18n.language))}
              </p>
              {debouncedSearch && (
                <p className="mt-1 text-sm text-muted" aria-live="polite">
                  {t("Showing reports that match “{{query}}”.", { query: debouncedSearch })}{" "}
                  <Link
                    to="/staff"
                    className="link"
                    onClick={() => { setSearch(""); setDebouncedSearch(""); }}
                  >
                    {t("Clear search")}
                  </Link>
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="report-sort" className="sr-only">{t("Sort reports")}</label>
              <select id="report-sort" value={ordering} onChange={(event) => { setOrdering(event.target.value); setPage(1); }} className={sel}>
                <option value="-submitted_at">{t("Newest first")}</option>
                <option value="submitted_at">{t("Oldest first")}</option>
                <option value="-updated_at">{t("Recently updated")}</option>
                <option value="status">{t("Status")}</option>
                <option value="category">{t("Category")}</option>
              </select>
              <div className="inline-flex rounded-full border border-line bg-surface p-0.5" role="group" aria-label={t("Show reports as")}>
                {(["list", "map"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={view === value}
                    onClick={() => setView(value)}
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold ${view === value ? "bg-civic text-white" : "text-muted hover:text-ink"}`}
                  >
                    {value === "list" ? t("List") : t("Map")}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
            {admin && (
              <>
                <div>
                  <label htmlFor="l-cat" className="mb-1 block text-xs font-semibold text-muted">{t("Category")}</label>
                  <select id="l-cat" value={category} onChange={(e) => setCategory(e.target.value as CategoryId | "all")} className={sel}>
                    <option value="all">{t("All categories")}</option>
                    {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(c.label)}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="l-org" className="mb-1 block text-xs font-semibold text-muted">{t("Organization")}</label>
                  <select id="l-org" value={org} onChange={(e) => setOrg(e.target.value)} className={sel}>
                    <option value="all">{t("All organizations")}</option>
                    {orgs.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                  </select>
                </div>
              </>
            )}
            {filtering && (
              <button type="button" onClick={() => { setCategory("all"); setOrg("all"); }} className="link pb-2 text-sm">{t("Clear filters")}</button>
            )}
            <div className="inline-flex rounded-full border border-line bg-surface p-0.5" role="group" aria-label={t("Show reports as")} >
              {(["list", "map"] as const).map((v) => (
                <button
                  key={v}
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold ${view === v ? "bg-civic text-white" : "text-muted hover:text-ink"}`}
                >
                  {v === "list" ? t("List") : t("Map")}
                </button>
              )}
            </div>
          </details>
        </div>

        {view === "map" && <div className="border-t border-line p-5"><ReportMap reports={reports} /></div>}

        {loadError && (
          <div className="p-5">
            <Alert tone="error" role="alert">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{loadError}</span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReloadKey((current) => current + 1)}>
                  {t("Retry")}
                </button>
              </div>
            </Alert>
          </div>
        )}

        <div className={`overflow-x-auto border-t border-line ${view === "map" ? "hidden" : ""}`}>
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="bg-paper text-muted">
              <tr>
                {[t("Report ID"), t("Category"), t("Description"), t("Location"), t("Submitted"), t("Assigned to"), t("Last updated"), t("Status"), t("Actions")].map((heading) => (
                  <th key={heading} scope="col" className="px-4 py-3 font-semibold">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={9} className="px-5 py-6 text-muted" role="status">{t("Loading reports...")}</td></tr>
              )}
              {!loading && !loadError && result && reports.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-5">
                    <EmptyState
                      title={debouncedSearch ? t("No reports match your search.") : t("No reports here yet.")}
                      description={t("Try another date period or clear filters to see more reports.")}
                    />
                  </td>
                </tr>
              )}
              {!loading && reports.map((report) => {
                const categoryInfo = CATEGORIES.find((item) => item.id === report.category);
                const name = report.organizationName || orgName(report.orgId);
                return (
                  <tr key={report.id} className="border-t border-line hover:bg-paper">
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono">
                      <Link className="link font-semibold" to={`/staff/report/${report.id}`}>{report.id}</Link>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="flex items-center gap-2">
                        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-civic-soft text-civic">
                          <Icon name={CATEGORY_ICON[report.category]} className="h-4 w-4" />
                        </span>
                        {categoryInfo?.label ? t(categoryInfo.label) : report.category}
                      </span>
                    </td>
                    <td className="max-w-xs px-4 py-3.5">
                      <p className="line-clamp-2 text-ink">{report.description}</p>
                    </td>
                    <td className="px-4 py-3.5">{report.area}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-muted">{formatDillaDate(report.createdAt)}</td>
                    <td className="px-4 py-3.5">
                      {name ? (
                        <span className="flex items-center gap-2.5">
                          <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${["bg-civic-soft text-civic-dark", "bg-info-soft text-info", "bg-signal-soft text-signal", "bg-alert-soft text-alert"][orgIndex(report.orgId) % 4]}`}>
                            {name.charAt(0).toUpperCase()}
                          </span>
                          {t(name)}
                        </span>
                      ) : <span className="text-muted">{t("Not assigned")}</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-muted">{formatDillaDate(report.updatedAt)}</td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span className={`pill ${report.status === "closed" ? "bg-civic-soft text-civic-dark" : report.status === "returned" || report.status === "incomplete" ? "bg-alert-soft text-alert" : report.status === "in_progress" || report.status === "resolution_submitted" ? "bg-signal-soft text-signal" : report.status === "under_review" || report.status === "assigned" ? "bg-info-soft text-info" : "bg-line text-ink"}`}>
                        {t(STATUS_LABEL[report.status])}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <Link to={`/staff/report/${report.id}`} className="btn btn-secondary btn-sm">
                        {admin && report.status === "submitted" ? t("Review report") : t("View details")}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {view === "list" && result && result.totalPages > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4">
            <p className="text-sm text-muted">
              {t("Page {{page}} of {{total}}", { page: result.page, total: result.totalPages })} · {result.count} {t("reports")}
            </p>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)} className="btn btn-secondary btn-sm">
                {t("Previous")}
              </button>
              <button type="button" disabled={page >= result.totalPages || loading} onClick={() => setPage((current) => current + 1)} className="btn btn-secondary btn-sm">
                {t("Next")}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
