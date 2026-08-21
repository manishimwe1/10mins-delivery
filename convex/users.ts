import { internalMutation, mutation, query, QueryCtx, MutationCtx } from "./_generated/server";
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
  // This public self-sync may create customer accounts only. Privileged roles
  // are assigned through their dedicated approval/admin workflows.
  args: {
    role: v.optional(v.literal("customer")),
    profile: v.optional(
      v.object({
        name: v.optional(v.string()),
        email: v.optional(v.string()),
        emailVerified: v.boolean(),
        pictureUrl: v.optional(v.string()),
        phone: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, { profile }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity === null) {
      throw new Error("Called store without authentication present");
    }

    const derivedName =
      identity.name ??
      [identity.givenName, identity.familyName].filter(Boolean).join(" ").trim();

    // The Clerk JWT always identifies the user, but it may omit profile
    // claims. Profile data comes from Clerk's loaded user object while the
    // authenticated tokenIdentifier still decides which row can be updated.
    const attributes = {
      name: profile?.name?.trim() || derivedName || "User",
      email:
        profile?.email?.trim().toLowerCase() || identity.email || "",
      emailVerified:
        profile?.emailVerified ?? identity.emailVerified === true,
      pictureUrl:
        profile?.pictureUrl?.trim() ||
        (identity.pictureUrl as string | undefined) ||
        "",
      phone: profile?.phone?.trim() || identity.phoneNumber || undefined,
      updatedAt: new Date().toISOString(),
    };

    // Older rows used Clerk's subject alone. Reuse and migrate that row so a
    // returning user does not get a duplicate account.
    const existing =
      (await userByTokenIdentifier(ctx, identity.tokenIdentifier)) ??
      (await userByTokenIdentifier(ctx, identity.subject));
    if (existing !== null) {
      await ctx.db.patch(existing._id, {
        ...attributes,
        tokenIdentifier: identity.tokenIdentifier,
      });
      return existing._id;
    }

    return await ctx.db.insert("users", {
      ...attributes,
      tokenIdentifier: identity.tokenIdentifier,
      role: "customer",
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
    role: v.literal("customer"),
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
    await requireRole(ctx, "admin");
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
    await requireRole(ctx, "admin");
    const target = await ctx.db.get(userId);
    if (!target || target.role !== "delivery_partner") {
      throw new Error("Delivery partner not found");
    }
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
  return (
    (await userByTokenIdentifier(ctx, identity.tokenIdentifier)) ??
    (await userByTokenIdentifier(ctx, identity.subject))
  );
}

async function userByTokenIdentifier(ctx: QueryCtx, tokenIdentifier: string) {
  return await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", tokenIdentifier))
    .unique();
}

export async function requireRole(
  ctx: QueryCtx | MutationCtx,
  role: "customer" | "delivery_partner" | "business_owner" | "admin"
) {
  const user = await getCurrentUserOrThrow(ctx);
  if (user.role !== role || !user.isActive) throw new Error("Unauthorized");
  return user;
}
