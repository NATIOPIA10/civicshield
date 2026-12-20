export interface Coords {
  lat: number;
  lng: number;
}

export interface ResolvedAddress {
  landmark?: string;
  road?: string;
  neighborhood?: string;
  city?: string;
  region?: string;
  country?: string;
  displayName: string;
}

const CACHE_KEY = "civicshield.geocode.cache.v1";
const memoryCache = new Map<string, ResolvedAddress | null>();

export function parseCoords(lat: unknown, lng: unknown): Coords | null {
  if (lat === undefined || lat === null || lng === undefined || lng === null) return null;
  const nLat = typeof lat === "number" ? lat : Number(lat);
  const nLng = typeof lng === "number" ? lng : Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return null;
  if (nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) return null;
  return { lat: nLat, lng: nLng };
}

function cacheKey(coords: Coords): string {
  return `${coords.lat.toFixed(5)},${coords.lng.toFixed(5)}`;
}

function readStoredCache(): Record<string, ResolvedAddress> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ResolvedAddress>) : {};
  } catch {
    return {};
  }
}

function writeStoredCache(key: string, value: ResolvedAddress): void {
  try {
    const existing = readStoredCache();
    const keys = Object.keys(existing);
    if (keys.length >= 100) {
      delete existing[keys[0]];
    }
    existing[key] = value;
    localStorage.setItem(CACHE_KEY, JSON.stringify(existing));
  } catch {
    /* ignore storage quota errors */
  }
}

export function formatAddressShort(addr: ResolvedAddress | null): string {
  if (!addr) return "";
  const parts = [addr.landmark, addr.road, addr.neighborhood, addr.city].filter(Boolean);
  const unique: string[] = [];
  for (const part of parts) {
    if (part && !unique.includes(part)) unique.push(part);
  }
  return unique.join(", ") || addr.displayName;
}

export function getCachedAddress(lat: number, lng: number): ResolvedAddress | null {
  const key = cacheKey({ lat, lng });
  if (memoryCache.has(key)) return memoryCache.get(key) ?? null;
  const stored = readStoredCache()[key];
  if (stored) {
    memoryCache.set(key, stored);
    return stored;
  }
  return null;
}

/**
 * Resolves coordinates to a human-readable street, neighborhood, landmark, and city
 * using OpenStreetMap Nominatim. Results are cached in memory and localStorage.
 * Safely returns null when offline, blocked, or in test environments.
 */
export async function reverseGeocode(lat: number, lng: number): Promise<ResolvedAddress | null> {
  const coords = parseCoords(lat, lng);
  if (!coords) return null;
  const key = cacheKey(coords);
  if (memoryCache.has(key)) return memoryCache.get(key) ?? null;

  const stored = readStoredCache()[key];
  if (stored) {
    memoryCache.set(key, stored);
    return stored;
  }

  if (typeof fetch === "undefined" || (typeof navigator !== "undefined" && navigator.onLine === false)) {
    return null;
  }
  // Avoid noisy network requests during Vitest/jsdom runs.
  if (import.meta.env.MODE === "test") return null;

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeout = controller ? window.setTimeout(() => controller.abort(), 6000) : null;

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.lat.toFixed(6)}&lon=${coords.lng.toFixed(6)}&zoom=18&addressdetails=1`;
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller?.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      name?: string;
      display_name?: string;
      address?: Record<string, string | undefined>;
    };
    const a = data.address ?? {};
    const resolved: ResolvedAddress = {
      landmark: data.name || a.amenity || a.building || a.shop || a.tourism || a.university || a.hospital || a.school,
      road: a.road || a.pedestrian || a.footway || a.street,
      neighborhood: a.neighbourhood || a.suburb || a.quarter || a.hamlet || a.village || a.district,
      city: a.city || a.town || a.municipality || a.county,
      region: a.state || a.region,
      country: a.country,
      displayName: data.display_name || "",
    };
    if (!resolved.displayName && !resolved.road && !resolved.neighborhood && !resolved.city) {
      return null;
    }
    memoryCache.set(key, resolved);
    writeStoredCache(key, resolved);
    return resolved;
  } catch {
    return null;
  } finally {
    if (timeout !== null) window.clearTimeout(timeout);
  }
}

export function distanceKm(from: Coords, to: Coords): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round(km * 1000))} m away`;
  return `${km.toFixed(km < 10 ? 1 : 0)} km away`;
}
