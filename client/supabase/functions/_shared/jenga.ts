export {
  authenticateRequest,
  buildCorsHeaders,
  createServiceClient,
  jsonResponse,
  userHasTenantModule,
} from './stripe.ts';

export type JengaTelco = 'Safaricom' | 'Airtel' | 'Equitel';
export type JengaPushType = 'STK' | 'USSD';

export function getJengaBaseUrl(): string {
  const env = Deno.env.get('JENGA_ENV')?.trim().toLowerCase();
  return env === 'live' ? 'https://api.finserve.africa' : 'https://uat.finserve.africa';
}

export function isLiveJengaConfigured(): boolean {
  return Boolean(
    Deno.env.get('JENGA_API_KEY')?.trim() &&
      Deno.env.get('JENGA_MERCHANT_CODE')?.trim() &&
      Deno.env.get('JENGA_CONSUMER_SECRET')?.trim() &&
      Deno.env.get('JENGA_PRIVATE_KEY_PEM')?.trim() &&
      Deno.env.get('JENGA_CALLBACK_TOKEN')?.trim()
  );
}

export function normalizeKenyanMsisdn(raw: string): string {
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

export function normalizeJengaTelco(raw: unknown): JengaTelco {
  const value = String(raw ?? 'Safaricom').trim();
  if (value === 'Safaricom' || value === 'Airtel' || value === 'Equitel') {
    return value;
  }
  throw new Error('INVALID_TELCO: Telco must be Safaricom, Airtel, or Equitel.');
}

export function normalizeJengaPushType(raw: unknown): JengaPushType {
  const value = String(raw ?? 'STK').trim().toUpperCase();
  if (value === 'STK' || value === 'USSD') {
    return value;
  }
  throw new Error('INVALID_PUSH_TYPE: Push type must be STK or USSD.');
}

export function generateJengaPaymentRef(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export function buildJengaSignaturePlaintext(params: {
  accountNumber: string;
  ref: string;
  mobileNumber: string;
  telco: JengaTelco;
  amount: string;
  currency: string;
}): string {
  // Exact concatenation required by Jenga M-Pesa STK/USSD Push (Account-Based Settlement):
  // merchant.accountNumber + payment.ref + payment.mobileNumber + payment.telco + payment.amount + payment.currency
  return (
    params.accountNumber +
    params.ref +
    params.mobileNumber +
    params.telco +
    params.amount +
    params.currency
  );
}

function decodeBase64ToBytes(base64: string): Uint8Array {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function encodeBytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function signJengaPayload(plaintext: string, rawPrivateKeyPem: string): Promise<string> {
  const normalizedPem = rawPrivateKeyPem.replace(/\\n/g, '\n');
  const pemBody = normalizedPem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');

  if (!pemBody) {
    throw new Error('JENGA_PRIVATE_KEY_PEM must be a valid PKCS#8 RSA private key.');
  }

  const keyBytes = decodeBase64ToBytes(pemBody);
  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    keyBytes.buffer as ArrayBuffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const data = new TextEncoder().encode(plaintext);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cryptoKey, data);
  return encodeBytesToBase64(new Uint8Array(sig));
}

export async function fetchJengaAccessToken(): Promise<string> {
  const apiKey = Deno.env.get('JENGA_API_KEY')?.trim();
  const merchantCode = Deno.env.get('JENGA_MERCHANT_CODE')?.trim();
  const consumerSecret = Deno.env.get('JENGA_CONSUMER_SECRET')?.trim();

  if (!apiKey || !merchantCode || !consumerSecret) {
    throw new Error('JENGA_API_KEY, JENGA_MERCHANT_CODE, and JENGA_CONSUMER_SECRET must be configured.');
  }

  const res = await fetch(`${getJengaBaseUrl()}/authentication/api/v3/authenticate/merchant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Api-Key': apiKey,
    },
    body: JSON.stringify({
      merchantCode,
      consumerSecret,
    }),
  });

  const payload = (await res.json()) as { accessToken?: string; message?: string; error?: string };
  if (!res.ok || !payload.accessToken) {
    throw new Error(payload.message || payload.error || `Jenga authentication failed (${res.status}).`);
  }
  return payload.accessToken;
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

export function verifyJengaCallbackRequest(req: Request): boolean {
  const configuredToken = Deno.env.get('JENGA_CALLBACK_TOKEN')?.trim();
  if (!configuredToken) return false;

  const url = new URL(req.url);
  const queryToken = url.searchParams.get('token')?.trim() ?? '';
  const headerToken = req.headers.get('x-jenga-callback-token')?.trim() ?? '';
  const candidate = queryToken || headerToken;
  if (!candidate) return false;

  return timingSafeEqualStrings(candidate, configuredToken);
}

export function generatePesaLinkReference(): string {
  const digits = '0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  // Ensure non-zero first digit so leading zero truncation never alters string comparisons
  const chars = Array.from(bytes, (b, idx) =>
    idx === 0 ? String((b % 9) + 1) : digits[b % 10]
  );
  return chars.join('');
}

export function normalizePesaLinkMobile(raw: string): string {
  const cleaned = raw.replace(/[\s\-()+]/g, '');
  if (/^0[17]\d{8}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^254[17]\d{8}$/.test(cleaned)) {
    return `0${cleaned.slice(3)}`;
  }
  if (/^[17]\d{8}$/.test(cleaned)) {
    return `0${cleaned}`;
  }
  throw new Error(
    'INVALID_MOBILE: Enter a valid Kenyan mobile number for PesaLink (for example 0722000000).'
  );
}

export function buildPesaLinkSignaturePlaintext(params: {
  amount: string;
  currencyCode: string;
  reference: string;
  destinationName: string;
  sourceAccountNumber: string;
}): string {
  // Exact concatenation required by Jenga PesaLink Bank & Mobile endpoints:
  // transfer.amount + transfer.currencyCode + transfer.reference + destination.name + source.accountNumber
  return (
    params.amount +
    params.currencyCode +
    params.reference +
    params.destinationName +
    params.sourceAccountNumber
  );
}

export function buildFullStatementSignaturePlaintext(params: {
  accountNumber: string;
  countryCode: string;
  toDate: string;
}): string {
  // Exact concatenation required by Jenga Account Full Statement endpoint:
  // accountNumber + countryCode + toDate
  return params.accountNumber + params.countryCode + params.toDate;
}

export function sanitizeTransactionRef(raw: string): string {
  const trimmed = raw.trim();
  if (!/^[A-Za-z0-9_.-]{3,64}$/.test(trimmed)) {
    throw new Error(
      'INVALID_REFERENCE: Transaction reference must be 3–64 alphanumeric characters.'
    );
  }
  return trimmed;
}
