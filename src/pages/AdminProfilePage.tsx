import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  changeOwnPassword,
  getSession,
  listAllReportsForDashboard,
  listOrganizations,
  listStaffUsers,
  updateAdminProfile,
} from "../api/client";
import { Icon } from "../components/icons";
import { ThemeToggle } from "../components/ThemeToggle";
import { Alert, PageHeader } from "../components/ui";
import { usePageTitle } from "../usePageTitle";

interface AdminProfileExtras {
  department: string;
  emergencyContact: string;
  preferences: {
    incomingAlerts: boolean;
    resolutionAlerts: boolean;
    overdueEscalationAlerts: boolean;
  };
}

const DEFAULT_EXTRAS: AdminProfileExtras = {
  department: "Dilla City Administration · Central Oversight Office",
  emergencyContact: "",
  preferences: {
    incomingAlerts: true,
    resolutionAlerts: true,
    overdueEscalationAlerts: true,
  },
};

function extrasKey(key: string) {
  return `civicshield:admin_profile:${key}`;
}

function loadAdminExtras(key: string): AdminProfileExtras {
  try {
    const raw = localStorage.getItem(extrasKey(key));
    if (!raw) return DEFAULT_EXTRAS;
    const parsed = JSON.parse(raw) as Partial<AdminProfileExtras>;
    return {
      department: parsed.department || DEFAULT_EXTRAS.department,
      emergencyContact: parsed.emergencyContact ?? "",
      preferences: {
        incomingAlerts: parsed.preferences?.incomingAlerts ?? true,
        resolutionAlerts: parsed.preferences?.resolutionAlerts ?? true,
        overdueEscalationAlerts: parsed.preferences?.overdueEscalationAlerts ?? true,
      },
    };
  } catch {
    return DEFAULT_EXTRAS;
  }
}

function saveAdminExtras(key: string, extras: AdminProfileExtras) {
  localStorage.setItem(extrasKey(key), JSON.stringify(extras));
}

