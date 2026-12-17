import { FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { isPublicBackendEnabled, submitFeedbackToBackend, trackReportFromBackend } from "../api/client";
import { CATEGORY_ICON, Icon } from "../components/icons";
import ProgressSteps from "../components/ProgressSteps";
import Timeline from "../components/Timeline";
import { Alert, PageHeader, StatusPill } from "../components/ui";
import { CATEGORIES, PublicReportView, Status } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

const ID_PATTERN = /^CS-\d{4}-\d{4}$/i;
const CODE_PATTERN = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;

const NEXT_STEP: Record<Status, string> = {
  submitted: "Your report is received and waiting for City Administration review.",
  under_review: "The City Administration is reviewing your report. You do not need to take action right now.",
  incomplete: "The City Administration needs more information. Online clarification is not available yet; contact the City Administration with your Report ID.",
  duplicate: "The City Administration marked this report as a duplicate. Contact them if you believe this is incorrect.",
  assigned: "Your report has been assigned to {{institution}}. Work has not yet been marked as started.",
  in_progress: "The responsible service institution has started work. Progress will be updated here.",
  resolution_submitted: "The institution submitted its work. The City Administration must inspect and approve the resolution.",
  returned: "The City Administration returned the work to the institution for further action.",
  closed: "The City Administration approved the resolution. You can share feedback below.",
};

function LoadingPanel() {
  const { t } = useTranslation("public");
  return (
    <div role="status" aria-label={t("Loading report progress")} className="card animate-pulse space-y-4 p-6 sm:p-8">
      <span className="sr-only">{t("Loading report progress")}</span>
      <div className="h-5 w-36 rounded bg-line" />
      <div className="h-9 w-2/3 rounded bg-line" />
      <div className="h-24 rounded-xl bg-paper" />
      <div className="h-32 rounded-xl bg-paper" />
    </div>
  );
}

export default function TrackReport() {
  const { t, i18n } = useTranslation("public");
  const liveBackend = isPublicBackendEnabled();
  usePageTitle(t("Track a report"));
  const [params] = useSearchParams();
  const [id, setId] = useState(params.get("id") ?? "");
  const [code, setCode] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [view, setView] = useState<PublicReportView | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [copyMsg, setCopyMsg] = useState("");

  const lookup = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    setMsg("");
    setCopyMsg("");
    if (!ID_PATTERN.test(id.trim())) {
      setView(null);
      setMsg(t("Enter the Report ID in the format CS-YYYY-0000."));
      return;
    }
    if (!CODE_PATTERN.test(code.trim().toUpperCase())) {
      setView(null);
      setMsg(t("Enter the tracking code in the format XXXX-XXXX."));
      return;
    }
    if (!liveBackend) {
      setView(null);
      setMsg(t("Online tracking is unavailable because the CivicShield API is not configured. This page does not search browser-stored or sample reports."));
      return;
    }

    setBusy(true);
    setView(null);
    try {
      const result = await trackReportFromBackend(id.trim(), code.trim().toUpperCase());
      if (result) setView(result);
      else setMsg(t("No report matches that Report ID and tracking code. Check both and try again."));
    } catch {
      setMsg(t("Report tracking is temporarily unavailable. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const sendFeedback = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!view || rating < 1) {
      setFeedbackMsg(t("Choose a rating from 1 to 5."));
      return;
    }
    setFeedbackBusy(true);
    setFeedbackMsg("");
    try {
      const ok = await submitFeedbackToBackend(id.trim(), code.trim().toUpperCase(), rating, comment);
      if (!ok) {
        setFeedbackMsg(t("Feedback could not be saved. It may already have been submitted."));
        return;
      }
      setView((current) => current ? { ...current, feedbackGiven: true } : current);
      setFeedbackMsg(t("Feedback received. Thank you."));
    } catch {
      setFeedbackMsg(t("Feedback could not be saved. Check your connection and try again."));
    } finally {
      setFeedbackBusy(false);
    }
  };

  const copyReportId = async () => {
    if (!view) return;
    try {
      await navigator.clipboard.writeText(view.id);
      setCopyMsg(t("Report ID copied."));
    } catch {
      setCopyMsg(t("Could not copy the Report ID. Select and copy it manually."));
    }
  };

  const category = view && CATEGORIES.find((item) => item.id === view.category);
  const formatDate = (value: string) => new Date(value).toLocaleString(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const nextStep = view && NEXT_STEP[view.status];
  const nextStepText = view && nextStep
    ? t(nextStep, { institution: view.organizationName || t("the responsible institution") })
    : "";

  return (
    <div className="mx-auto w-full max-w-6xl">
      <PageHeader
        title={t("Track a report")}
        subtitle={t("Securely follow the progress of a report you submitted to CivicShield. Your Report ID and private tracking code are both required.")}
      />

      {!liveBackend && (
        <div className="mb-6">
          <Alert tone="info" role="status">
            {t("Online tracking is unavailable because the CivicShield API is not configured. This page does not search browser-stored or sample reports.")}
          </Alert>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(20rem,0.9fr)]">
        <form onSubmit={lookup} noValidate className="card order-1 grid gap-5 p-5 sm:p-7 lg:order-2">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-civic-soft text-civic">
              <Icon name="key" className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-xl font-semibold tracking-tight">{t("Find your report")}</h2>
              <p className="mt-1 text-sm text-muted">{t("Enter the two private details provided after submission.")}</p>
            </div>
          </div>

          <div>
            <label htmlFor="id" className="block text-sm font-semibold">{t("Report ID")}</label>
            <input
              id="id"
              value={id}
              onChange={(event) => setId(event.target.value.toUpperCase())}
              placeholder="CS-2026-0001"
              autoComplete="off"
              maxLength={13}
              aria-describedby="report-id-help"
              className="input mt-1 min-h-12 font-mono tracking-wide"
            />
            <p id="report-id-help" className="mt-1 text-xs text-muted">{t("Format: CS-YYYY-0000. Find it in your submission confirmation.")}</p>
          </div>

          <div>
            <label htmlFor="code" className="block text-sm font-semibold">{t("Tracking code")}</label>
            <div className="mt-1 flex">
              <input
                id="code"
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase().replace(/\s/g, ""))}
                placeholder="XXXX-XXXX"
                type={showCode ? "text" : "password"}
                autoComplete="off"
                maxLength={9}
                aria-describedby="tracking-code-help"
                className="input min-h-12 min-w-0 flex-1 rounded-r-none font-mono tracking-[0.18em]"
              />
              <button
                type="button"
                onClick={() => setShowCode((visible) => !visible)}
                aria-label={t(showCode ? "Hide tracking code" : "Show tracking code")}
                aria-pressed={showCode}
                className="min-h-12 rounded-r-lg border border-line bg-paper px-4 text-muted transition hover:bg-civic-soft hover:text-civic focus-visible:outline-2 focus-visible:outline-civic"
              >
                <Icon name={showCode ? "eyeOff" : "eye"} className="h-5 w-5" />
              </button>
            </div>
            <p id="tracking-code-help" className="mt-1 text-xs text-muted">{t("Format: XXXX-XXXX. This private credential is not saved in your browser.")}</p>
          </div>

          {msg && <Alert tone="error" role="alert">{msg}</Alert>}
          <button disabled={busy || !liveBackend} aria-busy={busy} className="btn btn-primary min-h-12 w-full">
            {busy
              ? <><span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> {t("Checking report...")}</>
              : <><Icon name="search" className="h-4 w-4" /> {t("Track report")}</>}
          </button>

          <div className="flex items-start gap-2 border-t border-line pt-4 text-xs leading-5 text-muted">
            <Icon name="shield" className="mt-0.5 h-4 w-4 shrink-0 text-civic" />
            <p>{t("Your tracking code proves access to this report. Keep it private. CivicShield will never ask you to share it publicly.")}</p>
          </div>
        </form>

        <aside className="order-2 rounded-2xl bg-civic-dark p-6 text-white shadow-sm sm:p-8 lg:order-1">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-white/10 text-white">
            <Icon name="shield" className="h-6 w-6" />
          </span>
          <h2 className="mt-5 text-2xl font-bold tracking-tight">{t("Stay informed at every step")}</h2>
          <p className="mt-3 text-sm leading-6 text-white/80">
            {t("Follow your report from City Administration review through service institution work and final resolution. Updates shown here come from the report's recorded status history.")}
          </p>
          <ol className="mt-6 grid gap-4">
            {[
              "Enter your Report ID and private tracking code.",
              "Review the latest status and dated activity.",
              "Refresh any time to check for new updates.",
            ].map((text, index) => (
              <li key={text} className="flex items-center gap-3 text-sm">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 font-semibold">{index + 1}</span>
                <span className="text-white/90">{t(text)}</span>
              </li>
            ))}
          </ol>
          <Link to="/report" className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/25 px-4 text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            {t("Submit another report")} <Icon name="arrowUpRight" className="h-4 w-4" />
          </Link>
        </aside>
      </div>

      <div className="mt-7">
        {busy && <LoadingPanel />}

        {view && (
          <section aria-labelledby="tracking-dashboard-title" className="space-y-6">
            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line p-5 sm:p-7">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-wide text-civic">{t("Citizen tracking dashboard")}</p>
                  <h2 id="tracking-dashboard-title" className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{t("Report overview")}</h2>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void lookup()}
                  className="btn btn-secondary min-h-11"
                >
                  <Icon name="clock" className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> {t("Refresh progress")}
                </button>
              </div>

              <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_17rem]">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-lg font-bold tracking-wide">{view.id}</span>
                    <button type="button" onClick={copyReportId} className="btn btn-ghost btn-sm min-h-11">
                      <Icon name="copy" className="h-4 w-4" /> {t("Copy Report ID")}
                    </button>
                  </div>
                  {copyMsg && <p role="status" className="mt-1 text-sm text-muted">{copyMsg}</p>}

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-2 rounded-lg bg-paper px-3 py-2 font-semibold">
                      {category && <Icon name={CATEGORY_ICON[category.id]} className="h-5 w-5 text-civic" />}
                      {category ? t(category.label) : t(view.category)}
                    </span>
                    {view.categoryChanged && <span className="pill bg-info-soft text-info">{t("Updated by the city administration")}</span>}
                    <StatusPill status={view.status} />
                  </div>

                  <dl className="mt-6 grid gap-x-6 gap-y-4 sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Submitted")}</dt>
                      <dd className="mt-1 text-sm font-medium">{formatDate(view.submittedAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Last updated")}</dt>
                      <dd className="mt-1 text-sm font-medium">{formatDate(view.lastUpdatedAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Responsible institution")}</dt>
                      <dd className="mt-1 text-sm font-medium">{view.organizationName || t("Not assigned yet")}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Location description")}</dt>
                      <dd className="mt-1 inline-flex items-start gap-1.5 text-sm font-medium">
                        <Icon name="pin" className="mt-0.5 h-4 w-4 shrink-0 text-civic" /> {view.area}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-xl border border-civic/20 bg-civic-soft/40 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-civic-dark">{t("Current status")}</p>
                  <p className="mt-2 text-xl font-bold text-civic-dark">{t(view.statusLabel)}</p>
                  <p className="mt-2 text-sm leading-6 text-muted">{nextStepText}</p>
                </div>
              </div>

              {view.timeline.length > 0 && (
                <div className="border-t border-line px-5 py-6 sm:px-7">
                  <h3 className="mb-5 text-lg font-semibold">{t("Progress")}</h3>
                  {view.status === "duplicate"
                    ? <Alert tone="info">{t("The report was marked as a duplicate, so it is not shown on the standard resolution path.")}</Alert>
                    : <ProgressSteps status={view.status} />}
                </div>
              )}
            </div>

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(18rem,0.9fr)]">
              <section className="card p-5 sm:p-7" aria-labelledby="activity-title">
                <div className="mb-5 flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-info-soft text-info"><Icon name="clock" className="h-5 w-5" /></span>
                  <div>
                    <h3 id="activity-title" className="text-lg font-semibold">{t("Latest updates")}</h3>
                    <p className="text-sm text-muted">{t("Recorded status changes for this report.")}</p>
                  </div>
                </div>
                {view.timeline.length > 0
                  ? <Timeline items={view.timeline} currentStatus={view.status} />
                  : <p className="rounded-lg bg-paper p-4 text-sm text-muted">{t("No status updates have been recorded yet.")}</p>}
              </section>

              <div className="space-y-6">
                <section className="card p-5 sm:p-6" aria-labelledby="next-step-title">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-lg bg-signal-soft text-signal"><Icon name="arrow" className="h-5 w-5" /></span>
                    <h3 id="next-step-title" className="text-lg font-semibold">{t("What happens next")}</h3>
                  </div>
                  <p className="mt-4 text-sm leading-6 text-muted">{nextStepText}</p>
                  {view.status === "incomplete" && (
                    <p className="mt-3 text-xs leading-5 text-muted">{t("Online clarification is not available yet. Do not send sensitive information through a public channel.")}</p>
                  )}
                  {view.status === "duplicate" && (
                    <p className="mt-3 text-xs leading-5 text-muted">{t("If you need help identifying the related report, contact the City Administration and provide your Report ID.")}</p>
                  )}
                </section>

                {view.description && (
                  <section className="card p-5 sm:p-6" aria-labelledby="report-description-title">
                    <h3 id="report-description-title" className="font-semibold">{t("Your report description")}</h3>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-muted">{view.description}</p>
                  </section>
                )}
              </div>
            </div>

            {view.isResolved && (
              <section className="card p-5 sm:p-7" aria-labelledby="resolution-title">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-civic-soft text-civic"><Icon name="checkCircle" className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <h3 id="resolution-title" className="text-lg font-semibold">{t("Resolution approved")}</h3>
                    {view.resolutionDate && <p className="mt-1 text-sm text-muted">{t("Approved {{date}}", { date: formatDate(view.resolutionDate) })}</p>}
                    {view.resolution
                      ? <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{view.resolution}</p>
                      : <p className="mt-3 text-sm text-muted">{t("The report is marked resolved. No approved resolution summary is available.")}</p>}
                    {view.evidenceUrl && (
                      <figure className="mt-5 max-w-lg">
                        <img src={view.evidenceUrl} alt={t("Approved resolution evidence")} loading="lazy" className="max-h-80 w-full rounded-xl border border-line object-contain" />
                        <figcaption className="mt-2 text-xs text-muted">{t("Approved completion evidence. This private link expires shortly.")}</figcaption>
                      </figure>
                    )}
                  </div>
                </div>
              </section>
            )}

            {view.isResolved && !view.feedbackGiven && (
              <form onSubmit={sendFeedback} className="card p-5 sm:p-7">
                <h3 className="text-lg font-semibold">{t("Was the problem fixed to your satisfaction?")}</h3>
                <p className="mt-1 text-sm text-muted">{t("Your feedback is private and can be submitted once.")}</p>
                <fieldset className="mt-4">
                  <legend className="text-sm font-medium">{t("Choose a rating from 1 to 5.")}</legend>
                  <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={t("Rating")}>
                    {[1, 2, 3, 4, 5].map((number) => (
                      <button
                        key={number}
                        type="button"
                        role="radio"
                        aria-checked={rating === number}
                        aria-label={t("Rating {{number}}", { number })}
                        onClick={() => setRating(number)}
                        className={`min-h-11 min-w-11 rounded-lg border px-3 text-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-civic ${rating === number ? "border-civic bg-civic text-white" : "border-line bg-surface hover:border-civic"}`}
                      >
                        {number}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label htmlFor="feedback-comment" className="mt-4 block text-sm font-medium">{t("Comment (optional)")}</label>
                <textarea id="feedback-comment" value={comment} onChange={(event) => setComment(event.target.value)} maxLength={1000} rows={3} className="input mt-1" />
                {feedbackMsg && <p role="alert" className="mt-3 text-sm font-medium text-alert">{feedbackMsg}</p>}
                <button type="submit" disabled={feedbackBusy} className="btn btn-primary mt-4 min-h-11">
                  {feedbackBusy ? t("Sending feedback...") : t("Send feedback")}
                </button>
              </form>
            )}

            {view.isResolved && view.feedbackGiven && (
              <Alert tone="success" role="status">{t("Feedback received. Thank you.")}</Alert>
            )}
          </section>
        )}
      </div>

      {!view && !busy && !msg && (
        <div className="mt-7 card flex items-start gap-4 p-5 sm:p-7">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-info-soft text-info"><Icon name="search" className="h-5 w-5" /></span>
          <div>
            <h2 className="font-semibold">{t("Your report progress will appear here")}</h2>
            <p className="mt-1 text-sm leading-6 text-muted">{t("Use the Report ID and tracking code from your confirmation. They are checked securely by CivicShield and are never saved in browser storage.")}</p>
          </div>
        </div>
      )}
    </div>
  );
}
