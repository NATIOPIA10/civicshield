import { useEffect } from "react";
import { useTranslation } from "react-i18next";

/** Gives each page its own browser tab title, which helps people with several tabs and screen readers. */
export function usePageTitle(title: string) {
  const { t } = useTranslation();

  useEffect(() => {
    document.title = title ? t("pageTitle.withTitle", { title }) : t("pageTitle.default");
  }, [title, t]);
}
