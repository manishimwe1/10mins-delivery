import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireRole } from "./users";

/**
 * Admin-only read models.
 *
 * Everything here is a projection built for one screen of the admin panel.
 * Joins happen server-side so the dashboard renders without waterfalls, and
 * every function starts with `requireRole(ctx, "admin")`.
 */

/** A rider ping older than this is no longer "live" on the map. */
const LIVE_WINDOW_MS = 90_000;
/** Older than this and we stop drawing them as a moving marker at all. */
const IDLE_WINDOW_MS = 15 * 60_000;

const ACTIVE_ORDER_STATUSES = new Set([
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "picked_up",
  "out_for_delivery",
]);

const OPEN_ORDER_STATUSES = new Set([
  "pending",
  ...ACTIVE_ORDER_STATUSES,
]);

export type RiderPresenceState = "live" | "idle" | "offline";

function presenceState(
  updatedAt: number | null,
  now: number
): RiderPresenceState {
  if (updatedAt === null) return "offline";
  const age = now - updatedAt;
  if (age <= LIVE_WINDOW_MS) return "live";
  if (age <= IDLE_WINDOW_MS) return "idle";
  return "offline";
}

/**
 * Every delivery partner in the system with their last known position.
 *
 * Riders with no presence row are still returned (state `offline`, `location`
 * null) so the fleet screen can list the whole roster rather than only the
 * handful currently broadcasting.
 *
 * `now` is a client-supplied timestamp: Convex freezes `Date.now()` for the
 * life of a transaction, so passing it in is what lets staleness re-evaluate
 * as the clock advances. Same pattern as `couriers.getNearby`.
 */
export const fleet = query({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    await requireRole(ctx, "admin");

    const riders = (await ctx.db.query("users").collect()).filter(
      (u) => u.role === "delivery_partner"
    );

    const rows = await Promise.all(
      riders.map(async (rider) => {
        const [profile, presence, orders] = await Promise.all([
          ctx.db
            .query("courier_profiles")
            .withIndex("by_user", (q) => q.eq("userId", rider._id))
            .unique(),
          ctx.db
            .query("courier_presence")
            .withIndex("by_user", (q) => q.eq("userId", rider._id))
            .unique(),
          ctx.db
            .query("orders")
            .withIndex("by_delivery_partner", (q) =>
              q.eq("deliveryPartnerId", rider._id)
            )
            .collect(),
        ]);

        const delivered = orders.filter((o) => o.status === "delivered");
        const activeOrders = orders.filter((o) =>
          ACTIVE_ORDER_STATUSES.has(o.status)
        );

        // The job the rider is physically on right now — used to draw the
        // route line from their marker to the drop-off.
        const current =
          activeOrders.find((o) =>
            ["picked_up", "out_for_delivery"].includes(o.status)
          ) ?? activeOrders[0] ?? null;

        const updatedAt = presence?.updatedAt ?? null;

        return {
          _id: rider._id,
          name: rider.name,
          email: rider.email,
          phone: rider.phone ?? null,
          pictureUrl: rider.pictureUrl,
          isActive: rider.isActive,

          vehicleType: profile?.vehicleType ?? null,
          operatingDistrict: profile?.operatingDistrict ?? null,
          momoPhone: profile?.momoPhone ?? null,
          approved: profile?.approved ?? false,
          available: profile?.available ?? false,
          ratePerKmRwf: profile?.ratePerKmRwf ?? null,
          courierProfileId: profile?._id ?? null,

          location: presence?.currentLocation ?? null,
          locationUpdatedAt: updatedAt,
          presence: presenceState(updatedAt, now),

          activeDeliveries: activeOrders.length,
          totalDeliveries: delivered.length,
          totalDeliveredValue: delivered.reduce(
            (sum, o) => sum + o.totalAmount,
            0
          ),
          currentOrder: current
            ? {
                _id: current._id,
                status: current.status,
                destination: current.deliveryAddress.coordinates,
                destinationLabel: [
                  current.deliveryAddress.street,
                  current.deliveryAddress.city,
                ]
                  .filter(Boolean)
                  .join(", "),
                pickup: current.pickupAddress?.coordinates ?? null,
                totalAmount: current.totalAmount,
                customerName: current.contactName ?? "Customer",
              }
            : null,
        };
      })
    );

    // Live riders first, then idle, then offline; alphabetical inside a tier.
    const rank: Record<RiderPresenceState, number> = {
      live: 0,
      idle: 1,
      offline: 2,
    };
    return rows.sort(
      (a, b) =>
        rank[a.presence] - rank[b.presence] || a.name.localeCompare(b.name)
    );
  },
});

/**
 * Headline counters for the overview screen.
 *
 * Computed server-side instead of in the browser so the numbers don't depend
 * on the 300-order cap that `orders.getAdminOrders` applies for its table.
 */
