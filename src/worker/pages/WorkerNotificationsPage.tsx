<<<<<<< HEAD
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Icon, IconName } from "../../components/icons";
import { useWorkerData } from "../context/WorkerDataContext";
import type { NotificationKind } from "../types/worker";

type NotificationFilter = "all" | "unread" | NotificationKind;

const KIND_META: Record<NotificationKind, { label: string; icon: IconName; cls: string }> = {
  task_assigned: { label: "Assignment", icon: "clipboard", cls: "bg-info-soft text-info" },
  task_due: { label: "Deadline", icon: "alertTriangle", cls: "bg-alert-soft text-alert" },
  report_status: { label: "Report Review", icon: "checkCircle", cls: "bg-civic-soft text-civic" },
  system: { label: "Safety / Ops", icon: "shield", cls: "bg-signal-soft text-signal" },
};
=======
import { PageHeader } from "../../components/ui";
import { useWorkerData } from "../context/WorkerDataContext";
>>>>>>> main

export function WorkerNotificationsPage() {
  const {
    loading,
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
<<<<<<< HEAD
    clearLocalNotifications,
  } = useWorkerData();

  const [filter, setFilter] = useState<NotificationFilter>("all");

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === "unread") return !n.isRead;
      if (filter !== "all" && n.kind !== filter) return false;
      return true;
    });
  }, [notifications, filter]);

  const readCount = notifications.length - unreadNotificationsCount;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-muted">
            Stay updated on newly assigned tasks, approaching deadlines, and report review updates.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {unreadNotificationsCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllNotificationsRead()}
              className="btn btn-secondary btn-sm"
            >
              Mark all read
            </button>
          )}
          {readCount > 0 && (
            <button
              type="button"
              onClick={clearLocalNotifications}
              className="btn btn-ghost btn-sm"
            >
              Clear read ({readCount})
            </button>
          )}
        </div>
      </div>

      <section className="card rounded-2xl p-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter notifications">
          {(
            [
              ["all", "All", notifications.length],
              ["unread", "Unread", unreadNotificationsCount],
              ["task_due", "Deadlines", notifications.filter((n) => n.kind === "task_due").length],
              [
                "task_assigned",
                "Assignments",
                notifications.filter((n) => n.kind === "task_assigned").length,
              ],
              [
                "report_status",
                "Reports",
                notifications.filter((n) => n.kind === "report_status").length,
              ],
            ] as const
          ).map(([key, label, count]) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(key)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                  active
                    ? "bg-civic text-white"
                    : "border border-line bg-paper text-ink hover:bg-civic-soft"
                }`}
              >
                <span>{label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    active ? "bg-white/20 text-white" : "bg-surface text-muted"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {loading ? (
        <div className="card rounded-2xl p-10 text-center">
          <p className="text-sm text-muted">Loading notifications...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card rounded-2xl p-10 text-center">
          <p className="text-base font-semibold text-ink">No notifications in this view.</p>
          <p className="mt-1 text-sm text-muted">
            New task assignments and report status changes will appear here automatically.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((n) => {
            const meta = KIND_META[n.kind];
            return (
              <li
                key={n.id}
                className={`card rounded-2xl p-5 transition-colors ${
                  n.isRead ? "opacity-90" : "border-civic/50 bg-civic-soft/20"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${meta.cls}`}
                    >
                      <Icon name={meta.icon} className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`pill ${meta.cls}`}>{meta.label}</span>
                        {!n.isRead && (
                          <span className="pill bg-civic text-white">Unread</span>
                        )}
                        <span className="text-xs text-muted">
                          {new Date(n.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-base font-bold text-ink">{n.title}</h2>
                      <p className="mt-1 text-sm text-muted">{n.message}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-semibold">
                        {n.relatedTaskId && (
                          <Link
                            to={`/staff/worker/tasks/${n.relatedTaskId}`}
                            onClick={() => void markNotificationRead(n.id)}
                            className="link"
                          >
                            Open task {n.relatedTaskId}
                          </Link>
                        )}
                        {n.relatedReportId && (
                          <Link
                            to={`/staff/worker/reports/${n.relatedReportId}`}
                            onClick={() => void markNotificationRead(n.id)}
                            className="link"
                          >
                            View report {n.relatedReportId}
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>

                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => void markNotificationRead(n.id)}
                      className="btn btn-ghost btn-sm shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </li>
            );
          })}
=======
  } = useWorkerData();

  if (loading) return <p className="text-muted">Loading notifications...</p>;

  return (
    <div>
      <PageHeader
        title="Notifications"
        actions={unreadNotificationsCount > 0 ? (
          <button type="button" className="btn btn-secondary btn-sm" onClick={markAllNotificationsRead}>
            Mark all read
          </button>
        ) : undefined}
      />
      {notifications.length === 0 ? (
        <div className="card p-6 text-center text-muted">No notifications yet.</div>
      ) : (
        <ul className="grid gap-3">
          {notifications.map((item) => (
            <li
              key={item.id}
              className={`card p-4 ${item.isRead ? "bg-paper" : "border-civic/40"}`}
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-semibold">{item.title}</h2>
                {!item.isRead && (
                  <button
                    type="button"
                    className="link shrink-0 text-sm"
                    onClick={() => markNotificationRead(item.id)}
                  >
                    Mark read
                  </button>
                )}
              </div>
              <p className="mt-1 text-sm text-muted">{item.message}</p>
              <p className="mt-2 text-xs text-muted">{new Date(item.createdAt).toLocaleString()}</p>
            </li>
          ))}
>>>>>>> main
        </ul>
      )}
    </div>
  );
}
