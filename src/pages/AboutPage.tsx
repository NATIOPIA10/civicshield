import { Link } from "react-router-dom";
import { PageHeader } from "../components/ui";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

export default function AboutPage() {
  const { t } = useTranslation("public");
  usePageTitle(t("About CivicShield"));
  return (
    <div className="max-w-4xl">
      <PageHeader title={t("About CivicShield")} subtitle={t("Citizen Issue Reporting, Institutional Work Management, and Public-Service Accountability Platform.")} />
      <div className="card grid gap-5 rounded-2xl p-6 leading-relaxed">
        <p>{t("CivicShield is designed for Dilla City to connect citizens, the City Administrator and authorized service-provider institutions through one accountable report workflow.")}</p>
        <p>{t("Citizens can report electricity, water, telecommunications and public infrastructure problems without creating an account. City staff review reports, institutions manage assigned work, and resolutions require administrator approval.")}</p>
        <p>{t("This project prototype is not an emergency response service. For urgent danger, contact the appropriate local emergency authority directly.")}</p>
        <Link to="/report" className="btn btn-primary justify-self-start">{t("Report a public-service issue")}</Link>
      </div>
    </div>
  );
}
