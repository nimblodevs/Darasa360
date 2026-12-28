import { z } from "zod";

const credentialsSchema = z.object({
  environment: z.enum(["sandbox", "production"]).default("sandbox"),
  consumerKey: z.string().trim().min(1),
  consumerSecret: z.string().trim().min(1),
  shortCode: z.string().trim().min(1),
  passKey: z.string().trim().min(1),
  initiatorName: z.string().trim().min(1),
  securityCredential: z.string().trim().min(1),
  callbackBaseUrl: z.string().url(),
  callbackToken: z.string().trim().min(32),
});

export type MpesaCredentials = z.infer<typeof credentialsSchema>;
export type DarajaResponse = Record<string, unknown>;

export class MpesaProviderError extends Error {
  constructor(
    message: string,
    readonly statusCode = 502,
    options?: ErrorOptions,
    readonly requestMayHaveBeenSent = true,
  ) {
    super(message, options);
    this.name = "MpesaProviderError";
  }
}

export function getMpesaCredentials(
  env: NodeJS.ProcessEnv = process.env,
): MpesaCredentials {
  const parsed = credentialsSchema.safeParse({
    environment: env.MPESA_ENVIRONMENT,
    consumerKey: env.MPESA_CONSUMER_KEY,
    consumerSecret: env.MPESA_CONSUMER_SECRET,
    shortCode: env.MPESA_SHORT_CODE,
    passKey: env.MPESA_PASSKEY,
    initiatorName: env.MPESA_INITIATOR_NAME,
    securityCredential: env.MPESA_SECURITY_CREDENTIAL,
    callbackBaseUrl: env.MPESA_CALLBACK_BASE_URL,
    callbackToken: env.MPESA_CALLBACK_TOKEN,
  });

  if (!parsed.success) {
    throw new MpesaProviderError(
      "M-Pesa gateway is not configured. Set the required MPESA_* environment variables.",
      503,
    );
  }

  const callbackUrl = new URL(parsed.data.callbackBaseUrl);
  if (callbackUrl.protocol !== "https:") {
    throw new MpesaProviderError("M-Pesa callback URLs must use HTTPS.", 503);
  }
  if (callbackUrl.search || callbackUrl.hash) {
    throw new MpesaProviderError(
      "M-Pesa callback URLs must not contain query parameters or fragments.",
      503,
    );
  }

  return parsed.data;
}

export function normalizeMpesaPhone(phone: string): string {
  const digits = phone.replace(/[\s()+-]/g, "");
  const normalized = digits.startsWith("0")
    ? `254${digits.slice(1)}`
    : digits.startsWith("254")
      ? digits
      : digits.startsWith("7") || digits.startsWith("1")
        ? `254${digits}`
        : digits;

  if (!/^254[17]\d{8}$/.test(normalized)) {
    throw new MpesaProviderError(
      "Use a valid Kenyan M-Pesa number, such as 0712345678 or 254712345678.",
      400,
    );
  }

  return normalized;
}

