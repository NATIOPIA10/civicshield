import { FormEvent, type ReactNode, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { listPublicAnnouncements, type PublicAnnouncement } from "../api/client";
import { CATEGORY_ICON, Icon, type IconName } from "../components/icons";
import IssueStats from "../components/IssueStats";
import { Alert } from "../components/ui";
import { PAD } from "../layoutClasses";
import { FAQS } from "../faq";
import { CATEGORIES, type CategoryId } from "../types";
import { usePageTitle } from "../usePageTitle";
import { usePublicIssues } from "../usePublicIssues";
import { useTranslation } from "react-i18next";

const SERVICE_LABELS: Record<CategoryId, string> = {
  electricity: "Electricity",
  water: "Water supply",
  telecom: "Telecommunications",
  infrastructure: "Public infrastructure",
};

const STEPS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "clipboard",
    title: "Citizen submission",
    text: "Describe the issue, choose a service category, and provide an approximate location. A photo is optional, and no citizen account is required.",
  },
  {
    icon: "building",
    title: "City review and institution assignment",
    text: "City staff review the report and, when appropriate, assign it to the responsible service-provider institution.",
  },
  {
    icon: "shield",
    title: "Work and independent verification",
    text: "The service provider records its work and submits evidence. City staff review the evidence before a report is marked resolved.",
  },
];

const HOME_FAQS = ["how-report", "codes", "privacy"].flatMap((id) => {
  const faq = FAQS.find((item) => item.id === id);
  return faq ? [faq] : [];
});

function Section({
  id,
  tone = "white",
  children,
}: {
  id: string;
  tone?: "white" | "paper";
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`${tone === "white" ? "bg-white" : "bg-paper"} py-14 md:py-20 ${PAD}`}
    >
      <div className="mx-auto max-w-7xl">{children}</div>
    </section>
  );
}

function SectionHeading({ id, title, description }: { id: string; title: string; description?: string }) {
  const { t } = useTranslation("public");
  return (
    <div className="max-w-3xl">
      <h2 id={id} className="text-2xl font-bold tracking-tight sm:text-3xl">
        {t(title)}
      </h2>
      {description && <p className="mt-3 text-base leading-relaxed text-muted">{t(description)}</p>}
    </div>
  );
}

