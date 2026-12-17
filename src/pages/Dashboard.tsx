import { ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { devSeedDemoReports, getAdminWorkersSummary, getSession, listAllReportsForDashboard } from "../api/client";
import { OVERDUE_DAYS, computeStats } from "../analytics";
import { Gauge, HBar, PillBars } from "../components/charts";
import StatCard from "../components/StatCard";
import { CATEGORY_ICON, Icon } from "../components/icons";
import ReportMap from "../components/ReportMap";
import { summarizeMessages } from "../summary";
import { AdminWorkersSummary, CATEGORIES, CategoryId, Report, STATUS_LABEL, Status } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useOrganizations } from "../useOrganizations";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Alert, EmptyState, LoadingState } from "../components/ui";

const fmt = (n: number | null, unit: string, t: TFunction<"staff">, digits = 1) =>
  n === null ? t("No data yet") : `${n.toFixed(digits)} ${t(unit)}`;
const AVATAR = ["bg-civic-soft text-civic-dark", "bg-info-soft text-info", "bg-signal-soft text-signal", "bg-alert-soft text-alert"];
const IN_PROGRESS: Status[] = ["assigned", "in_progress", "resolution_submitted", "returned"];
const PENDING: Status[] = ["submitted", "under_review"];

function Panel({ title, action, className = "", children }: { title: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`card flex flex-col rounded-2xl p-5 ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function Dashboard() {
  const { t } = useTranslation("staff");
  usePageTitle(t("Dashboard"));
  const [session] = useState(getSession);
  const { orgs } = useOrganizations();
  const [reports, setReports] = useState<Report[] | null>(null);
  const [workerSummary, setWorkerSummary] = useState<AdminWorkersSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const refresh = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setLoadError("");
    try {
      const reportList = await listAllReportsForDashboard(session);
      setReports(reportList);
      const summary = await getAdminWorkersSummary(session);
      setWorkerSummary(summary);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : t("Could not load dashboard data."));
    } finally {
      setLoading(false);
    }
  }, [session, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const [range, setRange] = useState("all");
  const [cat, setCat] = useState<CategoryId | "all">("all");
  const [org, setOrg] = useState("all");
  const filtered = useMemo(() => {
    if (!reports) return null;
    const since = range === "all" ? 0 : Date.now() - Number(range) * 86400000;
    return reports.filter(
      (r) => +new Date(r.createdAt) >= since && (cat === "all" || r.category === cat) && (org === "all" || r.orgId === org)
    );
  }, [reports, range, cat, org]);
  const stats = useMemo(() => (filtered ? computeStats(filtered) : null), [filtered]);
  const filtering = range !== "all" || cat !== "all" || org !== "all";
  const sel = "rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium shadow-sm focus:border-civic";

  if (!session || session.role !== "admin") {
    return <p>{t("The dashboard is for city administrators.")} <Link className="link" to="/staff">{t("Sign in")}</Link></p>;
  }
  if (loading && !reports) return <LoadingState label={t("Loading dashboard data...")} />;
  if (!reports && loadError) {
    return (
      <div className="max-w-2xl">
        <Alert tone="error" role="alert">{loadError}</Alert>
        <button type="button" onClick={() => void refresh()} className="btn btn-primary mt-4">
          {t("Try again")}
        </button>
      </div>
    );
  }
  if (!reports || !filtered || !stats) return <LoadingState label={t("Loading dashboard data...")} />;

  const count = (list: Status[]) => list.reduce((n, s) => n + (stats.byStatus[s] ?? 0), 0);
  const closed = stats.byStatus.closed ?? 0;
  const progress = count(IN_PROGRESS);
  const pending = count(PENDING);
  const others = stats.total - closed - progress - pending; // incomplete and duplicate
  const maxCategory = Math.max(1, ...CATEGORIES.map((c) => stats.byCategory[c.id]));
  const maxOpen = Math.max(1, ...orgs.map((o) => stats.byOrg[o.id]?.open ?? 0));
  const maxStatus = Math.max(1, ...Object.values(stats.byStatus));

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-civic">{t("City Administrator")}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">{t("Welcome back, {{name}}", { name: session.name })}</h1>
          <p className="mt-1 text-muted">{t("Here is the latest view of reports and service delivery.")}</p>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => void refresh()} disabled={loading} className="btn btn-secondary btn-sm">
            <Icon name="chart" className={`h-4 w-4 ${loading ? "animate-pulse" : ""}`} />
            {loading ? t("Refreshing...") : t("Refresh")}
          </button>
          {import.meta.env.DEV && (
            <button onClick={async () => { await devSeedDemoReports(); await refresh(); }} className="text-xs text-muted underline">
              {t("Dev only: add 24 sample reports")}
            </button>
          )}
        </div>
      </div>
      {loadError && <div className="mt-4"><Alert tone="error" role="alert">{loadError} <button type="button" onClick={() => void refresh()} className="ml-2 font-semibold underline">{t("Try again")}</button></Alert></div>}

      {reports.length > 0 && (
        <div className="mt-6 flex flex-wrap items-end gap-x-4 gap-y-3">
          <div>
            <label htmlFor="f-range" className="mb-1 block text-xs font-semibold text-muted">{t("Submitted")}</label>
            <select id="f-range" value={range} onChange={(e) => setRange(e.target.value)} className={sel}>
              <option value="all">{t("All time")}</option>
              <option value="7">{t("Last 7 days")}</option>
              <option value="30">{t("Last 30 days")}</option>
              <option value="90">{t("Last 90 days")}</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-cat" className="mb-1 block text-xs font-semibold text-muted">{t("Category")}</label>
            <select id="f-cat" value={cat} onChange={(e) => setCat(e.target.value as CategoryId | "all")} className={sel}>
              <option value="all">{t("All categories")}</option>
              {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(c.label)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-org" className="mb-1 block text-xs font-semibold text-muted">{t("Organization")}</label>
            <select id="f-org" value={org} onChange={(e) => setOrg(e.target.value)} className={sel}>
              <option value="all">{t("All organizations")}</option>
              {orgs.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
            </select>
          </div>
          {filtering && (
            <button onClick={() => { setRange("all"); setCat("all"); setOrg("all"); }} className="link pb-2 text-sm">{t("Clear filters")}</button>
          )}
          <p className="pb-2 text-sm text-muted" aria-live="polite">{t("Showing {{shown}} of {{total}} reports", { shown: filtered.length, total: reports.length })}</p>
        </div>
      )}

      {stats.total === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={reports.length === 0 ? t("No reports yet") : t("No reports match these filters")}
            description={reports.length === 0 ? t("Submitted reports will appear here when citizens report issues.") : t("Change or clear the date, category, or organization filters.")}
          />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-12">
          <dl className="grid gap-4 md:col-span-2 md:grid-cols-2 xl:col-span-12 xl:grid-cols-5">
            <StatCard hero icon="clipboard" label={t("Total reports")} value={String(stats.total)} hint={t("Everything in this view")} to="/staff" />
            <StatCard icon="clock" label={t("Awaiting review")} value={String(count(["submitted", "under_review"]))} hint={t("Needs an administrator decision")} to="/staff?filter=new" />
            <StatCard icon="checkCircle" label={t("Resolved")} value={String(stats.closed)} hint={t("Approved and closed")} to="/staff?filter=closed" />
            <StatCard icon="briefcase" label={t("In progress")} value={String(progress)} hint={t("Assigned or being addressed")} to="/staff" />
            <StatCard icon="alertTriangle" label={t("Overdue (open over {{days}} days)", { days: OVERDUE_DAYS })} value={String(stats.overdue)} hint={t("Open too long. Follow these up")} to="/staff" danger={stats.overdue > 0} />
          </dl>

          <Panel title={t("New reports per week (last 8 weeks)")} className="md:col-span-2 xl:col-span-6">
            <PillBars data={stats.weekly.map((w) => ({ label: w.label, count: w.count }))} />
          </Panel>

          <Panel title={t("Automatic summary")} className="xl:col-span-3">
            <ul className="grid list-disc gap-2 pl-5 text-sm">
              {summarizeMessages(stats, orgs).map((message) => {
                const params = Object.fromEntries(
                  Object.entries(message.params).map(([key, value]) => [
                    key,
                    Array.isArray(value) ? value.map((item) => t(item)).join(` ${t("and")} `) : typeof value === "string" ? t(value) : value,
                  ])
                );
                return <li key={`${message.key}-${JSON.stringify(message.params)}`}>{t(message.key, params)}</li>;
              })}
            </ul>
            <p className="mt-3 text-xs text-muted">
              {t("Template-based summary built only from the figures on this page. It does not explain causes or judge any institution.")}
            </p>
            <Link to="/staff" className="btn btn-primary mt-auto self-start">
              <Icon name="clipboard" className="h-5 w-5" /> {t("View reports")}
            </Link>
          </Panel>

          <Panel title={t("Reports by category")} className="xl:col-span-3">
            <ul className="grid gap-4">
              {CATEGORIES.map((c) => (
                <li key={c.id}>
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-civic-soft text-civic"><Icon name={CATEGORY_ICON[c.id]} className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{t(c.label)}</span>
                      <span className="block text-xs text-muted">{t(stats.byCategory[c.id] === 1 ? "{{count}} report" : "{{count}} reports", { count: stats.byCategory[c.id] })}</span>
                    </span>
                  </div>
                  <div className="mt-2"><HBar value={stats.byCategory[c.id]} max={maxCategory} /></div>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel
            title={t("Workload by organization (open reports)")}
            className="md:col-span-2 xl:col-span-5"
            action={<Link to="/staff/organizations" className="btn btn-secondary btn-sm">{t("Manage organizations")}</Link>}
          >
            {orgs.length === 0 ? (
              <p className="text-sm text-muted">{t("No organizations yet.")}</p>
            ) : (
              <ul className="grid gap-4">
                {orgs.map((o, i) => {
                  const open = stats.byOrg[o.id]?.open ?? 0;
                  const assigned = stats.byOrg[o.id]?.assigned ?? 0;
                  return (
                    <li key={o.id}>
                      <div className="flex items-center gap-3">
                        <span aria-hidden className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold ${AVATAR[i % AVATAR.length]}`}>{t(o.name).charAt(0).toUpperCase()}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{t(o.name)}</span>
                          <span className="block text-xs text-muted">{t(open === 1 ? "{{count}} open report" : "{{count}} open reports", { count: open })}</span>
                        </span>
                        <span className="pill bg-paper text-muted">{t("{{count}} assigned", { count: assigned })}</span>
                      </div>
                      <div className="mt-2"><HBar value={open} max={maxOpen} tone="bg-civic-mid" /></div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title={t("Resolution progress")} className="xl:col-span-4">
            <Gauge closed={closed} progress={progress} pending={pending} total={stats.total} />
            <ul className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-medium">
              <li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-civic-dark" />{t("Closed ({{count}})", { count: closed })}</li>
              <li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-civic-mid" />{t("In progress ({{count}})", { count: progress })}</li>
              <li className="flex items-center gap-1.5"><span aria-hidden className="hatch h-2.5 w-2.5 rounded-full border border-line" />{t("Pending ({{count}})", { count: pending })}</li>
            </ul>
            {others > 0 && <p className="mt-3 text-center text-xs text-muted">{t("Incomplete and duplicate reports ({{count}}) are not counted here.", { count: others })}</p>}
          </Panel>

          <section className="card-dark flex flex-col justify-between gap-6 rounded-2xl p-6 text-white md:col-span-2 xl:col-span-3">
            <dl className="grid gap-6">
              <div>
                <dt className="text-sm font-medium text-white/80">{t("Citizen satisfaction ({{count}} ratings)", { count: stats.ratingCount })}</dt>
                <dd className="mt-2 text-5xl font-bold tracking-tight">
                  {stats.avgRating === null ? <span className="text-2xl">{t("No ratings yet")}</span> : <><span>{stats.avgRating.toFixed(1)}</span> <span className="text-lg font-medium text-white/70">{t("out of 5")}</span></>}
                </dd>
                <dd className="mt-1 text-xs text-white/70">{t("Ratings from citizens")}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-white/80">{t("Average time to first review")}</dt>
                <dd className="mt-1 text-2xl font-semibold">{fmt(stats.avgFirstReviewHours, "hours", t)}</dd>
                <dd className="text-xs text-white/70">{t("From sent to reviewed")}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-white/80">{t("Average time to resolution")}</dt>
                <dd className="mt-1 text-2xl font-semibold">{fmt(stats.avgResolutionDays, "days", t)}</dd>
                <dd className="text-xs text-white/70">{t("From sent to closed")}</dd>
              </div>
            </dl>
          </section>

          <Panel title={t("Reports by status")} className="md:col-span-2 xl:col-span-4">
            <ul className="grid gap-4">
              {(Object.keys(stats.byStatus) as Status[]).map((s) => (
                <li key={s}>
                  <div className="flex items-center justify-between gap-3">
                    <span className={`pill ${s === "closed" ? "bg-civic-soft text-civic-dark" : s === "returned" || s === "incomplete" ? "bg-alert-soft text-alert" : s === "in_progress" || s === "resolution_submitted" ? "bg-signal-soft text-signal" : s === "under_review" || s === "assigned" ? "bg-info-soft text-info" : "bg-line text-ink"}`}>{t(STATUS_LABEL[s])}</span>
                    <span className="text-sm font-semibold">{stats.byStatus[s] ?? 0}</span>
                  </div>
                  <div className="mt-2"><HBar value={stats.byStatus[s] ?? 0} max={maxStatus} /></div>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title={t("Report locations")} className="md:col-span-2 xl:col-span-8">
            <ReportMap reports={filtered} />
          </Panel>

          <Panel
            title={t("Recent reports")}
            className="md:col-span-2 xl:col-span-8"
            action={<Link to="/staff" className="btn btn-secondary btn-sm">{t("View all reports")}</Link>}
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr>
                    <th className="border-b border-line px-3 py-2 font-semibold">{t("Report ID")}</th>
                    <th className="border-b border-line px-3 py-2 font-semibold">{t("Category")}</th>
                    <th className="border-b border-line px-3 py-2 font-semibold">{t("Area")}</th>
                    <th className="border-b border-line px-3 py-2 font-semibold">{t("Status")}</th>
                    <th className="border-b border-line px-3 py-2 font-semibold">{t("Submitted")}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...filtered].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 5).map((report) => (
                    <tr key={report.id} className="border-b border-line/70 last:border-0 hover:bg-paper">
                      <td className="px-3 py-3 font-mono">
                        <Link className="link" to={`/staff/report/${encodeURIComponent(report.id)}`}>{report.id}</Link>
                      </td>
                      <td className="px-3 py-3">{t(CATEGORIES.find((item) => item.id === report.category)?.label ?? report.category)}</td>
                      <td className="max-w-40 truncate px-3 py-3">{report.area}</td>
                      <td className="px-3 py-3"><span className="pill bg-info-soft text-info">{t(STATUS_LABEL[report.status])}</span></td>
                      <td className="whitespace-nowrap px-3 py-3 text-muted">{new Date(report.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel title={t("Quick actions")} className="xl:col-span-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
              {[
                { label: t("Review reports"), to: "/staff?filter=new", icon: "clipboard" as const },
                { label: t("Manage institutions"), to: "/staff/organizations", icon: "building" as const },
                { label: t("Monitor work orders"), to: "/staff/workers", icon: "briefcase" as const },
                { label: t("Manage staff accounts"), to: "/staff/users", icon: "users" as const },
              ].map((action) => (
                <Link key={action.to} to={action.to} className="card-interactive flex items-center gap-3 rounded-xl p-3 text-sm font-semibold">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-info-soft text-info"><Icon name={action.icon} className="h-5 w-5" /></span>
                  <span className="flex-1">{action.label}</span>
                  <Icon name="arrowUpRight" className="h-4 w-4 text-muted" />
                </Link>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {workerSummary && (
        <section className="card mt-6 overflow-hidden rounded-2xl" aria-labelledby="dashboard-workers-heading">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <h2 id="dashboard-workers-heading" className="text-base font-semibold">
                {t("Worker monitoring")}
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {t("{{orgs}} service providers · {{total}} workers ({{active}} active, {{inactive}} inactive) · {{assigned}} with assigned tasks · {{completed}} with completed tasks", {
                  orgs: workerSummary.totalOrganizations,
                  total: workerSummary.totalWorkers,
                  active: workerSummary.activeWorkers,
                  inactive: workerSummary.inactiveWorkers,
                  assigned: workerSummary.workersWithAssignedTasks,
                  completed: workerSummary.workersWithCompletedTasks,
                })}
              </p>
            </div>
            <Link to="/staff/workers" className="btn btn-secondary btn-sm">
              {t("Open worker monitoring")}
            </Link>
          </div>
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-paper text-muted">
                <tr>
                  <th className="px-5 py-3 font-semibold">{t("Service Provider")}</th>
                  <th className="px-5 py-3 font-semibold">{t("Total Workers")}</th>
                  <th className="px-5 py-3 font-semibold">{t("Active")}</th>
                  <th className="px-5 py-3 font-semibold">{t("Inactive")}</th>
                  <th className="px-5 py-3 font-semibold">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {workerSummary.providers.map((row) => (
                  <tr key={row.orgId} className="border-t border-line hover:bg-paper">
                    <td className="px-5 py-3 font-semibold">{t(row.organizationName)}</td>
                    <td className="px-5 py-3">{row.totalWorkers}</td>
                    <td className="px-5 py-3">{row.activeWorkers}</td>
                    <td className="px-5 py-3">{row.inactiveWorkers}</td>
                    <td className="px-5 py-3">
                      <Link to={`/staff/workers?orgId=${encodeURIComponent(row.orgId)}`} className="link text-sm">
                        {t("View workers")}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
