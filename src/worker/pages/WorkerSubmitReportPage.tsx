import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Icon } from "../../components/icons";
import { ImageUploadPreview } from "../components/ImageUploadPreview";
import { TaskPriorityBadge, TaskStatusBadge } from "../components/StatusBadge";
import { useWorkerData } from "../context/WorkerDataContext";
import type { ReportAttachmentImage } from "../types/worker";

export function WorkerSubmitReportPage() {
  const { taskId: paramTaskId } = useParams<{ taskId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { loading, tasks, submitCompletionReport } = useWorkerData();

  const initialTaskId =
    paramTaskId ??
    searchParams.get("taskId") ??
    tasks.find((t) => t.status !== "completed")?.id ??
    tasks[0]?.id ??
    "";

  const [selectedTaskId, setSelectedTaskId] = useState(initialTaskId);
  const [summary, setSummary] = useState("");
  const [actionTaken, setActionTaken] = useState("");
  const [materialsUsed, setMaterialsUsed] = useState("");
  const [hoursSpent, setHoursSpent] = useState("2");
  const [images, setImages] = useState<ReportAttachmentImage[]>([]);
  const [markCompleted, setMarkCompleted] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (paramTaskId && tasks.some((t) => t.id === paramTaskId)) {
      setSelectedTaskId(paramTaskId);
      return;
    }
    if (!selectedTaskId && tasks.length > 0) {
      const preferred =
        searchParams.get("taskId") ??
        tasks.find((t) => t.status !== "completed")?.id ??
        tasks[0].id;
      setSelectedTaskId(preferred);
    }
  }, [paramTaskId, searchParams, selectedTaskId, tasks]);

  const selectedTask = tasks.find((t) => t.id === selectedTaskId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");

    const res = await submitCompletionReport({
      taskId: selectedTaskId,
      summary,
      actionTaken,
      materialsUsed,
      hoursSpent: Number(hoursSpent),
      images,
      markTaskCompleted: markCompleted,
    });

    if (!res.ok || !res.data) {
      setError(res.error ?? "Unable to submit completion report.");
      return;
    }

    navigate(`/staff/worker/reports?created=${encodeURIComponent(res.data.id)}`);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Submit Completion Report
          </h1>
          <p className="mt-1 text-sm text-muted">
            Document completed field repairs, materials used, hours spent, and attach photo evidence.
          </p>
        </div>
        <Link to="/staff/worker/reports" className="btn btn-secondary btn-sm">
          View Report History
        </Link>
      </div>

      {loading ? (
        <div className="card rounded-2xl p-8 text-center">
          <p className="text-sm text-muted">Loading assigned tasks...</p>
        </div>
      ) : tasks.length === 0 ? (
        <div className="card rounded-2xl p-8 text-center">
          <p className="font-semibold text-ink">No tasks assigned to your account.</p>
          <p className="mt-1 text-sm text-muted">
            Completion reports can only be submitted against assigned field tasks.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card space-y-6 rounded-2xl p-6 sm:p-8">
          <div>
            <label htmlFor="rpt-task-select" className="block text-sm font-semibold">
              Select Assigned Task
            </label>
            <select
              id="rpt-task-select"
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              className="input mt-1.5 text-sm"
            >
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} — {t.title} ({t.status.replace("_", " ")})
                </option>
              ))}
            </select>

            {selectedTask && (
              <div className="mt-3 rounded-xl border border-line bg-paper p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-xs font-semibold text-muted">
                    {selectedTask.id} · Ref {selectedTask.reportRef} · {selectedTask.area}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <TaskPriorityBadge priority={selectedTask.priority} />
                    <TaskStatusBadge status={selectedTask.status} />
                  </div>
                </div>
                <p className="mt-1.5 text-sm text-muted">{selectedTask.description}</p>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="rpt-summary" className="block text-sm font-semibold">
              Work Completion Summary <span className="text-alert">*</span>
            </label>
            <textarea
              id="rpt-summary"
              rows={3}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Summarize what was diagnosed, repaired, and verified on site (minimum 10 characters)..."
              className="input mt-1.5 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="rpt-action" className="block text-sm font-semibold">
                Technical Action Taken
              </label>
              <textarea
                id="rpt-action"
                rows={3}
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value)}
                placeholder="e.g., Isolated valve, installed repair clamp, flushed line and verified pressure."
                className="input mt-1.5 text-sm"
              />
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="rpt-materials" className="block text-sm font-semibold">
                  Materials & Parts Used
                </label>
                <input
                  id="rpt-materials"
                  type="text"
                  value={materialsUsed}
                  onChange={(e) => setMaterialsUsed(e.target.value)}
                  placeholder="e.g., 2x 100A fuse links, silicone seal"
                  className="input mt-1.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="rpt-hours" className="block text-sm font-semibold">
                  Hours Spent <span className="text-alert">*</span>
                </label>
                <input
                  id="rpt-hours"
                  type="number"
                  min={0.25}
                  max={48}
                  step={0.25}
                  required
                  value={hoursSpent}
                  onChange={(e) => setHoursSpent(e.target.value)}
                  className="input mt-1.5 text-sm"
                />
              </div>
            </div>
          </div>

          <ImageUploadPreview images={images} onChange={setImages} />

          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-paper px-4 py-3 text-sm font-medium">
            <input
              type="checkbox"
              checked={markCompleted}
              onChange={(e) => setMarkCompleted(e.target.checked)}
              className="h-4 w-4 rounded border-line text-civic focus:ring-civic"
            />
            <span>Mark the selected task as Completed (100%) when this report is submitted</span>
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-alert/30 bg-alert-soft px-4 py-3 text-sm font-medium text-alert"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-5">
            <Link to="/staff/worker/tasks" className="btn btn-ghost">
              Cancel
            </Link>
            <button type="submit" className="btn btn-primary">
              <Icon name="check" className="h-4 w-4" />
              Submit Completion Report
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
