import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUserOrThrow, requireRole } from "./users";

export const listActive = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("businesses")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .take(100);
  },
});

export const getBusiness = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    const business = await ctx.db.get(businessId);
    if (!business || business.status !== "active") return null;
    const products = await ctx.db
      .query("products")
      .withIndex("by_business", (q) => q.eq("businessId", businessId))
      .take(200);
    return { ...business, products: products.filter((product) => product.isActive === true) };
  },
});

export const register = mutation({
  args: {
    name: v.string(),
    description: v.optional(v.string()),
    category: v.string(),
    phone: v.string(),
    momoPhone: v.string(),
    address: v.string(),
    coordinates: v.object({ lat: v.number(), lng: v.number() }),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, "customer");
    const existing = await ctx.db
      .query("businesses")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .unique();
    if (existing) throw new Error("You already registered a business");
    const businessId = await ctx.db.insert("businesses", {
      ownerId: user._id,
      ...args,
      status: "pending",
      commissionRate: 0.1,
      isOpen: false,
    });
    await ctx.db.patch(user._id, { role: "business_owner", updatedAt: new Date().toISOString() });
    return businessId;
  },
});

export const myBusiness = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrThrow(ctx);
    if (user.role !== "business_owner" && user.role !== "admin") return null;
    return await ctx.db
      .query("businesses")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .unique();
  },
});

export const myOrders = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    const user = await getCurrentUserOrThrow(ctx);
    const business = await ctx.db.get(businessId);
    if (!business || (business.ownerId !== user._id && user.role !== "admin")) throw new Error("Unauthorized");
    return await ctx.db
      .query("orders")
      .withIndex("by_business", (q) => q.eq("businessId", businessId))
      .order("desc")
      .take(200);
  },
});

export const mySettlements = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    const user = await getCurrentUserOrThrow(ctx);
    const business = await ctx.db.get(businessId);
    if (!business || (business.ownerId !== user._id && user.role !== "admin")) throw new Error("Unauthorized");
    return await ctx.db
      .query("business_settlements")
      .withIndex("by_business", (q) => q.eq("businessId", businessId))
      .order("desc")
      .take(200);
  },
});

export const createProduct = mutation({
  args: {
    businessId: v.id("businesses"),
    name: v.string(),
    description: v.string(),
    price: v.number(),
    category: v.string(),
    imageUrl: v.array(v.string()),
    stockQuantity: v.number(),
    unit: v.optional(v.string()),
    costPrice: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const owner = await requireRole(ctx, "business_owner");
    const business = await ctx.db.get(args.businessId);
    if (!business || business.ownerId !== owner._id) throw new Error("Unauthorized");
    if (args.price <= 0 || !Number.isInteger(args.stockQuantity) || args.stockQuantity < 0) {
      throw new Error("Invalid product price or stock");
    }
    return await ctx.db.insert("products", {
      businessId: args.businessId,
      name: args.name,
      description: args.description,
      price: args.price,
      category: args.category,
      image_url: args.imageUrl,
      stock_quantity: args.stockQuantity,
      unit: args.unit,
      costPrice: args.costPrice,
      isActive: business.status === "active",
    });
  },
});

export const setApproval = mutation({
  args: {
    businessId: v.id("businesses"),
    status: v.union(v.literal("active"), v.literal("suspended")),
  },
  handler: async (ctx, { businessId, status }) => {
    await requireRole(ctx, "admin");
    await ctx.db.patch(businessId, { status, isOpen: status === "active" });
  },
});
