import { useTranslation } from "react-i18next";
import type { PublicReportView } from "../types";
import { Icon } from "./icons";

export default function Timeline({
  items,
  currentStatus,
}: {
  items: PublicReportView["timeline"];
  currentStatus: PublicReportView["status"];
}) {
  const { t, i18n } = useTranslation("public");
  return (
    <ol aria-label={t("Report activity")} className="relative ml-3 border-l-2 border-line">
      {items.map((item, index) => {
        const current = item.status === currentStatus && index === items.length - 1;
        const date = new Date(item.at);
        return (
          <li key={`${item.status}-${item.at}`} className="relative pb-5 pl-7 last:pb-0">
            <span
              aria-hidden
              className={`absolute -left-[9px] top-1 grid h-4 w-4 place-items-center rounded-full border-2 border-paper ${
                current ? "bg-civic ring-4 ring-civic-soft" : "bg-civic"
              }`}
            />
            <details open={current} className="group rounded-xl border border-line bg-surface px-4 py-3 open:bg-paper">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 outline-none focus-visible:ring-2 focus-visible:ring-civic">
                <span className="font-semibold">{t(item.label)}</span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-muted sm:text-sm">
                  <time dateTime={item.at}>{date.toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" })}</time>
                  <Icon name="chevronDown" className="h-4 w-4 transition-transform group-open:rotate-180" />
                </span>
              </summary>
              <p className="border-t border-line pt-3 text-sm leading-6 text-muted">{t(item.description)}</p>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