export const overview = query({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    await requireRole(ctx, "admin");

    const orders = await ctx.db.query("orders").collect();
    const users = await ctx.db.query("users").collect();
    const businesses = await ctx.db.query("businesses").collect();
    const presences = await ctx.db.query("courier_presence").collect();
    const courierProfiles = await ctx.db.query("courier_profiles").collect();
    const documents = await ctx.db.query("found_documents").collect();

    const delivered = orders.filter((o) => o.status === "delivered");
    const cancelled = orders.filter((o) => o.status === "cancelled");
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const todayStart = startOfDay.getTime();
    const today = orders.filter((o) => o._creationTime >= todayStart);
    const todayDelivered = today.filter((o) => o.status === "delivered");

    const riderIds = new Set(
      users.filter((u) => u.role === "delivery_partner").map((u) => u._id)
    );
    const liveRiders = presences.filter(
      (p) => riderIds.has(p.userId) && now - p.updatedAt <= LIVE_WINDOW_MS
    ).length;

    const grossRevenue = delivered.reduce((sum, o) => sum + o.totalAmount, 0);
    const platformRevenue = delivered.reduce(
      (sum, o) => sum + (o.platformRevenue ?? 0),
      0
    );

    return {
      orders: {
        total: orders.length,
        open: orders.filter((o) => OPEN_ORDER_STATUSES.has(o.status)).length,
        pending: orders.filter((o) => o.status === "pending").length,
        unassigned: orders.filter(
          (o) => OPEN_ORDER_STATUSES.has(o.status) && !o.deliveryPartnerId
        ).length,
        delivered: delivered.length,
        cancelled: cancelled.length,
        today: today.length,
        todayDelivered: todayDelivered.length,
        awaitingPayment: orders.filter(
          (o) =>
            OPEN_ORDER_STATUSES.has(o.status) && o.paymentStatus !== "paid"
        ).length,
      },
      revenue: {
        gross: grossRevenue,
        platform: platformRevenue,
        averageOrderValue:
          delivered.length > 0 ? grossRevenue / delivered.length : 0,
        today: todayDelivered.reduce((sum, o) => sum + o.totalAmount, 0),
      },
      fleet: {
        total: riderIds.size,
        live: liveRiders,
        available: courierProfiles.filter((p) => p.approved && p.available)
          .length,
        pendingApplications: courierProfiles.filter((p) => (p.verificationStatus ?? (p.approved ? "approved" : "pending")) === "pending").length,
      },
      businesses: {
        total: businesses.length,
        active: businesses.filter((b) => b.status === "active").length,
        pending: businesses.filter((b) => b.status === "pending").length,
      },
      documents: {
        total: documents.length,
        published: documents.filter((d) => d.status === "published").length,
        inDelivery: documents.filter((d) => d.status === "in_delivery").length,
        returned: documents.filter((d) => d.status === "returned").length,
      },
      customers: users.filter((u) => u.role === "customer").length,
    };
  },
});

/**
 * Courier applications — the approval queue that had no UI before.
 * Returns pending first so the queue is actionable at a glance.
 */
export const courierApplications = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
    const profiles = await ctx.db.query("courier_profiles").collect();

    const rows = await Promise.all(
      profiles.map(async (profile) => {
        const user = await ctx.db.get(profile.userId);
        return {
          _id: profile._id,
          userId: profile.userId,
          appliedAt: profile._creationTime,
          name: user?.name ?? "Unknown applicant",
          email: user?.email ?? "—",
          phone: user?.phone ?? null,
          pictureUrl: user?.pictureUrl ?? "",
          role: user?.role ?? "customer",
          isActive: user?.isActive ?? false,
          vehicleType: profile.vehicleType,
          operatingDistrict: profile.operatingDistrict,
          momoPhone: profile.momoPhone,
          ratePerKmRwf: profile.ratePerKmRwf ?? null,
          approved: profile.approved,
          available: profile.available,
          verificationStatus: profile.verificationStatus ?? (profile.approved ? "approved" : "pending"),
          hasIdentityDocument: Boolean(profile.idDocumentStorageId),
          hasLicenseDocument: Boolean(profile.licenseDocumentStorageId),
          identityDocumentUrl: profile.idDocumentStorageId ? await ctx.storage.getUrl(profile.idDocumentStorageId) : null,
          licenseDocumentUrl: profile.licenseDocumentStorageId ? await ctx.storage.getUrl(profile.licenseDocumentStorageId) : null,
          officePhotoUrl: profile.officePhotoStorageId ? await ctx.storage.getUrl(profile.officePhotoStorageId) : null,
          officePhotoCapturedAt: profile.officePhotoCapturedAt ?? null,
        };
      })
    );

    return rows.sort(
      (a, b) =>
        Number(a.verificationStatus !== "pending") - Number(b.verificationStatus !== "pending") || b.appliedAt - a.appliedAt
    );
  },
});

