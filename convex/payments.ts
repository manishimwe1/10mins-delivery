import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { getCurrentUser } from "./users";

/**
 * Payment reconciliation.
 *
 * These mutations are called from trusted server code (the Next.js API routes
 * under /api/momo), never from the browser. Convex mutations are public HTTP
 * endpoints, so each one requires a shared secret that only our server knows.
 *
 * Set the same value in both places:
 *   .env.local                       PAYMENT_WEBHOOK_SECRET=...
 *   npx convex env set PAYMENT_WEBHOOK_SECRET ...
 */
function assertServerCaller(secret: string) {
  const expected = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!expected) {
    throw new Error(
      "PAYMENT_WEBHOOK_SECRET is not configured on the Convex deployment"
    );
  }
  if (secret !== expected) {
    throw new Error("Unauthorized");
  }
}

/**
 * Record the MoMo transaction id on an order at the moment we request payment,
 * so the later callback can find the order it belongs to.
 */
export const attachPaymentReference = mutation({
  args: {
    secret: v.string(),
    orderId: v.id("orders"),
    paymentReference: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerCaller(args.secret);

    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("Order not found");
    if (order.status !== "pending" || order.paymentStatus === "paid") {
      throw new Error("Order is not awaiting payment");
    }
    if (order.foundDocumentId) {
      const document = await ctx.db.get(order.foundDocumentId);
      if (!document || (document.status !== "published" && document.orderId !== order._id)) throw new Error("This found document has already been claimed");
      await ctx.db.patch(document._id, { status: "claimed", claimedBy: order.customerId, orderId: order._id });
    }

    await ctx.db.patch(args.orderId, {
      paymentReference: args.paymentReference,
      paymentMethod: "mobile_money",
      paymentStatus: "pending",
    });
    return {
      amount: order.totalAmount,
      currency: process.env.MOMO_ENV === "sandbox" ? "EUR" : "RWF",
    };
  },
});

/**
 * Commit the outcome of a mobile money payment, matched by MoMo's reference id.
 *
 * The caller is responsible for having verified the outcome against MoMo's API
 * — this mutation trusts its `succeeded` argument, which is why it is gated.
 *
 * Idempotent: MoMo may deliver the same callback more than once, and the status
 * poll in the UI can race with it. Re-applying the same result is a no-op, and
 * an already-settled payment is never silently overwritten.
 */
export const applyPaymentResult = mutation({
  args: {
    secret: v.string(),
    paymentReference: v.string(),
    succeeded: v.boolean(),
  },
  handler: async (ctx, args) => {
    assertServerCaller(args.secret);

    const order = await ctx.db
      .query("orders")
      .withIndex("by_payment_reference", (q) =>
        q.eq("paymentReference", args.paymentReference)
      )
      .unique();

    if (!order) {
      // Not an error worth retrying: the reference isn't one of ours.
      return { matched: false, changed: false };
    }

    const nextStatus = args.succeeded ? "paid" : "failed";
    if (order.paymentStatus === nextStatus) {
      return { matched: true, changed: false, orderId: order._id };
    }
    if (order.paymentStatus === "paid" && !args.succeeded) {
      // Never downgrade a settled payment on a late or duplicate failure.
      return { matched: true, changed: false, orderId: order._id };
    }

    if (!args.succeeded && !order.stockRestocked) {
      for (const item of order.items) {
        const product = await ctx.db.get(item.productId);
        if (product) {
          await ctx.db.patch(product._id, {
            stock_quantity: product.stock_quantity + item.quantity,
          });
        }
      }
      if (order.foundDocumentId) {
        const document = await ctx.db.get(order.foundDocumentId);
        if (document?.orderId === order._id) await ctx.db.patch(document._id, { status: "published", claimedBy: undefined, orderId: undefined });
      }
    }

    if (args.succeeded && order.foundDocumentId) {
      const document = await ctx.db.get(order.foundDocumentId);
      if (document?.orderId === order._id) await ctx.db.patch(document._id, { status: "in_delivery" });
    }

    await ctx.db.patch(order._id, {
      paymentStatus: nextStatus,
      // A paid order joins the fulfilment pipeline; a failed one is dropped.
      // Orders already past `pending` keep whatever stage they've reached.
      ...(order.status === "pending"
        ? { status: args.succeeded ? ("confirmed" as const) : ("cancelled" as const) }
        : {}),
      ...(!args.succeeded ? { stockRestocked: true } : {}),
    });

    return { matched: true, changed: true, orderId: order._id };
  },
});

/**
 * Cash on delivery: the customer has committed to the order, so it enters the
 * pipeline immediately. Payment itself stays `pending` until the rider collects.
 *
 * Called from the browser, so this one is authenticated as the customer rather
 * than by shared secret — a customer may only confirm their own order.
 */
