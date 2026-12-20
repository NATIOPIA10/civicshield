import "leaflet/dist/leaflet.css";
import { useEffect, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import { useTranslation } from "react-i18next";

function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], Math.max(map.getZoom(), 16));
  }, [lat, lng, map]);
  return null;
}

/** One report's spot on the map, with optional issue details inside the marker popup. */
export default function SpotMap({
  lat,
  lng,
  label,
  title,
  subtitle,
  area,
}: {
  lat: number;
  lng: number;
  label: string;
  title?: string;
  subtitle?: string;
  area?: string;
}) {
  const { t } = useTranslation("staff");
  const [tileError, setTileError] = useState(false);

  return (
    <div className="min-w-0">
      <MapContainer
        center={[lat, lng]}
        zoom={16}
        scrollWheelZoom={false}
        className="h-72 w-full rounded-xl border border-line lg:h-80"
        aria-label={label}
      >
        <TileLayer
          attribution={`&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> ${t("contributors")}`}
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{
            tileerror: () => setTileError(true),
            tileload: () => setTileError(false),
          }}
        />
        <Recenter lat={lat} lng={lng} />
        <CircleMarker center={[lat, lng]} radius={11} pathOptions={{ color: "#b42318", fillOpacity: 0.65 }}>
          {(title || subtitle || area) && (
            <Popup>
              <div className="space-y-1 text-sm">
                {title && <p className="font-mono text-xs font-bold">{title}</p>}
                {subtitle && <p className="font-semibold">{subtitle}</p>}
                {area && <p className="text-xs text-muted">{area}</p>}
                <p className="font-mono text-xs text-muted">
                  {lat.toFixed(5)}, {lng.toFixed(5)}
                </p>
              </div>
            </Popup>
          )}
        </CircleMarker>
      </MapContainer>
      {tileError && (
        <p role="status" className="mt-2 text-xs text-muted">
          {t("Map tiles could not load. Use the coordinates or external map links below.")}
        </p>
      )}
    </div>
  );
}
