import { v } from "convex/values";
import { action, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { ROUTE_CACHE_TTL_MS, fetchRoadRoute, routeCacheKey, type RoadRoute } from "./roadRoute";

const pointValidator = v.object({ lat: v.number(), lng: v.number() });

/**
 * Road distance and path for a pin pair.
 *
 * Runs server-side on purpose: the API key stays private, every quote is
 * cached, and the same figure the customer sees is the one the order mutation
 * later reads back from the cache. A client-supplied distance would be
 * trivially spoofable.
 */
export const getRoadRoute = action({
  args: { pickup: pointValidator, destination: pointValidator },
  handler: async (ctx, args): Promise<RoadRoute> => {
    // Guard the billed call — quotes are for signed-in customers only.
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in to price a delivery");

    const key = routeCacheKey(args.pickup, args.destination);
    const cached = await ctx.runQuery(internal.routing.readRouteCache, { key });
    if (cached) return { ...cached, source: "google" as const };

    const route = await fetchRoadRoute(args.pickup, args.destination);
    if (route.source === "google") {
      await ctx.runMutation(internal.routing.writeRouteCache, {
        key,
        distanceKm: route.distanceKm,
        minutes: route.minutes,
        polyline: route.polyline,
      });
    }
    return route;
  },
});

export const readRouteCache = internalQuery({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const entry = await ctx.db
      .query("route_cache")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    if (!entry || Date.now() - entry.createdAt > ROUTE_CACHE_TTL_MS) return null;
    return { distanceKm: entry.distanceKm, minutes: entry.minutes, polyline: entry.polyline };
  },
});

export const writeRouteCache = internalMutation({
  args: { key: v.string(), distanceKm: v.number(), minutes: v.number(), polyline: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("route_cache")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .unique();
    const record = { ...args, createdAt: Date.now() };
    if (existing) await ctx.db.patch(existing._id, record);
    else await ctx.db.insert("route_cache", record);
  },
});
