import { PageHeader } from "../components/ui";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

export default function PrivacyPage() {
  const { t } = useTranslation("public");
  usePageTitle(t("Privacy policy"));
  return (
    <div className="max-w-4xl">
      <PageHeader title={t("Privacy policy")} subtitle={t("How CivicShield handles report details and staff access in this project prototype.")} />
      <div className="card space-y-6 rounded-2xl p-6 leading-relaxed">
        <section>
          <h2 className="font-semibold">{t("Information submitted")}</h2>
          <p className="mt-2 text-sm text-muted">{t("A report contains the title, category, description, approximate area, and optional photo and map coordinates. The citizen portal does not ask for a name, email or phone number.")}</p>
        </section>
        <section>
          <h2 className="font-semibold">{t("Tracking credentials")}</h2>
          <p className="mt-2 text-sm text-muted">{t("The Report ID and randomly generated tracking code are returned at submission. The code is stored as a keyed digest and is not recoverable. Anyone with both credentials may see the report's public tracking information, so keep the code private.")}</p>
        </section>
        <section>
          <h2 className="font-semibold">{t("Staff access and public information")}</h2>
          <p className="mt-2 text-sm text-muted">{t("City Administrators can review city-wide records. Institution users are restricted by the server to work assigned to their own organization. Internal notes, staff discussions, photos, evidence and exact coordinates are not part of public statistics or public listings.")}</p>
        </section>
        <section>
          <h2 className="font-semibold">{t("Retention and deployment")}</h2>
          <p className="mt-2 text-sm text-muted">{t("This prototype does not yet publish a formal retention schedule or citizen account deletion process. Production deployment must establish retention, backup, access and incident-response policies with the responsible city authority.")}</p>
        </section>
        <p className="border-t border-line pt-4 text-sm text-muted">{t("This notice describes the current prototype behavior and is not a substitute for an approved legal privacy notice.")}</p>
      </div>
    </div>
  );
}
