"use client";

import { loadGoogleMaps } from "@/lib/google-maps";
import { AlertTriangle, Crosshair, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Point = { lat: number; lng: number };
const KIGALI = { lat: -1.9441, lng: 30.0619 };

type MapPointPickerProps = {
  value: Point | null;
  onChange: (point: Point) => void;
  onAddressChange?: (address: string) => void;
  label: string;
  className?: string;
  allowCurrentLocation?: boolean;
};

export function MapPointPicker({
  value,
  onChange,
  onAddressChange,
  label,
  className = "mt-3 h-44 w-full rounded-xl border",
  allowCurrentLocation = false,
}: MapPointPickerProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const marker = useRef<google.maps.Marker | null>(null);
  const geocoder = useRef<google.maps.Geocoder | null>(null);
  const onChangeRef = useRef(onChange);
  const onAddressChangeRef = useRef(onAddressChange);
  const [ready, setReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
  useEffect(() => { onAddressChangeRef.current = onAddressChange; }, [onAddressChange]);

  const choosePoint = async (point: Point) => {
    setError("");
    onChangeRef.current(point);
    if (!onAddressChangeRef.current || !geocoder.current) return;
    try {
      const response = await geocoder.current.geocode({ location: point, region: "RW" });
      const address = response.results[0]?.formatted_address;
      if (address) onAddressChangeRef.current(address.replace(/, Rwanda$/i, ""));
    } catch {
      // The coordinate is still valid. The customer can enter a landmark when
      // Google has no useful address for this part of Rwanda.
    }
  };

  useEffect(() => {
    let cancelled = false;
    let clickListener: google.maps.MapsEventListener | undefined;
    loadGoogleMaps().then((maps) => {
      if (cancelled || !container.current) return;
      geocoder.current = new maps.Geocoder();
      map.current = new maps.Map(container.current, {
        center: value ?? KIGALI,
        zoom: value ? 16 : 13,
        clickableIcons: false,
        fullscreenControl: false,
        mapTypeControl: false,
        streetViewControl: false,
        gestureHandling: "greedy",
        zoomControlOptions: { position: maps.ControlPosition.RIGHT_BOTTOM },
      });
      clickListener = map.current.addListener("click", (event: google.maps.MapMouseEvent) => {
        const point = event.latLng?.toJSON();
        if (point) void choosePoint(point);
      });
      setReady(true);
    }).catch((cause) => setError(cause instanceof Error ? cause.message : "Map unavailable"));
    return () => {
      cancelled = true;
      clickListener?.remove();
      marker.current?.setMap(null);
      marker.current = null;
      geocoder.current = null;
      map.current = null;
    };
    // Created once; refs keep callbacks fresh and value is synchronized below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready || !value || !map.current) return;
    if (marker.current) marker.current.setPosition(value);
    else marker.current = new google.maps.Marker({
      map: map.current,
      position: value,
      title: label,
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        fillColor: "#22c55e",
        fillOpacity: 1,
        strokeColor: "#ffffff",
        strokeWeight: 4,
        scale: 10,
      },
    });
    map.current.panTo(value);
    if ((map.current.getZoom() ?? 0) < 15) map.current.setZoom(16);
  }, [ready, value, label]);

  const useCurrentLocation = () => {
    if (!navigator.geolocation) return setError("Location is not supported on this device.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        void choosePoint({ lat: coords.latitude, lng: coords.longitude });
        setLocating(false);
      },
      () => {
        setError("Location permission failed. Tap the map to choose the pickup point.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 5_000 },
    );
  };

  return (
    <div className={`relative overflow-hidden bg-muted ${className}`}>
      <div ref={container} className="absolute inset-0" aria-label={`${label} Google map. Tap to set location.`} />
      {!ready && !error && (
        <div className="absolute inset-0 grid place-items-center bg-muted text-sm text-muted-foreground">
          <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading map…</span>
        </div>
      )}
      {error && (
        <div className="absolute inset-x-4 bottom-16 z-10 flex items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-background/95 p-3 text-center text-sm text-destructive shadow-xl">
          <AlertTriangle className="h-4 w-4 shrink-0" />{error}
        </div>
      )}
      {allowCurrentLocation && (
        <button
          type="button"
          onClick={useCurrentLocation}
          disabled={locating || !ready}
          className="absolute bottom-5 left-5 z-10 flex items-center gap-2 rounded-xl border bg-background/95 px-4 py-3 text-sm font-semibold shadow-xl backdrop-blur transition hover:bg-background disabled:opacity-60"
        >
          {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
          Use my current location
        </button>
      )}
    </div>
  );
}
