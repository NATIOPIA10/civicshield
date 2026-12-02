import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { PAD } from "../layoutClasses";
import ChatWidget from "./ChatWidget";
import { Icon, Logo } from "./icons";

const wrap = `w-full ${PAD}`;
const TRUST = ["No account needed", "Every step is recorded", "Closed only after checking"];

/** Desktop links. The active page gets a green underline. */
const navLink = ({ isActive }: { isActive: boolean }) =>
  `relative px-3 py-2 text-sm font-semibold transition-colors ${
    isActive
      ? "text-civic after:absolute after:inset-x-3 after:-bottom-1 after:h-0.5 after:rounded-full after:bg-civic"
      : "text-muted hover:text-ink"
  }`;
const anchorLink = "px-3 py-2 text-sm font-semibold text-muted transition-colors hover:text-ink";

const mobileLink = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-2.5 text-sm font-semibold ${isActive ? "bg-civic-soft text-civic-dark" : "text-muted hover:bg-paper hover:text-ink"}`;

export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { pathname, hash } = useLocation();

  useEffect(() => {
    setOpen(false);
    // A link such as /#how-it-works scrolls to that section. Any other page change starts at the top.
    const target = hash ? document.getElementById(hash.slice(1)) : null;
    if (target) target.scrollIntoView?.({ behavior: "smooth", block: "start" });
    else window.scrollTo?.(0, 0);
  }, [pathname, hash]);

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:shadow-lg">
        Skip to main content
      </a>

      <div className="bg-civic-dark text-xs text-white/90">
        <div className={`${wrap} flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2`}>
          <ul className="flex flex-wrap items-center gap-x-5 gap-y-1">
            {TRUST.map((t) => (
              <li key={t} className="flex items-center gap-1.5"><Icon name="check" className="h-3.5 w-3.5 text-civic-light" />{t}</li>
            ))}
          </ul>
          <Link to="/staff" className="font-semibold text-white underline-offset-2 hover:underline">Staff sign in</Link>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
        <div className={`${wrap} flex h-[4.5rem] items-center justify-between gap-4`}>
          <Link to="/" className="flex items-center gap-2.5" aria-label="CivicShield home">
            <Logo className="h-10 w-10" />
            <span className="leading-tight">
              <span className="block text-lg font-bold tracking-tight">CivicShield</span>
              <span className="block text-xs text-muted">Dilla City public services</span>
            </span>
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
            <NavLink to="/" end className={navLink}>Home</NavLink>
            <Link to="/#how-it-works" className={anchorLink}>How it works</Link>
            <Link to="/#categories" className={anchorLink}>Categories</Link>
            <NavLink to="/issues" className={navLink}>Public issues</NavLink>
            <NavLink to="/track" className={navLink}>Track a report</NavLink>
          </nav>

          <div className="flex items-center gap-2">
            <Link to="/report" className="btn btn-primary hidden sm:inline-flex">
              Report an issue <Icon name="arrow" className="h-4 w-4" />
            </Link>
            <button
              type="button"
              className="btn btn-ghost btn-sm lg:hidden"
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen((o) => !o)}
            >
              <Icon name={open ? "close" : "menu"} className="h-6 w-6" />
            </button>
          </div>
        </div>

        {open && (
          <nav id="mobile-menu" aria-label="Main mobile" className="border-t border-line bg-white lg:hidden">
            <div className={`${wrap} grid gap-1 py-3`}>
              <NavLink to="/" end className={mobileLink}>Home</NavLink>
              <Link to="/#how-it-works" className={mobileLink({ isActive: false })}>How it works</Link>
              <Link to="/#categories" className={mobileLink({ isActive: false })}>Categories</Link>
              <NavLink to="/issues" className={mobileLink}>Public issues</NavLink>
              <NavLink to="/track" className={mobileLink}>Track a report</NavLink>
              <NavLink to="/staff" className={mobileLink}>Staff sign in</NavLink>
              <Link to="/report" className="btn btn-primary mt-2">Report an issue</Link>
            </div>
          </nav>
        )}
      </header>

      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>

      <footer className="bg-civic-dark text-white">
        <div className={`${wrap} grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1.2fr]`}>
          <div>
            <div className="flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-white"><Logo className="h-7 w-7" /></span>
              <span className="text-lg font-bold tracking-tight">CivicShield</span>
            </div>
            <p className="mt-4 max-w-md text-sm text-white/75">
              One traceable record for every public-service problem in Dilla City: reported, assigned, fixed and checked.
            </p>
          </div>
          <nav aria-label="For citizens">
            <p className="text-sm font-semibold">For citizens</p>
            <ul className="mt-4 grid gap-2.5 text-sm text-white/80">
              <li><Link className="hover:text-white hover:underline" to="/report">Report an issue</Link></li>
              <li><Link className="hover:text-white hover:underline" to="/track">Track a report</Link></li>
              <li><Link className="hover:text-white hover:underline" to="/issues">Public issues</Link></li>
            </ul>
          </nav>
          <nav aria-label="For staff">
            <p className="text-sm font-semibold">For staff</p>
            <ul className="mt-4 grid gap-2.5 text-sm text-white/80">
              <li><Link className="hover:text-white hover:underline" to="/staff">Staff sign in</Link></li>
            </ul>
          </nav>
          <div>
            <p className="text-sm font-semibold">Report a problem</p>
            <p className="mt-4 text-sm text-white/75">Tell us what is wrong and where. It takes about two minutes.</p>
            <Link to="/report" className="btn btn-sm mt-4 bg-white text-civic-dark hover:bg-civic-soft">Report an issue</Link>
          </div>
        </div>
        <p className="border-t border-white/10 py-4 text-center text-xs text-white/60">
          CivicShield is a Dilla University final-year project prototype. Reports made here are not sent to any institution.
        </p>
      </footer>

      <ChatWidget />
    </div>
  );
}

/** Wraps ordinary pages (forms, lists) in the standard full-width padding. The home page lays out its own sections. */
export function Contained() {
  return (
    <div className={`w-full py-8 md:py-12 ${PAD}`}>
      <Outlet />
    </div>
  );
}
