import { Link } from "react-router-dom";
import { Icon, IconName } from "./icons";
import { useTranslation } from "react-i18next";

/** A headline figure. Use inside a <dl>. `hero` gives the navy highlight card; `to` adds the round arrow link. */
export default function StatCard({
  label, value, hint, to, hero, danger, icon,
}: { label: string; value: string; hint: string; to?: string; hero?: boolean; danger?: boolean; icon?: IconName }) {
  const { t } = useTranslation("staff");
  return (
    <div
      className={`group relative rounded-2xl p-5 transition-all duration-200 hover:-translate-y-0.5 ${
        hero
          ? "card-hero text-white shadow-md hover:shadow-lg"
          : danger
            ? "card border-alert/35 hover:border-alert/60 hover:shadow-md"
            : "card hover:border-civic/40 hover:shadow-md"
      }`}
    >
      <dt className="flex items-center gap-2 pr-12 text-sm font-semibold">
        {icon && (
          <span
            aria-hidden="true"
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
              hero
                ? "bg-white/15 text-white"
                : danger
                  ? "bg-alert-soft text-alert"
                  : "bg-info-soft text-info"
            }`}
          >
            <Icon name={icon} className="h-4 w-4" />
          </span>
        )}
        {danger && !hero && (
          <span aria-hidden className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-alert" />
        )}
        {label}
      </dt>
      <dd className={`mt-3 text-3xl font-bold tracking-tight sm:text-4xl ${danger && !hero ? "text-alert" : ""}`}>
        {value}
      </dd>
      <dd className={`mt-3 text-xs ${hero ? "text-white/80" : "text-muted"}`}>{hint}</dd>
      {to && (
        <Link
          to={to}
          aria-label={t("View reports: {{label}}", { label: t(label) })}
          className={`absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full border transition-all duration-200 ${
            hero
              ? "border-transparent bg-surface text-civic-dark hover:bg-civic-soft"
              : "border-line text-ink hover:border-civic hover:bg-civic-soft"
          }`}
        >
          <Icon
            name="arrowUpRight"
            className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          />
        </Link>
      )}
    </div>
  );
}