/** Vendors with their owner, catalogue size and settlement position. */
export const businesses = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
    const all = await ctx.db.query("businesses").collect();

    const rows = await Promise.all(
      all.map(async (business) => {
        const [owner, products, orders, settlements] = await Promise.all([
          ctx.db.get(business.ownerId),
          ctx.db
            .query("products")
            .withIndex("by_business", (q) => q.eq("businessId", business._id))
            .collect(),
          ctx.db
            .query("orders")
            .withIndex("by_business", (q) => q.eq("businessId", business._id))
            .collect(),
          ctx.db
            .query("business_settlements")
            .withIndex("by_business", (q) => q.eq("businessId", business._id))
            .collect(),
        ]);

        const delivered = orders.filter((o) => o.status === "delivered");
        return {
          _id: business._id,
          name: business.name,
          category: business.category,
          phone: business.phone,
          momoPhone: business.momoPhone,
          address: business.address,
          coordinates: business.coordinates,
          logoUrl: business.logoUrl ?? null,
          status: business.status,
          isOpen: business.isOpen,
          commissionRate: business.commissionRate,
          registeredAt: business._creationTime,
          ownerName: owner?.name ?? "Unknown owner",
          ownerEmail: owner?.email ?? "—",
          productCount: products.length,
          orderCount: orders.length,
          deliveredCount: delivered.length,
          grossSales: delivered.reduce((sum, o) => sum + o.totalAmount, 0),
          owedAmount: settlements
            .filter((s) => s.status === "ready" || s.status === "held")
            .reduce((sum, s) => sum + s.amount, 0),
          paidAmount: settlements
            .filter((s) => s.status === "paid")
            .reduce((sum, s) => sum + s.amount, 0),
        };
      })
    );

    const rank: Record<string, number> = { pending: 0, active: 1, suspended: 2 };
    return rows.sort(
      (a, b) => rank[a.status] - rank[b.status] || b.registeredAt - a.registeredAt
    );
  },
});

/** Found-document listings with finder identity (admin sees the unmasked view). */
export const foundDocuments = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
    const documents = await ctx.db
      .query("found_documents")
      .order("desc")
      .take(200);

    return await Promise.all(
      documents.map(async (document) => {
        const [finder, claimer] = await Promise.all([
          ctx.db.get(document.finderId),
          document.claimedBy ? ctx.db.get(document.claimedBy) : null,
        ]);
        return {
          _id: document._id,
          documentType: document.documentType,
          holderNameMasked: document.holderNameMasked,
          identifyingHint: document.identifyingHint,
          foundArea: document.foundArea,
          pickupAddress: document.pickupAddress,
          finderName: finder?.name ?? "Unknown finder",
          finderPhone: document.finderPhone,
          finderCommission: document.finderCommission,
          claimedByName: claimer?.name ?? null,
          orderId: document.orderId ?? null,
          status: document.status,
          createdAt: document.createdAt,
        };
      })
    );
  },
});

type PayoutRow = {
  _id: string;
  kind: "rider" | "business" | "finder";
  party: string;
  phone: string | null;
  orderId: Id<"orders">;
  amount: number;
  status: string;
  earnedAt: number;
};

