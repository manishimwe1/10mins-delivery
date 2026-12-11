import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    email: v.string(),
    emailVerified: v.boolean(),
    updatedAt: v.string(),
    name: v.string(),
    phone: v.optional(v.string()),
    tokenIdentifier: v.string(),
    pictureUrl: v.string(),
    role: v.union(
      v.literal("customer"),
      v.literal("delivery_partner"),
      v.literal("business_owner"),
      v.literal("admin")
    ),
    address: v.optional(
      v.object({
        street: v.string(),
        city: v.string(),
        zipCode: v.string(),
        coordinates: v.object({
          lat: v.number(),
          lng: v.number(),
        }),
      })
    ),
    isActive: v.boolean(),
  })
    .index("by_email", ["email"])
    .index("by_token", ["tokenIdentifier"]),

  products: defineTable({
    businessId: v.optional(v.id("businesses")),
    name: v.string(),
    description: v.string(),
    price: v.number(),
    category: v.string(),
    image_url: v.array(v.string()),
    stock_quantity: v.number(),
    unit: v.optional(v.string()),
    costPrice: v.optional(v.number()),
    isActive: v.optional(v.boolean()),
  })
    .index("by_category", ["category"])
    .index("by_business", ["businessId"]),

  businesses: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    description: v.optional(v.string()),
    category: v.string(),
    phone: v.string(),
    momoPhone: v.string(),
    address: v.string(),
    coordinates: v.object({ lat: v.number(), lng: v.number() }),
    logoUrl: v.optional(v.string()),
    status: v.union(v.literal("pending"), v.literal("active"), v.literal("suspended")),
    commissionRate: v.number(),
    isOpen: v.boolean(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_status", ["status"]),

  courier_profiles: defineTable({
    userId: v.id("users"),
    vehicleType: v.union(v.literal("bicycle"), v.literal("motorcycle"), v.literal("car"), v.literal("walking")),
    operatingDistrict: v.string(),
    momoPhone: v.string(),
    approved: v.boolean(),
    available: v.boolean(),
    ratePerKmRwf: v.optional(v.number()),
    // Verification documents only exist while an application is under review.
    // They are deleted after a decision; these optional fields keep legacy
    // profiles valid during the rollout.
    idDocumentStorageId: v.optional(v.id("_storage")),
    licenseDocumentStorageId: v.optional(v.id("_storage")),
    verificationStatus: v.optional(v.union(v.literal("pending"), v.literal("approved"), v.literal("rejected"))),
    consentedAt: v.optional(v.number()),
    verifiedAt: v.optional(v.number()),
    // Captured by an admin with the rider physically present at the office.
    // Kept separately from temporary application documents for future face matching.
    officePhotoStorageId: v.optional(v.id("_storage")),
    officePhotoCapturedAt: v.optional(v.number()),
  }).index("by_user", ["userId"]),

  rider_verification_uploads: defineTable({
    userId: v.id("users"),
    storageId: v.id("_storage"),
    kind: v.union(v.literal("identity"), v.literal("driving_license")),
    createdAt: v.number(),
  }).index("by_user_and_kind", ["userId", "kind"]),

  courier_presence: defineTable({
    userId: v.id("users"),
    currentLocation: v.object({ lat: v.number(), lng: v.number() }),
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),

  inventory: defineTable({
    productId: v.id("products"),
    hubId: v.id("fulfillment_hubs"),
    quantity: v.number(),
    reservedQuantity: v.number(),
  }).index("by_product_hub", ["productId", "hubId"]),

  fulfillment_hubs: defineTable({
    name: v.string(),
    address: v.string(),
    coordinates: v.object({
      lat: v.number(),
      lng: v.number(),
    }),
    radius: v.number(), // delivery radius in km
    isActive: v.boolean(),
  }),

  orders: defineTable({
    // Optional so pre-existing orders and guest checkout still validate.
    customerId: v.optional(v.id("users")),
      guestAccessToken: v.optional(v.string()),
    // Contact details captured at checkout (rider needs to reach the customer).
    contactName: v.optional(v.string()),
    contactPhone: v.optional(v.string()),
    items: v.array(
      v.object({
        productId: v.id("products"),
        quantity: v.number(),
        price: v.number(),
      })
    ),
    totalAmount: v.number(),
    subtotal: v.optional(v.number()),
    deliveryFee: v.optional(v.number()),
    hubId: v.optional(v.id("fulfillment_hubs")),
    businessId: v.optional(v.id("businesses")),
    orderKind: v.optional(v.union(v.literal("commerce"), v.literal("delivery_request"), v.literal("product_delivery"), v.literal("found_document_delivery"))),
    sourceProductId: v.optional(v.id("products")),
    foundDocumentId: v.optional(v.id("found_documents")),
    finderId: v.optional(v.id("users")),
    finderCommission: v.optional(v.number()),
    packageCategory: v.optional(v.union(v.literal("documents"), v.literal("food"), v.literal("parcel"), v.literal("fragile"), v.literal("other"))),
    packageSize: v.optional(v.union(v.literal("small"), v.literal("medium"), v.literal("large"))),
    packageDescription: v.optional(v.string()),
    pickupAddress: v.optional(v.object({
      street: v.string(),
      city: v.string(),
      coordinates: v.object({ lat: v.number(), lng: v.number() }),
    })),
    recipientName: v.optional(v.string()),
    recipientPhone: v.optional(v.string()),
    distanceKm: v.optional(v.number()),
    /** Encoded road path the rider is expected to ride. Empty when estimated. */
    routePolyline: v.optional(v.string()),
    /** "google" = real road distance, "estimate" = straight line with detour factor. */
    distanceSource: v.optional(v.union(v.literal("google"), v.literal("estimate"))),
    deliveryAddress: v.object({
      street: v.string(),
      city: v.string(),
      zipCode: v.string(),
      coordinates: v.object({
        lat: v.number(),
        lng: v.number(),
      }),
    }),
    status: v.union(
      v.literal("pending"),
      v.literal("confirmed"),
      v.literal("preparing"),
      v.literal("ready_for_pickup"),
      v.literal("picked_up"),
      v.literal("out_for_delivery"),
      v.literal("delivered"),
      v.literal("cancelled")
    ),
    // hubId: v.id("fulfillment_hubs"),
    deliveryPartnerId: v.optional(v.id("users")),
    requestedRiderId: v.optional(v.id("users")),
    riderRequestExpiresAt: v.optional(v.number()),
    riderRatePerKmRwf: v.optional(v.number()),
    riderQuotedAmount: v.optional(v.number()),
    estimatedDeliveryTime: v.number(),
    actualDeliveryTime: v.optional(v.number()),
    notes: v.optional(v.string()),
    // Payment tracking (used by the MoMo webhook to reconcile).
    paymentMethod: v.optional(
      v.union(v.literal("cash"), v.literal("mobile_money"))
    ),
    paymentStatus: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("paid"),
        v.literal("failed")
      )
    ),
    paymentReference: v.optional(v.string()),
    deliveryCode: v.optional(v.string()),
    cancellationReason: v.optional(v.string()),
    stockRestocked: v.optional(v.boolean()),
    riderEarning: v.optional(v.number()),
    businessPayout: v.optional(v.number()),
    platformRevenue: v.optional(v.number()),
    settlementStatus: v.optional(v.union(v.literal("held"), v.literal("ready"), v.literal("paid"), v.literal("refunded"))),
  })
    .index("by_customer", ["customerId"])
    .index("by_status", ["status"])
    .index("by_delivery_partner", ["deliveryPartnerId"])
    .index("by_business", ["businessId"])
    .index("by_payment_reference", ["paymentReference"]),

  found_documents: defineTable({
    finderId: v.id("users"),
    documentType: v.union(v.literal("national_id"), v.literal("driving_license"), v.literal("passport"), v.literal("bank_card"), v.literal("certificate"), v.literal("other")),
    holderNameMasked: v.string(),
    holderNameNormalized: v.string(),
    identifyingHint: v.string(),
    foundArea: v.string(),
    pickupAddress: v.object({ street: v.string(), city: v.string(), coordinates: v.object({ lat: v.number(), lng: v.number() }) }),
    finderPhone: v.string(),
    finderCommission: v.number(),
    status: v.union(v.literal("published"), v.literal("claimed"), v.literal("in_delivery"), v.literal("returned"), v.literal("removed")),
    claimedBy: v.optional(v.id("users")),
    orderId: v.optional(v.id("orders")),
    createdAt: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_finder", ["finderId"]),

  finder_earnings: defineTable({
    finderId: v.id("users"),
    foundDocumentId: v.id("found_documents"),
    orderId: v.id("orders"),
    amount: v.number(),
    status: v.union(v.literal("available"), v.literal("paid")),
    earnedAt: v.number(),
  })
    .index("by_finder", ["finderId"])
    .index("by_order", ["orderId"]),

  delivery_proofs: defineTable({
    orderId: v.id("orders"),
    customerId: v.id("users"),
    deliveryPartnerId: v.id("users"),
    pin: v.string(),
    expiresAt: v.number(),
    usedAt: v.optional(v.number()),
  })
    .index("by_order", ["orderId"]),

  rider_earnings: defineTable({
    riderId: v.id("users"),
    orderId: v.id("orders"),
    amount: v.number(),
    status: v.union(v.literal("available"), v.literal("paid"), v.literal("held")),
    earnedAt: v.number(),
    paidAt: v.optional(v.number()),
  })
    .index("by_rider", ["riderId"])
    .index("by_order", ["orderId"]),

  business_settlements: defineTable({
    businessId: v.id("businesses"),
    orderId: v.id("orders"),
    amount: v.number(),
    status: v.union(v.literal("ready"), v.literal("paid"), v.literal("held"), v.literal("refunded")),
    createdAt: v.number(),
    paidAt: v.optional(v.number()),
  })
    .index("by_business", ["businessId"])
    .index("by_order", ["orderId"]),

  /**
   * Road routes from the Google Routes API, keyed by rounded pin coordinates.
   * Two jobs: stop re-billing the same lookup, and give the order mutation a
   * trustworthy distance it can read without calling out to the network.
   */
  route_cache: defineTable({
    key: v.string(),
    distanceKm: v.number(),
    minutes: v.number(),
    polyline: v.string(),
    createdAt: v.number(),
  }).index("by_key", ["key"]),

  delivery_tracking: defineTable({
    orderId: v.id("orders"),
    deliveryPartnerId: v.id("users"),
    currentLocation: v.object({
      lat: v.number(),
      lng: v.number(),
    }),
    timestamp: v.number(),
    status: v.string(),
  }).index("by_order", ["orderId"]),
});
