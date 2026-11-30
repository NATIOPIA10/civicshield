import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, TileLayer } from "react-leaflet";
import { useTranslation } from "react-i18next";

/** One report's spot on the map. */
export default function SpotMap({ lat, lng, label }: { lat: number; lng: number; label: string }) {
  const { t } = useTranslation("staff");
  return (
    <MapContainer center={[lat, lng]} zoom={16} scrollWheelZoom={false} className="h-64 w-full rounded-lg border border-line" aria-label={label}>
      <TileLayer
        attribution={`&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> ${t("contributors")}`}
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <CircleMarker center={[lat, lng]} radius={11} pathOptions={{ color: "#b42318", fillOpacity: 0.65 }} />
    </MapContainer>
  );
}
