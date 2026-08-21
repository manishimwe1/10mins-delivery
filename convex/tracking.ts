import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, requireRole } from "./users";

const OPEN_STATUSES = new Set([
  "pending",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "picked_up",
  "out_for_delivery",
]);

/**
 * Record where the rider is right now for one order.
 *
 * One row per order rather than a breadcrumb trail: the customer only ever sees
 * the latest position, and appending a row every few seconds for every active
 * delivery would grow without bound for no benefit. If a route history is
 * wanted later, insert instead of patch and add a `by_order_time` index.
 */
export const updateRiderLocation = mutation({
  args: {
    orderId: v.id("orders"),
    lat: v.number(),
    lng: v.number(),
  },
  handler: async (ctx, args) => {
    const rider = await requireRole(ctx, "delivery_partner");

    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("Order not found");

    // Only the rider carrying this order may report its position.
    if (order.deliveryPartnerId !== rider._id) {
      throw new Error("Not the delivery partner for this order");
    }
    // Stop accepting pings once the job is over.
    if (!OPEN_STATUSES.has(order.status)) return;

    const existing = await ctx.db
      .query("delivery_tracking")
      .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
      .unique();

    const fields = {
      orderId: args.orderId,
      deliveryPartnerId: rider._id,
      currentLocation: { lat: args.lat, lng: args.lng },
      timestamp: Date.now(),
      status: order.status,
    };

    if (existing) {
      await ctx.db.patch(existing._id, fields);
    } else {
      await ctx.db.insert("delivery_tracking", fields);
    }
  },
});

/**
 * Live position of the rider carrying an order.
 *
 * Reactive: Convex pushes a new value to subscribed clients every time the
 * rider reports in, so the customer's map moves without any polling.
 *
 * Readable by the order's customer, the assigned rider, and admins. A guest
 * order (no customerId) is readable by anyone holding the order id, which is
 * how guest checkout tracking has to work.
 */
export const getRiderLocation = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (!order) return null;

    const viewer = await getCurrentUser(ctx);
    if (order.customerId) {
      const allowed =
        viewer &&
        (viewer._id === order.customerId ||
          viewer._id === order.deliveryPartnerId ||
          viewer.role === "admin");
      if (!allowed) return null;
    }

    const tracking = await ctx.db
      .query("delivery_tracking")
      .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
      .unique();

    const rider = order.deliveryPartnerId
      ? await ctx.db.get(order.deliveryPartnerId)
      : null;

    return {
      orderStatus: order.status,
      destination: order.deliveryAddress.coordinates,
      riderName: rider?.name ?? null,
      riderPhone: rider?.phone ?? null,
      // null until the rider's device reports a position.
      location: tracking?.currentLocation ?? null,
      updatedAt: tracking?.timestamp ?? null,
    };
  },
});
