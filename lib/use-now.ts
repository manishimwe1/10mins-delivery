"use client";

import { useEffect, useState } from "react";

/**
 * A clock that ticks on an interval.
 *
 * Convex freezes `Date.now()` for the duration of a query transaction, so
 * anything time-relative (is this rider's ping still fresh? how long ago was
 * this order placed?) has to be driven by a timestamp passed in from the
 * client. Re-rendering with a new `now` re-runs the query with a new argument.
 *
 * Default cadence is 10s, which is fast enough for presence staleness without
 * invalidating the query cache constantly.
 */
export function useNow(intervalMs = 10_000) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);

  return now;
}

/** "12s ago" / "4m ago" / "2h ago" — compact relative time for dense tables. */
export function timeAgo(timestamp: number | null, now: number) {
  if (timestamp === null) return "never";
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}
