import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  createProviderTask,
  getSession,
  listProviderTasks,
  listProviderWorkers,
  listStaffReports,
} from "../../api/client";
import { Icon } from "../../components/icons";
import LocationPicker, { LatLng } from "../../components/LocationPicker";
import { Alert, PageHeader, ToastList, ToastMessage } from "../../components/ui";
import type { Report, WorkerTask, WorkerTaskPriority, WorkerWithStats } from "../../types";
import { usePageTitle } from "../../usePageTitle";
import { AvailabilityBadge } from "../../worker/components/StatusBadge";
import {
  getTaskProgressDisplay,
  getWorkerActiveIssueMap,
  listOrgWorkerCompletionReports,
  type ProviderWorkerReport,
} from "../services/providerWorkflow";

type TaskFilter = "all" | "pending" | "in_progress" | "completed" | "overdue";

const DUTY_TEXT: Record<string, string> = {
  on_duty: "On Duty",
  in_field: "In Field",
  on_break: "On Break",
  off_duty: "Off Duty",
  on_leave: "On Leave",
};

export function ProviderTasksPage() {
  usePageTitle("Task assignments");
  const [session] = useState(getSession);
  const [searchParams] = useSearchParams();
  const preselectedWorker = searchParams.get("worker") ?? "";

  const [tasks, setTasks] = useState<WorkerTask[] | null>(null);
  const [workers, setWorkers] = useState<WorkerWithStats[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [workerReports, setWorkerReports] = useState<ProviderWorkerReport[]>([]);

  const [statusFilter, setStatusFilter] = useState<TaskFilter>("all");
  const [workerFilter, setWorkerFilter] = useState("all");
  const [q, setQ] = useState("");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [form, setForm] = useState({
    assignedToId: preselectedWorker,
    title: "",
    description: "",
    reportRef: "",
    area: "",
    shift: "",
    priority: "medium" as WorkerTaskPriority,
    dueDate: "",
  });
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pinPos, setPinPos] = useState<LatLng | null>(null);
  const [showMapPicker, setShowMapPicker] = useState(false);

  const pushToast = useCallback((tone: ToastMessage["tone"], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, tone, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const load = useCallback(async () => {
    if (!session || session.role !== "provider") return;
    const [taskList, workerList, reportList, wrList] = await Promise.all([
      listProviderTasks(session),
      listProviderWorkers(session, { status: "all" }),
      listStaffReports(session),
      listOrgWorkerCompletionReports(session),
    ]);
    setTasks(taskList);
    setWorkers(workerList);
    setReports(reportList);
    setWorkerReports(wrList);
    const preferred =
      workerList.find((w) => w.id === preselectedWorker && w.isActive !== false) ??
      workerList.find((w) => w.isActive !== false);
    setForm((f) =>
      f.assignedToId
        ? f
        : {
            ...f,
            assignedToId: preferred?.id ?? "",
            shift: preferred?.shift ?? "",
            area: f.area || preferred?.kebele || "",
          }
    );
  }, [preselectedWorker, session]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeWorkers = useMemo(
    () => workers.filter((w) => w.isActive !== false),
    [workers]
  );

  const assignedIssueMap = useMemo(() => {
    const map = new Map<string, WorkerTask>();
    for (const t of tasks ?? []) {
      const ref = t.reportRef?.trim();
      if (ref && ref !== "Direct Assignment" && !map.has(ref)) {
        map.set(ref, t);
      }
    }
    return map;
  }, [tasks]);

  const activeIssueByWorker = useMemo(
    () => getWorkerActiveIssueMap(tasks ?? [], reports, workerReports),
    [tasks, reports, workerReports]
  );

  const selectedWorker = activeWorkers.find((w) => w.id === form.assignedToId);
  const selectedCitizenReport = reports.find((r) => r.id === form.reportRef);
  const selectedReportExistingTask = selectedCitizenReport
    ? assignedIssueMap.get(selectedCitizenReport.id)
    : undefined;
  const selectedWorkerActiveIssue = selectedWorker
    ? activeIssueByWorker.get(selectedWorker.id)
    : undefined;

  const filteredTasks = useMemo(() => {
    const list = tasks ?? [];
    const needle = q.trim().toLowerCase();
    return list.filter((t) => {
      if (statusFilter === "overdue") {
        if (!t.isOverdue || t.status === "completed") return false;
      } else if (statusFilter !== "all" && t.status !== statusFilter) {
        return false;
      }
      if (workerFilter !== "all" && t.assignedToId !== workerFilter) return false;
      if (needle) {
        const hay = [t.title, t.description, t.assignedToName, t.reportRef ?? "", t.area ?? ""]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [tasks, statusFilter, workerFilter, q]);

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

  const handleCitizenReportChange = (reportId: string) => {
    const cr = reports.find((item) => item.id === reportId);
    if (!cr) {
      setForm((f) => ({ ...f, reportRef: "" }));
      setPinPos(null);
      return;
    }
    setPinPos(cr.lat !== undefined && cr.lng !== undefined ? { lat: cr.lat, lng: cr.lng } : null);
    const firstFreeWorker = activeWorkers.find((w) => !activeIssueByWorker.has(w.id));
    setForm((f) => ({
      ...f,
      reportRef: cr.id,
      assignedToId: activeIssueByWorker.has(f.assignedToId)
        ? firstFreeWorker?.id ?? ""
        : f.assignedToId,
      title: `Resolve ${cr.id}: ${cr.area}`,
      description: cr.description,
      area: cr.area,
      priority: cr.status === "returned" ? "urgent" : f.priority,
    }));
  };

  const handleWorkerChange = (workerId: string) => {
    const w = activeWorkers.find((item) => item.id === workerId);
    setForm((f) => ({
      ...f,
      assignedToId: workerId,
      shift: w?.shift ?? f.shift,
      area: f.reportRef ? f.area : w?.kebele || f.area,
    }));
  };

  const handleAssign = async (e: FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!form.assignedToId) {
      setFormError("Select an active worker to assign this task.");
      return;
    }
    setBusy(true);
    const res = await createProviderTask(session, {
      title: form.title,
      description: form.description,
      reportRef: form.reportRef,
      area: form.area,
      lat: pinPos?.lat ?? selectedCitizenReport?.lat,
      lng: pinPos?.lng ?? selectedCitizenReport?.lng,
      category: selectedCitizenReport?.category,
      shift: form.shift,
      assignedToId: form.assignedToId,
      priority: form.priority,
      dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : null,
    });
    setBusy(false);
    if (typeof res === "string") {
      setFormError(res);
      return;
    }
    pushToast("success", `Assigned "${res.title}" to ${res.assignedToName}.`);
    setPinPos(null);
    setShowMapPicker(false);
    setForm((f) => ({
      ...f,
      title: "",
      description: "",
      reportRef: "",
      area: selectedWorker?.kebele ?? "",
      priority: "medium",
      dueDate: "",
    }));
    await load();
  };

  return (
    <div>
      <PageHeader
        title="Task Assignments & Dispatch"
        subtitle="Select a citizen report to auto-fill location and instructions, choose an on-duty worker, and assign field work by kebele and shift."
      />

      <div className="grid gap-6 xl:grid-cols-12 xl:items-start">
        <section className="card overflow-hidden rounded-2xl xl:col-span-8">
          <div className="flex flex-wrap items-end justify-between gap-4 p-5">
            <div>
              <h2 className="text-base font-bold text-ink">Organization Tasks</h2>
              <p className="mt-0.5 text-sm text-muted">
                {tasks === null
                  ? "Loading..."
                  : `Showing ${filteredTasks.length} of ${tasks.length} tasks`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Icon
                  name="search"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                />
                <input
                  type="search"
                  aria-label="Search tasks"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search task, worker, kebele..."
                  className="rounded-full border border-line bg-surface py-2 pl-9 pr-4 text-sm focus:border-civic"
                />
              </div>
              <select
                aria-label="Filter by worker"
                value={workerFilter}
                onChange={(e) => setWorkerFilter(e.target.value)}
                className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium focus:border-civic"
              >
                <option value="all">All workers</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as TaskFilter)}
                className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium focus:border-civic"
              >
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
                <option value="overdue">Overdue</option>
              </select>
            </div>
          </div>

          <div className="border-t border-line p-5">
            {tasks === null ? (
              <p className="text-sm text-muted">Loading...</p>
            ) : filteredTasks.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted">
                No tasks match the current filter.
              </p>
            ) : (
              <ul className="grid gap-3">
                {filteredTasks.map((task) => {
                  const progress = getTaskProgressDisplay(task, workerReports);
                  return (
                    <li key={task.id} className="rounded-xl border border-line bg-paper p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-civic">
                            Assigned to {task.assignedToName}
                            {task.assignedToUsername ? ` (@${task.assignedToUsername})` : ""}
                            {task.shift ? ` · ${task.shift}` : ""}
                          </p>
                          <h3 className="mt-0.5 font-bold text-ink">{task.title}</h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {task.isOverdue && task.status !== "completed" && (
                            <span className="pill bg-alert-soft text-alert">Overdue</span>
                          )}
                          <span className="pill border border-line bg-surface text-muted">
                            {task.priority}
                          </span>
                          <span className={`pill ${progress.badgeClass}`}>
                            {progress.label}
                          </span>
                        </div>
                      </div>
                      {task.description && (
                        <p className="mt-1.5 text-sm text-muted">{task.description}</p>
                      )}

                      <div className="mt-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-muted">
                            {progress.workerReport
                              ? `Completion report ${progress.workerReport.id} (${progress.workerReport.images.length} photo(s))`
                              : "Worker field progress"}
                          </span>
                          <span className="font-bold text-ink">{progress.percent}%</span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${progress.barClass}`}
                            style={{ width: `${progress.percent}%` }}
                          />
                        </div>
                        {task.progressNote && (
                          <p className="mt-1.5 text-xs text-muted">
                            <span className="font-semibold text-ink">Latest note: </span>
                            {task.progressNote}
                          </p>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-xs text-muted">
                        <div className="flex flex-wrap items-center gap-3">
                          {task.area && (
                            <span className="inline-flex items-center gap-1 text-ink">
                              <Icon name="pin" className="h-3.5 w-3.5 text-civic" />
                              {task.area}
                            </span>
                          )}
                          {task.reportRef && task.reportRef !== "Direct Assignment" && (
                            <span>
                              Citizen Report:{" "}
                              <Link to={`/staff/report/${task.reportRef}`} className="link font-mono">
                                {task.reportRef}
                              </Link>
                              {" · 1-to-1"}
                            </span>
                          )}
                          {task.dueDate && (
                            <span>Due: {new Date(task.dueDate).toLocaleDateString()}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          {progress.workerReport && (
                            <Link
                              to={`/staff/provider/worker-reports/${progress.workerReport.id}`}
                              className="link font-semibold"
                            >
                              {progress.workerReport.status === "approved"
                                ? "View approved report"
                                : "Review report"}
                            </Link>
                          )}
                          <span>Created {new Date(task.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Assign New Task Form */}
        <form onSubmit={handleAssign} className="card rounded-2xl p-6 xl:col-span-4">
          <h2 className="text-base font-bold text-ink">Assign New Task</h2>
          <p className="mt-1 text-xs text-muted">
            Pick a citizen report to populate details automatically, or create a direct field task.
          </p>

          {activeWorkers.length === 0 ? (
            <div className="mt-4">
              <Alert tone="info" role="status">
                No active workers available.{" "}
                <Link to="/staff/provider/workers" className="link">
                  Add or activate a worker first.
                </Link>
              </Alert>
            </div>
          ) : (
            <>
              <label htmlFor="pt-ref" className="mt-4 block text-xs font-semibold">
                Citizen Report (auto-fills task &amp; location)
              </label>
              <select
                id="pt-ref"
                value={form.reportRef}
                onChange={(e) => handleCitizenReportChange(e.target.value)}
                className="input mt-1 text-sm"
              >
                <option value="">None (direct task)</option>
                {reports
                  .filter((r) => r.status !== "closed")
                  .map((r) => {
                    const existing = assignedIssueMap.get(r.id);
                    return (
                      <option key={r.id} value={r.id} disabled={Boolean(existing)}>
                        {r.id} — {r.area} ({r.status.replace("_", " ")})
                        {existing ? ` · Assigned to ${existing.assignedToName} (1-to-1)` : ""}
                      </option>
                    );
                  })}
              </select>

              {selectedCitizenReport && (
                <div className="mt-2.5 rounded-xl border border-civic/30 bg-civic-soft/30 p-3 text-xs">
                  <p className="font-semibold text-ink">{selectedCitizenReport.area}</p>
                  <p className="mt-0.5 line-clamp-2 text-muted">
                    {selectedCitizenReport.description}
                  </p>
                  {selectedCitizenReport.lat !== undefined &&
                    selectedCitizenReport.lng !== undefined && (
                      <p className="mt-1 font-mono text-[11px] text-civic">
                        GPS: {selectedCitizenReport.lat.toFixed(4)},{" "}
                        {selectedCitizenReport.lng.toFixed(4)}
                      </p>
                    )}
                </div>
              )}

              <label htmlFor="pt-worker" className="mt-3 block text-xs font-semibold">
                Assign to worker
              </label>
              <select
                id="pt-worker"
                value={form.assignedToId}
                onChange={(e) => handleWorkerChange(e.target.value)}
                className="input mt-1 text-sm"
              >
                <option value="">Choose a worker...</option>
                {activeWorkers.map((w) => {
                  const busyTask = form.reportRef ? activeIssueByWorker.get(w.id) : undefined;
                  return (
                    <option key={w.id} value={w.id} disabled={Boolean(busyTask)}>
                      {w.name} · {DUTY_TEXT[w.availability ?? "on_duty"]}
                      {w.kebele ? ` · ${w.kebele}` : ""}
                      {busyTask ? ` · Busy (${busyTask.reportRef})` : ""}
                    </option>
                  );
                })}
              </select>

              {selectedWorker && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-paper px-3 py-2 text-xs">
                  <AvailabilityBadge availability={selectedWorker.availability ?? "on_duty"} />
                  <span className="text-muted">
                    {selectedWorkerActiveIssue
                      ? `Assigned 1-to-1: ${selectedWorkerActiveIssue.reportRef}`
                      : selectedWorker.shift || "Available for issue"}
                  </span>
                </div>
              )}

              <label htmlFor="pt-title" className="mt-3 block text-xs font-semibold">
                Task title
              </label>
              <input
                id="pt-title"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g., Inspect burst valve near market"
                className="input mt-1 text-sm"
              />

              <label htmlFor="pt-area" className="mt-3 block text-xs font-semibold">
                Place / Kebele
              </label>
              <input
                id="pt-area"
                value={form.area}
                onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
                placeholder="e.g., Kebele 02 · Central Market"
                className="input mt-1 text-sm"
              />

              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setShowMapPicker((v) => !v)}
                  className="link text-xs font-semibold"
                >
                  {showMapPicker
                    ? "Hide map pin picker"
                    : pinPos
                      ? `Pin set (${pinPos.lat.toFixed(4)}, ${pinPos.lng.toFixed(4)}) · Edit on map`
                      : "Pin exact spot on map (optional)"}
                </button>
                {showMapPicker && (
                  <div className="mt-2">
                    <LocationPicker value={pinPos} onChange={setPinPos} />
                  </div>
                )}
              </div>

              <label htmlFor="pt-shift" className="mt-3 block text-xs font-semibold">
                Shift
              </label>
              <input
                id="pt-shift"
                value={form.shift}
                onChange={(e) => setForm((f) => ({ ...f, shift: e.target.value }))}
                placeholder="e.g., Day (08:00 – 17:00)"
                className="input mt-1 text-sm"
              />

              <label htmlFor="pt-desc" className="mt-3 block text-xs font-semibold">
                Instructions (optional)
              </label>
              <textarea
                id="pt-desc"
                rows={3}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="input mt-1 text-sm"
              />

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pt-prio" className="block text-xs font-semibold">
                    Priority
                  </label>
                  <select
                    id="pt-prio"
                    value={form.priority}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, priority: e.target.value as WorkerTaskPriority }))
                    }
                    className="input mt-1 text-sm"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="pt-due" className="block text-xs font-semibold">
                    Due date
                  </label>
                  <input
                    id="pt-due"
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
                    className="input mt-1 text-sm"
                  />
                </div>
              </div>

              {formError && (
                <div className="mt-3">
                  <Alert tone="error" role="alert">
                    {formError}
                  </Alert>
                </div>
              )}

              <button
                type="submit"
                disabled={
                  busy ||
                  Boolean(selectedReportExistingTask) ||
                  Boolean(form.reportRef && selectedWorkerActiveIssue)
                }
                className="btn btn-primary btn-sm mt-4 w-full"
              >
                {busy ? "Assigning..." : "Assign task to worker"}
              </button>
            </>
          )}
        </form>
      </div>

      <ToastList toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
    </div>
  );
}
