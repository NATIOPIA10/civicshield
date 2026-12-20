import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import { Link } from "react-router-dom";
import { isOpen } from "../analytics";
import { areaMapSearchLink, googleMapsDirectionsLink } from "../mapLinks";
import { CATEGORIES, Report, STATUS_LABEL } from "../types";
import { useOrganizations } from "../useOrganizations";
import { useTranslation } from "react-i18next";
import { CATEGORY_ICON, Icon } from "./icons";

const DILLA: [number, number] = [6.4089, 38.31];

function toCoords(report: Report): { lat: number; lng: number } | null {
  const lat = typeof report.lat === "number" ? report.lat : Number(report.lat);
  const lng = typeof report.lng === "number" ? report.lng : Number(report.lng);
  if (
    report.lat === undefined || report.lat === null || report.lng === undefined || report.lng === null
    || !Number.isFinite(lat) || !Number.isFinite(lng)
  ) {
    return null;
  }
  return { lat, lng };
}

function FitOrFocus({
  located,
  focusedCoords,
}: {
  located: { lat: number; lng: number }[];
  focusedCoords: { lat: number; lng: number } | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (focusedCoords) {
      map.setView([focusedCoords.lat, focusedCoords.lng], 16, { animate: true });
      return;
    }
    if (located.length === 1) {
      map.setView([located[0].lat, located[0].lng], 15);
      return;
    }
    if (located.length > 1) {
      const lats = located.map((p) => p.lat);
      const lngs = located.map((p) => p.lng);
      map.fitBounds(
        [
          [Math.min(...lats), Math.min(...lngs)],
          [Math.max(...lats), Math.max(...lngs)],
        ],
        { padding: [36, 36], maxZoom: 16 }
      );
      return;
    }
    map.setView(DILLA, 13);
  }, [located, focusedCoords, map]);

  return null;
}

