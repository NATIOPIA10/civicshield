import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  createStaffUser,
  getSession,
  isLiveBackendEnabled,
  listStaffUsers,
  resetAdminUserPassword,
  updateAdminUser,
} from "../api/client";
import {
  hasNonLetterNameChars,
  sanitizeFullNameInput,
} from "../accountValidation";
import { EthiopianPhoneInput } from "../components/EthiopianPhoneInput";
import { Icon } from "../components/icons";
import { PasswordStrength } from "../components/PasswordStrength";
import StatCard from "../components/StatCard";
import { Alert, AVATAR_TONES, ConfirmDialog, PageHeader, ToastList, ToastMessage } from "../components/ui";
import { StaffRole, StaffUser } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useOrganizations } from "../useOrganizations";
import { useTranslation } from "react-i18next";

type RoleFilter = "all" | "admin" | "provider" | "worker";
const ROLE_LABEL: Record<StaffRole, string> = {
  admin: "City administrator",
  provider: "Service provider",
  worker: "Field worker",
};

export default function UsersPage() {
  const { t } = useTranslation("staff");
  usePageTitle(t("Staff accounts"));
  const session = getSession();
  const { orgs, orgName, loaded } = useOrganizations();
  const [users, setUsers] = useState<StaffUser[] | null>(null);
  const [filter, setFilter] = useState<RoleFilter>("all");
  const [form, setForm] = useState({
    name: "",
    username: "",
    password: "",
    role: "provider" as StaffRole,
    orgId: "",
    email: "",
    phone: "",
    position: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [nameHint, setNameHint] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [ok, setOk] = useState("");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [confirmToggle, setConfirmToggle] = useState<StaffUser | null>(null);
  const [toggleBusy, setToggleBusy] = useState(false);

  const [resetTarget, setResetTarget] = useState<StaffUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetBusy, setResetBusy] = useState(false);

  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    username: "",
    role: "provider" as StaffRole,
    orgId: "",
    position: "",
    phone: "",
    email: "",
    password: "",
  });
  const [showEditPw, setShowEditPw] = useState(false);
  const [editError, setEditError] = useState("");
  const [editBusy, setEditBusy] = useState(false);

  const pushToast = useCallback((tone: ToastMessage["tone"], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, tone, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const load = useCallback(() => {
    listStaffUsers().then(setUsers);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!session || session.role !== "admin") {
    return (
      <p>
        {t("This page is for city administrators.")}{" "}
        <Link className="link" to="/staff">
          {t("Sign in")}
        </Link>
      </p>
    );
  }

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setOk("");
    const res = await createStaffUser({
      ...form,
      orgId: form.role === "admin" ? undefined : form.orgId,
    });
    if ("role" in res && typeof res.role === "string" && "id" in res) {
      setErrors({});
      setOk(t("Account {{username}} created.", { username: res.username }));
      setForm({
        name: "",
        username: "",
        password: "",
        role: "provider",
        orgId: "",
        email: "",
        phone: "",
        position: "",
      });
      setShowPassword(false);
      setNameHint("");
      load();
    } else {
      setErrors(res as Record<string, string>);
    }
  };

  const handleToggleActive = async () => {
    if (!confirmToggle) return;
    setToggleBusy(true);
    const nextActive = confirmToggle.isActive === false;
    const res = await updateAdminUser(session, confirmToggle.id, { isActive: nextActive });
    setToggleBusy(false);
    if (typeof res === "string") {
      pushToast("error", t(res));
    } else {
      pushToast(
        "success",
        nextActive
          ? t("{{name}} has been activated.", { name: res.name })
          : t("{{name}} has been deactivated.", { name: res.name })
      );
      load();
    }
    setConfirmToggle(null);
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetBusy(true);
    setResetError("");
    const res = await resetAdminUserPassword(session, resetTarget.id, newPassword);
    setResetBusy(false);
    if (!res.ok) {
      setResetError(t(res.error));
      return;
    }
    pushToast("success", t("Password reset for {{username}}.", { username: resetTarget.username }));
    setResetTarget(null);
    setNewPassword("");
    setShowResetPw(false);
    load();
  };

  const openEditModal = (u: StaffUser) => {
    setEditingUser(u);
    setEditForm({
      name: u.name,
      username: u.username,
      role: u.role,
      orgId: u.orgId ?? orgs[0]?.id ?? "",
      position: u.position ?? "",
      phone: u.phone ?? "",
      email: u.email ?? "",
      password: u.visiblePassword ?? "",
    });
    setShowEditPw(false);
    setEditError("");
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditBusy(true);
    setEditError("");
    const res = await updateAdminUser(session, editingUser.id, {
      name: editForm.name,
      username: editForm.username,
      role: editForm.role,
      orgId: editForm.role === "admin" ? undefined : editForm.orgId,
      position: editForm.position,
      phone: editForm.phone,
      email: editForm.email,
      ...(editForm.password.trim() ? { password: editForm.password } : {}),
    });
    setEditBusy(false);
    if (typeof res === "string") {
      setEditError(t(res));
      return;
    }
    pushToast("success", t("Updated {{name}}.", { name: res.name }));
    setUsers((prev) => (prev ? prev.map((u) => (u.id === res.id ? res : u)) : prev));
    setEditingUser(null);
    load();
  };

  const ready = loaded && users !== null;
  const list = users ?? [];
  const admins = list.filter((u) => u.role === "admin");
  const providers = list.filter((u) => u.role === "provider");
  const workers = list.filter((u) => u.role === "worker");
  const withoutTeam = orgs.filter((o) => !providers.some((u) => u.orgId === o.id));
  const shown = filter === "all" ? list : list.filter((u) => u.role === filter);
  const err = (k: string) =>
    errors[k] ? (
      <p role="alert" className="mt-1 text-sm font-medium text-alert">
        {t(errors[k])}
      </p>
    ) : null;
  const chip = (active: boolean) =>
    `rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
      active ? "bg-civic text-white" : "text-muted hover:bg-civic-soft hover:text-civic-dark"
    }`;

  return (
    <div>
      <PageHeader
        title={t("Staff accounts")}
        subtitle={t("City administrators and service-provider representatives.")}
      />

      {ready && (
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            hero
            label={t("Total accounts")}
            value={String(list.length)}
            hint={t("Everyone who can sign in")}
          />
          <StatCard
            label={t("City administrators")}
            value={String(admins.length)}
            hint={t("Review, assign and close reports")}
          />
          <StatCard
            label={t("Service providers")}
            value={String(providers.length)}
            hint={t("Do the work and report back")}
          />
          <StatCard
            label={t("Organizations with a team")}
            value={`${orgs.length - withoutTeam.length} of ${orgs.length}`}
            hint={t(
              withoutTeam.length === 0
                ? "Every organization has a provider account"
                : "Some have no one to work on reports"
            )}
          />
        </dl>
      )}

      {ready && withoutTeam.length > 0 && (
        <div className="mt-6">
          <Alert tone="info" role="status">
            {t(
              "No provider account yet for: {{organizations}}. Reports assigned to {{them}} cannot be worked on until you add one.",
              {
                organizations: withoutTeam.map((o) => t(o.name)).join("; "),
                them: t(withoutTeam.length > 1 ? "them" : "it"),
              }
            )}
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-12 xl:items-start">
        <section className="xl:col-span-8" aria-labelledby="accounts-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="accounts-heading" className="text-base font-semibold">
              {t("All accounts")}
            </h2>
            {ready && (
              <div
                className="inline-flex flex-wrap gap-1 rounded-full border border-line bg-surface p-1"
                role="group"
                aria-label={t("Show accounts")}
              >
                <button
                  type="button"
                  aria-pressed={filter === "all"}
                  onClick={() => setFilter("all")}
                  className={chip(filter === "all")}
                >
                  {t("All ({{count}})", { count: list.length })}
                </button>
                <button
                  type="button"
                  aria-pressed={filter === "admin"}
                  onClick={() => setFilter("admin")}
                  className={chip(filter === "admin")}
                >
                  {t("Administrators ({{count}})", { count: admins.length })}
                </button>
                <button
                  type="button"
                  aria-pressed={filter === "provider"}
                  onClick={() => setFilter("provider")}
                  className={chip(filter === "provider")}
                >
                  {t("Providers ({{count}})", { count: providers.length })}
                </button>
                {workers.length > 0 && (
                  <button
                    type="button"
                    aria-pressed={filter === "worker"}
                    onClick={() => setFilter("worker")}
                    className={chip(filter === "worker")}
                  >
                    {t("Workers ({{count}})", { count: workers.length })}
                  </button>
                )}
              </div>
            )}
          </div>

          {!ready ? (
            <p className="text-muted">{t("Loading...")}</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {shown.map((u) => {
                const tone =
                  u.role === "admin"
                    ? AVATAR_TONES[0]
                    : AVATAR_TONES[Math.max(0, orgs.findIndex((o) => o.id === u.orgId)) % AVATAR_TONES.length];
                const active = u.isActive !== false;
                const isSelf = u.id === session.id || u.username === session.username;
                return (
                  <article key={u.id} className="card rounded-2xl p-5">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden
                        className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-lg font-bold ${tone}`}
                      >
                        {u.name.charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-semibold">{u.name}</h3>
                        <p className="truncate font-mono text-sm text-muted">{u.username}</p>
                      </div>
                      <span
                        className={`pill shrink-0 ${
                          u.role === "admin"
                            ? "bg-civic-soft text-civic-dark"
                            : u.role === "provider"
                              ? "bg-info-soft text-info"
                              : "bg-signal-soft text-signal"
                        }`}
                      >
                        {t(ROLE_LABEL[u.role])}
                      </span>
                    </div>
                    <p className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-sm text-muted">
                      <Icon name="building" className="h-4 w-4 shrink-0 text-civic" />
                      <span className="truncate">
                        {u.role === "admin"
                          ? t("All organizations")
                          : t(orgName(u.orgId) ?? u.organizationName ?? u.orgId ?? "")}
                      </span>
                      {!active && (
                        <span className="pill ml-auto bg-alert-soft text-alert">{t("Inactive")}</span>
                      )}
                    </p>
                    {(u.position || u.phone || u.email) && (
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                        {u.position && <span>{u.position}</span>}
                        {u.phone && <span>{u.phone}</span>}
                        {u.email && <span className="truncate">{u.email}</span>}
                      </div>
                    )}
                    <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2">
                        <Icon name="key" className="h-3.5 w-3.5 shrink-0 text-civic" />
                        <span className="font-semibold text-muted">{t("Password")}:</span>
                        <span className="truncate font-mono font-semibold text-ink">
                          {revealedIds[u.id]
                            ? u.visiblePassword || t("Not stored (reset to set)")
                            : "••••••••"}
                        </span>
                      </span>
                      <button
                        type="button"
                        aria-label={t(revealedIds[u.id] ? "Hide password for {{name}}" : "Show password for {{name}}", { name: u.name })}
                        onClick={() =>
                          setRevealedIds((prev) => ({ ...prev, [u.id]: !prev[u.id] }))
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-semibold text-civic hover:bg-civic-soft"
                      >
                        <Icon name={revealedIds[u.id] ? "eyeOff" : "eye"} className="h-3.5 w-3.5" />
                        {revealedIds[u.id] ? t("Hide") : t("Show")}
                      </button>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                      <button
                        type="button"
                        onClick={() => openEditModal(u)}
                        className="btn btn-secondary btn-sm"
                      >
                        {t("Edit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget(u);
                          setNewPassword("");
                          setResetError("");
                        }}
                        className="btn btn-ghost btn-sm"
                      >
                        {t("Reset password")}
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => setConfirmToggle(u)}
                          className={`btn btn-sm ${active ? "btn-danger" : "btn-secondary"}`}
                        >
                          {active ? t("Deactivate") : t("Activate")}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <form onSubmit={add} noValidate className="card rounded-2xl p-6 xl:col-span-4">
          <h2 className="text-base font-semibold">{t("Add an account")}</h2>
          <p className="mt-1 text-sm text-muted">
            {t("Give the person their username and password. They can sign in right away.")}
          </p>

          <label htmlFor="n" className="mt-5 block text-sm font-semibold">
            {t("Full name")}
          </label>
          <input
            id="n"
            value={form.name}
            onChange={(e) => {
              const raw = e.target.value;
              setNameHint(
                hasNonLetterNameChars(raw)
                  ? "Only letters (A–Z, a–z) and spaces are allowed."
                  : ""
              );
              set("name", sanitizeFullNameInput(raw));
              setErrors((prev) => ({ ...prev, name: "" }));
            }}
            placeholder="e.g. Sara Bekele"
            className="input mt-1"
          />
          {nameHint && !errors.name && <p className="mt-1 text-xs text-signal">{nameHint}</p>}
          {err("name")}

          <label htmlFor="un" className="mt-4 block text-sm font-semibold">
            {t("Username")}
          </label>
          <input
            id="un"
            value={form.username}
            onChange={(e) => {
              set("username", e.target.value);
              setErrors((prev) => ({ ...prev, username: "" }));
            }}
            autoComplete="off"
            className="input mt-1"
          />
          {(() => {
            const clean = form.username.trim();
            if (!clean || errors.username) return null;
            if (/\s/.test(clean)) {
              return <p className="mt-1 text-xs text-alert">{t("Username cannot contain spaces.")}</p>;
            }
            const taken = list.some((u) => u.username.toLowerCase() === clean.toLowerCase());
            return taken ? (
              <p className="mt-1 text-xs text-alert">{t("This username is already taken.")}</p>
            ) : (
              <p className="mt-1 text-xs text-civic-dark">Username is available.</p>
            );
          })()}
          {err("username")}

          <label htmlFor="ph" className="mt-4 block text-sm font-semibold">
            {t("Phone number")}
          </label>
          <EthiopianPhoneInput
            id="ph"
            value={form.phone}
            invalid={Boolean(errors.phone)}
            onChange={(val) => {
              set("phone", val);
              setErrors((prev) => ({ ...prev, phone: "" }));
            }}
          />
          {err("phone")}

          <label htmlFor="em" className="mt-4 block text-sm font-semibold">
            {t("Email address")}
          </label>
          <input
            id="em"
            type="email"
            value={form.email}
            onChange={(e) => {
              set("email", e.target.value);
              setErrors((prev) => ({ ...prev, email: "" }));
            }}
            placeholder="name@example.com"
            autoComplete="email"
            className="input mt-1"
          />
          {err("email")}

          <label htmlFor="pw" className="mt-4 block text-sm font-semibold">
            {t("Password (at least 8 characters)")}
          </label>
          <div className="relative mt-1">
            <input
              id="pw"
              type={showPassword ? "text" : "password"}
              value={form.password}
              onChange={(e) => {
                set("password", e.target.value);
                setErrors((prev) => ({ ...prev, password: "" }));
              }}
              autoComplete="new-password"
              className="input pr-16"
            />
            <button
              type="button"
              aria-label={t(showPassword ? "Hide password" : "Show password")}
              onClick={() => setShowPassword((v) => !v)}
              className="link absolute right-3 top-1/2 -translate-y-1/2 text-sm"
            >
              {t(showPassword ? "Hide" : "Show")}
            </button>
          </div>
          <PasswordStrength
            password={form.password}
            onSuggest={(suggested) => {
              set("password", suggested);
              setShowPassword(true);
              setErrors((prev) => ({ ...prev, password: "" }));
            }}
          />
          {err("password")}

          <label htmlFor="role" className="mt-4 block text-sm font-semibold">
            {t("Role")}
          </label>
          <select id="role" value={form.role} onChange={(e) => set("role", e.target.value)} className="input mt-1">
            <option value="provider">{t("Service-provider representative")}</option>
            <option value="admin">{t("City administrator")}</option>
            <option value="worker">{t("Field worker")}</option>
          </select>

          {form.role !== "admin" && (
            <>
              <label htmlFor="org" className="mt-4 block text-sm font-semibold">
                {t("Organization")}
              </label>
              <select id="org" value={form.orgId} onChange={(e) => set("orgId", e.target.value)} className="input mt-1">
                <option value="">{t("Choose...")}</option>
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {t(o.name)}
                  </option>
                ))}
              </select>
              {err("orgId")}
            </>
          )}

          {ok && (
            <div className="mt-4">
              <Alert tone="success" role="status">
                {ok}
              </Alert>
            </div>
          )}
          <button className="btn btn-primary mt-5 w-full">{t("Create account")}</button>
          {!isLiveBackendEnabled() && (
            <p className="mt-3 text-xs text-muted">
              {t("In this prototype, accounts and passwords stay in your browser only.")}
            </p>
          )}
        </form>
      </div>

      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-staff-heading">
          <form onSubmit={handleSaveEdit} className="card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6 shadow-xl">
            <h2 id="edit-staff-heading" className="text-lg font-bold">
              {t("Edit staff account: {{name}}", { name: editingUser.name })}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-muted">@{editingUser.username}</p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="eu-name" className="block text-xs font-semibold">
                  {t("Full name")}
                </label>
                <input
                  id="eu-name"
                  value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                  className="input mt-1 text-sm"
                />
              </div>
              <div>
                <label htmlFor="eu-username" className="block text-xs font-semibold">
                  {t("Username")}
                </label>
                <input
                  id="eu-username"
                  value={editForm.username}
                  onChange={(e) => setEditForm((f) => ({ ...f, username: e.target.value }))}
                  className="input mt-1 text-sm"
                />
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="eu-role" className="block text-xs font-semibold">
                  {t("Role")}
                </label>
                <select
                  id="eu-role"
                  value={editForm.role}
                  onChange={(e) => setEditForm((f) => ({ ...f, role: e.target.value as StaffRole }))}
                  className="input mt-1 text-sm"
                >
                  <option value="provider">{t("Service-provider representative")}</option>
                  <option value="admin">{t("City administrator")}</option>
                  <option value="worker">{t("Field worker")}</option>
                </select>
              </div>
              {editForm.role !== "admin" && (
                <div>
                  <label htmlFor="eu-org" className="block text-xs font-semibold">
                    {t("Organization")}
                  </label>
                  <select
                    id="eu-org"
                    value={editForm.orgId}
                    onChange={(e) => setEditForm((f) => ({ ...f, orgId: e.target.value }))}
                    className="input mt-1 text-sm"
                  >
                    {orgs.map((o) => (
                      <option key={o.id} value={o.id}>
                        {t(o.name)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="eu-pos" className="block text-xs font-semibold">
                  {t("Position")}
                </label>
                <input
                  id="eu-pos"
                  value={editForm.position}
                  onChange={(e) => setEditForm((f) => ({ ...f, position: e.target.value }))}
                  className="input mt-1 text-sm"
                />
              </div>
              <div>
                <label htmlFor="eu-phone" className="block text-xs font-semibold">
                  {t("Phone")}
                </label>
                <input
                  id="eu-phone"
                  value={editForm.phone}
                  onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                  className="input mt-1 text-sm"
                />
              </div>
            </div>

            <div className="mt-3">
              <label htmlFor="eu-email" className="block text-xs font-semibold">
                {t("Email address")}
              </label>
              <input
                id="eu-email"
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                className="input mt-1 text-sm"
              />
            </div>

            <div className="mt-3">
              <label htmlFor="eu-pw" className="block text-xs font-semibold">
                {t("Password (at least 8 characters)")}
              </label>
              <div className="relative mt-1">
                <input
                  id="eu-pw"
                  type={showEditPw ? "text" : "password"}
                  value={editForm.password}
                  onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder={t("Leave empty to keep current password")}
                  className="input pr-12 text-sm"
                />
                <button
                  type="button"
                  aria-label={t(showEditPw ? "Hide password" : "Show password")}
                  onClick={() => setShowEditPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
                >
                  <Icon name={showEditPw ? "eyeOff" : "eye"} className="h-5 w-5" />
                </button>
              </div>
            </div>

            {editError && (
              <div className="mt-3">
                <Alert tone="error" role="alert">
                  {editError}
                </Alert>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setEditingUser(null)} className="btn btn-ghost btn-sm">
                {t("Cancel")}
              </button>
              <button type="submit" disabled={editBusy} className="btn btn-primary btn-sm">
                {editBusy ? t("Saving...") : t("Save changes")}
              </button>
            </div>
          </form>
        </div>
      )}

      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleResetPassword} className="card w-full max-w-md rounded-2xl p-6 shadow-xl">
            <h2 className="text-lg font-bold">{t("Reset password for {{name}}", { name: resetTarget.name })}</h2>
            <label htmlFor="u-rp-pw" className="mt-4 block text-sm font-semibold">
              {t("New temporary password")}
            </label>
            <div className="relative mt-1">
              <input
                id="u-rp-pw"
                type={showResetPw ? "text" : "password"}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setResetError("");
                }}
                className="input pr-12"
              />
              <button
                type="button"
                aria-label={t(showResetPw ? "Hide password" : "Show password")}
                onClick={() => setShowResetPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
              >
                <Icon name={showResetPw ? "eyeOff" : "eye"} className="h-5 w-5" />
              </button>
            </div>
            <PasswordStrength
              password={newPassword}
              onSuggest={(suggested) => {
                setNewPassword(suggested);
                setShowResetPw(true);
                setResetError("");
              }}
            />
            {resetError && <div className="mt-3"><Alert tone="error" role="alert">{resetError}</Alert></div>}
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setResetTarget(null)} className="btn btn-ghost btn-sm">{t("Cancel")}</button>
              <button type="submit" disabled={resetBusy} className="btn btn-primary btn-sm">{resetBusy ? t("Resetting...") : t("Reset password")}</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmToggle)}
        title={
          confirmToggle?.isActive === false
            ? t("Activate account")
            : t("Deactivate account")
        }
        message={
          confirmToggle?.isActive === false
            ? t("Allow {{name}} (@{{username}}) to sign in again?", {
                name: confirmToggle?.name ?? "",
                username: confirmToggle?.username ?? "",
              })
            : t("Deactivating {{name}} (@{{username}}) will block them from signing in.", {
                name: confirmToggle?.name ?? "",
                username: confirmToggle?.username ?? "",
              })
        }
        confirmLabel={confirmToggle?.isActive === false ? t("Activate") : t("Deactivate")}
        danger={confirmToggle?.isActive !== false}
        busy={toggleBusy}
        onConfirm={handleToggleActive}
        onCancel={() => setConfirmToggle(null)}
      />

      <ToastList toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))} />
    </div>
  );
}
