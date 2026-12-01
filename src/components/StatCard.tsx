import { Link } from "react-router-dom";
import { Icon } from "./icons";
import { useTranslation } from "react-i18next";

/** A headline figure. Use inside a <dl>. `hero` gives the bright green highlight card; `to` adds the round arrow link. */
export default function StatCard({
  label, value, hint, to, hero, danger,
}: { label: string; value: string; hint: string; to?: string; hero?: boolean; danger?: boolean }) {
  const { t } = useTranslation("staff");
  return (
    <div className={`relative rounded-2xl p-5 ${hero ? "card-hero text-white shadow-md" : "card"}`}>
      <dt className="pr-12 text-base font-semibold">{label}</dt>
      <dd className={`mt-4 text-5xl font-bold tracking-tight ${danger ? "text-alert" : ""}`}>{value}</dd>
      <dd className={`mt-3 text-xs ${hero ? "text-white/80" : "text-muted"}`}>{hint}</dd>
      {to && (
        <Link
          to={to}
          aria-label={t("View reports: {{label}}", { label: t(label) })}
          className={`absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full border transition-colors ${hero ? "border-transparent bg-surface text-civic-dark hover:bg-civic-soft" : "border-line text-ink hover:bg-civic-soft"}`}
        >
          <Icon name="arrowUpRight" className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}
