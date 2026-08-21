export type Point = { lat: number; lng: number };
export type PackageSize = "small" | "medium" | "large";

/** Keep in sync with convex/orders.ts — the server is always authoritative. */
export const BASE_FEE_RWF = 1200;
export const PER_KM_RWF = 350;
export const SIZE_CHARGE_RWF: Record<PackageSize, number> = { small: 0, medium: 500, large: 1200 };
export const MAX_DISTANCE_KM = 100;
export const MIN_DISTANCE_KM = 0.05;
/** Straight line under-reports real riding distance — keep in sync with convex/roadRoute.ts. */
export const DETOUR_FACTOR = 1.4;

export function distanceInKm(a: Point, b: Point) {
  const radius = 6371;
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const value = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export function estimateFee(distanceKm: number, size: PackageSize) {
  return Math.ceil((BASE_FEE_RWF + distanceKm * PER_KM_RWF + SIZE_CHARGE_RWF[size]) / 100) * 100;
}

export function estimateMinutes(distanceKm: number) {
  return Math.max(30, Math.ceil(distanceKm * 4));
}

export type RouteQuote = {
  distanceKm: number;
  minutes: number;
  fee: number;
  issue: "too-close" | "too-far" | null;
  /** "google" = measured along real roads, "estimate" = detour-adjusted straight line. */
  source: "google" | "estimate";
};

/**
 * Price a route.
 *
 * `road` is the server-computed road distance when it has arrived; until then
 * we show a detour-adjusted straight line so the panel is never blank. Both are
 * provisional — convex/orders.ts recomputes the fee when the order is created.
 */
export function quoteRoute(
  pickup: Point | null,
  destination: Point | null,
  size: PackageSize,
  road?: { distanceKm: number; minutes: number; source: "google" | "estimate" } | null,
): RouteQuote | null {
  if (!pickup || !destination) return null;
  const straightKm = distanceInKm(pickup, destination);
  const distanceKm = road?.distanceKm ?? straightKm * DETOUR_FACTOR;
  return {
    distanceKm: Math.round(distanceKm * 10) / 10,
    minutes: road?.minutes ?? estimateMinutes(distanceKm),
    fee: estimateFee(distanceKm, size),
    // Judge "same place" on the straight line — a road route between two points
    // metres apart can still be several hundred metres long.
    issue: straightKm < MIN_DISTANCE_KM ? "too-close" : distanceKm > MAX_DISTANCE_KM ? "too-far" : null,
    source: road?.source ?? "estimate",
  };
}
