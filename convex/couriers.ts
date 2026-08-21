import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { getCurrentUserOrThrow, requireRole } from "./users";
import { ROUTE_CACHE_TTL_MS, estimateRoadRoute, routeCacheKey } from "./roadRoute";

const DEFAULT_RATE_PER_KM_RWF = 350;
const MIN_RATE_PER_KM_RWF = 200;
const MAX_RATE_PER_KM_RWF = 1500;
const MIN_RIDER_EARNING_RWF = 800;
const NEARBY_RADIUS_KM = 20;
const PRESENCE_FRESH_MS = 60_000;
const PLATFORM_PERCENT = 0.12;
const MIN_PLATFORM_FEE_RWF = 300;
const ACTIVE_DELIVERY_STATUSES = new Set(["confirmed", "preparing", "ready_for_pickup", "picked_up", "out_for_delivery"]);
const MAX_VERIFICATION_FILE_BYTES = 8 * 1024 * 1024;
const ALLOWED_VERIFICATION_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const MAX_OFFICE_PHOTO_BYTES = 5 * 1024 * 1024;
const OFFICE_PHOTO_MAX_AGE_MS = 10 * 60 * 1000;
const ALLOWED_OFFICE_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const pointValidator = v.object({ lat: v.number(), lng: v.number() });
const uploadKindValidator = v.union(v.literal("identity"), v.literal("driving_license"));

export const generateVerificationUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await getCurrentUserOrThrow(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const recordVerificationUpload = mutation({
  args: { storageId: v.id("_storage"), kind: uploadKindValidator },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrThrow(ctx);
    const metadata = await ctx.db.system.get(args.storageId);
    if (!metadata) throw new Error("Uploaded document was not found");
    if (metadata.size > MAX_VERIFICATION_FILE_BYTES) {
      await ctx.storage.delete(args.storageId);
      throw new Error("Verification files must be smaller than 8 MB");
    }
    if (!metadata.contentType || !ALLOWED_VERIFICATION_TYPES.has(metadata.contentType)) {
      await ctx.storage.delete(args.storageId);
      throw new Error("Use a JPG, PNG, WebP, or PDF document");
    }

    const previous = await ctx.db
      .query("rider_verification_uploads")
      .withIndex("by_user_and_kind", (q) => q.eq("userId", user._id).eq("kind", args.kind))
      .unique();
    if (previous) {
      await ctx.storage.delete(previous.storageId);
      await ctx.db.delete(previous._id);
    }
    return await ctx.db.insert("rider_verification_uploads", {
      userId: user._id,
      storageId: args.storageId,
      kind: args.kind,
      createdAt: Date.now(),
    });
  },
});

async function ownedUpload(ctx: MutationCtx, uploadId: Id<"rider_verification_uploads">, userId: Id<"users">, kind: "identity" | "driving_license") {
  const upload = await ctx.db.get(uploadId);
  if (!upload || upload.userId !== userId || upload.kind !== kind) throw new Error(`Valid ${kind.replace("_", " ")} document required`);
  return upload;
}

function distanceInKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const radius = 6371;
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const value = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function roundToHundred(value: number) {
  return Math.ceil(value / 100) * 100;
}

export const apply = mutation({
  args: {
    vehicleType: v.union(v.literal("bicycle"), v.literal("motorcycle"), v.literal("car"), v.literal("walking")),
    operatingDistrict: v.string(),
    momoPhone: v.string(),
    identityUploadId: v.id("rider_verification_uploads"),
    licenseUploadId: v.optional(v.id("rider_verification_uploads")),
    privacyConsent: v.boolean(),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, "customer");
    if (!args.privacyConsent) throw new Error("Consent is required to verify your documents");
    const identityUpload = await ownedUpload(ctx, args.identityUploadId, user._id, "identity");
    const requiresLicense = args.vehicleType === "motorcycle" || args.vehicleType === "car";
    if (requiresLicense && !args.licenseUploadId) throw new Error("A driving licence is required for this vehicle");
    const licenseUpload = args.licenseUploadId
      ? await ownedUpload(ctx, args.licenseUploadId, user._id, "driving_license")
      : null;
    const existing = await ctx.db
      .query("courier_profiles")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .unique();
    if (existing) throw new Error("Courier application already exists");
    const profileId = await ctx.db.insert("courier_profiles", {
      userId: user._id,
      vehicleType: args.vehicleType,
      operatingDistrict: args.operatingDistrict,
      momoPhone: args.momoPhone,
      approved: false,
      available: false,
      idDocumentStorageId: identityUpload.storageId,
      licenseDocumentStorageId: licenseUpload?.storageId,
      verificationStatus: "pending",
      consentedAt: Date.now(),
    });
    await ctx.db.delete(identityUpload._id);
    if (licenseUpload) await ctx.db.delete(licenseUpload._id);
    return profileId;
  },
});

