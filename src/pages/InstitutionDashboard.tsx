import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSession, listStaffReports } from "../api/client";
import StatCard from "../components/StatCard";
import { PageHeader } from "../components/ui";
import type { Report } from "../types";
import { sessionPortalPath } from "../portalRoutes";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

const ACTIVE = new Set(["work_planning", "in_progress", "more_evidence_required", "reopened"]);
const CLOSED = new Set(["resolved", "rejected", "duplicate_linked", "withdrawn"]);

export default function InstitutionDashboard() {
  const { t } = useTranslation("staff");
  usePageTitle(t("Institution dashboard"));
  const session = getSession();
  const [reports, setReports] = useState<Report[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session || session.role !== "provider") return;
    listStaffReports(session)
      .then(setReports)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Institution work could not be loaded."));
  }, []);

  if (!session || session.role !== "provider") {
    return <p role="alert" className="text-alert">{t("Sign in with an institution account to view this portal.")}</p>;
  }
  const rows = reports ?? [];
  const workPlanning = rows.filter((report) => report.status === "work_planning").length;
  const inProgress = rows.filter((report) => ACTIVE.has(report.status) && report.status !== "work_planning").length;
  const pendingReview = rows.filter((report) => report.status === "pending_inspection").length;
  const returned = rows.filter((report) => report.status === "more_evidence_required").length;
  const overdue = rows.filter((report) => report.overdue).length;
  const complete = rows.filter((report) => CLOSED.has(report.status)).length;
  const reportsPath = sessionPortalPath(session, "reports");

  return (
    <div>
      <PageHeader title={t("Institution dashboard")} subtitle={t("Work assigned to {{organization}}.", { organization: session.organizationName || t("your institution") })} />
      {error && <p role="alert" className="mb-4 text-alert">{error}</p>}
      {!reports && !error && <p className="text-muted">{t("Loading...")}</p>}
      {reports && (
        <>
          <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard hero label={t("Assigned reports")} value={String(rows.length)} hint={t("Visible only to your institution")} to={reportsPath} />
            <StatCard label={t("New assignments")} value={String(workPlanning)} hint={t("Acknowledge and plan work")} to={`${reportsPath}?filter=start`} />
            <StatCard label={t("Work in progress")} value={String(inProgress)} hint={t("Active work or correction")} to={`${reportsPath}?filter=doing`} />
            <StatCard label={t("Submitted for review")} value={String(pendingReview)} hint={t("Awaiting administrator review")} to={`${reportsPath}?filter=wait`} />
            <StatCard label={t("Returned work")} value={String(returned)} hint={t("Further work or evidence requested")} to={`${reportsPath}?filter=doing`} />
            <StatCard label={t("Overdue work")} value={String(overdue)} hint={t("Based on assigned deadline")} danger={overdue > 0} to={reportsPath} />
            <StatCard label={t("Completed reports")} value={String(complete)} hint={t("Resolved or otherwise closed")} to={`${reportsPath}?filter=closed`} />
          </dl>
          <section className="card mt-6 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold">{t("Recent assignments")}</h2>
                <p className="mt-1 text-sm text-muted">{t("Only work assigned to your institution is shown.")}</p>
              </div>
              <Link className="btn btn-secondary btn-sm" to={reportsPath}>{t("View assigned reports")}</Link>
            </div>
            {rows.length === 0 ? <p className="mt-4 text-sm text-muted">{t("No reports have been assigned to your institution.")}</p> : (
              <ul className="mt-4 divide-y divide-line">
                {rows.slice(0, 5).map((report) => (
                  <li key={report.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <Link className="link font-mono" to={`${reportsPath}/${encodeURIComponent(report.id)}`}>{report.id}</Link>
                    <span className="min-w-0 flex-1 truncate">{report.title || report.description}</span>
                    <span className="pill bg-paper">{t(report.status)}</span>
                    {report.overdue && <span className="pill bg-alert-soft text-alert">{t("Overdue")}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
