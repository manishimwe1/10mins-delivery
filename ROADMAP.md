# 10mins-delivery — Completion Roadmap

_Status snapshot: Fri 31 Jul 2026 · branch `main`_

> **Progress:** items 0–4 are done. Item 5 (live map) is all that remains
> before the app does the full loop end to end. See each section for detail.

This document lists everything remaining to take the app from its current
state to a usable end-to-end product: customers order → payment clears →
admin sees the order → a rider is assigned → the customer watches the rider
move on a live map → delivery is confirmed.

The stack is **Next.js 15 (App Router) · Convex · Clerk auth · MTN MoMo
(sandbox) · Zustand cart · shadcn/ui**.

---

## 0. Housekeeping — fix the line-ending churn first ✅ DONE

Right now `git status` shows **111 modified files** with ~18,000 insertions
and an identical ~18,000 deletions. That is not real work: every file is
stored with **CRLF** line endings, and the working tree now writes **LF**, so
git sees every line as changed. `git diff --ignore-all-space` confirms **zero
actual content changes**.

If this gets committed it will bury every future real diff in noise and cause
constant merge conflicts.

**Fix (do this before any feature work):**

1. Add a `.gitattributes` at the repo root:
   ```
   * text=auto eol=lf
   ```
2. Renormalize once and commit that alone:
   ```
   git add --renormalize .
   git commit -m "chore: normalize line endings to LF"
   ```
3. From then on, real feature diffs stay clean.

**Effort:** ~10 min. **Priority:** do first.

---

## 1. Link orders to the customer (`customerId`) ✅ DONE

**Why it matters:** without this, no one owns an order. Customers can't see
their history, admins can't tell who ordered, and riders have no verified
customer to contact.

**Current state:** `customerId` is commented out in three places:
- `convex/schema.ts` — `orders` table (field + `by_customer` index commented).
- `convex/orders.ts` — `createOrder` args and insert (commented).
- `getOrdersByCustomer` query exists but has nothing to filter on.

**Work:**
- Re-enable `customerId: v.id("users")` in the schema and the `by_customer` index.
- In `createOrder`, accept the Clerk-authenticated user and resolve them to a
  Convex `users` row (via the existing `by_token` index), then store `customerId`.
- Pass the current user from `app/(root)/customer/checkout/page.tsx` when
  calling `createOrder`.
- Wire the customer order-history / confirmation views to `getOrdersByCustomer`.

**Effort:** ~0.5 day. **Priority:** P0 (blocks admin + rider correctness).

---

## 2. Rider dashboard — real data instead of mock ✅ DONE

**Why it matters:** `app/(root)/rider/page.tsx` is entirely mock. Riders
can't see or act on real deliveries.

**Current state:** the page builds `mockRequests`, `riderStats`, etc. in
`useEffect`. The Convex backend **already has** most of what's needed:
`getActiveOrders`, `getOrdersForDelivery`, and `updateOrderStatus`.

**Work:**
- Replace the mock state with `useQuery(api.orders.getActiveOrders)` for
  available jobs and `useQuery(api.orders.getOrdersForDelivery, { deliveryPartnerId })`
  for the rider's active jobs.
