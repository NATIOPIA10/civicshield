import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { createStaffUser, getSession, listStaffUsers, setStaffUserActive } from "../api/client";
import { Icon } from "../components/icons";
import StatCard from "../components/StatCard";
import { Alert, AVATAR_TONES, PageHeader } from "../components/ui";
import { StaffUser } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useOrganizations } from "../useOrganizations";
import { useTranslation } from "react-i18next";
import { isMockApi } from "../api/client";
import { sessionPortalPath } from "../portalRoutes";

type RoleFilter = "all" | "admin" | "provider";
const ROLE_LABEL = { admin: "City administrator", provider: "Service provider" } as const;

export default function UsersPage() {
  const { t } = useTranslation("staff");
  usePageTitle(t("Staff accounts"));
  const session = getSession();
  const { orgs, orgName, loaded } = useOrganizations();
  const [users, setUsers] = useState<StaffUser[] | null>(null);
  const [filter, setFilter] = useState<RoleFilter>("all");
  const [form, setForm] = useState({ name: "", username: "", password: "", role: "provider" as "admin" | "provider", orgId: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [ok, setOk] = useState("");
  const [loadError, setLoadError] = useState("");

  const load = () => {
    listStaffUsers()
      .then((records) => { setUsers(records); setLoadError(""); })
      .catch((error: unknown) => setLoadError(error instanceof Error ? error.message : "Staff accounts could not be loaded."));
  };
  useEffect(load, []);

  if (!session || session.role !== "admin") {
    return <p>{t("This page is for city administrators.")} <Link className="link" to={session ? sessionPortalPath(session) : "/staff"}>{t("Sign in")}</Link></p>;
  }

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const add = async (e: FormEvent) => {
    e.preventDefault();
    setOk("");
    const res = await createStaffUser({ ...form, orgId: form.role === "provider" ? form.orgId : undefined });
    if ("role" in res && typeof res.role === "string" && "id" in res) {
      setErrors({});
      setOk(t("Account {{username}} created.", { username: res.username }));
      setForm({ name: "", username: "", password: "", role: "provider", orgId: "" });
      setShowPassword(false);
      load();
    } else {
      setErrors(res as Record<string, string>);
    }
  };

  const toggleActive = async (user: StaffUser) => {
    const result = await setStaffUserActive(user.id, user.isActive === false);
    if (typeof result === "string") {
      setErrors({ form: t(result) });
      return;
    }
    setErrors({});
    load();
  };

  const ready = loaded && users !== null;
  const list = users ?? [];
  const admins = list.filter((u) => u.role === "admin");
  const providers = list.filter((u) => u.role === "provider");
  const activeOrganizations = orgs.filter((organization) => organization.isActive !== false);
  const withoutTeam = activeOrganizations.filter((o) => !providers.some((u) => u.orgId === o.id && u.isActive !== false));
  const shown = filter === "all" ? list : list.filter((u) => u.role === filter);
  const err = (k: string) => (errors[k] ? <p role="alert" className="mt-1 text-sm font-medium text-alert">{t(errors[k])}</p> : null);
  const chip = (active: boolean) =>
    `rounded-full px-4 py-2 text-sm font-semibold transition-colors ${active ? "bg-civic text-white" : "text-muted hover:bg-civic-soft hover:text-civic-dark"}`;

  return (
    <div>
      <PageHeader title={t("Staff accounts")} subtitle={t("City administrators and service-provider representatives.")} />
      {loadError && <p role="alert" className="mb-4 text-sm text-alert">{loadError}</p>}

      {ready && (
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard hero label={t("Total accounts")} value={String(list.length)} hint={t("Everyone who can sign in")} />
          <StatCard label={t("City administrators")} value={String(admins.length)} hint={t("Review, assign and close reports")} />
          <StatCard label={t("Service providers")} value={String(providers.length)} hint={t("Do the work and report back")} />
          <StatCard
            label={t("Organizations with a team")}
            value={`${orgs.length - withoutTeam.length} of ${orgs.length}`}
            hint={t(withoutTeam.length === 0 ? "Every organization has a provider account" : "Some have no one to work on reports")}
          />
        </dl>
      )}

      {ready && withoutTeam.length > 0 && (
        <div className="mt-6">
          <Alert tone="info" role="status">
            {t("No provider account yet for: {{organizations}}. Reports assigned to {{them}} cannot be worked on until you add one.", {
              organizations: withoutTeam.map((o) => t(o.name)).join("; "),
              them: t(withoutTeam.length > 1 ? "them" : "it"),
            })}
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-12 xl:items-start">
        <section className="xl:col-span-8" aria-labelledby="accounts-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="accounts-heading" className="text-base font-semibold">{t("All accounts")}</h2>
            {ready && (
              <div className="inline-flex flex-wrap gap-1 rounded-full border border-line bg-white p-1" role="group" aria-label={t("Show accounts")}>
                <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")} className={chip(filter === "all")}>{t("All ({{count}})", { count: list.length })}</button>
                <button type="button" aria-pressed={filter === "admin"} onClick={() => setFilter("admin")} className={chip(filter === "admin")}>{t("Administrators ({{count}})", { count: admins.length })}</button>
                <button type="button" aria-pressed={filter === "provider"} onClick={() => setFilter("provider")} className={chip(filter === "provider")}>{t("Providers ({{count}})", { count: providers.length })}</button>
              </div>
            )}
          </div>

          {!ready ? (
            <p className="text-muted">{t("Loading...")}</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {shown.map((u) => {
                const tone = u.role === "admin" ? AVATAR_TONES[0] : AVATAR_TONES[Math.max(0, orgs.findIndex((o) => o.id === u.orgId)) % AVATAR_TONES.length];
                return (
                  <article key={u.id} className="card rounded-2xl p-5">
                    <div className="flex items-center gap-3">
                      <span aria-hidden className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-lg font-bold ${tone}`}>{u.name.charAt(0).toUpperCase()}</span>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-semibold">{u.name}</h3>
                        <p className="truncate font-mono text-sm text-muted">{u.username}</p>
                      </div>
                      <span className={`pill shrink-0 ${u.role === "admin" ? "bg-civic-soft text-civic-dark" : "bg-info-soft text-info"}`}>{t(ROLE_LABEL[u.role])}</span>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                    <span className={`pill ${u.isActive === false ? "bg-alert-soft text-alert" : "bg-civic-soft text-civic-dark"}`}>{t(u.isActive === false ? "Disabled" : "Active")}</span>
                    <button type="button" className="link text-sm" onClick={() => toggleActive(u)}>{t(u.isActive === false ? "Enable account" : "Disable account")}</button>
                    </div>
                    <p className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-sm text-muted">
                      <Icon name="building" className="h-4 w-4 shrink-0 text-civic" />
                      <span className="truncate">{u.role === "admin" ? t("All organizations") : t(orgName(u.orgId) ?? u.orgId ?? "")}</span>
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <form onSubmit={add} noValidate className="card rounded-2xl p-6 xl:col-span-4">
          <h2 className="text-base font-semibold">{t("Add an account")}</h2>
          <p className="mt-1 text-sm text-muted">{t("Give the person their username and password. They can sign in right away.")}</p>
          {err("form")}

          <label htmlFor="n" className="mt-5 block text-sm font-semibold">{t("Full name")}</label>
          <input id="n" value={form.name} onChange={(e) => set("name", e.target.value)} className="input mt-1" />
          {err("name")}

          <label htmlFor="un" className="mt-4 block text-sm font-semibold">{t("Username")}</label>
          <input id="un" value={form.username} onChange={(e) => set("username", e.target.value)} autoComplete="off" className="input mt-1" />
          {err("username")}

          <label htmlFor="pw" className="mt-4 block text-sm font-semibold">{t(isMockApi ? "Password (at least 8 characters)" : "Password (at least 12 characters)")}</label>
          <div className="relative mt-1">
            <input id="pw" type={showPassword ? "text" : "password"} value={form.password} onChange={(e) => set("password", e.target.value)} autoComplete="new-password" className="input pr-16" />
            <button
              type="button"
              aria-label={t(showPassword ? "Hide password" : "Show password")}
              onClick={() => setShowPassword((v) => !v)}
              className="link absolute right-3 top-1/2 -translate-y-1/2 text-sm"
            >
              {t(showPassword ? "Hide" : "Show")}
            </button>
          </div>
          {err("password")}

          <label htmlFor="role" className="mt-4 block text-sm font-semibold">{t("Role")}</label>
          <select id="role" value={form.role} onChange={(e) => set("role", e.target.value)} className="input mt-1">
            <option value="provider">{t("Service-provider representative")}</option>
            <option value="admin">{t("City administrator")}</option>
          </select>

          {form.role === "provider" && (
            <>
              <label htmlFor="org" className="mt-4 block text-sm font-semibold">{t("Organization")}</label>
              <select id="org" value={form.orgId} onChange={(e) => set("orgId", e.target.value)} className="input mt-1">
                <option value="">{t("Choose...")}</option>
                {activeOrganizations.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
              </select>
              {err("orgId")}
            </>
          )}

          {ok && <div className="mt-4"><Alert tone="success" role="status">{ok}</Alert></div>}
          <button className="btn btn-primary mt-5 w-full">{t("Create account")}</button>
          <p className="mt-3 text-xs text-muted">{t(isMockApi ? "Prototype accounts are stored in this browser only." : "Passwords are sent over HTTPS and hashed by the server before storage.")}</p>
        </form>
      </div>
    </div>
  );
}
