import type { PublicIssuesData } from "../types";
import { useTranslation } from "react-i18next";

const ACCENT = {
  "Public workflow total": "border-t-civic-dark",
  "Under review": "border-t-info",
  "Being addressed": "border-t-signal",
  Resolved: "border-t-civic",
} as const;

export default function IssueStats({ stats }: { stats: PublicIssuesData["stats"] }) {
  const { t } = useTranslation("public");
  const tiles = [
    { label: "Public workflow total", value: stats.reported },
    { label: "Under review", value: stats.underReview },
    { label: "Being addressed", value: stats.beingFixed },
    { label: "Resolved", value: stats.solved },
  ] as const;
  return (
    <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className={`card border-t-4 p-5 ${ACCENT[tile.label]}`}>
          <dt className="text-sm font-medium text-muted">{t(tile.label)}</dt>
          <dd className="mt-2 text-4xl font-bold tabular-nums tracking-tight" aria-label={`${tile.value} ${t(tile.label)}`}>
            {tile.value.toLocaleString()}
          </dd>
        </div>
      ))}
    </dl>
  );
}
