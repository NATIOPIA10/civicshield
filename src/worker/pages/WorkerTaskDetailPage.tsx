import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Icon } from "../../components/icons";
import SpotMap from "../../components/SpotMap";
import { Alert } from "../../components/ui";
import { areaMapSearchLink, directionsLink, googleMapsDirectionsLink, mapLink } from "../../mapLinks";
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
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/staff/worker/tasks" className="link text-sm">Back to assigned tasks</Link>
          <h1 className="mt-2 text-3xl font-bold">{task.title}</h1>
          {task.description && <p className="mt-2 text-muted">{task.description}</p>}
        </div>
        <Link to={`/staff/worker/submit-report/${task.id}`} className="btn btn-primary btn-sm">
          Submit solved issue report
        </Link>
      </header>

      <section className="card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              {task.reportRef && task.reportRef !== "Direct Assignment"
                ? `Assigned Citizen Report Map · ${task.reportRef}`
                : "Field Location & Shift"}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-base font-bold text-ink">
              <Icon name="pin" className="h-4 w-4 text-civic" />
              {task.reportArea || task.area}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {task.addressDetails}
              {task.shift ? ` · Shift: ${task.shift}` : ""}
            </p>
            {task.reportDescription && (
              <p className="mt-2 max-w-2xl rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink">
                <span className="font-semibold text-muted">Citizen report: </span>
                {task.reportDescription}
              </p>
            )}
          </div>
          {(task.reportLat ?? task.lat) !== undefined && (task.reportLng ?? task.lng) !== undefined ? (
            <div className="flex flex-wrap gap-2">
              <a
                href={mapLink((task.reportLat ?? task.lat)!, (task.reportLng ?? task.lng)!)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                Open in OpenStreetMap
              </a>
              <a
                href={directionsLink((task.reportLat ?? task.lat)!, (task.reportLng ?? task.lng)!)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                OSM directions
              </a>
              <a
                href={googleMapsDirectionsLink((task.reportLat ?? task.lat)!, (task.reportLng ?? task.lng)!)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm"
              >
                Go to map
              </a>
            </div>
          ) : (
            <a
              href={areaMapSearchLink(task.reportArea || task.area)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
            >
              Go to map
            </a>
          )}
        </div>
        {(task.reportLat ?? task.lat) !== undefined && (task.reportLng ?? task.lng) !== undefined ? (
          <div className="mt-4">
            <SpotMap
              lat={(task.reportLat ?? task.lat)!}
              lng={(task.reportLng ?? task.lng)!}
              label={
                task.reportRef && task.reportRef !== "Direct Assignment"
                  ? `Citizen report map for ${task.reportRef}`
                  : `Location map for ${task.title}`
              }
            />
          </div>
        ) : (
          <p className="mt-3 rounded-xl border border-line bg-paper px-3 py-2 text-xs text-muted">
            No exact GPS pin was marked by the citizen; use &ldquo;Go to map&rdquo; above to open {task.reportArea || task.area} on the map.
          </p>
        )}
        {task.reportPhoto && (
          <div className="mt-4">
            <p className="mb-1.5 text-xs font-semibold text-muted">Citizen-submitted problem photo</p>
            <img
              src={task.reportPhoto}
              alt={`Citizen photo for ${task.reportRef}`}
              className="max-h-56 rounded-xl border border-line object-cover"
            />
          </div>
        )}
      </section>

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
    </div>
  );
}
