import { useEffect, useState } from "react";
import { Icon } from "./icons";
import SpotMap from "./SpotMap";
import {
  distanceKm,
  formatAddressShort,
  formatDistance,
  getCachedAddress,
  parseCoords,
  reverseGeocode,
  type Coords,
  type ResolvedAddress,
} from "../locationDetails";
import {
  areaMapSearchLink,
  directionsLink,
  googleMapsDirectionsLink,
  googleMapsLink,
  mapLink,
} from "../mapLinks";

interface RichLocationPanelProps {
  area: string;
  lat?: unknown;
  lng?: unknown;
  mapLabel: string;
  title?: string;
  subtitle?: string;
  heading?: string;
  shift?: string;
  addressNote?: string;
  visibilityNote?: string;
  copyLabel?: string;
}

export default function RichLocationPanel({
  area,
  lat,
  lng,
  mapLabel,
  title,
  subtitle,
  heading = "Location details",
  shift,
  addressNote,
  visibilityNote,
  copyLabel = "Copy coordinates",
}: RichLocationPanelProps) {
  const coords = parseCoords(lat, lng);
  const coordKey = coords ? `${coords.lat.toFixed(5)},${coords.lng.toFixed(5)}` : "";
  const [address, setAddress] = useState<ResolvedAddress | null>(() =>
    coords ? getCachedAddress(coords.lat, coords.lng) : null
  );
  const [addressLoading, setAddressLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [myPos, setMyPos] = useState<Coords | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");

  useEffect(() => {
    let active = true;
    if (!coords) {
      setAddress(null);
      setAddressLoading(false);
      return;
    }
    const cached = getCachedAddress(coords.lat, coords.lng);
    if (cached) {
      setAddress(cached);
      setAddressLoading(false);
      return;
    }
    setAddressLoading(true);
    void reverseGeocode(coords.lat, coords.lng).then((resolved) => {
      if (!active) return;
      setAddress(resolved);
      setAddressLoading(false);
    });
    return () => {
      active = false;
    };
  }, [coordKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const copyCoords = async () => {
    if (!coords) return;
    const text = `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const checkDistance = () => {
    setGeoError("");
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoError("Location access is unavailable in this browser.");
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
        setGeoError("Could not get your current position. Check location permission.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const shortAddress = formatAddressShort(address);
  const dist = coords && myPos ? formatDistance(distanceKm(myPos, coords)) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="loc-heading" className="text-base font-bold text-ink">{heading}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Icon name="pin" className="h-4 w-4 shrink-0 text-civic" />
            <span className="break-words">{area}</span>
          </p>
        </div>
        {coords ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={checkDistance}
              disabled={locating}
              className="btn btn-ghost btn-sm min-h-9"
            >
              <Icon name="pin" className="h-4 w-4" />
              {locating ? "Locating..." : dist ? dist : "Check distance"}
            </button>
            <button
              type="button"
              onClick={copyCoords}
              className="btn btn-secondary btn-sm min-h-9"
              aria-label={copyLabel}
            >
              <Icon name="copy" className="h-4 w-4" />
              {copied ? "Copied" : "Copy GPS"}
            </button>
          </div>
        ) : (
          <a
            href={areaMapSearchLink(area)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary btn-sm"
          >
            Search area on map
          </a>
        )}
      </div>

      <dl className="grid gap-3 rounded-xl border border-line bg-paper/70 p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Reported area / landmark</dt>
          <dd className="mt-0.5 break-words font-medium text-ink">{area}</dd>
          {addressNote && <dd className="mt-0.5 text-xs text-muted">{addressNote}</dd>}
        </div>

        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Pin precision</dt>
          <dd className="mt-0.5 font-medium text-ink">
            {coords ? (
              <span className="font-mono text-xs sm:text-sm">
                {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
              </span>
            ) : (
              <span className="text-muted">No exact GPS pin provided</span>
            )}
          </dd>
          {visibilityNote && <dd className="mt-0.5 text-xs text-muted">{visibilityNote}</dd>}
        </div>

        {coords && (
          <div className="sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Resolved street &amp; neighborhood</dt>
            <dd className="mt-0.5 text-ink">
              {addressLoading ? (
                <span className="text-xs text-muted">Looking up street and neighborhood details...</span>
              ) : address ? (
                <div className="space-y-0.5">
                  <p className="font-medium">{shortAddress}</p>
                  {address.displayName && address.displayName !== shortAddress && (
                    <p className="text-xs text-muted">{address.displayName}</p>
                  )}
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 pt-1 text-xs text-muted">
                    {address.landmark && <span>Landmark: <strong className="font-medium text-ink">{address.landmark}</strong></span>}
                    {address.road && <span>Street: <strong className="font-medium text-ink">{address.road}</strong></span>}
                    {address.neighborhood && <span>Neighborhood: <strong className="font-medium text-ink">{address.neighborhood}</strong></span>}
                    {address.city && <span>City: <strong className="font-medium text-ink">{address.city}</strong></span>}
                    {address.region && <span>Region: <strong className="font-medium text-ink">{address.region}</strong></span>}
                  </div>
                </div>
              ) : (
                <span className="text-xs text-muted">
                  Street address lookup is unavailable offline; use the reported area and GPS coordinates above.
                </span>
              )}
            </dd>
          </div>
        )}

        {(shift || dist) && (
          <div className="flex flex-wrap gap-x-6 gap-y-1 sm:col-span-2">
            {shift && (
              <span className="text-xs text-muted">
                Shift: <strong className="font-semibold text-ink">{shift}</strong>
              </span>
            )}
            {dist && (
              <span className="text-xs text-civic-dark">
                Distance from your location: <strong className="font-semibold">{dist}</strong>
              </span>
            )}
          </div>
        )}
      </dl>

      {geoError && <p role="status" className="text-xs text-alert">{geoError}</p>}

      {coords ? (
        <div className="space-y-3">
          <SpotMap
            lat={coords.lat}
            lng={coords.lng}
            label={mapLabel}
            title={title}
            subtitle={subtitle}
            area={shortAddress || area}
          />
          <div className="flex flex-wrap gap-2">
            <a
              href={googleMapsDirectionsLink(coords.lat, coords.lng, myPos)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
            >
              Google directions
            </a>
            <a
              href={googleMapsLink(coords.lat, coords.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              Open in Google Maps
            </a>
            <a
              href={directionsLink(coords.lat, coords.lng, myPos)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              OSM directions
            </a>
            <a
              href={mapLink(coords.lat, coords.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost btn-sm"
            >
              Open in OpenStreetMap
            </a>
          </div>
        </div>
      ) : (
        <p className="rounded-xl border border-line bg-paper px-4 py-3 text-xs text-muted">
          No exact GPS pin was marked by the citizen. Use &ldquo;Search area on map&rdquo; above or the reported area description to locate the issue.
        </p>
      )}
    </div>
  );
}