export default function ReportMap({ reports }: { reports: Report[] }) {
  const { t } = useTranslation("staff");
  const { orgName } = useOrganizations();
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [tileError, setTileError] = useState(false);

  const items = useMemo(
    () => reports.map((report) => ({ report, coords: toCoords(report) })),
    [reports]
  );
  const located = useMemo(
    () => items.filter((item): item is { report: Report; coords: { lat: number; lng: number } } => item.coords !== null),
    [items]
  );
  const focusedCoords = useMemo(
    () => located.find((item) => item.report.id === focusedId)?.coords ?? null,
    [located, focusedId]
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <MapContainer
          center={DILLA}
          zoom={13}
          scrollWheelZoom={false}
          className="h-96 w-full rounded-xl border border-line lg:h-[34rem]"
          aria-label={t("Map of reported issues")}
        >
          <TileLayer
            attribution={`&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> ${t("contributors")}`}
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            eventHandlers={{
              tileerror: () => setTileError(true),
              tileload: () => setTileError(false),
            }}
          />
          <FitOrFocus located={located.map((x) => x.coords)} focusedCoords={focusedCoords} />
          {located.map(({ report: r, coords }) => {
            const selected = r.id === focusedId;
            const catLabel = CATEGORIES.find((c) => c.id === r.category)?.label ?? r.category;
            const assigned = orgName(r.orgId);
            return (
              <CircleMarker
                key={r.id}
                center={[coords.lat, coords.lng]}
                radius={selected ? 11 : 8}
                eventHandlers={{ click: () => setFocusedId(r.id) }}
                pathOptions={{
                  color: selected ? "#0b4f6c" : isOpen(r.status) ? "#9a6412" : "#0f6b57",
                  weight: selected ? 3 : 2,
                  fillOpacity: selected ? 0.9 : 0.72,
                }}
              >
                <Popup>
                  <div className="min-w-[14rem] max-w-[18rem] space-y-1.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold">{r.id}</span>
                      <span className="text-xs font-semibold">{t(STATUS_LABEL[r.status])}</span>
                    </div>
                    <p className="font-semibold">{t(catLabel)}</p>
                    <p className="text-xs text-muted">{r.area}</p>
                    <p className="line-clamp-3 text-xs">{r.description}</p>
                    {r.photoData && (
                      <img
                        src={r.photoData}
                        alt={t("Photo from the citizen")}
                        className="mt-1 h-24 w-full rounded-lg border border-line object-cover"
                      />
                    )}
                    <p className="text-xs text-muted">
                      {assigned ? t(assigned) : t("Not assigned")} · {new Date(r.createdAt).toLocaleDateString()}
                    </p>
                    <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold">
                      <Link className="link" to={`/staff/report/${r.id}`}>{t("Open report")}</Link>
                      <a
                        className="link"
                        href={googleMapsDirectionsLink(coords.lat, coords.lng)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t("Get directions")}
                      </a>
                    </div>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
        {tileError && (
          <p role="status" className="mt-2 text-xs text-muted">
            {t("Map tiles could not load. Report details and external map links remain available on the right.")}
          </p>
        )}
        <p className="mt-2.5 text-sm text-muted">
          {t("{{located}} of {{total}} reports have a location. Amber is open, green is closed.", {
            located: located.length,
            total: reports.length,
          })}
        </p>
      </div>

      <div className="flex min-w-0 flex-col rounded-xl border border-line bg-paper/50">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h3 className="text-sm font-bold">{t("Reported issue details")}</h3>
          <span className="rounded-full bg-navy-soft px-2.5 py-0.5 text-xs font-bold text-navy">{items.length}</span>
        </div>
        {items.length === 0 ? (
          <p className="p-5 text-sm text-muted">{t("No reports match the current filters.")}</p>
        ) : (
          <ul className="max-h-[31rem] divide-y divide-line overflow-y-auto">
            {items.map(({ report: r, coords }) => {
              const selected = r.id === focusedId;
              const catLabel = CATEGORIES.find((c) => c.id === r.category)?.label ?? r.category;
              const assigned = orgName(r.orgId);
              return (
                <li
                  key={r.id}
                  className={`p-4 transition-colors ${selected ? "bg-civic-soft/40" : "bg-surface hover:bg-paper"}`}
                >
                  <div className="flex items-start gap-3">
                    {r.photoData ? (
                      <img
                        src={r.photoData}
                        alt={t("Photo from the citizen")}
                        className="h-14 w-14 shrink-0 rounded-lg border border-line object-cover"
                      />
                    ) : (
                      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-civic-soft text-civic">
                        <Icon name={CATEGORY_ICON[r.category]} className="h-5 w-5" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-civic">{r.id}</span>
                        <span className={`pill ${r.status === "closed" ? "bg-civic-soft text-civic-dark" : r.status === "returned" || r.status === "incomplete" ? "bg-alert-soft text-alert" : r.status === "in_progress" || r.status === "resolution_submitted" ? "bg-signal-soft text-signal" : r.status === "under_review" || r.status === "assigned" ? "bg-info-soft text-info" : "bg-line text-ink"}`}>
                          {t(STATUS_LABEL[r.status])}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold">{t(catLabel)}</p>
                      <p className="mt-0.5 text-xs text-muted">{r.area}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-muted">{r.description}</p>
                      <p className="mt-1.5 text-xs text-muted">
                        {assigned ? t(assigned) : t("Not assigned")} · {new Date(r.createdAt).toLocaleDateString()}
                        {coords && (
                          <span className="ml-1.5 font-mono">
                            ({coords.lat.toFixed(4)}, {coords.lng.toFixed(4)})
                          </span>
                        )}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs font-semibold">
                        <Link className="link" to={`/staff/report/${r.id}`}>{t("Open details")}</Link>
                        {coords ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setFocusedId(r.id)}
                              className="link"
                            >
                              {t("Show on map")}
                            </button>
                            <a
                              className="link"
                              href={googleMapsDirectionsLink(coords.lat, coords.lng)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {t("Directions")}
                            </a>
                          </>
                        ) : (
                          <a
                            className="link"
                            href={areaMapSearchLink(r.area)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {t("Search area")}
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
