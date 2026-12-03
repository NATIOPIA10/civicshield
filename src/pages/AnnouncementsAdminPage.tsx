import { FormEvent, useEffect, useState } from "react";
import { getSession, listAdminAnnouncements, saveAdminAnnouncement } from "../api/client";
import type { AdminAnnouncement } from "../api/client";
import { PageHeader } from "../components/ui";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

export default function AnnouncementsAdminPage() {
  const { t } = useTranslation("staff");
  usePageTitle(t("Public announcements"));
  const session = getSession();
  const [items, setItems] = useState<AdminAnnouncement[] | null>(null);
  const [editingId, setEditingId] = useState<number | undefined>();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [isPublished, setIsPublished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (session?.role !== "admin") return;
    listAdminAnnouncements().then(setItems).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Announcements could not be loaded."));
  }, []);

  if (!session || session.role !== "admin") return <p role="alert" className="text-alert">{t("This page is for city administrators.")}</p>;

  const reset = () => {
    setEditingId(undefined);
    setTitle("");
    setBody("");
    setIsPublished(false);
  };
  const edit = (item: AdminAnnouncement) => {
    setEditingId(item.id);
    setTitle(item.title);
    setBody(item.body);
    setIsPublished(item.isPublished);
    setMessage("");
    setError("");
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await saveAdminAnnouncement({ title, body, isPublished }, editingId);
      setMessage(editingId ? t("Announcement updated.") : t("Announcement created."));
      reset();
      setItems(await listAdminAnnouncements());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("The announcement could not be saved."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title={t("Public announcements")} subtitle={t("Create drafts or publish approved public notices. Publishing and edits are recorded in the administrator audit log.")} />
      <form onSubmit={submit} className="card mb-6 grid max-w-3xl gap-4 rounded-2xl p-5">
        <h2 className="font-semibold">{editingId ? t("Edit announcement") : t("Create announcement")}</h2>
        <div>
          <label htmlFor="announcement-title" className="mb-1 block text-sm font-medium">{t("Announcement title")}</label>
          <input id="announcement-title" required maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} className="input" />
        </div>
        <div>
          <label htmlFor="announcement-body" className="mb-1 block text-sm font-medium">{t("Announcement text")}</label>
          <textarea id="announcement-body" required maxLength={4000} rows={6} value={body} onChange={(event) => setBody(event.target.value)} className="input" />
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={isPublished} onChange={(event) => setIsPublished(event.target.checked)} className="mt-1" />
          <span><span className="block font-medium">{t("Publish publicly")}</span><span className="text-muted">{t("Published notices appear on the citizen announcements page immediately.")}</span></span>
        </label>
        {error && <p role="alert" className="text-sm text-alert">{error}</p>}
        {message && <p role="status" className="text-sm text-civic-dark">{message}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={busy || !title.trim() || !body.trim()} className="btn btn-primary">{busy ? t("Saving...") : editingId ? t("Save announcement") : t("Create announcement")}</button>
          {editingId !== undefined && <button type="button" onClick={reset} className="btn btn-secondary">{t("Cancel edit")}</button>}
        </div>
      </form>

      <section aria-labelledby="announcement-list-title">
        <h2 id="announcement-list-title" className="mb-3 text-lg font-semibold">{t("Current and draft announcements")}</h2>
        {!items && !error && <p className="text-muted">{t("Loading...")}</p>}
        {items?.length === 0 && <p className="text-muted">{t("No announcements have been created yet.")}</p>}
        <ul className="grid gap-3">
          {items?.map((item) => (
            <li key={item.id} className="card flex flex-wrap items-start justify-between gap-4 rounded-xl p-5">
              <article className="min-w-0 flex-1">
                <h3 className="font-semibold">{item.title}</h3>
                <span className={`pill mt-2 ${item.isPublished ? "bg-civic-soft text-civic-dark" : "bg-paper text-muted"}`}>{item.isPublished ? t("Published") : t("Draft")}</span>
                {item.publishedAt && <time className="ml-2 text-sm text-muted" dateTime={item.publishedAt}>{new Date(item.publishedAt).toLocaleString()}</time>}
                <p className="mt-3 whitespace-pre-wrap text-sm">{item.body}</p>
              </article>
              <button type="button" onClick={() => edit(item)} className="btn btn-secondary btn-sm">{t("Edit")}</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
