import { Link } from "react-router-dom";
import { FAQS } from "../faq";
import { PageHeader } from "../components/ui";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

export default function HelpPage() {
  const { t } = useTranslation("public");
  usePageTitle(t("FAQs"));
  return (
    <div className="max-w-4xl">
      <PageHeader title={t("Frequently asked questions")} subtitle={t("Verified guidance about CivicShield reporting and tracking.")} />
      <div className="grid gap-3">
        {FAQS.map((faq) => (
          <details key={faq.id} className="card rounded-xl p-5">
            <summary className="cursor-pointer font-semibold">{t(faq.question)}</summary>
            <p className="mt-3 text-sm leading-relaxed text-muted">{t(faq.answer)}</p>
            <p className="mt-2 text-xs text-muted">{t("Source: {{source}}", { source: faq.source })}</p>
          </details>
        ))}
      </div>
      <p className="mt-6 text-sm text-muted">{t("Need another answer?")} <Link to="/contact" className="link">{t("Contact and support information")}</Link>.</p>
    </div>
  );
}
