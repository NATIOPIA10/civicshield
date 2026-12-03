import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  dismissAdminPasswordReset,
  getAdminWorkerDetail,
  getAdminWorkersSummary,
  getSession,
  listAdminAuditLogs,
  listAdminPasswordResets,
  listAdminWorkers,
  resetAdminUserPassword,
  updateAdminUser,
} from "../api/client";
import { Icon } from "../components/icons";
import StatCard from "../components/StatCard";
import { Alert, ConfirmDialog, PageHeader, ToastList, ToastMessage } from "../components/ui";
import type {
  AdminWorkersSummary,
  AuditLogEntry,
  PaginatedResult,
  PasswordResetRequestItem,
  WorkerTask,
  WorkerWithStats,
} from "../types";
import { useOrganizations } from "../useOrganizations";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

export default function AdminWorkersPage() {
  const { t } = useTranslation("staff");
  usePageTitle(t("Worker monitoring"));
  const [session] = useState(getSession);
  const { orgs } = useOrganizations();
  const [searchParams, setSearchParams] = useSearchParams();

  const [summary, setSummary] = useState<AdminWorkersSummary | null>(null);
  const [workersPage, setWorkersPage] = useState<PaginatedResult<WorkerWithStats> | null>(null);
  const [resets, setResets] = useState<PasswordResetRequestItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [orgId, setOrgId] = useState(() => searchParams.get("orgId") || "all");
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [taskFilter, setTaskFilter] = useState<"all" | "with_assigned" | "with_completed">("all");
  const [page, setPage] = useState(1);

  const [selectedWorker, setSelectedWorker] = useState<{ worker: WorkerWithStats; tasks: WorkerTask[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [confirmToggle, setConfirmToggle] = useState<WorkerWithStats | null>(null);
  const [toggleBusy, setToggleBusy] = useState(false);

  const [resetTarget, setResetTarget] = useState<{ id: string; name: string; username: string } | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetBusy, setResetBusy] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((tone: ToastMessage["tone"], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, tone, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const loadAll = useCallback(async () => {
    if (!session || session.role !== "admin") return;
    const [sum, pageRes, resetRes, logRes] = await Promise.all([
      getAdminWorkersSummary(session),
      listAdminWorkers(session, { q, orgId, status: statusFilter, taskFilter, page, pageSize: 8 }),
      listAdminPasswordResets(session),
      listAdminAuditLogs(session),
    ]);
    setSummary(sum);
    setWorkersPage(pageRes);
    setResets(resetRes);
    setAuditLogs(logRes.slice(0, 10));
  }, [session, q, orgId, statusFilter, taskFilter, page]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const selectProviderOrg = (id: string) => {
    setOrgId(id);
    setPage(1);
    if (id === "all") {
      searchParams.delete("orgId");
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ orgId: id }, { replace: true });
    }
  };

  const openProfile = async (workerId: string) => {
    if (!session || session.role !== "admin") return;
    setDetailLoading(true);
    const res = await getAdminWorkerDetail(session, workerId);
    setSelectedWorker(res);
    setDetailLoading(false);
  };

  const handleToggleActive = async () => {
    if (!session || !confirmToggle) return;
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
      if (selectedWorker?.worker.id === res.id) openProfile(res.id);
    }
    setConfirmToggle(null);
    await loadAll();
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!session || !resetTarget) return;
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
    await loadAll();
  };

  const handleDismissReset = async (resetId: string) => {
    if (!session) return;
    await dismissAdminPasswordReset(session, resetId);
    pushToast("info", t("Reset request dismissed."));
    await loadAll();
  };

  if (!session || session.role !== "admin") {
    return (
      <div className="card p-6">
        <Alert tone="error" role="alert">
          {t("This page is for city administrators.")}{" "}
          <Link className="link" to="/staff">
            {t("Sign in")}
          </Link>
        </Alert>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t("Worker monitoring")}
        subtitle={t("Monitor service-provider organizations, registered field workers, and task activity across the city.")}
      />

      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <StatCard
          hero
          label={t("Service providers")}
          value={summary ? String(summary.totalOrganizations) : "–"}
          hint={t("Total organizations")}
        />
        <StatCard
          label={t("Total workers")}
          value={summary ? String(summary.totalWorkers) : "–"}
          hint={t("Registered across all providers")}
        />
        <StatCard
          label={t("Active workers")}
          value={summary ? String(summary.activeWorkers) : "–"}
          hint={t("Currently active accounts")}
        />
        <StatCard
          label={t("Inactive workers")}
          value={summary ? String(summary.inactiveWorkers) : "–"}
          hint={t("Deactivated accounts")}
          danger={(summary?.inactiveWorkers ?? 0) > 0}
        />
        <StatCard
          label={t("With assigned tasks")}
          value={summary ? String(summary.workersWithAssignedTasks) : "–"}
          hint={t("Workers holding tasks")}
        />
        <StatCard
          label={t("With completed tasks")}
          value={summary ? String(summary.workersWithCompletedTasks) : "–"}
          hint={t("Workers who finished tasks")}
        />
      </dl>

      {/* Provider breakdown table */}
      <section className="card mt-6 overflow-hidden rounded-2xl" aria-labelledby="provider-workers-table">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 id="provider-workers-table" className="text-base font-semibold">
              {t("Workers by service provider")}
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {t("Select a service provider to inspect its worker roster.")}
            </p>
          </div>
          {orgId !== "all" && (
            <button type="button" onClick={() => selectProviderOrg("all")} className="btn btn-ghost btn-sm">
              {t("Show all providers")}
            </button>
          )}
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
              {!summary && (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-muted">
                    {t("Loading...")}
                  </td>
                </tr>
              )}
              {summary && summary.providers.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-muted">
                    {t("No service-provider organizations yet.")}
                  </td>
                </tr>
              )}
              {summary?.providers.map((row) => {
                const selected = orgId === row.orgId;
                return (
                  <tr
                    key={row.orgId}
                    className={`border-t border-line ${selected ? "bg-civic-soft/40" : "hover:bg-paper"}`}
                  >
                    <td className="px-5 py-3.5 font-semibold">{t(row.organizationName)}</td>
                    <td className="px-5 py-3.5">{row.totalWorkers}</td>
                    <td className="px-5 py-3.5 text-civic-dark font-medium">{row.activeWorkers}</td>
                    <td className="px-5 py-3.5 text-muted">{row.inactiveWorkers}</td>
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => selectProviderOrg(selected ? "all" : row.orgId)}
                        className={`btn btn-sm ${selected ? "btn-primary" : "btn-secondary"}`}
                      >
                        {selected ? t("Selected") : t("View workers")}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Searchable, filterable, paginated worker directory */}
      <section className="card mt-6 overflow-hidden rounded-2xl" aria-labelledby="all-workers-heading">
        <div className="flex flex-wrap items-end justify-between gap-4 p-5">
          <div>
            <h2 id="all-workers-heading" className="text-base font-semibold">
              {t("Registered workers")}
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {workersPage
                ? t("Showing {{shown}} of {{total}} workers", {
                    shown: workersPage.results.length,
                    total: workersPage.count,
                  })
                : t("Loading...")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <label htmlFor="admin-worker-q" className="sr-only">
                {t("Search workers")}
              </label>
              <Icon
                name="search"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              />
              <input
                id="admin-worker-q"
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder={t("Search name, username, position")}
                className="rounded-full border border-line bg-surface py-2 pl-9 pr-4 text-sm focus:border-civic"
              />
            </div>

            <select
              aria-label={t("Filter by organization")}
              value={orgId}
              onChange={(e) => selectProviderOrg(e.target.value)}
              className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium focus:border-civic"
            >
              <option value="all">{t("All organizations")}</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {t(o.name)}
                </option>
              ))}
            </select>

            <select
              aria-label={t("Filter by status")}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "all" | "active" | "inactive");
                setPage(1);
              }}
              className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium focus:border-civic"
            >
              <option value="all">{t("All statuses")}</option>
              <option value="active">{t("Active")}</option>
              <option value="inactive">{t("Inactive")}</option>
            </select>

            <select
              aria-label={t("Filter by tasks")}
              value={taskFilter}
              onChange={(e) => {
                setTaskFilter(e.target.value as "all" | "with_assigned" | "with_completed");
                setPage(1);
              }}
              className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium focus:border-civic"
            >
              <option value="all">{t("All task states")}</option>
              <option value="with_assigned">{t("With assigned tasks")}</option>
              <option value="with_completed">{t("With completed tasks")}</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto border-t border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-paper text-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">{t("Worker")}</th>
                <th className="px-4 py-3 font-semibold">{t("Service provider")}</th>
                <th className="px-4 py-3 font-semibold">{t("Position")}</th>
                <th className="px-4 py-3 font-semibold">{t("Tasks")}</th>
                <th className="px-4 py-3 font-semibold">{t("Status")}</th>
                <th className="px-4 py-3 font-semibold">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {!workersPage && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-muted">
                    {t("Loading...")}
                  </td>
                </tr>
              )}
              {workersPage && workersPage.results.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted">
                    {t("No workers match these filters.")}
                  </td>
                </tr>
              )}
              {workersPage?.results.map((w) => {
                const active = w.isActive !== false;
                return (
                  <tr key={w.id} className="border-t border-line hover:bg-paper">
                    <td className="px-4 py-3">
                      <p className="font-semibold">{w.name}</p>
                      <p className="font-mono text-xs text-muted">{w.username}</p>
                    </td>
                    <td className="px-4 py-3">{t(w.organizationName || w.orgId || "—")}</td>
                    <td className="px-4 py-3">{w.position || "—"}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold">{w.assignedTasksCount}</span>{" "}
                      <span className="text-muted">
                        ({w.completedTasksCount} {t("completed")})
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`pill ${
                          active ? "bg-civic-soft text-civic-dark" : "bg-alert-soft text-alert"
                        }`}
                      >
                        {active ? t("Active") : t("Inactive")}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => openProfile(w.id)} className="btn btn-ghost btn-sm">
                          {t("Profile")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmToggle(w)}
                          className={`btn btn-sm ${active ? "btn-danger" : "btn-secondary"}`}
                        >
                          {active ? t("Deactivate") : t("Activate")}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {workersPage && workersPage.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm">
            <span className="text-muted">
              {t("Page {{page}} of {{total}}", { page: workersPage.page, total: workersPage.totalPages })}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={workersPage.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="btn btn-ghost btn-sm"
              >
                {t("Previous")}
              </button>
              <button
                type="button"
                disabled={workersPage.page >= workersPage.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="btn btn-ghost btn-sm"
              >
                {t("Next")}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Worker Profile Details Panel */}
      {(detailLoading || selectedWorker) && (
        <section className="card mt-6 rounded-2xl p-6" aria-labelledby="worker-profile-heading">
          {detailLoading || !selectedWorker ? (
            <p className="text-sm text-muted">{t("Loading worker profile...")}</p>
          ) : (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                <div>
                  <h2 id="worker-profile-heading" className="text-lg font-bold">
                    {selectedWorker.worker.name}
                  </h2>
                  <p className="text-sm text-muted">
                    @{selectedWorker.worker.username} · {selectedWorker.worker.position || t("Worker")} ·{" "}
                    {t(selectedWorker.worker.organizationName || selectedWorker.worker.orgId || "")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetTarget({
                        id: selectedWorker.worker.id,
                        name: selectedWorker.worker.name,
                        username: selectedWorker.worker.username,
                      });
                      setNewPassword("");
                      setResetError("");
                    }}
                    className="btn btn-secondary btn-sm"
                  >
                    {t("Reset password")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedWorker(null)}
                    className="btn btn-ghost btn-sm"
                  >
                    {t("Close")}
                  </button>
                </div>
              </div>

              <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted">{t("Email")}</dt>
                  <dd className="mt-1 font-medium">{selectedWorker.worker.email || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{t("Phone")}</dt>
                  <dd className="mt-1 font-medium">{selectedWorker.worker.phone || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{t("Assigned / Pending / Completed")}</dt>
                  <dd className="mt-1 font-medium">
                    {selectedWorker.worker.assignedTasksCount} /{" "}
                    {selectedWorker.worker.pendingTasksCount + selectedWorker.worker.inProgressTasksCount} /{" "}
                    {selectedWorker.worker.completedTasksCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{t("Last sign in")}</dt>
                  <dd className="mt-1 font-medium">
                    {selectedWorker.worker.lastLogin
                      ? new Date(selectedWorker.worker.lastLogin).toLocaleString()
                      : t("Never")}
                  </dd>
                </div>
              </dl>

              <h3 className="mt-6 text-sm font-semibold">{t("Worker tasks")}</h3>
              {selectedWorker.tasks.length === 0 ? (
                <p className="mt-2 text-sm text-muted">{t("No tasks assigned to this worker yet.")}</p>
              ) : (
                <ul className="mt-2 grid gap-2">
                  {selectedWorker.tasks.map((task) => (
                    <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-paper px-4 py-2.5 text-sm">
                      <span>{task.title}</span>
                      <span className="text-xs text-muted">
                        {task.status.replace("_", " ")} {task.isOverdue ? `· ${t("Overdue")}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {/* Password Reset Requests & Recent Audit Log */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card rounded-2xl p-5">
          <h2 className="text-base font-semibold">{t("Password reset requests")}</h2>
          {resets.length === 0 ? (
            <p className="mt-3 text-sm text-muted">{t("No pending password reset requests.")}</p>
          ) : (
            <ul className="mt-3 grid gap-3">
              {resets.map((r) => (
                <li key={r.id} className="rounded-xl border border-line bg-paper p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      {r.userName || r.identifier} <span className="font-mono text-xs text-muted">({r.identifier})</span>
                    </span>
                    <div className="flex gap-2">
                      {r.userId && (
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget({
                              id: r.userId!,
                              name: r.userName || r.identifier,
                              username: r.identifier,
                            });
                            setNewPassword("");
                            setResetError("");
                          }}
                          className="btn btn-secondary btn-sm"
                        >
                          {t("Reset password")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDismissReset(r.id)}
                        className="btn btn-ghost btn-sm"
                      >
                        {t("Dismiss")}
                      </button>
                    </div>
                  </div>
                  {r.reason && <p className="mt-1 text-xs text-muted">{r.reason}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card rounded-2xl p-5">
          <h2 className="text-base font-semibold">{t("Recent account audit log")}</h2>
          {auditLogs.length === 0 ? (
            <p className="mt-3 text-sm text-muted">{t("No audit events recorded yet.")}</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-xs">
              {auditLogs.map((log) => (
                <li key={log.id} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="font-semibold">{log.action}</span>{" "}
                    <span className="text-muted">by {log.actorUsername || "system"}</span>
                  </span>
                  <span className="text-muted">{new Date(log.createdAt).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleResetPassword} className="card w-full max-w-md rounded-2xl p-6 shadow-xl">
            <h2 className="text-lg font-bold">{t("Reset password for {{name}}", { name: resetTarget.name })}</h2>
            <label htmlFor="admin-rp-pw" className="mt-4 block text-sm font-semibold">
              {t("New temporary password")}
            </label>
            <div className="relative mt-1">
              <input
                id="admin-rp-pw"
                type={showResetPw ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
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
            ? t("Activate worker account")
            : t("Deactivate worker account")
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
