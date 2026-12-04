export {
  authenticateRequest,
  buildCorsHeaders,
  createServiceClient,
  jsonResponse,
  userHasTenantModule,
} from './stripe.ts';

export type BrilioSendPath = 'direct' | 'file_upload' | 'group';
export type BrilioSmsType = 'transactional' | 'promotional';

export interface BrilioApiSendResponse {
  batch_id: number;
  transaction_id: string;
  total_recipients: number;
  cost_kes: string;
}

const DEFAULT_BRILIO_BASE_URL = 'https://sms-api.briliotechnologies.com/v1';

export function getBrilioBaseUrl(): string {
  const raw = Deno.env.get('BRILIO_SMS_BASE_URL')?.trim();
  if (!raw) return DEFAULT_BRILIO_BASE_URL;

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return DEFAULT_BRILIO_BASE_URL;
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('CONFIGURATION_ERROR: BRILIO_SMS_BASE_URL must use https://.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.')
  ) {
    throw new Error('CONFIGURATION_ERROR: Invalid private host for BRILIO_SMS_BASE_URL.');
  }

  return parsed.toString().replace(/\/+$/, '');
}

export const BRILIO_DOCS_URL = 'https://developer.briliotechnologies.com/docs/overview';
export type SmsProvider = 'brilio' | 'africastalking';

export function isLiveBrilioConfigured(): boolean {
  return Boolean(Deno.env.get('BRILIO_API_KEY')?.trim());
}

export function isLiveAfricasTalkingConfigured(): boolean {
  return Boolean(Deno.env.get('AFRICASTALKING_API_KEY')?.trim());
}

export function getAfricasTalkingUsername(): string {
  return Deno.env.get('AFRICASTALKING_USERNAME')?.trim() || 'sandbox';
}

export function getDefaultBrilioSenderId(): string {
  return (Deno.env.get('BRILIO_DEFAULT_SENDER_ID')?.trim() || 'DARASA360').slice(0, 11);
}

export function getDefaultAfricasTalkingSenderId(): string {
  return (Deno.env.get('AFRICASTALKING_DEFAULT_SENDER_ID')?.trim() || 'DARASA360').slice(0, 11);
}

export function validateBrilioSenderId(raw: string): string {
  const cleaned = raw.trim();
  if (!/^[A-Za-z0-9_-]{2,11}$/.test(cleaned)) {
    throw new Error(
      'INVALID_SENDER_ID: Sender ID must be 2–11 alphanumeric characters (letters, numbers, hyphen, or underscore).'
    );
  }
  return cleaned;
}

export function normalizeBrilioPhone(raw: string): string {
  const stripped = raw.trim().replace(/[\s\-()]/g, '');
  if (!stripped) {
    throw new Error('INVALID_PHONE: Phone number cannot be empty.');
  }

  // Kenyan local formats 07XXXXXXXX / 01XXXXXXXX -> +254...
  if (/^0[17]\d{8}$/.test(stripped)) {
    return `+254${stripped.slice(1)}`;
  }
  if (/^[17]\d{8}$/.test(stripped)) {
    return `+254${stripped}`;
  }
  if (/^254[17]\d{8}$/.test(stripped)) {
    return `+${stripped}`;
  }
  if (/^\+[1-9]\d{7,14}$/.test(stripped)) {
    return stripped;
  }

  throw new Error(
    `INVALID_PHONE: Unsupported phone number "${raw}". Use +2547XXXXXXXX or 07XXXXXXXX format.`
  );
}

export function chunkArray<T>(items: T[], size = 50): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function validateSmsMessage(raw: string): {
  message: string;
  encoding: 'GSM7' | 'UNICODE';
  segments: number;
} {
  const message = raw.trim();
  if (!message) {
    throw new Error('INVALID_MESSAGE: SMS message body is required.');
  }
  if (message.length > 1600) {
    throw new Error(
      `INVALID_MESSAGE: SMS message cannot exceed 1,600 characters (got ${message.length}).`
    );
  }

  // GSM-7 single SMS = 160 chars (153 per concatenated part); Unicode = 70 chars (67 per part)
  const isGsm7 = /^[\x20-\x7E\r\n£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ€^{}[~\]|]*$/.test(message);
  const encoding = isGsm7 ? 'GSM7' : 'UNICODE';
  const singleLimit = isGsm7 ? 160 : 70;
  const concatLimit = isGsm7 ? 153 : 67;
  const segments = message.length <= singleLimit ? 1 : Math.ceil(message.length / concatLimit);
  return { message, encoding, segments };
}