export default function AdminProfilePage() {
  usePageTitle("Admin profile");
  const [session, setLocalSession] = useState(getSession);

  const adminKey = session?.id || session?.username || "admin";
  const initialExtras = loadAdminExtras(adminKey);

  const [name, setName] = useState(session?.name ?? "");
  const [phone, setPhone] = useState(session?.phone ?? "");
  const [email, setEmail] = useState(session?.email ?? "");
  const [department, setDepartment] = useState(initialExtras.department);
  const [emergencyContact, setEmergencyContact] = useState(
    session?.emergencyContact ?? initialExtras.emergencyContact
  );
  const [incomingAlerts, setIncomingAlerts] = useState(initialExtras.preferences.incomingAlerts);
  const [resolutionAlerts, setResolutionAlerts] = useState(initialExtras.preferences.resolutionAlerts);
  const [overdueEscalationAlerts, setOverdueEscalationAlerts] = useState(
    initialExtras.preferences.overdueEscalationAlerts
  );

  const [counts, setCounts] = useState({
    reports: 0,
    awaitingReview: 0,
    organizations: 0,
    staffAccounts: 0,
  });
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
    if (!session || session.role !== "admin") return;
    Promise.all([
      listAllReportsForDashboard(session),
      listOrganizations(),
      listStaffUsers(),
    ]).then(([reports, orgs, users]) => {
      const awaitingReview = reports.filter(
        (r) => r.status === "submitted" || r.status === "resolution_submitted"
      ).length;
      setCounts({
        reports: reports.length,
        awaitingReview,
        organizations: orgs.length,
        staffAccounts: users.length,
      });
    });
  }, [session]);

  if (!session || session.role !== "admin") {
    return (
      <div className="card p-6">
        <Alert tone="error" role="alert">
          This page is only for city administrators.{" "}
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
    const res = await updateAdminProfile(session, {
      name,
      phone,
      email,
      emergencyContact,
    });
    if (typeof res === "string") {
      setProfileFeedback({ tone: "error", text: res });
      return;
    }

    saveAdminExtras(adminKey, {
      department: department.trim() || DEFAULT_EXTRAS.department,
      emergencyContact: emergencyContact.trim(),
      preferences: {
        incomingAlerts,
        resolutionAlerts,
        overdueEscalationAlerts,
      },
    });
    setLocalSession(getSession());
    setProfileFeedback({ tone: "success", text: "Administrator profile and preferences saved." });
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

  return (
    <div className="mx-auto max-w-5xl animate-enter space-y-6">
      <PageHeader
        title="Administrator Profile"
        subtitle="Manage your municipal administrator identity, contact information, security credentials, and oversight preferences."
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <Link to="/staff/dashboard" className="btn btn-secondary btn-sm">
              <Icon name="chart" className="h-4 w-4" />
              Dashboard
            </Link>
            <Link to="/staff" className="btn btn-primary btn-sm">
              <Icon name="clipboard" className="h-4 w-4" />
              Reports
            </Link>
          </div>
        }
      />

      <section className="card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-civic text-xl font-bold text-white shadow-sm">
              {session.name
                .split(" ")
                .map((p) => p.charAt(0))
                .slice(0, 2)
                .join("")}
              <span
                aria-hidden
                className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-emerald-400 ring-2 ring-surface"
              />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-ink sm:text-2xl">{session.name}</h2>
                <span className="pill bg-civic-soft text-civic-dark">City Administrator</span>
              </div>
              <p className="mt-0.5 text-sm text-muted">{department}</p>
              <p className="mt-0.5 font-mono text-xs text-muted">
                @{session.username} · All Organizations &amp; Kebeles
              </p>
            </div>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-line pt-5 text-sm sm:grid-cols-4 sm:gap-4">
          <div className="rounded-xl bg-paper p-3.5">
            <dt className="text-xs font-semibold text-muted">Total Reports</dt>
            <dd className="mt-1 text-xl font-bold text-ink">{counts.reports}</dd>
          </div>
          <div className="rounded-xl bg-paper p-3.5">
            <dt className="text-xs font-semibold text-muted">Needs Admin Action</dt>
            <dd className="mt-1 text-xl font-bold text-civic">{counts.awaitingReview}</dd>
          </div>
          <div className="rounded-xl bg-paper p-3.5">
            <dt className="text-xs font-semibold text-muted">Organizations</dt>
            <dd className="mt-1 text-xl font-bold text-ink">{counts.organizations}</dd>
          </div>
          <div className="rounded-xl bg-paper p-3.5">
            <dt className="text-xs font-semibold text-muted">Staff Accounts</dt>
            <dd className="mt-1 text-xl font-bold text-ink">{counts.staffAccounts}</dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleProfileSave} className="card space-y-4 rounded-2xl p-5 sm:p-6 lg:col-span-7">
          <h2 className="text-lg font-bold text-ink">Contact Details &amp; Oversight Preferences</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ap-name" className="block text-sm font-semibold">
                Display Name
              </label>
              <input
                id="ap-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ap-phone" className="block text-sm font-semibold">
                Phone Number
              </label>
              <input
                id="ap-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ap-email" className="block text-sm font-semibold">
                Email Address
              </label>
              <input
                id="ap-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ap-dept" className="block text-sm font-semibold">
                Office / Department
              </label>
              <input
                id="ap-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ap-emergency" className="block text-sm font-semibold">
              Coordination / Emergency Contact
            </label>
            <input
              id="ap-emergency"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              className="input mt-1 text-sm"
            />
          </div>

          <div className="space-y-2.5 border-t border-line pt-4">
            <h3 className="text-sm font-bold text-ink">Oversight Alert Preferences</h3>
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={incomingAlerts}
                onChange={(e) => setIncomingAlerts(e.target.checked)}
                className="h-4 w-4 rounded border-line text-civic focus:ring-civic"
              />
              <span>Highlight newly submitted citizen reports awaiting triage</span>
            </label>
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={resolutionAlerts}
                onChange={(e) => setResolutionAlerts(e.target.checked)}
                className="h-4 w-4 rounded border-line text-civic focus:ring-civic"
              />
              <span>Alert when service providers submit resolutions for final sign-off</span>
            </label>
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={overdueEscalationAlerts}
                onChange={(e) => setOverdueEscalationAlerts(e.target.checked)}
                className="h-4 w-4 rounded border-line text-civic focus:ring-civic"
              />
              <span>Flag reports open longer than expected across partner organizations</span>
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

          <button type="submit" className="btn btn-primary btn-sm w-full sm:w-auto">
            Save Profile Changes
          </button>
        </form>

        <div className="space-y-6 lg:col-span-5">
          <section className="card rounded-2xl p-5 sm:p-6">
            <h2 className="text-lg font-bold text-ink">Display Theme</h2>
            <p className="mt-1 text-sm text-muted">
              Switch between Light Mode and Dark Mode across the Administrator portal.
            </p>
            <div className="mt-4 flex items-center gap-3">
              <ThemeToggle />
              <span className="text-sm font-medium text-muted">Toggle Light / Dark theme</span>
            </div>
          </section>

          <form onSubmit={handlePasswordSave} className="card space-y-3 rounded-2xl p-5 sm:p-6">
            <h2 className="text-lg font-bold text-ink">Update Password</h2>
            <div>
              <label htmlFor="ap-cur-pw" className="block text-xs font-semibold">
                Current Password
              </label>
              <input
                id="ap-cur-pw"
                type="password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ap-new-pw" className="block text-xs font-semibold">
                New Password (min 8 chars)
              </label>
              <input
                id="ap-new-pw"
                type="password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ap-confirm-pw" className="block text-xs font-semibold">
                Confirm New Password
              </label>
              <input
                id="ap-confirm-pw"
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
