export {
  authenticateRequest,
  buildCorsHeaders,
  createServiceClient,
  jsonResponse,
  userHasTenantModule,
} from './stripe.ts';

export type DarajaShortcodeType = 'PAYBILL' | 'TILL';
export type DarajaB2CCommandId = 'BusinessPayment' | 'SalaryPayment' | 'PromotionPayment';

export function getDarajaBaseUrl(): string {
  const env = Deno.env.get('MPESA_ENV')?.trim().toLowerCase();
  return env === 'production' || env === 'live'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';
}

export function isLiveDarajaConfigured(): boolean {
  return Boolean(
    Deno.env.get('MPESA_CONSUMER_KEY')?.trim() &&
      Deno.env.get('MPESA_CONSUMER_SECRET')?.trim() &&
      Deno.env.get('MPESA_SHORTCODE')?.trim() &&
      Deno.env.get('MPESA_PASSKEY')?.trim() &&
      Deno.env.get('MPESA_CALLBACK_TOKEN')?.trim()
  );
}

export function isDarajaInitiatorConfigured(): boolean {
  return Boolean(
    Deno.env.get('MPESA_INITIATOR_NAME')?.trim() &&
      Deno.env.get('MPESA_SECURITY_CREDENTIAL')?.trim()
  );
}

export function normalizeDarajaMsisdn(raw: string): string {
  const cleaned = raw.replace(/[\s\-()+]/g, '');
  if (/^254[17]\d{8}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^0[17]\d{8}$/.test(cleaned)) {
    return `254${cleaned.slice(1)}`;
  }
  if (/^[17]\d{8}$/.test(cleaned)) {
    return `254${cleaned}`;
  }
  throw new Error(
    'INVALID_MSISDN: Enter a valid Kenyan mobile number (for example 0712345678 or 254712345678).'
  );
}

export function detectKenyanCarrier(msisdn254: string): 'Safaricom' | 'Airtel' | 'Telkom/Equitel' | 'Unknown' {
  // Standard Kenyan mobile numbering plan prefixes after 254
  const localPrefix = msisdn254.slice(3, 6);
  const firstTwo = msisdn254.slice(3, 5);
  if (
    /^7(0\d|1\d|2\d|4[0-3568]|5[789]|6[89]|9\d)$/.test(localPrefix) ||
    /^11[0-5]$/.test(localPrefix)
  ) {
    return 'Safaricom';
  }
  if (
    /^7(3\d|5[0-6]|8\d)$/.test(localPrefix) ||
    /^10[0-9]$/.test(localPrefix)
  ) {
    return 'Airtel';
  }
  if (firstTwo === '76' || firstTwo === '77') {
    return 'Telkom/Equitel';
  }
  return 'Unknown';
}

export function formatDarajaTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  // Kenya EAT is UTC+3
  const eat = new Date(date.getTime() + 3 * 3600_000);
  return (
    String(eat.getUTCFullYear()) +
    pad(eat.getUTCMonth() + 1) +
    pad(eat.getUTCDate()) +
    pad(eat.getUTCHours()) +
    pad(eat.getUTCMinutes()) +
    pad(eat.getUTCSeconds())
  );
}

export function buildDarajaStkPassword(
  shortcode: string,
  passkey: string,
  timestamp: string
): string {
  return btoa(`${shortcode}${passkey}${timestamp}`);
}

export function sanitizeDarajaTransactionId(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{6,40}$/.test(trimmed)) {
    throw new Error(
      'INVALID_TX_ID: M-Pesa TransactionID / Receipt must be 6–40 alphanumeric characters.'
    );
  }
  return trimmed;
}

export function sanitizeDarajaCheckoutId(raw: string): string {
  const trimmed = raw.trim();
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(trimmed)) {
    throw new Error('INVALID_CHECKOUT_ID: Invalid CheckoutRequestID.');
  }
  return trimmed;
}

export async function fetchDarajaAccessToken(): Promise<string> {
  const consumerKey = Deno.env.get('MPESA_CONSUMER_KEY')?.trim();
  const consumerSecret = Deno.env.get('MPESA_CONSUMER_SECRET')?.trim();

  if (!consumerKey || !consumerSecret) {
    throw new Error('MPESA_CONSUMER_KEY and MPESA_CONSUMER_SECRET must be configured.');
  }

  const credentials = btoa(`${consumerKey}:${consumerSecret}`);
  const res = await fetch(
    `${getDarajaBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`,
    {
      method: 'GET',
      headers: {
        Authorization: `Basic ${credentials}`,
      },
    }
  );

  const payload = (await res.json()) as {
    access_token?: string;
    errorMessage?: string;
    error?: string;
  };
  if (!res.ok || !payload.access_token) {
    throw new Error(
      payload.errorMessage || payload.error || `Safaricom Daraja OAuth failed (${res.status}).`
    );
  }
  return payload.access_token;
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i += 1) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

export function verifyDarajaCallbackRequest(req: Request): boolean {
  const configuredToken = Deno.env.get('MPESA_CALLBACK_TOKEN')?.trim();
  if (!configuredToken) return false;

  const url = new URL(req.url);
  const queryToken = url.searchParams.get('token')?.trim() ?? '';
  const headerToken = req.headers.get('x-mpesa-callback-token')?.trim() ?? '';
  const candidate = queryToken || headerToken;
  if (!candidate) return false;

  return timingSafeEqualStrings(candidate, configuredToken);
}

export function extractCallbackItemsMap(
  items: Array<{ Name?: string; Value?: unknown }> | undefined
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const item of items ?? []) {
    if (item?.Name) {
      out[item.Name] = item.Value;
    }
  }
  return out;
}
