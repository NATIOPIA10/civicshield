import type { PublicIssuesData } from "../types";
import { Icon, IconName } from "./icons";

const ACCENT = {
  Reported: "border-t-ink",
  "Under review": "border-t-info",
  "Being fixed": "border-t-signal",
  Solved: "border-t-civic",
} as const;

const ICON: Record<keyof typeof ACCENT, IconName> = {
  Reported: "clipboard",
  "Under review": "search",
  "Being fixed": "clock",
  Solved: "checkCircle",
};

/** The public counters. `dark` is the statistics band on the home page (number first, then the label). */
export default function IssueStats({ stats, dark }: { stats: PublicIssuesData["stats"]; dark?: boolean }) {
  const tiles = [
    { label: "Reported", value: stats.reported },
    { label: "Under review", value: stats.underReview },
    { label: "Being fixed", value: stats.beingFixed },
    { label: "Solved", value: stats.solved },
  ] as const;

  if (dark) {
    return (
      <dl className="grid grid-cols-2 gap-y-10 lg:grid-cols-4 lg:divide-x lg:divide-white/15">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col items-center px-4 text-center">
            <dt className="mt-3 text-sm font-medium text-white/80">{t.label}</dt>
            <dd className="order-first flex flex-col items-center gap-3">
              <span aria-hidden className="grid h-12 w-12 place-items-center rounded-full bg-white/10 text-civic-light"><Icon name={ICON[t.label]} className="h-6 w-6" /></span>
              <span className="text-5xl font-bold tracking-tight">{t.value}</span>
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  return (
    <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className={`card border-t-4 p-5 ${ACCENT[t.label]}`}>
          <dt className="text-sm font-medium text-muted">{t.label}</dt>
          <dd className="mt-1 text-4xl font-bold tracking-tight">{t.value}</dd>
        </div>
      ))}
    </dl>
  );
}
