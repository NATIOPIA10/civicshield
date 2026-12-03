import { Link } from "react-router-dom";
import { PageHeader } from "../components/ui";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

export default function ContactPage() {
  const { t } = useTranslation("public");
  usePageTitle(t("Contact"));
  return (
    <div className="max-w-3xl">
      <PageHeader title={t("Contact CivicShield")} subtitle={t("Use the appropriate CivicShield process for a report or question.")} />
      <section className="card rounded-2xl p-6">
        <h2 className="font-semibold">{t("Report a service issue")}</h2>
        <p className="mt-2 text-sm text-muted">{t("CivicShield currently collects no citizen email address or phone number and does not send email or SMS. Keep your Report ID and tracking code to check updates.")}</p>
        <Link to="/report" className="btn btn-primary mt-4">{t("Report an issue")}</Link>
        <Link to="/track" className="btn btn-secondary ml-2 mt-4">{t("Track a report")}</Link>
        <h2 className="mt-7 font-semibold">{t("Ask a CivicShield question")}</h2>
        <p className="mt-2 text-sm text-muted">{t("Use the citizen-support chat. It answers from approved CivicShield guidance and will say when information is unavailable.")}</p>
        <Link to="/help" className="link mt-3 inline-block">{t("Read FAQs")}</Link>
        <p className="mt-7 border-t border-line pt-4 text-sm text-muted">{t("No official city email, telephone number or external contact integration has been configured in this prototype. Do not rely on CivicShield for emergency assistance.")}</p>
      </section>
    </div>
  );
}
