import { Link } from "react-router-dom";
import { PageHeader } from "../../components/ui";
import { useWorkerData } from "../context/WorkerDataContext";

export function WorkerReportsPage() {
  const { loading, reports } = useWorkerData();

  if (loading) return <p className="text-muted">Loading reports...</p>;

  return (
    <div>
      <PageHeader title="Report History & Status Tracking" />
      {reports.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="text-muted">No completion reports submitted yet.</p>
          <Link to="/staff/worker/submit-report" className="btn btn-primary btn-sm mt-4">
            Submit a report
          </Link>
        </div>
      ) : (
        <ul className="grid gap-4">
          {reports.map((report) => (
            <li key={report.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{report.taskTitle}</h2>
                  <p className="mt-1 text-sm text-muted">
                    {new Date(report.submittedAt).toLocaleString()}
                    {report.reportRef ? ` · ${report.reportRef}` : ""}
                  </p>
                </div>
                <span className="pill bg-signal-soft text-signal">
                  {report.status.replace("_", " ")}
                </span>
              </div>
              <p className="mt-3">{report.summary}</p>
              <Link to={`/staff/worker/reports/${report.id}`} className="btn btn-ghost btn-sm mt-4">
                View report
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
