import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import ChatWidget from "./ChatWidget";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { Icon, Logo } from "./icons";
import { ThemeToggle } from "./ThemeToggle";

const wrap = "mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-10";

const navLink = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? "bg-civic-soft text-civic-dark" : "text-muted hover:bg-paper hover:text-ink"}`;

export default function Layout() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo?.(0, 0); }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:font-semibold focus:shadow-lg">
        {t("accessibility.skipToMain")}
      </a>

      <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
        <div className={`${wrap} flex h-16 items-center justify-between gap-4`}>
          <Link to="/" className="flex items-center gap-2.5" aria-label={t("accessibility.home")}>
            <Logo />
            <span className="leading-tight">
              <span className="block text-lg font-bold tracking-tight">{t("brand.name")}</span>
              <span className="block text-xs text-muted">{t("brand.tagline")}</span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <nav aria-label={t("accessibility.mainNavigation")} className="hidden items-center gap-1 md:flex">
              <NavLink to="/issues" className={navLink}>{t('nav.issues')}</NavLink>
              <NavLink to="/track" className={navLink}>{t('nav.track')}</NavLink>
              <NavLink to="/staff" className={navLink}>{t('nav.staff')}</NavLink>
              <Link to="/report" className="btn btn-primary btn-sm ml-2">{t("action.reportIssue")}</Link>
            </nav>

            <LanguageSwitcher />
            <ThemeToggle />

            <button
              type="button"
              className="btn btn-ghost btn-sm md:hidden"
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? t("accessibility.closeMenu") : t("accessibility.openMenu")}
              onClick={() => setOpen((o) => !o)}
            >
              <Icon name={open ? "close" : "menu"} className="h-6 w-6" />
            </button>
          </div>
        </div>

        {open && (
          <nav id="mobile-menu" aria-label={t("accessibility.mobileNavigation")} className="border-t border-line bg-surface md:hidden">
            <div className={`${wrap} grid gap-1 py-3`}>
              <NavLink to="/issues" className={navLink}>{t('nav.issues')}</NavLink>
              <NavLink to="/track" className={navLink}>{t('nav.track')}</NavLink>
              <NavLink to="/staff" className={navLink}>{t('nav.staff')}</NavLink>
              <Link to="/report" className="btn btn-primary mt-2">{t("action.reportIssue")}</Link>
            </div>
          </nav>
        )}
      </header>

      <main id="main" aria-label={t("accessibility.main")} tabIndex={-1} className={`${wrap} flex-1 py-8 outline-none md:py-12`}>
        <Outlet />
      </main>

      <footer className="border-t border-line bg-surface">
        <div className={`${wrap} grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]`}>
          <div>
            <div className="flex items-center gap-2.5">
              <Logo className="h-8 w-8" />
              <span className="text-lg font-bold tracking-tight">{t("brand.name")}</span>
            </div>
            <p className="mt-3 max-w-md text-sm text-muted">
              {t("homepage.subtitle")}
            </p>
          </div>
          <nav aria-label={t("accessibility.forCitizens")}>
            <p className="text-sm font-semibold">{t("footer.citizens")}</p>
            <ul className="mt-3 grid gap-2 text-sm">
              <li><Link className="link" to="/report">{t("action.reportIssue")}</Link></li>
              <li><Link className="link" to="/track">{t("nav.track")}</Link></li>
              <li><Link className="link" to="/issues">{t("nav.issues")}</Link></li>
            </ul>
          </nav>
          <nav aria-label={t("accessibility.forStaff")}>
            <p className="text-sm font-semibold">{t("footer.staff")}</p>
            <ul className="mt-3 grid gap-2 text-sm">
              <li><Link className="link" to="/staff">{t("nav.staff")}</Link></li>
            </ul>
          </nav>
        </div>
        <p className="border-t border-line py-4 text-center text-xs text-muted">
          {t("footer.copyright")}
        </p>
      </footer>

      <ChatWidget />
    </div>
  );
}
