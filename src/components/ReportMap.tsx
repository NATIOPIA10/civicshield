import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import { Link } from "react-router-dom";
import { isOpen } from "../analytics";
import { CATEGORIES, Report, STATUS_LABEL } from "../types";
import { useTranslation } from "react-i18next";

const DILLA: [number, number] = [6.4089, 38.31];
type ReportMapItem = Pick<Report, "id" | "category" | "status"> & {
  lat?: number | null;
  lng?: number | null;
};

export default function ReportMap({ reports }: { reports: ReportMapItem[] }) {
  const { t } = useTranslation("staff");
  const located = reports.filter((r) => r.lat !== undefined && r.lat !== null && r.lng !== undefined && r.lng !== null);
  return (
    <div>
      <MapContainer center={DILLA} zoom={13} scrollWheelZoom={false} className="h-96 w-full rounded-lg border border-line">
        <TileLayer
          attribution={`&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> ${t("contributors")}`}
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {located.map((r) => (
          <CircleMarker
            key={r.id}
            center={[Number(r.lat), Number(r.lng)]}
            radius={8}
            pathOptions={{ color: isOpen(r.status) ? "#9a6412" : "#0f6b57", fillOpacity: 0.7 }}
          >
            <Popup>
              <p className="font-mono">{r.id}</p>
              <p>{t(CATEGORIES.find((c) => c.id === r.category)?.label ?? "")}</p>
              <p>{t(STATUS_LABEL[r.status])}</p>
              <Link to={`/staff/report/${r.id}`}>{t("Open report")}</Link>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
      <p className="mt-2 text-sm text-muted">
        {t("{{located}} of {{total}} reports have a location. Amber is open, green is closed.", { located: located.length, total: reports.length })}
      </p>
    </div>
  );
}
