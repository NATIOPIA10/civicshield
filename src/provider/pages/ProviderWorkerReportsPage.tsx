import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSession } from "../../api/client";
import { Icon } from "../../components/icons";
import { Alert, PageHeader } from "../../components/ui";
import { usePageTitle } from "../../usePageTitle";
import { ReportStatusBadge } from "../../worker/components/StatusBadge";
import type { WorkerReportStatus } from "../../worker/types/worker";
import {
  listOrgWorkerCompletionReports,
  type ProviderWorkerReport,
} from "../services/providerWorkflow";

type FilterKey = "all" | WorkerReportStatus;

export function ProviderWorkerReportsPage() {
  usePageTitle("Worker reports");
  const [session] = useState(getSession);
  const [reports, setReports] = useState<ProviderWorkerReport[] | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    if (!session || session.role !== "provider") return;
    const list = await listOrgWorkerCompletionReports(session);
    setReports(list);
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const list = reports ?? [];
    const needle = q.trim().toLowerCase();
    return list.filter((r) => {
      if (filter !== "all" && r.status !== filter) return false;
      if (needle) {
        const hay = [r.id, r.taskId, r.taskTitle, r.workerName, r.reportRef, r.summary]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [reports, filter, q]);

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

  const list = reports ?? [];
  const counts = {
    all: list.length,
    submitted: list.filter((r) => r.status === "submitted").length,
    under_review: list.filter((r) => r.status === "under_review").length,
    approved: list.filter((r) => r.status === "approved").length,
    revision_requested: list.filter((r) => r.status === "revision_requested").length,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Worker Completion Reports"
        subtitle="Inspect work summaries and photo evidence submitted by your field workers, approve or request revisions, and forward verified resolutions to the City Administrator."
      />

      <section className="card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter worker reports">
            {(
              [
                ["all", "All Reports", counts.all],
                ["submitted", "Submitted", counts.submitted],
                ["under_review", "Under Review", counts.under_review],
                ["approved", "Approved", counts.approved],
                ["revision_requested", "Revision Requested", counts.revision_requested],
              ] as const
            ).map(([key, label, count]) => {
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(key)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-civic text-white"
                      : "border border-line bg-paper text-ink hover:bg-civic-soft"
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      active ? "bg-white/20 text-white" : "bg-surface text-muted"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Icon
              name="search"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              aria-label="Search worker reports"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search report, worker, task..."
              className="input pl-9 text-sm"
            />
          </div>
        </div>
      </section>

      {reports === null ? (
        <p className="text-muted">Loading worker completion reports...</p>
      ) : filtered.length === 0 ? (
        <div className="card rounded-2xl p-10 text-center">
          <p className="text-base font-semibold text-ink">No worker completion reports found.</p>
          <p className="mt-1 text-sm text-muted">
            {list.length === 0
              ? "When workers in your organization submit completion reports, they will appear here for review."
              : "Try clearing the search query or selecting a different status filter."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((rpt) => (
            <article key={rpt.id} className="card rounded-2xl p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <Link
                      to={`/staff/provider/worker-reports/${rpt.id}`}
                      className="link font-mono font-bold"
                    >
                      {rpt.id}
                    </Link>
                    <span>·</span>
                    <span className="font-semibold text-ink">{rpt.workerName}</span>
                    {rpt.reportRef && rpt.reportRef !== "Direct Assignment" && (
                      <>
                        <span>·</span>
                        <span className="font-mono">Citizen Ref {rpt.reportRef}</span>
                      </>
                    )}
                    <span>·</span>
                    <span>{new Date(rpt.submittedAt).toLocaleString()}</span>
                  </div>
                  <h2 className="mt-1.5 text-lg font-bold text-ink">
                    <Link
                      to={`/staff/provider/worker-reports/${rpt.id}`}
                      className="hover:text-civic hover:underline"
                    >
                      {rpt.taskTitle}
                    </Link>
                  </h2>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{rpt.summary}</p>
                  <p className="mt-2 text-xs text-muted">
                    {rpt.hoursSpent}h logged · {rpt.images.length} evidence photo(s)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <ReportStatusBadge status={rpt.status} />
                  <Link
                    to={`/staff/provider/worker-reports/${rpt.id}`}
                    className="btn btn-primary btn-sm"
                  >
                    Review & Action
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