export const attachVerificationDocuments = mutation({
  args: {
    identityUploadId: v.id("rider_verification_uploads"),
    licenseUploadId: v.optional(v.id("rider_verification_uploads")),
    privacyConsent: v.boolean(),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, "customer");
    if (!args.privacyConsent) throw new Error("Consent is required to verify your documents");
    const profile = await ctx.db.query("courier_profiles").withIndex("by_user", (q) => q.eq("userId", user._id)).unique();
    if (!profile || profile.approved) throw new Error("No pending rider application found");
    const identityUpload = await ownedUpload(ctx, args.identityUploadId, user._id, "identity");
    const requiresLicense = profile.vehicleType === "motorcycle" || profile.vehicleType === "car";
    if (requiresLicense && !args.licenseUploadId) throw new Error("A driving licence is required for this vehicle");
    const licenseUpload = args.licenseUploadId ? await ownedUpload(ctx, args.licenseUploadId, user._id, "driving_license") : null;
    if (profile.idDocumentStorageId) await ctx.storage.delete(profile.idDocumentStorageId);
    if (profile.licenseDocumentStorageId) await ctx.storage.delete(profile.licenseDocumentStorageId);
    await ctx.db.patch(profile._id, {
      idDocumentStorageId: identityUpload.storageId,
      licenseDocumentStorageId: licenseUpload?.storageId,
      verificationStatus: "pending",
      consentedAt: Date.now(),
    });
    await ctx.db.delete(identityUpload._id);
    if (licenseUpload) await ctx.db.delete(licenseUpload._id);
    return null;
  },
});

export const myProfile = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrThrow(ctx);
    return await ctx.db
      .query("courier_profiles")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .unique();
  },
});

export const generateOfficePhotoUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
    return await ctx.storage.generateUploadUrl();
  },
});

export const approve = mutation({
  args: {
    courierProfileId: v.id("courier_profiles"),
    approved: v.boolean(),
    officePhotoStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, { courierProfileId, approved, officePhotoStorageId }) => {
    await requireRole(ctx, "admin");
    const profile = await ctx.db.get(courierProfileId);
    if (!profile) throw new Error("Courier profile not found");
    const requiresLicense = profile.vehicleType === "motorcycle" || profile.vehicleType === "car";
    if (approved && (!profile.idDocumentStorageId || (requiresLicense && !profile.licenseDocumentStorageId))) {
      throw new Error("The applicant must submit all required verification documents before approval");
    }
    if (approved && !officePhotoStorageId) {
      throw new Error("Take a current in-office photo of the rider before approval");
    }
    if (approved && officePhotoStorageId) {
      const photo = await ctx.db.system.get(officePhotoStorageId);
      if (!photo) throw new Error("The captured rider photo was not found");
      if (photo.size > MAX_OFFICE_PHOTO_BYTES) {
        await ctx.storage.delete(officePhotoStorageId);
        throw new Error("The rider photo must be smaller than 5 MB");
      }
      if (!photo.contentType || !ALLOWED_OFFICE_PHOTO_TYPES.has(photo.contentType)) {
        await ctx.storage.delete(officePhotoStorageId);
        throw new Error("The rider photo must be a JPG, PNG, or WebP image");
      }
      if (Date.now() - photo._creationTime > OFFICE_PHOTO_MAX_AGE_MS) {
        await ctx.storage.delete(officePhotoStorageId);
        throw new Error("The rider photo expired. Take a new photo before approval");
      }
    }
    if (profile.idDocumentStorageId) await ctx.storage.delete(profile.idDocumentStorageId);
    if (profile.licenseDocumentStorageId) await ctx.storage.delete(profile.licenseDocumentStorageId);
    if (approved && profile.officePhotoStorageId && profile.officePhotoStorageId !== officePhotoStorageId) {
      await ctx.storage.delete(profile.officePhotoStorageId);
    }
    await ctx.db.patch(courierProfileId, {
      approved,
      available: approved,
      verificationStatus: approved ? "approved" : "rejected",
      verifiedAt: Date.now(),
      idDocumentStorageId: undefined,
      licenseDocumentStorageId: undefined,
      ...(approved ? {
        officePhotoStorageId,
        officePhotoCapturedAt: Date.now(),
      } : {}),
    });
    await ctx.db.patch(profile.userId, {
      role: approved ? "delivery_partner" : "customer",
      isActive: approved,
      updatedAt: new Date().toISOString(),
    });
  },
});

export const setAvailability = mutation({
  args: { available: v.boolean() },
  handler: async (ctx, { available }) => {
    const rider = await requireRole(ctx, "delivery_partner");
    const profile = await ctx.db
      .query("courier_profiles")
      .withIndex("by_user", (q) => q.eq("userId", rider._id))
      .unique();
    if (!profile || !profile.approved) throw new Error("Courier is not approved");
    await ctx.db.patch(profile._id, { available });
  },
});