/** Money in, money owed, money out — one read for the finance screen. */
export const finance = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");

    const [riderEarnings, settlements, finderEarnings, orders] =
      await Promise.all([
        ctx.db.query("rider_earnings").collect(),
        ctx.db.query("business_settlements").collect(),
        ctx.db.query("finder_earnings").collect(),
        ctx.db.query("orders").collect(),
      ]);

    const userCache = new Map<string, Doc<"users"> | null>();
    const getUser = async (id: Id<"users">) => {
      const hit = userCache.get(id);
      if (hit !== undefined) return hit;
      const doc = await ctx.db.get(id);
      userCache.set(id, doc);
      return doc;
    };

    const riderRows: PayoutRow[] = await Promise.all(
      riderEarnings.map(async (earning) => {
        const rider = await getUser(earning.riderId);
        return {
          _id: earning._id,
          kind: "rider" as const,
          party: rider?.name ?? "Rider",
          phone: rider?.phone ?? null,
          orderId: earning.orderId,
          amount: earning.amount,
          status: earning.status,
          earnedAt: earning.earnedAt,
        };
      })
    );

    const businessRows: PayoutRow[] = await Promise.all(
      settlements.map(async (settlement) => {
        const business = await ctx.db.get(settlement.businessId);
        return {
          _id: settlement._id,
          kind: "business" as const,
          party: business?.name ?? "Business",
          phone: business?.momoPhone ?? null,
          orderId: settlement.orderId,
          amount: settlement.amount,
          status: settlement.status,
          earnedAt: settlement.createdAt,
        };
      })
    );

    const finderRows: PayoutRow[] = await Promise.all(
      finderEarnings.map(async (earning) => {
        const finder = await getUser(earning.finderId);
        return {
          _id: earning._id,
          kind: "finder" as const,
          party: finder?.name ?? "Finder",
          phone: finder?.phone ?? null,
          orderId: earning.orderId,
          amount: earning.amount,
          status: earning.status,
          earnedAt: earning.earnedAt,
        };
      })
    );

    const delivered = orders.filter((o) => o.status === "delivered");
    const paidOrders = orders.filter((o) => o.paymentStatus === "paid");

    const sumBy = (rows: PayoutRow[], statuses: string[]) =>
      rows
        .filter((r) => statuses.includes(r.status))
        .reduce((total, r) => total + r.amount, 0);

    return {
      totals: {
        grossRevenue: delivered.reduce((total, o) => total + o.totalAmount, 0),
        platformRevenue: delivered.reduce(
          (total, o) => total + (o.platformRevenue ?? 0),
          0
        ),
        deliveryFees: delivered.reduce(
          (total, o) => total + (o.deliveryFee ?? 0),
          0
        ),
        mobileMoneyPaid: paidOrders.filter(
          (o) => o.paymentMethod === "mobile_money"
        ).length,
        cashPaid: paidOrders.filter((o) => o.paymentMethod === "cash").length,
        failedPayments: orders.filter((o) => o.paymentStatus === "failed")
          .length,
      },
      owed: {
        riders: sumBy(riderRows, ["available", "held"]),
        businesses: sumBy(businessRows, ["ready", "held"]),
        finders: sumBy(finderRows, ["available"]),
      },
      paid: {
        riders: sumBy(riderRows, ["paid"]),
        businesses: sumBy(businessRows, ["paid"]),
        finders: sumBy(finderRows, ["paid"]),
      },
      payouts: [...riderRows, ...businessRows, ...finderRows].sort(
        (a, b) => b.earnedAt - a.earnedAt
      ),
    };
  },
});

/** Mark a rider payout as settled after the MoMo transfer is made. */
export const markRiderEarningPaid = mutation({
  args: { earningId: v.id("rider_earnings") },
  handler: async (ctx, { earningId }) => {
    await requireRole(ctx, "admin");
    const earning = await ctx.db.get(earningId);
    if (!earning) throw new Error("Earning not found");
    if (earning.status === "paid") return;
    if (earning.status === "held") {
      throw new Error("Earning is still held against an open delivery");
    }
    await ctx.db.patch(earningId, { status: "paid", paidAt: Date.now() });
  },
});

/** Mark a vendor settlement as settled. */
export const markSettlementPaid = mutation({
  args: { settlementId: v.id("business_settlements") },
  handler: async (ctx, { settlementId }) => {
    await requireRole(ctx, "admin");
    const settlement = await ctx.db.get(settlementId);
    if (!settlement) throw new Error("Settlement not found");
    if (settlement.status === "paid") return;
    if (settlement.status !== "ready") {
      throw new Error("Only settlements marked ready can be paid out");
    }
    await ctx.db.patch(settlementId, { status: "paid", paidAt: Date.now() });
  },
});

/** Mark a finder commission as settled. */
export const markFinderEarningPaid = mutation({
  args: { earningId: v.id("finder_earnings") },
  handler: async (ctx, { earningId }) => {
    await requireRole(ctx, "admin");
    const earning = await ctx.db.get(earningId);
    if (!earning) throw new Error("Earning not found");
    if (earning.status === "paid") return;
    await ctx.db.patch(earningId, { status: "paid" });
  },
});

/** Adjust a vendor's commission rate without touching their approval state. */
export const setCommissionRate = mutation({
  args: { businessId: v.id("businesses"), commissionRate: v.number() },
  handler: async (ctx, { businessId, commissionRate }) => {
    await requireRole(ctx, "admin");
    if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 0.5) {
      throw new Error("Commission rate must be between 0 and 0.5");
    }
    const business = await ctx.db.get(businessId);
    if (!business) throw new Error("Business not found");
    await ctx.db.patch(businessId, { commissionRate });
  },
});

/** Pull a found-document listing that is spam or resolved off-platform. */
export const removeFoundDocument = mutation({
  args: { documentId: v.id("found_documents") },
  handler: async (ctx, { documentId }) => {
    await requireRole(ctx, "admin");
    const document = await ctx.db.get(documentId);
    if (!document) throw new Error("Document not found");
    if (document.status === "in_delivery") {
      throw new Error("Cannot remove a listing that is already in delivery");
    }
    await ctx.db.patch(documentId, { status: "removed" });
  },
});
