import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { getSession, isMockApi, listStaffNotifications, markStaffNotificationRead, setSession } from "../api/client";
import type { StaffNotification } from "../api/client";
import type { StaffSession } from "../types";
import { useAttention } from "../useAttention";
import { Icon, IconName, Logo } from "./icons";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { portalRoot, sessionPortal, type StaffPortal } from "../portalRoutes";

const ADMIN_ITEMS: { path: string; label: string; icon: IconName }[] = [
  { path: "dashboard", label: "Dashboard", icon: "chart" },
  { path: "reports", label: "All reports", icon: "clipboard" },
  { path: "organizations", label: "Organizations", icon: "building" },
  { path: "users", label: "Staff accounts", icon: "users" },
  { path: "announcements", label: "Public announcements", icon: "chat" },
  { path: "audit", label: "Audit logs", icon: "search" },
  { path: "feedback", label: "Citizen feedback", icon: "chat" },
];
const INSTITUTION_ITEMS: { path: string; label: string; icon: IconName }[] = [
  { path: "", label: "Institution dashboard", icon: "chart" },
  { path: "reports", label: "Assigned reports", icon: "clipboard" },
  { path: "account", label: "Profile and account", icon: "users" },
];

export default function StaffLayout({ portal }: { portal: StaffPortal }) {
  const { t } = useTranslation("staff");
  const [session, setS] = useState<StaffSession | null>(getSession());
  const [open, setOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notifications, setNotifications] = useState<StaffNotification[]>([]);
  const [notificationError, setNotificationError] = useState("");
  const [params] = useSearchParams();
  const qParam = params.get("q") ?? "";
  const [q, setQ] = useState(qParam);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = portalRoot(portal);
  const expectedRole = portal === "admin" ? "admin" : "provider";
  const searchRef = useRef<HTMLInputElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const attention = useAttention(session, pathname);
  const unreadNotifications = notifications.filter((item) => !item.readAt).length;
  const badgeCount = isMockApi ? attention.total : unreadNotifications;

  useEffect(() => { setOpen(false); setBellOpen(false); }, [pathname]);
  useEffect(() => { setQ(qParam); }, [qParam]);
  useEffect(() => {
    if (!session) return;
    let active = true;
    listStaffNotifications().then((items) => {
      if (active) {
        setNotifications(items);
        setNotificationError("");
      }
    }).catch(() => {
      if (active) setNotificationError("Notifications could not be loaded.");
    });
    return () => { active = false; };
  }, [session, pathname]);

  const markRead = async (id: number) => {
    try {
      await markStaffNotificationRead(id);
      setNotifications((items) => items.map((item) => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
    } catch {
      setNotificationError("This notification could not be marked as read.");
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = Boolean(t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable));
      if (e.key === "/" && !typing) { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === "Escape") setBellOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, []);

  if (!session) return <Navigate to="/staff" replace />;
  if (session.role !== expectedRole) return <Navigate to={portalRoot(sessionPortal(session))} replace />;

  const admin = portal === "admin";
  const roleLabel = admin ? t("City administrator") : t("Service provider");
  const signOut = () => { setSession(null); setS(null); navigate("/staff"); };
  const search = (e: FormEvent) => {
    e.preventDefault();
    navigate(q.trim() ? `${base}/reports?q=${encodeURIComponent(q.trim())}` : `${base}/reports`);
  };
  const items = (admin ? ADMIN_ITEMS : INSTITUTION_ITEMS).map((item) => ({
    ...item,
    to: item.path ? `${base}/${item.path}` : base,
  }));

  // Inactive items sit on the green sidebar. The active item becomes a tab that joins the page (see .nav-tab in index.css).
  const item = (active: boolean) =>
    `relative flex items-center gap-3 py-3 pl-5 pr-10 text-left text-sm font-semibold transition-colors ${
      active ? "nav-tab" : "mr-3 rounded-xl text-white/85 hover:bg-white/10 hover:text-white"
    }`;

  return (
    <div className="min-h-screen md:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:shadow-lg">
        {t("Skip to main content")}
      </a>

      {open && <button type="button" aria-label={t("Close menu")} className="fixed inset-0 z-40 bg-ink/40 md:hidden" onClick={() => setOpen(false)} />}

      <aside
        className={`w-64 shrink-0 flex-col bg-civic-dark text-white ${
          open ? "fixed inset-y-0 left-0 z-50 flex shadow-xl md:sticky md:top-0 md:h-screen md:shadow-none" : "hidden md:sticky md:top-0 md:flex md:h-screen"
        }`}
      >
        <Link to={base} className="flex h-20 items-center gap-3 px-6" aria-label={t("CivicShield staff portal home")}>
          <span className="grid h-10 w-10 place-items-center rounded-full bg-white"><Logo className="h-7 w-7" /></span>
          <span className="leading-tight">
            <span className="block text-lg font-bold tracking-tight">CivicShield</span>
            <span className="block text-xs text-white/70">{t("Staff portal")}</span>
          </span>
        </Link>

        <nav aria-label={t("Staff")} className="flex-1 overflow-y-auto pb-3 pl-3 pt-10">
          <p className="px-5 pb-2 text-xs font-semibold tracking-wider text-white/60">{t("MENU")}</p>
          <ul className="grid gap-1.5">
            {items.map((i) => (
              <li key={i.to}>
                <NavLink to={i.to} end={i.to === base || i.path === "reports"} className={({ isActive }) => item(isActive || (i.path === "reports" && pathname.includes("/reports/")))}>
                  <Icon name={i.icon} className="h-5 w-5" />
                  {t(i.label)}
                  {i.path === "reports" && attention.total > 0 && (
                    <span aria-hidden className="ml-auto rounded-full bg-alert px-2 py-0.5 text-xs font-bold text-white">{attention.total}</span>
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
          <p className="mt-1 text-sm text-white/75">{t("See how reviewed reports appear to the public, including hidden photos and locations.")}</p>
          <Link to="/issues" className="btn btn-sm mt-4 w-full bg-white text-civic-dark hover:bg-civic-soft">{t("Public issues page")}</Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col bg-panel">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 bg-panel/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <button type="button" className="btn btn-ghost btn-sm md:hidden" aria-expanded={open} aria-label={t("Open menu")} onClick={() => setOpen(true)}>
            <Icon name="menu" className="h-6 w-6" />
          </button>

          <form role="search" onSubmit={search} className="relative min-w-0 flex-1 sm:max-w-md">
            <label htmlFor="staff-search" className="sr-only">{t("Search reports")}</label>
            <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
            <input
              ref={searchRef}
              id="staff-search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("Search reports")}
              className="w-full rounded-full border border-line bg-white py-2.5 pl-11 pr-12 text-sm shadow-sm focus:border-civic"
            />
            <kbd aria-hidden className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-paper px-2 py-0.5 text-xs text-muted sm:block">/</kbd>
          </form>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher />
            <div ref={bellRef} className="relative">
              <button
                type="button"
                aria-label={badgeCount > 0 ? t("Notifications: {{count}} need your attention", { count: badgeCount }) : t("Notifications")}
                aria-expanded={bellOpen}
                aria-controls="attention-panel"
                onClick={() => setBellOpen((o) => !o)}
                className="relative grid h-11 w-11 place-items-center rounded-full border border-line bg-white text-ink shadow-sm hover:bg-civic-soft"
              >
                <Icon name="bell" className="h-5 w-5" />
                {badgeCount > 0 && <span aria-hidden className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-alert px-1 text-xs font-bold text-white">{badgeCount}</span>}
              </button>
              {bellOpen && (
                <div id="attention-panel" role="region" aria-label={t("Needs your attention")} className="card absolute right-0 z-40 mt-2 max-h-[70vh] w-80 overflow-y-auto rounded-2xl p-4 shadow-lg">
                  <p className="font-semibold">{t("Needs your attention")}</p>
                  {attention.error && <p role="alert" className="mt-2 text-sm text-alert">{t(attention.error)}</p>}
                  {!attention.error && attention.total === 0 && attention.overdue === 0 ? (
                    <p className="mt-2 text-sm text-muted">{t("Nothing needs your attention right now.")}</p>
                  ) : (
                    <ul className="mt-3 grid gap-1">
                      {attention.items.filter((i) => i.count > 0).map((i) => (
                        <li key={i.label}>
                          <Link to={i.to} className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-paper">
                            <span>{t(i.label)}</span>
                            <span className="rounded-full bg-civic-soft px-2 py-0.5 text-xs font-bold text-civic-dark">{i.count}</span>
                          </Link>
                        </li>
                      ))}
                      {attention.overdue > 0 && (
                        <li>
                          <Link to={`${base}/reports`} className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-paper">
                            <span>{t("Open for too long")}</span>
                            <span className="rounded-full bg-alert-soft px-2 py-0.5 text-xs font-bold text-alert">{attention.overdue}</span>
                          </Link>
                        </li>
                      )}
                    </ul>
                  )}
                  <div className="mt-4 border-t border-line pt-3">
                    <h3 className="text-sm font-semibold">{t("Recent notifications")}</h3>
                    {notificationError && <p role="alert" className="mt-2 text-sm text-alert">{t(notificationError)}</p>}
                    {!notificationError && notifications.length === 0 && <p className="mt-2 text-sm text-muted">{t("No recent notifications.")}</p>}
                    <ul className="mt-2 grid gap-2">
                      {notifications.map((notification) => (
                        <li key={notification.id} className="rounded-lg bg-paper p-3 text-sm">
                          {notification.reportId ? (
                            <Link to={`${base}/reports/${encodeURIComponent(notification.reportId)}`} onClick={() => { if (!notification.readAt) void markRead(notification.id); setBellOpen(false); }} className="font-medium hover:text-civic">
                              {notification.message}
                            </Link>
                          ) : <p>{notification.message}</p>}
                          <p className="mt-1 text-xs text-muted">{new Date(notification.createdAt).toLocaleString()}</p>
                          {!notification.readAt && <button type="button" onClick={() => void markRead(notification.id)} className="link mt-1 text-xs">{t("Mark as read")}</button>}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 pr-1">
              <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-civic text-sm font-bold text-white">
                {session.name.trim().charAt(0).toUpperCase()}
              </span>
              <span className="hidden text-left leading-tight lg:block">
                <span className="block text-sm font-semibold">{session.name}</span>
                {session.name !== roleLabel && <span className="block text-xs text-muted">{roleLabel}</span>}
              </span>
            </div>
          </div>
        </header>

        <main id="main" tabIndex={-1} className="flex-1 p-4 outline-none sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
