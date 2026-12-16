import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { analyzeReportUrgency } from "../ai/reportTriage";
import { getSession, listStaffReports } from "../api/client";
import { CATEGORY_ICON, Icon } from "../components/icons";
import ReportMap from "../components/ReportMap";
import { PageHeader } from "../components/ui";
import { CATEGORIES, CategoryId, Report, STATUS_LABEL, Status } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useOrganizations } from "../useOrganizations";
import { useTranslation } from "react-i18next";

interface Filter { key: string; label: string; hint: string; statuses: Status[] | null; attention?: boolean }

/** Cards that answer "what needs me right now?" for each role. */
const ADMIN_FILTERS: Filter[] = [
  { key: "all", label: "All reports", hint: "Everything", statuses: null },
  { key: "new", label: "To review", hint: "New, not yet looked at", statuses: ["submitted"], attention: true },
  { key: "assign", label: "Ready to assign", hint: "Reviewed, needs an organization", statuses: ["under_review"], attention: true },
  { key: "approve", label: "Awaiting approval", hint: "Provider finished. Check the evidence", statuses: ["resolution_submitted"], attention: true },
  { key: "closed", label: "Closed", hint: "Solved or ended", statuses: ["closed", "incomplete", "duplicate"] },
];
const PROVIDER_FILTERS: Filter[] = [
  { key: "all", label: "All assigned", hint: "Everything given to you", statuses: null },
  { key: "start", label: "To start", hint: "Assigned, work not started", statuses: ["assigned"], attention: true },
  { key: "doing", label: "In progress", hint: "Being worked on, or sent back", statuses: ["in_progress", "returned"], attention: true },
  { key: "wait", label: "Waiting for approval", hint: "You submitted the result", statuses: ["resolution_submitted"] },
  { key: "closed", label: "Closed", hint: "Finished", statuses: ["closed"] },
];

const AVATAR = ["bg-civic-soft text-civic-dark", "bg-info-soft text-info", "bg-signal-soft text-signal", "bg-alert-soft text-alert"];
const sel = "rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium shadow-sm focus:border-civic";

