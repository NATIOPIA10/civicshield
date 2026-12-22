import { FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  citizenLogin,
  getRememberedUsername,
  registerCitizen,
  requestPasswordReset,
  staffLoginDetailed,
} from "../api/client";
import { Icon, Logo } from "../components/icons";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { ThemeToggle } from "../components/ThemeToggle";
import { Alert } from "../components/ui";
import type { CitizenAccount, StaffSession } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

export default function StaffLogin({
  onLogin,
  onCitizenLogin,
  notice = "",
}: {
  onLogin: (s: StaffSession) => void;
  onCitizenLogin?: (c: CitizenAccount) => void;
  notice?: string;
}) {
  const { t } = useTranslation("staff");
  usePageTitle(t("Staff sign in"));
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [authMode, setAuthMode] = useState<"signin" | "signup">(() =>
    searchParams.get("mode") === "signup" ? "signup" : "signin"
  );

  const [username, setUsername] = useState(() => getRememberedUsername());
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => Boolean(getRememberedUsername()));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Optional Citizen Sign Up state (strictly for citizens only)
  const [citName, setCitName] = useState("");
  const [citUsername, setCitUsername] = useState("");
  const [citPhone, setCitPhone] = useState("");
  const [citEmail, setCitEmail] = useState("");
  const [citKebele, setCitKebele] = useState("");
  const [citPw, setCitPw] = useState("");
  const [citConfirmPw, setCitConfirmPw] = useState("");
  const [showCitPassword, setShowCitPassword] = useState(false);
  const [signupError, setSignupError] = useState("");
  const [signupBusy, setSignupBusy] = useState(false);

  // Forgot password / admin-assisted reset state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState("");
  const [resetReason, setResetReason] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMessage, setResetMessage] = useState("");
  const [resetError, setResetError] = useState("");

  const switchMode = (next: "signin" | "signup") => {
    setAuthMode(next);
    setForgotOpen(false);
    setError("");
    setSignupError("");
    if (next === "signup") setSearchParams({ mode: "signup" });
    else setSearchParams({});
  };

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
    if (res.session) {
      setBusy(false);
      onLogin(res.session);
      return;
    }

    const citRes = await citizenLogin(username, password);
    setBusy(false);
    if (citRes.citizen) {
      if (onCitizenLogin) onCitizenLogin(citRes.citizen);
      else navigate("/citizen", { replace: true });
      return;
    }

    setError(t(res.error || "Wrong username or password."));
  };

  const submitSignup = async (e: FormEvent) => {
    e.preventDefault();
    setSignupError("");
    if (citPw !== citConfirmPw) {
      setSignupError(t("Password and confirmation do not match."));
      return;
    }
    setSignupBusy(true);
    const res = await registerCitizen({
      name: citName,
      username: citUsername,
      phone: citPhone,
      email: citEmail,
      kebele: citKebele,
      password: citPw,
    });
    setSignupBusy(false);
    if (res.error || !res.citizen) {
      setSignupError(t(res.error ?? "Could not create citizen account."));
      return;
    }
    if (onCitizenLogin) onCitizenLogin(res.citizen);
    else navigate("/citizen", { replace: true });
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
    <div className="grid min-h-screen w-full overflow-x-hidden bg-surface lg:grid-cols-2">
      {/* Left Full-Height Visual Showcase */}
      <div className="relative flex min-h-44 flex-col justify-between overflow-hidden bg-[#07362b] p-6 text-white sm:min-h-56 sm:p-8 lg:min-h-screen lg:p-12">
        <img
          src="/images/dilla-city-1.jpg"
          alt="Dilla City"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#04211a]/95 via-[#07362b]/55 to-[#07362b]/40"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <Link to="/" className="inline-flex items-center gap-3 text-white hover:opacity-90">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white p-1 shadow-lg ring-1 ring-white/30">
              <Logo className="h-9 w-9" />
            </span>
            <span>
              <span className="block text-xl font-bold tracking-tight drop-shadow-sm">CivicShield</span>
              <span className="block text-xs font-medium text-emerald-200/90">{t("Dilla City")}</span>
            </span>
          </Link>
        </div>

        <div className="relative z-10 hidden max-w-lg lg:block">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-200/90">
            {t("Dilla City")}
          </p>
          <h1 className="mt-3 text-4xl font-bold leading-[1.12] tracking-tight text-white drop-shadow-sm xl:text-5xl">
            {t("Dilla City Public Services")}
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-white/85">
            {t("One traceable record for every public-service problem in Dilla City.")}
          </p>
          <div className="mt-6 grid max-w-md grid-cols-3 gap-3">
            <div className="overflow-hidden rounded-xl border border-white/20 bg-black/20 shadow-md">
              <img src="/images/dilla-corridor-5.jpg" alt="MESOB Center" className="h-20 w-full object-cover" />
            </div>
            <div className="overflow-hidden rounded-xl border border-white/20 bg-black/20 shadow-md">
              <img src="/images/dilla-corridor-16.jpg" alt="Dilla Corridor Plaza" className="h-20 w-full object-cover" />
            </div>
            <div className="overflow-hidden rounded-xl border border-white/20 bg-black/20 shadow-md">
              <img src="/images/dilla-corridor-8.jpg" alt="Dilla Parks & Utilities" className="h-20 w-full object-cover" />
            </div>
          </div>
        </div>
      </div>

      {/* Right Full-Height Interactive Form Canvas */}
      <div className="flex min-h-full flex-col justify-between bg-surface px-5 py-6 sm:px-10 sm:py-8 lg:px-14 lg:py-10">
        <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3.5 py-1.5 text-xs font-semibold text-civic transition-colors hover:border-civic hover:bg-civic-soft"
          >
            <Icon name="arrow" className="h-3.5 w-3.5 rotate-180" />
            {t("Back to the public website")}
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguageSwitcher />
          </div>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-6 sm:py-8">
          {notice && (
            <div className="mb-5">
              <Alert tone="info" role="status">
                {notice}
              </Alert>
            </div>
          )}

          <div className="animate-enter">
            {!forgotOpen ? (
              <>
                <div
                  className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-line bg-paper p-1"
                  role="tablist"
                  aria-label={t("Account mode")}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === "signin"}
                    onClick={() => switchMode("signin")}
                    className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all sm:text-sm ${
                      authMode === "signin"
                        ? "bg-civic text-white shadow-sm"
                        : "text-muted hover:bg-surface hover:text-ink"
                    }`}
                  >
                    <Icon name="user" className="h-4 w-4" />
                    {t("Sign in")}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === "signup"}
                    onClick={() => switchMode("signup")}
                    className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all sm:text-sm ${
                      authMode === "signup"
                        ? "bg-civic text-white shadow-sm"
                        : "text-muted hover:bg-surface hover:text-ink"
                    }`}
                  >
                    <Icon name="plus" className="h-4 w-4" />
                    {t("Sign up")}
                  </button>
                </div>

                {authMode === "signin" ? (
                  <form onSubmit={submit} noValidate>
                    <h2 className="text-2xl font-bold tracking-tight text-ink">{t("Staff sign in")}</h2>
                    <p className="mt-1 text-sm text-muted">
                      {t("Use the account given to you by the city administration.")}
                    </p>

                    <label htmlFor="u" className="mt-6 block text-xs font-semibold uppercase tracking-wide text-muted">
                      {t("Username or email")}
                    </label>
                    <div className="relative mt-1.5">
                      <Icon
                        name="user"
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                      />
                      <input
                        id="u"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        autoComplete="username"
                        placeholder={t("e.g. admin or name@organization.gov")}
                        className="input pl-10"
                      />
                    </div>

                    <label htmlFor="p" className="mt-4 block text-xs font-semibold uppercase tracking-wide text-muted">
                      {t("Password")}
                    </label>
                    <div className="relative mt-1.5">
                      <Icon
                        name="key"
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                      />
                      <input
                        id="p"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        className="input pl-10 pr-12"
                      />
                      <button
                        type="button"
                        aria-label={t(showPassword ? "Hide password" : "Show password")}
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted transition-colors hover:bg-paper hover:text-ink"
                      >
                        <Icon name={showPassword ? "eyeOff" : "eye"} className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-muted">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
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
                        className="link text-xs font-semibold sm:text-sm"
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
                      className="btn btn-primary mt-6 w-full shadow-md"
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
                  <form onSubmit={submitSignup} noValidate className="space-y-3.5">
                    <div>
                      <h2 className="text-2xl font-bold tracking-tight text-ink">{t("Sign up")}</h2>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        {t("Sign up is strictly for citizens and is completely optional. Administrators, service providers, and field workers receive accounts from their administration and cannot sign up publicly.")}
                      </p>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="cit-name" className="block text-xs font-semibold text-ink">
                          {t("Full name")}
                        </label>
                        <input
                          id="cit-name"
                          value={citName}
                          onChange={(e) => setCitName(e.target.value)}
                          placeholder="e.g. Selam Tadesse"
                          className="input mt-1 text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="cit-username" className="block text-xs font-semibold text-ink">
                          {t("Username")}
                        </label>
                        <input
                          id="cit-username"
                          value={citUsername}
                          onChange={(e) => setCitUsername(e.target.value)}
                          placeholder="e.g. selam_dilla"
                          className="input mt-1 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="cit-phone" className="block text-xs font-semibold text-ink">
                          {t("Phone (optional)")}
                        </label>
                        <input
                          id="cit-phone"
                          value={citPhone}
                          onChange={(e) => setCitPhone(e.target.value)}
                          placeholder="+251 9..."
                          className="input mt-1 text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="cit-kebele" className="block text-xs font-semibold text-ink">
                          {t("Kebele (optional)")}
                        </label>
                        <input
                          id="cit-kebele"
                          value={citKebele}
                          onChange={(e) => setCitKebele(e.target.value)}
                          placeholder="e.g. Kebele 02"
                          className="input mt-1 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="cit-email" className="block text-xs font-semibold text-ink">
                        {t("Email (optional)")}
                      </label>
                      <input
                        id="cit-email"
                        type="email"
                        value={citEmail}
                        onChange={(e) => setCitEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="input mt-1 text-sm"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="cit-pw" className="block text-xs font-semibold text-ink">
                          {t("Password (min 6 chars)")}
                        </label>
                        <div className="relative mt-1">
                          <input
                            id="cit-pw"
                            type={showCitPassword ? "text" : "password"}
                            value={citPw}
                            onChange={(e) => setCitPw(e.target.value)}
                            className="input pr-10 text-sm"
                          />
                          <button
                            type="button"
                            aria-label={t(showCitPassword ? "Hide password" : "Show password")}
                            onClick={() => setShowCitPassword((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
                          >
                            <Icon name={showCitPassword ? "eyeOff" : "eye"} className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <div>
                        <label htmlFor="cit-confirm-pw" className="block text-xs font-semibold text-ink">
                          {t("Confirm password")}
                        </label>
                        <input
                          id="cit-confirm-pw"
                          type={showCitPassword ? "text" : "password"}
                          value={citConfirmPw}
                          onChange={(e) => setCitConfirmPw(e.target.value)}
                          className="input mt-1 text-sm"
                        />
                      </div>
                    </div>

                    {signupError && (
                      <Alert tone="error" role="alert">
                        {signupError}
                      </Alert>
                    )}

                    <button type="submit" disabled={signupBusy} className="btn btn-primary mt-2 w-full shadow-md">
                      {signupBusy ? t("Creating account...") : t("Sign up")}
                    </button>
                  </form>
                )}

                <div className="mt-6 rounded-xl border border-civic/20 bg-civic-soft/50 p-4">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-civic text-white">
                      <Icon name="checkCircle" className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-ink">
                        {t("No account needed for citizens")}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {t("You can report a problem and track your report anytime without signing in or signing up.")}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Link to="/report" className="btn btn-secondary btn-sm bg-surface">
                      {t("Report an issue")}
                    </Link>
                    <Link to="/track" className="btn btn-ghost btn-sm border border-line bg-surface">
                      {t("Track a report")}
                    </Link>
                  </div>
                </div>
              </>
          ) : (
            <form onSubmit={submitResetRequest} noValidate>
                <h2 className="text-xl font-bold tracking-tight text-ink">{t("Administrator-assisted password reset")}</h2>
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
          </div>
        </div>

        <div aria-hidden="true" className="h-2" />
      </div>
    </div>
  );
}
