import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import {
  clearRememberedUsername,
  getRememberedUsername,
  isLiveBackendEnabled,
  requestPasswordReset,
  staffLoginDetailed,
} from "../api/client";
import { Icon, Logo } from "../components/icons";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { ThemeToggle } from "../components/ThemeToggle";
import { Alert } from "../components/ui";
import type { StaffSession } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

const POINTS = [
  "Review new reports and assign the right institution",
  "Follow every report from submission to closing",
  "Close an issue only after the evidence is checked",
];

export default function StaffLogin({
  onLogin,
  notice = "",
}: {
  onLogin: (s: StaffSession) => void;
  notice?: string;
}) {
  const { t } = useTranslation("staff");
  usePageTitle(t("Staff sign in"));
  const [username, setUsername] = useState(() => getRememberedUsername());
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => Boolean(getRememberedUsername()));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Forgot password / admin-assisted reset state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState("");
  const [resetReason, setResetReason] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMessage, setResetMessage] = useState("");
  const [resetError, setResetError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      setError(t("Enter your username or email."));
      return;
    }
    if (!password) {
      setError(t("Enter your password."));
      return;
    }
    setBusy(true);
    setError("");
    const res = await staffLoginDetailed(username, password, rememberMe);
    setBusy(false);
    if (res.session) {
      onLogin(res.session);
    } else {
      setError(t(res.error || "Wrong username or password."));
    }
  };

  const submitResetRequest = async (e: FormEvent) => {
    e.preventDefault();
    setResetError("");
    setResetMessage("");
    if (!resetIdentifier.trim()) {
      setResetError(t("Enter your username or email."));
      return;
    }
    setResetBusy(true);
    const res = await requestPasswordReset(resetIdentifier, resetReason);
    setResetBusy(false);
    if (res.ok) {
      setResetMessage(t(res.message));
      setResetReason("");
    } else {
      setResetError(t(res.message));
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="card-dark hidden flex-col justify-between p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-white shadow-sm">
            <Logo className="h-8 w-8" />
          </span>
          <span className="text-xl font-bold tracking-tight">CivicShield</span>
        </div>
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white/90">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
            Unified Operations Portal
          </span>
          <h1 className="mt-4 max-w-md text-4xl font-bold leading-tight tracking-tight">{t("Staff portal")}</h1>
          <p className="mt-4 max-w-md text-lg text-white/85">
            {t("For city administrators and service-provider teams working on reports from the people of Dilla.")}
          </p>
          <div className="mt-6 grid max-w-md grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
              <p className="font-bold">Admin</p>
              <p className="mt-0.5 text-white/75">Oversight &amp; review</p>
            </div>
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
              <p className="font-bold">Provider</p>
              <p className="mt-0.5 text-white/75">Shifts &amp; dispatch</p>
            </div>
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
              <p className="font-bold">Worker</p>
              <p className="mt-0.5 text-white/75">Map &amp; field work</p>
            </div>
          </div>
          <ul className="mt-6 grid max-w-md gap-3.5">
            {POINTS.map((p) => (
              <li key={p} className="flex items-start gap-3">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/15">
                  <Icon name="check" className="h-4 w-4" />
                </span>
                <span>{t(p)}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/70">{t("Dilla University final-year project prototype")}</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="flex items-center justify-between gap-3">
            <Link to="/" className="link inline-flex items-center gap-1 text-sm">
              {t("Back to the public website")}
            </Link>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <LanguageSwitcher />
            </div>
          </div>

          {notice && (
            <div className="mt-4">
              <Alert tone="info" role="status">
                {notice}
              </Alert>
            </div>
          )}

          {!forgotOpen ? (
            <form onSubmit={submit} noValidate className="card animate-enter mt-4 p-8 shadow-md">
              <h2 className="text-2xl font-bold tracking-tight">{t("Staff sign in")}</h2>
              <p className="mt-1 text-sm text-muted">
                {t("Use the account given to you by the city administration.")}
              </p>

              <label htmlFor="u" className="mt-6 block text-sm font-semibold">
                {t("Username or email")}
              </label>
              <input
                id="u"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                placeholder={t("e.g. admin or name@organization.gov")}
                className="input mt-1"
              />

              <label htmlFor="p" className="mt-4 block text-sm font-semibold">
                {t("Password")}
              </label>
              <div className="relative mt-1">
                <input
                  id="p"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="input pr-12"
                />
                <button
                  type="button"
                  aria-label={t(showPassword ? "Hide password" : "Show password")}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
                >
                  <Icon name={showPassword ? "eyeOff" : "eye"} className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                <label htmlFor="remember-me" className="inline-flex cursor-pointer items-center gap-2 text-muted">
                  <input
                    id="remember-me"
                    name="rememberMe"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setRememberMe(next);
                      if (!next) clearRememberedUsername();
                    }}
                    className="h-4 w-4 rounded border-line text-civic focus:ring-civic"
                  />
                  <span>{t("Remember me")}</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotOpen(true);
                    setResetIdentifier(username);
                    setResetMessage("");
                    setResetError("");
                  }}
                  className="link text-sm"
                >
                  {t("Forgot password?")}
                </button>
              </div>

              {error && (
                <div className="mt-4">
                  <Alert tone="error" role="alert">
                    {error}
                  </Alert>
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !username.trim() || !password}
                className="btn btn-primary mt-6 w-full"
              >
                {busy && (
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
                  />
                )}
                {busy ? t("Signing in...") : t("Sign in")}
              </button>
            </form>
          ) : (
            <form onSubmit={submitResetRequest} noValidate className="card mt-4 p-8">
              <h2 className="text-xl font-bold tracking-tight">{t("Administrator-assisted password reset")}</h2>
              <p className="mt-1 text-sm text-muted">
                {t("Staff accounts are managed by city administrators and service providers. Submit your username or email to request a password reset.")}
              </p>

              <label htmlFor="reset-id" className="mt-5 block text-sm font-semibold">
                {t("Username or email")}
              </label>
              <input
                id="reset-id"
                value={resetIdentifier}
                onChange={(e) => setResetIdentifier(e.target.value)}
                className="input mt-1"
              />

              <label htmlFor="reset-reason" className="mt-4 block text-sm font-semibold">
                {t("Note for administrator (optional)")}
              </label>
              <textarea
                id="reset-reason"
                rows={2}
                value={resetReason}
                onChange={(e) => setResetReason(e.target.value)}
                placeholder={t("e.g. Forgot temporary password")}
                className="input mt-1"
              />

              {resetError && (
                <div className="mt-4">
                  <Alert tone="error" role="alert">
                    {resetError}
                  </Alert>
                </div>
              )}
              {resetMessage && (
                <div className="mt-4">
                  <Alert tone="success" role="status">
                    {resetMessage}
                  </Alert>
                </div>
              )}

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="btn btn-ghost flex-1"
                >
                  {t("Back to sign in")}
                </button>
                <button type="submit" disabled={resetBusy} className="btn btn-primary flex-1">
                  {resetBusy ? t("Sending...") : t("Request reset")}
                </button>
              </div>
            </form>
          )}

          {!isLiveBackendEnabled() && (
            <p className="mt-4 rounded-lg bg-surface p-3 text-xs text-muted">
              {t("Local prototype mode (mock browser storage — not production-ready).")}{" "}
              {t("Development accounts:")} <span className="font-mono">admin / admin12345</span>, {t("or")}{" "}
              <span className="font-mono">provider_water / provider12345</span>{" "}
              {t("(also provider_electric, provider_telecom, provider_roads).")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
