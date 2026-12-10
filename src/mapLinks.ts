/** Opens the spot on OpenStreetMap. */
export const mapLink = (lat: number, lng: number) =>
  `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lng.toFixed(6)}#map=18/${lat.toFixed(6)}/${lng.toFixed(6)}`;

/** Driving directions to the spot (OpenStreetMap's route planner, which uses OSRM). */
export const directionsLink = (lat: number, lng: number, from?: { lat: number; lng: number } | null) =>
  from
    ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(`${from.lat.toFixed(6)},${from.lng.toFixed(6)};${lat.toFixed(6)},${lng.toFixed(6)}`)}`
    : `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(`;${lat.toFixed(6)},${lng.toFixed(6)}`)}`;

/** Opens the pinned spot directly in Google Maps (web or native mobile app). */
export const googleMapsLink = (lat: number, lng: number) =>
  `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;

/** Launches turn-by-turn navigation in Google Maps directly to the pinned spot. */
export const googleMapsDirectionsLink = (
  lat: number,
  lng: number,
  from?: { lat: number; lng: number } | null
) =>
  from
    ? `https://www.google.com/maps/dir/?api=1&origin=${from.lat.toFixed(6)},${from.lng.toFixed(6)}&destination=${lat.toFixed(6)},${lng.toFixed(6)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;

/** Fallback map link when only a kebele/place description is provided (no exact GPS pin). */
export const areaMapSearchLink = (area: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${area}, Dilla, Ethiopia`)}`;
