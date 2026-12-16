import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  getSession,
  isLiveBackendEnabled,
  restoreSession,
  setSession,
  staffLogout,
  subscribeSessionExpired,
} from "../api/client";
import StaffLogin from "../pages/StaffLogin";
import type { StaffRole, StaffSession } from "../types";
import { useAttention } from "../useAttention";
import { Icon, IconName, Logo } from "./icons";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { ThemeToggle } from "./ThemeToggle";

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  roles: StaffRole[];
}

const ITEMS: NavItem[] = [
  { to: "/staff", label: "Reports", icon: "clipboard", roles: ["admin", "provider"] },
  { to: "/staff/provider/overview", label: "Overview", icon: "chart", roles: ["provider"] },
  { to: "/staff/dashboard", label: "Dashboard", icon: "chart", roles: ["admin"] },
  { to: "/staff/workers", label: "Worker monitoring", icon: "briefcase", roles: ["admin"] },
  { to: "/staff/organizations", label: "Organizations", icon: "building", roles: ["admin"] },
  { to: "/staff/users", label: "Staff accounts", icon: "users", roles: ["admin"] },
  { to: "/staff/profile", label: "Profile", icon: "user", roles: ["admin"] },
  { to: "/staff/provider/workers", label: "Workers", icon: "users", roles: ["provider"] },
  { to: "/staff/provider/tasks", label: "Task assignments", icon: "briefcase", roles: ["provider"] },
  { to: "/staff/provider/worker-reports", label: "Worker reports", icon: "checkCircle", roles: ["provider"] },
  { to: "/staff/provider/admin-reports", label: "Submit to admin", icon: "arrowUpRight", roles: ["provider"] },
  { to: "/staff/provider/notifications", label: "Notifications", icon: "bell", roles: ["provider"] },
  { to: "/staff/provider/profile", label: "Profile", icon: "user", roles: ["provider"] },
  { to: "/staff/worker", label: "My dashboard", icon: "briefcase", roles: ["worker"] },
  { to: "/staff/worker/tasks", label: "Assigned tasks", icon: "clipboard", roles: ["worker"] },
  { to: "/staff/worker/map", label: "Work map", icon: "pin", roles: ["worker"] },
  { to: "/staff/worker/submit-report", label: "Submit report", icon: "camera", roles: ["worker"] },
  { to: "/staff/worker/reports", label: "Report history", icon: "checkCircle", roles: ["worker"] },
  { to: "/staff/worker/notifications", label: "Notifications", icon: "bell", roles: ["worker"] },
  { to: "/staff/worker/profile", label: "Profile", icon: "user", roles: ["worker"] },
];

