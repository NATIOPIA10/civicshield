<<<<<<< HEAD
import { FormEvent, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CATEGORY_ICON, Icon } from "../../components/icons";
import { TaskPriorityBadge, TaskStatusBadge } from "../components/StatusBadge";
import { useWorkerData } from "../context/WorkerDataContext";
import type { TaskStatus } from "../types/worker";
import { WORKER_CATEGORY_META } from "../types/worker";
import { isTaskOverdue } from "../utils/storage";

export function WorkerTaskDetailPage() {
  const { id, taskId: legacyTaskId } = useParams<{ id?: string; taskId?: string }>();
  const resolvedId = id ?? legacyTaskId ?? "";
  const { loading, getTaskById, updateTaskProgress, toggleChecklistItem } = useWorkerData();
  const task = getTaskById(resolvedId);

  const [status, setStatus] = useState<TaskStatus>(task?.status ?? "pending");
  const [progressPercent, setProgressPercent] = useState<number>(task?.progressPercent ?? 0);
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(
    null
  );

  useEffect(() => {
    if (task) {
      setStatus(task.status);
      setProgressPercent(task.progressPercent);
    }
  }, [task]);

  if (loading) {
    return (
      <div className="card rounded-2xl p-8 text-center">
        <p className="text-sm text-muted">Loading task details...</p>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="card rounded-2xl p-8 text-center">
        <h1 className="text-xl font-bold text-ink">Task not found</h1>
        <p className="mt-2 text-sm text-muted">
          The requested task does not exist or belongs to a different worker account.
        </p>
        <Link to="/staff/worker/tasks" className="btn btn-primary btn-sm mt-5">
          Back to Assigned Tasks
        </Link>
      </div>
    );
  }

  const overdue = isTaskOverdue(task.dueDate, task.status);

  const handleSaveProgress = async (e: FormEvent) => {
    e.preventDefault();
    const res = await updateTaskProgress({
      taskId: task.id,
      status,
      progressPercent: status === "completed" ? 100 : progressPercent,
      note,
    });

    if (res.ok) {
      setNote("");
      setFeedback({ tone: "success", text: "Task progress and field log updated." });
    } else {
      setFeedback({ tone: "error", text: res.error ?? "Failed to update task." });
    }
  };

  const quickStatusChange = async (nextStatus: TaskStatus, pct: number, autoNote: string) => {
    const res = await updateTaskProgress({
      taskId: task.id,
      status: nextStatus,
      progressPercent: pct,
      note: autoNote,
    });
    if (res.ok) {
      setFeedback({ tone: "success", text: autoNote });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/staff/worker/tasks" className="link inline-flex items-center gap-1.5 text-sm">
          &larr; Back to Assigned Tasks
        </Link>
        <Link to={`/staff/worker/submit-report/${task.id}`} className="btn btn-primary btn-sm">
          <Icon name="camera" className="h-4 w-4" />
          Submit Completion Report
        </Link>
      </div>

      {/* Task Header Card */}
      <section className="card rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-civic-soft text-civic">
              <Icon name={CATEGORY_ICON[task.category]} className="h-5 w-5" />
            </span>
            <div>
              <p className="font-mono text-xs font-semibold text-muted">
                {task.id} · Citizen Ref {task.reportRef} · {WORKER_CATEGORY_META[task.category].label}
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">{task.title}</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {overdue && <span className="pill bg-alert-soft text-alert">Overdue</span>}
            <TaskPriorityBadge priority={task.priority} />
            <TaskStatusBadge status={task.status} />
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-ink">{task.description}</p>

        <dl className="mt-6 grid gap-4 border-t border-line pt-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-semibold text-muted">Location / Area</dt>
            <dd className="mt-1 font-semibold text-ink">{task.area}</dd>
            <dd className="text-xs text-muted">{task.addressDetails}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">Assigned By</dt>
            <dd className="mt-1 font-semibold text-ink">{task.assignedBy}</dd>
            <dd className="text-xs text-muted">
              Assigned {new Date(task.assignedAt).toLocaleDateString()}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">Target Due Date</dt>
            <dd className={`mt-1 font-semibold ${overdue ? "text-alert" : "text-ink"}`}>
              {new Date(task.dueDate).toLocaleString()}
            </dd>
            <dd className="text-xs text-muted">
              Updated {new Date(task.updatedAt).toLocaleString()}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">Coordinates</dt>
            <dd className="mt-1 font-mono text-xs text-ink">
              {task.coordinates
                ? `${task.coordinates.lat.toFixed(4)}, ${task.coordinates.lng.toFixed(4)}`
                : "Not provided"}
            </dd>
          </div>
        </dl>

        {task.safetyEquipment.length > 0 && (
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Required Safety & Field Gear
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {task.safetyEquipment.map((item) => (
                <span key={item} className="pill border border-line bg-paper text-ink">
                  {item}
                </span>
              ))}
            </div>
=======
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Icon } from "../../components/icons";
import SpotMap from "../../components/SpotMap";
import { Alert } from "../../components/ui";
import { directionsLink, mapLink } from "../../mapLinks";
import { useWorkerData } from "../context/WorkerDataContext";
import type { TaskChecklistItem, TaskStatus } from "../types/worker";

export function WorkerTaskDetailPage() {
  const { id = "" } = useParams();
  const { loading, getTaskById, updateTaskProgress, toggleChecklistItem } = useWorkerData();
  const task = getTaskById(id);
  const [status, setStatus] = useState<TaskStatus>("pending");
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressNote, setProgressNote] = useState("");
  const [checklist, setChecklist] = useState<TaskChecklistItem[]>([]);
  const [initializedTaskId, setInitializedTaskId] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!task || initializedTaskId === id) return;
    setStatus(task.status);
    setProgressPercent(task.progressPercent);
    setChecklist(task.checklist);
    setInitializedTaskId(id);
  }, [id, initializedTaskId, task]);

  const saveProgress = async () => {
    if (!task) return;
    setSaving(true);
    setMessage("");
    setError("");
    const result = await updateTaskProgress({
      taskId: task.id,
      status,
      progressPercent,
      note: progressNote,
      checklist,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Could not update task progress.");
      return;
    }
    setProgressNote("");
    setMessage("Task progress and field log updated.");
  };

  const handleChecklistChange = (itemId: string) => {
    const result = toggleChecklistItem(id, itemId);
    if (!result.ok || !result.data) {
      setError(result.error ?? "Could not update the checklist.");
      return;
    }
    setChecklist(result.data.checklist);
  };

  if (loading) return <p className="text-muted">Loading task...</p>;
  if (!task) return <Alert tone="error" role="alert">Task not found.</Alert>;

  return (
    <div className="grid gap-6">
      <header>
        <Link to="/staff/worker/tasks" className="link text-sm">Back to assigned tasks</Link>
        <h1 className="mt-2 text-3xl font-bold">{task.title}</h1>
        {task.description && <p className="mt-2 text-muted">{task.description}</p>}
      </header>

      <section className="card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Field Location &amp; Shift
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-base font-bold text-ink">
              <Icon name="pin" className="h-4 w-4 text-civic" />
              {task.area}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {task.addressDetails}
              {task.shift ? ` · Shift: ${task.shift}` : ""}
            </p>
          </div>
          {task.lat !== undefined && task.lng !== undefined && (
            <div className="flex flex-wrap gap-2">
              <a
                href={mapLink(task.lat, task.lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                Open in OpenStreetMap
              </a>
              <a
                href={directionsLink(task.lat, task.lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm"
              >
                Get directions
              </a>
            </div>
          )}
        </div>
        {task.lat !== undefined && task.lng !== undefined && (
          <div className="mt-4">
            <SpotMap lat={task.lat} lng={task.lng} label={`Location map for ${task.title}`} />
>>>>>>> main
          </div>
        )}
      </section>

<<<<<<< HEAD
      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.tone === "error"
              ? "border-alert/30 bg-alert-soft text-alert"
              : "border-civic/30 bg-civic-soft text-civic-dark dark:text-civic-light"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Progress Update Controls */}
        <section className="card rounded-2xl p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-ink">Update Progress & Status</h2>
            <div className="flex flex-wrap gap-2">
              {task.status === "pending" && (
                <button
                  type="button"
                  onClick={() =>
                    quickStatusChange("in_progress", Math.max(task.progressPercent, 15), "Started work on site.")
                  }
                  className="btn btn-primary btn-sm"
                >
                  Start Work
                </button>
              )}
              {task.status === "in_progress" && (
                <button
                  type="button"
                  onClick={() =>
                    quickStatusChange("on_hold", task.progressPercent, "Placed task on hold.")
                  }
                  className="btn btn-secondary btn-sm"
                >
                  Put On Hold
                </button>
              )}
              {task.status === "on_hold" && (
                <button
                  type="button"
                  onClick={() =>
                    quickStatusChange("in_progress", task.progressPercent, "Resumed field work.")
                  }
                  className="btn btn-primary btn-sm"
                >
                  Resume Work
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleSaveProgress} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="task-status-select" className="block text-sm font-semibold">
                  Task Status
                </label>
                <select
                  id="task-status-select"
                  value={status}
                  onChange={(e) => {
                    const next = e.target.value as TaskStatus;
                    setStatus(next);
                    if (next === "completed") setProgressPercent(100);
                  }}
                  className="input mt-1.5 text-sm"
                >
                  <option value="pending">Pending</option>
                  <option value="in_progress">In Progress</option>
                  <option value="on_hold">On Hold</option>
                  <option value="completed">Completed</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between text-sm font-semibold">
                  <label htmlFor="task-progress-range">Completion Percentage</label>
                  <span className="font-mono text-civic">{progressPercent}%</span>
                </div>
                <input
                  id="task-progress-range"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={progressPercent}
                  onChange={(e) => setProgressPercent(Number(e.target.value))}
                  className="mt-3 w-full accent-civic"
                />
                <div className="mt-2 flex gap-1.5">
                  {[25, 50, 75, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setProgressPercent(pct)}
                      className="rounded-md border border-line bg-paper px-2 py-0.5 text-xs font-semibold hover:bg-civic-soft"
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="task-progress-note" className="block text-sm font-semibold">
                Field Progress Note
              </label>
              <textarea
                id="task-progress-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Log inspection findings, parts installed, or blockers..."
                className="input mt-1.5 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button type="submit" className="btn btn-primary btn-sm">
                Save Progress Update
              </button>
              <Link to={`/staff/worker/submit-report/${task.id}`} className="link text-sm">
                Ready to finish? Submit Completion Report &rarr;
              </Link>
            </div>
          </form>

          {/* Field Checklist */}
          {task.checklist.length > 0 && (
            <div className="mt-7 border-t border-line pt-5">
              <h3 className="text-sm font-bold text-ink">Field Verification Checklist</h3>
              <p className="mt-0.5 text-xs text-muted">
                Check off completed steps to update task completion progress automatically.
              </p>
              <ul className="mt-3 grid gap-2">
                {task.checklist.map((item) => (
                  <li key={item.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm transition-colors hover:border-civic">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => toggleChecklistItem(task.id, item.id)}
                        className="h-4 w-4 rounded border-line text-civic focus:ring-civic"
                      />
                      <span className={item.done ? "text-muted line-through" : "text-ink"}>
                        {item.label}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Progress Timeline */}
        <section className="card rounded-2xl p-6 lg:col-span-5">
          <h2 className="text-lg font-bold text-ink">Activity & Progress Log</h2>
          {task.updates.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No progress updates logged yet.</p>
          ) : (
            <ol className="mt-4 space-y-4 border-l-2 border-line pl-4">
              {[...task.updates].reverse().map((entry) => (
                <li key={entry.id} className="relative">
                  <span
                    aria-hidden
                    className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-civic"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink">{entry.authorName}</span>
                    <span className="font-mono text-[11px] text-muted">
                      {entry.progressPercent}% · {new Date(entry.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted">{entry.note}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
=======
      <section className="card p-5 sm:p-6">
        <h2 className="text-xl font-bold">Update Progress &amp; Status</h2>
        <label htmlFor="task-status" className="mt-5 block text-sm font-semibold">Task Status</label>
        <select
          id="task-status"
          value={status}
          onChange={(event) => setStatus(event.target.value as TaskStatus)}
          className="input mt-1 max-w-md"
        >
          <option value="pending">Pending</option>
          <option value="in_progress">In progress</option>
          <option value="on_hold">On hold</option>
          <option value="completed">Completed</option>
        </select>

        <fieldset className="mt-5">
          <legend className="text-sm font-semibold">Progress percentage</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {[0, 25, 50, 75, 100].map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={progressPercent === value}
                onClick={() => setProgressPercent(value)}
                className={`btn btn-sm ${progressPercent === value ? "btn-primary" : "btn-ghost"}`}
              >
                {value}%
              </button>
            ))}
          </div>
        </fieldset>

        <label htmlFor="field-progress-note" className="mt-5 block text-sm font-semibold">Field Progress Note</label>
        <textarea
          id="field-progress-note"
          rows={4}
          value={progressNote}
          onChange={(event) => setProgressNote(event.target.value)}
          className="input mt-1"
          placeholder="Describe the work completed so far"
        />

        <fieldset className="mt-5">
          <legend className="text-sm font-semibold">Field checklist</legend>
          <div className="mt-2 grid gap-2">
            {checklist.map((item) => (
              <label key={item.id} className="flex items-center gap-3 rounded-lg border border-line p-3">
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() => handleChecklistChange(item.id)}
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {error && <div className="mt-4"><Alert tone="error" role="alert">{error}</Alert></div>}
        {message && <div className="mt-4"><Alert tone="success" role="status">{message}</Alert></div>}
        {task.updates.filter((update) => update.note).map((update) => (
          <p key={update.id} className="mt-4 text-sm text-muted">{update.note}</p>
        ))}
        <button type="button" disabled={saving} onClick={saveProgress} className="btn btn-primary mt-5">
          {saving ? "Saving..." : "Save Progress Update"}
        </button>
      </section>
>>>>>>> main
    </div>
  );
}
