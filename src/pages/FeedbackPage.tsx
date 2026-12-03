import { useEffect, useState } from "react";
import { getSession, listAllReportsForDashboard } from "../api/client";
import { PageHeader } from "../components/ui";
import type { Report } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

export default function FeedbackPage() {
  const { t } = useTranslation("staff");
  usePageTitle(t("Citizen feedback"));
  const session = getSession();
  const [reports, setReports] = useState<Report[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (session?.role === "admin") listAllReportsForDashboard(session).then(setReports).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Feedback could not be loaded."));
  }, []);
  if (!session || session.role !== "admin") return <p role="alert" className="text-alert">{t("This page is for city administrators.")}</p>;
  const feedback = reports?.filter((report) => report.feedback).sort((a, b) => (b.feedback?.at || "").localeCompare(a.feedback?.at || "")) ?? [];

  return (
    <div>
      <PageHeader title={t("Citizen feedback")} subtitle={t("Ratings and comments submitted after approved resolutions.")} />
      {error && <p role="alert" className="mb-4 text-alert">{error}</p>}
      {!reports && !error && <p className="text-muted">{t("Loading...")}</p>}
      {reports && feedback.length === 0 && <p className="text-muted">{t("No citizen feedback has been submitted yet.")}</p>}
      <ul className="grid gap-4">
        {feedback.map((report) => (
          <li key={report.id} className="card rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-sm">{report.id}</span>
              <span aria-label={t("Rating: {{rating}} out of 5", { rating: report.feedback!.rating })} className="font-semibold">{report.feedback!.rating} / 5</span>
              <time className="text-sm text-muted" dateTime={report.feedback!.at}>{new Date(report.feedback!.at).toLocaleDateString()}</time>
            </div>
            {report.feedback!.comment && <p className="mt-3 border-t border-line pt-3">{report.feedback!.comment}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
