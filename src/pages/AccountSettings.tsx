import { Link } from "react-router-dom";
import { getSession } from "../api/client";
import { PageHeader } from "../components/ui";
import { sessionPortalPath } from "../portalRoutes";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

export default function AccountSettings() {
  const { t } = useTranslation("staff");
  usePageTitle(t("Profile and account"));
  const session = getSession();
  if (!session || session.role !== "provider") return <p role="alert" className="text-alert">{t("Sign in with an institution account to view this portal.")}</p>;

  return (
    <div className="max-w-3xl">
      <PageHeader title={t("Profile and account")} subtitle={t("Your account is managed by the City Administrator.")} />
      <dl className="card grid gap-5 rounded-2xl p-6 sm:grid-cols-2">
        <div><dt className="text-sm text-muted">{t("Name")}</dt><dd className="mt-1 font-semibold">{session.name}</dd></div>
        <div><dt className="text-sm text-muted">{t("Portal role")}</dt><dd className="mt-1 font-semibold">{t("Service provider")}</dd></div>
        <div><dt className="text-sm text-muted">{t("Organization")}</dt><dd className="mt-1 font-semibold">{session.organizationName || t("Not available")}</dd></div>
        <div><dt className="text-sm text-muted">{t("Username")}</dt><dd className="mt-1 font-mono">{session.username || t("Not available")}</dd></div>
      </dl>
      <p className="mt-4 text-sm text-muted">{t("For account access changes, contact an authorized City Administrator. Password changes are handled through the account administrator.")}</p>
      <Link to={sessionPortalPath(session)} className="btn btn-secondary mt-5">{t("Back to dashboard")}</Link>
    </div>
  );
}
