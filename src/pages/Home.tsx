import { FormEvent, ReactNode, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { HeroArt, MissionArt } from "../components/HomeArt";
import { CATEGORY_ICON, Icon, IconName } from "../components/icons";
import IssueCard from "../components/IssueCard";
import IssueStats from "../components/IssueStats";
import { PAD } from "../layoutClasses";
import { CATEGORIES, CategoryId } from "../types";
import { usePageTitle } from "../usePageTitle";
import { usePublicIssues } from "../usePublicIssues";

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

/** The coloured top of each category card, standing in for a photo. */
const TINT: Record<CategoryId, string> = {
  electricity: "from-signal-soft to-white text-signal",
  water: "from-info-soft to-white text-info",
  telecom: "from-civic-soft to-white text-civic",
  infrastructure: "from-alert-soft to-white text-alert",
};

function Section({ id, labelledBy, className = "", children }: { id?: string; labelledBy: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={`scroll-mt-24 ${className}`}>
      {children}
    </section>
  );
}

export default function Home() {
  usePageTitle("");
  const nav = useNavigate();
  const issues = usePublicIssues();
  const [id, setId] = useState("");
  const go = (e: FormEvent) => {
    e.preventDefault();
    nav(`/track${id ? `?id=${encodeURIComponent(id.trim())}` : ""}`);
  };
  const solved = issues?.issues.filter((i) => i.group === "solved").slice(0, 3) ?? [];

  return (
    <div>
      {/* Hero: dark green, with the tracking card floating on the right */}
      <section className="relative overflow-hidden bg-civic-dark text-white">
        <div aria-hidden className="hero-photo absolute inset-0" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-civic-dark via-civic-dark/90 to-civic-dark/45" />
        <HeroArt />
        <div className={`relative grid items-center gap-10 pb-36 pt-12 md:pt-20 lg:grid-cols-[1.4fr_1fr] ${PAD}`}>
          <div>
            <span className="pill border border-white/25 bg-white/10 text-white">Dilla City public services</span>
            <h1 className="mt-5 max-w-3xl text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl xl:text-6xl">
              Report a public-service problem and follow it <span className="text-civic-light">until it is fixed.</span>
            </h1>
            <p className="mt-5 max-w-2xl text-lg text-white/85">
              Electricity, water, telecom or road problems: tell us once, with a photo and a pin on the map. The right
              institution is assigned, and nothing is closed until the evidence has been checked.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/report" className="btn btn-lg bg-civic-bright text-white hover:bg-civic">
                Report an issue <Icon name="arrow" />
              </Link>
              <Link to="/track" className="btn btn-lg border-2 border-white/70 text-white hover:bg-white hover:text-civic-dark">Track a report</Link>
            </div>
          </div>

          <form onSubmit={go} className="card w-full max-w-md rounded-2xl p-6 text-ink shadow-2xl lg:ml-auto lg:p-8">
            <h2 className="text-xl font-semibold">Already reported something?</h2>
            <p className="mt-1 text-sm text-muted">Enter your Report ID, then your tracking code on the next page.</p>
            <label htmlFor="rid" className="mt-5 block text-sm font-semibold">Report ID</label>
            <input id="rid" value={id} onChange={(e) => setId(e.target.value)} placeholder="CS-2026-0001" className="input mt-1 font-mono" />
            <button className="btn btn-primary mt-4 w-full">Track report</button>
          </form>
        </div>
      </section>

      {/* What would you like to do? A card that overlaps the bottom of the hero */}
      <Section labelledBy="actions-heading" className={`relative z-10 -mt-24 ${PAD}`}>
        <div className="card rounded-2xl p-5 shadow-xl sm:p-8">
          <h2 id="actions-heading" className="text-2xl font-bold tracking-tight">What would you like to do?</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line">
            {ACTIONS.map((a) => (
              <Link key={a.to} to={a.to} className="group flex items-start gap-4 md:px-6 md:first:pl-0 md:last:pr-0">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-civic text-white"><Icon name={a.icon} className="h-6 w-6" /></span>
                <span className="flex-1">
                  <span className="block text-lg font-semibold">{a.title}</span>
                  <span className="mt-1 block text-muted">{a.text}</span>
                </span>
                <Icon name="arrow" className="mt-1 h-5 w-5 text-civic transition-transform group-hover:translate-x-1" />
              </Link>
            ))}
          </div>
        </div>
      </Section>

      {/* What can you report? Photo-style cards */}
      <Section id="categories" labelledBy="what-heading" className={`py-16 md:py-20 ${PAD}`}>
        <h2 id="what-heading" className="text-center text-3xl font-bold tracking-tight">What can you report?</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          {CATEGORIES.map((c) => (
            <Link key={c.id} to={`/report?category=${c.id}`} className="card group flex flex-col overflow-hidden rounded-2xl transition-shadow hover:shadow-lg">
              <span className={`relative grid h-40 place-items-center bg-gradient-to-br ${TINT[c.id]}`}>
                <Icon name={CATEGORY_ICON[c.id]} className="h-24 w-24 opacity-25" />
                <span className="absolute -bottom-5 left-5 grid h-11 w-11 place-items-center rounded-full bg-civic text-white shadow-md ring-4 ring-white">
                  <Icon name={CATEGORY_ICON[c.id]} className="h-5 w-5" />
                </span>
              </span>
              <span className="flex flex-1 flex-col p-5 pt-9">
                <span className="text-lg font-semibold">{c.label}</span>
                <span className="mt-1 flex-1 text-sm text-muted">{c.hint}</span>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-civic">Report this <Icon name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
              </span>
            </Link>
          ))}
        </div>
      </Section>

      {/* How it works: a picture panel beside the steps */}
      <Section id="how-it-works" labelledBy="how-heading" className="grid lg:grid-cols-2">
        <MissionArt />
        <div className={`bg-white py-14 lg:py-20 ${PAD} lg:pl-16 lg:pr-12 xl:pr-24`}>
          <h2 id="how-heading" className="text-3xl font-bold tracking-tight">How it works</h2>
          <ol className="mt-8 grid gap-7">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-civic-soft text-civic"><Icon name={s.icon} className="h-6 w-6" /></span>
                <div>
                  <p className="text-sm font-semibold text-muted">Step {i + 1}</p>
                  <h3 className="text-lg font-semibold">{s.title}</h3>
                  <p className="mt-1 text-muted">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <Link to="/report" className="btn btn-primary mt-9">Report an issue <Icon name="arrow" className="h-4 w-4" /></Link>
        </div>
      </Section>

      {/* The public figures, on a dark band */}
      {issues && issues.stats.reported > 0 && (
        <Section labelledBy="public-heading" className={`card-dark py-14 text-white md:py-16 ${PAD}`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="public-heading" className="text-3xl font-bold tracking-tight">Reported and solved in Dilla</h2>
            <Link to="/issues" className="text-sm font-semibold text-civic-light underline underline-offset-2 hover:text-white">See all public issues</Link>
          </div>
          <div className="mt-10"><IssueStats stats={issues.stats} dark /></div>
        </Section>
      )}

      {/* Recently solved */}
      {solved.length > 0 && (
        <Section labelledBy="solved-heading" className={`py-16 md:py-20 ${PAD}`}>
          <h2 id="solved-heading" className="text-center text-3xl font-bold tracking-tight">Recently solved</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {solved.map((i) => <IssueCard key={i.id} issue={i} />)}
          </div>
        </Section>
      )}

      {/* Closing call to action */}
      <Section labelledBy="cta-heading" className={`pb-16 md:pb-20 ${PAD}`}>
        <div className="card-hero flex flex-wrap items-center justify-between gap-6 rounded-3xl p-8 text-white md:p-12">
          <div className="max-w-2xl">
            <h2 id="cta-heading" className="text-3xl font-bold tracking-tight">Report a problem</h2>
            <p className="mt-2 text-lg text-white/85">Tell us what is wrong and where. It takes about two minutes.</p>
          </div>
          <Link to="/report" className="btn btn-lg bg-white text-civic-dark hover:bg-civic-soft">Report an issue <Icon name="arrow" /></Link>
        </div>
      </Section>
    </div>
  );
}
