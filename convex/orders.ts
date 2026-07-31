import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { getCurrentUser } from "./users";

export const createOrder = mutation({
  args: {
    items: v.array(v.object({
      productId: v.id("products"),
      quantity: v.number(),
      price: v.number(),
    })),
    deliveryAddress: v.object({
      street: v.string(),
      city: v.string(),
      zipCode: v.string(),
      coordinates: v.object({
        lat: v.number(),
        lng: v.number(),
      }),
    }),
    contactName: v.optional(v.string()),
    contactPhone: v.optional(v.string()),
    notes: v.optional(v.string()),
    paymentMethod: v.optional(
      v.union(v.literal("cash"), v.literal("mobile_money"))
    ),
  },
  handler: async (ctx, args) => {
    // Resolve the signed-in customer (null for guest checkout).
    const user = await getCurrentUser(ctx);
    // Find nearest fulfillment hub
    // const hubs = await ctx.db.query("fulfillment_hubs")
    //   .filter(q => q.eq(q.field("isActive"), true))
    //   .collect();
    
    // // Simple distance calculation (in real app, use proper geolocation)
    // const nearestHub = hubs.reduce((closest, hub) => {
    //   const distance = Math.sqrt(
    //     Math.pow(hub.coordinates.lat - args.deliveryAddress.coordinates.lat, 2) +
    //     Math.pow(hub.coordinates.lng - args.deliveryAddress.coordinates.lng, 2)
    //   );
    //   return !closest || distance < closest.distance 
    //     ? { hub, distance } 
    //     : closest;
    // }, null as { hub: any, distance: number } | null);

    // if (!nearestHub) {
    //   throw new Error("No fulfillment hub available in your area");
    // }

    const totalAmount = args.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const estimatedDeliveryTime = Date.now() + (10 * 60 * 1000); // 10 minutes from now

    const orderId = await ctx.db.insert("orders", {
      customerId: user?._id,
      contactName: args.contactName,
      contactPhone: args.contactPhone,
      items: args.items,
      totalAmount,
      deliveryAddress: args.deliveryAddress,
      status: "pending",
      // hubId: nearestHub.hub._id,
      estimatedDeliveryTime,
      notes: args.notes,
      paymentMethod: args.paymentMethod,
      paymentStatus: "pending",
    });

    return orderId;
  },
});

// Single order for the customer's tracking page. Product names are resolved
// here so the UI doesn't have to fetch the whole catalogue to label two items.
export const getOrderById = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (!order) return null;

    return {
      ...order,
      items: await Promise.all(
        order.items.map(async (it) => {
          const product = await ctx.db.get(it.productId);
          return { ...it, name: product?.name ?? "Item" };
        })
      ),
    };
  },
});

export const getOrdersByCustomer = query({
  args: { customerId: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db.query("orders")
      .withIndex("by_customer", q => q.eq("customerId", args.customerId))
      .order("desc")
      .collect();
  },
});

// Orders belonging to the currently signed-in customer.
export const getMyOrders = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    return await ctx.db.query("orders")
      .withIndex("by_customer", q => q.eq("customerId", user._id))
      .order("desc")
      .collect();
  },
});

// All orders (admin dashboard — full history, newest first).
export const getAllOrders = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("orders").order("desc").collect();
  },
});

// Admin board: every order, newest first, with customer / rider / product
// names resolved server-side so the dashboard renders without extra joins.
export const getAdminOrders = query({
  args: {},
  handler: async (ctx) => {
    const orders = await ctx.db.query("orders").order("desc").collect();

    // Cache lookups so N orders from the same customer cost one read.
    const userCache = new Map<string, Doc<"users"> | null>();
    const getUser = async (id: Id<"users">) => {
      const hit = userCache.get(id);
      if (hit !== undefined) return hit;
      const doc = await ctx.db.get(id);
      userCache.set(id, doc);
      return doc;
    };

    return await Promise.all(
      orders.map(async (order) => {
        const customer = order.customerId
          ? await getUser(order.customerId)
          : null;
        const rider = order.deliveryPartnerId
          ? await getUser(order.deliveryPartnerId)
          : null;

        const items = await Promise.all(
          order.items.map(async (it) => {
            const product = await ctx.db.get(it.productId);
            return { ...it, name: product?.name ?? "Item" };
          })
        );

        return {
          ...order,
          items,
          customerName:
            order.contactName ?? customer?.name ?? "Guest customer",
          customerPhone: order.contactPhone ?? customer?.phone ?? "—",
          riderName: rider?.name ?? null,
        };
      })
    );
  },
});

