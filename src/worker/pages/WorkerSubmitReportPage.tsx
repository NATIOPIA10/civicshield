import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Alert } from "../../components/ui";
import { ImageUploadPreview } from "../components/ImageUploadPreview";
import { useWorkerData } from "../context/WorkerDataContext";
import type { ReportAttachmentImage } from "../types/worker";

export function WorkerSubmitReportPage() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const { loading, tasks, submitCompletionReport } = useWorkerData();
  const [selectedTaskId, setSelectedTaskId] = useState(taskId ?? "");
  const [summary, setSummary] = useState("");
  const [technicalAction, setTechnicalAction] = useState("");
  const [materials, setMaterials] = useState("");
  const [hoursSpent, setHoursSpent] = useState("1");
  const [images, setImages] = useState<ReportAttachmentImage[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (taskId) setSelectedTaskId(taskId);
  }, [taskId]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!selectedTaskId) {
      setError("Select an assigned task.");
      return;
    }
    if (!summary.trim()) {
      setError("Enter a work completion summary.");
      return;
    }
    setSaving(true);
    const result = await submitCompletionReport({
      taskId: selectedTaskId,
      summary,
      actionTaken: technicalAction,
      materialsUsed: materials,
      hoursSpent: Number(hoursSpent),
      images,
    });
    setSaving(false);
    if (!result.ok || !result.data) {
      setError(result.error ?? "Could not submit the completion report.");
      return;
    }
    navigate("/staff/worker/reports");
  };

  if (loading) return <p className="text-muted">Loading assigned tasks...</p>;

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/staff/worker" className="link text-sm">Back to dashboard</Link>
      <h1 className="mt-2 text-3xl font-bold">Submit Solved Issue Report</h1>
      <p className="mb-6 mt-2 text-sm text-muted">
        Submit the completed work and photo evidence for your service provider to review and approve before sending to City Administration.
      </p>
      <form onSubmit={submit} className="card grid gap-5 p-5 sm:p-7">
        <div>
          <label htmlFor="completion-task" className="block text-sm font-semibold">Select Assigned Task</label>
          <select
            id="completion-task"
            value={selectedTaskId}
            onChange={(event) => setSelectedTaskId(event.target.value)}
            className="input mt-1"
            required
          >
            <option value="">Choose a task</option>
            {tasks.map((task) => (
              <option key={task.id} value={task.id}>{task.title}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="completion-summary" className="block text-sm font-semibold">Work Completion Summary</label>
          <textarea
            id="completion-summary"
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            rows={4}
            className="input mt-1"
            required
          />
        </div>

        <div>
          <label htmlFor="technical-action" className="block text-sm font-semibold">Technical Action Taken</label>
          <textarea
            id="technical-action"
            value={technicalAction}
            onChange={(event) => setTechnicalAction(event.target.value)}
            rows={3}
            className="input mt-1"
          />
        </div>

        <div>
          <label htmlFor="materials-used" className="block text-sm font-semibold">Materials &amp; Parts Used</label>
          <textarea
            id="materials-used"
            value={materials}
            onChange={(event) => setMaterials(event.target.value)}
            rows={2}
            className="input mt-1"
          />
        </div>

        <div>
          <label htmlFor="hours-spent" className="block text-sm font-semibold">Hours spent</label>
          <input
            id="hours-spent"
            type="number"
            min="0.1"
            step="0.1"
            value={hoursSpent}
            onChange={(event) => setHoursSpent(event.target.value)}
            className="input mt-1"
            required
          />
        </div>

        <ImageUploadPreview images={images} onChange={setImages} />

        {error && <Alert tone="error" role="alert">{error}</Alert>}
        <button type="submit" disabled={saving || tasks.length === 0} className="btn btn-primary">
          {saving ? "Submitting..." : "Submit Completion Report"}
        </button>
      </form>
    </div>
  );
}