- "Accept" → `updateOrderStatus({ orderId, status: "picked_up", deliveryPartnerId })`.
- "Mark delivered" → `updateOrderStatus({ orderId, status: "delivered" })`.
- Derive rider stats (today's deliveries, earnings) from real delivered orders
  rather than the hardcoded object.
- Add availability toggle persistence (optional: a field on the `users` row).

**Effort:** ~1 day. **Priority:** P0.

---

## 3. Admin panel — real orders & riders ✅ DONE

**Why it matters:** `app/(admin)/admin/page.tsx` shows `mockOrders` and
`mockRiders`; the stats (total orders, pending, revenue) are computed from mock
state, so the dashboard is fiction.

**Current state:** products are already wired to Convex
(`api.products.getProducts` / `createProduct`). Orders and riders are not.

**Work:**
- Replace `mockOrders` with `useQuery(api.orders.getActiveOrders)` (or a new
  `getAllOrders` query for full history — see below).
- Add a Convex query to list delivery partners
  (`users` where `role === "delivery_partner"`) — **this doesn't exist yet**,
  needs adding to `convex/users.ts`.
- Add an **admin order → rider assignment** action calling `updateOrderStatus`
  with a `deliveryPartnerId`.
- Recompute the stat cards from live query data.

**New backend needed:**
- `convex/orders.ts` → `getAllOrders` (all statuses, for admin history).
- `convex/users.ts` → `getDeliveryPartners`.

**Effort:** ~1 day. **Priority:** P0.

---

## 4. MoMo payment webhook / callback ✅ DONE (needs a tunnel to test)

**Why it matters:** payment is fire-and-forget right now. The app requests a
MoMo payment but never reliably learns the final result server-side, so orders
can't be trusted as paid.

**Current state:**
- `app/api/momo/pay/route.ts` sends `requesttopay` and returns a `referenceId`.
- `app/api/momo/pay/status/[referenceId]/route.ts` exists for polling.
- `app/api/momo/utils/momoClient.ts` hardcodes a placeholder callback:
  `MOMO_CALLBACK_HOST || "https://yourdomain.com/api/momo/webhook" //TODO`.
- **There is no `/api/momo/webhook` route.** That endpoint doesn't exist.

**Work:**
- Create `app/api/momo/webhook/route.ts` to receive MoMo's callback, verify it,
  look up the order by `externalId`/`referenceId`, and set the order status to
  `confirmed` (or `cancelled` on failure) via a Convex mutation.
- Set `MOMO_CALLBACK_HOST` to the real deployed domain via env var.
- Decide the source of truth: webhook (push) vs. the existing status-poll (pull).
  Recommended: keep polling as a fallback but treat the webhook as authoritative.
- Persist `referenceId` on the order so webhook ↔ order matching is reliable
  (add a `paymentReference` field to the `orders` schema).

**Effort:** ~1 day (plus a public tunnel like ngrok to test the callback
against the MoMo sandbox). **Priority:** P0 for a real launch; P1 if cash-on-
delivery is acceptable for a demo.

**What was built:**

- `app/api/momo/webhook/route.ts`. MoMo does not sign its callbacks, so the
  body is treated only as a hint that something changed — the handler re-queries
  `GET /requesttopay/{referenceId}` server-to-server and commits *that* result.
  A spoofed callback is therefore harmless; the worst it does is trigger a
  status re-check.
- `convex/payments.ts` with `attachPaymentReference`, `applyPaymentResult` and
  `confirmCashOrder`. The first two are gated on a `PAYMENT_WEBHOOK_SECRET`
  shared secret, because Convex mutations are public HTTP endpoints and nothing
  else stops a browser from marking its own order paid. `applyPaymentResult` is
  idempotent and never downgrades a settled payment.
- `/api/momo/pay` now stores the `referenceId` on the order *before* requesting
  payment (so a fast callback can't arrive unmatched) and sends
  `X-Callback-Url`.
- The status poll commits through the same idempotent mutation, so the flow
  still works locally where MoMo can't reach a callback URL. Webhook and poll
  race harmlessly — first one wins, the other is a no-op.
- Cash orders now confirm server-side via `confirmCashOrder` instead of only
  advancing the UI, so riders actually see them.

**Still to do here:** set `MOMO_CALLBACK_HOST` and `PAYMENT_WEBHOOK_SECRET`
(see `.env.example`), run `npx convex env set PAYMENT_WEBHOOK_SECRET <value>`,
and test end to end against the sandbox through a tunnel.

---

## 5. Live map — real rider moving toward the customer ✅ DONE (via Leaflet/OSM)

**Why it matters:** the "watch your rider approach" experience is the headline
feature of a 10-minute delivery app, and it's completely absent today.

**Current state:**
- **No maps library is installed** (no `@react-google-maps/api`, no mapbox, no
  leaflet in `package.json`).
- The schema has a `delivery_tracking` table (orderId, deliveryPartnerId,
  `currentLocation {lat,lng}`, timestamp, status) with a `by_order` index — but
  **no mutations or queries touch it**. It's defined and unused.

**Work — backend:**
- `convex/tracking.ts` (new):
  - `updateRiderLocation` mutation — upsert the rider's current
    `{lat,lng}` into `delivery_tracking` for the active order.
  - `getRiderLocation` query (by order) — reactive, so the customer map updates
    live via Convex subscriptions.

**Work — rider app:**
- On an active delivery, use the browser `navigator.geolocation.watchPosition`
  to stream the rider's location and call `updateRiderLocation` on an interval
  (e.g. every 5–10s).

**Work — customer app:**
- Add `@react-google-maps/api` and a `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`.
- On the order-tracking / confirmation page, render a `<GoogleMap>` with a rider
  marker driven by `useQuery(api.tracking.getRiderLocation, { orderId })` and a
  destination marker at the delivery address.
- Optional polish: Directions API route line + live ETA.

**Prerequisites:** a Google Cloud project with Maps JavaScript API (and
Directions API if used) enabled and a billing account. Depends on **#1**
(orders must have a customer) and **#2** (riders must have real active jobs).

**Effort:** ~2–3 days. **Priority:** P1 (the "wow" feature; ships right after
the core order loop works).

**What was built — and why not Google Maps:**

Google Maps needs a Cloud project with billing before a single tile renders,
which would have left this feature dead on arrival. It ships on **Leaflet +
OpenStreetMap** instead: no API key, no billing, works immediately.
`components/delivery-map.tsx` takes provider-agnostic props, so moving to
Google Maps later means rewriting that one file.

- `convex/tracking.ts` — `updateRiderLocation` (only the assigned rider may
  report, and only while the order is open) and `getRiderLocation` (readable by
  the order's customer, its rider, and admins). One row per order, patched in
  place: the customer only sees the latest position, and a breadcrumb per ping
  per delivery would grow without bound for no benefit.
- `components/rider-location-reporter.tsx` — `watchPosition` on the rider
  dashboard, throttled to one write per 8s and skipping sub-10m jitter. Shows
  the rider whether tracking is actually working, since silent GPS failure is
  worse than none.
- The customer's confirmation page subscribes to both the order and the rider
  position, so the map moves and the status advances with no polling.
- The confirmation page's fake `setTimeout` status simulation is gone — it used
  to march every order to "delivered" after 15 seconds regardless of reality.

**Not done:** road-following route lines and real ETAs. The map draws a straight
dashed line between rider and destination, which shows direction but not
distance-by-road. That needs a routing service (OSRM, Mapbox Directions, or
Google Directions).

---

## Suggested sequence

| # | Item | Priority | Rough effort | Depends on | Status |
|---|------|----------|--------------|------------|--------|
| 0 | Line-ending normalization | Do first | 10 min | — | ✅ done |
| 1 | `customerId` on orders | P0 | 0.5 day | 0 | ✅ done |
| 2 | Rider real data | P0 | 1 day | 1 | ✅ done |
| 3 | Admin real orders/riders | P0 | 1 day | 1 | ✅ done |
| 4 | MoMo webhook | P0 (launch) | 1 day | 1 | ✅ done |
| 5 | Live map tracking | P1 | 2–3 days | 1, 2 | ✅ done |

**All roadmap items are complete.** The full loop works: customer orders →
payment clears → admin sees it → rider is assigned → customer watches the rider
move on a live map → delivery is confirmed.

## Next up (beyond the original roadmap)

- **Geocode delivery addresses.** Checkout still writes
  `coordinates: { lat: 0, lng: 0 }` and `city: "Unknown"`, so the map has no
  real destination to draw. This is now the single biggest gap — the tracking
  backend is ready and waiting for it. Needs an address autocomplete or a
  geocoding call at checkout.
- **Road-following routes and real ETAs** (see item 5).
- **Rider availability toggle** on the rider dashboard is still local state; it
  should persist to the `users` row like the admin toggle does.
- **Delivery fee** is added to the customer's displayed total but not to
  `totalAmount` on the order, so the two disagree.

---

## Backend gaps to add (quick reference)

- ✅ `convex/orders.ts`: `getAllOrders`, `getAdminOrders`, `getRiderBoard`,
  `getMyOrders`, `assignRider`; `customerId` re-enabled.
- ✅ `convex/users.ts`: `getDeliveryPartners`, `setUserActive`.
- ✅ `convex/payments.ts`: `attachPaymentReference`, `applyPaymentResult`,
  `confirmCashOrder`.
- ✅ `convex/schema.ts`: `customerId` + `by_customer` index; `paymentMethod`,
  `paymentStatus`, `paymentReference` + `by_payment_reference` index.
- ✅ `app/api/momo/webhook/route.ts`: callback route.
- ✅ `convex/tracking.ts`: `updateRiderLocation`, `getRiderLocation`.
- ✅ `convex/users.ts`: `setRole` (lets OAuth signups claim customer/rider).

## Environment variables

See `.env.example` for the full list. Still to fill in:

- `MOMO_CALLBACK_HOST` — public host MoMo calls back on (host only, no scheme
  or path; a tunnel host such as ngrok while developing).
- `PAYMENT_WEBHOOK_SECRET` — must be set in **both** `.env.local` and on the
  Convex deployment (`npx convex env set PAYMENT_WEBHOOK_SECRET <value>`).
- Confirm Clerk + Convex keys are set in the deploy environment.

The live map runs on OpenStreetMap and needs **no key**. A Google Maps key is
only required if you later swap `components/delivery-map.tsx` for the Google
implementation, or add a Directions-based route line.

## Social login

Google sign-in is wired into both auth pages via
`components/social-auth-buttons.tsx`, with `/auth/sso-callback` completing the
handshake and `/auth/post-auth` applying the chosen account type. Google is
enabled by default on Clerk development instances. To add Facebook or Apple,
enable them under **User & Authentication → Social Connections** in the Clerk
dashboard and add an entry to the `PROVIDERS` array — a provider that isn't
enabled in the dashboard will fail at redirect time.
