import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  changeOwnPassword,
  getSession,
  listProviderWorkers,
  listStaffReports,
  updateProviderProfile,
} from "../../api/client";
import { ThemeToggle } from "../../components/ThemeToggle";
import { Alert } from "../../components/ui";
import { usePageTitle } from "../../usePageTitle";
import { listOrgWorkerCompletionReports } from "../services/providerWorkflow";
import {
  loadProviderExtras,
  type ProviderAvailability,
  saveProviderExtras,
} from "../utils/providerStorage";

const AVAILABILITY_BADGE: Record<ProviderAvailability, { label: string; cls: string }> = {
  on_duty: { label: "On Duty", cls: "bg-civic-soft text-civic-dark" },
  reviewing: { label: "Reviewing Reports", cls: "bg-info-soft text-info" },
  in_field: { label: "In Field Audit", cls: "bg-signal-soft text-signal" },
  off_duty: { label: "Off Duty", cls: "bg-line text-muted" },
};

export function ProviderProfilePage() {
  usePageTitle("Provider profile");
  const [session, setLocalSession] = useState(getSession);

  const providerKey = session?.id || session?.username || session?.orgId || "provider";
  const initialExtras = loadProviderExtras(providerKey);

  const [name, setName] = useState(session?.name ?? "");
  const [phone, setPhone] = useState(session?.phone ?? "");
  const [email, setEmail] = useState(session?.email ?? "");
  const [emergencyContact, setEmergencyContact] = useState(
    session?.emergencyContact ?? initialExtras.emergencyContact
  );
  const [serviceZone, setServiceZone] = useState(initialExtras.serviceZone);
  const [availability, setAvailability] = useState<ProviderAvailability>(
    initialExtras.availability
  );
  const [workerReportAlerts, setWorkerReportAlerts] = useState(
    initialExtras.preferences.workerReportAlerts
  );
  const [overdueTaskAlerts, setOverdueTaskAlerts] = useState(
    initialExtras.preferences.overdueTaskAlerts
  );
  const [adminReturnAlerts, setAdminReturnAlerts] = useState(
    initialExtras.preferences.adminReturnAlerts
  );

  const [counts, setCounts] = useState({ workers: 0, citizenReports: 0, workerReports: 0 });
  const [profileFeedback, setProfileFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwFeedback, setPwFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!session || session.role !== "provider") return;
    Promise.all([
      listProviderWorkers(session, { status: "all" }),
      listStaffReports(session),
      listOrgWorkerCompletionReports(session),
    ]).then(([w, r, wr]) => {
      setCounts({ workers: w.length, citizenReports: r.length, workerReports: wr.length });
    });
  }, [session]);

  if (!session || session.role !== "provider") {
    return (
      <div className="card p-6">
        <Alert tone="error" role="alert">
          This page is only for service providers.{" "}
          <Link className="link" to="/staff">
            Back to staff home
          </Link>
        </Alert>
      </div>
    );
  }

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);
    const res = await updateProviderProfile(session, {
      name,
      phone,
      email,
      emergencyContact,
    });
    if (typeof res === "string") {
      setProfileFeedback({ tone: "error", text: res });
      return;
    }

    saveProviderExtras(providerKey, {
      availability,
      emergencyContact: emergencyContact.trim(),
      serviceZone: serviceZone.trim() || initialExtras.serviceZone,
      shiftHours: initialExtras.shiftHours,
      preferences: {
        workerReportAlerts,
        overdueTaskAlerts,
        adminReturnAlerts,
      },
    });
    setLocalSession(getSession());
    setProfileFeedback({ tone: "success", text: "Provider profile and preferences saved." });
  };

  const handleAvailabilitySwitch = (next: ProviderAvailability) => {
    setAvailability(next);
    saveProviderExtras(providerKey, {
      availability: next,
      emergencyContact: emergencyContact.trim(),
      serviceZone: serviceZone.trim() || initialExtras.serviceZone,
      shiftHours: initialExtras.shiftHours,
      preferences: {
        workerReportAlerts,
        overdueTaskAlerts,
        adminReturnAlerts,
      },
    });
  };

  const handlePasswordSave = async (e: FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);
    if (newPw !== confirmPw) {
      setPwFeedback({ tone: "error", text: "New password and confirmation do not match." });
      return;
    }
    const res = await changeOwnPassword(session, currentPw, newPw);
    if (!res.ok) {
      setPwFeedback({ tone: "error", text: res.error });
      return;
    }
    setLocalSession(res.session);
    setCurrentPw("");
    setNewPw("");
    setConfirmPw("");
    setPwFeedback({ tone: "success", text: "Password updated successfully." });
  };

  const badge = AVAILABILITY_BADGE[availability];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-civic text-xl font-bold text-white">
              {session.name
                .split(" ")
                .map((p) => p.charAt(0))
                .slice(0, 2)
                .join("")}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-ink">{session.name}</h1>
                <span className={`pill ${badge.cls}`}>{badge.label}</span>
              </div>
              <p className="mt-0.5 text-sm text-muted">
                {session.position || "Service Provider Manager"} ·{" "}
                {session.organizationName || session.orgId}
              </p>
              <p className="mt-0.5 font-mono text-xs text-muted">
                @{session.username} · {serviceZone}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["on_duty", "On Duty"],
                ["reviewing", "Reviewing"],
                ["in_field", "In Field"],
                ["off_duty", "Off Duty"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => handleAvailabilitySwitch(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  availability === key
                    ? "bg-civic text-white"
                    : "border border-line bg-paper text-ink hover:bg-civic-soft"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-line pt-5 text-sm sm:grid-cols-3">
          <div className="rounded-xl bg-paper p-3.5">
            <dt className="text-xs font-semibold text-muted">Citizen Reports</dt>
            <dd className="mt-1 text-xl font-bold text-ink">{counts.citizenReports}</dd>
          </div>
          <div className="rounded-xl bg-paper p-3.5">
            <dt className="text-xs font-semibold text-muted">Organization Workers</dt>
            <dd className="mt-1 text-xl font-bold text-civic">{counts.workers}</dd>
          </div>
          <div className="rounded-xl bg-paper p-3.5">
            <dt className="text-xs font-semibold text-muted">Worker Reports</dt>
            <dd className="mt-1 text-xl font-bold text-ink">{counts.workerReports}</dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleProfileSave} className="card space-y-4 rounded-2xl p-6 lg:col-span-7">
          <h2 className="text-lg font-bold text-ink">Contact Details & Preferences</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pp-name" className="block text-sm font-semibold">
                Display Name
              </label>
              <input
                id="pp-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
            <div>
              <label htmlFor="pp-phone" className="block text-sm font-semibold">
                Phone Number
              </label>
              <input
                id="pp-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pp-email" className="block text-sm font-semibold">
                Email Address
              </label>
              <input
                id="pp-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
            <div>
              <label htmlFor="pp-zone" className="block text-sm font-semibold">
                Service Coverage Zone
              </label>
              <input
                id="pp-zone"
                value={serviceZone}
                onChange={(e) => setServiceZone(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="pp-emergency" className="block text-sm font-semibold">
              Dispatch / Emergency Contact
            </label>
            <input
              id="pp-emergency"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              className="input mt-1 text-sm"
            />
          </div>

          <div className="space-y-2.5 border-t border-line pt-4">
            <h3 className="text-sm font-bold text-ink">Notification Preferences</h3>
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={workerReportAlerts}
                onChange={(e) => setWorkerReportAlerts(e.target.checked)}
                className="h-4 w-4 rounded border-line text-civic focus:ring-civic"
              />
              <span>Alert when a field worker submits a completion report</span>
            </label>
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={overdueTaskAlerts}
                onChange={(e) => setOverdueTaskAlerts(e.target.checked)}
                className="h-4 w-4 rounded border-line text-civic focus:ring-civic"
              />
              <span>Highlight overdue tasks across organization workers</span>
            </label>
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={adminReturnAlerts}
                onChange={(e) => setAdminReturnAlerts(e.target.checked)}
                className="h-4 w-4 rounded border-line text-civic focus:ring-civic"
              />
              <span>Notify immediately when the administrator returns a report</span>
            </label>
          </div>

          {profileFeedback && (
            <Alert
              tone={profileFeedback.tone}
              role={profileFeedback.tone === "error" ? "alert" : "status"}
            >
              {profileFeedback.text}
            </Alert>
          )}

          <button type="submit" className="btn btn-primary btn-sm">
            Save Profile Changes
          </button>
        </form>

        <div className="space-y-6 lg:col-span-5">
          <section className="card rounded-2xl p-6">
            <h2 className="text-lg font-bold text-ink">Display Theme</h2>
            <p className="mt-1 text-sm text-muted">
              Switch between Light Mode and Dark Mode across the Service Provider portal.
            </p>
            <div className="mt-4 flex items-center gap-3">
              <ThemeToggle />
              <span className="text-sm font-medium text-muted">Toggle Light / Dark theme</span>
            </div>
          </section>

          <form onSubmit={handlePasswordSave} className="card space-y-3 rounded-2xl p-6">
            <h2 className="text-lg font-bold text-ink">Update Password</h2>
            <div>
              <label htmlFor="pp-cur-pw" className="block text-xs font-semibold">
                Current Password
              </label>
              <input
                id="pp-cur-pw"
                type="password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
            <div>
              <label htmlFor="pp-new-pw" className="block text-xs font-semibold">
                New Password (min 8 chars)
              </label>
              <input
                id="pp-new-pw"
                type="password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
            <div>
              <label htmlFor="pp-confirm-pw" className="block text-xs font-semibold">
                Confirm New Password
              </label>
              <input
                id="pp-confirm-pw"
                type="password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
            {pwFeedback && (
              <Alert
                tone={pwFeedback.tone}
                role={pwFeedback.tone === "error" ? "alert" : "status"}
              >
                {pwFeedback.text}
              </Alert>
            )}
            <button type="submit" className="btn btn-secondary btn-sm w-full">
              Change Password
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
