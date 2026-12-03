import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { isMockApi, staffLogin } from "../api/client";
import { Icon, Logo } from "../components/icons";
import { Alert } from "../components/ui";
import type { StaffSession } from "../types";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

const POINTS = [
  "Access the workspace assigned to your staff role",
  "Review reports and record progress according to your permissions",
  "Keep work updates traceable and accountable",
];

export default function StaffLogin({ onLogin }: { onLogin: (s: StaffSession) => void }) {
  const { t } = useTranslation("staff");
  usePageTitle(t("Staff sign in"));
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const s = await staffLogin(username, password);
      if (s) onLogin(s);
      else setError(t("Wrong username or password."));
    } catch (error) {
      setError(error instanceof Error ? error.message : t("Sign in failed. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-civic p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-white"><Logo className="h-8 w-8" /></span>
          <span className="text-xl font-bold tracking-tight">CivicShield</span>
        </div>
        <div>
          <h1 className="max-w-md text-4xl font-bold leading-tight tracking-tight">{t("Staff portal")}</h1>
          <p className="mt-4 max-w-md text-lg text-white/85">{t("For authorized CivicShield staff working on reports from the people of Dilla.")}</p>
          <ul className="mt-8 grid max-w-md gap-4">
            {POINTS.map((p) => (
              <li key={p} className="flex items-start gap-3">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/15"><Icon name="check" className="h-4 w-4" /></span>
                <span>{t(p)}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/70">{t("Dilla University final-year project prototype")}</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <Link to="/" className="link inline-flex items-center gap-1 text-sm">{t("Back to the public website")}</Link>
          <form onSubmit={submit} className="card mt-4 p-8">
            <h2 className="text-2xl font-bold tracking-tight">{t("Staff sign in")}</h2>
            <p className="mt-1 text-sm text-muted">{t("Use the account given to you by the city administration.")}</p>
            <label htmlFor="staff-username" className="mt-6 block text-sm font-semibold">{t("Username")}</label>
            <input id="staff-username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" className="input mt-1" />
            <label htmlFor="staff-password" className="mt-4 block text-sm font-semibold">{t("Password")}</label>
            <div className="relative mt-1">
              <input
                id="staff-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="input pr-20"
              />
              <button
                type="button"
                aria-controls="staff-password"
                aria-pressed={showPassword}
                onClick={() => setShowPassword((visible) => !visible)}
                className="absolute inset-y-1 right-1 rounded-md px-3 text-sm font-semibold text-civic-dark hover:bg-civic-soft"
              >
                {showPassword ? t("Hide password") : t("Show password")}
              </button>
            </div>
            {error && <div className="mt-4"><Alert tone="error" role="alert">{error}</Alert></div>}
            <button disabled={busy || !username || !password} className="btn btn-primary mt-6 w-full">{busy ? t("Signing in...") : t("Sign in")}</button>
          </form>
          {import.meta.env.DEV && isMockApi && (
            <p className="mt-4 rounded-lg bg-white p-3 text-xs text-muted">
              {t("Development accounts:")} <span className="font-mono">admin / admin12345</span>, {t("or")}{" "}
              <span className="font-mono">provider_water / provider12345</span> {t("(also provider_electric, provider_telecom, provider_roads).")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