// Admin assigns an order to a rider. Advances the order to `ready_for_pickup`
// if it hasn't reached that stage yet, so it lands in the rider's active list.
export const assignRider = mutation({
  args: {
    orderId: v.id("orders"),
    deliveryPartnerId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("Order not found");
    if (order.status === "delivered" || order.status === "cancelled") {
      throw new Error("Cannot assign a rider to a closed order");
    }

    const rider = await ctx.db.get(args.deliveryPartnerId);
    if (!rider || rider.role !== "delivery_partner") {
      throw new Error("Selected user is not a delivery partner");
    }

    const PRE_PICKUP = ["pending", "confirmed", "preparing"];
    await ctx.db.patch(args.orderId, {
      deliveryPartnerId: args.deliveryPartnerId,
      ...(PRE_PICKUP.includes(order.status)
        ? { status: "ready_for_pickup" as const }
        : {}),
    });
  },
});

const OPEN_STATUSES = new Set([
  "pending",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "picked_up",
  "out_for_delivery",
]);

// Rider board: unassigned jobs, this rider's active jobs, and completed today.
// Item names are resolved server-side so the UI doesn't have to join products.
export const getRiderBoard = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) {
      return { available: [], active: [], completed: [], rider: null };
    }

    const enrich = async (order: Doc<"orders">) => ({
      ...order,
      items: await Promise.all(
        order.items.map(async (it) => {
          const product = await ctx.db.get(it.productId);
          return { ...it, name: product?.name ?? "Item" };
        })
      ),
    });

    const orders = await ctx.db.query("orders").order("desc").collect();

    const available = [];
    const active = [];
    const completed = [];
    for (const o of orders) {
      if (!o.deliveryPartnerId && OPEN_STATUSES.has(o.status)) {
        available.push(o);
      } else if (o.deliveryPartnerId === user._id && OPEN_STATUSES.has(o.status)) {
        active.push(o);
      } else if (o.deliveryPartnerId === user._id && o.status === "delivered") {
        completed.push(o);
      }
    }

    return {
      available: await Promise.all(available.map(enrich)),
      active: await Promise.all(active.map(enrich)),
      completed: await Promise.all(completed.map(enrich)),
      rider: { id: user._id, name: user.name },
    };
  },
});

export const getActiveOrders = query({
  handler: async (ctx) => {
    return await ctx.db.query("orders")
      .withIndex("by_status")
      .filter(q => q.neq(q.field("status"), "delivered"))
      .filter(q => q.neq(q.field("status"), "cancelled"))
      .collect();
  },
});

export const updateOrderStatus = mutation({
  args: {
    orderId: v.id("orders"),
    status: v.union(
      v.literal("confirmed"),
      v.literal("preparing"),
      v.literal("ready_for_pickup"),
      v.literal("picked_up"),
      v.literal("out_for_delivery"),
      v.literal("delivered"),
      v.literal("cancelled")
    ),
    deliveryPartnerId: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    const updateData: any = { status: args.status };
    
    if (args.deliveryPartnerId) {
      updateData.deliveryPartnerId = args.deliveryPartnerId;
    }
    
    if (args.status === "delivered") {
      updateData.actualDeliveryTime = Date.now();
    }

    await ctx.db.patch(args.orderId, updateData);
  },
});

export const getOrdersForDelivery = query({
  args: { deliveryPartnerId: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db.query("orders")
      .withIndex("by_delivery_partner", q => q.eq("deliveryPartnerId", args.deliveryPartnerId))
      .filter(q => q.neq(q.field("status"), "delivered"))
      .filter(q => q.neq(q.field("status"), "cancelled"))
      .collect();
  },
});
