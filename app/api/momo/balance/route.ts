import { NextResponse } from "next/server";
import axios from "axios";
import { getAccessToken, sandboxHeaders } from "../utils/momoClient";

const MOMO_USER_ID = process.env.MOMO_USER_ID!;
const MOMO_API_KEY = process.env.MOMO_API_KEY!;
const MOMO_ENV = process.env.MOMO_ENV || "sandbox";
const MOMO_API_BASE = process.env.MOMO_API_BASE || "https://sandbox.momodeveloper.mtn.com";

export async function GET() {
  try {
    const accessToken = await getAccessToken(MOMO_USER_ID, MOMO_API_KEY);

    const res = await axios.get(
      `${MOMO_API_BASE}/collection/v1_0/account/balance`,
      { headers: sandboxHeaders(undefined, accessToken, false) }
    );

    const data = res.data as { availableBalance?: unknown; currency?: unknown };
    if (typeof data.availableBalance !== "string" || typeof data.currency !== "string") {
      throw new Error("MTN returned an invalid balance response");
    }

    if (MOMO_ENV === "sandbox") {
      return NextResponse.json({
        availableBalance: null,
        currency: "EUR",
        environment: "sandbox",
        authoritative: false,
        message: "MTN sandbox balance values are simulated test scenarios and must not be used for accounting.",
      });
    }

    return NextResponse.json({
      availableBalance: data.availableBalance,
      currency: data.currency,
      environment: MOMO_ENV,
      authoritative: true,
    });
  } catch (err: unknown) {
    const details = axios.isAxiosError(err) ? err.response?.data ?? err.message : err instanceof Error ? err.message : "Unknown MTN error";
    console.error(details);
    return NextResponse.json(
      { error: "Failed to fetch balance", details },
      { status: 500 }
    );
  }
}
