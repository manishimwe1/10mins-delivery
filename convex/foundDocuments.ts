import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireRole } from "./users";

const FINDER_COMMISSION_RWF = 1000;

function maskHolderName(name: string) {
  return name.trim().split(/\s+/).map((part) => part.length <= 1 ? "*" : `${part[0].toUpperCase()}${"*".repeat(Math.min(5, part.length - 1))}`).join(" ");
}

export const listPublished = query({
  args: {},
  handler: async (ctx) => {
    const documents = await ctx.db.query("found_documents").withIndex("by_status", (q) => q.eq("status", "published")).order("desc").take(100);
    return documents.map(({ pickupAddress: _privatePickup, finderId: _privateFinder, finderPhone: _privatePhone, holderNameNormalized: _privateName, ...document }) => document);
  },
});

export const publish = mutation({
  args: {
    documentType: v.union(v.literal("national_id"), v.literal("driving_license"), v.literal("passport"), v.literal("bank_card"), v.literal("certificate"), v.literal("other")),
    holderName: v.string(),
    identifyingHint: v.string(),
    foundArea: v.string(),
    pickupAddress: v.object({ street: v.string(), city: v.string(), coordinates: v.object({ lat: v.number(), lng: v.number() }) }),
  },
  handler: async (ctx, args) => {
    const finder = await requireRole(ctx, "customer");
    if (!args.holderName.trim() || !args.identifyingHint.trim() || !args.foundArea.trim() || !args.pickupAddress.street.trim()) throw new Error("Complete all document details");
    if (!finder.phone?.trim()) throw new Error("Add a phone number to your account before publishing a found document");
    if (args.identifyingHint.replace(/\D/g, "").length > 4) throw new Error("Do not publish a full document or card number; use at most the last four digits");
    return await ctx.db.insert("found_documents", {
      finderId: finder._id,
      documentType: args.documentType,
      holderNameMasked: maskHolderName(args.holderName),
      holderNameNormalized: args.holderName.trim().toLocaleLowerCase().replace(/\s+/g, " "),
      identifyingHint: args.identifyingHint.trim(),
      foundArea: args.foundArea.trim(),
      pickupAddress: args.pickupAddress,
      finderPhone: finder.phone.trim(),
      finderCommission: FINDER_COMMISSION_RWF,
      status: "published",
      createdAt: Date.now(),
    });
  },
});

export const myPublished = query({
  args: {},
  handler: async (ctx) => {
    const finder = await requireRole(ctx, "customer");
    return await ctx.db.query("found_documents").withIndex("by_finder", (q) => q.eq("finderId", finder._id)).order("desc").take(100);
  },
});

export const myEarnings = query({
  args: {},
  handler: async (ctx) => {
    const finder = await requireRole(ctx, "customer");
    const earnings = await ctx.db.query("finder_earnings").withIndex("by_finder", (q) => q.eq("finderId", finder._id)).order("desc").take(100);
    return { available: earnings.filter((earning) => earning.status === "available").reduce((sum, earning) => sum + earning.amount, 0), earnings };
  },
});
