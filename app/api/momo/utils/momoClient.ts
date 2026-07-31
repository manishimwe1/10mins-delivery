import axios from "axios";
import { v4 as uuidv4 } from "uuid";

const MOMO_SUB_KEY = process.env.MOMO_SUB_KEY!;
const MOMO_ENV = process.env.MOMO_ENV || "sandbox";

/**
 * Public host MoMo delivers payment callbacks to — the bare host, no scheme and
 * no path, which is what MoMo's API-user registration expects
 * (e.g. "10mins.example.com", or an ngrok host while testing locally).
 */
const CALLBACK_HOST = process.env.MOMO_CALLBACK_HOST;

/** Full URL of our webhook, sent per-transaction as the X-Callback-Url header. */
export function callbackUrl() {
  if (!CALLBACK_HOST) {
    throw new Error(
      "MOMO_CALLBACK_HOST is not set — MoMo cannot deliver payment callbacks"
    );
  }
  const host = CALLBACK_HOST.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return `https://${host}/api/momo/webhook`;
}

// ========== HELPERS ==========
export const sandboxHeaders = (
  referenceId?: string,
  accessToken?: string,
  isJson: boolean = true
) => {
  const headers: Record<string, string> = {
    "Ocp-Apim-Subscription-Key": MOMO_SUB_KEY,
    "X-Target-Environment": MOMO_ENV,
  };

  if (referenceId) headers["X-Reference-Id"] = referenceId;
  if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;
  if (isJson) headers["Content-Type"] = "application/json";

  return headers;
};

// ========== 1. CREATE API USER ==========
export async function createApiUser() {
  const referenceId = uuidv4();

  if (!CALLBACK_HOST) {
    throw new Error("MOMO_CALLBACK_HOST must be set before creating an API user");
  }

  await axios.post(
    "https://sandbox.momodeveloper.mtn.com/v1_0/apiuser",
    { providerCallbackHost: CALLBACK_HOST.replace(/^https?:\/\//, "") },
    { headers: sandboxHeaders(referenceId) }
  );

  return referenceId;
}

// ========== 2. GET API USER INFO ==========
export async function getApiUser(userId: string) {
  const res = await axios.get(
    `https://sandbox.momodeveloper.mtn.com/v1_0/apiuser/${userId}`,
    { headers: sandboxHeaders() }
  );
  return res.data;
}

// ========== 3. CREATE API KEY ==========
export async function createApiKey(userId: string) {
  const res = await axios.post(
    `https://sandbox.momodeveloper.mtn.com/v1_0/apiuser/${userId}/apikey`,
    {},
    { headers: sandboxHeaders() }
  );
  return res.data.apiKey;
}

// ========== 4. GET ACCESS TOKEN ==========
export async function getAccessToken(userId: string, apiKey: string) {
  const res = await axios.post(
    "https://sandbox.momodeveloper.mtn.com/collection/token/",
    {},
    {
      headers: {
        "Ocp-Apim-Subscription-Key": MOMO_SUB_KEY,
        Authorization:
          "Basic " + Buffer.from(`${userId}:${apiKey}`).toString("base64"),
      },
    }
  );

  return res.data.access_token;
}
