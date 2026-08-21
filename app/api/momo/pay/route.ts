import { NextRequest, NextResponse } from "next/server";
import axios from "axios";
import { v4 as uuidv4 } from "uuid";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { getAccessToken, sandboxHeaders, callbackUrl } from "../utils/momoClient";
import { convexServerClient, paymentWebhookSecret } from "../utils/convexServer";

const MOMO_USER_ID = process.env.MOMO_USER_ID!;
const MOMO_API_KEY = process.env.MOMO_API_KEY!;
const MOMO_API_BASE =
  process.env.MOMO_API_BASE || "https://sandbox.momodeveloper.mtn.com";

export async function POST(req: NextRequest) {
  try {
    const { orderId, phone, externalId, payerMessage, payeeNote } =
      await req.json();

    if (!orderId) {
      return NextResponse.json(
        { error: "orderId is required" },
        { status: 400 }
      );
    }

    const referenceId = uuidv4(); // unique transaction ID

    // Store the reference on the order *before* requesting payment, so the
    // callback can always be matched — even if MoMo calls back before this
    // handler has returned.
    const payment = await convexServerClient().mutation(api.payments.attachPaymentReference, {
      secret: paymentWebhookSecret(),
      orderId: orderId as Id<"orders">,
      paymentReference: referenceId,
    });

    const accessToken = await getAccessToken(MOMO_USER_ID, MOMO_API_KEY);

    await axios.post(
      `${MOMO_API_BASE}/collection/v1_0/requesttopay`,
      {
        amount: payment.amount.toString(),
        currency: payment.currency,
        externalId,
        payer: { partyIdType: "MSISDN", partyId: phone },
        payerMessage,
        payeeNote,
      },
      {
        headers: {
          ...sandboxHeaders(referenceId, accessToken),
          // Tell MoMo where to deliver the outcome of this transaction.
          "X-Callback-Url": callbackUrl(),
        },
      }
    );

    return NextResponse.json({ referenceId, message: "Payment request sent" });
  } catch (error) {
    const detail =
      axios.isAxiosError(error) && error.response
        ? error.response.data
        : error instanceof Error
          ? error.message
          : "Unknown error";
    console.error("[momo] payment request failed", detail);
    return NextResponse.json(
      { error: "Payment request failed", details: detail },
      { status: 500 }
    );
  }
}
