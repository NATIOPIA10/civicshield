import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  changeOwnPassword,
  getSession,
  getWorkerDashboard,
  isLiveBackendEnabled,
  markAllWorkerNotificationsRead,
  markWorkerNotificationRead,
  updateWorkerProfile,
  updateWorkerTaskStatus,
} from "../api/client";
import { Icon } from "../components/icons";
import StatCard from "../components/StatCard";
import { Alert, LoadingState, PageHeader, ToastList, ToastMessage } from "../components/ui";
import { areaMapSearchLink, directionsLink, googleMapsDirectionsLink, mapLink } from "../mapLinks";
import type { WorkerDashboardData, WorkerDutyStatus, WorkerTask, WorkerTaskStatus } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";
import { AvailabilityBadge } from "../worker/components/StatusBadge";
import { WorkerTasksMap } from "../worker/components/WorkerTasksMap";
import { toAssignedTask } from "../worker/context/WorkerDataContext";
import type { WorkerCategory } from "../worker/types/worker";

type TaskFilter = "all" | "pending" | "in_progress" | "completed" | "overdue";

const STATUS_BADGE: Record<WorkerTaskStatus, string> = {
  pending: "bg-signal-soft text-signal",
  in_progress: "bg-info-soft text-info",
  completed: "bg-civic-soft text-civic-dark",
};

