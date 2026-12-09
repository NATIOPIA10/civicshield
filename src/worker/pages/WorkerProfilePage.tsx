import { FormEvent, useEffect, useState } from "react";
import { ThemeToggle } from "../../components/ThemeToggle";
import { Alert } from "../../components/ui";
import { AvailabilityBadge } from "../components/StatusBadge";
import { useWorkerAuth } from "../context/WorkerAuthContext";
import { useWorkerData } from "../context/WorkerDataContext";
import type { WorkerAvailability } from "../types/worker";

export function WorkerProfilePage() {
  const { worker, updateProfile, changePassword } = useWorkerAuth();
  const { stats } = useWorkerData();

  const [phone, setPhone] = useState(worker?.phone ?? "");
  const [email, setEmail] = useState(worker?.email ?? "");
  const [emergencyContact, setEmergencyContact] = useState(worker?.emergencyContact ?? "");
  const [assignedZone, setAssignedZone] = useState(worker?.assignedZone ?? "");
  const [availability, setAvailability] = useState<WorkerAvailability>(
    worker?.availability ?? "on_duty"
  );
  const [emailAlerts, setEmailAlerts] = useState(worker?.preferences.emailAlerts ?? true);
  const [urgentPushAlerts, setUrgentPushAlerts] = useState(
    worker?.preferences.urgentPushAlerts ?? true
  );
  const [compactTaskCards, setCompactTaskCards] = useState(
    worker?.preferences.compactTaskCards ?? false
  );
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
    if (!worker) return;
    setPhone(worker.phone);
    setEmail(worker.email);
    setEmergencyContact(worker.emergencyContact);
    setAssignedZone(worker.assignedZone);
    setAvailability(worker.availability);
    setEmailAlerts(worker.preferences.emailAlerts);
    setUrgentPushAlerts(worker.preferences.urgentPushAlerts);
    setCompactTaskCards(worker.preferences.compactTaskCards);
  }, [worker]);

  if (!worker) return null;

  const handleProfileSave = async (event: FormEvent) => {
    event.preventDefault();
    const result = await updateProfile({
      phone,
      email,
      emergencyContact,
      assignedZone,
      availability,
      preferences: {
        emailAlerts,
        urgentPushAlerts,
        compactTaskCards,
      },
    });
    if (result.ok) {
      setProfileFeedback({ tone: "success", text: "Worker profile and preferences saved." });
    } else {
      setProfileFeedback({ tone: "error", text: result.error ?? "Unable to save profile." });
    }
  };

  const handlePasswordSave = async (event: FormEvent) => {
    event.preventDefault();
    setPwFeedback(null);
    if (newPw !== confirmPw) {
      setPwFeedback({ tone: "error", text: "New password and confirmation do not match." });
      return;
    }
    const result = await changePassword(currentPw, newPw);
    if (result.ok) {
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
      setPwFeedback({ tone: "success", text: "Password updated successfully." });
    } else {
      setPwFeedback({ tone: "error", text: result.error ?? "Could not change password." });
    }
  };

  const handleAvailabilityQuickSwitch = async (next: WorkerAvailability) => {
    setProfileFeedback(null);
    const result = await updateProfile({ availability: next });
    if (!result.ok) {
      setProfileFeedback({ tone: "error", text: result.error ?? "Unable to update availability." });
      return;
    }
    setAvailability(next);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-civic text-xl font-bold text-white">
              {worker.name
                .split(" ")
                .map((part) => part.charAt(0))
                .slice(0, 2)
                .join("")}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-ink">{worker.name}</h1>
                <AvailabilityBadge availability={worker.availability} />
              </div>
              <p className="mt-0.5 text-sm text-muted">
                {worker.position} · {worker.department}
              </p>
              <p className="mt-0.5 font-mono text-xs text-muted">
                Badge {worker.badgeNumber} · @{worker.username} · Shift {worker.shiftHours}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["on_duty", "On Duty"],
                ["in_field", "In Field"],
                ["on_break", "On Break"],
                ["off_duty", "Off Duty"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={worker.availability === key}
                onClick={() => void handleAvailabilityQuickSwitch(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  worker.availability === key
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
            <dt className="text-xs font-semibold text-muted">Assigned Tasks</dt>
            <dd className="mt-1 text-xl font-bold text-ink">{stats.totalTasks}</dd>
          </div>
          <div className="rounded-xl bg-paper p-3.5">
            <dt className="text-xs font-semibold text-muted">Completion Rate</dt>
            <dd className="mt-1 text-xl font-bold text-civic">{stats.completionRate}%</dd>
          </div>
          <div className="rounded-xl bg-paper p-3.5">
            <dt className="text-xs font-semibold text-muted">Approved Reports</dt>
            <dd className="mt-1 text-xl font-bold text-ink">{stats.reportsApprovedCount}</dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleProfileSave} className="card space-y-4 rounded-2xl p-6 lg:col-span-7">
          <h2 className="text-lg font-bold text-ink">Contact Details &amp; Preferences</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-name" className="block text-sm font-semibold">Full Name</label>
              <input id="prof-name" value={worker.name} disabled className="input mt-1 text-sm opacity-75" />
            </div>
            <div>
              <label htmlFor="prof-phone" className="block text-sm font-semibold">Phone Number</label>
              <input
                id="prof-phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-email" className="block text-sm font-semibold">Email Address</label>
              <input
                id="prof-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-zone" className="block text-sm font-semibold">Assigned Service Zone</label>
              <input
                id="prof-zone"
                value={assignedZone}
                onChange={(event) => setAssignedZone(event.target.value)}
                className="input mt-1 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prof-emergency" className="block text-sm font-semibold">Emergency Contact</label>
            <input
              id="prof-emergency"
              value={emergencyContact}
              onChange={(event) => setEmergencyContact(event.target.value)}
              className="input mt-1 text-sm"
            />
          </div>

          <div className="space-y-2.5 border-t border-line pt-4">
            <h3 className="text-sm font-bold text-ink">Portal Preferences</h3>
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={emailAlerts}
                onChange={(event) => setEmailAlerts(event.target.checked)}
                className="h-4 w-4 rounded border-line text-civic focus:ring-civic"
              />
              <span>Receive daily dispatch summary alerts</span>
            </label>
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={urgentPushAlerts}
                onChange={(event) => setUrgentPushAlerts(event.target.checked)}
                className="h-4 w-4 rounded border-line text-civic focus:ring-civic"
              />
              <span>Highlight urgent &amp; overdue assignment reminders</span>
            </label>
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={compactTaskCards}
                onChange={(event) => setCompactTaskCards(event.target.checked)}
                className="h-4 w-4 rounded border-line text-civic focus:ring-civic"
              />
              <span>Use compact task cards on dashboard and task list</span>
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

          <button type="submit" className="btn btn-primary btn-sm">Save Profile Changes</button>
        </form>

        <div className="space-y-6 lg:col-span-5">
          <section className="card rounded-2xl p-6">
            <h2 className="text-lg font-bold text-ink">Display Theme</h2>
            <p className="mt-1 text-sm text-muted">
              Switch between Light Mode and Dark Mode for field visibility.
            </p>
            <div className="mt-4 flex items-center gap-3">
              <ThemeToggle />
              <span className="text-sm font-medium text-muted">Toggle Light / Dark theme</span>
            </div>
          </section>

          <form onSubmit={handlePasswordSave} className="card space-y-3 rounded-2xl p-6">
            <h2 className="text-lg font-bold text-ink">Update Password</h2>
            <div>
              <label htmlFor="prof-cur-pw" className="block text-xs font-semibold">Current Password</label>
              <input
                id="prof-cur-pw"
                type="password"
                value={currentPw}
                onChange={(event) => setCurrentPw(event.target.value)}
                className="input mt-1 text-sm"
                required
              />
            </div>
            <div>
              <label htmlFor="prof-new-pw" className="block text-xs font-semibold">New Password (min 8 chars)</label>
              <input
                id="prof-new-pw"
                type="password"
                value={newPw}
                onChange={(event) => setNewPw(event.target.value)}
                className="input mt-1 text-sm"
                minLength={8}
                required
              />
            </div>
            <div>
              <label htmlFor="prof-confirm-pw" className="block text-xs font-semibold">Confirm New Password</label>
              <input
                id="prof-confirm-pw"
                type="password"
                value={confirmPw}
                onChange={(event) => setConfirmPw(event.target.value)}
                className="input mt-1 text-sm"
                minLength={8}
                required
              />
            </div>
            {pwFeedback && (
              <div
                role={pwFeedback.tone === "error" ? "alert" : "status"}
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  pwFeedback.tone === "error"
                    ? "border-alert/30 bg-alert-soft text-alert"
                    : "border-civic/30 bg-civic-soft text-civic-dark dark:text-civic-light"
                }`}
              >
                {pwFeedback.text}
              </div>
            )}
            <button type="submit" className="btn btn-secondary btn-sm w-full">Change Password</button>
          </form>
        </div>
      </div>
    </div>
  );
}
