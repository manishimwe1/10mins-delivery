import { NextRequest, NextResponse } from "next/server";
import axios from "axios";
import { api } from "@/convex/_generated/api";
import { getAccessToken, sandboxHeaders } from "../../../utils/momoClient";
import {
  convexServerClient,
  paymentWebhookSecret,
} from "../../../utils/convexServer";

const MOMO_USER_ID = process.env.MOMO_USER_ID!;
const MOMO_API_KEY = process.env.MOMO_API_KEY!;
const MOMO_API_BASE =
  process.env.MOMO_API_BASE || "https://sandbox.momodeveloper.mtn.com";

/**
 * Status poll used by the payment modal.
 *
 * The webhook is the primary path, but it needs a publicly reachable host. This
 * poll commits the same result through the same idempotent mutation, so the
 * flow still works in local development where MoMo can't call back — whichever
 * arrives first wins and the other is a no-op.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ referenceId: string }> }
) {
  const { referenceId } = await context.params;

  try {
    const accessToken = await getAccessToken(MOMO_USER_ID, MOMO_API_KEY);

    const res = await axios.get(
      `${MOMO_API_BASE}/collection/v1_0/requesttopay/${referenceId}`,
      { headers: sandboxHeaders(undefined, accessToken) }
    );

    const status: string = res.data?.status ?? "PENDING";

    if (status === "SUCCESSFUL" || status === "FAILED") {
      try {
        await convexServerClient().mutation(api.payments.applyPaymentResult, {
          secret: paymentWebhookSecret(),
          paymentReference: referenceId,
          succeeded: status === "SUCCESSFUL",
        });
      } catch (commitError) {
        // The customer still deserves an accurate status even if we couldn't
        // record it; the webhook or the next poll will reconcile.
        console.error("[momo] failed to record payment result", commitError);
      }
    }

    return NextResponse.json(res.data, { status: 200 });
  } catch (error) {
    const detail =
      axios.isAxiosError(error) && error.response
        ? error.response.data
        : error instanceof Error
          ? error.message
          : "Unknown error";
    console.error("[momo] status check failed", detail);
    return NextResponse.json(
      { error: detail || "Failed to check payment status" },
      {
        status: axios.isAxiosError(error)
          ? (error.response?.status ?? 500)
          : 500,
      }
    );
  }
}
