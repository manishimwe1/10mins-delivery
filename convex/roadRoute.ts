/**
 * Road routing helpers.
 *
 * A delivery is priced on the road a moto actually rides, not the crow-flies
 * distance. In Kigali the two differ a lot — hills, one-ways and the ring roads
 * mean real distance is commonly 1.3–1.8x the straight line.
 *
 * Google's Routes API supports TWO_WHEELER routing in Rwanda, which matters:
 * moto routes legally differ from car routes.
 *
 * This module is plain TypeScript (no Convex imports) so it can be used from
 * both actions and mutations. Keep it dependency-free.
 */

export type Point = { lat: number; lng: number };

export type RoadRoute = {
  /** Distance along the road, in kilometres. */
  distanceKm: number;
  /** Door-to-door estimate in minutes, including a handover buffer. */
  minutes: number;
  /** Google encoded polyline of the road path. Empty when estimated. */
  polyline: string;
  source: "google" | "estimate";
};

const ROUTES_ENDPOINT = "https://routes.googleapis.com/directions/v2:computeRoutes";

/** Straight line under-reports real riding distance; scale it when we must guess. */
export const DETOUR_FACTOR = 1.4;

/** Minutes added for pickup, handover and parking. */
const HANDOVER_BUFFER_MINUTES = 6;

/** Cached routes go stale as roads and traffic patterns change. */
export const ROUTE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function straightLineKm(a: Point, b: Point) {
  const radius = 6371;
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const value =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

/**
 * Cache key rounded to ~11 m. Pins dragged by a few metres reuse the same
 * route instead of billing another Routes API request.
 */
export function routeCacheKey(pickup: Point, destination: Point) {
  const cell = (value: number) => value.toFixed(4);
  return `${cell(pickup.lat)},${cell(pickup.lng)}>${cell(destination.lat)},${cell(destination.lng)}`;
}

export function estimateMinutes(distanceKm: number) {
  return Math.max(30, Math.ceil(distanceKm * 4));
}

/** Fallback used whenever the Routes API is unavailable. Never throws. */
export function estimateRoadRoute(pickup: Point, destination: Point): RoadRoute {
  const distanceKm = straightLineKm(pickup, destination) * DETOUR_FACTOR;
  return { distanceKm, minutes: estimateMinutes(distanceKm), polyline: "", source: "estimate" };
}

function parseDurationSeconds(duration: unknown) {
  const seconds = Number.parseFloat(String(duration ?? "").replace("s", ""));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

/**
 * Ask Google for the moto route. Degrades to an estimate rather than failing
 * the order — a customer should never be blocked because a third party is down.
 */
export async function fetchRoadRoute(pickup: Point, destination: Point): Promise<RoadRoute> {
  const apiKey = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!apiKey) return estimateRoadRoute(pickup, destination);

  try {
    const response = await fetch(ROUTES_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: pickup.lat, longitude: pickup.lng } } },
        destination: { location: { latLng: { latitude: destination.lat, longitude: destination.lng } } },
        travelMode: "TWO_WHEELER",
        routingPreference: "TRAFFIC_AWARE",
        polylineQuality: "HIGH_QUALITY",
        regionCode: "RW",
        languageCode: "en",
        units: "METRIC",
      }),
    });

    if (!response.ok) return estimateRoadRoute(pickup, destination);
    const payload = (await response.json()) as {
      routes?: Array<{ distanceMeters?: number; duration?: string; polyline?: { encodedPolyline?: string } }>;
    };
    const route = payload.routes?.[0];
    if (!route?.distanceMeters) return estimateRoadRoute(pickup, destination);

    const distanceKm = route.distanceMeters / 1000;
    const seconds = parseDurationSeconds(route.duration);
    return {
      distanceKm,
      minutes: seconds
        ? Math.max(10, Math.ceil(seconds / 60) + HANDOVER_BUFFER_MINUTES)
        : estimateMinutes(distanceKm),
      polyline: route.polyline?.encodedPolyline ?? "",
      source: "google",
    };
  } catch {
    return estimateRoadRoute(pickup, destination);
  }
}
