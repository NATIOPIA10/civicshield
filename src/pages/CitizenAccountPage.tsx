import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import {
  citizenLogout,
  getCitizenSession,
  listCitizenSavedReports,
} from "../api/client";
import { Icon } from "../components/icons";
import { Alert, PageHeader } from "../components/ui";
import { CATEGORIES } from "../types";
import { usePageTitle } from "../usePageTitle";

export default function CitizenAccountPage() {
  const { t } = useTranslation("public");
  usePageTitle(t("Citizen account"));
  const navigate = useNavigate();
  const [citizen, setCitizen] = useState(getCitizenSession);
  const savedReports = citizen ? listCitizenSavedReports(citizen.id) : [];

  const handleSignOut = () => {
    citizenLogout();
    setCitizen(null);
    navigate("/");
  };

  if (!citizen) {
    return (
      <div className="mx-auto max-w-3xl animate-enter space-y-6">
        <PageHeader
          title={t("Citizen Portal (Optional Account)")}
          subtitle={t("You never need an account to report an issue or track progress in Dilla City.")}
        />
        <div className="card rounded-2xl p-6 sm:p-8">
          <Alert tone="info" role="status">
            {t("Signing in or creating an optional citizen account only saves your Report IDs locally for quick access. You can always report or track without an account.")}
          </Alert>
          <div className="mt-6 grid gap-3 sm:flex sm:flex-wrap">
            <Link to="/report" className="btn btn-primary">
              {t("Report an issue")}
            </Link>
            <Link to="/track" className="btn btn-secondary">
              {t("Track a report")}
            </Link>
            <Link to="/staff?mode=signup" className="btn btn-ghost">
              {t("Sign in / Sign up")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl animate-enter space-y-6">
      <PageHeader
        title={`${t("Welcome")}, ${citizen.name}`}
        subtitle={t("Optional citizen account — your submitted Report IDs and tracking codes are saved here for convenience.")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/report" className="btn btn-primary btn-sm">
              <Icon name="plus" className="h-4 w-4" />
              {t("Report an issue")}
            </Link>
            <button type="button" onClick={handleSignOut} className="btn btn-secondary btn-sm">
              <Icon name="logout" className="h-4 w-4" />
              {t("Sign out")}
            </button>
          </div>
        }
      />

      <section className="card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-civic text-lg font-bold text-white">
              {citizen.name
                .split(" ")
                .map((p) => p.charAt(0))
                .slice(0, 2)
                .join("")}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-ink">{citizen.name}</h2>
                <span className="pill bg-civic-soft text-civic-dark">{t("Citizen account")}</span>
              </div>
              <p className="font-mono text-xs text-muted">
                @{citizen.username}
                {citizen.kebele ? ` · ${citizen.kebele}` : ""}
              </p>
              {(citizen.phone || citizen.email) && (
                <p className="mt-0.5 text-xs text-muted">
                  {[citizen.phone, citizen.email].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
          </div>
          <span className="pill bg-paper text-ink">
            {t("{{count}} saved reports", { count: savedReports.length })}
          </span>
        </div>
      </section>

      <section className="card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-ink">{t("My saved reports")}</h2>
            <p className="text-xs text-muted">
              {t("Reports submitted while signed in appear here with your Report ID and tracking code.")}
            </p>
          </div>
          <Link to="/track" className="link text-xs font-semibold">
            {t("Track a report")}
          </Link>
        </div>

        {savedReports.length === 0 ? (
          <div className="mt-4 rounded-xl border border-line bg-paper p-6 text-center text-sm text-muted">
            {t("No saved reports yet.")}{" "}
            <Link to="/report" className="link font-semibold">
              {t("Report an issue")}
            </Link>
          </div>
        ) : (
          <ul className="mt-4 grid gap-3">
            {savedReports.map((item) => {
              const catLabel =
                CATEGORIES.find((c) => c.id === item.category)?.label ?? item.category;
              return (
                <li
                  key={item.reportId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper p-4"
                >
                  <div>
                    <p className="font-mono text-sm font-bold text-civic">{item.reportId}</p>
                    <p className="mt-0.5 text-sm font-semibold text-ink">
                      {t(catLabel)} · {item.area}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {t("Tracking code")}: <span className="font-mono font-semibold text-ink">{item.trackingCode}</span> ·{" "}
                      {new Date(item.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <Link
                    to={`/track?id=${encodeURIComponent(item.reportId)}`}
                    className="btn btn-secondary btn-sm"
                  >
                    {t("Track report")}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
