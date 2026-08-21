"use client";

import { loadGoogleMaps } from "@/lib/google-maps";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export type FleetPresence = "live" | "idle" | "offline";

export interface FleetRider {
  _id: string;
  name: string;
  presence: FleetPresence;
  vehicleType: string | null;
  location: { lat: number; lng: number } | null;
  activeDeliveries: number;
  currentOrder: {
    destination: { lat: number; lng: number };
    destinationLabel: string;
  } | null;
}

const KIGALI = { lat: -1.9441, lng: 30.0619 };

const PRESENCE_COLOR: Record<FleetPresence, string> = {
  live: "#22c55e",
  idle: "#f59e0b",
  offline: "#64748b",
};

/** Roads, water and place names only — everything else is noise on a fleet map. */
const DECLUTTER: google.maps.MapTypeStyle[] = [
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.land_parcel", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.neighborhood", stylers: [{ visibility: "off" }] },
];

const DARK_STYLE: google.maps.MapTypeStyle[] = [
  ...DECLUTTER,
  { elementType: "geometry", stylers: [{ color: "#1b1d21" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8a8f98" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#141519" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2a2d33" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#32363d" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#3d434b" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#121417" }] },
  { featureType: "landscape.natural", elementType: "geometry", stylers: [{ color: "#1f2621" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#30343a" }] },
];

const isDarkTheme = () =>
  typeof document !== "undefined" &&
  document.documentElement.classList.contains("dark");

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "R";

const valid = (point: { lat: number; lng: number } | null | undefined) =>
  Boolean(
    point &&
      Number.isFinite(point.lat) &&
      Number.isFinite(point.lng) &&
      (point.lat !== 0 || point.lng !== 0)
  );

const riderIcon = (
  presence: FleetPresence,
  selected: boolean
): google.maps.Symbol => ({
  path: google.maps.SymbolPath.CIRCLE,
  fillColor: PRESENCE_COLOR[presence],
  fillOpacity: presence === "offline" ? 0.55 : 1,
  strokeColor: selected ? "#ffffff" : "rgba(255,255,255,0.85)",
  strokeWeight: selected ? 4 : 2,
  scale: selected ? 16 : 13,
});

/** Bearing in degrees so a moving marker can point where it is heading. */
function bearing(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(to.lng - from.lng)) * Math.cos(toRad(to.lat));
  const x =
    Math.cos(toRad(from.lat)) * Math.sin(toRad(to.lat)) -
    Math.sin(toRad(from.lat)) *
      Math.cos(toRad(to.lat)) *
      Math.cos(toRad(to.lng - from.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/**
 * Live fleet map.
 *
 * Riders arrive from a reactive Convex query, so this component's only job is
 * to reconcile the marker set against the latest snapshot. Positions are
 * tweened between pings (they land every ~15s) so markers glide instead of
 * teleporting, which is what makes the map read as "live".
 */
export function FleetMap({
  riders,
  selectedRiderId = null,
  onSelectRider,
  className = "h-[420px] w-full",
}: {
  riders: FleetRider[];
  selectedRiderId?: string | null;
  onSelectRider?: (riderId: string) => void;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const markers = useRef<Map<string, google.maps.Marker>>(new Map());
  const animations = useRef<Map<string, number>>(new Map());
  const routeLine = useRef<google.maps.Polyline | null>(null);
  const destinationMarker = useRef<google.maps.Marker | null>(null);
  const selectRef = useRef(onSelectRider);
  const hasFitted = useRef(false);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  selectRef.current = onSelectRider;

  const placed = useMemo(
    () => riders.filter((rider) => valid(rider.location)),
    [riders]
  );

  // Boot the map once. Every later update mutates markers in place — tearing
  // the map down on each render would restart tiles and lose the viewport.
  useEffect(() => {
    let cancelled = false;
    loadGoogleMaps()
      .then((maps) => {
        if (cancelled || !container.current) return;
        map.current = new maps.Map(container.current, {
          center: KIGALI,
          zoom: 13,
          clickableIcons: false,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          gestureHandling: "greedy",
          styles: isDarkTheme() ? DARK_STYLE : DECLUTTER,
        });
        setReady(true);
      })
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : "Map unavailable")
      );

    const currentMarkers = markers.current;
    const currentAnimations = animations.current;
    return () => {
      cancelled = true;
      currentAnimations.forEach((frame) => cancelAnimationFrame(frame));
      currentAnimations.clear();
      currentMarkers.forEach((marker) => marker.setMap(null));
      currentMarkers.clear();
      routeLine.current?.setMap(null);
      destinationMarker.current?.setMap(null);
      map.current = null;
    };
  }, []);

  // Reconcile markers against the latest rider snapshot.
  useEffect(() => {
    if (!ready || !map.current) return;
    const instance = map.current;
    const seen = new Set<string>();

    for (const rider of placed) {
      const next = rider.location!;
      seen.add(rider._id);
      const selected = rider._id === selectedRiderId;
      const existing = markers.current.get(rider._id);

      if (!existing) {
        const marker = new google.maps.Marker({
          map: instance,
          position: next,
          title: `${rider.name} · ${rider.presence}`,
          icon: riderIcon(rider.presence, selected),
          label: {
            text: initials(rider.name),
            color: "#ffffff",
            fontSize: "10px",
            fontWeight: "700",
          },
          zIndex: selected ? 999 : rider.presence === "live" ? 500 : 100,
        });
        marker.addListener("click", () => selectRef.current?.(rider._id));
        markers.current.set(rider._id, marker);
        continue;
      }

      existing.setIcon(riderIcon(rider.presence, selected));
      existing.setTitle(`${rider.name} · ${rider.presence}`);
      existing.setZIndex(
        selected ? 999 : rider.presence === "live" ? 500 : 100
      );

      const current = existing.getPosition();
      if (!current) {
        existing.setPosition(next);
        continue;
      }

      const from = { lat: current.lat(), lng: current.lng() };
      const moved =
        Math.abs(from.lat - next.lat) > 1e-7 ||
        Math.abs(from.lng - next.lng) > 1e-7;
      if (!moved) continue;

      // Long jumps (rider came back online somewhere else) snap rather than
      // sliding across the city for a second.
      const far =
        Math.abs(from.lat - next.lat) > 0.05 ||
        Math.abs(from.lng - next.lng) > 0.05;
      if (far) {
        existing.setPosition(next);
        continue;
      }

      const previousFrame = animations.current.get(rider._id);
      if (previousFrame) cancelAnimationFrame(previousFrame);

      existing.setTitle(
        `${rider.name} · ${rider.presence} · heading ${Math.round(
          bearing(from, next)
        )}°`
      );

      const startedAt = performance.now();
      const DURATION = 900;
      const step = (timestamp: number) => {
        const progress = Math.min(1, (timestamp - startedAt) / DURATION);
        // Ease-out so the marker settles instead of stopping dead.
        const eased = 1 - Math.pow(1 - progress, 3);
        existing.setPosition({
          lat: from.lat + (next.lat - from.lat) * eased,
          lng: from.lng + (next.lng - from.lng) * eased,
        });
        if (progress < 1) {
          animations.current.set(rider._id, requestAnimationFrame(step));
        } else {
          animations.current.delete(rider._id);
        }
      };
      animations.current.set(rider._id, requestAnimationFrame(step));
    }

    // Drop markers for riders that stopped reporting entirely.
    for (const [riderId, marker] of markers.current) {
      if (seen.has(riderId)) continue;
      const frame = animations.current.get(riderId);
      if (frame) cancelAnimationFrame(frame);
      animations.current.delete(riderId);
      marker.setMap(null);
      markers.current.delete(riderId);
    }

    // Frame the whole fleet the first time positions arrive, then leave the
    // viewport alone so an admin panning around isn't yanked back every ping.
    if (!hasFitted.current && placed.length > 0) {
      hasFitted.current = true;
      if (placed.length === 1) {
        instance.setCenter(placed[0].location!);
        instance.setZoom(15);
      } else {
        const bounds = new google.maps.LatLngBounds();
        placed.forEach((rider) => bounds.extend(rider.location!));
        instance.fitBounds(bounds, 72);
      }
    }
  }, [ready, placed, selectedRiderId]);

  // Selected rider: centre on them and draw their live job.
  useEffect(() => {
    if (!ready || !map.current) return;
    const instance = map.current;
    const selected = placed.find((rider) => rider._id === selectedRiderId);

    if (!selected) {
      routeLine.current?.setMap(null);
      routeLine.current = null;
      destinationMarker.current?.setMap(null);
      destinationMarker.current = null;
      return;
    }

    const destination = selected.currentOrder?.destination ?? null;

    if (valid(destination)) {
      const points = [selected.location!, destination!];
      if (routeLine.current) routeLine.current.setPath(points);
      else
        routeLine.current = new google.maps.Polyline({
          map: instance,
          path: points,
          geodesic: true,
          strokeColor: "#2563eb",
          strokeOpacity: 0.85,
          strokeWeight: 4,
        });

      if (destinationMarker.current)
        destinationMarker.current.setPosition(destination!);
      else
        destinationMarker.current = new google.maps.Marker({
          map: instance,
          position: destination!,
          title: selected.currentOrder?.destinationLabel ?? "Drop-off",
          label: { text: "D", color: "#ffffff", fontWeight: "700", fontSize: "10px" },
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            fillColor: "#ef4444",
            fillOpacity: 1,
            strokeColor: "#ffffff",
            strokeWeight: 2,
            scale: 13,
          },
        });

      const bounds = new google.maps.LatLngBounds();
      points.forEach((point) => bounds.extend(point));
      instance.fitBounds(bounds, 96);
    } else {
      routeLine.current?.setMap(null);
      routeLine.current = null;
      destinationMarker.current?.setMap(null);
      destinationMarker.current = null;
      instance.panTo(selected.location!);
      if ((instance.getZoom() ?? 13) < 15) instance.setZoom(15);
    }
  }, [ready, placed, selectedRiderId]);

  if (error) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center text-sm text-destructive ${className}`}
      >
        <AlertTriangle className="mr-2 h-4 w-4 shrink-0" />
        {error}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-xl border ${className}`}>
      <div
        ref={container}
        className="h-full w-full"
        aria-label="Live fleet positions on Google Maps"
      />

      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted/40 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading map…
        </div>
      )}

      {ready && placed.length === 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 mx-auto w-fit rounded-full border bg-background/90 px-4 py-2 text-xs text-muted-foreground shadow-sm backdrop-blur">
          No rider is reporting a position right now
        </div>
      )}

      {ready && (
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-2 rounded-lg border bg-background/85 px-3 py-2 text-[11px] shadow-sm backdrop-blur">
          {(["live", "idle", "offline"] as const).map((state) => (
            <span key={state} className="flex items-center gap-1.5 capitalize">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: PRESENCE_COLOR[state] }}
              />
              {state}
              <span className="text-muted-foreground">
                {placed.filter((rider) => rider.presence === state).length}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default FleetMap;
