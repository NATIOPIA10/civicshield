import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  REPORT_SUBMISSION_FAILURE_MESSAGE,
  ReportSubmissionError,
  isPublicBackendEnabled,
  submitReportToBackend,
} from "../api/client";
import { CATEGORY_ICON, Icon } from "../components/icons";
import LocationPicker from "../components/LocationPicker";
import PhotoUpload, { PhotoValue } from "../components/PhotoUpload";
import { Alert } from "../components/ui";
import { CATEGORIES, CategoryId } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";
import { formatSize } from "../imageUtils";
import { formatAddressShort, reverseGeocode } from "../locationDetails";

const MIN_DESCRIPTION = 20;
const MAX_DESCRIPTION = 2000;
const MAX_AREA = 200;
type VoiceLanguage = "en-US" | "am-ET" | "om-ET" | "drs-ET";
const categoryLabel = (categoryId: CategoryId, label: string) =>
  categoryId === "infrastructure" ? "Roads and public infrastructure" : label;

const VOICE_LANGUAGES: { code: VoiceLanguage; name: string }[] = [
  { code: "en-US", name: "English" },
  { code: "am-ET", name: "Amharic" },
  { code: "om-ET", name: "Afaan Oromo" },
  { code: "drs-ET", name: "Gedeoffa" },
];

interface SpeechRecognitionResultItem {
  transcript: string;
  isFinal: boolean;
}

interface SpeechRecognitionResultLike extends ArrayLike<SpeechRecognitionResultItem> {
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
  resultIndex: number;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="card min-w-0 p-5 sm:p-6" aria-labelledby={`report-section-${n}`}>
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-civic text-sm font-bold text-white">{n}</span>
        <h2 id={`report-section-${n}`} className="text-lg font-semibold tracking-tight sm:text-xl">{title}</h2>
      </div>
      <div className="mt-5 min-w-0">{children}</div>
    </section>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const { t } = useTranslation("public");
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button type="button" onClick={copy} aria-label={t("Copy {{label}}", { label })} className="btn btn-ghost btn-sm min-h-11">
      <Icon name="copy" className="h-4 w-4" />
      {copied ? t("Copied") : t("Copy")}
    </button>
  );
}

function SummaryRow({
  label,
  children,
  onEdit,
}: {
  label: string;
  children: ReactNode;
  onEdit?: () => void;
}) {
  const { t } = useTranslation("public");
  return (
    <div className="grid gap-1 border-b border-line py-3 last:border-0 sm:grid-cols-[11rem_1fr] sm:gap-4">
      <dt className="text-sm font-semibold text-muted">{label}</dt>
      <dd className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 whitespace-pre-wrap break-words">{children}</div>
        {onEdit && (
          <button type="button" onClick={onEdit} className="btn btn-ghost btn-sm min-h-11 shrink-0">
            {t("Edit {{label}}", { label })}
          </button>
        )}
      </dd>
    </div>
  );
}

