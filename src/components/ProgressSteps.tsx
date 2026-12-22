import { Icon } from "./icons";
import { useTranslation } from "react-i18next";
import type { Status } from "../types";

const STAGES = [
  { status: "submitted", label: "Report submitted" },
  { status: "under_review", label: "City Administration review" },
  { status: "assigned", label: "Institution assigned" },
  { status: "in_progress", label: "Work in progress" },
  { status: "resolution_submitted", label: "Pending inspection" },
  { status: "closed", label: "Resolved" },
] as const;

const STAGE_INDEX: Partial<Record<Status, number>> = {
  submitted: 0,
  under_review: 1,
  incomplete: 1,
  assigned: 2,
  in_progress: 3,
  returned: 3,
  resolution_submitted: 4,
  closed: 5,
};

export default function ProgressSteps({ status }: { status: Status }) {
  const { t } = useTranslation("public");
  const current = STAGE_INDEX[status];
  if (current === undefined || status === "duplicate") return null;

  return (
    <div className="overflow-x-auto pb-2">
      <ol aria-label={t("Report progress")} className="flex min-w-[42rem]">
        {STAGES.map((stage, index) => {
          const complete = index < current || (status === "closed" && index === current);
          const active = index === current && status !== "closed";
          return (
            <li
              key={stage.status}
              aria-current={active ? "step" : undefined}
              className="relative flex min-w-0 flex-1 flex-col items-center px-1 text-center"
            >
              {index < STAGES.length - 1 && (
                <span
                  aria-hidden
                  className={`absolute left-1/2 top-4 h-0.5 w-full ${index < current ? "bg-civic" : "bg-line"}`}
                />
              )}
              <span
                className={`relative z-10 grid h-8 w-8 place-items-center rounded-full text-sm font-bold transition-colors ${
                  complete
                    ? "bg-civic text-white"
                    : active
                      ? "border-2 border-civic bg-surface text-civic ring-4 ring-civic-soft"
                      : "border border-line bg-surface text-muted"
                }`}
              >
                {complete ? <Icon name="check" className="h-4 w-4" /> : index + 1}
              </span>
              <span className={`mt-2 text-xs sm:text-sm ${active || complete ? "font-semibold text-ink" : "text-muted"}`}>
                {t(stage.label)}
                <span className="sr-only">
                  {complete ? t(" (completed)") : active ? t(" (current step)") : t(" (not reached yet)")}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