export default function StaffLayout() {
  const { t } = useTranslation("staff");
  const [session, setS] = useState<StaffSession | null>(getSession);
  const [checkingSession, setCheckingSession] = useState(() => isLiveBackendEnabled() && !getSession());
  const [loginNotice, setLoginNotice] = useState("");
  const [open, setOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [params] = useSearchParams();
  const qParam = params.get("q") ?? "";
  const [q, setQ] = useState(qParam);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const searchRef = useRef<HTMLInputElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const attention = useAttention(session, pathname);

  useEffect(() => {
    setOpen(false);
    setBellOpen(false);
  }, [pathname]);

  useEffect(() => {
    setQ(qParam);
  }, [qParam]);

  useEffect(() => {
    if (!isLiveBackendEnabled()) return;
    let active = true;
    restoreSession().then((restored) => {
      if (!active) return;
      if (restored) setS(restored);
      setCheckingSession(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return subscribeSessionExpired(() => {
      setS(null);
      setLoginNotice(t("Your session expired. Please sign in again."));
      navigate("/staff", { replace: true });
    });
  }, [navigate, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = Boolean(el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable));
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "Escape") setBellOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, []);

  // Redirect workers away from admin/provider routes to their dedicated dashboard
  useEffect(() => {
    if (session?.role === "worker" && !pathname.startsWith("/staff/worker")) {
      navigate("/staff/worker", { replace: true });
    }
  }, [session, pathname, navigate]);

  if (checkingSession) {
    return (
      <div className="grid min-h-screen place-items-center bg-panel p-6">
        <p className="text-sm text-muted">{t("Checking session...")}</p>
      </div>
    );
  }

  if (!session) {
    return (
      <StaffLogin
        notice={loginNotice}
        onLogin={(s) => {
          setSession(s);
          setS(s);
          setLoginNotice("");
          if (s.role === "worker") {
            navigate("/staff/worker", { replace: true });
          }
        }}
        onCitizenLogin={() => navigate("/citizen", { replace: true })}
      />
    );
  }

  const roleLabel =
    session.role === "admin"
      ? t("City administrator")
      : session.role === "provider"
        ? t("Service provider")
        : t("Field worker");

  const homePath = session.role === "worker" ? "/staff/worker" : "/staff";

  const signOut = async () => {
    await staffLogout();
    setS(null);
    setLoginNotice("");
    navigate("/staff");
  };

  const search = (e: FormEvent) => {
    e.preventDefault();
    if (session.role === "worker") return;
    navigate(q.trim() ? `/staff?q=${encodeURIComponent(q.trim())}` : "/staff");
  };

  const item = (active: boolean) =>
    `relative flex items-center gap-3 py-3 pl-5 pr-10 text-left text-sm font-semibold transition-colors ${
      active ? "nav-tab" : "mr-3 rounded-xl text-white/85 hover:bg-white/10 hover:text-white"
    }`;

  return (
    <div className="min-h-screen md:flex">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:font-semibold focus:shadow-lg"
      >
        {t("Skip to main content")}
      </a>

      {open && (
        <button
          type="button"
          aria-label={t("Close menu")}
          className="fixed inset-0 z-40 bg-ink/40 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={`w-64 shrink-0 flex-col bg-civic-dark text-white ${
          open
            ? "fixed inset-y-0 left-0 z-50 flex shadow-xl md:sticky md:top-0 md:h-screen md:shadow-none"
            : "hidden md:sticky md:top-0 md:flex md:h-screen"
        }`}
      >
        <Link to={homePath} className="flex h-20 items-center gap-3 px-6" aria-label={t("CivicShield staff portal home")}>
          <span className="grid h-10 w-10 place-items-center rounded-full bg-white">
            <Logo className="h-7 w-7" />
          </span>
          <span className="leading-tight">
            <span className="block text-lg font-bold tracking-tight">CivicShield</span>
            <span className="block text-xs text-white/70">{t("Staff portal")}</span>
          </span>
        </Link>

        <nav aria-label={t("Staff")} className="flex-1 overflow-y-auto pb-3 pl-3 pt-10">
          <p className="px-5 pb-2 text-xs font-semibold tracking-wider text-white/60">{t("MENU")}</p>
          <ul className="grid gap-1.5">
            {ITEMS.filter((i) => i.roles.includes(session.role)).map((i) => (
              <li key={i.to}>
                <NavLink
                  to={i.to}
                  end={i.to === "/staff" || i.to === "/staff/worker"}
                  className={({ isActive }) =>
                    item(
                      isActive ||
                        (i.to === "/staff" && pathname.startsWith("/staff/report/")) ||
                        (i.to === "/staff/provider/worker-reports" &&
                          pathname.startsWith("/staff/provider/worker-reports/")) ||
                        (i.to === "/staff/worker/tasks" && pathname.startsWith("/staff/worker/tasks/")) ||
                        (i.to === "/staff/worker/reports" && pathname.startsWith("/staff/worker/reports/")) ||
                        (i.to === "/staff/worker/submit-report" &&
                          pathname.startsWith("/staff/worker/submit-report/"))
                    )
                  }
                >
                  <Icon name={i.icon} className="h-5 w-5" />
                  {t(i.label)}
                  {(i.to === "/staff" || i.to === "/staff/worker") && attention.total > 0 && (
                    <span aria-hidden className="ml-auto rounded-full bg-alert px-2 py-0.5 text-xs font-bold text-white">
                      {attention.total}
                    </span>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>

          <p className="px-5 pb-2 pt-8 text-xs font-semibold tracking-wider text-white/60">{t("GENERAL")}</p>
          <ul className="grid gap-1.5">
            <li>
              <Link to="/" className={item(false)}>
                <Icon name="globe" className="h-5 w-5" />
                {t("Public website")}
              </Link>
            </li>
            <li>
              <button type="button" onClick={signOut} className={`${item(false)} w-[calc(100%-0.75rem)]`}>
                <Icon name="logout" className="h-5 w-5" />
                {t("Sign out")}
              </button>
            </li>
          </ul>
        </nav>

        <div className="m-4 rounded-2xl bg-white/10 p-5">
          <p className="font-semibold">{t("Citizen view")}</p>
          <p className="mt-1 text-sm text-white/75">
            {t("See how reviewed reports appear to the public, including hidden photos and locations.")}
          </p>
          <Link to="/issues" className="btn btn-sm mt-4 w-full bg-white text-civic-dark hover:bg-civic-soft">
            {t("Public issues page")}
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden bg-panel">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line/70 bg-panel/95 px-3 backdrop-blur-md sm:gap-3 sm:px-6 lg:px-8">
          <button
            type="button"
            className="btn btn-ghost btn-sm md:hidden"
            aria-expanded={open}
            aria-label={t("Open menu")}
            onClick={() => setOpen(true)}
          >
            <Icon name="menu" className="h-6 w-6" />
          </button>

          {session.role !== "worker" && (
            <form role="search" onSubmit={search} className="relative min-w-0 flex-1 sm:max-w-md">
              <label htmlFor="staff-search" className="sr-only">
                {t("Search reports")}
              </label>
              <Icon
                name="search"
                className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted"
              />
              <input
                ref={searchRef}
                id="staff-search"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("Search reports")}
                className="w-full rounded-full border border-line bg-surface py-2.5 pl-11 pr-12 text-sm shadow-sm focus:border-civic"
              />
              <kbd
                aria-hidden
                className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-paper px-2 py-0.5 text-xs text-muted sm:block"
              >
                /
              </kbd>
            </form>
          )}

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher />
            <ThemeToggle />
            <div ref={bellRef} className="relative">
              <button
                type="button"
                aria-label={
                  attention.total > 0
                    ? t("Notifications: {{count}} need your attention", { count: attention.total })
                    : t("Notifications")
                }
                aria-expanded={bellOpen}
                aria-controls="attention-panel"
                onClick={() => setBellOpen((o) => !o)}
                className="relative grid h-11 w-11 place-items-center rounded-full border border-line bg-surface text-ink shadow-sm hover:bg-civic-soft"
              >
                <Icon name="bell" className="h-5 w-5" />
                {attention.total > 0 && (
                  <span
                    aria-hidden
                    className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-alert px-1 text-xs font-bold text-white"
                  >
                    {attention.total}
                  </span>
                )}
              </button>
              {bellOpen && (
                <div
                  id="attention-panel"
                  role="region"
                  aria-label={t("Needs your attention")}
                  className="card absolute right-0 z-40 mt-2 w-72 rounded-2xl p-4 shadow-lg"
                >
                  <p className="font-semibold">{t("Needs your attention")}</p>
                  {attention.total === 0 && attention.overdue === 0 ? (
                    <p className="mt-2 text-sm text-muted">{t("Nothing needs your attention right now.")}</p>
                  ) : (
                    <ul className="mt-3 grid gap-1">
                      {attention.items
                        .filter((i) => i.count > 0)
                        .map((i) => (
                          <li key={i.label}>
                            <Link
                              to={i.to}
                              className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-paper"
                            >
                              <span>{t(i.label)}</span>
                              <span className="rounded-full bg-civic-soft px-2 py-0.5 text-xs font-bold text-civic-dark">
                                {i.count}
                              </span>
                            </Link>
                          </li>
                        ))}
                      {attention.overdue > 0 && (
                        <li>
                          <Link
                            to={homePath}
                            className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-paper"
                          >
                            <span>{t(session.role === "worker" ? "Overdue tasks" : "Open for too long")}</span>
                            <span className="rounded-full bg-alert-soft px-2 py-0.5 text-xs font-bold text-alert">
                              {attention.overdue}
                            </span>
                          </Link>
                        </li>
                      )}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <Link
              to={
                session.role === "admin"
                  ? "/staff/profile"
                  : session.role === "provider"
                    ? "/staff/provider/profile"
                    : "/staff/worker/profile"
              }
              aria-label={t("Profile")}
              className="flex items-center gap-3 rounded-full pr-1 transition-opacity hover:opacity-85"
            >
              <span className="relative grid h-10 w-10 place-items-center rounded-full bg-civic text-sm font-bold text-white shadow-sm">
                <span aria-hidden>{session.name.trim().charAt(0).toUpperCase()}</span>
                <span
                  aria-hidden
                  className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-panel"
                />
              </span>
              <span className="hidden text-left leading-tight lg:block">
                <span className="block text-sm font-semibold">{session.name}</span>
                {session.name !== roleLabel && <span className="block text-xs text-muted">{roleLabel}</span>}
              </span>
            </Link>
          </div>
        </header>

        <main id="main" tabIndex={-1} className={`flex-1 p-4 outline-none sm:p-6 lg:p-8 ${session.role === "worker" ? "pb-24 md:pb-8" : ""}`}>
          <Outlet />
        </main>

        {session.role === "worker" && (
          <nav
            aria-label="Mobile worker navigation"
            className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface/95 px-1 py-1.5 backdrop-blur md:hidden"
          >
            {[
              { to: "/staff/worker", label: "Home", icon: "briefcase" as const, end: true },
              { to: "/staff/worker/tasks", label: "Tasks", icon: "clipboard" as const },
              { to: "/staff/worker/map", label: "Map", icon: "pin" as const },
              { to: "/staff/worker/submit-report", label: "Report", icon: "camera" as const },
              { to: "/staff/worker/notifications", label: "Alerts", icon: "bell" as const },
            ].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-semibold ${
                    isActive ? "text-civic" : "text-muted"
                  }`
                }
              >
                <Icon name={item.icon} className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
