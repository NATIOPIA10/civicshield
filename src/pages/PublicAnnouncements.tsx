import { useEffect, useState } from "react";
import { listPublicAnnouncements } from "../api/client";
import type { PublicAnnouncement } from "../api/client";
import { PageHeader } from "../components/ui";
import { usePageTitle } from "../usePageTitle";
import { useTranslation } from "react-i18next";

export default function PublicAnnouncements() {
  const { t } = useTranslation("public");
  usePageTitle(t("Announcements"));
  const [items, setItems] = useState<PublicAnnouncement[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    listPublicAnnouncements().then(setItems).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Announcements could not be loaded."));
  }, []);

  return (
    <div>
      <PageHeader title={t("Public announcements")} subtitle={t("Official CivicShield notices published by the City Administrator.")} />
      {error && <p role="alert" className="text-alert">{error}</p>}
      {!items && !error && <p className="text-muted">{t("Loading...")}</p>}
      {items?.length === 0 && <p className="card rounded-xl p-5 text-muted">{t("There are no current public announcements.")}</p>}
      <ol className="grid gap-4">
        {items?.map((announcement) => (
          <li key={announcement.id} className="card rounded-xl p-5">
            <article>
              <h2 className="text-lg font-semibold">{announcement.title}</h2>
              <time className="mt-1 block text-sm text-muted" dateTime={announcement.publishedAt}>{new Date(announcement.publishedAt).toLocaleDateString()}</time>
              <p className="mt-4 whitespace-pre-wrap">{announcement.body}</p>
            </article>
          </li>
        ))}
      </ol>
    </div>
  );
}
