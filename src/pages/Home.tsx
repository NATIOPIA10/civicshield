import { FormEvent, ReactNode, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CATEGORY_ICON, Icon, IconName, Logo } from "../components/icons";
import IssueCard from "../components/IssueCard";
import IssueStats from "../components/IssueStats";
import { PAD } from "../layoutClasses";
import { CATEGORIES } from "../types";
import { usePageTitle } from "../usePageTitle";
import { usePublicIssues } from "../usePublicIssues";
import { useTranslation } from "react-i18next";

const DILLA_SHOWCASE = [
  {
    src: "/images/dilla-city-1.jpg",
    tag: "Dilla City Skyline",
    title: "Connected neighborhoods across Dilla",
    caption: "Serving every kebele from the valley center to the green Gedeo highlands.",
  },
  {
    src: "/images/dilla-corridor-5.jpg",
    tag: "MESOB Civic Center",
    title: "Modern public service delivery",
    caption: "Routing citizen reports directly to the accountable office until verification.",
  },
  {
    src: "/images/dilla-corridor-16.jpg",
    tag: "Dilla Corridor Plaza",
    title: "Protected lighting & urban infrastructure",
    caption: "Keeping Dilla's plazas, streetlamps, roads, and public corridors thriving.",
  },
  {
    src: "/images/dilla-corridor-8.jpg",
    tag: "Parks & Water Care",
    title: "Clean spaces & reliable utilities",
    caption: "Rapid maintenance for water lines, drainage, and shared neighborhood spaces.",
  },
];

function ShowcaseImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="card-dark flex aspect-[16/10] w-full flex-col items-center justify-center p-6 text-center text-white">
        <Logo className="h-12 w-12 rounded-2xl bg-white p-1.5" />
        <p className="mt-3 text-sm font-semibold text-white/90">{alt}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-105"
    />
  );
}

const ACTIONS: { to: string; icon: IconName; title: string; text: string }[] = [
  { to: "/report", icon: "clipboard", title: "Report a problem", text: "Tell us what is wrong and where. It takes about two minutes." },
  { to: "/track", icon: "search", title: "Track my report", text: "Enter your Report ID and see where it is, step by step." },
  { to: "/issues", icon: "checkCircle", title: "See what has been fixed", text: "Browse reviewed reports in Dilla, with photos and results." },
];

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "clipboard", title: "You report it", text: "Describe the problem, pin the place on the map and add a photo. No account needed, and you get a Report ID to follow it." },
  { icon: "clock", title: "We review and assign", text: "The city administration checks your report and sends it to the institution responsible for fixing it." },
  { icon: "checkCircle", title: "It is fixed and checked", text: "The institution does the work and uploads evidence. A report is closed only after the administration has checked it." },
];

function Band({ tone, label, children }: { tone: "white" | "paper"; label: string; children: ReactNode }) {
  return (
    <section aria-labelledby={label} className={`${tone === "white" ? "bg-surface" : "bg-paper"} py-12 md:py-16 ${PAD}`}>
      {children}
    </section>
  );
}

