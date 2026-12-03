import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import type { TOptions } from "i18next";

export const SUPPORTED_LANGS = ["en", "om", "am", "drs"] as const;
export type SupportedLang = (typeof SUPPORTED_LANGS)[number];

// Automatically load every locale file: locales/<lang>/<ns>.json.
// Adding a new language or namespace requires no change to this file.
const localeModules = import.meta.glob<{ default: Record<string, unknown> }>(
  "./locales/*/*.json",
  { eager: true },
);

function loadResources() {
  const resources: Record<string, Record<string, Record<string, unknown>>> = {};

  for (const lang of SUPPORTED_LANGS) {
    resources[lang] = {};
    for (const [path, mod] of Object.entries(localeModules)) {
      const match = path.match(/^\.\/locales\/([^/]+)\/([^/]+)\.json$/);
      if (!match) continue;
      const [, fileLang, ns] = match;
      if (fileLang !== lang) continue;
      resources[lang][ns] = mod.default;
    }
  }

  return resources;
}

const savedLanguage = () =>
  SUPPORTED_LANGS.find((language) => language === localStorage.getItem("civicshield-language")) ?? "en";

void i18n.use(initReactI18next).init({
  resources: loadResources(),
  lng: savedLanguage(),
  fallbackLng: "en",
  fallbackNS: "common",
  supportedLngs: [...SUPPORTED_LANGS],
  ns: ["common", "public", "staff"],
  defaultNS: "common",
  interpolation: {
    escapeValue: false,
  },
});

i18n.on("languageChanged", (language) => {
  if (SUPPORTED_LANGS.some((supportedLanguage) => supportedLanguage === language)) {
    localStorage.setItem("civicshield-language", language);
  }
});

export function t(ns: string, key: string, options?: TOptions) {
  return i18n.t(key, { ...options, ns });
}

export { i18n };
export default i18n;
