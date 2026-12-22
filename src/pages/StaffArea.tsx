import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getSession, listStaffReports } from "../api/client";
import { CATEGORY_ICON, Icon, type IconName } from "../components/icons";
import ReportMap from "../components/ReportMap";
import { EmptyState, PageHeader } from "../components/ui";
import { CATEGORIES, CategoryId, Report, STATUS_LABEL, Status } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useOrganizations } from "../useOrganizations";
import { useTranslation } from "react-i18next";

interface Filter { key: string; label: string; hint: string; statuses: Status[] | null; attention?: boolean; icon: IconName }

/** Cards that answer "what needs me right now?" for each role. */
const ADMIN_FILTERS: Filter[] = [
  { key: "all", label: "All reports", hint: "Everything", statuses: null, icon: "clipboard" },
  { key: "new", label: "To review", hint: "New, not yet looked at", statuses: ["submitted"], attention: true, icon: "eye" },
  { key: "assign", label: "Ready to assign", hint: "Reviewed, needs an organization", statuses: ["under_review"], attention: true, icon: "building" },
  { key: "approve", label: "Awaiting approval", hint: "Provider finished. Check the evidence", statuses: ["resolution_submitted"], attention: true, icon: "checkCircle" },
  { key: "closed", label: "Closed", hint: "Solved or ended", statuses: ["closed", "incomplete", "duplicate"], icon: "check" },
];
const PROVIDER_FILTERS: Filter[] = [
  { key: "all", label: "All assigned", hint: "Everything given to you", statuses: null, icon: "clipboard" },
  { key: "start", label: "To start", hint: "Assigned, work not started", statuses: ["assigned"], attention: true, icon: "clock" },
  { key: "doing", label: "In progress", hint: "Being worked on, or sent back", statuses: ["in_progress", "returned"], attention: true, icon: "briefcase" },
  { key: "wait", label: "Waiting for approval", hint: "You submitted the result", statuses: ["resolution_submitted"], icon: "checkCircle" },
  { key: "closed", label: "Closed", hint: "Finished", statuses: ["closed"], icon: "check" },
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
    <div className="mx-auto max-w-[1600px]">
      <div className="mb-6">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-civic">
          {admin ? t("City administrator") : t("Service provider")}
        </p>
        <PageHeader
          title={admin ? t("All reports") : t("Reports assigned to you")}
          subtitle={admin
            ? t("Review new reports, assign them to an organization, and close them once the evidence is checked.")
            : t("Reports given to your organization. Start the work, then submit what you did with a photo.")}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" role="group" aria-label={t("Show reports")}>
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
              className={`relative min-h-32 rounded-2xl p-4 text-left transition-all ${selected ? "card-hero border-navy-dark text-white shadow-md" : "card hover:-translate-y-0.5 hover:border-civic/40 hover:shadow-md"}`}
            >
              <span className="flex items-start justify-between gap-3">
                <span className="text-sm font-bold leading-tight">{t(f.label)}</span>
                <span
                  aria-hidden
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${selected ? "bg-white/15 text-white" : "bg-navy-soft text-navy"}`}
                >
                  <Icon name={f.icon} className="h-4 w-4" />
                </span>
              </span>
              <span className="mt-3 flex items-end gap-2">
                <span className="text-3xl font-bold leading-none tracking-tight">{n ?? "–"}</span>
                {needsAction && !selected && <span aria-label={t("Needs attention")} className="mb-1 h-2 w-2 rounded-full bg-alert" />}
              </span>
              <span className={`mt-2 block text-xs leading-4 ${selected ? "text-white/75" : "text-muted"}`}>{t(f.hint)}</span>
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
        <div className="flex flex-col gap-4 border-b border-line p-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold">{t("Report list")}</h2>
              {reports !== null && (
                <span className="rounded-full bg-navy-soft px-2.5 py-1 text-xs font-bold text-navy">
                  {rows.length}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-muted" aria-live="polite">
              {reports === null ? t("Loading...") : `${t(rows.length === 1 ? "{{count}} report" : "{{count}} reports", { count: rows.length })} · ${t(active.label)}`}
            </p>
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
              ))}
            </div>
          </div>
        </div>

        {view === "map" && <div className="border-t border-line p-5"><ReportMap reports={rows} /></div>}

        <div className={`overflow-x-auto border-t border-line ${view === "map" ? "hidden" : ""}`}>
          <table className="w-full text-left text-sm">
            <thead className="bg-paper text-muted">
              <tr>{["Report ID", "Category", "Area", "Status", "Assigned to", "Submitted"].map((h) => <th key={h} className="px-5 py-3 font-semibold">{t(h)}</th>)}</tr>
            </thead>
            <tbody>
              {reports === null && <tr><td colSpan={6} className="px-5 py-6 text-muted">{t("Loading...")}</td></tr>}
              {reports && rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-5">
                    <EmptyState
                      title={q ? t("No reports match your search.") : t("No reports here yet.")}
                      description={q ? t("Try a different search or clear the active filters.") : t("Reports assigned to this workspace will appear here.")}
                    />
                  </td>
                </tr>
              )}
              {rows.map((r) => {
                const cat = CATEGORIES.find((c) => c.id === r.category);
                const name = orgName(r.orgId);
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
