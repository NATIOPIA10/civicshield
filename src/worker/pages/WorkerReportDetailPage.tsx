import { Link, useParams } from "react-router-dom";
import { Alert } from "../../components/ui";
import { useWorkerData } from "../context/WorkerDataContext";

export function WorkerReportDetailPage() {
  const { id = "" } = useParams();
  const { loading, getReportById } = useWorkerData();
  const report = getReportById(id);

  if (loading) return <p className="text-muted">Loading report...</p>;
  if (!report) return <Alert tone="error" role="alert">Report not found.</Alert>;

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/staff/worker/reports" className="link text-sm">Back to report history</Link>
      <h1 className="mt-2 text-3xl font-bold">{report.taskTitle}</h1>
      <p className="mt-2 text-muted">Submitted {new Date(report.submittedAt).toLocaleString()}</p>

      <section className="card mt-6 p-5">
        <h2 className="text-xl font-bold">Review Status Tracker</h2>
        <p className="mt-2">
          Current status: <span className="font-semibold">{report.status.replace("_", " ")}</span>
        </p>
        {report.reviewerComment && (
          <div className="mt-3 rounded-lg border border-line bg-paper p-3 text-sm">
            <p className="font-semibold">
              Reviewer Note ({report.reviewerName || "Service Provider"}):
            </p>
            <p className="mt-1 text-muted">{report.reviewerComment}</p>
          </div>
        )}
        <h3 className="mt-5 font-semibold">Status History Log</h3>
        <ol className="mt-3 grid gap-3 border-l-2 border-line pl-4">
          {report.statusHistory.map((event) => (
            <li key={event.id}>
              <p className="font-medium">{event.status.replace("_", " ")}</p>
              <p className="text-sm text-muted">{new Date(event.timestamp).toLocaleString()}</p>
              <p className="text-sm">{event.note}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="card mt-4 grid gap-4 p-5">
        <div>
          <h2 className="font-semibold">Work Completion Summary</h2>
          <p className="mt-1">{report.summary}</p>
        </div>
        <div>
          <h2 className="font-semibold">Technical Action Taken</h2>
          <p className="mt-1">{report.actionTaken || "—"}</p>
        </div>
        <div>
          <h2 className="font-semibold">Materials &amp; Parts Used</h2>
          <p className="mt-1">{report.materialsUsed || "—"}</p>
        </div>
        <p>Hours spent: {report.hoursSpent}</p>
        {report.images.length > 0 && (
          <div>
            <h2 className="font-semibold">Repair photos</h2>
            <ul className="mt-2 grid gap-3 sm:grid-cols-2">
              {report.images.map((image) => (
                <li key={image.id}>
                  {(image.dataUrl || image.data) && (
                    <img
                      src={image.dataUrl || image.data}
                      alt={image.name}
                      className="max-h-56 rounded object-cover"
                    />
                  )}
                  <p className="mt-1 text-sm">{image.name}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
