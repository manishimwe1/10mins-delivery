"use client"

import { useEffect, useRef, useState } from "react"
import { useMutation } from "convex/react"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { MapPin, MapPinOff } from "lucide-react"

/** Don't write to Convex more often than this, however chatty the GPS is. */
const MIN_INTERVAL_MS = 8000

/** Ignore jitter below this; roughly 10 m at Kigali's latitude. */
const MIN_MOVE_DEGREES = 0.0001

interface RiderLocationReporterProps {
  /** Orders this rider is currently carrying. */
  activeOrderIds: Id<"orders">[]
  enabled?: boolean
}

/**
 * Streams the rider's position to Convex while they have live deliveries.
 *
 * `watchPosition` fires as often as the device likes, so writes are throttled
 * and near-identical positions dropped — otherwise every rider would generate a
 * mutation per second each, and the customer's map gains nothing from it.
 *
 * Renders a small status line so the rider can see whether tracking is working;
 * silent location failure would be worse than none at all.
 */
export function RiderLocationReporter({
  activeOrderIds,
  enabled = true,
}: RiderLocationReporterProps) {
  const updateRiderLocation = useMutation(api.tracking.updateRiderLocation)
  const updatePresence = useMutation(api.couriers.updatePresence)
  const [error, setError] = useState<string | null>(null)
  const [lastSent, setLastSent] = useState<number | null>(null)

  const lastSentAt = useRef(0)
  const lastPos = useRef<{ lat: number; lng: number } | null>(null)

  // Keep the ids in a ref so the geolocation watch isn't torn down and rebuilt
  // every time the order list re-renders with the same contents.
  const orderIdsRef = useRef(activeOrderIds)
  orderIdsRef.current = activeOrderIds

  const hasActive = activeOrderIds.length > 0

  useEffect(() => {
    if (!enabled) return

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("This device can't share location.")
      return
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setError(null)
        const { latitude: lat, longitude: lng } = position.coords
        const now = Date.now()

        if (now - lastSentAt.current < MIN_INTERVAL_MS) return

        const previous = lastPos.current
        if (
          previous &&
          Math.abs(previous.lat - lat) < MIN_MOVE_DEGREES &&
          Math.abs(previous.lng - lng) < MIN_MOVE_DEGREES
        ) {
          return
        }

        lastSentAt.current = now
        lastPos.current = { lat, lng }

        // One write per order — a rider may be carrying several at once.
        Promise.all([
          updatePresence({ location: { lat, lng } }),
          ...orderIdsRef.current.map((orderId) =>
            updateRiderLocation({ orderId, lat, lng })
          ),
        ])
          .then(() => setLastSent(now))
          .catch((err) => {
            console.error("Failed to report location:", err)
            setError("Couldn't send your location.")
          })
      },
      (err) => {
        setError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied — customers can't track you."
            : "Couldn't read your location."
        )
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    )

    return () => navigator.geolocation.clearWatch(watchId)
  }, [enabled, updatePresence, updateRiderLocation])

  if (!enabled) return null

  return (
    <div className="flex items-center gap-2 text-xs">
      {error ? (
        <>
          <MapPinOff className="h-3.5 w-3.5 text-red-500" />
          <span className="text-red-500">{error}</span>
        </>
      ) : (
        <>
          <MapPin className="h-3.5 w-3.5 text-green-500" />
          <span className="text-muted-foreground">
            {lastSent
              ? `Sharing location · updated ${new Date(lastSent).toLocaleTimeString()}`
              : "Starting location sharing…"}
          </span>
        </>
      )}
    </div>
  )
}
