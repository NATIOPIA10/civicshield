import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { createOrganization, getSession, listAllReportsForDashboard, listStaffUsers } from "../api/client";
import { CATEGORY_ICON, Icon } from "../components/icons";
import StatCard from "../components/StatCard";
import { Alert, PageHeader } from "../components/ui";
import { CATEGORIES, CategoryId, Report, StaffUser } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useOrganizations } from "../useOrganizations";

const AVATAR = ["bg-civic-soft text-civic-dark", "bg-info-soft text-info", "bg-signal-soft text-signal", "bg-alert-soft text-alert"];

export default function OrganizationsPage() {
  usePageTitle("Organizations");
  const session = getSession();
  const { orgs, reload, loaded } = useOrganizations();
  const [users, setUsers] = useState<StaffUser[] | null>(null);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<CategoryId>("electricity");
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");

  const refresh = () => {
    listStaffUsers().then(setUsers);
    if (session) listAllReportsForDashboard(session).then(setReports);
  };
  useEffect(refresh, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!session || session.role !== "admin") {
    return <p>This page is for city administrators. <Link className="link" to="/staff">Sign in</Link></p>;
  }

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setMsg("");
    setOk("");
    const res = await createOrganization(name, category);
    if (typeof res === "string") return setMsg(res);
    setOk(`Added ${res.name}.`);
    setName("");
    reload();
    refresh();
  };

  const ready = loaded && users !== null && reports !== null; // show numbers only once all of them are known
  const userList = users ?? [];
  const reportList = reports ?? [];
  const covered = CATEGORIES.filter((c) => orgs.some((o) => o.category === c.id));
  const uncovered = CATEGORIES.filter((c) => !orgs.some((o) => o.category === c.id));
  const providers = userList.filter((u) => u.role === "provider").length;
  const assigned = reportList.filter((r) => r.orgId).length;

  return (
    <div>
      <PageHeader title="Organizations" subtitle="Institutions that receive and resolve reports." />

      {ready && (
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard hero label="Organizations" value={String(orgs.length)} hint="Institutions that fix reports" />
          <StatCard label="Staff accounts" value={String(providers)} hint="Provider accounts across all organizations" />
          <StatCard label="Reports assigned" value={String(assigned)} hint="Given to an organization so far" />
          <StatCard
            label="Categories covered"
            value={`${covered.length} of ${CATEGORIES.length}`}
            hint={uncovered.length === 0 ? "Every category has an organization" : "Some categories have no organization yet"}
          />
        </dl>
      )}

      {ready && uncovered.length > 0 && (
        <div className="mt-6">
          <Alert tone="info" role="status">
            No organization handles: {uncovered.map((c) => c.label).join("; ")}. Reports in {uncovered.length > 1 ? "these categories" : "this category"} cannot be assigned until you add one.
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-12 xl:items-start">
        <section className="xl:col-span-8" aria-labelledby="orgs-heading">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 id="orgs-heading" className="text-base font-semibold">All organizations</h2>
            {ready && <p className="text-sm text-muted">{orgs.length} {orgs.length === 1 ? "organization" : "organizations"}</p>}
          </div>

          {!ready ? (
            <p className="text-muted">Loading...</p>
          ) : orgs.length === 0 ? (
            <div className="card grid place-items-center gap-2 rounded-2xl p-12 text-center text-muted">
              <Icon name="building" className="h-8 w-8" />
              <p>No organizations yet.</p>
              <p className="text-sm">Add the first one using the form.</p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {orgs.map((o, i) => {
                const label = CATEGORIES.find((c) => c.id === o.category)?.label;
                return (
                  <article key={o.id} className="card rounded-2xl p-5">
                    <div className="flex items-start gap-3">
                      <span aria-hidden className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-lg font-bold ${AVATAR[i % AVATAR.length]}`}>
                        {o.name.charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-semibold leading-snug">{o.name}</h3>
                        <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted">
                          <Icon name={CATEGORY_ICON[o.category]} className="h-4 w-4 text-civic" />
                          Handles <span className="font-medium text-ink">{label}</span>
                        </p>
                      </div>
                    </div>
                    <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
                      <div>
                        <dt className="text-xs text-muted">Staff accounts</dt>
                        <dd className="mt-1 text-2xl font-bold tracking-tight">{userList.filter((u) => u.orgId === o.id).length}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted">Reports assigned</dt>
                        <dd className="mt-1 text-2xl font-bold tracking-tight">{reportList.filter((r) => r.orgId === o.id).length}</dd>
                      </div>
                    </dl>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <form onSubmit={add} className="card rounded-2xl p-6 xl:col-span-4">
          <h2 className="text-base font-semibold">Add an organization</h2>
          <p className="mt-1 text-sm text-muted">Reports in the category you choose can then be assigned to it.</p>
          <label htmlFor="oname" className="mt-5 block text-sm font-semibold">Name</label>
          <input id="oname" value={name} onChange={(e) => setName(e.target.value)} className="input mt-1" />
          <label htmlFor="ocat" className="mt-4 block text-sm font-semibold">Type of problems it handles</label>
          <select id="ocat" value={category} onChange={(e) => setCategory(e.target.value as CategoryId)} className="input mt-1">
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          {msg && <div className="mt-4"><Alert tone="error" role="alert">{msg}</Alert></div>}
          {ok && <div className="mt-4"><Alert tone="success" role="status">{ok}</Alert></div>}
          <button className="btn btn-primary mt-5 w-full">Add organization</button>
        </form>
      </div>
    </div>
  );
}
