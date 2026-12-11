import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import type { DatabaseReader } from "./_generated/server";
import { getCurrentUser, requireRole } from "./users";
import { ROUTE_CACHE_TTL_MS, estimateRoadRoute, routeCacheKey, type RoadRoute } from "./roadRoute";

const DELIVERY_FEE_RWF = 1000;
const MINIMUM_ORDER_RWF = 8000;
const MAX_ORDER_ITEMS = 30;

const pointValidator = v.object({ lat: v.number(), lng: v.number() });

function distanceInKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const radius = 6371;
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const value = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

/**
 * Road distance for pricing.
 *
 * Mutations cannot call fetch, so we read the route the quote action already
 * cached for this pin pair. On a miss (cold cache, expired entry, Routes API
 * was down) we fall back to a detour-adjusted straight line — never to the raw
 * crow-flies distance, which systematically underpays riders.
 */
async function resolveRoadRoute(
  ctx: { db: DatabaseReader },
  pickup: { lat: number; lng: number },
  destination: { lat: number; lng: number },
): Promise<RoadRoute> {
  const entry = await ctx.db
    .query("route_cache")
    .withIndex("by_key", (q) => q.eq("key", routeCacheKey(pickup, destination)))
    .unique();
  if (entry && Date.now() - entry.createdAt <= ROUTE_CACHE_TTL_MS) {
    return {
      distanceKm: entry.distanceKm,
      minutes: entry.minutes,
      polyline: entry.polyline,
      source: "google",
    };
  }
  return estimateRoadRoute(pickup, destination);
}

export const getAvailableRiderSummary = query({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    const profiles = await ctx.db.query("courier_profiles").take(100);
    const available = [];
    for (const profile of profiles) {
      if (!profile.approved || !profile.available) continue;
      const presence = await ctx.db.query("courier_presence").withIndex("by_user", (q) => q.eq("userId", profile.userId)).unique();
      if (presence && now - presence.updatedAt <= 60_000) available.push(profile);
    }
    return {
      count: available.length,
      vehicleTypes: Array.from(new Set(available.map((profile) => profile.vehicleType))),
    };
  },
});

