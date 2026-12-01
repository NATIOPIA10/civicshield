import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SUPPORTED_LANGS, type SupportedLang } from "../i18n";
import { Icon } from "./icons";

const LANGUAGES: { code: SupportedLang; short: string; native: string; subtitle?: string }[] = [
  { code: "en", short: "EN", native: "English" },
  { code: "om", short: "OM", native: "Afaan Oromoo", subtitle: "Oromo" },
  { code: "am", short: "AM", native: "አማርኛ", subtitle: "Amharic" },
  { code: "drs", short: "DRS", native: "Gedeoffa", subtitle: "Gedeo" },
];

export const LanguageSwitcher = memo(({ align = "right" }: { align?: "left" | "right" }) => {
  const { i18n, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const activeCode: SupportedLang =
    SUPPORTED_LANGS.find((l) => i18n.resolvedLanguage === l || i18n.language?.startsWith(l)) ?? "en";
  const current = LANGUAGES.find((l) => l.code === activeCode) ?? LANGUAGES[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const setLang = useCallback(
    (lng: SupportedLang) => {
      i18n.changeLanguage(lng);
      setOpen(false);
      // Persist via localStorage (in i18n listener) and optionally notify backend.
      fetch("/api/user/me", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferred_language: lng }),
      }).catch(() => {});
    },
    [i18n],
  );

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={t("language.label")}
        title={`${t("language.label")}: ${current.native}`}
        aria-expanded={open}
        aria-controls="language-options"
        onClick={() => setOpen((isOpen) => !isOpen)}
        className={`inline-flex h-10 items-center gap-2 rounded-full border px-2.5 sm:px-3 text-sm font-medium shadow-sm transition-all ${
          open
            ? "border-civic bg-civic-soft/70 text-civic-dark ring-2 ring-civic/20"
            : "border-line bg-surface text-ink hover:border-civic/50 hover:bg-civic-soft/50"
        }`}
      >
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-civic-soft text-civic">
          <Icon name="globe" className="h-3.5 w-3.5" />
        </span>
        <span className="font-mono text-xs font-bold tracking-wide text-civic-dark sm:hidden">
          {current.short}
        </span>
        <span lang={current.code} className="hidden font-semibold text-ink sm:inline">
          {current.native}
        </span>
        <Icon
          name="chevronDown"
          className={`h-4 w-4 text-muted transition-transform duration-150 ${open ? "rotate-180 text-civic-dark" : ""}`}
        />
      </button>

      {open && (
        <div
          id="language-options"
          role="region"
          aria-label={t("language.options")}
          className={`absolute ${align === "left" ? "left-0" : "right-0"} z-50 mt-2 w-60 rounded-2xl border border-line bg-surface p-1.5 shadow-xl ring-1 ring-ink/5`}
        >
          <p className="px-2.5 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
            {t("language.label")}
          </p>
          <ul className="grid gap-1">
            {LANGUAGES.map((lang) => {
              const selected = activeCode === lang.code;
              return (
                <li key={lang.code}>
                  <button
                    type="button"
                    onClick={() => setLang(lang.code)}
                    aria-pressed={selected}
                    className={`group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      selected
                        ? "bg-civic-soft text-civic-dark ring-1 ring-civic/20"
                        : "text-ink hover:bg-paper"
                    }`}
                  >
                    <span
                      className={`grid h-8 w-10 shrink-0 place-items-center rounded-lg font-mono text-xs font-bold tracking-wider transition-colors ${
                        selected
                          ? "bg-civic text-white"
                          : "bg-paper text-muted group-hover:bg-civic-soft group-hover:text-civic-dark"
                      }`}
                    >
                      {lang.short}
                    </span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span lang={lang.code} className="block truncate text-sm font-semibold">
                        {lang.native}
                      </span>
                      {lang.subtitle && (
                        <span className="block truncate text-xs text-muted">{lang.subtitle}</span>
                      )}
                    </span>
                    {selected && (
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-civic text-white">
                        <Icon name="check" className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
});
