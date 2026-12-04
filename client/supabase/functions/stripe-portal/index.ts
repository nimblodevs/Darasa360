import {
  authenticateRequest,
  buildCorsHeaders,
  createStripeClient,
  jsonResponse,
  userHasTenantModule,
  validateReturnUrl,
} from '../_shared/stripe.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  try {
    const { user, profile, service } = await authenticateRequest(req);
    const body = (await req.json()) as Record<string, unknown>;
    const tenantId = String(body.tenantId ?? profile.tenant_id ?? '').trim();

    if (!tenantId) {
      return jsonResponse(req, 400, { error: 'Tenant context is required.' });
    }

    if (!profile.is_platform_admin && profile.tenant_id !== tenantId) {
      return jsonResponse(req, 403, { error: 'Cross-tenant billing portal access is denied.' });
    }

    const canManageBilling =
      (await userHasTenantModule(
        service,
        user.id,
        tenantId,
        profile.role,
        profile.is_platform_admin,
        'organization'
      )) ||
      (await userHasTenantModule(
        service,
        user.id,
        tenantId,
        profile.role,
        profile.is_platform_admin,
        'finance'
      ));

    if (!canManageBilling) {
      return jsonResponse(req, 403, { error: 'Organization or Finance permission is required.' });
    }

    const [{ data: subscription }, { data: connected }] = await Promise.all([
      service
        .from('tenant_subscriptions')
        .select('stripe_customer_account_id')
        .eq('tenant_id', tenantId)
        .maybeSingle(),
      service
        .from('stripe_connected_accounts')
        .select('stripe_account_id')
        .eq('tenant_id', tenantId)
        .maybeSingle(),
    ]);

    const customerAccountId =
      subscription?.stripe_customer_account_id ?? connected?.stripe_account_id ?? null;

    if (!customerAccountId) {
      return jsonResponse(req, 404, {
        error: 'Start a Darasa360 subscription checkout first before opening Billing Portal.',
      });
    }

    const returnUrl = validateReturnUrl(
      req,
      typeof body.returnUrl === 'string' ? body.returnUrl : undefined,
      '/organization'
    );

    const stripe = createStripeClient();
    const portalSession = await stripe.billingPortal.sessions.create({
      customer_account: customerAccountId,
      return_url: returnUrl,
    } as Parameters<typeof stripe.billingPortal.sessions.create>[0]);

    return jsonResponse(req, 200, { url: portalSession.url });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected Stripe Portal error.';
    const status = message.startsWith('UNAUTHORIZED')
      ? 401
      : message.startsWith('FORBIDDEN')
        ? 403
        : message.startsWith('INVALID_URL')
          ? 400
          : 500;
    return jsonResponse(req, status, { error: message });
  }
});