export const createDeliveryRequest = mutation({
  args: {
    packageCategory: v.union(v.literal("documents"), v.literal("food"), v.literal("parcel"), v.literal("fragile"), v.literal("other")),
    packageSize: v.union(v.literal("small"), v.literal("medium"), v.literal("large")),
    packageDescription: v.string(),
    pickupAddress: v.optional(v.object({ street: v.string(), city: v.string(), coordinates: pointValidator })),
    sourceProductId: v.optional(v.id("products")),
    foundDocumentId: v.optional(v.id("found_documents")),
    deliveryAddress: v.object({ street: v.string(), city: v.string(), zipCode: v.string(), coordinates: pointValidator }),
    contactName: v.string(),
    contactPhone: v.string(),
    recipientName: v.string(),
    recipientPhone: v.string(),
    requestedRiderId: v.optional(v.id("users")),
    guestAccessToken: v.string(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const signedInCustomer = await getCurrentUser(ctx);
    const customer = signedInCustomer?.role === "customer" && signedInCustomer.isActive ? signedInCustomer : null;
    if (args.sourceProductId && args.foundDocumentId) throw new Error("Choose only one delivery source");
    let pickupAddress = args.pickupAddress;
    let orderKind: "delivery_request" | "product_delivery" | "found_document_delivery" = "delivery_request";
    let packageDescription = args.packageDescription.trim();
    let sourceProductId: Id<"products"> | undefined;
    let foundDocumentId: Id<"found_documents"> | undefined;
    let finderId: Id<"users"> | undefined;
    let finderCommission = 0;
    let businessId: Id<"businesses"> | undefined;
    let subtotal = 0;
    let items: Array<{ productId: Id<"products">; quantity: number; price: number }> = [];
    let pickupContactName = args.contactName.trim();
    let pickupContactPhone = args.contactPhone.trim();

    if (args.sourceProductId) {
      const product = await ctx.db.get(args.sourceProductId);
      if (!product || product.isActive !== true || product.stock_quantity < 1 || !product.businessId) throw new Error("This product is not available");
      const business = await ctx.db.get(product.businessId);
      if (!business || business.status !== "active" || !business.isOpen) throw new Error("This business is not accepting deliveries");
      orderKind = "product_delivery";
      sourceProductId = product._id;
      businessId = business._id;
      packageDescription = product.name;
      subtotal = product.price;
      items = [{ productId: product._id, quantity: 1, price: product.price }];
      pickupAddress = { street: business.address, city: "Kigali", coordinates: business.coordinates };
      pickupContactName = business.name;
      pickupContactPhone = business.phone;
    } else if (args.foundDocumentId) {
      const document = await ctx.db.get(args.foundDocumentId);
      if (!document || document.status !== "published") throw new Error("This document is no longer available");
      if (customer && document.finderId === customer._id) throw new Error("You cannot claim a document that you published");
      if (args.recipientName.trim().toLocaleLowerCase().replace(/\s+/g, " ") !== document.holderNameNormalized) throw new Error("The recipient name does not match the name on this document");
      orderKind = "found_document_delivery";
      foundDocumentId = document._id;
      finderId = document.finderId;
      finderCommission = document.finderCommission;
      packageDescription = `Found ${document.documentType.replaceAll("_", " ")}`;
      pickupAddress = document.pickupAddress;
      const finder = await ctx.db.get(document.finderId);
      pickupContactName = finder?.name ?? "Document finder";
      pickupContactPhone = document.finderPhone;
    }

    if (!pickupAddress) throw new Error("Add a pickup location");
    const required = [packageDescription, pickupAddress.street, args.deliveryAddress.street, pickupContactName, pickupContactPhone, args.recipientName, args.recipientPhone];
    if (required.some((value) => !value.trim())) throw new Error("Complete all required delivery information");
    for (const point of [pickupAddress.coordinates, args.deliveryAddress.coordinates]) {
      if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng) || (point.lat === 0 && point.lng === 0)) throw new Error("Choose valid pickup and destination locations");
    }
    // "Same place" is a pin problem, so judge it on the straight line — a road
    // route between two points 20 m apart can still be a few hundred metres.
    if (distanceInKm(pickupAddress.coordinates, args.deliveryAddress.coordinates) < 0.05) {
      throw new Error("Pickup and destination must be different locations");
    }
    const route = await resolveRoadRoute(ctx, pickupAddress.coordinates, args.deliveryAddress.coordinates);
    const distanceKm = route.distanceKm;
    if (distanceKm > 100) throw new Error("This route is outside the current delivery area");
    const sizeCharge = { small: 0, medium: 500, large: 1200 }[args.packageSize];
    let riderRatePerKmRwf: number | undefined;
    let riderQuotedAmount: number | undefined;
    let platformRevenue: number | undefined;
    if (args.requestedRiderId) {
      const rider = await ctx.db.get(args.requestedRiderId);
      const profile = await ctx.db.query("courier_profiles").withIndex("by_user", (q) => q.eq("userId", args.requestedRiderId!)).unique();
      const presence = await ctx.db.query("courier_presence").withIndex("by_user", (q) => q.eq("userId", args.requestedRiderId!)).unique();
      if (!rider || rider.role !== "delivery_partner" || !rider.isActive || !profile?.approved || !profile.available || !presence || Date.now() - presence.updatedAt > 60_000) {
        throw new Error("This rider is no longer available. Choose another nearby rider.");
      }
      riderRatePerKmRwf = profile.ratePerKmRwf ?? 350;
      riderQuotedAmount = Math.ceil(Math.max(800, distanceKm * riderRatePerKmRwf + sizeCharge) / 100) * 100;
      platformRevenue = Math.ceil(Math.max(300, riderQuotedAmount * 0.12) / 100) * 100;
    }
    const deliveryFee = riderQuotedAmount !== undefined && platformRevenue !== undefined
      ? riderQuotedAmount + platformRevenue
      : Math.ceil((1200 + distanceKm * 350 + sizeCharge) / 100) * 100;
    if (sourceProductId) {
      const product = await ctx.db.get(sourceProductId);
      if (!product || product.stock_quantity < 1) throw new Error("Product stock changed; try again");
      await ctx.db.patch(product._id, { stock_quantity: product.stock_quantity - 1 });
    }
    return await ctx.db.insert("orders", {
      customerId: customer?._id,
      guestAccessToken: customer ? undefined : args.guestAccessToken,
      orderKind,
      sourceProductId,
      foundDocumentId,
      finderId,
      finderCommission: finderCommission || undefined,
      requestedRiderId: args.requestedRiderId,
      riderRequestExpiresAt: args.requestedRiderId ? Date.now() + 10 * 60_000 : undefined,
      riderRatePerKmRwf,
      riderQuotedAmount,
      businessId,
      packageCategory: args.packageCategory,
      packageSize: args.packageSize,
      packageDescription,
      pickupAddress,
      deliveryAddress: args.deliveryAddress,
      contactName: pickupContactName,
      contactPhone: pickupContactPhone,
      recipientName: args.recipientName.trim(),
      recipientPhone: args.recipientPhone.trim(),
      notes: args.notes?.trim(),
      distanceKm: Math.round(distanceKm * 10) / 10,
      routePolyline: route.polyline || undefined,
      distanceSource: route.source,
      items,
      subtotal,
      deliveryFee,
      riderEarning: riderQuotedAmount,
      platformRevenue,
      totalAmount: deliveryFee + subtotal + finderCommission,
      estimatedDeliveryTime: Date.now() + route.minutes * 60_000,
      status: "pending",
      paymentMethod: "mobile_money",
      paymentStatus: "pending",
      settlementStatus: "held",
    });
  },
});

