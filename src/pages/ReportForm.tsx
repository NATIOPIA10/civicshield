import { FormEvent, ReactNode, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getCitizenSession, submitReport } from "../api/client";
import { CATEGORY_ICON, Icon } from "../components/icons";
import LocationPicker from "../components/LocationPicker";
import PhotoUpload, { PhotoValue } from "../components/PhotoUpload";
import { Alert, PageHeader } from "../components/ui";
import { CATEGORIES, CategoryId } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

const MIN_DESCRIPTION = 20;
type VoiceLanguage = "en-US" | "am-ET" | "om-ET" | "drs-ET";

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

interface SpeechRecognitionResultLike
  extends ArrayLike<SpeechRecognitionResultItem> {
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
    <section className="card p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-civic text-sm font-bold text-white">{n}</span>
        <h2 className="text-lg font-semibold">{title}</h2>
      </div>
      <div className="mt-4">{children}</div>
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
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the person can still select the text by hand */
    }
  };
  return (
    <button type="button" onClick={copy} aria-label={t("Copy {{label}}", { label })} className="btn btn-ghost btn-sm">
      <Icon name="copy" className="h-4 w-4" />
      {copied ? t("Copied") : t("Copy")}
    </button>
  );
}

export default function ReportForm() {
  const { t } = useTranslation("public");
  usePageTitle(t("Report an issue"));
  const [params] = useSearchParams();
  const fromLink = params.get("category");
  const [category, setCategory] = useState<CategoryId | "">(CATEGORIES.some((c) => c.id === fromLink) ? (fromLink as CategoryId) : "");
  const [description, setDescription] = useState("");
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>("en-US");
const [isListening, setIsListening] = useState(false);
const [voiceMessage, setVoiceMessage] = useState("");
const [recognition, setRecognition] = useState<SpeechRecognitionLike | null>(null);
  const [area, setArea] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [photo, setPhoto] = useState<PhotoValue | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [geoMsg, setGeoMsg] = useState("");
  const [done, setDone] = useState<{ reportId: string; trackingCode: string } | null>(null);

  const useLocation = () => {
    if (!navigator.geolocation) return setGeoMsg(t("This device cannot share its location. Describe the place in the box above instead."));
    setGeoMsg(t("Finding your location..."));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setCoords({ lat: p.coords.latitude, lng: p.coords.longitude });
        setGeoMsg(t("Location added."));
      },
      () => setGeoMsg(t("Location was not shared. Describe the place in the box above instead."))
    );
  };
    const startVoiceRecording = () => {
    const SpeechRecognitionAPI =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setVoiceMessage(
        "Voice recognition is not supported in this browser. Please use Google Chrome or type your description."
      );
      return;
    }

    if (isListening) {
      recognition?.stop();
      setIsListening(false);
      return;
    }

    const speech = new SpeechRecognitionAPI();

    speech.lang = voiceLanguage;
    speech.continuous = true;
    speech.interimResults = true;

    speech.onresult = (event) => {
  let spokenText = "";

  for (let i = event.resultIndex; i < event.results.length; i++) {
    if (event.results[i].isFinal) {
      spokenText += event.results[i][0].transcript + " ";
    }
  }

  if (spokenText.trim()) {
    setDescription((previous) => {
      const existing = previous.trim();
      return existing
        ? `${existing} ${spokenText.trim()}`
        : spokenText.trim();
    });
  }
};

   speech.onerror = (event) => {
  setIsListening(false);
  setRecognition(null);

  let message = "";

  if (event.error === "not-allowed") {
    message =
      voiceLanguage === "am-ET"
        ? "የማይክሮፎን ፈቃድ አልተሰጠም።"
        : voiceLanguage === "om-ET"
          ? "Hayyama maayikirofoonii hin kennamne."
          : "Microphone permission denied. Please allow microphone access.";
  } else if (event.error === "no-speech") {
    message =
      voiceLanguage === "am-ET"
        ? "ድምፅ አልተሰማም። እንደገና ይሞክሩ።"
        : voiceLanguage === "om-ET"
          ? "Sagaleen hin dhaga'amne. Irra deebi'aa yaalaa."
          : "No speech detected. Please try again.";
  } else if (event.error === "language-not-supported") {
    message = `Speech recognition does not support ${voiceLanguage}. Please select another language or type your report.`;
  } else if (event.error === "network") {
    message =
      voiceLanguage === "am-ET"
        ? "የኔትወርክ ችግር አለ። ኢንተርኔትዎን ያረጋግጡ።"
        : voiceLanguage === "om-ET"
          ? "Rakkoon neetworkii jira. Intarneetii keessan mirkaneessaa."
          : "Network error. Please check your internet connection.";
  } else {
    message = `Voice recognition failed (${event.error}). You can still type your report.`;
  }

  setVoiceMessage(message);
};
    speech.onend = () => {
      setIsListening(false);
      setRecognition(null);
    };

    try {
      speech.start();
      setRecognition(speech);
      setIsListening(true);
      setVoiceMessage(
  voiceLanguage === "am-ET"
    ? "እያዳመጥኩ ነው... እባክዎ ወደ ማይክሮፎኑ በግልጽ ይናገሩ።"
    : voiceLanguage === "om-ET"
      ? "Dhaggeeffachaa jira... Maayikirofoonii keessanitti ifatti dubbadhaa."
      : voiceLanguage === "drs-ET"
        ? "Macciishshanni hee'ra... Maayikirofooneera xummaanni hasaawi."
        : "Listening... Speak clearly into your microphone."
);
    } catch {
      setVoiceMessage("Could not start the microphone. Please try again.");
      setIsListening(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!category) err.category = t("Choose the type of problem.");
    if (description.trim().length < MIN_DESCRIPTION) err.description = t("Describe the problem in at least 20 characters.");
    if (!area.trim()) err.area = t("Say where the problem is, such as a street, kebele or landmark.");
    setErrors(err);
    if (Object.keys(err).length) return;
    setBusy(true);
    const photoData = photo ? (await photo.data) ?? undefined : undefined;
    const res = await submitReport({
      category: category as CategoryId,
      description: description.trim(),
      area: area.trim(),
      ...(coords ?? {}),
      photoName: photo?.name,
      photoData,
    });
    setBusy(false);
    setDone(res);
  };

  if (done) {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="card p-6 sm:p-10">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-civic-soft text-civic"><Icon name="checkCircle" className="h-7 w-7" /></span>
            <h1 className="text-2xl font-bold sm:text-3xl">{t("Your report was sent")}</h1>
          </div>
          <p className="mt-3 text-muted">{t("Save both items below. You need them to follow this report.")}</p>

          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            {[
              { label: t("Report ID"), value: done.reportId },
              { label: t("Tracking code"), value: done.trackingCode },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-line bg-paper p-4">
                <dt className="text-sm text-muted">{item.label}</dt>
                <dd className="mt-1 flex items-center justify-between gap-2">
                  <span className="font-mono text-2xl font-semibold">{item.value}</span>
                  <CopyButton value={item.value} label={item.label} />
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-6"><Alert tone="info">{t("The tracking code is shown only once. If you lose it, you cannot view this report.")}</Alert></div>
          <p className="mt-4 text-sm text-muted">{t("After the city administration reviews your report, it also appears on the public issues page.")}</p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={`/track?id=${encodeURIComponent(done.reportId)}`} className="btn btn-primary">{t("Track this report")}</Link>
            <Link to="/issues" className="btn btn-secondary">{t("See public issues")}</Link>
            {getCitizenSession() && (
              <Link to="/citizen" className="btn btn-ghost">{t("My saved reports")}</Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  const err = (k: string) => (errors[k] ? <p role="alert" className="mt-2 text-sm font-medium text-alert">{errors[k]}</p> : null);
  const missing = Math.max(0, MIN_DESCRIPTION - description.trim().length);

  return (
    <form onSubmit={submit} noValidate className="w-full">
      <PageHeader title={t("Report an issue")} subtitle={t("It takes about two minutes. No account needed, and we do not ask for your name or phone number.")} />

      {Object.keys(errors).length > 0 && (
        <div className="mb-6"><Alert tone="error" role="alert">{t("Please check the fields marked below, then send again.")}</Alert></div>
      )}

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="grid gap-6">
          <Section n={1} title={t("What kind of problem is it?")}>
            <fieldset>
              <legend className="sr-only">{t("What kind of problem is it?")}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {CATEGORIES.map((c) => (
                  <label
                    key={c.id}
                    className="group flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-civic has-[:checked]:border-civic has-[:checked]:bg-civic-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-civic"
                  >
                    <input type="radio" name="category" value={c.id} checked={category === c.id} onChange={() => setCategory(c.id)} className="sr-only" />
                    <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-civic-soft text-civic group-has-[:checked]:bg-surface">
                      <Icon name={CATEGORY_ICON[c.id]} className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block font-semibold">{t(c.label)}</span>
                      <span className="block text-sm text-muted">{t(c.hint)}</span>
                    </span>
                  </label>
                ))}
              </div>
              {err("category")}
            </fieldset>
          </Section>

          <Section n={2} title={t("Describe the problem")}>
            <label htmlFor="desc" className="block text-sm font-semibold">{t("What is happening?")}</label>
            <p className="mt-1 text-sm text-muted">
  {t("Say what is wrong, since when, and anything that helps the team find it.")}
</p>

<div className="mt-3 flex flex-wrap items-end gap-3">
  <div className="min-w-0 flex-1">
   <label htmlFor="voice-language" className="mb-1 block text-sm font-semibold">
  {voiceLanguage === "am-ET"
    ? "የድምፅ ቋንቋ"
    : voiceLanguage === "om-ET"
      ? "Afaan sagalee"
      : voiceLanguage === "drs-ET"
        ? "Dooqa"
        : "Voice language"}
</label>
    <select
      id="voice-language"
      value={voiceLanguage}
      onChange={(e) => setVoiceLanguage(e.target.value as VoiceLanguage)}
      disabled={isListening}
      className="input"
    >
      {VOICE_LANGUAGES.map((language) => (
        <option key={language.code} value={language.code}>
          {language.name}
        </option>
      ))}
    </select>
  </div>

  <button
    type="button"
    onClick={startVoiceRecording}
    className={isListening ? "btn btn-secondary" : "btn btn-primary"}
  >
   <span aria-hidden="true">🎤</span>
    {isListening
  ? voiceLanguage === "am-ET"
    ? "ቀረጻውን አቁም"
    : voiceLanguage === "om-ET"
      ? "Galmee dhaabi"
      : voiceLanguage === "drs-ET"
        ? "Galmeessa agarsi"
        : "Stop recording"
  : voiceLanguage === "am-ET"
    ? "መቅዳት ጀምር"
    : voiceLanguage === "om-ET"
      ? "Galmee jalqabi"
      : voiceLanguage === "drs-ET"
        ? "Galmeessa jalqabi"
        : "Start recording"}
  </button>
</div>

{voiceMessage && (
  <p className="mt-2 text-sm text-muted" aria-live="polite">
    {voiceMessage}
  </p>
)}

<textarea
  id="desc"
  rows={5}
  value={description}
  onChange={(e) => setDescription(e.target.value)}
  className="input mt-3"
/>
            <div className="mt-1 flex justify-between gap-3 text-sm">
              <span>{err("description")}</span>
              <span className={missing === 0 ? "text-civic" : "text-muted"} aria-live="polite">
                {missing === 0 ? t("Long enough") : t("{{length}} / {{minimum}} minimum", { length: description.trim().length, minimum: MIN_DESCRIPTION })}
              </span>
            </div>
          </Section>
        </div>

        <div className="grid gap-6">
          <Section n={3} title={t("Show us where")}>
            <label htmlFor="area" className="block text-sm font-semibold">{t("Where is it?")}</label>
            <p className="mt-1 text-sm text-muted">{t("A street, kebele or landmark.")}</p>
            <input id="area" value={area} onChange={(e) => setArea(e.target.value)} className="input mt-2" />
            {err("area")}
            <p className="mt-5 text-sm font-semibold">{t("Mark the exact spot on the map (optional)")}</p>
            <div className="mt-2"><LocationPicker value={coords} onChange={setCoords} /></div>
            <button type="button" onClick={useLocation} className="btn btn-ghost btn-sm mt-2">
              <Icon name="pin" className="h-4 w-4" /> {t("Use my current location instead")}
            </button>
            {geoMsg && <p className="mt-1 text-sm text-muted" aria-live="polite">{geoMsg}</p>}
          </Section>

          <Section n={4} title={t("Add a photo")}>
            <PhotoUpload
              id="photo"
              label={t("Photo")}
              hint={t("JPG, PNG or WebP, up to 5 MB. A clear photo helps the right team fix the problem faster. Photos are shown publicly, so avoid faces and number plates.")}
              value={photo}
              onChange={setPhoto}
            />
          </Section>
        </div>
      </div>

      <div className="card mt-6 flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <p className="max-w-2xl text-sm text-muted">
          {t("After the city administration reviews your report, it is shown on the public issues page with its photo and a link to the location you marked, unless the administration hides them to protect privacy. Your name and phone number are never asked for or shown.")}
        </p>
        <button disabled={busy} className="btn btn-primary btn-lg">
          {busy ? t("Sending...") : t("Send report")}
        </button>
      </div>
    </form>
  );
}
