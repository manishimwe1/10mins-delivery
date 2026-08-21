"use client";

import { api } from "@/convex/_generated/api";
import { useAction } from "convex/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Point } from "./delivery-pricing";
import { decodePolyline, type RoadRoute } from "./road-route";

/** Routes API is billed per request — never fire while a pin is still moving. */
const DEBOUNCE_MS = 600;

export type RoadRouteState = {
  route: RoadRoute | null;
  /** Decoded road path, ready to hand to a Polyline. */
  path: Point[];
  loading: boolean;
};

/**
 * Road route between two pins, recomputed only once the pins settle.
 *
 * Returns the previous route while a new one is in flight so the quote panel
 * and the drawn line don't flicker between values.
 */
export function useRoadRoute(pickup: Point | null, destination: Point | null): RoadRouteState {
  const computeRoute = useAction(api.routing.getRoadRoute);
  const [route, setRoute] = useState<RoadRoute | null>(null);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);

  const pickupLat = pickup?.lat;
  const pickupLng = pickup?.lng;
  const destinationLat = destination?.lat;
  const destinationLng = destination?.lng;

  useEffect(() => {
    if (pickupLat === undefined || pickupLng === undefined || destinationLat === undefined || destinationLng === undefined) {
      setRoute(null);
      setLoading(false);
      return;
    }

    const id = ++requestId.current;
    setLoading(true);
    const timer = window.setTimeout(() => {
      computeRoute({
        pickup: { lat: pickupLat, lng: pickupLng },
        destination: { lat: destinationLat, lng: destinationLng },
      })
        .then((next) => {
          if (id !== requestId.current) return;
          setRoute(next);
          setLoading(false);
        })
        .catch(() => {
          // Quote falls back to the detour estimate; no need to alarm the customer.
          if (id !== requestId.current) return;
          setRoute(null);
          setLoading(false);
        });
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [pickupLat, pickupLng, destinationLat, destinationLng, computeRoute]);

  const path = useMemo(() => decodePolyline(route?.polyline ?? ""), [route?.polyline]);

  return { route, path, loading };
}
