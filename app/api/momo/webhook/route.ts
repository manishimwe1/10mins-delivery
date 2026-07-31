import { NextRequest, NextResponse } from "next/server";
import axios from "axios";
import { api } from "@/convex/_generated/api";
import { getAccessToken, sandboxHeaders } from "../utils/momoClient";
import { convexServerClient, paymentWebhookSecret } from "../utils/convexServer";

const MOMO_USER_ID = process.env.MOMO_USER_ID!;
const MOMO_API_KEY = process.env.MOMO_API_KEY!;
const MOMO_API_BASE =
  process.env.MOMO_API_BASE || "https://sandbox.momodeveloper.mtn.com";

/**
 * MTN MoMo payment callback.
 *
 * MoMo does not sign its callbacks, so the body is treated purely as a hint
 * that *something* changed. The authoritative outcome is fetched back from
 * MoMo's API before anything is written. That makes a spoofed request
 * harmless: the worst it can do is trigger a status re-check.
 *
 * Always responds 200 for references we recognise — a non-2xx makes MoMo retry,
 * and a retry won't fix a payment that genuinely failed.
 */
export async function POST(req: NextRequest) {
  let referenceId: string | undefined;

  try {
    const body: unknown = await req.json().catch(() => ({}));

    // MoMo has used several field names for the transaction id across
    // environments; accept the ones we've seen, then fall back to the header.
    if (body && typeof body === "object") {
      const b = body as Record<string, unknown>;
      for (const key of ["referenceId", "financialTransactionId", "externalId"]) {
        if (typeof b[key] === "string" && b[key]) {
          referenceId = b[key] as string;
          break;
        }
      }
    }
    referenceId ??= req.headers.get("x-reference-id") ?? undefined;

    if (!referenceId) {
      return NextResponse.json(
        { error: "Missing payment reference" },
        { status: 400 }
      );
    }

    // --- Verify with MoMo rather than trusting the callback body. ---
    const accessToken = await getAccessToken(MOMO_USER_ID, MOMO_API_KEY);
    const verified = await axios.get(
      `${MOMO_API_BASE}/collection/v1_0/requesttopay/${referenceId}`,
      { headers: sandboxHeaders(undefined, accessToken) }
    );

    const status: string = verified.data?.status ?? "PENDING";

    // PENDING means the customer hasn't acted yet — nothing to commit.
    if (status !== "SUCCESSFUL" && status !== "FAILED") {
      return NextResponse.json({ referenceId, status, committed: false });
    }

    const result = await convexServerClient().mutation(
      api.payments.applyPaymentResult,
      {
        secret: paymentWebhookSecret(),
        paymentReference: referenceId,
        succeeded: status === "SUCCESSFUL",
      }
    );

    if (!result.matched) {
      console.warn(`[momo] callback for unknown reference ${referenceId}`);
    }

    return NextResponse.json({
      referenceId,
      status,
      committed: result.changed,
    });
  } catch (error) {
    const detail =
      axios.isAxiosError(error) && error.response
        ? error.response.data
        : error instanceof Error
          ? error.message
          : "Unknown error";
    console.error("[momo] webhook failed", { referenceId, detail });

    // 500 so MoMo retries — the failure here is ours (network, config), not a
    // verdict on the payment.
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}

/**
 * Some MoMo configurations probe the callback URL with a GET before enabling it.
 */
export async function GET() {
  return NextResponse.json({ ok: true });
}
