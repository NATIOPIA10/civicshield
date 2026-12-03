import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSession, listAuditLogs } from "../api/client";
import type { AuditLogRecord } from "../api/client";
import { PageHeader } from "../components/ui";
import { sessionPortalPath } from "../portalRoutes";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

export default function AuditLogsPage() {
  const { t } = useTranslation("staff");
  usePageTitle(t("Audit logs"));
  const session = getSession();
  const [logs, setLogs] = useState<AuditLogRecord[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    listAuditLogs().then(setLogs).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Audit logs could not be loaded."));
  }, []);
  if (!session || session.role !== "admin") return <p role="alert" className="text-alert">{t("This page is for city administrators.")}</p>;

  return (
    <div>
      <PageHeader title={t("Audit logs")} subtitle={t("Recent administrative and workflow events recorded by the server.")} />
      {error && <p role="alert" className="mb-4 text-alert">{error}</p>}
      {!logs && !error && <p className="text-muted">{t("Loading...")}</p>}
      {logs && logs.length === 0 && <p className="text-muted">{t("No audit events have been recorded yet.")}</p>}
      {logs && logs.length > 0 && (
        <div className="card overflow-x-auto rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead className="bg-paper text-muted"><tr>
              {[t("Time"), t("Actor"), t("Action"), t("Report ID"), t("Details")].map((heading) => <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>)}
            </tr></thead>
            <tbody>{logs.map((log) => (
              <tr key={log.id} className="border-t border-line align-top">
                <td className="whitespace-nowrap px-4 py-3">{new Date(log.createdAt).toLocaleString()}</td>
                <td className="px-4 py-3">{log.actor || t("System / public")}</td>
                <td className="px-4 py-3 font-medium">{t(log.action)}</td>
                <td className="px-4 py-3">{log.reportId ? <Link className="link font-mono" to={`${sessionPortalPath(session, "reports")}/${encodeURIComponent(log.reportId)}`}>{log.reportId}</Link> : "—"}</td>
                <td className="max-w-md break-words px-4 py-3 font-mono text-xs">{JSON.stringify(log.details)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
