"use client";

import { loadGoogleMaps } from "@/lib/google-maps";
import { AlertTriangle } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export interface LatLng { lat: number; lng: number }
interface DeliveryMapProps { rider: LatLng | null; destination: LatLng | null; riderName?: string | null; className?: string }
const KIGALI = { lat: -1.9441, lng: 30.0619 };
const valid = (point: LatLng | null | undefined): point is LatLng => Boolean(point && Number.isFinite(point.lat) && Number.isFinite(point.lng) && (point.lat !== 0 || point.lng !== 0));

export function DeliveryMap({ rider, destination, riderName, className }: DeliveryMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const riderMarker = useRef<google.maps.Marker | null>(null);
  const destinationMarker = useRef<google.maps.Marker | null>(null);
  const path = useRef<google.maps.Polyline | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    loadGoogleMaps().then((maps) => {
      if (cancelled || !container.current) return;
      map.current = new maps.Map(container.current, { center: valid(rider) ? rider : valid(destination) ? destination : KIGALI, zoom: 14, clickableIcons: false, fullscreenControl: true, mapTypeControl: false, streetViewControl: false, gestureHandling: "cooperative" });
      setReady(true);
    }).catch((cause) => setError(cause instanceof Error ? cause.message : "Map unavailable"));
    return () => { cancelled = true; riderMarker.current?.setMap(null); destinationMarker.current?.setMap(null); path.current?.setMap(null); map.current = null; };
  }, []);

  useEffect(() => {
    if (!ready || !map.current) return;
    if (valid(destination)) {
      if (destinationMarker.current) destinationMarker.current.setPosition(destination);
      else destinationMarker.current = new google.maps.Marker({ map: map.current, position: destination, title: "Delivery destination", label: { text: "D", color: "white", fontWeight: "700" }, icon: { path: google.maps.SymbolPath.CIRCLE, fillColor: "#16a34a", fillOpacity: 1, strokeColor: "white", strokeWeight: 3, scale: 15 } });
    }
    if (valid(rider)) {
      if (riderMarker.current) { riderMarker.current.setPosition(rider); riderMarker.current.setTitle(riderName ?? "Your rider"); }
      else riderMarker.current = new google.maps.Marker({ map: map.current, position: rider, title: riderName ?? "Your rider", label: { text: "R", color: "white", fontWeight: "700" }, icon: { path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW, rotation: 0, fillColor: "#2563eb", fillOpacity: 1, strokeColor: "white", strokeWeight: 2, scale: 7 } });
    }
    if (valid(rider) && valid(destination)) {
      const points = [rider, destination];
      if (path.current) path.current.setPath(points); else path.current = new google.maps.Polyline({ map: map.current, path: points, geodesic: true, strokeColor: "#2563eb", strokeOpacity: 0.8, strokeWeight: 4 });
      const bounds = new google.maps.LatLngBounds(); points.forEach((point) => bounds.extend(point)); map.current.fitBounds(bounds, 64);
    } else if (valid(rider)) map.current.panTo(rider);
  }, [ready, rider, destination, riderName]);

  if (error) return <div className={className ?? "flex h-72 w-full items-center justify-center rounded-lg border border-destructive/30 bg-destructive/5 text-sm text-destructive"}><AlertTriangle className="mr-2 h-4 w-4" />{error}</div>;
  return <div ref={container} className={className ?? "h-72 w-full rounded-lg"} style={{ minHeight: "18rem" }} aria-label="Live rider location on Google Maps" />;
}

export default DeliveryMap;
