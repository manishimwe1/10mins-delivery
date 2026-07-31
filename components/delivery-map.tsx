"use client"

import { useEffect, useRef } from "react"
import type * as L from "leaflet"
// Tile positioning breaks without Leaflet's stylesheet. Safe at module scope —
// it's a style side-effect only, no window access.
import "leaflet/dist/leaflet.css"

export interface LatLng {
  lat: number
  lng: number
}

interface DeliveryMapProps {
  /** Rider's current position; null until their device has reported one. */
  rider: LatLng | null
  /** Delivery address. Ignored when it's the unset 0,0 placeholder. */
  destination: LatLng | null
  riderName?: string | null
  className?: string
}

/** Kigali city centre — a sane view before any real coordinate arrives. */
const FALLBACK_CENTER: LatLng = { lat: -1.9441, lng: 30.0619 }

/** Checkout currently stores 0,0 when it has no geocoded address. */
const isRealCoord = (p: LatLng | null | undefined): p is LatLng =>
  !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && (p.lat !== 0 || p.lng !== 0)

function divIcon(leaflet: typeof L, emoji: string, ring: string) {
  return leaflet.divIcon({
    className: "",
    html: `<div style="
      display:flex;align-items:center;justify-content:center;
      width:34px;height:34px;border-radius:9999px;
      background:#fff;border:3px solid ${ring};
      box-shadow:0 2px 6px rgba(0,0,0,.3);font-size:16px;
    ">${emoji}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  })
}

/**
 * Live delivery map, Leaflet over OpenStreetMap tiles.
 *
 * OSM needs no API key and no billing, so this works as soon as it's rendered.
 * Swapping to Google Maps later means replacing this file only — the props are
 * deliberately provider-agnostic.
 *
 * Leaflet touches `window` on import, so it's loaded dynamically inside an
 * effect rather than at module scope, which would break the server render.
 */
export function DeliveryMap({
  rider,
  destination,
  riderName,
  className,
}: DeliveryMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const riderMarkerRef = useRef<L.Marker | null>(null)
  const destMarkerRef = useRef<L.Marker | null>(null)
  const lineRef = useRef<L.Polyline | null>(null)
  const leafletRef = useRef<typeof L | null>(null)

  // Create the map once.
  useEffect(() => {
    let cancelled = false

    ;(async () => {
      const leaflet = (await import("leaflet")).default
      if (cancelled || !containerRef.current || mapRef.current) return

      leafletRef.current = leaflet

      const start = isRealCoord(rider)
        ? rider
        : isRealCoord(destination)
          ? destination
          : FALLBACK_CENTER

      const map = leaflet.map(containerRef.current, {
        center: [start.lat, start.lng],
        zoom: 14,
        scrollWheelZoom: false,
      })

      leaflet
        .tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19,
        })
        .addTo(map)

      mapRef.current = map
    })()

    return () => {
      cancelled = true
      mapRef.current?.remove()
      mapRef.current = null
      riderMarkerRef.current = null
      destMarkerRef.current = null
      lineRef.current = null
    }
    // Intentionally empty: the map is created once, markers update below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep markers, the connecting line and the viewport in sync.
  useEffect(() => {
    const map = mapRef.current
    const leaflet = leafletRef.current
    if (!map || !leaflet) return

    if (isRealCoord(destination)) {
      const pos: L.LatLngExpression = [destination.lat, destination.lng]
      if (destMarkerRef.current) {
        destMarkerRef.current.setLatLng(pos)
      } else {
        destMarkerRef.current = leaflet
          .marker(pos, { icon: divIcon(leaflet, "🏠", "#16a34a") })
          .addTo(map)
          .bindPopup("Delivery address")
      }
    }

    if (isRealCoord(rider)) {
      const pos: L.LatLngExpression = [rider.lat, rider.lng]
      if (riderMarkerRef.current) {
        riderMarkerRef.current.setLatLng(pos)
      } else {
        riderMarkerRef.current = leaflet
          .marker(pos, { icon: divIcon(leaflet, "🛵", "#2563eb") })
          .addTo(map)
      }
      riderMarkerRef.current.bindPopup(riderName ?? "Your rider")
    }

    // Straight line between the two — an indication of direction, not a route.
    // A real road path needs a routing service (see the roadmap).
    if (isRealCoord(rider) && isRealCoord(destination)) {
      const pts: L.LatLngExpression[] = [
        [rider.lat, rider.lng],
        [destination.lat, destination.lng],
      ]
      if (lineRef.current) {
        lineRef.current.setLatLngs(pts)
      } else {
        lineRef.current = leaflet
          .polyline(pts, { color: "#2563eb", weight: 3, dashArray: "6 8" })
          .addTo(map)
      }
      map.fitBounds(leaflet.latLngBounds(pts).pad(0.35))
    } else if (isRealCoord(rider)) {
      map.setView([rider.lat, rider.lng], map.getZoom())
    }
  }, [rider, destination, riderName])

  return (
    <div
      ref={containerRef}
      className={className ?? "h-72 w-full rounded-lg z-0"}
      // Leaflet needs a concrete height before it will render tiles.
      style={{ minHeight: "18rem" }}
    />
  )
}

export default DeliveryMap
