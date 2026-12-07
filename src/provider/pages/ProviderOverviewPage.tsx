import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  getSession,
  listProviderTasks,
  listProviderWorkers,
  listStaffReports,
  updateProviderWorker,
} from "../../api/client";
import { Icon } from "../../components/icons";
import StatCard from "../../components/StatCard";
import { Alert, PageHeader, StatusPill, ToastList, ToastMessage } from "../../components/ui";
import type { Report, WorkerDutyStatus, WorkerTask, WorkerWithStats } from "../../types";
import { usePageTitle } from "../../usePageTitle";
import { AvailabilityBadge, ReportStatusBadge } from "../../worker/components/StatusBadge";
import {
  listOrgWorkerCompletionReports,
  listProviderNotifications,
  type ProviderNotificationItem,
  type ProviderWorkerReport,
} from "../services/providerWorkflow";

const SHIFT_PRESETS = [
  "Morning (06:00 – 14:00)",
  "Day (08:00 – 17:00)",
  "Afternoon (14:00 – 22:00)",
  "Night / On-Call (22:00 – 06:00)",
];

const KEBELE_PRESETS = [
  "Kebele 01 · Hospital Road",
  "Kebele 02 · Central Market",
  "Kebele 03 · Stadium Avenue",
  "Kebele 04 · School Zone",
  "Kebele 05 · Bus Station",
  "Kebele 06 · Hillside",
  "Kebele 07 · Community Center",
  "University Corridor",
];