export default function ReportForm() {
  const { t, i18n } = useTranslation("public");
  const liveBackend = isPublicBackendEnabled();
  const backendUnavailable = !liveBackend;
  usePageTitle(t("Report an issue"));
  const [params] = useSearchParams();
  const fromLink = params.get("category");
  const [category, setCategory] = useState<CategoryId | "">(
    CATEGORIES.some((item) => item.id === fromLink) ? fromLink as CategoryId : "",
  );
  const [description, setDescription] = useState("");
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>("en-US");
  const [isListening, setIsListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState("");
  const [pendingTranscript, setPendingTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef("");
  const recordingStartRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const [area, setArea] = useState("");
  const areaInputRef = useRef<HTMLInputElement>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [resolvedPinAddress, setResolvedPinAddress] = useState("");
  const [photo, setPhoto] = useState<PhotoValue | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [submitError, setSubmitError] = useState("");
  const [geoMsg, setGeoMsg] = useState("");
  const [done, setDone] = useState<{
    reportId: string;
    trackingCode: string;
    submittedAt: string;
  } | null>(null);

  useEffect(() => () => {
    recognitionRef.current?.abort();
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
  }, []);

  const stopTimer = () => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
  };

  const startVoiceRecording = () => {
    const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) {
      setVoiceMessage(t("Voice input is not supported in this browser. You can type your report instead."));
      return;
    }

    transcriptRef.current = "";
    setPendingTranscript("");
    setInterimTranscript("");
    setRecordingSeconds(0);
    setVoiceMessage("");
    cancelledRef.current = false;

    const speech = new SpeechRecognitionAPI();
    speech.lang = voiceLanguage;
    speech.continuous = true;
    speech.interimResults = true;
    speech.onresult = (event) => {
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const spoken = result[0]?.transcript ?? "";
        if (result.isFinal) transcriptRef.current += `${spoken} `;
        else interim += spoken;
      }
      setPendingTranscript(transcriptRef.current.trim());
      setInterimTranscript(interim.trim());
    };
    speech.onerror = (event) => {
      stopTimer();
      setIsListening(false);
      recognitionRef.current = null;
      const errorMessage = event.error === "not-allowed" || event.error === "service-not-allowed"
        ? t("Microphone permission was denied. Allow microphone access or type your report.")
        : event.error === "no-speech"
          ? t("No speech was detected. Try again or type your report.")
          : event.error === "language-not-supported"
            ? t("Speech recognition is not available for this language in your browser. Select another language or type your report.")
            : t("Voice recognition could not start. Check your microphone and connection, or type your report.");
      setVoiceMessage(errorMessage);
    };
    speech.onend = () => {
      stopTimer();
      setIsListening(false);
      recognitionRef.current = null;
      setInterimTranscript("");
      if (cancelledRef.current) {
        transcriptRef.current = "";
        setPendingTranscript("");
      }
    };

    try {
      speech.start();
      recognitionRef.current = speech;
      recordingStartRef.current = Date.now();
      setIsListening(true);
      setVoiceMessage(t("Recording. Stop when you are finished, then review the transcription before adding it."));
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds(Math.floor((Date.now() - recordingStartRef.current) / 1000));
      }, 1000);
    } catch {
      setVoiceMessage(t("Could not start the microphone. Check its permission and try again."));
      setIsListening(false);
    }
  };

  const stopVoiceRecording = () => {
    recognitionRef.current?.stop();
    setIsListening(false);
    stopTimer();
    setVoiceMessage(t("Recording stopped. Review the transcription below before adding it to your description."));
  };

  const cancelVoiceRecording = () => {
    cancelledRef.current = true;
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    transcriptRef.current = "";
    stopTimer();
    setIsListening(false);
    setPendingTranscript("");
    setInterimTranscript("");
    setVoiceMessage(t("Recording cancelled. Your existing description was not changed."));
  };

  const addTranscription = () => {
    const transcript = pendingTranscript.trim();
    if (!transcript) return;
    setDescription((current) => `${current.trimEnd()}${current.trim() ? "\n\n" : ""}${transcript}`);
    transcriptRef.current = "";
    setPendingTranscript("");
    setVoiceMessage(t("Transcription added. Review and edit it in the description field."));
  };

  const formatPinnedArea = (point: { lat: number; lng: number }, addressLabel = resolvedPinAddress) => {
    const coordText = `(${point.lat.toFixed(5)}, ${point.lng.toFixed(5)})`;
    return addressLabel ? `${addressLabel} ${coordText}`.slice(0, MAX_AREA) : `Near Dilla City ${coordText}`;
  };

  const clearError = (key: string) => {
    setErrors((previous) => {
      if (!(key in previous)) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  const handleCoordsChange = (nextCoords: { lat: number; lng: number } | null) => {
    setCoords(nextCoords);
    setResolvedPinAddress("");
    if (nextCoords) {
      clearError("area");
      void reverseGeocode(nextCoords.lat, nextCoords.lng).then((resolved) => {
        const short = formatAddressShort(resolved);
        if (short) setResolvedPinAddress(short);
      });
    }
  };

  const useLocation = () => {
    if (!navigator.geolocation) {
      setGeoMsg(t("This device cannot share its location. Describe the place in the box above instead."));
      return;
    }
    setGeoMsg(t("Finding your location..."));
    navigator.geolocation.getCurrentPosition(
      (position) => {
        handleCoordsChange({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        });
        setGeoMsg(t("Location added."));
      },
      () => setGeoMsg(t("Location permission was not granted. You can still describe the place or select a map pin.")),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  };

  const validateStep = (target: number) => {
    const nextErrors: Record<string, string> = {};
    if (target === 1 || target === 3) {
      if (!category) nextErrors.category = t("Choose the type of problem.");
      const trimmedDescription = description.trim();
      if (trimmedDescription.length < MIN_DESCRIPTION) {
        nextErrors.description = t("Describe the problem in at least 20 characters.");
      } else if (trimmedDescription.length > MAX_DESCRIPTION) {
        nextErrors.description = t("Keep the description under 2000 characters.");
      }
    }
    if (target === 2 || target === 3) {
      let effectiveArea = area.trim();
      if (!effectiveArea && coords) {
        effectiveArea = formatPinnedArea(coords);
        setArea(effectiveArea);
      }
      if (!effectiveArea) {
        nextErrors.area = t("Say where the problem is, such as a street, kebele or landmark.");
      } else if (effectiveArea.length > MAX_AREA) {
        nextErrors.area = t("Keep the location description under 200 characters.");
      }
    }
    setErrors(nextErrors);
    if (nextErrors.area) {
      window.requestAnimationFrame(() => areaInputRef.current?.focus());
    }
    return Object.keys(nextErrors).length === 0;
  };

  const goToStep = (target: number) => {
    if (target > step && !validateStep(step)) return;
    setErrors({});
    setSubmitError("");
    setStep(target);
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busyRef.current) return;
    if (backendUnavailable) {
      setSubmitError(t(REPORT_SUBMISSION_FAILURE_MESSAGE));
      return;
    }
    if (!validateStep(3)) {
      setStep(!category || description.trim().length < MIN_DESCRIPTION ? 1 : 2);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setSubmitError("");
    try {
      const effectiveArea = area.trim() || (coords ? formatPinnedArea(coords) : "");
      const response = await submitReportToBackend({
        category: category as CategoryId,
        description: description.trim(),
        area: effectiveArea,
        ...(coords ?? {}),
        photoFile: photo?.file,
      });
      setDone(response);
    } catch (error) {
      if (error instanceof ReportSubmissionError) {
        const serverErrors = error.fields ?? {};
        const mappedErrors: Record<string, string> = {};
        for (const [field, message] of Object.entries(serverErrors)) {
          if (field === "description" || field === "area" || field === "category" || field === "photo") {
            mappedErrors[field] = message;
          } else if (field === "lat" || field === "lng" || field === "non_field_errors") {
            mappedErrors.area = mappedErrors.area ? `${mappedErrors.area} ${message}` : message;
          }
        }
        setErrors(mappedErrors);
        if (mappedErrors.category || mappedErrors.description) setStep(1);
        else if (mappedErrors.area || mappedErrors.photo) setStep(2);
      }
      setSubmitError(t(REPORT_SUBMISSION_FAILURE_MESSAGE));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const saveTrackingDetails = () => {
    if (!done) return;
    const contents = [
      "CivicShield report tracking details",
      `Report ID: ${done.reportId}`,
      `Tracking code: ${done.trackingCode}`,
      `Submitted: ${new Date(done.submittedAt).toLocaleString()}`,
      "",
      "Keep these details private. You need both the Report ID and tracking code to view the report.",
    ].join("\n");
    const file = new Blob([contents], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `civicshield-${done.reportId}-tracking.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (done) {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="card p-6 sm:p-10">
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-civic-soft text-civic" aria-hidden>
              <Icon name="checkCircle" className="h-7 w-7" />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {t(liveBackend ? "Your report has been submitted" : "Report saved in preview mode")}
              </h1>
              <p className="mt-2 text-muted">
                {t(liveBackend
                  ? "Your report has been submitted successfully. The City Administration will review it and, if accepted, assign it to the responsible service institution."
                  : "This report was saved only in this browser preview. It was not sent to the City Administration and is not an official report.")}
              </p>
            </div>
          </div>

          <dl className="mt-7 grid gap-4 sm:grid-cols-2">
            {[
              { label: t("Report ID"), value: done.reportId },
              { label: t(liveBackend ? "Private tracking credential" : "Preview tracking code"), value: done.trackingCode },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-line bg-paper p-4">
                <dt className="text-sm text-muted">{item.label}</dt>
                <dd className="mt-1 flex items-center justify-between gap-2">
                  <span className="break-all font-mono text-2xl font-semibold">{item.value}</span>
                  <CopyButton value={item.value} label={item.label} />
                </dd>
              </div>
            ))}
          </dl>

          <p className="mt-4 text-sm text-muted">
            {t("Submitted on {{date}}", { date: new Date(done.submittedAt).toLocaleString(i18n.language) })}
          </p>
          <div className="mt-5">
            <Alert tone="info" role="status">{t(liveBackend
              ? "Save both details now. Your tracking credential is shown only once and cannot be recovered. Keep it private; you need it together with the Report ID to track your report."
              : "Preview tracking details are saved only in this browser. They will not work outside this preview.")}</Alert>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" onClick={saveTrackingDetails} className="btn btn-secondary min-h-11">
              <Icon name="clipboard" className="h-4 w-4" /> {t("Save tracking details")}
            </button>
            <Link to={`/track?id=${encodeURIComponent(done.reportId)}`} className="btn btn-primary min-h-11">{t("Track this report")}</Link>
          </div>

          <div className="mt-8 border-t border-line pt-6">
            <h2 className="font-semibold">{t("What happens next")}</h2>
            <p className="mt-2 text-sm text-muted">{t("The City Administration reviews new reports. It may accept, reject, request clarification, or identify a duplicate. Accepted reports are assigned to a responsible service institution; submitting a report does not mean it has been accepted or resolved.")}</p>
          </div>
        </div>
      </div>
    );
  }

  const fieldError = (key: string) => errors[key] ? (
    <p id={`${key}-error`} role="alert" className="mt-2 text-sm font-medium text-alert">{errors[key]}</p>
  ) : null;
  const missing = Math.max(0, MIN_DESCRIPTION - description.trim().length);

  return (
    <div className="w-full min-w-0">
      <header className="mb-7">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-civic">{t("CivicShield · Dilla City")}</p>
        <h1 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">{t("Report a public-service problem")}</h1>
        <p className="mt-2.5 max-w-2xl text-pretty text-muted">{t("Help improve public services in Dilla City. Submit a report in a few simple steps. You do not need an account.")}</p>
      </header>

      {backendUnavailable && (
        <div className="mb-5">
          <Alert tone="info" role="status">
            {import.meta.env.PROD
              ? t("Reporting is unavailable because the CivicShield API is not configured. Reports will not be sent from this page.")
              : t("Preview mode: review is available, but submission is disabled until the CivicShield API is configured. Nothing entered here will be saved or sent.")}
          </Alert>
        </div>
      )}

      <nav aria-label={t("Report steps")} className="mb-6">
        <ol className="grid grid-cols-3 gap-2.5 sm:gap-3">
          {[
            t("Describe the issue"),
            t("Location and evidence"),
            t("Review and submit"),
          ].map((label, index) => {
            const number = index + 1;
            const current = step === number;
            const previous = step > number;
            return (
              <li key={label} className="min-w-0">
                <button
                  type="button"
                  aria-current={current ? "step" : undefined}
                  disabled={!previous}
                  onClick={() => goToStep(number)}
                  className={`flex min-h-12 w-full items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors sm:text-sm ${
                    current ? "border-civic bg-civic-soft text-civic-dark" : previous ? "border-line bg-surface text-ink hover:border-civic" : "border-line bg-paper text-muted"
                  } disabled:cursor-default`}
                >
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs ${current || previous ? "bg-civic text-white" : "bg-line text-muted"}`}>
                    {previous ? <Icon name="check" className="h-4 w-4" /> : number}
                  </span>
                  <span className="hidden truncate sm:inline">{label}</span>
                  <span className="whitespace-nowrap sm:hidden">{t("Step {{number}}", { number })}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {submitError && <div className="mb-5"><Alert tone="error" role="alert">{submitError}</Alert></div>}
      {Object.values(errors).some(Boolean) && !submitError && (
        <div className="mb-5"><Alert tone="error" role="alert">{t("Please check the fields marked below, then continue.")}</Alert></div>
      )}

      <form onSubmit={submit} noValidate aria-busy={busy}>
        {step === 1 && (
          <div className="grid gap-6">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:items-start">
              <Section n={1} title={t("Choose a category")}>
              <fieldset>
                <legend className="mb-3 text-sm text-muted">{t("Choose the service affected by the problem.")}</legend>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
                  {CATEGORIES.map((item) => (
                    <label
                      key={item.id}
                      className="group flex min-h-20 min-w-0 cursor-pointer items-start gap-3 overflow-hidden rounded-xl border border-line bg-surface p-4 transition hover:border-civic hover:shadow-sm has-[:checked]:border-civic has-[:checked]:bg-civic-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-civic"
                    >
                      <input
                        type="radio"
                        name="category"
                        value={item.id}
                        checked={category === item.id}
                        onChange={() => { setCategory(item.id); clearError("category"); }}
                        aria-describedby={errors.category ? "category-error" : undefined}
                        className="sr-only"
                      />
                      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-civic-soft text-civic group-has-[:checked]:bg-surface">
                        <Icon name={CATEGORY_ICON[item.id]} className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-semibold leading-snug">{t(categoryLabel(item.id, item.label))}</span>
                        <span className="mt-1 block break-words text-sm leading-relaxed text-muted">{t(item.hint)}</span>
                      </span>
                    </label>
                  ))}
                </div>
                {fieldError("category")}
              </fieldset>
            </Section>

            <Section n={2} title={t("Describe the issue")}>
              <label htmlFor="desc" className="block text-sm font-semibold">{t("Describe what happened")}</label>
              <p className="mt-1 text-sm text-muted">{t("Explain the problem, when it started, and how it affects the area...")}</p>

              <div className="mt-4 rounded-xl border border-line bg-paper p-4">
                <p className="text-sm font-semibold">{t("Voice input")}</p>
                <p className="mt-1 text-sm text-muted">{t("Speech is transcribed into editable text. Your browser may process audio through its speech-recognition service. Review the transcription before adding it; your typed description will not be replaced.")}</p>

                <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                  <div>
                    <label htmlFor="voice-language" className="mb-1 block text-sm font-medium">{t("Voice input language")}</label>
                    <select id="voice-language" value={voiceLanguage} onChange={(event) => setVoiceLanguage(event.target.value as VoiceLanguage)} disabled={isListening} className="input min-h-11">
                      {VOICE_LANGUAGES.map((language) => <option key={language.code} value={language.code}>{language.name}</option>)}
                    </select>
                  </div>
                  {!isListening ? (
                    <button type="button" onClick={startVoiceRecording} className="btn btn-secondary min-h-11">
                      <span aria-hidden="true">●</span> {t("Start recording")}
                    </button>
                  ) : (
                    <button type="button" onClick={stopVoiceRecording} className="btn btn-secondary min-h-11">
                      {t("Stop recording")}
                    </button>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-3">
                  {isListening && (
                    <>
                      <span role="status" className="inline-flex items-center gap-2 text-sm font-medium text-alert">
                        <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-alert" />
                        {t("Recording")} · {Math.floor(recordingSeconds / 60)}:{String(recordingSeconds % 60).padStart(2, "0")}
                      </span>
                      <button type="button" onClick={cancelVoiceRecording} className="btn btn-ghost btn-sm min-h-11">{t("Cancel recording")}</button>
                    </>
                  )}
                  {!isListening && pendingTranscript && (
                    <button type="button" onClick={cancelVoiceRecording} className="btn btn-ghost btn-sm min-h-11">{t("Discard transcription")}</button>
                  )}
                  {voiceMessage && <p aria-live="polite" className="text-sm text-muted">{voiceMessage}</p>}
                </div>
                {(pendingTranscript || interimTranscript) && (
                  <div className="mt-3 rounded-lg border border-line bg-surface p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Transcription preview")}</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm">{pendingTranscript} <span className="text-muted">{interimTranscript}</span></p>
                    {pendingTranscript && !isListening && (
                      <button type="button" onClick={addTranscription} className="btn btn-primary btn-sm mt-3 min-h-11">{t("Add transcription to description")}</button>
                    )}
                  </div>
                )}
              </div>

              <textarea
                id="desc"
                rows={6}
                maxLength={MAX_DESCRIPTION}
                value={description}
                onChange={(event) => { setDescription(event.target.value); clearError("description"); }}
                aria-invalid={Boolean(errors.description)}
                aria-describedby={`description-counter${errors.description ? " description-error" : ""}`}
                placeholder={t("Explain the problem, when it started, and how it affects the area...")}
                className="input mt-4 min-h-36 resize-y"
              />
              <div className="mt-2 flex flex-wrap items-start justify-between gap-2 text-sm">
                {fieldError("description")}
                <span id="description-counter" className={`${missing === 0 ? "text-civic" : "text-muted"} ml-auto`} aria-live="polite">
                  {description.trim().length} / {MAX_DESCRIPTION} · {missing === 0 ? t("Minimum length reached") : t("{{length}} more characters needed", { length: missing })}
                </span>
              </div>
              </Section>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => goToStep(2)} className="btn btn-primary min-h-12 whitespace-nowrap px-6">{t("Continue to location")} <Icon name="arrow" className="h-4 w-4" /></button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-6">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start">
              <Section n={1} title={t("Where is the problem located?")}>
                <label htmlFor="area" className="block text-sm font-semibold">{t("Location description")}</label>
                <p className="mt-1 text-sm text-muted">{t("Enter a street, kebele, neighborhood, or nearby landmark. Or drop a pin on the map below.")}</p>
                <input
                  ref={areaInputRef}
                  id="area"
                  value={area}
                  maxLength={MAX_AREA}
                  onChange={(event) => { setArea(event.target.value); clearError("area"); }}
                  aria-invalid={Boolean(errors.area)}
                  aria-describedby={errors.area ? "area-error" : undefined}
                  placeholder={t("For example, near the main market or on School Road")}
                  className="input mt-2.5 min-h-12"
                />
                {coords && !area.trim() && (
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>
                      {resolvedPinAddress
                        ? t("Detected address: {{address}}.", { address: resolvedPinAddress })
                        : t("Map pin selected. You can continue now or add a landmark name.")}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setArea(formatPinnedArea(coords));
                        clearError("area");
                      }}
                      className="link font-semibold"
                    >
                      {t("Fill from pin")}
                    </button>
                  </p>
                )}
                {fieldError("area")}
                <div className="mt-5 flex flex-wrap items-start justify-between gap-3 border-t border-line pt-4">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold">{t("Select a map pin (optional)")}</h3>
                    <p className="mt-0.5 text-xs text-muted">{t("Tap the map to add a marker. Exact coordinates are shared only with authorized staff.")}</p>
                  </div>
                  <button type="button" onClick={useLocation} className="btn btn-secondary btn-sm min-h-10 shrink-0 whitespace-nowrap">
                    <Icon name="pin" className="h-4 w-4" /> {t("Use my current location")}
                  </button>
                </div>
                <div className="mt-3"><LocationPicker value={coords} onChange={handleCoordsChange} /></div>
                {geoMsg && <p role="status" className="mt-2 text-sm text-muted">{geoMsg}</p>}
              </Section>

              <div className="grid min-w-0 gap-5">
                <Section n={2} title={t("Add a photo (optional)")}>
                  <PhotoUpload
                    id="photo"
                    label={t("Photo evidence")}
                    hint={t("JPG, PNG or WebP, up to 5 MB. Do not include faces or personal information if possible. Your photo is private by default and is only available to authorized staff during investigation.")}
                    value={photo}
                    onChange={setPhoto}
                  />
                  {fieldError("photo")}
                </Section>

                <Alert tone="info">
                  {t("Your privacy matters. Your report and uploaded photos are private by default. Authorized city staff and the responsible service institution can access them to investigate and resolve the problem. Only approved, privacy-reviewed information may appear on the public issues page.")}
                </Alert>
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-3 border-t border-line pt-5">
              <button type="button" onClick={() => goToStep(1)} className="btn btn-secondary min-h-12 whitespace-nowrap px-6">{t("Back to description")}</button>
              <button type="button" onClick={() => goToStep(3)} className="btn btn-primary min-h-12 whitespace-nowrap px-6">{t("Review report")} <Icon name="arrow" className="h-4 w-4" /></button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-6">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start">
              <Section n={1} title={t("Review your report")}>
                <dl className="divide-y divide-line">
                  <SummaryRow label={t("Category")} onEdit={() => goToStep(1)}>
                    <span className="inline-flex items-center gap-2 font-semibold">
                      {category && <Icon name={CATEGORY_ICON[category]} className="h-5 w-5 shrink-0 text-civic" />}
                      {category ? t(categoryLabel(category, CATEGORIES.find((item) => item.id === category)?.label ?? "")) : ""}
                    </span>
                  </SummaryRow>
                  <SummaryRow label={t("Description")} onEdit={() => goToStep(1)}>{description.trim()}</SummaryRow>
                  <SummaryRow label={t("Location description")} onEdit={() => goToStep(2)}>{area.trim()}</SummaryRow>
                  <SummaryRow label={t("Map location")} onEdit={() => goToStep(2)}>
                    {coords
                      ? <LocationPicker value={coords} onChange={handleCoordsChange} readOnly compact />
                      : t("No map pin added.")}
                  </SummaryRow>
                  <SummaryRow label={t("Photo")} onEdit={() => goToStep(2)}>
                    {photo ? (
                      <span className="flex min-w-0 items-center gap-3 overflow-hidden">
                        <img src={photo.preview} alt={t("Selected photo preview")} className="h-20 w-20 shrink-0 rounded-lg border border-line object-cover" />
                        <span className="min-w-0 flex-1 overflow-hidden">
                          <span title={photo.name} className="line-clamp-2 block break-all text-sm font-medium">{photo.name}</span>
                          <span className="mt-1 block text-xs tabular-nums text-muted">{formatSize(photo.size)}</span>
                        </span>
                      </span>
                    ) : t("No photo attached.")}
                  </SummaryRow>
                </dl>
                <p className="mt-4 text-sm text-muted">{t("Check these details. You can go back to any step and make changes before sending.")}</p>
              </Section>

              <Section n={2} title={t("Privacy and next steps")}>
                <div className="rounded-xl border border-civic/25 bg-civic-soft/50 p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    <Icon name="shield" className="mt-0.5 h-5 w-5 shrink-0 text-civic" />
                    <p className="text-sm leading-6 text-ink">
                      {t("Your privacy matters. Your report and uploaded photos are private by default. Authorized city staff and the responsible service institution can access them to investigate and resolve the problem. Only approved, privacy-reviewed information may appear on the public issues page.")}
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-sm leading-6 text-muted">
                  {t("A new report starts as submitted and must be reviewed by the City Administration. Submission does not automatically accept, assign, or resolve the report.")}
                </p>
              </Section>
            </div>

            <div className="flex flex-col-reverse justify-between gap-3 border-t border-line pt-5 sm:flex-row">
              <button type="button" disabled={busy} onClick={() => goToStep(2)} className="btn btn-secondary min-h-12 whitespace-nowrap px-6">{t("Back and edit")}</button>
              <button type="submit" disabled={busy || backendUnavailable} aria-busy={busy} className="btn btn-primary min-h-12 whitespace-nowrap px-7">
                {busy && <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />}
                <span aria-live="polite">{busy ? t("Submitting report...") : t("Submit Report")}</span>
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
