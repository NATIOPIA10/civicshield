import "leaflet/dist/leaflet.css";
import { useEffect, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import { Link } from "react-router-dom";
import { Icon } from "../../components/icons";
import {
  areaMapSearchLink,
  directionsLink,
  googleMapsDirectionsLink,
  mapLink,
} from "../../mapLinks";
import type { WorkerAssignedTask } from "../types/worker";
import { WORKER_CATEGORY_META } from "../types/worker";
import { isTaskOverdue } from "../utils/storage";
import { TaskPriorityBadge, TaskStatusBadge } from "./StatusBadge";

const DILLA: [number, number] = [6.4089, 38.31];

function MapRecenter({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom);
  }, [center, zoom, map]);
  return null;
}

interface WorkerTasksMapProps {
  tasks: WorkerAssignedTask[];
  focusedTaskId?: string | null;
  heightClass?: string;
}

export function WorkerTasksMap({
  tasks,
  focusedTaskId,
  heightClass = "h-96 sm:h-[28rem]",
}: WorkerTasksMapProps) {
  const [myPos, setMyPos] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");

  const located = tasks.filter((t) => t.lat !== undefined && t.lng !== undefined);
  const focused = focusedTaskId ? located.find((t) => t.id === focusedTaskId) : undefined;

  const center: [number, number] = focused
    ? [focused.lat!, focused.lng!]
    : myPos
      ? [myPos.lat, myPos.lng]
      : located.length > 0
        ? [located[0].lat!, located[0].lng!]
        : DILLA;
  const zoom = focused ? 16 : located.length === 1 ? 15 : 13;

  const locateMe = () => {
    setGeoError("");
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoError("Location access is not available in this browser.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setMyPos({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setLocating(false);
        setGeoError("Could not read your current GPS position. Check location permissions.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#b42318]" aria-hidden />
            Overdue
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#9a6412]" aria-hidden />
            Active / Pending
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0f6b57]" aria-hidden />
            Completed
          </span>
          {myPos && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-info">
              <span className="h-2.5 w-2.5 rounded-full bg-[#1d4f91]" aria-hidden />
              Your GPS
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={locateMe}
          disabled={locating}
          className="btn btn-secondary btn-sm"
        >
          <Icon name="pin" className="h-4 w-4" />
          {locating ? "Locating..." : myPos ? "Refresh my GPS" : "Use my GPS location"}
        </button>
      </div>

      {geoError && (
        <p role="alert" className="text-xs font-medium text-alert">
          {geoError}
        </p>
      )}

      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={false}
        className={`${heightClass} w-full rounded-xl border border-line`}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapRecenter center={center} zoom={zoom} />

        {myPos && (
          <CircleMarker
            center={[myPos.lat, myPos.lng]}
            radius={9}
            pathOptions={{ color: "#1d4f91", fillColor: "#1d4f91", fillOpacity: 0.85 }}
          >
            <Popup>
              <p className="font-semibold">Your current location</p>
              <p className="font-mono text-xs">
                {myPos.lat.toFixed(5)}, {myPos.lng.toFixed(5)}
              </p>
            </Popup>
          </CircleMarker>
        )}

        {located.map((task) => {
          const overdue = isTaskOverdue(task.dueDate, task.status);
          const color =
            task.status === "completed" ? "#0f6b57" : overdue ? "#b42318" : "#9a6412";
          return (
            <CircleMarker
              key={task.id}
              center={[task.lat!, task.lng!]}
              radius={focusedTaskId === task.id ? 12 : 9}
              pathOptions={{ color, fillColor: color, fillOpacity: 0.78 }}
            >
              <Popup>
                <div className="min-w-48 space-y-1.5 text-xs">
                  <p className="font-mono font-bold text-civic">
                    {task.id}
                    {task.reportRef ? ` · ${task.reportRef}` : ""}
                  </p>
                  <p className="text-sm font-bold text-ink">{task.title}</p>
                  <p className="text-muted">
                    {WORKER_CATEGORY_META[task.category].label} · {task.area}
                  </p>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    <TaskPriorityBadge priority={task.priority} />
                    <TaskStatusBadge status={task.status} />
                  </div>
                  <div className="flex flex-wrap gap-2 border-t border-line pt-2">
                    <Link
                      to={`/staff/worker/tasks/${task.id}`}
                      className="link font-semibold"
                    >
                      Open work
                    </Link>
                    <a
                      href={googleMapsDirectionsLink(task.lat!, task.lng!, myPos)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link font-semibold"
                    >
                      Navigate (Google Maps)
                    </a>
                    <a
                      href={directionsLink(task.lat!, task.lng!, myPos)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link"
                    >
                      OSM Route
                    </a>
                    <a
                      href={mapLink(task.lat!, task.lng!)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link"
                    >
                      View pin
                    </a>
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          {located.length} of {tasks.length} assigned work item(s) have pinned GPS coordinates on the map.
        </span>
        {tasks.length > located.length && (
          <span>
            Tasks without an exact pin still include direct area map search links below.
          </span>
        )}
      </div>

      {tasks.some((t) => t.lat === undefined || t.lng === undefined) && (
        <div className="rounded-xl border border-line bg-paper p-3 text-xs">
          <p className="font-semibold text-ink">Area-only tasks (no exact GPS pin):</p>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {tasks
              .filter((t) => t.lat === undefined || t.lng === undefined)
              .map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    <Link to={`/staff/worker/tasks/${t.id}`} className="link font-medium">
                      {t.title}
                    </Link>{" "}
                    <span className="text-muted">({t.area})</span>
                  </span>
                  <a
                    href={areaMapSearchLink(t.area)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link shrink-0 font-semibold"
                  >
                    Go to map
                  </a>
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}