export const createOrder = mutation({
  args: {
    items: v.array(v.object({
      productId: v.id("products"),
      quantity: v.number(),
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
    const user = await requireRole(ctx, "customer");
    if (args.paymentMethod !== "mobile_money") {
      throw new Error("Orders must be prepaid with Mobile Money");
    }
    if (args.items.length === 0 || args.items.length > MAX_ORDER_ITEMS) {
      throw new Error("Your basket has an invalid number of items");
    }
    if (!args.contactName?.trim() || !args.contactPhone?.trim()) {
      throw new Error("Name and phone number are required");
    }
    if (!Number.isFinite(args.deliveryAddress.coordinates.lat) ||
        !Number.isFinite(args.deliveryAddress.coordinates.lng) ||
        (args.deliveryAddress.coordinates.lat === 0 && args.deliveryAddress.coordinates.lng === 0)) {
      throw new Error("Choose a valid delivery location");
    }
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

    const pricedItems = [];
    let subtotal = 0;
    let businessId: Id<"businesses"> | undefined;
    let hasPlatformProduct = false;
    for (const item of args.items) {
      if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
        throw new Error("Invalid item quantity");
      }
      const product = await ctx.db.get(item.productId);
      if (!product || product.isActive !== true) throw new Error("A product is no longer available");
      if (product.stock_quantity < item.quantity) {
        throw new Error(`${product.name} does not have enough stock`);
      }
      if (product.businessId) {
        if (hasPlatformProduct) {
          throw new Error("Place separate orders for products from different businesses");
        }
        if (businessId && businessId !== product.businessId) {
          throw new Error("Place separate orders for products from different businesses");
        }
        businessId = product.businessId;
      } else {
        if (businessId) {
          throw new Error("Place separate orders for products from different businesses");
        }
        hasPlatformProduct = true;
      }
      subtotal += product.price * item.quantity;
      pricedItems.push({ productId: product._id, quantity: item.quantity, price: product.price });
    }
    if (subtotal < MINIMUM_ORDER_RWF) {
      throw new Error(`Minimum order is ${MINIMUM_ORDER_RWF.toLocaleString()} RWF`);
    }
    if (businessId) {
      const business = await ctx.db.get(businessId);
      if (!business || business.status !== "active" || !business.isOpen) {
        throw new Error("This business is not accepting orders right now");
      }
    }
    const totalAmount = subtotal + DELIVERY_FEE_RWF;
    const estimatedDeliveryTime = Date.now() + (25 * 60 * 1000);

    for (const item of pricedItems) {
      const product = await ctx.db.get(item.productId);
      if (!product || product.stock_quantity < item.quantity) throw new Error("Stock changed; review your basket");
      await ctx.db.patch(product._id, { stock_quantity: product.stock_quantity - item.quantity });
    }

    const orderId = await ctx.db.insert("orders", {
      customerId: user._id,
      contactName: args.contactName,
      contactPhone: args.contactPhone,
      items: pricedItems,
      totalAmount,
      subtotal,
      deliveryFee: DELIVERY_FEE_RWF,
      businessId,
      deliveryAddress: args.deliveryAddress,
      status: "pending",
      // hubId: nearestHub.hub._id,
      estimatedDeliveryTime,
      notes: args.notes,
      paymentMethod: args.paymentMethod,
      paymentStatus: "pending",
      settlementStatus: "held",
    });

    await ctx.db.patch(orderId, { deliveryCode: orderId.slice(-6).toUpperCase() });

    return orderId;
  },
});

// Single order for the customer's tracking page. Product names are resolved
// here so the UI doesn't have to fetch the whole catalogue to label two items.
export const getOrderById = query({
  args: { orderId: v.id("orders"), guestAccessToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (!order) return null;
    const viewer = await getCurrentUser(ctx);
    const allowed = viewer && (viewer.role === "admin" || viewer._id === order.customerId || viewer._id === order.deliveryPartnerId);
    if (!allowed && (!args.guestAccessToken || args.guestAccessToken !== order.guestAccessToken)) throw new Error("Unauthorized");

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
    await requireRole(ctx, "admin");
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
    await requireRole(ctx, "admin");
    return await ctx.db.query("orders").order("desc").collect();
  },
});

// Admin board: every order, newest first, with customer / rider / product
// names resolved server-side so the dashboard renders without extra joins.
export const getAdminOrders = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
    const orders = await ctx.db.query("orders").order("desc").take(300);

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
    await requireRole(ctx, "admin");
    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("Order not found");
    if (order.paymentStatus !== "paid") throw new Error("A rider can only be assigned after payment");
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

export const acceptDelivery = mutation({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }) => {
    const rider = await requireRole(ctx, "delivery_partner");
    const order = await ctx.db.get(orderId);
    if (!order || order.paymentStatus !== "paid") throw new Error("Delivery is not available");
    if (order.deliveryPartnerId) throw new Error("Another rider already accepted this delivery");
    if (order.requestedRiderId && order.requestedRiderId !== rider._id && (order.riderRequestExpiresAt ?? 0) > Date.now()) {
      throw new Error("This delivery is reserved for another rider");
    }
    if (!["confirmed", "preparing", "ready_for_pickup"].includes(order.status)) {
      throw new Error("Delivery is not ready for assignment");
    }
    await ctx.db.patch(orderId, {
      deliveryPartnerId: rider._id,
      status: "ready_for_pickup",
    });
    return orderId;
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
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    const user = await requireRole(ctx, "delivery_partner");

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
      const reservedForAnotherRider = o.requestedRiderId && o.requestedRiderId !== user._id && (o.riderRequestExpiresAt ?? 0) > now;
      if (!o.deliveryPartnerId && !reservedForAnotherRider && o.paymentStatus === "paid" && OPEN_STATUSES.has(o.status)) {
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
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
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
    const user = await getCurrentUser(ctx);
    if (!user || !user.isActive) throw new Error("Unauthorized");
    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("Order not found");
    if (user.role === "delivery_partner" && order.deliveryPartnerId !== user._id) {
      throw new Error("This delivery is not assigned to you");
    }
    if (user.role === "customer") throw new Error("Unauthorized");
    if (args.status === "delivered") {
      throw new Error("Delivery must be confirmed using the customer QR code or PIN");
    }
    if (args.deliveryPartnerId && user.role !== "admin") throw new Error("Unauthorized");

    const riderTransitions: Record<string, string[]> = {
      ready_for_pickup: ["picked_up"],
      picked_up: ["out_for_delivery"],
      out_for_delivery: [],
    };
    if (user.role === "delivery_partner" && !riderTransitions[order.status]?.includes(args.status)) {
      throw new Error("Invalid delivery status transition");
    }

    const updateData: {
      status: typeof args.status;
      deliveryPartnerId?: Id<"users">;
    } = { status: args.status };
    if (args.deliveryPartnerId) updateData.deliveryPartnerId = args.deliveryPartnerId;
    if (args.status === "cancelled" && !order.stockRestocked) {
      if (order.paymentStatus === "paid") throw new Error("Paid orders require a refund before cancellation");
      for (const item of order.items) {
        const product = await ctx.db.get(item.productId);
        if (product) await ctx.db.patch(product._id, { stock_quantity: product.stock_quantity + item.quantity });
      }
      await ctx.db.patch(order._id, { stockRestocked: true });
    }
    await ctx.db.patch(args.orderId, updateData);
  },
});

export const getOrdersForDelivery = query({
  args: { deliveryPartnerId: v.id("users") },
  handler: async (ctx, args) => {
    const rider = await requireRole(ctx, "delivery_partner");
    if (rider._id !== args.deliveryPartnerId) throw new Error("Unauthorized");
    return await ctx.db.query("orders")
      .withIndex("by_delivery_partner", q => q.eq("deliveryPartnerId", args.deliveryPartnerId))
      .filter(q => q.neq(q.field("status"), "delivered"))
      .filter(q => q.neq(q.field("status"), "cancelled"))
      .collect();
  },
});
