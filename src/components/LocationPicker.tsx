import "leaflet/dist/leaflet.css";
import { useEffect, useState } from "react";
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { useTranslation } from "react-i18next";

export interface LatLng { lat: number; lng: number }
const DILLA: [number, number] = [6.4089, 38.31];

function ClickHandler({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({
    click: (e) => onPick({
      lat: Number(e.latlng.lat.toFixed(6)),
      lng: Number(e.latlng.lng.toFixed(6)),
    }),
  });
  return null;
}

/** Moves the map when a location is set from outside (for example "Add my current location"). */
function Recenter({ value }: { value: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (value) map.setView([value.lat, value.lng], Math.max(map.getZoom(), 16));
  }, [value, map]);
  return null;
}

export default function LocationPicker({
  value,
  onChange,
  readOnly = false,
  compact = false,
}: {
  value: LatLng | null;
  onChange: (p: LatLng | null) => void;
  readOnly?: boolean;
  compact?: boolean;
}) {
  const { t } = useTranslation("public");
  const [mapError, setMapError] = useState(false);
  return (
    <div className="min-w-0">
      <MapContainer center={DILLA} zoom={13} scrollWheelZoom={false} className={`${compact ? "h-48" : "h-72 lg:h-[23rem]"} w-full rounded-xl border border-line`} aria-label={t(readOnly ? "Map preview of the selected report location" : "Map for choosing the problem location")}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{ tileerror: () => setMapError(true), tileload: () => setMapError(false) }}
        />
        {!readOnly && <ClickHandler onPick={onChange} />}
        <Recenter value={value} />
        {value && <CircleMarker center={[value.lat, value.lng]} radius={10} pathOptions={{ color: "#b42318", fillOpacity: 0.6 }} />}
      </MapContainer>
      {mapError && <p role="status" className="mt-2 text-sm text-muted">{t("Map tiles could not load. You can still describe the location above; the map pin is optional.")}</p>}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
        <span className="tabular-nums text-muted" aria-live="polite">
          {readOnly
            ? t("Selected marker shown. Exact coordinates are private and available only to authorized staff.")
            : value
              ? t("Pin set at {{latitude}}, {{longitude}}", { latitude: value.lat.toFixed(5), longitude: value.lng.toFixed(5) })
              : t("Tap the map to place a pin on the exact spot.")}
        </span>
        {value && !readOnly && <button type="button" onClick={() => onChange(null)} className="link whitespace-nowrap font-medium">{t("Remove pin")}</button>}
      </div>
    </div>
  );
}
