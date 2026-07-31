import { internalMutation, mutation, query, QueryCtx } from "./_generated/server";
import { v, Validator } from "convex/values";

// Define the UserJSON type to match Clerk's user data structure
type UserJSON = {
  id: string;
  first_name: string;
  last_name: string;
  email_addresses: Array<{ email_address: string; verification: { status: string } }>;
  image_url: string;
};

export const current = query({
  args: {},
  handler: async (ctx) => {
    return await getCurrentUser(ctx);
  },
});

/**
 * Sync the currently signed-in Clerk user into the Convex `users` table.
 * Called from the client right after authentication, so a user row exists
 * without needing an external Clerk webhook. Safe to call repeatedly.
 */
export const store = mutation({
  // `role` is applied only when the row is first created (see below). NOTE:
  // this trusts the client for the initial role — fine for this app, but a
  // production system should assign privileged roles admin-side only.
  args: {
    role: v.optional(
      v.union(
        v.literal("customer"),
        v.literal("delivery_partner"),
        v.literal("admin")
      )
    ),
  },
  handler: async (ctx, { role }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity === null) {
      throw new Error("Called store without authentication present");
    }

    const derivedName =
      identity.name ??
      [identity.givenName, identity.familyName].filter(Boolean).join(" ").trim();

    const attributes = {
      name: derivedName && derivedName.length > 0 ? derivedName : "User",
      email: identity.email ?? "",
      emailVerified: identity.emailVerified === true,
      pictureUrl: (identity.pictureUrl as string | undefined) ?? "",
      phone: identity.phoneNumber ?? undefined,
      updatedAt: new Date().toISOString(),
    };

    const existing = await userByTokenIdentifier(ctx, identity.subject);
    if (existing !== null) {
      await ctx.db.patch(existing._id, attributes);
      return existing._id;
    }

    return await ctx.db.insert("users", {
      ...attributes,
      tokenIdentifier: identity.subject,
      role: role ?? "customer", // Chosen at signup; defaults to customer.
      isActive: true,
    });
  },
});

/**
 * Let a signed-in user claim their own account type.
 *
 * `store` only applies a role when it first creates the row, which is right for
 * the email/password flow (the role travels in Clerk metadata from the signup
 * form). OAuth has no such metadata: the user is redirected away before we know
 * anything, and StoreUserOnSignIn creates the row as a plain customer the
 * moment they return. This lets the post-auth page correct that.
 *
 * `admin` is deliberately not claimable — it must be granted from the database.
 * The rest matches the trust model `store` already uses, where the client
 * chooses between customer and rider at signup.
 */
export const setRole = mutation({
  args: {
    role: v.union(v.literal("customer"), v.literal("delivery_partner")),
  },
  handler: async (ctx, { role }) => {
    const user = await getCurrentUserOrThrow(ctx);

    // Never demote an admin through this path.
    if (user.role === "admin") return user.role;
    if (user.role === role) return user.role;

    await ctx.db.patch(user._id, {
      role,
      updatedAt: new Date().toISOString(),
    });
    return role;
  },
});

/**
 * Every delivery partner, with delivery counts derived from their orders.
 * Used by the admin Riders tab and the order-assignment dropdown.
 */
export const getDeliveryPartners = query({
  args: {},
  handler: async (ctx) => {
    const partners = (await ctx.db.query("users").collect()).filter(
      (u) => u.role === "delivery_partner"
    );

    return await Promise.all(
      partners.map(async (p) => {
        const orders = await ctx.db
          .query("orders")
          .withIndex("by_delivery_partner", (q) =>
            q.eq("deliveryPartnerId", p._id)
          )
          .collect();

        const delivered = orders.filter((o) => o.status === "delivered");
        const activeJobs = orders.filter(
          (o) => o.status !== "delivered" && o.status !== "cancelled"
        );

        return {
          _id: p._id,
          name: p.name,
          email: p.email,
          phone: p.phone,
          pictureUrl: p.pictureUrl,
          isActive: p.isActive,
          activeDeliveries: activeJobs.length,
          totalDeliveries: delivered.length,
          totalDeliveredValue: delivered.reduce(
            (sum, o) => sum + o.totalAmount,
            0
          ),
        };
      })
    );
  },
});

/**
 * Admin toggle for whether a rider is accepting work.
 */
export const setUserActive = mutation({
  args: { userId: v.id("users"), isActive: v.boolean() },
  handler: async (ctx, { userId, isActive }) => {
    await ctx.db.patch(userId, {
      isActive,
      updatedAt: new Date().toISOString(),
    });
  },
});

export const upsertFromClerk = internalMutation({
  args: { data: v.any() as Validator<UserJSON> }, // no runtime validation, trust Clerk
  async handler(ctx, { data }) {
    const email = data.email_addresses[0]?.email_address || "";
    const emailVerified = data.email_addresses[0]?.verification?.status === "verified";
    
    const userAttributes = {
      name: `${data.first_name} ${data.last_name}`,
      tokenIdentifier: data.id,
      email: email,
      emailVerified: emailVerified,
      pictureUrl: data.image_url || "",
      updatedAt: new Date().toISOString(),
      role: "customer" as const, // Default role
      isActive: true,
    };

    const user = await userByTokenIdentifier(ctx, data.id);
    if (user === null) {
      await ctx.db.insert("users", userAttributes);
    } else {
      await ctx.db.patch(user._id, userAttributes);
    }
  },
});

export const deleteFromClerk = internalMutation({
  args: { clerkUserId: v.string() },
  async handler(ctx, { clerkUserId }) {
    const user = await userByTokenIdentifier(ctx, clerkUserId);

    if (user !== null) {
      await ctx.db.delete(user._id);
    } else {
      console.warn(
        `Can't delete user, there is none for Clerk user ID: ${clerkUserId}`,
      );
    }
  },
});

export async function getCurrentUserOrThrow(ctx: QueryCtx) {
  const userRecord = await getCurrentUser(ctx);
  if (!userRecord) throw new Error("Can't get current user");
  return userRecord;
}

export async function getCurrentUser(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) {
    return null;
  }
  return await userByTokenIdentifier(ctx, identity.subject);
}

async function userByTokenIdentifier(ctx: QueryCtx, tokenIdentifier: string) {
  return await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", tokenIdentifier))
    .unique();
}