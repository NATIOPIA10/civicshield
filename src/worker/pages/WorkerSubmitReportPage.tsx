import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Alert } from "../../components/ui";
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

  const handleImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    try {
      const loaded = await Promise.all(
        files.map(
          (file) =>
            new Promise<ReportAttachmentImage>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve({
                id: `img-${Date.now()}-${file.name}`,
                name: file.name,
                data: String(reader.result ?? ""),
                type: file.type,
                size: file.size,
              });
              reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
              reader.readAsDataURL(file);
            })
        )
      );
      setImages((current) => [...current, ...loaded]);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not read the selected image.");
    }
  };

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
      <h1 className="mb-6 mt-2 text-3xl font-bold">Submit Completion Report</h1>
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

        <div>
          <label htmlFor="worker-report-images" className="block text-sm font-semibold">Repair photos</label>
          <input
            id="worker-report-images"
            type="file"
            accept="image/*"
            multiple
            onChange={handleImages}
            className="mt-2 block w-full text-sm"
          />
          {images.length > 0 && (
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {images.map((image) => (
                <li key={image.id} className="rounded-lg border border-line p-3">
                  {image.data && <img src={image.data} alt={image.name} className="mb-2 max-h-40 rounded object-cover" />}
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span>{image.name}</span>
                    <button
                      type="button"
                      className="link"
                      onClick={() => setImages((current) => current.filter((entry) => entry.id !== image.id))}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {error && <Alert tone="error" role="alert">{error}</Alert>}
        <button type="submit" disabled={saving || tasks.length === 0} className="btn btn-primary">
          {saving ? "Submitting..." : "Submit Completion Report"}
        </button>
      </form>
    </div>
  );
}
