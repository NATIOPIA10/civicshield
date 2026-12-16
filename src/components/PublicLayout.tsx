import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { getCitizenSession } from "../api/client";
import ChatWidget from "./ChatWidget";
import { PAD } from "../layoutClasses";
import { Icon, Logo } from "./icons";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { ThemeToggle } from "./ThemeToggle";

const wrap = `w-full ${PAD}`;

const navLink = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? "bg-civic-soft text-civic-dark" : "text-muted hover:bg-paper hover:text-ink"}`;

export default function PublicLayout() {
  const { t } = useTranslation("public");
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const citizen = getCitizenSession();
  useEffect(() => { setOpen(false); window.scrollTo?.(0, 0); }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:font-semibold focus:shadow-lg">
        {t("Skip to main content")}
      </a>

      <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
        <div className={`${wrap} flex h-16 items-center justify-between gap-4`}>
          <Link to="/" className="flex items-center gap-2.5" aria-label={t("CivicShield home")}>
            <Logo />
            <span className="leading-tight">
              <span className="block text-base font-bold tracking-tight sm:text-lg">CivicShield</span>
              <span className="hidden text-xs text-muted sm:block">{t("Dilla City public services")}</span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <nav aria-label={t("Main")} className="hidden items-center gap-1 md:flex">
              <NavLink to="/" end className={navLink}>{t("Home")}</NavLink>
              <NavLink to="/issues" className={navLink}>{t("Public issues")}</NavLink>
              <NavLink to="/track" className={navLink}>{t("Track a report")}</NavLink>
              {citizen ? (
                <NavLink to="/citizen" className={navLink}>{citizen.name}</NavLink>
              ) : (
                <NavLink to="/staff" className={navLink}>{t("Sign in / Sign up")}</NavLink>
              )}
              <Link to="/report" className="btn btn-primary btn-sm ml-2">{t("Report an issue")}</Link>
            </nav>

            <LanguageSwitcher />
            <span className="hidden md:block"><ThemeToggle /></span>

            <div className="flex items-center gap-1.5 md:hidden">
              <ThemeToggle />
              <button
                type="button"
                className="btn btn-ghost btn-sm min-h-11 px-2.5"
                aria-expanded={open}
                aria-controls="mobile-menu"
                aria-label={open ? t("Close menu") : t("Open menu")}
                onClick={() => setOpen((o) => !o)}
              >
                <Icon name={open ? "close" : "menu"} className="h-6 w-6" />
              </button>
            </div>
          </div>
        </div>

        {open && (
          <nav id="mobile-menu" aria-label={t("Main mobile")} className="border-t border-line bg-surface md:hidden">
            <div className={`${wrap} grid gap-1.5 py-3`}>
              <NavLink to="/" end className={(p) => `${navLink(p)} py-3`}>{t("Home")}</NavLink>
              <NavLink to="/issues" className={(p) => `${navLink(p)} py-3`}>{t("Public issues")}</NavLink>
              <NavLink to="/track" className={(p) => `${navLink(p)} py-3`}>{t("Track a report")}</NavLink>
              {citizen ? (
                <NavLink to="/citizen" className={(p) => `${navLink(p)} py-3`}>{citizen.name}</NavLink>
              ) : (
                <NavLink to="/staff" className={(p) => `${navLink(p)} py-3`}>{t("Sign in / Sign up")}</NavLink>
              )}
              <Link to="/report" className="btn btn-primary mt-2 w-full">{t("Report an issue")}</Link>
            </div>
          </nav>
        )}
      </header>

      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>

      <footer className="border-t border-line bg-surface">
        <div className={`${wrap} grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]`}>
          <div>
            <div className="flex items-center gap-2.5">
              <Logo className="h-8 w-8" />
              <span className="text-lg font-bold tracking-tight">CivicShield</span>
            </div>
            <p className="mt-3 max-w-md text-sm text-muted">
              {t("One traceable record for every public-service problem in Dilla City: reported, assigned, fixed and checked.")}
            </p>
          </div>
          <nav aria-label={t("For citizens")}>
            <p className="text-sm font-semibold">{t("For citizens")}</p>
            <ul className="mt-3 grid gap-2 text-sm">
              <li><Link className="link" to="/">{t("Home")}</Link></li>
              <li><Link className="link" to="/report">{t("Report an issue")}</Link></li>
              <li><Link className="link" to="/track">{t("Track a report")}</Link></li>
              <li><Link className="link" to="/issues">{t("Public issues")}</Link></li>
            </ul>
          </nav>
          <nav aria-label={t("For staff")}>
            <p className="text-sm font-semibold">{t("For staff")}</p>
            <ul className="mt-3 grid gap-2 text-sm">
              <li><Link className="link" to="/staff">{t("Sign in / Sign up")}</Link></li>
              <li><Link className="link" to="/citizen">{t("Citizen account")}</Link></li>
            </ul>
          </nav>
        </div>
        <p className="border-t border-line py-4 text-center text-xs text-muted">
          {t("CivicShield is a Dilla University final-year project prototype. Reports made here are not sent to any institution.")}
        </p>
      </footer>

      <ChatWidget />
    </div>
  );
}

/** Wraps ordinary pages (forms, lists) in the standard full-width padding. The home page lays out its own bands. */
export function Contained() {
  return (
    <div className={`w-full py-8 md:py-12 ${PAD}`}>
      <Outlet />
    </div>
  );
}