export function createDarajaClient(
  credentials: MpesaCredentials,
  fetchImpl: typeof fetch = fetch,
) {
  const baseUrl =
    credentials.environment === "production"
      ? "https://api.safaricom.co.ke"
      : "https://sandbox.safaricom.co.ke";
  let token: { value: string; expiresAt: number } | undefined;

  async function getAccessToken(): Promise<string> {
    if (token && token.expiresAt > Date.now() + 30_000) {
      return token.value;
    }

    const response = await safeFetch(
      fetchImpl,
      `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      {
        headers: {
          Authorization: `Basic ${Buffer.from(
            `${credentials.consumerKey}:${credentials.consumerSecret}`,
          ).toString("base64")}`,
        },
        signal: AbortSignal.timeout(15_000),
      },
    );

    const body = await parseJsonResponse(response);
    const parsed = z
      .object({
        access_token: z.string().min(1),
        expires_in: z
          .union([
            z.number().finite().nonnegative(),
            z
              .string()
              .trim()
              .regex(/^\d+(?:\.\d+)?$/)
              .transform(Number),
          ])
          .optional(),
      })
      .safeParse(body);

    if (!response.ok || !parsed.success) {
      throw new MpesaProviderError(
        getProviderError(body, "Could not authenticate with Safaricom."),
      );
    }

    const expiresIn = parsed.data.expires_in ?? 3599;
    token = {
      value: parsed.data.access_token,
      expiresAt: Date.now() + expiresIn * 1000,
    };
    return token.value;
  }

  async function post(
    path: string,
    payload: Record<string, unknown>,
  ): Promise<DarajaResponse> {
    let accessToken: string;
    try {
      accessToken = await getAccessToken();
    } catch (error) {
      if (error instanceof MpesaProviderError) {
        throw new MpesaProviderError(
          error.message,
          error.statusCode,
          { cause: error },
          false,
        );
      }
      throw error;
    }

    const response = await safeFetch(fetchImpl, `${baseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
      redirect: "error",
    });
    const body = await parseJsonResponse(response);

    if (!response.ok) {
      throw new MpesaProviderError(
        getProviderError(body, "Safaricom rejected the request."),
      );
    }

    return body;
  }

  function callbackUrl(path: string): string {
    const root = new URL(credentials.callbackBaseUrl);
    const callbackPath = path
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    root.pathname = `${root.pathname.replace(/\/+$/, "")}/api/v1/mpesa/callbacks/${encodeURIComponent(credentials.callbackToken)}/${callbackPath}`;
    return root.toString();
  }

  return {
    credentials,
    callbackUrl,
    stkPush: (payload: Record<string, unknown>) =>
      post("/mpesa/stkpush/v1/processrequest", payload),
    stkQuery: (payload: Record<string, unknown>) =>
      post("/mpesa/stkpushquery/v1/query", payload),
    registerC2bUrls: (payload: Record<string, unknown>) =>
      post("/mpesa/c2b/v1/registerurl", payload),
    b2cPayment: (payload: Record<string, unknown>) =>
      post("/mpesa/b2c/v3/paymentrequest", payload),
    transactionStatus: (payload: Record<string, unknown>) =>
      post("/mpesa/transactionstatus/v1/query", payload),
    reversal: (payload: Record<string, unknown>) =>
      post("/mpesa/reversal/v1/request", payload),
    accountBalance: (payload: Record<string, unknown>) =>
      post("/mpesa/accountbalance/v1/query", payload),
  };
}

async function parseJsonResponse(response: Response): Promise<DarajaResponse> {
  let value: unknown;
  try {
    value = await response.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new MpesaProviderError(
        "Safaricom returned an invalid JSON response.",
        502,
        { cause: error },
      );
    }
    if (isTransportError(error)) {
      throw new MpesaProviderError(
        "Could not read Safaricom's response body. Reconcile the transaction before retrying.",
        502,
        { cause: error },
      );
    }
    throw error;
  }
  const parsed = z.record(z.string(), z.unknown()).safeParse(value);
  if (!parsed.success) {
    throw new MpesaProviderError("Safaricom returned an invalid response.");
  }
  return parsed.data;
}

async function safeFetch(
  fetchImpl: typeof fetch,
  input: string,
  init: RequestInit,
): Promise<Response> {
  try {
    return await fetchImpl(input, init);
  } catch (error) {
    if (isTransportError(error)) {
      throw new MpesaProviderError(
        "Could not reach Safaricom. Check gateway connectivity and query the transaction before retrying.",
        502,
        { cause: error },
      );
    }
    throw error;
  }
}

function isTransportError(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    (error instanceof Error &&
      ["AbortError", "TimeoutError"].includes(error.name))
  );
}

function getProviderError(body: DarajaResponse, fallback: string): string {
  for (const key of [
    "errorMessage",
    "ResponseDescription",
    "error_description",
  ]) {
    const value = body[key];
    if (typeof value === "string" && value.trim()) {
      return value;
    }
  }
  return fallback;
}

export function createStkPassword(
  shortCode: string,
  passKey: string,
  timestamp: string,
): string {
  return Buffer.from(`${shortCode}${passKey}${timestamp}`).toString("base64");
}