export default function Home() {
  const { t } = useTranslation("public");
  usePageTitle("");
  const nav = useNavigate();
  const issues = usePublicIssues();
  const [id, setId] = useState("");
  const go = (e: FormEvent) => {
    e.preventDefault();
    nav(`/track${id ? `?id=${encodeURIComponent(id.trim())}` : ""}`);
  };

  return (
    <div className="animate-enter">
      <section className={`relative overflow-hidden border-b border-line bg-gradient-to-br from-civic-soft via-surface to-surface py-10 sm:py-14 md:py-20 ${PAD}`}>
        <div className="grid items-center gap-10 lg:grid-cols-[1.25fr_1fr] lg:gap-12">
          <div>
            <div className="inline-flex items-center gap-2.5 rounded-full border border-line bg-surface px-3.5 py-1.5 shadow-sm">
              <Logo className="h-6 w-6 shrink-0" />
              <span className="text-xs font-semibold text-civic-dark sm:text-sm">
                {t("Dilla City public services")}
              </span>
            </div>
            <h1 className="mt-5 max-w-4xl text-3xl font-bold leading-[1.12] tracking-tight sm:text-5xl xl:text-6xl">
              {t("Report a public-service problem and follow it until it is fixed.")}
            </h1>
            <p className="mt-4 max-w-2xl text-base text-muted sm:mt-5 sm:text-lg">
              {t("Electricity, water, telecom or road problems: tell us once, with a photo and a pin on the map. The right institution is assigned, and nothing is closed until the evidence has been checked.")}
            </p>
            <div className="mt-7 grid gap-3 sm:mt-8 sm:flex sm:flex-wrap">
              <Link to="/report" className="btn btn-primary btn-lg w-full sm:w-auto">
                {t("Report an issue")} <Icon name="arrow" />
              </Link>
              <Link to="/track" className="btn btn-secondary btn-lg w-full sm:w-auto">
                {t("Track a report")}
              </Link>
            </div>
            <ul className="mt-7 grid max-w-2xl gap-2.5 text-sm text-muted sm:mt-8 sm:grid-cols-3">
              {["No account needed", "Every step is recorded", "Closed only after checking"].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-civic-soft text-civic">
                    <Icon name="check" className="h-3.5 w-3.5" />
                  </span>
                  {t(item)}
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-5">
            <div className="group relative overflow-hidden rounded-2xl border border-line bg-surface shadow-lg">
              <ShowcaseImage
                src="/images/dilla-city-1.jpg"
                alt={t("Aerial panorama of Dilla City and the green Gedeo highlands")}
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent p-4 text-white sm:p-5">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-white/90">
                    {t("Dilla City · CivicShield Portal")}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold sm:text-base">
                  {t("Transparent neighborhood reporting & verified repairs")}
                </p>
              </div>
            </div>

            <form onSubmit={go} className="card p-5 shadow-md sm:p-6">
              <h2 className="text-lg font-semibold sm:text-xl">{t("Already reported something?")}</h2>
              <p className="mt-1 text-sm text-muted">{t("Enter your Report ID, then your tracking code on the next page.")}</p>
              <label htmlFor="rid" className="mt-4 block text-sm font-semibold">{t("Report ID")}</label>
              <div className="mt-1.5 flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="rid"
                  value={id}
                  onChange={(e) => setId(e.target.value)}
                  placeholder="CS-2026-0001"
                  className="input flex-1 font-mono"
                />
                <button className="btn btn-secondary shrink-0 sm:px-6">{t("Track report")}</button>
              </div>
            </form>
          </div>
        </div>
      </section>

      <Band tone="paper" label="actions-heading">
        <h2 id="actions-heading" className="text-2xl font-bold tracking-tight">{t("What would you like to do?")}</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {ACTIONS.map((a) => (
            <Link key={a.to} to={a.to} className="card-interactive group flex items-start gap-4 p-5 sm:p-6">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-civic text-white shadow-sm"><Icon name={a.icon} className="h-6 w-6" /></span>
              <span className="flex-1">
                <span className="block text-lg font-semibold">{t(a.title)}</span>
                <span className="mt-1 block text-sm text-muted sm:text-base">{t(a.text)}</span>
              </span>
              <Icon name="arrow" className="mt-1 h-5 w-5 text-civic transition-transform group-hover:translate-x-1" />
            </Link>
          ))}
        </div>
      </Band>

      <Band tone="white" label="dilla-gallery-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="pill bg-civic-soft text-civic-dark">{t("Dilla City, Gedeo")}</span>
            <h2 id="dilla-gallery-heading" className="mt-2 text-2xl font-bold tracking-tight">
              {t("Serving Every Kebele in Dilla City")}
            </h2>
          </div>
          <Link to="/report" className="link text-sm">
            {t("Report an issue")}
          </Link>
        </div>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {DILLA_SHOWCASE.map((item) => (
            <article key={item.src} className="card-interactive group overflow-hidden">
              <div className="relative overflow-hidden">
                <ShowcaseImage src={item.src} alt={t(item.title)} />
                <span className="pill absolute left-3 top-3 bg-surface/90 text-civic-dark shadow-sm backdrop-blur-sm">
                  {t(item.tag)}
                </span>
              </div>
              <div className="p-5">
                <h3 className="text-base font-bold text-ink sm:text-lg">{t(item.title)}</h3>
                <p className="mt-1.5 text-sm text-muted">{t(item.caption)}</p>
              </div>
            </article>
          ))}
        </div>
      </Band>

      <Band tone="paper" label="how-heading">
        <h2 id="how-heading" className="text-2xl font-bold tracking-tight">{t("How it works")}</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card-interactive p-6">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-civic-soft text-civic"><Icon name={s.icon} className="h-6 w-6" /></span>
                <span className="text-sm font-semibold text-muted">{t("Step {{number}}", { number: i + 1 })}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold">{t(s.title)}</h3>
              <p className="mt-1 text-muted">{t(s.text)}</p>
            </li>
          ))}
        </ol>
      </Band>

      <Band tone="white" label="what-heading">
        <h2 id="what-heading" className="text-2xl font-bold tracking-tight">{t("What can you report?")}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {CATEGORIES.map((c) => (
            <Link key={c.id} to={`/report?category=${c.id}`} className="card-interactive group flex flex-col p-6">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-civic-soft text-civic"><Icon name={CATEGORY_ICON[c.id]} className="h-6 w-6" /></span>
              <span className="mt-4 text-lg font-semibold">{t(c.label)}</span>
              <span className="mt-1 flex-1 text-sm text-muted">{t(c.hint)}</span>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-civic">{t("Report this")} <Icon name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
            </Link>
          ))}
        </div>
      </Band>

      {issues && issues.stats.reported > 0 && (
        <Band tone="paper" label="public-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="public-heading" className="text-2xl font-bold tracking-tight">{t("Reported and solved in Dilla")}</h2>
            <Link to="/issues" className="link text-sm">{t("See all public issues")}</Link>
          </div>
          <div className="mt-6"><IssueStats stats={issues.stats} /></div>
          {issues.issues.some((i) => i.group === "solved") && (
            <>
              <h3 className="mt-10 text-lg font-semibold">{t("Recently solved")}</h3>
              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {issues.issues.filter((i) => i.group === "solved").slice(0, 3).map((i) => <IssueCard key={i.id} issue={i} />)}
              </div>
            </>
          )}
        </Band>
      )}
    </div>
  );
}
