// src/components/LanguageSwitcher.tsx
import { memo, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGS } from '../i18n';
import { Icon } from './icons';

const NATIVE_NAMES: Record<typeof SUPPORTED_LANGS[number], string> = {
  en: 'English',
  om: 'Afaan Oromoo',
  am: 'አማርኛ',
  drs: 'Gedeoffa',
};

export const LanguageSwitcher = memo(() => {
  const { i18n, t } = useTranslation();
  const [open, setOpen] = useState(false);

  const setLang = useCallback(
    (lng: typeof SUPPORTED_LANGS[number]) => {
      i18n.changeLanguage(lng);
      setOpen(false);
      // persist via i18next detector (localStorage). optionally notify backend
      fetch('/api/user/me', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferred_language: lng }),
      }).catch(() => {});
    },
    [i18n],
  );

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={t("language.label")}
        title={t("language.label")}
        aria-expanded={open}
        aria-controls="language-options"
        onClick={() => setOpen((isOpen) => !isOpen)}
        className="btn btn-ghost btn-sm gap-2"
      >
        <Icon name="globe" className="h-5 w-5" />
        <span className="hidden md:inline">{t("language.label")}</span>
      </button>
      {open && (
        <ul
          id="language-options"
          aria-label={t("language.options")}
          className="absolute right-0 z-50 mt-2 min-w-44 rounded-lg border border-line bg-white p-1 shadow-lg"
        >
          {SUPPORTED_LANGS.map((lng) => (
            <li key={lng}>
            <button
              type="button"
              onClick={() => setLang(lng)}
              aria-pressed={i18n.language === lng}
              className={`w-full rounded px-3 py-2 text-left text-sm ${
                i18n.language === lng ? 'bg-primary-600 text-white' : 'hover:bg-gray-100'
              } focus:outline-none focus:ring-2 focus:ring-primary-500`}
            >
              {NATIVE_NAMES[lng]}
            </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});