export function ProviderOverviewPage() {
  usePageTitle("Provider dashboard");
  const [session] = useState(getSession);
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState<Report[]>([]);
  const [workers, setWorkers] = useState<WorkerWithStats[]>([]);
  const [tasks, setTasks] = useState<WorkerTask[]>([]);
  const [workerReports, setWorkerReports] = useState<ProviderWorkerReport[]>([]);
  const [notifications, setNotifications] = useState<ProviderNotificationItem[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Quick Shift & Kebele modal
  const [editingWorker, setEditingWorker] = useState<WorkerWithStats | null>(null);
  const [shiftInput, setShiftInput] = useState("");
  const [kebeleInput, setKebeleInput] = useState("");
  const [dutyInput, setDutyInput] = useState<WorkerDutyStatus>("on_duty");
  const [saveBusy, setSaveBusy] = useState(false);

  const pushToast = useCallback((tone: ToastMessage["tone"], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, tone, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const load = useCallback(async () => {
    if (!session || session.role !== "provider") {
      setLoading(false);
      return;
    }
    const [repList, workerList, taskList, wrList, notifList] = await Promise.all([
      listStaffReports(session),
      listProviderWorkers(session, { status: "all" }),
      listProviderTasks(session),
      listOrgWorkerCompletionReports(session),
      listProviderNotifications(session),
    ]);
    setReports(repList);
    setWorkers(workerList);
    setTasks(taskList);
    setWorkerReports(wrList);
    setNotifications(notifList);
    setLoading(false);
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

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

  if (loading) {
    return <p className="text-muted">Loading provider dashboard...</p>;
  }

  const activeWorkers = workers.filter((w) => w.isActive !== false);
  const onDutyCount = activeWorkers.filter(
    (w) => (w.availability ?? "on_duty") === "on_duty" || w.availability === "in_field"
  ).length;
  const overdueTasks = tasks.filter((t) => t.isOverdue && t.status !== "completed").length;
  const pendingReviewReports = workerReports.filter(
    (r) => r.status === "submitted" || r.status === "under_review"
  );
  const citizenToWork = reports.filter(
    (r) => r.status === "assigned" || r.status === "in_progress" || r.status === "returned"
  );
  const returnedByAdmin = reports.filter((r) => r.status === "returned").length;
  const submittedToAdmin = reports.filter((r) => r.status === "resolution_submitted").length;
  const closedReports = reports.filter((r) => r.status === "closed").length;
  const unreadNotifs = notifications.filter((n) => !n.isRead).length;

  const openShiftEditor = (w: WorkerWithStats) => {
    setEditingWorker(w);
    setShiftInput(w.shift || SHIFT_PRESETS[1]);
    setKebeleInput(w.kebele || KEBELE_PRESETS[0]);
    setDutyInput(w.availability ?? "on_duty");
  };

  const handleSaveSchedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingWorker) return;
    setSaveBusy(true);
    const res = await updateProviderWorker(session, editingWorker.id, {
      shift: shiftInput,
      kebele: kebeleInput,
      availability: dutyInput,
    });
    setSaveBusy(false);
    if (typeof res === "string") {
      pushToast("error", res);
      return;
    }
    pushToast("success", `Updated duty, shift, and kebele for ${res.name}.`);
    setEditingWorker(null);
    await load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Provider Overview · ${session.organizationName || session.name}`}
        subtitle="Monitor live worker duty status, assign shifts and kebeles, dispatch tasks from citizen reports, review worker evidence, and report completed work to Admin."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/staff/provider/tasks" className="btn btn-secondary btn-sm">
              <Icon name="briefcase" className="h-4 w-4" />
              Assign Tasks
            </Link>
            <Link to="/staff/provider/worker-reports" className="btn btn-secondary btn-sm">
              <Icon name="checkCircle" className="h-4 w-4" />
              Review Worker Reports
            </Link>
            <Link to="/staff/provider/admin-reports" className="btn btn-primary btn-sm">
              <Icon name="clipboard" className="h-4 w-4" />
              Submit to Admin
            </Link>
          </div>
        }
      />

      {returnedByAdmin > 0 && (
        <Alert tone="error" role="status">
          {returnedByAdmin} citizen report(s) were returned by the City Administrator for correction.{" "}
          <Link to="/staff/provider/admin-reports" className="link font-bold">
            Open Admin Reports
          </Link>
        </Alert>
      )}

      {/* Executive KPI Cards */}
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          hero
          label="Citizen reports"
          value={String(reports.length)}
          hint={`${citizenToWork.length} active · ${closedReports} closed`}
          to="/staff"
        />
        <StatCard
          label="Workers on duty"
          value={`${onDutyCount}/${activeWorkers.length}`}
          hint="On duty or in field now"
          to="/staff/provider/workers"
        />
        <StatCard
          label="Assigned tasks"
          value={String(tasks.length)}
          hint={`${overdueTasks} overdue`}
          danger={overdueTasks > 0}
          to="/staff/provider/tasks"
        />
        <StatCard
          label="Worker reports"
          value={String(pendingReviewReports.length)}
          hint={`${workerReports.length} total · awaiting review`}
          to="/staff/provider/worker-reports"
        />
        <StatCard
          label="Submitted to admin"
          value={String(submittedToAdmin)}
          hint={`${returnedByAdmin} returned`}
          danger={returnedByAdmin > 0}
          to="/staff/provider/admin-reports"
        />
        <StatCard
          label="Notifications"
          value={String(unreadNotifs)}
          hint="Unread alerts"
          to="/staff/provider/notifications"
        />
      </dl>

      {/* Live Worker Duty, Shift & Kebele Roster */}
      <section className="card overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-base font-bold text-ink">
              Field Team Duty Status, Shifts & Kebele Coverage
            </h2>
            <p className="text-xs text-muted">
              See who is On Duty, In Field, On Break, or Off Duty and assign their shift and kebele/place.
            </p>
          </div>
          <Link to="/staff/provider/workers" className="link text-xs font-semibold">
            Manage all workers ({workers.length})
          </Link>
        </div>

        {workers.length === 0 ? (
          <div className="border-t border-line p-6 text-center text-sm text-muted">
            No field workers added yet.{" "}
            <Link to="/staff/provider/workers" className="link">
              Create your first worker account.
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-paper text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Worker</th>
                  <th className="px-4 py-3 font-semibold">Duty status</th>
                  <th className="px-4 py-3 font-semibold">Shift</th>
                  <th className="px-4 py-3 font-semibold">Place / Kebele</th>
                  <th className="px-4 py-3 font-semibold">Workload</th>
                  <th className="px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {workers.map((w) => {
                  const duty = w.availability ?? "on_duty";
                  const activeLoad = w.pendingTasksCount + w.inProgressTasksCount;
                  return (
                    <tr key={w.id} className="border-t border-line hover:bg-paper">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{w.name}</p>
                        <p className="font-mono text-xs text-muted">
                          @{w.username} · {w.position || "Field worker"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {w.isActive === false ? (
                          <span className="pill bg-alert-soft text-alert">Deactivated</span>
                        ) : (
                          <AvailabilityBadge availability={duty} />
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-ink">
                        {w.shift || "Day (08:00 – 17:00)"}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink">
                        {w.kebele ? (
                          <span className="inline-flex items-center gap-1">
                            <Icon name="pin" className="h-3.5 w-3.5 text-civic" />
                            {w.kebele}
                          </span>
                        ) : (
                          <span className="text-muted">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="font-semibold">{activeLoad} active</span>
                        {w.overdueTasksCount > 0 && (
                          <span className="ml-2 font-semibold text-alert">
                            ({w.overdueTasksCount} overdue)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => openShiftEditor(w)}
                            className="btn btn-secondary btn-sm"
                          >
                            Set shift &amp; kebele
                          </button>
                          <Link
                            to={`/staff/provider/tasks?worker=${encodeURIComponent(w.id)}`}
                            className="btn btn-ghost btn-sm"
                          >
                            Assign task
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Worker Completion Reports awaiting review */}
        <section className="card rounded-2xl p-6 xl:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-ink">Worker Completion Reports to Review</h2>
              <p className="text-xs text-muted">
                Inspect field evidence from your workers before forwarding to the administrator.
              </p>
            </div>
            <Link to="/staff/provider/worker-reports" className="link text-xs">
              View all ({workerReports.length})
            </Link>
          </div>

          {pendingReviewReports.length === 0 ? (
            <p className="mt-5 text-sm text-muted">
              No pending worker completion reports right now.
            </p>
          ) : (
            <ul className="mt-4 grid gap-3">
              {pendingReviewReports.slice(0, 4).map((wr) => (
                <li
                  key={wr.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="font-mono font-bold text-civic">{wr.id}</span>
                      <span>·</span>
                      <span>{wr.workerName}</span>
                      {wr.reportRef && wr.reportRef !== "Direct Assignment" && (
                        <>
                          <span>·</span>
                          <span className="font-mono">{wr.reportRef}</span>
                        </>
                      )}
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-ink">{wr.taskTitle}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {wr.images.length} photo(s) · {wr.hoursSpent}h logged
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <ReportStatusBadge status={wr.status} />
                    <Link
                      to={`/staff/provider/worker-reports/${wr.id}`}
                      className="btn btn-primary btn-sm"
                    >
                      Review
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Citizen Reports needing provider action */}
        <section className="card rounded-2xl p-6 xl:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-ink">Citizen Reports Assigned to Org</h2>
              <p className="text-xs text-muted">
                Dispatch a task from any citizen report or submit verified resolution to Admin.
              </p>
            </div>
            <Link to="/staff/provider/admin-reports" className="link text-xs">
              Admin submission hub
            </Link>
          </div>

          {citizenToWork.length === 0 ? (
            <p className="mt-5 text-sm text-muted">
              No active citizen reports waiting for work right now.
            </p>
          ) : (
            <ul className="mt-4 grid gap-3">
              {citizenToWork.slice(0, 4).map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-mono text-xs font-bold text-civic">{r.id}</p>
                      <span className="text-xs text-muted">· {r.area}</span>
                    </div>
                    <p className="mt-0.5 truncate text-sm font-semibold text-ink">
                      {r.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={r.status} />
                    <Link to={`/staff/report/${r.id}`} className="btn btn-secondary btn-sm">
                      Assign / Submit
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Shift, Kebele & Duty Status Modal */}
      {editingWorker && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Assign shift and kebele for ${editingWorker.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
        >
          <form
            onSubmit={handleSaveSchedule}
            className="card w-full max-w-md space-y-4 rounded-2xl p-6 shadow-xl"
          >
            <div>
              <h2 className="text-lg font-bold text-ink">
                Assign Shift &amp; Kebele · {editingWorker.name}
              </h2>
              <p className="text-xs text-muted">
                @{editingWorker.username} · {editingWorker.position || "Field worker"}
              </p>
            </div>

            <div>
              <label htmlFor="ov-duty" className="block text-xs font-semibold">
                Duty status
              </label>
              <select
                id="ov-duty"
                value={dutyInput}
                onChange={(e) => setDutyInput(e.target.value as WorkerDutyStatus)}
                className="input mt-1 text-sm"
              >
                <option value="on_duty">On Duty</option>
                <option value="in_field">In Field</option>
                <option value="on_break">On Break</option>
                <option value="off_duty">Off Duty</option>
                <option value="on_leave">On Leave</option>
              </select>
            </div>

            <div>
              <label htmlFor="ov-shift" className="block text-xs font-semibold">
                Assigned shift
              </label>
              <input
                id="ov-shift"
                list="provider-shift-presets"
                value={shiftInput}
                onChange={(e) => setShiftInput(e.target.value)}
                placeholder="e.g., Morning (06:00 – 14:00)"
                className="input mt-1 text-sm"
              />
              <datalist id="provider-shift-presets">
                {SHIFT_PRESETS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="ov-kebele" className="block text-xs font-semibold">
                Assigned Place / Kebele
              </label>
              <input
                id="ov-kebele"
                list="provider-kebele-presets"
                value={kebeleInput}
                onChange={(e) => setKebeleInput(e.target.value)}
                placeholder="e.g., Kebele 02 · Central Market"
                className="input mt-1 text-sm"
              />
              <datalist id="provider-kebele-presets">
                {KEBELE_PRESETS.map((k) => (
                  <option key={k} value={k} />
                ))}
              </datalist>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingWorker(null)}
                className="btn btn-ghost btn-sm"
              >
                Cancel
              </button>
              <button type="submit" disabled={saveBusy} className="btn btn-primary btn-sm">
                {saveBusy ? "Saving..." : "Save schedule"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ToastList toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
    </div>
  );
}
