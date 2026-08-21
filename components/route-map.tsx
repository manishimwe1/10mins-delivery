"use client";

import { loadGoogleMaps } from "@/lib/google-maps";
import type { Point } from "@/lib/delivery-pricing";
import { AlertTriangle, Crosshair, Loader2, Maximize2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export type RoutePin = "pickup" | "destination";
export type NearbyRiderMarker = {
  userId: string;
  name: string;
  vehicleType: string;
  location: Point;
};

const KIGALI = { lat: -1.9441, lng: 30.0619 };
const PICKUP_COLOR = "#22c55e";
const DESTINATION_COLOR = "#ef4444";
const PIN_PATH = "M 0 0 C -1.6 -6.5 -7 -8.5 -7 -14 A 7 7 0 1 1 7 -14 C 7 -8.5 1.6 -6.5 0 0 z";

/** Only roads, water and place names survive — everything else is noise on a delivery map. */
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

/** Stable empty default — a fresh [] per render would re-run the fit effect forever. */
const NO_PATH: Point[] = [];

/** Dashes read as "we're guessing"; the real road route is drawn solid. */
const DASH_ICON: google.maps.IconSequence = {
  icon: { path: "M 0,-1 0,1", strokeColor: PICKUP_COLOR, strokeOpacity: 0.9, strokeWeight: 3, scale: 3 },
  offset: "0",
  repeat: "14px",
};

const isDarkTheme = () => typeof document !== "undefined" && document.documentElement.classList.contains("dark");

const pinIcon = (color: string): google.maps.Symbol => ({
  path: PIN_PATH,
  fillColor: color,
  fillOpacity: 1,
  strokeColor: "#ffffff",
  strokeWeight: 2,
  scale: 1.5,
  anchor: new google.maps.Point(0, 0),
  labelOrigin: new google.maps.Point(0, -14),
});

export function RouteMap({
  pickup,
  destination,
  active,
  onActiveChange,
  onPick,
  onLocate,
  locating = false,
  pickupLocked = false,
  nearbyRiders = [],
  selectedRiderId = null,
  onRiderSelect,
  routePath = NO_PATH,
  className = "h-[300px] lg:h-[420px]",
}: {
  pickup: Point | null;
  destination: Point | null;
  /** Road path from the Routes API. Empty falls back to a dashed straight line. */
  routePath?: Point[];
  active: RoutePin;
  onActiveChange: (pin: RoutePin) => void;
  onPick: (pin: RoutePin, point: Point) => void;
  onLocate?: (pin: RoutePin) => void;
  locating?: boolean;
  pickupLocked?: boolean;
  nearbyRiders?: NearbyRiderMarker[];
  selectedRiderId?: string | null;
  onRiderSelect?: (userId: string) => void;
  className?: string;
}) {
  const hasRoad = routePath.length > 1;
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const markers = useRef<Partial<Record<RoutePin, google.maps.Marker>>>({});
  const line = useRef<google.maps.Polyline | null>(null);
  const riderMarkers = useRef<Map<string, google.maps.Marker>>(new Map());
  const activeRef = useRef(active);
  const pickRef = useRef(onPick);
  const riderSelectRef = useRef(onRiderSelect);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { activeRef.current = active; }, [active]);
  useEffect(() => { pickRef.current = onPick; }, [onPick]);
  useEffect(() => { riderSelectRef.current = onRiderSelect; }, [onRiderSelect]);

  useEffect(() => {
    let cancelled = false;
    let listener: google.maps.MapsEventListener | undefined;
    const markerStore = markers.current;
    loadGoogleMaps()
      .then((maps) => {
        if (cancelled || !container.current) return;
        map.current = new maps.Map(container.current, {
          center: pickup ?? destination ?? KIGALI,
          zoom: pickup || destination ? 15 : 13,
          clickableIcons: false,
          disableDefaultUI: true,
          zoomControl: true,
          zoomControlOptions: { position: maps.ControlPosition.RIGHT_BOTTOM },
          gestureHandling: "greedy",
          styles: isDarkTheme() ? DARK_STYLE : DECLUTTER,
        });
        listener = map.current.addListener("click", (event: google.maps.MapMouseEvent) => {
          const point = event.latLng?.toJSON();
          if (point) pickRef.current(activeRef.current, point);
        });
        setReady(true);
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Map unavailable"));
    return () => {
      cancelled = true;
      listener?.remove();
      Object.values(markerStore).forEach((marker) => marker?.setMap(null));
      riderMarkers.current.forEach((marker) => marker.setMap(null));
      riderMarkers.current.clear();
      markers.current = {};
      line.current?.setMap(null);
      line.current = null;
      map.current = null;
    };
    // Map is created once; pins are synchronised by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow the app's light/dark theme.
  useEffect(() => {
    if (!ready) return;
    const apply = () => map.current?.setOptions({ styles: isDarkTheme() ? DARK_STYLE : DECLUTTER });
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [ready]);

  const fit = useCallback(() => {
    if (!map.current) return;
    // Bound the whole road path, not just the endpoints — a route that loops
    // around a hill can leave the viewport otherwise.
    const routePoints =
      hasRoad && !pickupLocked
        ? routePath
        : ([pickupLocked ? null : pickup, destination].filter(Boolean) as Point[]);
    const riderPoints = !destination ? nearbyRiders.slice(0, 5).map((rider) => rider.location) : [];
    const points = [...routePoints, ...riderPoints];
    if (points.length === 0) return;
    if (points.length === 1) {
      map.current.panTo(points[0]);
      if ((map.current.getZoom() ?? 0) < 15) map.current.setZoom(16);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    points.forEach((point) => bounds.extend(point));
    map.current.fitBounds(bounds, { top: 72, right: 56, bottom: 56, left: 56 });
  }, [pickup, destination, pickupLocked, nearbyRiders, hasRoad, routePath]);

  useEffect(() => {
    if (!ready || !map.current) return;
    const sync = (pin: RoutePin, point: Point | null, color: string) => {
      if (!point) {
        markers.current[pin]?.setMap(null);
        delete markers.current[pin];
        return;
      }
      const existing = markers.current[pin];
      if (existing) return existing.setPosition(point);
      const marker = new google.maps.Marker({
        map: map.current,
        position: point,
        draggable: true,
        title: pin === "pickup" ? "Pickup point — drag to adjust" : "Destination — drag to adjust",
        icon: pinIcon(color),
        zIndex: pin === "destination" ? 2 : 1,
      });
      marker.addListener("dragend", (event: google.maps.MapMouseEvent) => {
        const next = event.latLng?.toJSON();
        if (next) pickRef.current(pin, next);
      });
      markers.current[pin] = marker;
    };
    sync("pickup", pickupLocked ? null : pickup, PICKUP_COLOR);
    sync("destination", destination, DESTINATION_COLOR);

    if (!pickupLocked && pickup && destination) {
      // Solid along the real roads once the Routes API answers; dashed straight
      // line only while that request is still in flight or unavailable.
      const options: google.maps.PolylineOptions = hasRoad
        ? { path: routePath, geodesic: false, strokeColor: PICKUP_COLOR, strokeOpacity: 0.95, strokeWeight: 5, icons: [] }
        : { path: [pickup, destination], geodesic: true, strokeOpacity: 0, strokeWeight: 3, icons: [DASH_ICON] };
      if (line.current) line.current.setOptions(options);
      else line.current = new google.maps.Polyline({ map: map.current, ...options });
    } else {
      line.current?.setMap(null);
      line.current = null;
    }
    fit();
  }, [ready, pickup, destination, pickupLocked, hasRoad, routePath, fit]);

  useEffect(() => {
    if (!ready || !map.current) return;
    const visibleIds = new Set(nearbyRiders.map((rider) => rider.userId));
    riderMarkers.current.forEach((marker, userId) => {
      if (!visibleIds.has(userId)) {
        marker.setMap(null);
        riderMarkers.current.delete(userId);
      }
    });
    nearbyRiders.forEach((rider) => {
      const selected = rider.userId === selectedRiderId;
      const icon: google.maps.Symbol = {
        path: google.maps.SymbolPath.CIRCLE,
        fillColor: selected ? "#22c55e" : "#f59e0b",
        fillOpacity: 1,
        strokeColor: "#ffffff",
        strokeWeight: selected ? 4 : 2,
        scale: selected ? 12 : 10,
      };
      const existing = riderMarkers.current.get(rider.userId);
      if (existing) {
        existing.setPosition(rider.location);
        existing.setIcon(icon);
        existing.setLabel({ text: rider.vehicleType === "bicycle" ? "B" : "M", color: "#111827", fontSize: "10px", fontWeight: "800" });
        return;
      }
      const marker = new google.maps.Marker({
        map: map.current,
        position: rider.location,
        title: `${rider.name} · ${rider.vehicleType}`,
        icon,
        label: { text: rider.vehicleType === "bicycle" ? "B" : "M", color: "#111827", fontSize: "10px", fontWeight: "800" },
        zIndex: selected ? 6 : 3,
      });
      marker.addListener("click", () => riderSelectRef.current?.(rider.userId));
      riderMarkers.current.set(rider.userId, marker);
    });
  }, [ready, nearbyRiders, selectedRiderId]);

  if (error)
    return (
      <div className={`flex items-center justify-center gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center text-sm text-destructive ${className}`}>
        <AlertTriangle className="h-4 w-4 shrink-0" />
        {error}
      </div>
    );

  return (
    <div className={`group/map relative overflow-hidden rounded-2xl border bg-muted shadow-[0_24px_80px_-36px_rgba(0,0,0,0.55)] ${className}`}>
      <div ref={container} className="absolute inset-0" aria-label="Delivery route map. Tap to place the active pin." />

      {!ready && (
        <div className="absolute inset-0 grid place-items-center bg-muted text-sm text-muted-foreground">
          <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading map…</span>
        </div>
      )}

      {!pickupLocked && (
        <div className="pointer-events-auto absolute inset-x-3 top-3 flex rounded-[18px] border border-white/40 bg-background/88 p-1.5 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.45)] backdrop-blur-xl lg:inset-x-5 lg:top-5">
          {(["pickup", "destination"] as const).map((pin) => {
            const isActive = active === pin;
            const isSet = pin === "pickup" ? Boolean(pickup) : Boolean(destination);
            return (
              <button
                key={pin}
                type="button"
                onClick={() => onActiveChange(pin)}
                aria-pressed={isActive}
                className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[13px] px-3 py-2 text-xs font-semibold capitalize transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.97] ${isActive ? "bg-foreground text-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: pin === "pickup" ? PICKUP_COLOR : DESTINATION_COLOR, opacity: isSet ? 1 : 0.35 }} />
                {pin}
                <span className={`text-[10px] font-medium ${isActive ? "opacity-70" : "opacity-0"}`}>{isSet ? "· set" : "· tap map"}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="absolute bottom-40 left-3 flex gap-2 sm:bottom-3 lg:bottom-5 lg:left-5">
        {onLocate && (
          <button
            type="button"
            onClick={() => onLocate(active)}
            disabled={locating}
            className="flex min-h-11 items-center gap-2 rounded-2xl border border-white/40 bg-background/90 px-4 py-2 text-xs font-semibold shadow-lg backdrop-blur-xl transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] hover:bg-background disabled:opacity-60"
          >
            {locating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Crosshair className="h-3.5 w-3.5" />}
            Use my location
          </button>
        )}
        {(pickup || destination) && (
          <button
            type="button"
            onClick={fit}
            title="Fit route"
            aria-label="Fit route in view"
            className="grid h-11 w-11 place-items-center rounded-2xl border border-white/40 bg-background/90 shadow-lg backdrop-blur-xl transition-[transform,background-color] duration-150 ease-out active:scale-[0.95] hover:bg-background"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-3 bottom-20 rounded-[22px] border border-white/40 bg-background/92 p-3 shadow-[0_18px_50px_-18px_rgba(0,0,0,0.65)] backdrop-blur-2xl sm:hidden">
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-muted-foreground/25" />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight">
              {active === "pickup" ? "Where should we collect?" : "Where should we deliver?"}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {active === "pickup" ? (pickup ? "Pickup pinned — tap to adjust" : "Tap anywhere on the map") : (destination ? "Destination pinned — tap to adjust" : "Tap anywhere on the map")}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-primary/12 px-3 py-1.5 text-[11px] font-bold text-primary">
            {[pickup, destination].filter(Boolean).length}/2 set
          </span>
        </div>
      </div>
    </div>
  );
}

export default RouteMap;