export const setRatePerKm = mutation({
  args: { ratePerKmRwf: v.number() },
  handler: async (ctx, { ratePerKmRwf }) => {
    const rider = await requireRole(ctx, "delivery_partner");
    if (!Number.isInteger(ratePerKmRwf) || ratePerKmRwf < MIN_RATE_PER_KM_RWF || ratePerKmRwf > MAX_RATE_PER_KM_RWF) {
      throw new Error(`Rate must be a whole number between ${MIN_RATE_PER_KM_RWF} and ${MAX_RATE_PER_KM_RWF} RWF per km`);
    }
    const profile = await ctx.db.query("courier_profiles").withIndex("by_user", (q) => q.eq("userId", rider._id)).unique();
    if (!profile?.approved) throw new Error("Courier is not approved");
    await ctx.db.patch(profile._id, { ratePerKmRwf });
    return ratePerKmRwf;
  },
});

export const updatePresence = mutation({
  args: { location: pointValidator },
  handler: async (ctx, { location }) => {
    const rider = await requireRole(ctx, "delivery_partner");
    if (!Number.isFinite(location.lat) || !Number.isFinite(location.lng) || Math.abs(location.lat) > 90 || Math.abs(location.lng) > 180) {
      throw new Error("Invalid rider location");
    }
    const profile = await ctx.db.query("courier_profiles").withIndex("by_user", (q) => q.eq("userId", rider._id)).unique();
    if (!profile?.approved || !profile.available) return null;
    const existing = await ctx.db.query("courier_presence").withIndex("by_user", (q) => q.eq("userId", rider._id)).unique();
    const fields = { userId: rider._id, currentLocation: location, updatedAt: Date.now() };
    if (existing) await ctx.db.patch(existing._id, fields);
    else await ctx.db.insert("courier_presence", fields);
    return null;
  },
});

export const getNearby = query({
  args: {
    pickup: pointValidator,
    destination: v.optional(pointValidator),
    packageSize: v.union(v.literal("small"), v.literal("medium"), v.literal("large")),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    await requireRole(ctx, "customer");
    const profiles = await ctx.db.query("courier_profiles").take(100);
    const sizeCharge = { small: 0, medium: 500, large: 1200 }[args.packageSize];
    // Rider cards must quote the same road distance the order mutation will
    // charge, so read the cached route rather than measuring the straight line.
    const destination = args.destination;
    let routeDistanceKm: number | null = null;
    if (destination) {
      const cached = await ctx.db
        .query("route_cache")
        .withIndex("by_key", (q) => q.eq("key", routeCacheKey(args.pickup, destination)))
        .unique();
      routeDistanceKm =
        cached && Date.now() - cached.createdAt <= ROUTE_CACHE_TTL_MS
          ? cached.distanceKm
          : estimateRoadRoute(args.pickup, destination).distanceKm;
    }
    const candidates = await Promise.all(profiles.filter((profile) => profile.approved && profile.available).map(async (profile) => {
      const presence = await ctx.db.query("courier_presence").withIndex("by_user", (q) => q.eq("userId", profile.userId)).unique();
      if (!presence || args.now - presence.updatedAt > PRESENCE_FRESH_MS) return null;
      const pickupDistanceKm = distanceInKm(args.pickup, presence.currentLocation);
      if (pickupDistanceKm > NEARBY_RADIUS_KM) return null;
      const user = await ctx.db.get(profile.userId);
      if (!user?.isActive || user.role !== "delivery_partner") return null;
      const assignedOrders = await ctx.db.query("orders").withIndex("by_delivery_partner", (q) => q.eq("deliveryPartnerId", user._id)).order("desc").take(10);
      if (assignedOrders.some((order) => ACTIVE_DELIVERY_STATUSES.has(order.status))) return null;
      const ratePerKmRwf = profile.ratePerKmRwf ?? DEFAULT_RATE_PER_KM_RWF;
      const riderAmount = routeDistanceKm === null ? null : roundToHundred(Math.max(MIN_RIDER_EARNING_RWF, routeDistanceKm * ratePerKmRwf + sizeCharge));
      const platformFee = riderAmount === null ? null : roundToHundred(Math.max(MIN_PLATFORM_FEE_RWF, riderAmount * PLATFORM_PERCENT));
      return {
        userId: user._id,
        name: user.name,
        pictureUrl: user.pictureUrl,
        vehicleType: profile.vehicleType,
        operatingDistrict: profile.operatingDistrict,
        location: presence.currentLocation,
        pickupDistanceKm: Math.round(pickupDistanceKm * 10) / 10,
        pickupEtaMinutes: Math.max(2, Math.ceil(pickupDistanceKm * (profile.vehicleType === "bicycle" ? 5 : 3))),
        ratePerKmRwf,
        routeDistanceKm: routeDistanceKm === null ? null : Math.round(routeDistanceKm * 10) / 10,
        riderAmount,
        platformFee,
        totalDeliveryFee: riderAmount === null || platformFee === null ? null : riderAmount + platformFee,
        updatedAt: presence.updatedAt,
      };
    }));
    const nearby = candidates.filter(
      (candidate): candidate is NonNullable<typeof candidate> => candidate !== null
    );
    return nearby.sort((a, b) => a.pickupDistanceKm - b.pickupDistanceKm).slice(0, 12);
  },
});
