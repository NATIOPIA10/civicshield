<<<<<<< HEAD
import { Link } from "react-router-dom";
import { Icon } from "../../components/icons";
import StatCard from "../../components/StatCard";
import { AvailabilityBadge, ReportStatusBadge } from "../components/StatusBadge";
import { TaskCard } from "../components/TaskCard";
import { useWorkerAuth } from "../context/WorkerAuthContext";
import { useWorkerData } from "../context/WorkerDataContext";
import { isTaskOverdue } from "../utils/storage";

export function WorkerDashboardPage() {
  const { worker } = useWorkerAuth();
  const { tasks, reports, notifications, stats, updateTaskProgress } = useWorkerData();

  if (!worker) return null;

  const urgentOrOverdue = tasks
    .filter(
      (t) =>
        t.status !== "completed" &&
        (isTaskOverdue(t.dueDate, t.status) || t.priority === "urgent" || t.priority === "high")
    )
    .slice(0, 4);

  const recentNotifications = notifications.slice(0, 4);
  const recentReports = reports.slice(0, 3);

  const priorityCounts = {
    urgent: tasks.filter((t) => t.priority === "urgent").length,
    high: tasks.filter((t) => t.priority === "high").length,
    medium: tasks.filter((t) => t.priority === "medium").length,
    low: tasks.filter((t) => t.priority === "low").length,
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="card rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-xs font-semibold text-civic">{worker.badgeNumber}</span>
              <AvailabilityBadge availability={worker.availability} />
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Welcome back, {worker.name}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {worker.position} · {worker.department} · {worker.assignedZone}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link to="/staff/worker/tasks" className="btn btn-secondary btn-sm">
              <Icon name="clipboard" className="h-4 w-4" />
              Browse Tasks
            </Link>
            <Link to="/staff/worker/submit-report" className="btn btn-primary btn-sm">
              <Icon name="camera" className="h-4 w-4" />
              Submit Completion Report
            </Link>
          </div>
        </div>
      </div>

      {/* Statistics Grid */}
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          hero
          label="Assigned Tasks"
          value={String(stats.totalTasks)}
          hint={`${stats.completionRate}% completion rate`}
          to="/staff/worker/tasks"
        />
        <StatCard
          label="Pending"
          value={String(stats.pendingCount)}
          hint="Waiting to start"
          to="/staff/worker/tasks?status=pending"
        />
        <StatCard
          label="In Progress"
          value={String(stats.inProgressCount)}
          hint={`${stats.onHoldCount} on hold`}
          to="/staff/worker/tasks?status=in_progress"
        />
        <StatCard
          label="Completed"
          value={String(stats.completedCount)}
          hint="Finished field work"
          to="/staff/worker/tasks?status=completed"
        />
        <StatCard
          label="Overdue"
          value={String(stats.overdueCount)}
          hint="Past target due date"
          danger={stats.overdueCount > 0}
          to="/staff/worker/tasks?status=overdue"
        />
        <StatCard
          label="Reports Sent"
          value={String(stats.reportsSubmittedCount)}
          hint={`${stats.reportsApprovedCount} approved`}
          to="/staff/worker/reports"
        />
      </dl>

      {/* Progress & Workload Overview */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="card rounded-2xl p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-ink">Task Completion & Workload</h2>
              <p className="text-sm text-muted">
                Overall field progress across your {stats.totalTasks} assigned tasks
              </p>
            </div>
            <span className="text-2xl font-bold text-civic">{stats.completionRate}%</span>
          </div>

          <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-paper">
            <div
              className="h-full rounded-full bg-civic transition-all"
              style={{ width: `${stats.completionRate}%` }}
            />
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ["Urgent", priorityCounts.urgent, "bg-alert-soft text-alert"],
                ["High", priorityCounts.high, "bg-signal-soft text-signal"],
                ["Medium", priorityCounts.medium, "bg-info-soft text-info"],
                ["Low", priorityCounts.low, "bg-paper text-muted border border-line"],
              ] as const
            ).map(([label, count, cls]) => (
              <div key={label} className="rounded-xl border border-line bg-paper p-3">
                <span className={`pill ${cls}`}>{label}</span>
                <p className="mt-2 text-2xl font-bold text-ink">{count}</p>
                <p className="text-xs text-muted">tasks</p>
              </div>
            ))}
          </div>
        </section>

        <section className="card rounded-2xl p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-ink">Recent Report Status</h2>
            <Link to="/staff/worker/reports" className="link text-xs">
              View all history
            </Link>
          </div>
          {recentReports.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No completion reports submitted yet.</p>
          ) : (
            <ul className="mt-4 grid gap-3">
              {recentReports.map((rpt) => (
                <li
                  key={rpt.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-line bg-paper p-3.5"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/staff/worker/reports/${rpt.id}`}
                      className="font-mono text-xs font-semibold text-civic hover:underline"
                    >
                      {rpt.id} · {rpt.taskId}
                    </Link>
                    <p className="mt-0.5 truncate text-sm font-semibold text-ink">
                      {rpt.taskTitle}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {rpt.images.length} photo(s) · {rpt.hoursSpent}h logged
                    </p>
                  </div>
                  <ReportStatusBadge status={rpt.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Priority Tasks & Notifications */}
      <div className="grid gap-6 xl:grid-cols-12">
        <section className="xl:col-span-8">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-ink">Priority & Active Assignments</h2>
              <p className="text-sm text-muted">
                Tasks needing immediate field attention or progress updates.
              </p>
            </div>
            <Link to="/staff/worker/tasks" className="link text-sm">
              All tasks ({tasks.length})
            </Link>
          </div>

          {urgentOrOverdue.length === 0 ? (
            <div className="card rounded-2xl p-8 text-center">
              <p className="font-semibold text-ink">All high-priority tasks are completed.</p>
              <p className="mt-1 text-sm text-muted">
                Check the full task list for any medium or low priority assignments.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {urgentOrOverdue.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  compact={worker.preferences.compactTaskCards}
                  onStartTask={(taskId) => {
                    void updateTaskProgress({
                      taskId,
                      status: "in_progress",
                      progressPercent: 15,
                      note: "Started field work from dashboard.",
                    });
                  }}
                />
              ))}
            </div>
          )}
        </section>

        <section className="card rounded-2xl p-5 xl:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-ink">Latest Notifications</h2>
            <Link to="/staff/worker/notifications" className="link text-xs">
              Open inbox
            </Link>
          </div>
          {recentNotifications.length === 0 ? (
            <p className="mt-4 text-sm text-muted">You are all caught up.</p>
          ) : (
            <ul className="mt-4 grid gap-3">
              {recentNotifications.map((n) => (
                <li
                  key={n.id}
                  className={`rounded-xl border p-3.5 text-sm ${
                    n.isRead ? "border-line bg-paper" : "border-civic/40 bg-civic-soft/35"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-ink">{n.title}</p>
                    {!n.isRead && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-civic" aria-label="Unread" />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted">{n.message}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
=======
import WorkerDashboard from "../../pages/WorkerDashboard";

export function WorkerDashboardPage() {
  return <WorkerDashboard />;
>>>>>>> main
}
