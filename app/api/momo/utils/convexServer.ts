import { ConvexHttpClient } from "convex/browser";

/**
 * Convex client for use inside API routes (server-side only).
 *
 * NEXT_PUBLIC_CONVEX_URL is already set for the browser client; reuse it here
 * rather than introducing a second source of truth for the deployment URL.
 */
export function convexServerClient() {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) {
    throw new Error("NEXT_PUBLIC_CONVEX_URL is not set");
  }
  return new ConvexHttpClient(url);
}

/**
 * Shared secret proving to Convex that a mutation call came from our server and
 * not from a browser. Must match the value set on the Convex deployment with
 * `npx convex env set PAYMENT_WEBHOOK_SECRET ...`.
 */
export function paymentWebhookSecret() {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error("PAYMENT_WEBHOOK_SECRET is not set");
  }
  return secret;
}
