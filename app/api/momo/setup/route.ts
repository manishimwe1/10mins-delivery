import { NextRequest, NextResponse } from "next/server";
import axios from "axios";
import { createApiUser, createApiKey, getApiUser } from "../utils/momoClient";

/**
 * One-off provisioning of MoMo **sandbox** credentials.
 *
 * Runs the three-step API-user handshake:
 *
 *   1. POST /v1_0/apiuser             — register a user under a UUID we generate
 *                                       and send as X-Reference-Id. MoMo returns
 *                                       201 with an empty body, so that UUID is
 *                                       itself the user id → MOMO_USER_ID.
 *   2. GET  /v1_0/apiuser/{id}        — read it back to confirm it registered.
 *   3. POST /v1_0/apiuser/{id}/apikey — mint the secret → MOMO_API_KEY.
 *
 * Prerequisites in .env.local before calling this:
 *   MOMO_SUB_KEY        Primary Key of your Collection subscription on
 *                       momodeveloper.mtn.com (Profile → Subscriptions).
 *   MOMO_CALLBACK_HOST  Public host for callbacks, e.g. an ngrok host.
 *
 * This mints real credentials, so it is not left open:
 *   - blocked outright unless MOMO_ENV is "sandbox" — in production MTN issues
 *     your API user and key directly, never this endpoint;
 *   - on a production build it additionally requires MOMO_SETUP_TOKEN, passed
 *     as ?token= or an x-setup-token header.
 *
 * Usage (dev): start the app, open http://localhost:3000/api/momo/setup
 */

function authorise(req: NextRequest): string | null {
  if ((process.env.MOMO_ENV || "sandbox") !== "sandbox") {
    return "Provisioning is sandbox-only. For production, MTN issues your API user and key directly.";
  }

  if (process.env.NODE_ENV === "production") {
    const expected = process.env.MOMO_SETUP_TOKEN;
    if (!expected) {
      return "Refusing to provision on a production build without MOMO_SETUP_TOKEN set.";
    }
    const provided =
      req.nextUrl.searchParams.get("token") ??
      req.headers.get("x-setup-token") ??
      "";
    if (provided !== expected) return "Invalid setup token.";
  }

  return null;
}

async function provision(req: NextRequest) {
  const denied = authorise(req);
  if (denied) {
    return NextResponse.json({ error: denied }, { status: 403 });
  }

  const missing = ["MOMO_SUB_KEY", "MOMO_CALLBACK_HOST"].filter(
    (name) => !process.env[name]
  );
  if (missing.length > 0) {
    return NextResponse.json(
      {
        error: `Set ${missing.join(" and ")} in .env.local first, then restart the dev server.`,
        hint: "MOMO_SUB_KEY is the Primary Key of your Collection subscription on momodeveloper.mtn.com. MOMO_CALLBACK_HOST is a public host such as an ngrok host — no scheme, no path.",
      },
      { status: 400 }
    );
  }

  try {
    const userId = await createApiUser();
    const userInfo = await getApiUser(userId);
    const apiKey = await createApiKey(userId);

    return NextResponse.json({
      message:
        "Sandbox credentials created. Copy the two lines in `env` into .env.local, then restart the dev server.",
      // Ready to paste — the whole point of this endpoint.
      env: [`MOMO_USER_ID=${userId}`, `MOMO_API_KEY=${apiKey}`].join("\n"),
      userId,
      apiKey,
      userInfo,
      nextSteps: [
        "Paste both lines into .env.local",
        "Restart the dev server so Next picks up the new values",
        "Verify with GET /api/momo/balance — it should return a balance, not a 500",
      ],
    });
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;

      // Map the failures that actually happen, so the fix is obvious.
      if (status === 401) {
        return NextResponse.json(
          {
            error:
              "MoMo rejected MOMO_SUB_KEY. Check you copied the Primary Key of the Collection subscription, not another product.",
          },
          { status: 401 }
        );
      }
      if (status === 409) {
        return NextResponse.json(
          {
            error:
              "That reference id already exists at MoMo. Call this endpoint again — it generates a fresh UUID each time.",
          },
          { status: 409 }
        );
      }

      return NextResponse.json(
        {
          error: "Setup failed",
          details: error.response?.data ?? error.message,
        },
        { status: status ?? 500 }
      );
    }

    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[momo] setup failed", message);
    return NextResponse.json(
      { error: "Setup failed", details: message },
      { status: 500 }
    );
  }
}

/** Convenience for local dev — just open the URL in a browser. */
export async function GET(req: NextRequest) {
  return provision(req);
}

/** Same thing, for curl or a script. */
export async function POST(req: NextRequest) {
  return provision(req);
}