export default function Home() {
  const { t } = useTranslation("public");
  usePageTitle(t("Dilla City public services"));
  const navigate = useNavigate();
  const { data: issues, error: issuesError, loading: issuesLoading } = usePublicIssues();
  const [id, setId] = useState("");
  const [announcements, setAnnouncements] = useState<PublicAnnouncement[] | null>(null);
  const [announcementsError, setAnnouncementsError] = useState(false);

  useEffect(() => {
    let active = true;
    listPublicAnnouncements()
      .then((items) => {
        if (active) {
          setAnnouncements(
            [...items]
              .sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt))
              .slice(0, 3),
          );
        }
      })
      .catch(() => {
        if (active) setAnnouncementsError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const goToTracking = (event: FormEvent) => {
    event.preventDefault();
    const reportId = id.trim();
    navigate(`/track${reportId ? `?id=${encodeURIComponent(reportId)}` : ""}`);
  };

  return (
    <div>
      <section className={`relative isolate overflow-hidden bg-civic-dark text-white ${PAD}`}>
        <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -right-36 -top-48 h-[34rem] w-[34rem] rounded-full border border-white/10" />
          <div className="absolute -right-16 -top-28 h-[25rem] w-[25rem] rounded-full border border-white/10" />
          <div className="absolute bottom-0 right-1/3 h-72 w-72 rounded-full bg-civic/40 blur-3xl" />
        </div>

        <div className="mx-auto grid max-w-7xl gap-12 py-14 md:py-20 lg:grid-cols-[1.25fr_0.75fr] lg:items-center lg:gap-16 lg:py-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-semibold text-white/90">
              <Icon name="globe" className="h-4 w-4" />
              {t("A citizen service prototype for Dilla City")}
            </p>
            <h1 className="mt-6 max-w-3xl text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              {t("Report a local issue. Follow its progress.")}
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/80 sm:text-xl">
              {t("Use CivicShield to report electricity, water, telecommunications, or public infrastructure problems. City staff review reports and share approved progress you can track securely.")}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/report" className="btn btn-lg bg-white text-civic-dark hover:bg-civic-soft">
                {t("Report an issue")}
                <Icon name="arrow" />
              </Link>
              <Link to="/track" className="btn btn-lg border border-white/50 bg-white/10 text-white hover:bg-white/20">
                {t("Track my report")}
              </Link>
            </div>
            <p className="mt-6 max-w-2xl text-sm leading-relaxed text-white/70">
              {t("CivicShield is an academic project prototype, not an officially adopted city service.")}
            </p>
          </div>

          <form onSubmit={goToTracking} className="rounded-2xl border border-white/20 bg-white p-6 text-ink shadow-2xl sm:p-8">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-civic-soft text-civic-dark">
              <Icon name="search" className="h-6 w-6" />
            </span>
            <h2 className="mt-5 text-xl font-bold">{t("Already submitted a report?")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {t("Enter your Report ID here. You will also need the private tracking code given when you submitted the report.")}
            </p>
            <label htmlFor="home-report-id" className="mt-5 block text-sm font-semibold">
              {t("Report ID")}
            </label>
            <input
              id="home-report-id"
              name="reportId"
              autoComplete="off"
              value={id}
              onChange={(event) => setId(event.target.value)}
              className="input mt-2"
            />
            <button type="submit" className="btn btn-primary mt-4 w-full">
              {t("Continue to secure tracking")}
              <Icon name="arrow" />
            </button>
            <p className="mt-4 border-t border-line pt-4 text-xs leading-relaxed text-muted">
              <strong className="text-ink">{t("Keep your tracking code private.")}</strong>{" "}
              {t("Your Report ID identifies the report; the separate code helps protect access to its status.")}
            </p>
          </form>
        </div>
      </section>

      <Section id="services-heading" tone="paper">
        <SectionHeading
          id="services-heading"
          title="What can you report?"
          description="Choose the service area that best matches the problem. You can review your selection before sending the report."
        />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {CATEGORIES.map((category) => (
            <Link
              key={category.id}
              to={`/report?category=${category.id}`}
              className="group flex min-h-56 flex-col rounded-2xl border border-line bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-civic/50 hover:shadow-lg focus-visible:outline-offset-4"
            >
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-civic-soft text-civic-dark">
                <Icon name={CATEGORY_ICON[category.id]} className="h-6 w-6" />
              </span>
              <span className="mt-5 text-lg font-bold">{t(SERVICE_LABELS[category.id])}</span>
              <span className="mt-2 flex-1 text-sm leading-relaxed text-muted">{t(category.hint)}</span>
              <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-civic-dark">
                {t("Report this")}
                <Icon name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          ))}
        </div>
      </Section>

      <Section id="how-heading">
        <SectionHeading
          id="how-heading"
          title="How CivicShield works"
          description="A clear sequence from citizen submission to a reviewed outcome."
        />
        <ol className="mt-8 grid gap-4 lg:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="relative rounded-2xl border border-line bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-civic-soft text-civic-dark">
                  <Icon name={step.icon} className="h-6 w-6" />
                </span>
                <span className="font-mono text-sm font-semibold tracking-widest text-civic">
                  {t("STEP {{number}}", { number: `0${index + 1}` })}
                </span>
              </div>
              <h3 className="mt-5 text-lg font-bold">{t(step.title)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{t(step.text)}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="statistics-heading" tone="paper">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            id="statistics-heading"
            title="Public service report statistics"
            description="Aggregate counts for reports in the reviewed public workflow. No individual report details are shown."
          />
          <Link to="/issues" className="link inline-flex items-center gap-2">
            {t("View statistics")}
            <Icon name="arrow" className="h-4 w-4" />
          </Link>
        </div>

        {issuesLoading && (
          <div aria-busy="true" className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <span className="sr-only">{t("Loading public statistics")}</span>
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} aria-hidden="true" className="h-28 animate-pulse rounded-2xl border border-line bg-white" />
            ))}
          </div>
        )}
        {issuesError && (
          <Alert tone="info" role="status">
            {t("Public statistics are temporarily unavailable. Please try again later.")}
          </Alert>
        )}
        {issues && (
          <div className="mt-8">
            <IssueStats stats={issues.stats} />
            <p className="mt-4 text-sm leading-relaxed text-muted">
              {t("The three status groups are mutually exclusive and add up to the total. New, clarification-needed, rejected, duplicate, and withdrawn reports are not included.")}
            </p>
            {issues.stats.reported === 0 && (
              <p role="status" className="mt-4 rounded-xl border border-line bg-white px-5 py-4 text-sm text-muted">
                {t("There are no reviewed reports in the public statistics yet.")}
              </p>
            )}
          </div>
        )}
      </Section>

      <Section id="announcements-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            id="announcements-heading"
            title="Public announcements"
            description="Notices published for public viewing through CivicShield."
          />
          <Link to="/announcements" className="link inline-flex items-center gap-2">
            {t("All announcements")}
            <Icon name="arrow" className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-8" aria-live="polite">
          {announcementsError && (
            <Alert tone="info" role="status">
              {t("Announcements are temporarily unavailable. Please try again later.")}
            </Alert>
          )}
          {!announcements && !announcementsError && (
            <div className="grid gap-4 md:grid-cols-3" aria-busy="true">
              <span className="sr-only">{t("Loading announcements")}</span>
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} aria-hidden="true" className="h-40 animate-pulse rounded-2xl border border-line bg-paper" />
              ))}
            </div>
          )}
          {announcements?.length === 0 && (
            <p role="status" className="rounded-xl border border-line bg-paper px-5 py-4 text-sm text-muted">
              {t("There are no current public announcements.")}
            </p>
          )}
          {!!announcements?.length && (
            <div className="grid gap-4 md:grid-cols-3">
              {announcements.map((announcement) => (
                <article key={announcement.id} className="rounded-2xl border border-line bg-white p-6 shadow-sm">
                  <time dateTime={announcement.publishedAt} className="text-xs font-semibold uppercase tracking-wide text-civic-dark">
                    {new Date(announcement.publishedAt).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </time>
                  <h3 className="mt-3 text-lg font-bold leading-snug">{announcement.title}</h3>
                  <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm leading-relaxed text-muted">{announcement.body}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      </Section>

      <Section id="why-heading" tone="paper">
        <SectionHeading
          id="why-heading"
          title="Why CivicShield?"
          description="Designed to make public-service reporting clearer while keeping private report details out of public statistics."
        />
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            { icon: "clipboard" as const, title: "A clear place to report", text: "Send a report without creating a citizen account, and keep the reference details for tracking." },
            { icon: "shield" as const, title: "Private tracking", text: "Use both your Report ID and a separate private code to view status information for your report." },
            { icon: "checkCircle" as const, title: "Reviewed outcomes", text: "Service-provider work and evidence are reviewed by city staff before a report is marked resolved." },
          ].map((item) => (
            <article key={item.title} className="rounded-2xl border border-line bg-white p-6 shadow-sm">
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-civic-soft text-civic-dark">
                <Icon name={item.icon} className="h-6 w-6" />
              </span>
              <h3 className="mt-5 text-lg font-bold">{t(item.title)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{t(item.text)}</p>
            </article>
          ))}
        </div>
      </Section>

      <Section id="faq-heading">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <SectionHeading
              id="faq-heading"
              title="Frequently asked questions"
              description="Short answers to common questions about reporting, tracking, and privacy."
            />
            <Link to="/help" className="btn btn-secondary mt-6">
              {t("Read all FAQs")}
              <Icon name="arrow" />
            </Link>
          </div>
          <div className="grid content-start gap-3">
            {HOME_FAQS.map((faq) => (
              <details key={faq.id} className="rounded-xl border border-line bg-white p-5 shadow-sm">
                <summary className="cursor-pointer font-semibold leading-relaxed marker:text-civic">
                  {t(faq.question)}
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted">{t(faq.answer)}</p>
              </details>
            ))}
          </div>
        </div>
      </Section>

      <Section id="support-heading" tone="paper">
        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-2xl bg-civic-dark p-7 text-white sm:p-9">
            <p className="text-sm font-semibold uppercase tracking-wider text-white/70">{t("Need support?")}</p>
            <h2 id="support-heading" className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              {t("Find guidance or contact the project team")}
            </h2>
            <p className="mt-3 max-w-2xl leading-relaxed text-white/80">
              {t("Browse verified CivicShield help or see the contact page for the support channels currently available in this prototype.")}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/help" className="btn bg-white text-civic-dark hover:bg-civic-soft">{t("Help and FAQs")}</Link>
              <Link to="/contact" className="btn border border-white/50 bg-white/10 text-white hover:bg-white/20">{t("Contact and support")}</Link>
            </div>
          </div>
          <aside className="rounded-2xl border border-line bg-white p-7 sm:p-9">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-civic-soft text-civic-dark">
              <Icon name="shield" className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-lg font-bold">{t("Your privacy matters")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {t("Public statistics show totals only. Keep your tracking code private, and read how report information is handled.")}
            </p>
            <Link to="/privacy" className="link mt-4 inline-flex items-center gap-2">
              {t("Read the privacy notice")}
              <Icon name="arrow" className="h-4 w-4" />
            </Link>
          </aside>
        </div>
      </Section>

      <section className={`${PAD} bg-alert-soft py-6`} aria-labelledby="emergency-heading">
        <div className="mx-auto flex max-w-6xl items-start gap-4">
          <Icon name="shield" className="mt-0.5 h-6 w-6 shrink-0 text-alert" />
          <div>
            <h2 id="emergency-heading" className="font-bold text-alert">{t("Not for emergencies")}</h2>
            <p className="mt-1 text-sm leading-relaxed text-ink">
              {t("CivicShield is not an emergency service or dispatch system, and reports may not receive immediate attention. If someone is in immediate danger, contact the appropriate local emergency service.")}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