export default function StaffReports() {
  const { t } = useTranslation("staff");
  usePageTitle(t("Reports"));
  const [session] = useState(getSession);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [params] = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const filterParam = params.get("filter");
  const [filterKey, setFilterKey] = useState(filterParam ?? "all");
  useEffect(() => { if (filterParam) setFilterKey(filterParam); }, [filterParam]);
  const [category, setCategory] = useState<CategoryId | "all">("all");
  const [org, setOrg] = useState("all");
  const [urgencyFilter, setUrgencyFilter] = useState<"all" | "urgent" | "not_urgent">("all");
  const [view, setView] = useState<"list" | "map">("list");
  const { orgs, orgName } = useOrganizations();
  useEffect(() => { if (session) listStaffReports(session).then(setReports); }, [session]);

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
  const baseRows = (reports ?? []).filter(
    (r) =>
      (!active.statuses || active.statuses.includes(r.status)) &&
      (category === "all" || r.category === category) &&
      (org === "all" || r.orgId === org) &&
      matches(r)
  );
  const aiUrgentTotal = baseRows.filter((r) => analyzeReportUrgency(r).isUrgent).length;
  const aiNotUrgentTotal = baseRows.length - aiUrgentTotal;
  const rows = baseRows.filter((r) => {
    if (urgencyFilter === "all") return true;
    const isUrgent = analyzeReportUrgency(r).isUrgent;
    return urgencyFilter === "urgent" ? isUrgent : !isUrgent;
  });
  const filtering = category !== "all" || org !== "all" || urgencyFilter !== "all";
  const orgIndex = (id?: string) => Math.max(0, orgs.findIndex((o) => o.id === id));

  return (
    <div>
      <PageHeader
        title={admin ? t("All reports") : t("Reports assigned to you")}
        subtitle={admin
          ? t("Review new reports, assign them to an organization, and close them once the evidence is checked.")
          : t("Reports given to your organization. Start the work, then submit what you did with a photo.")}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5" role="group" aria-label={t("Show reports")}>
        {filters.map((f) => {
          const n = reports === null ? null : countOf(f);
          const selected = f.key === active.key;
          const needsAction = Boolean(f.attention) && (n ?? 0) > 0;
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={selected}
              onClick={() => setFilterKey(f.key)}
              className={`relative rounded-2xl p-5 text-left transition-shadow hover:shadow-md ${selected ? "card-hero text-white shadow-md" : "card"}`}
            >
              <span className="block pr-10 text-base font-semibold">
                {t(f.label)}
                {needsAction && !selected && <span aria-hidden className="ml-2 inline-block h-2 w-2 rounded-full bg-signal align-middle" />}
              </span>
              <span className="mt-4 block text-5xl font-bold tracking-tight">{n ?? "–"}</span>
              <span className={`mt-3 block text-xs ${selected ? "text-white/80" : "text-muted"}`}>{t(f.hint)}</span>
              <span
                aria-hidden
                className={`absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full border ${selected ? "border-transparent bg-surface text-civic-dark" : "border-line text-ink"}`}
              >
                <Icon name="arrowUpRight" className="h-4 w-4" />
              </span>
            </button>
          );
        })}
      </div>

      {q && (
        <p className="mt-6 text-sm text-muted" aria-live="polite">
          {t("Showing reports that match “{{query}}”.", { query: q })} <Link to="/staff" className="link">{t("Clear search")}</Link>
        </p>
      )}

      <section className="card mt-6 overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 p-5">
            <div>
              <h2 className="text-base font-semibold">{t("Report list")}</h2>
              <p className="mt-0.5 text-sm text-muted" aria-live="polite">
                {reports === null ? t("Loading...") : `${t(rows.length === 1 ? "{{count}} report" : "{{count}} reports", { count: rows.length })} · ${t(active.label)}`}
              </p>
              {reports !== null && (
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-alert-soft px-2.5 py-0.5 font-semibold text-alert">
                    AI: {aiUrgentTotal} Urgent
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2.5 py-0.5 font-semibold text-muted">
                    AI: {aiNotUrgentTotal} Not urgent
                  </span>
                </p>
              )}
            </div>

          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <div>
              <label htmlFor="l-ai" className="mb-1 block text-xs font-semibold text-muted">AI Urgency</label>
              <select
                id="l-ai"
                value={urgencyFilter}
                onChange={(e) => setUrgencyFilter(e.target.value as "all" | "urgent" | "not_urgent")}
                className={sel}
              >
                <option value="all">All AI levels</option>
                <option value="urgent">AI Urgent only</option>
                <option value="not_urgent">Not urgent</option>
              </select>
            </div>
            <div>
              <label htmlFor="l-cat" className="mb-1 block text-xs font-semibold text-muted">{t("Category")}</label>
              <select id="l-cat" value={category} onChange={(e) => setCategory(e.target.value as CategoryId | "all")} className={sel}>
                <option value="all">{t("All categories")}</option>
                {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(c.label)}</option>)}
              </select>
            </div>
            {admin && (
              <div>
                <label htmlFor="l-org" className="mb-1 block text-xs font-semibold text-muted">{t("Organization")}</label>
                <select id="l-org" value={org} onChange={(e) => setOrg(e.target.value)} className={sel}>
                  <option value="all">{t("All organizations")}</option>
                  {orgs.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                </select>
              </div>
            )}
            {filtering && (
              <button type="button" onClick={() => { setCategory("all"); setOrg("all"); setUrgencyFilter("all"); }} className="link pb-2 text-sm">{t("Clear filters")}</button>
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
              ))}
            </div>
          </div>
        </div>

        {view === "map" && <div className="border-t border-line p-5"><ReportMap reports={rows} /></div>}

        <div className={`overflow-x-auto border-t border-line ${view === "map" ? "hidden" : ""}`}>
          <table className="w-full text-left text-sm">
            <thead className="bg-paper text-muted">
              <tr>
                {["Report ID", "Category", "Area"].map((h) => <th key={h} className="px-5 py-3 font-semibold">{t(h)}</th>)}
                <th className="px-5 py-3 font-semibold">AI Urgency</th>
                {["Status", "Assigned to", "Submitted"].map((h) => <th key={h} className="px-5 py-3 font-semibold">{t(h)}</th>)}
              </tr>
            </thead>
            <tbody>
              {reports === null && <tr><td colSpan={7} className="px-5 py-6 text-muted">{t("Loading...")}</td></tr>}
              {reports && rows.length === 0 && (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-muted">{q ? t("No reports match your search.") : t("No reports here yet.")}</td></tr>
              )}
              {rows.map((r) => {
                const cat = CATEGORIES.find((c) => c.id === r.category);
                const name = orgName(r.orgId);
                const ai = analyzeReportUrgency(r);
                return (
                  <tr key={r.id} className="border-t border-line hover:bg-paper">
                    <td className="px-5 py-3.5 font-mono"><Link className="link" to={`/staff/report/${r.id}`}>{r.id}</Link></td>
                    <td className="px-5 py-3.5">
                      <span className="flex items-center gap-2.5">
                        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-civic-soft text-civic"><Icon name={CATEGORY_ICON[r.category]} className="h-4 w-4" /></span>
                        {cat?.label ? t(cat.label) : null}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">{r.area}</td>
                    <td className="px-5 py-3.5">
                      <div className="space-y-0.5">
                        <span
                          className={`pill ${
                            ai.isUrgent
                              ? "bg-alert-soft text-alert"
                              : "border border-line bg-paper text-muted"
                          }`}
                        >
                          {ai.isUrgent && <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-alert" />}
                          {ai.isUrgent ? "AI: Urgent" : "AI: Not urgent"}
                        </span>
                        <p className="max-w-44 truncate text-[11px] text-muted" title={ai.reasons[0]}>
                          {ai.reasons[0]}
                        </p>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`pill ${r.status === "closed" ? "bg-civic-soft text-civic-dark" : r.status === "returned" || r.status === "incomplete" ? "bg-alert-soft text-alert" : r.status === "in_progress" || r.status === "resolution_submitted" ? "bg-signal-soft text-signal" : r.status === "under_review" || r.status === "assigned" ? "bg-info-soft text-info" : "bg-line text-ink"}`}>
                        {t(STATUS_LABEL[r.status])}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      {name ? (
                        <span className="flex items-center gap-2.5">
                          <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${AVATAR[orgIndex(r.orgId) % AVATAR.length]}`}>{name.charAt(0).toUpperCase()}</span>
                          {t(name)}
                        </span>
                      ) : (
                        <span className="text-muted">{t("Not assigned")}</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-muted">{new Date(r.createdAt).toLocaleDateString()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
