import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, requireRole } from "./users";

const PROOF_LIFETIME_MS = 5 * 60 * 1000;

function deliveryPin(orderId: string) {
  let hash = 2166136261;
  for (let i = 0; i < orderId.length; i += 1) {
    hash ^= orderId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return String(Math.abs(hash) % 1_000_000).padStart(6, "0");
}

export const createDeliveryProof = mutation({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }) => {
    const customer = await requireRole(ctx, "customer");
    const order = await ctx.db.get(orderId);
    if (!order || order.customerId !== customer._id) throw new Error("Order not found");
    if (order.paymentStatus !== "paid") throw new Error("Payment is not complete");
    if (order.status !== "out_for_delivery" || !order.deliveryPartnerId) {
      throw new Error("Delivery confirmation is not available yet");
    }

    const existing = await ctx.db
      .query("delivery_proofs")
      .withIndex("by_order", (q) => q.eq("orderId", orderId))
      .unique();
    const expiresAt = Date.now() + PROOF_LIFETIME_MS;
    const pin = deliveryPin(orderId);
    if (existing) {
      if (existing.usedAt) throw new Error("Delivery is already confirmed");
      await ctx.db.patch(existing._id, { expiresAt, pin, deliveryPartnerId: order.deliveryPartnerId });
      return { proofId: existing._id, pin, expiresAt };
    }

    const proofId = await ctx.db.insert("delivery_proofs", {
      orderId,
      customerId: customer._id,
      deliveryPartnerId: order.deliveryPartnerId,
      pin,
      expiresAt,
    });
    return { proofId, pin, expiresAt };
  },
});

export const getDeliveryProof = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }) => {
    const customer = await getCurrentUser(ctx);
    const order = await ctx.db.get(orderId);
    if (!customer || !order || order.customerId !== customer._id) return null;
    const proof = await ctx.db
      .query("delivery_proofs")
      .withIndex("by_order", (q) => q.eq("orderId", orderId))
      .unique();
    if (!proof || proof.usedAt) return null;
    return { proofId: proof._id, pin: proof.pin, expiresAt: proof.expiresAt };
  },
});

export const confirmDelivery = mutation({
  args: {
    orderId: v.id("orders"),
    proofId: v.optional(v.id("delivery_proofs")),
    pin: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const rider = await requireRole(ctx, "delivery_partner");
    const order = await ctx.db.get(args.orderId);
    if (!order || order.deliveryPartnerId !== rider._id) throw new Error("Delivery not assigned to you");
    if (order.status !== "out_for_delivery" || order.paymentStatus !== "paid") {
      throw new Error("Order cannot be completed");
    }
    const proof = await ctx.db
      .query("delivery_proofs")
      .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
      .unique();
    if (!proof || proof.usedAt || proof.expiresAt < Date.now()) throw new Error("Confirmation code expired");
    if (proof.deliveryPartnerId !== rider._id) throw new Error("Confirmation belongs to another rider");
    const validQr = args.proofId !== undefined && args.proofId === proof._id;
    const validPin = args.pin !== undefined && args.pin === proof.pin;
    if (!validQr && !validPin) throw new Error("Invalid delivery confirmation");

    const earningAmount = order.riderEarning ?? Math.max(800, Math.floor((order.deliveryFee ?? 1000) * 0.8));
    const existingEarning = await ctx.db
      .query("rider_earnings")
      .withIndex("by_order", (q) => q.eq("orderId", order._id))
      .unique();
    if (existingEarning) throw new Error("Delivery was already credited");

    await ctx.db.patch(proof._id, { usedAt: Date.now() });
    await ctx.db.patch(order._id, {
      status: "delivered",
      actualDeliveryTime: Date.now(),
      riderEarning: earningAmount,
      platformRevenue: order.businessId ? order.platformRevenue : order.totalAmount - earningAmount - (order.finderCommission ?? 0),
      settlementStatus: "ready",
    });
    await ctx.db.insert("rider_earnings", {
      riderId: rider._id,
      orderId: order._id,
      amount: earningAmount,
      status: "available",
      earnedAt: Date.now(),
    });
    if (order.foundDocumentId && order.finderId && order.finderCommission) {
      const previousFinderEarning = await ctx.db.query("finder_earnings").withIndex("by_order", (q) => q.eq("orderId", order._id)).unique();
      if (!previousFinderEarning) {
        await ctx.db.insert("finder_earnings", {
          finderId: order.finderId,
          foundDocumentId: order.foundDocumentId,
          orderId: order._id,
          amount: order.finderCommission,
          status: "available",
          earnedAt: Date.now(),
        });
      }
      await ctx.db.patch(order.foundDocumentId, { status: "returned" });
    }
    if (order.businessId) {
      const business = await ctx.db.get(order.businessId);
      const commission = business?.commissionRate ?? 0.1;
      const payout = Math.max(0, Math.floor((order.subtotal ?? 0) * (1 - commission)));
      await ctx.db.insert("business_settlements", {
        businessId: order.businessId,
        orderId: order._id,
        amount: payout,
        status: "ready",
        createdAt: Date.now(),
      });
      await ctx.db.patch(order._id, {
        businessPayout: payout,
        platformRevenue: order.totalAmount - payout - earningAmount - (order.finderCommission ?? 0),
      });
    }
    return { orderId: order._id, earningAmount };
  },
});

export const getMyEarnings = query({
  args: {},
  handler: async (ctx) => {
    const rider = await requireRole(ctx, "delivery_partner");
    const earnings = await ctx.db
      .query("rider_earnings")
      .withIndex("by_rider", (q) => q.eq("riderId", rider._id))
      .order("desc")
      .take(100);
    return {
      available: earnings.filter((e) => e.status === "available").reduce((sum, e) => sum + e.amount, 0),
      paid: earnings.filter((e) => e.status === "paid").reduce((sum, e) => sum + e.amount, 0),
      earnings,
    };
  },
});