export async function dispatchBrilioSendJson(payload: {
  send_path: 'direct' | 'group';
  sms_type: BrilioSmsType;
  sender_id: string;
  message: string;
  campaign_name?: string;
  recipients?: string[];
  contact_group_id?: string;
  schedule?: boolean;
  date?: string;
  send_time?: string;
}): Promise<BrilioApiSendResponse> {
  const apiKey = Deno.env.get('BRILIO_API_KEY')?.trim();
  if (!apiKey) {
    throw new Error('BRILIO_API_KEY is not configured on the Edge Function runtime.');
  }

  const endpoint = `${getBrilioBaseUrl()}/messages/send/`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const responseText = await res.text();
  let parsed: Record<string, unknown>;
  try {
    parsed = responseText ? (JSON.parse(responseText) as Record<string, unknown>) : {};
  } catch {
    parsed = { detail: responseText };
  }

  if (!res.ok) {
    const retryAfter = res.headers.get('Retry-After');
    const detail =
      String(parsed.detail ?? parsed.message ?? parsed.error ?? '').trim() ||
      `Brilio SMS API error (${res.status}).`;
    if (res.status === 429 && retryAfter) {
      throw new Error(`RATE_LIMITED: ${detail} Retry after ${retryAfter}s.`);
    }
    throw new Error(detail);
  }

  return {
    batch_id: Number(parsed.batch_id ?? 0),
    transaction_id: String(parsed.transaction_id ?? ''),
    total_recipients: Number(parsed.total_recipients ?? payload.recipients?.length ?? 0),
    cost_kes: String(parsed.cost_kes ?? '0.00'),
  };
}

export async function dispatchBrilioFileUpload(params: {
  sms_type: BrilioSmsType;
  sender_id: string;
  message: string;
  campaign_name?: string;
  csvContent: string;
  csvFileName: string;
  schedule?: boolean;
  date?: string;
  send_time?: string;
}): Promise<BrilioApiSendResponse> {
  const apiKey = Deno.env.get('BRILIO_API_KEY')?.trim();
  if (!apiKey) {
    throw new Error('BRILIO_API_KEY is not configured on the Edge Function runtime.');
  }

  const form = new FormData();
  form.set('send_path', 'file_upload');
  form.set('sms_type', params.sms_type);
  form.set('sender_id', params.sender_id);
  form.set('message', params.message);
  if (params.campaign_name) {
    form.set('campaign_name', params.campaign_name);
  }
  if (params.schedule && params.sms_type === 'promotional') {
    form.set('schedule', 'true');
    if (params.date) form.set('date', params.date);
    if (params.send_time) form.set('send_time', params.send_time);
  }

  const safeName = params.csvFileName.replace(/[^A-Za-z0-9._-]/g, '_') || 'recipients.csv';
  const blob = new Blob([params.csvContent], { type: 'text/csv' });
  form.set('file', blob, safeName);

  const endpoint = `${getBrilioBaseUrl()}/messages/send/`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
    },
    body: form,
  });

  const responseText = await res.text();
  let parsed: Record<string, unknown>;
  try {
    parsed = responseText ? (JSON.parse(responseText) as Record<string, unknown>) : {};
  } catch {
    parsed = { detail: responseText };
  }

  if (!res.ok) {
    const detail =
      String(parsed.detail ?? parsed.message ?? parsed.error ?? '').trim() ||
      `Brilio CSV Bulk SMS error (${res.status}).`;
    throw new Error(detail);
  }

  return {
    batch_id: Number(parsed.batch_id ?? 0),
    transaction_id: String(parsed.transaction_id ?? ''),
    total_recipients: Number(parsed.total_recipients ?? 0),
    cost_kes: String(parsed.cost_kes ?? '0.00'),
  };
}

export async function dispatchAfricasTalkingSend(params: {
  to: string[];
  message: string;
  from?: string;
  username?: string;
}): Promise<BrilioApiSendResponse> {
  const apiKey = Deno.env.get('AFRICASTALKING_API_KEY')?.trim();
  if (!apiKey) {
    throw new Error('AFRICASTALKING_API_KEY is not configured on the Edge Function runtime.');
  }

  const username = params.username?.trim() || getAfricasTalkingUsername();
  const isSandbox = username.toLowerCase() === 'sandbox';
  const endpoint = isSandbox
    ? 'https://api.sandbox.africastalking.com/version1/messaging'
    : 'https://api.africastalking.com/version1/messaging';

  const formData = new URLSearchParams();
  formData.set('username', username);
  formData.set('to', params.to.join(','));
  formData.set('message', params.message);
  if (params.from && !isSandbox) {
    formData.set('from', params.from);
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      apiKey,
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formData.toString(),
  });

  const responseText = await res.text();
  let parsed: Record<string, unknown>;
  try {
    parsed = responseText ? (JSON.parse(responseText) as Record<string, unknown>) : {};
  } catch {
    parsed = { detail: responseText };
  }

  if (!res.ok) {
    const detail =
      String(parsed.errorMessage ?? parsed.detail ?? parsed.message ?? '').trim() ||
      `Africa's Talking API error (${res.status}).`;
    throw new Error(detail);
  }

  const smsData = (parsed.SMSMessageData as Record<string, unknown>) ?? {};
  const recipients = Array.isArray(smsData.Recipients) ? smsData.Recipients : [];
  let totalCost = 0;
  for (const r of recipients) {
    const costStr = String((r as Record<string, unknown>).cost ?? '0').replace(/[^0-9.]/g, '');
    totalCost += Number(costStr) || 0.8;
  }

  return {
    batch_id: Math.floor(Date.now() / 1000) % 1000000,
    transaction_id: String(
      (recipients[0] as Record<string, unknown>)?.messageId ?? `at_${Date.now()}`
    ),
    total_recipients: recipients.length || params.to.length,
    cost_kes: totalCost.toFixed(2),
  };
}
