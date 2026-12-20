import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSession } from "../../api/client";
import { Icon, IconName } from "../../components/icons";
import { Alert, PageHeader } from "../../components/ui";
import { usePageTitle } from "../../usePageTitle";
import {
  dismissProviderNotifications,
  listProviderNotifications,
  markProviderNotificationsRead,
  type ProviderNotificationItem,
  type ProviderNotificationKind,
} from "../services/providerWorkflow";

type FilterKey = "all" | "unread" | ProviderNotificationKind;

const KIND_META: Record<
  ProviderNotificationKind,
  { label: string; icon: IconName; cls: string }
> = {
  worker_report: {
    label: "Worker Report",
    icon: "checkCircle",
    cls: "bg-civic-soft text-civic",
  },
  admin_assigned: {
    label: "Admin Assignment",
    icon: "clipboard",
    cls: "bg-info-soft text-info",
  },
  admin_reassigned: {
    label: "Reassigned",
    icon: "arrow",
    cls: "bg-signal-soft text-signal",
  },
  admin_returned: {
    label: "Returned by Admin",
    icon: "alertTriangle",
    cls: "bg-alert-soft text-alert",
  },
  task_overdue: {
    label: "Overdue Task",
    icon: "clock",
    cls: "bg-signal-soft text-signal",
  },
};

export function ProviderNotificationsPage() {
  usePageTitle("Notifications");
  const [session] = useState(getSession);
  const [notifications, setNotifications] = useState<ProviderNotificationItem[] | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");

  const load = useCallback(async () => {
    if (!session || session.role !== "provider") return;
    const list = await listProviderNotifications(session);
    setNotifications(list);
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const list = notifications ?? [];
    return list.filter((n) => {
      if (filter === "unread") return !n.isRead;
      if (filter !== "all" && n.kind !== filter) return false;
      return true;
    });
  }, [notifications, filter]);

  if (!session || session.role !== "provider") {
    return (
      <div className="card p-6">
        <Alert tone="error" role="alert">
          This page is only for service providers.{" "}
          <Link className="link" to="/staff">
            Back to staff home
          </Link>
        </Alert>
      </div>
    );
  }

  const list = notifications ?? [];
  const unreadCount = list.filter((n) => !n.isRead).length;
  const readIds = list.filter((n) => n.isRead).map((n) => n.id);

  const handleMarkOne = async (id: string) => {
    markProviderNotificationsRead(session, [id]);
    await load();
  };

  const handleMarkAll = async () => {
    markProviderNotificationsRead(
      session,
      list.map((n) => n.id)
    );
    await load();
  };

  const handleClearRead = async () => {
    dismissProviderNotifications(session, readIds);
    await load();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Provider Notifications"
        subtitle="Alerts for worker completion reports awaiting review, newly assigned or returned citizen reports, and overdue worker tasks."
        actions={
          <div className="flex flex-wrap gap-2">
            {unreadCount > 0 && (
              <button type="button" onClick={handleMarkAll} className="btn btn-secondary btn-sm">
                Mark all read
              </button>
            )}
            {readIds.length > 0 && (
              <button type="button" onClick={handleClearRead} className="btn btn-ghost btn-sm">
                Clear read ({readIds.length})
              </button>
            )}
          </div>
        }
      />

      <section className="card rounded-2xl p-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter notifications">
          {(
            [
              ["all", "All", list.length],
              ["unread", "Unread", unreadCount],
              [
                "worker_report",
                "Worker Reports",
                list.filter((n) => n.kind === "worker_report").length,
              ],
              [
                "admin_assigned",
                "Admin Assignments",
                list.filter((n) => n.kind === "admin_assigned").length,
              ],
              [
                "admin_reassigned",
                "Reassigned",
                list.filter((n) => n.kind === "admin_reassigned").length,
              ],
              [
                "admin_returned",
                "Returned",
                list.filter((n) => n.kind === "admin_returned").length,
              ],
              [
                "task_overdue",
                "Overdue Tasks",
                list.filter((n) => n.kind === "task_overdue").length,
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

      {notifications === null ? (
        <div className="card rounded-2xl p-10 text-center">
          <p className="text-sm text-muted">Loading notifications...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card rounded-2xl p-10 text-center">
          <p className="text-base font-semibold text-ink">No notifications in this view.</p>
          <p className="mt-1 text-sm text-muted">
            New worker report submissions and admin updates will appear here.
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
                        {!n.isRead && <span className="pill bg-civic text-white">Unread</span>}
                        <span className="text-xs text-muted">
                          {new Date(n.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-base font-bold text-ink">{n.title}</h2>
                      <p className="mt-1 text-sm text-muted">{n.message}</p>
                      <div className="mt-3">
                        <Link
                          to={n.linkTo}
                          onClick={() => void handleMarkOne(n.id)}
                          className="link text-xs font-semibold"
                        >
                          {n.linkLabel}
                        </Link>
                      </div>
                    </div>
                  </div>

                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => void handleMarkOne(n.id)}
                      className="btn btn-ghost btn-sm shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
