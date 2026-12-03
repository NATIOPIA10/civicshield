import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { createOrganization, getSession, listAllReportsForDashboard, listStaffUsers, setOrganizationActive } from "../api/client";
import { CATEGORY_ICON, Icon } from "../components/icons";
import StatCard from "../components/StatCard";
import { Alert, PageHeader } from "../components/ui";
import { CATEGORIES, CategoryId, Report, StaffUser } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useOrganizations } from "../useOrganizations";
import { useTranslation } from "react-i18next";
import { sessionPortalPath } from "../portalRoutes";

const AVATAR = ["bg-civic-soft text-civic-dark", "bg-info-soft text-info", "bg-signal-soft text-signal", "bg-alert-soft text-alert"];

export default function OrganizationsPage() {
  const { t } = useTranslation("staff");
  usePageTitle(t("Organizations"));
  const session = getSession();
  const { orgs, reload, loaded, error: organizationsError } = useOrganizations();
  const [users, setUsers] = useState<StaffUser[] | null>(null);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<CategoryId>("electricity");
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");
  const [loadError, setLoadError] = useState("");

  const refresh = () => {
    Promise.all([
      listStaffUsers(),
      session ? listAllReportsForDashboard(session) : Promise.resolve([]),
    ]).then(([staff, reportRows]) => {
      setUsers(staff);
      setReports(reportRows);
      setLoadError("");
    }).catch((error: unknown) => setLoadError(error instanceof Error ? error.message : "Organization data could not be loaded."));
  };
  useEffect(refresh, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!session || session.role !== "admin") {
    return <p>{t("This page is for city administrators.")} <Link className="link" to={session ? sessionPortalPath(session) : "/staff"}>{t("Sign in")}</Link></p>;
  }

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setMsg("");
    setOk("");
    const res = await createOrganization(name, category);
    if (typeof res === "string") return setMsg(t(res));
    setOk(t("Added {{name}}.", { name: t(res.name) }));
    setName("");
    reload();
    refresh();
  };

  const toggleOrganization = async (orgId: string, isActive: boolean) => {
    setMsg("");
    setOk("");
    const result = await setOrganizationActive(orgId, isActive);
    if (typeof result === "string") {
      setMsg(t(result));
      return;
    }
    setOk(t("Organization status updated."));
    reload();
    refresh();
  };

  const ready = loaded && users !== null && reports !== null; // show numbers only once all of them are known
  const userList = users ?? [];
  const reportList = reports ?? [];
  const activeOrganizations = orgs.filter((organization) => organization.isActive !== false);
  const covered = CATEGORIES.filter((c) => activeOrganizations.some((o) => o.categories?.includes(c.id) ?? o.category === c.id));
  const uncovered = CATEGORIES.filter((c) => !activeOrganizations.some((o) => o.categories?.includes(c.id) ?? o.category === c.id));
  const providers = userList.filter((u) => u.role === "provider").length;
  const assigned = reportList.filter((r) => r.orgId).length;

  return (
    <div>
      <PageHeader title={t("Organizations")} subtitle={t("Institutions that receive and resolve reports.")} />
      {(organizationsError || loadError) && <p role="alert" className="mb-4 text-sm text-alert">{organizationsError || loadError}</p>}
      {msg && <div className="mb-4"><Alert tone="error" role="alert">{msg}</Alert></div>}
      {ok && <div className="mb-4"><Alert tone="success" role="status">{ok}</Alert></div>}

      {ready && (
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard hero label={t("Organizations")} value={String(orgs.length)} hint={t("Institutions that fix reports")} />
          <StatCard label={t("Staff accounts")} value={String(providers)} hint={t("Provider accounts across all organizations")} />
          <StatCard label={t("Reports assigned")} value={String(assigned)} hint={t("Given to an organization so far")} />
          <StatCard
            label={t("Categories covered")}
            value={`${covered.length} of ${CATEGORIES.length}`}
            hint={t(uncovered.length === 0 ? "Every category has an organization" : "Some categories have no organization yet")}
          />
        </dl>
      )}

      {ready && uncovered.length > 0 && (
        <div className="mt-6">
          <Alert tone="info" role="status">
            {t("No organization handles: {{categories}}. Reports in {{which}} cannot be assigned until you add one.", {
              categories: uncovered.map((c) => t(c.label)).join("; "),
              which: t(uncovered.length > 1 ? "these categories" : "this category"),
            })}
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-12 xl:items-start">
        <section className="xl:col-span-8" aria-labelledby="orgs-heading">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 id="orgs-heading" className="text-base font-semibold">{t("All organizations")}</h2>
            {ready && <p className="text-sm text-muted">{t(orgs.length === 1 ? "{{count}} organization" : "{{count}} organizations", { count: orgs.length })}</p>}
          </div>

          {!ready ? (
            <p className="text-muted">{t("Loading...")}</p>
          ) : orgs.length === 0 ? (
            <div className="card grid place-items-center gap-2 rounded-2xl p-12 text-center text-muted">
              <Icon name="building" className="h-8 w-8" />
              <p>{t("No organizations yet.")}</p>
              <p className="text-sm">{t("Add the first one using the form.")}</p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {orgs.map((o, i) => {
                const label = CATEGORIES.find((c) => c.id === o.category)?.label;
                return (
                  <article key={o.id} className="card rounded-2xl p-5">
                    <div className="flex items-start gap-3">
                      <span aria-hidden className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-lg font-bold ${AVATAR[i % AVATAR.length]}`}>
                        {t(o.name).charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold leading-snug">{t(o.name)}</h3>
                          <span className={`pill ${o.isActive === false ? "bg-alert-soft text-alert" : "bg-civic-soft text-civic-dark"}`}>{t(o.isActive === false ? "Inactive" : "Active")}</span>
                        </div>
                        <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted">
                          <Icon name={CATEGORY_ICON[o.category]} className="h-4 w-4 text-civic" />
                          {t("Handles")} <span className="font-medium text-ink">{label ? t(label) : ""}</span>
                        </p>
                      </div>
                    </div>
                    <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
                      <div>
                        <dt className="text-xs text-muted">{t("Staff accounts")}</dt>
                        <dd className="mt-1 text-2xl font-bold tracking-tight">{userList.filter((u) => u.orgId === o.id).length}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted">{t("Reports assigned")}</dt>
                        <dd className="mt-1 text-2xl font-bold tracking-tight">{reportList.filter((r) => r.orgId === o.id).length}</dd>
                      </div>
                    </dl>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm mt-4"
                      onClick={() => void toggleOrganization(o.id, o.isActive === false)}
                    >
                      {t(o.isActive === false ? "Reactivate organization" : "Deactivate organization")}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <form onSubmit={add} className="card rounded-2xl p-6 xl:col-span-4">
          <h2 className="text-base font-semibold">{t("Add an organization")}</h2>
          <p className="mt-1 text-sm text-muted">{t("Reports in the category you choose can then be assigned to it.")}</p>
          <label htmlFor="oname" className="mt-5 block text-sm font-semibold">{t("Name")}</label>
          <input id="oname" value={name} onChange={(e) => setName(e.target.value)} className="input mt-1" />
          <label htmlFor="ocat" className="mt-4 block text-sm font-semibold">{t("Type of problems it handles")}</label>
          <select id="ocat" value={category} onChange={(e) => setCategory(e.target.value as CategoryId)} className="input mt-1">
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(c.label)}</option>)}
          </select>
          <button className="btn btn-primary mt-5 w-full">{t("Add organization")}</button>
        </form>
      </div>
    </div>
  );
}
