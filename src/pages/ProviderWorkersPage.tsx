import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  createProviderTask,
  createProviderWorker,
  getProviderWorkerDetail,
  getSession,
  listProviderPasswordResets,
  listProviderWorkerPerformance,
  listProviderWorkers,
  resetProviderWorkerPassword,
  updateProviderWorker,
} from "../api/client";
import { Icon } from "../components/icons";
import StatCard from "../components/StatCard";
import { Alert, ConfirmDialog, PageHeader, ToastList, ToastMessage } from "../components/ui";
import type {
  PasswordResetRequestItem,
<<<<<<< HEAD
  WorkerPerformanceResult,
=======
  WorkerDutyStatus,
>>>>>>> main
  WorkerTask,
  WorkerTaskPriority,
  WorkerWithStats,
} from "../types";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";
import { AvailabilityBadge } from "../worker/components/StatusBadge";

type StatusFilter = "all" | "active" | "inactive";

const TASK_TONE = {
  pending: "bg-signal-soft text-signal",
  in_progress: "bg-info-soft text-info",
  completed: "bg-civic-soft text-civic-dark",
} as const;

export default function ProviderWorkersPage() {
  const { t } = useTranslation("staff");
  usePageTitle(t("Worker management"));
  const [session] = useState(getSession);

  const [workers, setWorkers] = useState<WorkerWithStats[] | null>(null);
  const [performance, setPerformance] = useState<WorkerPerformanceResult | null>(null);
  const [resets, setResets] = useState<PasswordResetRequestItem[]>([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Create worker form
  const [createForm, setCreateForm] = useState({
    name: "",
    username: "",
    password: "",
    phone: "",
    email: "",
    position: "",
  });
  const [showCreatePw, setShowCreatePw] = useState(false);
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [createBusy, setCreateBusy] = useState(false);

  // Selected worker detail + tasks
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ worker: WorkerWithStats; tasks: WorkerTask[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Edit worker modal
  const [editingWorker, setEditingWorker] = useState<WorkerWithStats | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    phone: "",
    email: "",
    position: "",
    availability: "on_duty" as WorkerDutyStatus,
    shift: "",
    kebele: "",
  });
  const [editError, setEditError] = useState("");
  const [editBusy, setEditBusy] = useState(false);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<WorkerWithStats | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetBusy, setResetBusy] = useState(false);

  // Toggle active confirmation
  const [confirmToggle, setConfirmToggle] = useState<WorkerWithStats | null>(null);
  const [toggleBusy, setToggleBusy] = useState(false);

  // Assign task form
  const [taskForm, setTaskForm] = useState({
    title: "",
    description: "",
    reportRef: "",
    priority: "medium" as WorkerTaskPriority,
    dueDate: "",
  });
  const [taskError, setTaskError] = useState("");
  const [taskBusy, setTaskBusy] = useState(false);

  const pushToast = useCallback((tone: ToastMessage["tone"], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, tone, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const loadWorkers = useCallback(async () => {
    if (!session || session.role !== "provider") return;
    const [list, resetList, perf] = await Promise.all([
      listProviderWorkers(session, { q, status: statusFilter }),
      listProviderPasswordResets(session),
      listProviderWorkerPerformance(session),
    ]);
    setWorkers(list);
    setResets(resetList);
    setPerformance(perf);
  }, [session, q, statusFilter]);

  useEffect(() => {
    loadWorkers();
  }, [loadWorkers]);

  const openDetail = async (workerId: string) => {
    if (!session || session.role !== "provider") return;
    setSelectedId(workerId);
    setDetailLoading(true);
    const res = await getProviderWorkerDetail(session, workerId);
    setDetail(res);
    setDetailLoading(false);
  };

  if (!session || session.role !== "provider") {
    return (
      <div className="card p-6">
        <Alert tone="error" role="alert">
          {t("This page is only for service providers.")}{" "}
          <Link className="link" to="/staff">
            {t("Back to staff home")}
          </Link>
        </Alert>
      </div>
    );
  }

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateBusy(true);
    setCreateErrors({});
    const res = await createProviderWorker(session, createForm);
    setCreateBusy(false);
    if ("id" in res && typeof res.id === "string") {
      pushToast("success", t("Worker {{username}} created.", { username: res.username }));
      setCreateForm({ name: "", username: "", password: "", phone: "", email: "", position: "" });
      setShowCreatePw(false);
      await loadWorkers();
    } else {
      setCreateErrors(res as Record<string, string>);
    }
  };

  const startEdit = (w: WorkerWithStats) => {
    setEditingWorker(w);
    setEditForm({
      name: w.name,
      phone: w.phone ?? "",
      email: w.email ?? "",
      position: w.position ?? "",
      availability: w.availability ?? "on_duty",
      shift: w.shift ?? "Day (08:00 – 17:00)",
      kebele: w.kebele ?? "",
    });
    setEditError("");
  };

  const handleEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingWorker) return;
    setEditBusy(true);
    setEditError("");
    const res = await updateProviderWorker(session, editingWorker.id, editForm);
    setEditBusy(false);
    if (typeof res === "string") {
      setEditError(t(res));
      return;
    }
    pushToast("success", t("Updated {{name}}.", { name: res.name }));
    setEditingWorker(null);
    await loadWorkers();
    if (selectedId === res.id) openDetail(res.id);
  };

  const handleToggleActive = async () => {
    if (!confirmToggle) return;
    setToggleBusy(true);
    const nextActive = confirmToggle.isActive === false;
    const res = await updateProviderWorker(session, confirmToggle.id, { isActive: nextActive });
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
      if (selectedId === res.id) openDetail(res.id);
    }
    setConfirmToggle(null);
    await loadWorkers();
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetBusy(true);
    setResetError("");
    const res = await resetProviderWorkerPassword(session, resetTarget.id, newPassword);
    setResetBusy(false);
    if (!res.ok) {
      setResetError(t(res.error));
      return;
    }
    pushToast("success", t("Password reset for {{username}}.", { username: resetTarget.username }));
    setResetTarget(null);
    setNewPassword("");
    setShowResetPw(false);
    await loadWorkers();
  };

  const handleAssignTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setTaskBusy(true);
    setTaskError("");
    const res = await createProviderTask(session, {
      title: taskForm.title,
      description: taskForm.description,
      reportRef: taskForm.reportRef,
      assignedToId: detail.worker.id,
      priority: taskForm.priority,
      dueDate: taskForm.dueDate ? new Date(taskForm.dueDate).toISOString() : null,
    });
    setTaskBusy(false);
    if (typeof res === "string") {
      setTaskError(t(res));
      return;
    }
    pushToast("success", t("Task assigned to {{name}}.", { name: detail.worker.name }));
    setTaskForm({ title: "", description: "", reportRef: "", priority: "medium", dueDate: "" });
    await openDetail(detail.worker.id);
    await loadWorkers();
  };

  const list = workers ?? [];
  const activeCount = list.filter((w) => w.isActive !== false).length;
  const inactiveCount = list.length - activeCount;
  const totalTasks = list.reduce((sum, w) => sum + w.assignedTasksCount, 0);
  const completedTasks = list.reduce((sum, w) => sum + w.completedTasksCount, 0);

  const fieldErr = (k: string) =>
    createErrors[k] ? (
      <p role="alert" className="mt-1 text-sm font-medium text-alert">
        {t(createErrors[k])}
      </p>
    ) : null;

  return (
    <div>
      <PageHeader
        title={t("Worker management")}
        subtitle={t("Create, manage, and assign tasks to field workers in {{organization}}.", {
          organization: session.organizationName || session.name,
        })}
      />

      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          hero
          label={t("Organization workers")}
          value={workers === null ? "–" : String(list.length)}
          hint={t("Workers belonging to your organization")}
        />
        <StatCard
          label={t("Active workers")}
          value={workers === null ? "–" : String(activeCount)}
          hint={t("Can sign in and receive tasks")}
        />
        <StatCard
          label={t("Inactive workers")}
          value={workers === null ? "–" : String(inactiveCount)}
          hint={t("Temporarily deactivated accounts")}
        />
        <StatCard
          label={t("Assigned tasks")}
          value={workers === null ? "–" : String(totalTasks)}
          hint={t("{{count}} completed", { count: completedTasks })}
        />
      </dl>

      {resets.length > 0 && (
        <div className="mt-6">
          <Alert tone="info" role="status">
            {t("{{count}} worker(s) requested a password reset:", { count: resets.length })}{" "}
            {resets.map((r) => r.userName || r.identifier).join(", ")}.
          </Alert>
        </div>
      )}

      {/* Worker performance ranking */}
      {performance && performance.results.length > 0 && (
        <section className="mt-6 card rounded-2xl p-6" aria-labelledby="performance-heading">
          <div className="flex flex-wrap items-end justify-between gap-4 p-5 border-b border-line pb-4">
            <div>
              <h2 id="performance-heading" className="text-base font-semibold">
                {t("Worker performance ranking")}
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {t(
                  "Ranked by task completion rate, then completed tasks, then fewest overdue."
                )}
              </p>
            </div>
            <StatCard
              hero
              label={t("Top performer")}
              value={
                performance.results[0] ? performance.results[0].worker.name : "—"
              }
              hint={
                performance.results[0]
                  ? t(
                      "{{rate}}% completion rate · {{done}} tasks done",
                      {
                        rate: Math.round(
                          performance.results[0].completionRate * 100
                        ),
                        done: performance.results[0].completedTasks,
                      }
                    )
                  : t("No ranked workers yet")
              }
            />
          </div>
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-paper text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t("Rank")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Worker")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Position")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Completion")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Tasks")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Overdue")}</th>
                </tr>
              </thead>
              <tbody>
                {performance.results.map((entry) => {
                  const isTop = entry.rank === 1;
                  return (
                    <tr
                      key={entry.worker.id}
                      className={`border-t border-line hover:bg-paper ${
                        isTop ? "bg-gold-soft" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <span
                          className={`pill font-semibold ${
                            isTop
                              ? "bg-civic text-civic-dark"
                              : "bg-surface text-muted"
                          }`}
                        >
                          #{entry.rank}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className={`font-semibold ${isTop ? "text-civic-dark" : ""}`}>
                          {entry.worker.name}
                        </p>
                        <p className="font-mono text-xs text-muted">
                          @{entry.worker.username}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {entry.worker.position || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span className="block font-medium">
                          {(entry.completionRate * 100).toFixed(0)}%
                        </span>
                        <span className="text-muted">
                          {t("{{done}} completed / {{assigned}} assigned", {
                            done: entry.completedTasks,
                            assigned: entry.assignedTasks,
                          })}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`pill ${entry.overdueTasks > 0 ? "bg-alert-soft text-alert" : "bg-civic-soft text-civic-dark"}`}>
                          {entry.overdueTasks}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {t(
                          "{{pending}} pending · {{inProgress}} in progress",
                          {
                            pending: entry.pendingTasks,
                            inProgress: entry.inProgressTasks,
                          }
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-12 xl:items-start">
        <section className="card overflow-hidden rounded-2xl xl:col-span-8" aria-labelledby="workers-list-heading">
          <div className="flex flex-wrap items-end justify-between gap-4 p-5">
            <div>
              <h2 id="workers-list-heading" className="text-base font-semibold">
                {t("Organization workers")}
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {workers === null
                  ? t("Loading...")
                  : t(list.length === 1 ? "{{count}} worker" : "{{count}} workers", { count: list.length })}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <label htmlFor="worker-search" className="sr-only">
                  {t("Search workers")}
                </label>
                <Icon
                  name="search"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                />
                <input
                  id="worker-search"
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t("Search by name or username")}
                  className="rounded-full border border-line bg-surface py-2 pl-9 pr-4 text-sm focus:border-civic"
                />
              </div>
              <select
                aria-label={t("Filter workers by status")}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium focus:border-civic"
              >
                <option value="all">{t("All statuses")}</option>
                <option value="active">{t("Active")}</option>
                <option value="inactive">{t("Inactive")}</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto border-t border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-paper text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t("Worker")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Position")}</th>
                  <th className="px-4 py-3 font-semibold">Duty &amp; shift</th>
                  <th className="px-4 py-3 font-semibold">{t("Work summary")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Status")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {workers === null && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-muted">
                      {t("Loading...")}
                    </td>
                  </tr>
                )}
                {workers && list.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-muted">
                      {q || statusFilter !== "all"
                        ? t("No workers match your search.")
                        : t("No workers added yet. Use the form to add your first worker.")}
                    </td>
                  </tr>
                )}
                {list.map((w) => {
                  const active = w.isActive !== false;
                  const pendingAndActive = w.pendingTasksCount + w.inProgressTasksCount;
                  return (
                    <tr key={w.id} className="border-t border-line hover:bg-paper">
                      <td className="px-4 py-3">
                        <p className="font-semibold">{w.name}</p>
                        <p className="font-mono text-xs text-muted">{w.username}</p>
                      </td>
                      <td className="px-4 py-3">{w.position || "—"}</td>
                      <td className="px-4 py-3 text-xs">
                        <AvailabilityBadge availability={w.availability ?? "on_duty"} />
                        <p className="mt-1 text-muted">{w.shift || "Day (08:00 – 17:00)"}</p>
                        {w.kebele && <p className="font-medium text-ink">{w.kebele}</p>}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="block font-medium">
                          {t("{{count}} assigned", { count: w.assignedTasksCount })}
                        </span>
                        <span className="text-muted">
                          {t("{{pending}} pending · {{done}} completed", {
                            pending: pendingAndActive,
                            done: w.completedTasksCount,
                          })}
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
                          <button
                            type="button"
                            onClick={() => openDetail(w.id)}
                            className="btn btn-ghost btn-sm"
                          >
                            {t("Tasks")}
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(w)}
                            className="btn btn-ghost btn-sm"
                          >
                            {t("Edit")}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget(w);
                              setNewPassword("");
                              setResetError("");
                            }}
                            className="btn btn-ghost btn-sm"
                          >
                            {t("Reset password")}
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
        </section>

        <form onSubmit={handleCreate} noValidate className="card rounded-2xl p-6 xl:col-span-4">
          <h2 className="text-base font-semibold">{t("Add a worker")}</h2>
          <p className="mt-1 text-sm text-muted">
            {t("Create a field worker account for your organization. They cannot self-register.")}
          </p>

          <label htmlFor="w-name" className="mt-4 block text-sm font-semibold">
            {t("Full name")}
          </label>
          <input
            id="w-name"
            value={createForm.name}
            onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
            className="input mt-1"
          />
          {fieldErr("name")}

          <label htmlFor="w-username" className="mt-4 block text-sm font-semibold">
            {t("Username")}
          </label>
          <input
            id="w-username"
            value={createForm.username}
            onChange={(e) => setCreateForm((f) => ({ ...f, username: e.target.value }))}
            autoComplete="off"
            className="input mt-1"
          />
          {fieldErr("username")}

          <label htmlFor="w-position" className="mt-4 block text-sm font-semibold">
            {t("Position / job title")}
          </label>
          <input
            id="w-position"
            value={createForm.position}
            onChange={(e) => setCreateForm((f) => ({ ...f, position: e.target.value }))}
            placeholder={t("e.g. Field Plumber, Line Technician")}
            className="input mt-1"
          />
          {fieldErr("position")}

          <label htmlFor="w-phone" className="mt-4 block text-sm font-semibold">
            {t("Phone number")}
          </label>
          <input
            id="w-phone"
            type="tel"
            value={createForm.phone}
            onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
            placeholder="+251..."
            className="input mt-1"
          />
          {fieldErr("phone")}

          <label htmlFor="w-email" className="mt-4 block text-sm font-semibold">
            {t("Email address (optional)")}
          </label>
          <input
            id="w-email"
            type="email"
            value={createForm.email}
            onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
            className="input mt-1"
          />
          {fieldErr("email")}

          <label htmlFor="w-password" className="mt-4 block text-sm font-semibold">
            {t("Temporary password (at least 8 characters)")}
          </label>
          <div className="relative mt-1">
            <input
              id="w-password"
              type={showCreatePw ? "text" : "password"}
              value={createForm.password}
              onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
              autoComplete="new-password"
              className="input pr-12"
            />
            <button
              type="button"
              aria-label={t(showCreatePw ? "Hide password" : "Show password")}
              onClick={() => setShowCreatePw((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
            >
              <Icon name={showCreatePw ? "eyeOff" : "eye"} className="h-5 w-5" />
            </button>
          </div>
          {fieldErr("password")}

          {createErrors.non_field_errors && (
            <div className="mt-4">
              <Alert tone="error" role="alert">
                {t(createErrors.non_field_errors)}
              </Alert>
            </div>
          )}

          <button type="submit" disabled={createBusy} className="btn btn-primary mt-5 w-full">
            {createBusy ? t("Creating worker...") : t("Add worker")}
          </button>
        </form>
      </div>

      {selectedId && (
        <section className="card mt-6 rounded-2xl p-6" aria-labelledby="worker-tasks-heading">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <div>
              <h2 id="worker-tasks-heading" className="text-lg font-bold">
                {detail ? t("Work overview: {{name}}", { name: detail.worker.name }) : t("Loading worker details...")}
              </h2>
              {detail && (
                <p className="text-sm text-muted">
                  @{detail.worker.username} · {detail.worker.position || t("Worker")} ·{" "}
                  {t("{{pending}} pending, {{inProgress}} in progress, {{completed}} completed", {
                    pending: detail.worker.pendingTasksCount,
                    inProgress: detail.worker.inProgressTasksCount,
                    completed: detail.worker.completedTasksCount,
                  })}
                </p>
              )}
            </div>
            <button type="button" onClick={() => { setSelectedId(null); setDetail(null); }} className="btn btn-ghost btn-sm">
              {t("Close")}
            </button>
          </div>

          {detailLoading || !detail ? (
            <p className="mt-4 text-sm text-muted">{t("Loading...")}</p>
          ) : (
            <div className="mt-5 grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <h3 className="text-sm font-semibold text-muted">{t("Assigned tasks")}</h3>
                {detail.tasks.length === 0 ? (
                  <p className="mt-3 text-sm text-muted">{t("No tasks assigned to this worker yet.")}</p>
                ) : (
                  <ul className="mt-3 grid gap-3">
                    {detail.tasks.map((task) => (
                      <li key={task.id} className="rounded-xl border border-line bg-paper p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold">{task.title}</span>
                          <div className="flex items-center gap-2">
                            {task.isOverdue && (
                              <span className="pill bg-alert-soft text-alert">{t("Overdue")}</span>
                            )}
                            <span className={`pill ${TASK_TONE[task.status]}`}>{task.status.replace("_", " ")}</span>
                          </div>
                        </div>
                        {task.description && <p className="mt-1 text-sm text-muted">{task.description}</p>}
                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
                          {task.reportRef && <span>{t("Report")}: {task.reportRef}</span>}
                          <span>{t("Priority")}: {task.priority}</span>
                          {task.dueDate && <span>{t("Due")}: {new Date(task.dueDate).toLocaleDateString()}</span>}
                          {task.completedAt && (
                            <span>{t("Completed")}: {new Date(task.completedAt).toLocaleDateString()}</span>
                          )}
                        </div>
                        {task.completionNotes && (
                          <p className="mt-2 rounded bg-surface px-3 py-2 text-xs text-ink">
                            {t("Worker notes")}: {task.completionNotes}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <form onSubmit={handleAssignTask} className="rounded-xl border border-line bg-paper p-4 lg:col-span-5">
                <h3 className="text-sm font-semibold">{t("Assign new task")}</h3>
                {detail.worker.isActive === false && (
                  <div className="mt-3">
                    <Alert tone="error" role="status">
                      {t("Activate this worker before assigning new tasks.")}
                    </Alert>
                  </div>
                )}
                <label htmlFor="t-title" className="mt-3 block text-xs font-semibold">
                  {t("Task title")}
                </label>
                <input
                  id="t-title"
                  value={taskForm.title}
                  onChange={(e) => setTaskForm((f) => ({ ...f, title: e.target.value }))}
                  className="input mt-1"
                  disabled={detail.worker.isActive === false}
                />

                <label htmlFor="t-desc" className="mt-3 block text-xs font-semibold">
                  {t("Instructions (optional)")}
                </label>
                <textarea
                  id="t-desc"
                  rows={2}
                  value={taskForm.description}
                  onChange={(e) => setTaskForm((f) => ({ ...f, description: e.target.value }))}
                  className="input mt-1"
                  disabled={detail.worker.isActive === false}
                />

                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="t-ref" className="block text-xs font-semibold">
                      {t("Report ID (optional)")}
                    </label>
                    <input
                      id="t-ref"
                      value={taskForm.reportRef}
                      onChange={(e) => setTaskForm((f) => ({ ...f, reportRef: e.target.value }))}
                      placeholder="CS-2026-0001"
                      className="input mt-1"
                      disabled={detail.worker.isActive === false}
                    />
                  </div>
                  <div>
                    <label htmlFor="t-prio" className="block text-xs font-semibold">
                      {t("Priority")}
                    </label>
                    <select
                      id="t-prio"
                      value={taskForm.priority}
                      onChange={(e) => setTaskForm((f) => ({ ...f, priority: e.target.value as WorkerTaskPriority }))}
                      className="input mt-1"
                      disabled={detail.worker.isActive === false}
                    >
                      <option value="low">{t("Low")}</option>
                      <option value="medium">{t("Medium")}</option>
                      <option value="high">{t("High")}</option>
                      <option value="urgent">{t("Urgent")}</option>
                    </select>
                  </div>
                </div>

                <label htmlFor="t-due" className="mt-3 block text-xs font-semibold">
                  {t("Due date (optional)")}
                </label>
                <input
                  id="t-due"
                  type="date"
                  value={taskForm.dueDate}
                  onChange={(e) => setTaskForm((f) => ({ ...f, dueDate: e.target.value }))}
                  className="input mt-1"
                  disabled={detail.worker.isActive === false}
                />

                {taskError && (
                  <div className="mt-3">
                    <Alert tone="error" role="alert">
                      {taskError}
                    </Alert>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={taskBusy || detail.worker.isActive === false}
                  className="btn btn-primary btn-sm mt-4 w-full"
                >
                  {taskBusy ? t("Assigning...") : t("Assign task")}
                </button>
              </form>
            </div>
          )}
        </section>
      )}

      {/* Edit Worker Modal */}
      {editingWorker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleEdit} className="card w-full max-w-md rounded-2xl p-6 shadow-xl">
            <h2 className="text-lg font-bold">{t("Edit worker: {{username}}", { username: editingWorker.username })}</h2>
            <label htmlFor="ew-name" className="mt-4 block text-sm font-semibold">{t("Full name")}</label>
            <input id="ew-name" value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} className="input mt-1" />
            <label htmlFor="ew-pos" className="mt-3 block text-sm font-semibold">{t("Position / job title")}</label>
            <input id="ew-pos" value={editForm.position} onChange={(e) => setEditForm((f) => ({ ...f, position: e.target.value }))} className="input mt-1" />
            <label htmlFor="ew-phone" className="mt-3 block text-sm font-semibold">{t("Phone number")}</label>
            <input id="ew-phone" value={editForm.phone} onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))} className="input mt-1" />
            <label htmlFor="ew-email" className="mt-3 block text-sm font-semibold">{t("Email address")}</label>
            <input id="ew-email" type="email" value={editForm.email} onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))} className="input mt-1" />
            <label htmlFor="ew-duty" className="mt-3 block text-sm font-semibold">Duty status</label>
            <select id="ew-duty" value={editForm.availability} onChange={(e) => setEditForm((f) => ({ ...f, availability: e.target.value as WorkerDutyStatus }))} className="input mt-1">
              <option value="on_duty">On Duty</option>
              <option value="in_field">In Field</option>
              <option value="on_break">On Break</option>
              <option value="off_duty">Off Duty</option>
              <option value="on_leave">On Leave</option>
            </select>
            <label htmlFor="ew-shift" className="mt-3 block text-sm font-semibold">Shift</label>
            <input id="ew-shift" value={editForm.shift} onChange={(e) => setEditForm((f) => ({ ...f, shift: e.target.value }))} placeholder="e.g., Day (08:00 – 17:00)" className="input mt-1" />
            <label htmlFor="ew-kebele" className="mt-3 block text-sm font-semibold">Place / Kebele</label>
            <input id="ew-kebele" value={editForm.kebele} onChange={(e) => setEditForm((f) => ({ ...f, kebele: e.target.value }))} placeholder="e.g., Kebele 02 · Central Market" className="input mt-1" />
            {editError && <div className="mt-3"><Alert tone="error" role="alert">{editError}</Alert></div>}
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setEditingWorker(null)} className="btn btn-ghost btn-sm">{t("Cancel")}</button>
              <button type="submit" disabled={editBusy} className="btn btn-primary btn-sm">{editBusy ? t("Saving...") : t("Save changes")}</button>
            </div>
          </form>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleResetPassword} className="card w-full max-w-md rounded-2xl p-6 shadow-xl">
            <h2 className="text-lg font-bold">{t("Reset password for {{name}}", { name: resetTarget.name })}</h2>
            <p className="mt-1 text-sm text-muted">{t("Set a new temporary password for @{{username}}.", { username: resetTarget.username })}</p>
            <label htmlFor="rp-pw" className="mt-4 block text-sm font-semibold">{t("New temporary password")}</label>
            <div className="relative mt-1">
              <input
                id="rp-pw"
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
            ? t("Allow {{name}} (@{{username}}) to sign in and receive tasks again?", {
                name: confirmToggle?.name ?? "",
                username: confirmToggle?.username ?? "",
              })
            : t("Deactivating {{name}} (@{{username}}) will block them from signing in until reactivated.", {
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
