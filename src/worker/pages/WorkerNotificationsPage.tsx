import { PageHeader } from "../../components/ui";
import { useWorkerData } from "../context/WorkerDataContext";

export function WorkerNotificationsPage() {
  const {
    loading,
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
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
        </ul>
      )}
    </div>
  );
}
