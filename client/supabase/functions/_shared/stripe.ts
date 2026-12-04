import Stripe from 'npm:stripe@20.0.0';
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.50.0';

export const STRIPE_API_VERSION = '2026-11-18.endive';

export function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, stripe-signature',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export function jsonResponse(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...buildCorsHeaders(req),
      'Content-Type': 'application/json',
    },
  });
}

export function createStripeClient(): Stripe {
  const secretKey = Deno.env.get('STRIPE_SECRET_KEY')?.trim();
  if (!secretKey) {
    throw new Error('STRIPE_SECRET_KEY is not configured in Supabase Edge Function secrets.');
  }
  return new Stripe(secretKey, {
    apiVersion: STRIPE_API_VERSION as Stripe.LatestApiVersion,
  });
}

export async function stripeV2Request<T>(
  path: string,
  options: { method?: string; body?: Record<string, unknown> } = {}
): Promise<T> {
  const secretKey = Deno.env.get('STRIPE_SECRET_KEY')?.trim();
  if (!secretKey) {
    throw new Error('STRIPE_SECRET_KEY is not configured in Supabase Edge Function secrets.');
  }

  const res = await fetch(`https://api.stripe.com${path}`, {
    method: options.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Stripe-Version': STRIPE_API_VERSION,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  const payload = await res.json();
  if (!res.ok) {
    const message = payload?.error?.message ?? `Stripe v2 API error (${res.status})`;
    throw new Error(message);
  }
  return payload as T;
}

export function createServiceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL')?.trim();
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function authenticateRequest(req: Request): Promise<{
  user: { id: string; email: string };
  profile: {
    id: string;
    tenant_id: string | null;
    email: string;
    first_name: string;
    last_name: string;
    role: string;
    is_platform_admin: boolean;
    is_active: boolean;
  };
  service: SupabaseClient;
}> {
  const authHeader = req.headers.get('authorization') ?? '';
  const url = Deno.env.get('SUPABASE_URL')?.trim();
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')?.trim();
  if (!url || !anonKey) {
    throw new Error('Supabase runtime environment variables are missing.');
  }

  if (!authHeader.startsWith('Bearer ')) {
    throw new Error('UNAUTHORIZED: Missing bearer token.');
  }

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData?.user) {
    throw new Error('UNAUTHORIZED: Invalid or expired session.');
  }

  const service = createServiceClient();
  const { data: profile, error: profileErr } = await service
    .from('profiles')
    .select('id, tenant_id, email, first_name, last_name, role, is_platform_admin, is_active')
    .eq('id', userData.user.id)
    .single();

  if (profileErr || !profile || !profile.is_active) {
    throw new Error('FORBIDDEN: Active profile not found.');
  }

  return {
    user: { id: userData.user.id, email: userData.user.email ?? profile.email },
    profile,
    service,
  };
}

export async function userHasTenantModule(
  service: SupabaseClient,
  userId: string,
  tenantId: string,
  role: string,
  isPlatformAdmin: boolean,
  moduleKey: string
): Promise<boolean> {
  if (isPlatformAdmin || role === 'admin') return true;
  const { data: assignments } = await service
    .from('user_branch_roles')
    .select('role_id')
    .eq('tenant_id', tenantId)
    .eq('user_id', userId);

  if (!assignments || assignments.length === 0) return false;
  const roleIds = assignments.map((a) => a.role_id);
  const { data: roles } = await service
    .from('roles')
    .select('permissions')
    .eq('tenant_id', tenantId)
    .in('id', roleIds);

  return (roles ?? []).some((r) => {
    const perms = Array.isArray(r.permissions) ? (r.permissions as string[]) : [];
    return (
      perms.includes(moduleKey) ||
      perms.some((p) => p.startsWith(`${moduleKey}:`) || p === `${moduleKey}.view` || p === `${moduleKey}.edit`)
    );
  });
}

export function validateReturnUrl(req: Request, rawReturnUrl: string | undefined, fallbackPath: string): string {
  const requestOrigin = req.headers.get('origin')?.trim();
  const configuredOrigins = (Deno.env.get('ALLOWED_APP_ORIGINS') ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  const allowlist = new Set<string>([
    ...configuredOrigins,
    ...(requestOrigin ? [requestOrigin] : []),
    'http://localhost:3000',
    'http://127.0.0.1:5173',
  ]);

  if (!rawReturnUrl) {
    const base = requestOrigin || configuredOrigins[0] || 'http://localhost:3000';
    return `${base.replace(/\/+$/, '')}${fallbackPath}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawReturnUrl);
  } catch {
    throw new Error('INVALID_URL: Return URL must be an absolute URL.');
  }

  if (!allowlist.has(parsed.origin)) {
    throw new Error(`INVALID_URL: Origin ${parsed.origin} is not on the allowed return URL list.`);
  }

  return parsed.toString();
}

export function randomIdentifierSuffix(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz';
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export function computeApplicationFeeCents(grossAmountCents: number, platformFeeBps: number): number {
  const safeBps = Math.max(0, Math.min(2500, platformFeeBps));
  const platformPortion = Math.round((grossAmountCents * safeBps) / 10_000);
  // Estimate 2.9% + 30 minor units processing overhead if platform fee is enabled
  const processingCoverage = safeBps > 0 ? Math.round(grossAmountCents * 0.029) + 30 : 0;
  return Math.min(Math.max(0, grossAmountCents - 1), platformPortion + processingCoverage);
}

export interface V2AccountResponse {
  id: string;
  display_name?: string;
  dashboard?: string;
  configuration?: {
    recipient?: {
      capabilities?: {
        stripe_balance?: {
          stripe_transfers?: {
            status?: string;
          };
        };
      };
    };
    customer?: Record<string, unknown>;
  };
  requirements?: {
    summary?: {
      minimum_deadline?: {
        status?: string;
      };
    };
  };
}

export function extractConnectReadiness(account: V2AccountResponse) {
  const transfersStatus =
    account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status ?? 'inactive';
  const requirementsStatus =
    account.requirements?.summary?.minimum_deadline?.status ?? (transfersStatus === 'active' ? 'none' : 'currently_due');
  const isActive = transfersStatus === 'active';
  const onboardingStatus = isActive
    ? 'ACTIVE'
    : requirementsStatus === 'past_due' || requirementsStatus === 'currently_due'
      ? 'ACTION_REQUIRED'
      : 'IN_PROGRESS';

  return {
    transfersStatus,
    requirementsStatus,
    isActive,
    onboardingStatus,
  };
}