export default function WorkerDashboard() {
  const { t } = useTranslation("staff");
  usePageTitle(t("Worker dashboard"));
  const [session, setLocalSession] = useState(getSession);
  const [data, setData] = useState<WorkerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [q, setQ] = useState("");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Task completion modal
  const [completingTask, setCompletingTask] = useState<WorkerTask | null>(null);
  const [completionNotes, setCompletionNotes] = useState("");
  const [taskBusyId, setTaskBusyId] = useState<string | null>(null);

  // Profile form
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);

  // Change password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  const pushToast = useCallback((tone: ToastMessage["tone"], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, tone, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const refresh = useCallback(async () => {
    if (!session || session.role !== "worker") {
      setLoading(false);
      return;
    }
    const res = await getWorkerDashboard(session);
    if (res) {
      setData(res);
      setPhone(res.profile.phone ?? "");
      setEmail(res.profile.email ?? "");
    }
    setLoading(false);
  }, [session]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  if (!session || session.role !== "worker") {
    return (
      <div className="card p-6">
        <Alert tone="error" role="alert">
          {t("This dashboard is only for field workers.")}{" "}
          <Link className="link" to="/staff">
            {t("Back to staff home")}
          </Link>
        </Alert>
      </div>
    );
  }

  const updateTask = async (taskId: string, nextStatus: WorkerTaskStatus, notes = "") => {
    setTaskBusyId(taskId);
    const res = await updateWorkerTaskStatus(session, taskId, nextStatus, notes);
    setTaskBusyId(null);
    if (typeof res === "string") {
      pushToast("error", t(res));
      return;
    }
    pushToast(
      "success",
      nextStatus === "in_progress" ? t("Task started.") : t("Task marked as completed.")
    );
    setCompletingTask(null);
    setCompletionNotes("");
    await refresh();
  };

  const handleMarkNotification = async (id: string) => {
    await markWorkerNotificationRead(session, id);
    await refresh();
  };

  const handleMarkAllRead = async () => {
    await markAllWorkerNotificationsRead(session);
    await refresh();
  };

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileBusy(true);
    const res = await updateWorkerProfile(session, { phone, email });
    setProfileBusy(false);
    if (typeof res === "string") {
      pushToast("error", t(res));
      return;
    }
    pushToast("success", t("Profile updated."));
    await refresh();
  };

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwError("");
    setPwBusy(true);
    const res = await changeOwnPassword(session, currentPassword, newPassword);
    setPwBusy(false);
    if (!res.ok) {
      setPwError(t(res.error));
      return;
    }
    setLocalSession(res.session);
    setCurrentPassword("");
    setNewPassword("");
    pushToast("success", t("Password changed successfully."));
    await refresh();
  };

  const handleDutyChange = async (nextDuty: WorkerDutyStatus) => {
    const res = await updateWorkerProfile(session, { availability: nextDuty });
    if (typeof res === "string") {
      pushToast("error", t(res));
      return;
    }
    setLocalSession(getSession());
    pushToast("success", `Duty status updated to ${nextDuty.replace("_", " ")}.`);
    await refresh();
  };

  if (loading || !data) {
    return <LoadingState label={t("Loading worker dashboard...")} />;
  }

  const currentDuty: WorkerDutyStatus = data.profile.availability ?? session.availability ?? "on_duty";
  const currentShift = data.profile.shift || session.shift || (isLiveBackendEnabled() ? t("No shift assigned") : "Day (08:00 – 17:00)");
  const currentKebele = data.profile.kebele || session.kebele || t("No area assigned");

  const tasks = data.tasks.filter((task) => {
    if (filter === "pending" && task.status !== "pending") return false;
    if (filter === "in_progress" && task.status !== "in_progress") return false;
    if (filter === "completed" && task.status !== "completed") return false;
    if (filter === "overdue" && !task.isOverdue) return false;
    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      return [task.title, task.description, task.reportRef ?? ""].some((v) =>
        v.toLowerCase().includes(needle)
      );
    }
    return true;
  });

  const completionPct =
    data.stats.assigned > 0 ? Math.round((data.stats.completed / data.stats.assigned) * 100) : 0;
  const isLiveDuty = currentDuty === "on_duty" || currentDuty === "in_field";
  const orgHay = `${session.orgId ?? ""} ${session.organizationName ?? ""}`.toLowerCase();
  const workerCategory: WorkerCategory = orgHay.includes("electric")
    ? "electricity"
    : orgHay.includes("water")
      ? "water"
      : orgHay.includes("telecom")
        ? "telecom"
        : "infrastructure";
  const ownMapTasks = data.tasks
    .filter((task) => task.assignedToId === session.id)
    .map((task) => toAssignedTask(task, undefined, workerCategory));

  return (
    <div className="animate-enter">
      <PageHeader
        title={t("Welcome, {{name}}", { name: data.profile.name })}
        subtitle={t("{{position}} · {{organization}}", {
          position: data.profile.position || t("Field worker"),
          organization: data.profile.organizationName || session.organizationName || "",
        })}
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <Link to="/staff/worker/map" className="btn btn-secondary btn-sm">
              Work map
            </Link>
            <Link to="/staff/worker/tasks" className="btn btn-secondary btn-sm">
              {t("Assigned tasks")}
            </Link>
            <Link to="/staff/worker/submit-report" className="btn btn-primary btn-sm">
              {t("Submit report")}
            </Link>
            <Link to="/staff/worker/reports" className="btn btn-ghost btn-sm">
              {t("Report history")}
            </Link>
          </div>
        }
      />

      {session.mustChangePassword && (
        <div className="mb-6">
          <Alert tone="info" role="status">
            {t("You are using a temporary password. Please update your password in the Personal profile section below.")}
          </Alert>
        </div>
      )}

      {/* Mobile-friendly Shift, Kebele & Duty Status Bar */}
      <section className="card mb-6 space-y-3 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="inline-flex items-center gap-2">
              {isLiveDuty && (
                <span aria-hidden className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-500" />
              )}
              <AvailabilityBadge availability={currentDuty} />
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
              <Icon name="clock" className="h-4 w-4 text-civic" />
              {currentShift}
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
              <Icon name="pin" className="h-4 w-4 text-civic" />
              {currentKebele}
            </span>
          </div>

          <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center" role="group" aria-label="Duty status">
            {(
              [
                ["on_duty", "On Duty"],
                ["in_field", "In Field"],
                ["on_break", "On Break"],
                ["off_duty", "Off Duty"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => void handleDutyChange(key)}
                className={`min-h-10 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                  currentDuty === key
                    ? "bg-civic text-white shadow-sm"
                    : "border border-line bg-paper text-ink hover:bg-civic-soft"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {data.stats.assigned > 0 && (
          <div className="border-t border-line/70 pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-muted">Field completion progress</span>
              <span className="font-semibold text-ink">
                {data.stats.completed}/{data.stats.assigned} tasks ({completionPct}%)
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-paper">
              <div
                className="h-full rounded-full bg-civic transition-all duration-500"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>
        )}
      </section>

      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          hero
          icon="briefcase"
          label={t("Assigned tasks")}
          value={String(data.stats.assigned)}
          hint={t("Total tasks assigned to you")}
        />
        <StatCard
          icon="clock"
          label={t("Pending tasks")}
          value={String(data.stats.pending)}
          hint={t("Waiting to be started")}
        />
        <StatCard
          icon="chart"
          label={t("In-progress tasks")}
          value={String(data.stats.inProgress)}
          hint={t("Currently active work")}
        />
        <StatCard
          icon="checkCircle"
          label={t("Completed tasks")}
          value={String(data.stats.completed)}
          hint={t("Finished assignments")}
        />
        <StatCard
          icon="alertTriangle"
          label={t("Overdue tasks")}
          value={String(data.stats.overdue)}
          hint={t("Past due date")}
          danger={data.stats.overdue > 0}
        />
      </dl>

      <section className="card mt-6 rounded-2xl p-4 sm:p-5" aria-labelledby="worker-own-map-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="worker-own-map-heading" className="text-base font-semibold">
              My Work &amp; Citizen Report Map
            </h2>
            <p className="text-xs text-muted">
              Shows only tasks and citizen reports assigned to {data.profile.name}.
            </p>
          </div>
          <Link to="/staff/worker/map" className="link text-xs font-semibold">
            Open full map
          </Link>
        </div>
        <WorkerTasksMap
          tasks={ownMapTasks}
          workerId={session.id}
          workerName={data.profile.name}
          heightClass="h-64 sm:h-72"
        />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-12 xl:items-start">
        {/* Tasks panel */}
        <section className="card overflow-hidden rounded-2xl xl:col-span-8" aria-labelledby="my-tasks-heading">
          <div className="flex flex-wrap items-end justify-between gap-4 p-5">
            <div>
              <h2 id="my-tasks-heading" className="text-base font-semibold">
                {t("My assigned work")}
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {t("Update task progress as you work on field assignments.")}
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
              <div className="relative w-full sm:w-auto">
                <label htmlFor="worker-task-search" className="sr-only">
                  {t("Search tasks")}
                </label>
                <Icon
                  name="search"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                />
                <input
                  id="worker-task-search"
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t("Search tasks")}
                  className="w-full rounded-full border border-line bg-surface py-2 pl-9 pr-4 text-sm focus:border-civic sm:w-52"
                />
              </div>
              <select
                aria-label={t("Filter tasks")}
                value={filter}
                onChange={(e) => setFilter(e.target.value as TaskFilter)}
                className="w-full rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium focus:border-civic sm:w-auto"
              >
                <option value="all">{t("All tasks")}</option>
                <option value="pending">{t("Pending")}</option>
                <option value="in_progress">{t("In progress")}</option>
                <option value="completed">{t("Completed")}</option>
                <option value="overdue">{t("Overdue")}</option>
              </select>
            </div>
          </div>

          <div className="border-t border-line p-5">
            {tasks.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">
                {data.tasks.length === 0 ? t("No tasks assigned to you yet.") : t("No tasks match your filter.")}
              </p>
            ) : (
              <ul className="grid gap-4">
                {tasks.map((task) => (
                  <li key={task.id} className="rounded-xl border border-line bg-paper p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">{task.title}</h3>
                        {task.description && <p className="mt-1 text-sm text-muted">{task.description}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {task.isOverdue && (
                          <span className="pill bg-alert-soft text-alert">{t("Overdue")}</span>
                        )}
                        <span className={`pill ${STATUS_BADGE[task.status]}`}>
                          {task.status === "in_progress"
                            ? t("In progress")
                            : task.status === "completed"
                              ? t("Completed")
                              : t("Pending")}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-xs text-muted">
                      <div className="flex flex-wrap items-center gap-4">
                        {task.area && (
                          <span className="inline-flex items-center gap-1 font-medium text-ink">
                            <Icon name="pin" className="h-3.5 w-3.5 text-civic" />
                            {task.area}
                          </span>
                        )}
                        {task.reportRef && <span>{t("Report")}: {task.reportRef}</span>}
                        <span>{t("Priority")}: {task.priority}</span>
                        {task.dueDate && <span>{t("Due")}: {new Date(task.dueDate).toLocaleDateString()}</span>}
                        {task.completedAt && (
                          <span>{t("Completed")}: {new Date(task.completedAt).toLocaleDateString()}</span>
                        )}
                        {task.lat !== undefined && task.lng !== undefined ? (
                          <>
                            <a
                              href={mapLink(task.lat, task.lng)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="link font-semibold"
                            >
                              Open map
                            </a>
                            <a
                              href={directionsLink(task.lat, task.lng)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="link font-semibold"
                            >
                              OSM route
                            </a>
                            <a
                              href={googleMapsDirectionsLink(task.lat, task.lng)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="link font-semibold"
                            >
                              Go to map
                            </a>
                          </>
                        ) : (
                          task.area && (
                            <a
                              href={areaMapSearchLink(task.area)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="link font-semibold"
                            >
                              Go to map
                            </a>
                          )
                        )}
                      </div>

                      <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                        <Link to={`/staff/worker/tasks/${task.id}`} className="btn btn-ghost btn-sm">
                          {t("View details")}
                        </Link>
                        {task.status === "pending" && (
                          <button
                            type="button"
                            disabled={taskBusyId === task.id}
                            onClick={() => updateTask(task.id, "in_progress")}
                            className="btn btn-secondary btn-sm"
                          >
                            {t("Start task")}
                          </button>
                        )}
                        {(task.status === "pending" || task.status === "in_progress") && (
                          <>
                            <Link
                              to={`/staff/worker/submit-report/${task.id}`}
                              className="btn btn-secondary btn-sm"
                            >
                              {t("Submit report")}
                            </Link>
                            <button
                              type="button"
                              disabled={taskBusyId === task.id}
                              onClick={() => {
                                setCompletingTask(task);
                                setCompletionNotes(task.completionNotes ?? "");
                              }}
                              className="btn btn-primary btn-sm"
                            >
                              {t("Mark completed")}
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {task.completionNotes && (
                      <p className="mt-2 rounded bg-surface px-3 py-2 text-xs">
                        {t("Notes")}: {task.completionNotes}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Notifications + Personal Profile */}
        <div className="grid gap-6 xl:col-span-4">
          <section className="card rounded-2xl p-5" aria-labelledby="worker-notifs-heading">
            <div className="flex items-center justify-between gap-2">
              <h2 id="worker-notifs-heading" className="text-base font-semibold">
                {t("Recent notifications")}
              </h2>
              {data.unreadNotificationsCount > 0 && (
                <button type="button" onClick={handleMarkAllRead} className="link text-xs">
                  {t("Mark all read")}
                </button>
              )}
            </div>
            {data.notifications.length === 0 ? (
              <p className="mt-3 text-sm text-muted">{t("No notifications yet.")}</p>
            ) : (
              <ul className="mt-3 grid gap-2.5">
                {data.notifications.map((n) => (
                  <li
                    key={n.id}
                    className={`rounded-xl border p-3 text-sm ${
                      n.isRead ? "border-line bg-paper" : "border-civic/40 bg-civic-soft/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold">{n.title}</p>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkNotification(n.id)}
                          className="link shrink-0 text-xs"
                        >
                          {t("Mark read")}
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted">{n.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card rounded-2xl p-5" aria-labelledby="worker-profile-heading">
            <h2 id="worker-profile-heading" className="text-base font-semibold">
              {t("Personal profile")}
            </h2>
            <dl className="mt-3 grid gap-2 border-b border-line pb-4 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">{t("Name")}</dt>
                <dd className="font-medium">{data.profile.name}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">{t("Username")}</dt>
                <dd className="font-mono">{data.profile.username}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">{t("Position")}</dt>
                <dd className="font-medium">{data.profile.position || "—"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">{t("Organization")}</dt>
                <dd className="font-medium">{data.profile.organizationName || "—"}</dd>
              </div>
            </dl>

            <form onSubmit={saveProfile} className="mt-4">
              <label htmlFor="wp-phone" className="block text-xs font-semibold">
                {t("Phone number")}
              </label>
              <input
                id="wp-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="input mt-1"
              />

              <label htmlFor="wp-email" className="mt-3 block text-xs font-semibold">
                {t("Email address")}
              </label>
              <input
                id="wp-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input mt-1"
              />

              <button type="submit" disabled={profileBusy} className="btn btn-secondary btn-sm mt-4 w-full">
                {profileBusy ? t("Saving...") : t("Update contact info")}
              </button>
            </form>

            <form onSubmit={savePassword} className="mt-6 border-t border-line pt-4">
              <h3 className="text-sm font-semibold">{t("Change password")}</h3>
              <label htmlFor="wp-cur-pw" className="mt-3 block text-xs font-semibold">
                {t("Current password")}
              </label>
              <input
                id="wp-cur-pw"
                type={showPw ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="input mt-1"
              />

              <label htmlFor="wp-new-pw" className="mt-3 block text-xs font-semibold">
                {t("New password (at least 8 characters)")}
              </label>
              <div className="relative mt-1">
                <input
                  id="wp-new-pw"
                  type={showPw ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="input pr-12"
                />
                <button
                  type="button"
                  aria-label={t(showPw ? "Hide password" : "Show password")}
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
                >
                  <Icon name={showPw ? "eyeOff" : "eye"} className="h-5 w-5" />
                </button>
              </div>

              {pwError && (
                <div className="mt-3">
                  <Alert tone="error" role="alert">
                    {pwError}
                  </Alert>
                </div>
              )}

              <button type="submit" disabled={pwBusy} className="btn btn-primary btn-sm mt-4 w-full">
                {pwBusy ? t("Updating...") : t("Update password")}
              </button>
            </form>
          </section>
        </div>
      </div>

      {completingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateTask(completingTask.id, "completed", completionNotes);
            }}
            className="card w-full max-w-md rounded-2xl p-6 shadow-xl"
          >
            <h2 className="text-lg font-bold">{t("Complete task")}</h2>
            <p className="mt-1 text-sm text-muted">{completingTask.title}</p>
            <label htmlFor="wt-notes" className="mt-4 block text-sm font-semibold">
              {t("Completion notes (optional)")}
            </label>
            <textarea
              id="wt-notes"
              rows={3}
              value={completionNotes}
              onChange={(e) => setCompletionNotes(e.target.value)}
              placeholder={t("Summarize the work completed")}
              className="input mt-1"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setCompletingTask(null)} className="btn btn-ghost btn-sm">
                {t("Cancel")}
              </button>
              <button type="submit" disabled={taskBusyId === completingTask.id} className="btn btn-primary btn-sm">
                {t("Mark completed")}
              </button>
            </div>
          </form>
        </div>
      )}

      <ToastList toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))} />
    </div>
  );
}
