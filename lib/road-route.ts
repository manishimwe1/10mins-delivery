import type { Point } from "./delivery-pricing";

export type RoadRoute = {
  distanceKm: number;
  minutes: number;
  polyline: string;
  source: "google" | "estimate";
};

/**
 * Decode a Google encoded polyline into map points.
 *
 * Hand-rolled rather than pulling in the Maps `geometry` library — that would
 * add a second script fetch on every page that shows a map, for 25 lines.
 * Algorithm: https://developers.google.com/maps/documentation/utilities/polylinealgorithm
 */
export function decodePolyline(encoded: string): Point[] {
  if (!encoded) return [];
  const points: Point[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    for (const axis of ["lat", "lng"] as const) {
      let result = 0;
      let shift = 0;
      let byte: number;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === "lat") lat += delta;
      else lng += delta;
    }
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }

  return points;
}
