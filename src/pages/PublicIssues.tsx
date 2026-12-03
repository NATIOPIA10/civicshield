import { PageHeader } from "../components/ui";
import IssueStats from "../components/IssueStats";
import { CATEGORIES } from "../types";
import { usePageTitle } from "../usePageTitle";
import { usePublicIssues } from "../usePublicIssues";
import { useTranslation } from "react-i18next";

export default function PublicIssues() {
  const { t } = useTranslation("public");
  usePageTitle(t("Public service statistics"));
  const { data, error } = usePublicIssues();

  if (!data && error) return <p role="alert" className="text-alert">{error}</p>;
  if (!data) return <p className="text-muted">{t("Loading...")}</p>;

  return (
    <div>
      <PageHeader
        title={t("Public service statistics")}
        subtitle={t("An aggregated view of reviewed CivicShield reports. The three mutually exclusive status groups add up to the total. Individual report details, photos, tracking information, staff notes and precise locations are not published here.")}
      />
      <IssueStats stats={data.stats} />
      <section className="card mt-8 rounded-2xl p-5" aria-labelledby="category-summary">
        <h2 id="category-summary" className="font-semibold">{t("Reviewed reports by service category")}</h2>
        <p className="mt-1 text-sm text-muted">{t("Counts are aggregate only and do not identify individual reports.")}</p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {CATEGORIES.map((category) => (
            <li key={category.id} className="flex items-center justify-between rounded-lg bg-paper px-4 py-3">
              <span>{t(category.label)}</span>
              <span className="font-semibold">{data.byCategory[category.id] ?? 0}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
