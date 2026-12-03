import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import ChatWidget from "./ChatWidget";
import { PAD } from "../layoutClasses";
import { Icon, Logo } from "./icons";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "./LanguageSwitcher";

const wrap = `w-full ${PAD}`;

const navLink = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? "bg-civic-soft text-civic-dark" : "text-muted hover:bg-paper hover:text-ink"}`;

export default function PublicLayout() {
  const { t } = useTranslation("public");
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo?.(0, 0); }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:shadow-lg">
        {t("Skip to main content")}
      </a>

      <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
        <div className={`${wrap} flex h-16 items-center justify-between gap-4`}>
          <Link to="/" className="flex items-center gap-2.5" aria-label={t("CivicShield home")}>
            <Logo />
            <span className="leading-tight">
              <span className="block text-lg font-bold tracking-tight">CivicShield</span>
              <span className="block text-xs text-muted">{t("Dilla City public services")}</span>
            </span>
          </Link>

          <nav aria-label={t("Main")} className="hidden items-center gap-1 md:flex">
            <NavLink to="/announcements" className={navLink}>{t("Announcements")}</NavLink>
            <NavLink to="/help" className={navLink}>{t("FAQs")}</NavLink>
            <NavLink to="/track" className={navLink}>{t("Track a report")}</NavLink>
            <Link to="/report" className="btn btn-primary btn-sm ml-2">{t("Report an issue")}</Link>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <details className="group relative">
              <summary className="btn btn-ghost btn-sm cursor-pointer list-none border-l border-line pl-4">
                <Icon name="users" className="h-4 w-4" />
                {t("Staff access")}
                <Icon name="arrow" className="h-3.5 w-3.5 rotate-90 transition-transform group-open:-rotate-90" />
              </summary>
              <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-line bg-white p-3 text-ink shadow-xl">
                <Link to="/staff" className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-civic-dark hover:bg-paper">
                  {t("Staff Login")}
                </Link>
              </div>
            </details>
            <LanguageSwitcher />
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm md:hidden"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? t("Close menu") : t("Open menu")}
            onClick={() => setOpen((o) => !o)}
          >
            <Icon name={open ? "close" : "menu"} className="h-6 w-6" />
          </button>
        </div>

        {open && (
          <nav id="mobile-menu" aria-label={t("Main mobile")} className="border-t border-line bg-white md:hidden">
            <div className={`${wrap} grid gap-1 py-3`}>
              <NavLink to="/announcements" className={navLink}>{t("Announcements")}</NavLink>
              <NavLink to="/help" className={navLink}>{t("FAQs")}</NavLink>
              <NavLink to="/track" className={navLink}>{t("Track a report")}</NavLink>
              <Link to="/report" className="btn btn-primary mt-2">{t("Report an issue")}</Link>
              <section aria-labelledby="mobile-staff-heading" className="mt-3 border-t border-line pt-3">
                <h2 id="mobile-staff-heading" className="px-3 text-xs font-semibold uppercase tracking-wide text-muted">
                  {t("Staff access")}
                </h2>
                <div className="mt-2 grid gap-1">
                  <Link to="/staff" className={navLink({ isActive: false })}>{t("Staff Login")}</Link>
                </div>
              </section>
              <div className="mt-2"><LanguageSwitcher /></div>
            </div>
          </nav>
        )}
      </header>

      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>

      <footer className="border-t border-line bg-white">
        <div className={`${wrap} mx-auto grid max-w-7xl gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]`}>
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
              <li><Link className="link" to="/report">{t("Report an issue")}</Link></li>
              <li><Link className="link" to="/track">{t("Track a report")}</Link></li>
              <li><Link className="link" to="/issues">{t("Public issues")}</Link></li>
              <li><Link className="link" to="/announcements">{t("Announcements")}</Link></li>
              <li><Link className="link" to="/about">{t("About CivicShield")}</Link></li>
              <li><Link className="link" to="/help">{t("FAQs")}</Link></li>
              <li><Link className="link" to="/contact">{t("Contact")}</Link></li>
              <li><Link className="link" to="/privacy">{t("Privacy policy")}</Link></li>
            </ul>
          </nav>
          <nav aria-label={t("Staff login")}>
            <p className="text-sm font-semibold">{t("Staff login")}</p>
            <ul className="mt-3 grid gap-2 text-sm">
              <li><Link className="link" to="/staff">{t("Staff Login")}</Link></li>
            </ul>
          </nav>
        </div>
        <p className="border-t border-line py-4 text-center text-xs text-muted">
          {t("CivicShield is a Dilla University final-year project prototype. Reports are recorded in CivicShield but are not an emergency dispatch service.")}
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
