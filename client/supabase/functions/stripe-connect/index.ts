import {
  authenticateRequest,
  buildCorsHeaders,
  createStripeClient,
  extractConnectReadiness,
  jsonResponse,
  stripeV2Request,
  userHasTenantModule,
  type V2AccountResponse,
} from '../_shared/stripe.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  try {
    const { user, profile, service } = await authenticateRequest(req);
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? 'status');
    const tenantId = String(body.tenantId ?? profile.tenant_id ?? '').trim();

    if (!tenantId) {
      return jsonResponse(req, 400, { error: 'Tenant context is required.' });
    }

    if (!profile.is_platform_admin && profile.tenant_id !== tenantId) {
      return jsonResponse(req, 403, { error: 'Cross-tenant Connect access is denied.' });
    }

    const canManage =
      (await userHasTenantModule(
        service,
        user.id,
        tenantId,
        profile.role,
        profile.is_platform_admin,
        'finance'
      )) ||
      (await userHasTenantModule(
        service,
        user.id,
        tenantId,
        profile.role,
        profile.is_platform_admin,
        'organization'
      ));

    if (!canManage) {
      return jsonResponse(req, 403, { error: 'Finance or Organization permission is required.' });
    }

    const { data: existing } = await service
      .from('stripe_connected_accounts')
      .select('*')
      .eq('tenant_id', tenantId)
      .maybeSingle();

    if (action === 'status') {
      return jsonResponse(req, 200, { account: existing ?? null });
    }

    if (action === 'provision') {
      if (existing) {
        return jsonResponse(req, 200, { account: existing });
      }

      const { data: tenant } = await service
        .from('tenants')
        .select('id, name')
        .eq('id', tenantId)
        .single();

      if (!tenant) {
        return jsonResponse(req, 404, { error: 'Tenant not found.' });
      }

      const { data: settings } = await service
        .from('finance_settings')
        .select('base_currency')
        .eq('tenant_id', tenantId)
        .maybeSingle();

      const country = typeof body.country === 'string' && body.country.trim().length === 2
        ? body.country.trim().toUpperCase()
        : 'US';
      const defaultCurrency = String(settings?.base_currency ?? 'KES').toUpperCase();

      const v2Account = await stripeV2Request<V2AccountResponse>('/v2/core/accounts', {
        method: 'POST',
        body: {
          display_name: tenant.name,
          contact_email: profile.email,
          dashboard: 'express',
          identity: { country, entity_type: 'company' },
          defaults: {
            responsibilities: {
              fees_collector: 'application',
              losses_collector: 'application',
            },
          },
          configuration: {
            recipient: {
              capabilities: {
                stripe_balance: {
                  stripe_transfers: { requested: true },
                },
              },
            },
            customer: {},
          },
        },
      });

      const readiness = extractConnectReadiness(v2Account);
      const { data: created, error: insErr } = await service
        .from('stripe_connected_accounts')
        .insert({
          tenant_id: tenantId,
          stripe_account_id: v2Account.id,
          onboarding_status: readiness.onboardingStatus,
          transfers_capability_status: readiness.transfersStatus,
          requirements_status: readiness.requirementsStatus,
          payouts_enabled: readiness.isActive,
          details_submitted: readiness.isActive,
          default_currency: defaultCurrency,
          country,
          last_synced_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (insErr || !created) {
        return jsonResponse(req, 500, { error: 'Failed to persist Stripe connected account.' });
      }

      return jsonResponse(req, 200, { account: created });
    }

    if (!existing) {
      return jsonResponse(req, 404, { error: 'Connected Stripe account has not been provisioned yet.' });
    }

    const stripe = createStripeClient();

    if (action === 'sync') {
      const v2Account = await stripeV2Request<V2AccountResponse>(
        `/v2/core/accounts/${existing.stripe_account_id}?include=configuration.recipient&include=requirements`
      );
      const readiness = extractConnectReadiness(v2Account);

      const { data: updated, error: updErr } = await service
        .from('stripe_connected_accounts')
        .update({
          onboarding_status: readiness.onboardingStatus,
          transfers_capability_status: readiness.transfersStatus,
          requirements_status: readiness.requirementsStatus,
          payouts_enabled: readiness.isActive,
          details_submitted: readiness.isActive || readiness.requirementsStatus !== 'currently_due',
          last_synced_at: new Date().toISOString(),
        })
        .eq('tenant_id', tenantId)
        .select('*')
        .single();

      if (updErr) {
        return jsonResponse(req, 500, { error: 'Failed to update synced readiness.' });
      }

      return jsonResponse(req, 200, { account: updated });
    }

    if (action === 'account_session') {
      const accountSession = await stripe.accountSessions.create({
        account: existing.stripe_account_id,
        components: {
          notification_banner: { enabled: true },
          account_onboarding: { enabled: true },
          account_management: { enabled: true },
          payments: { enabled: true },
          payouts: { enabled: true },
        },
      });

      return jsonResponse(req, 200, {
        clientSecret: accountSession.client_secret,
        account: existing,
      });
    }

    if (action === 'refund') {
      const paymentOrderId = String(body.paymentOrderId ?? '').trim();
      if (!paymentOrderId) {
        return jsonResponse(req, 400, { error: 'paymentOrderId is required.' });
      }

      const { data: order, error: ordErr } = await service
        .from('stripe_payment_orders')
        .select('*')
        .eq('id', paymentOrderId)
        .eq('tenant_id', tenantId)
        .single();

      if (ordErr || !order || !order.stripe_payment_intent_id) {
        return jsonResponse(req, 404, { error: 'Refundable Stripe payment order not found.' });
      }

      const refundAmount =
        typeof body.amountCents === 'number' && body.amountCents > 0
          ? Math.min(Math.round(body.amountCents), order.gross_amount_cents)
          : order.gross_amount_cents;

      const refund = await stripe.refunds.create({
        payment_intent: order.stripe_payment_intent_id,
        amount: refundAmount,
        reverse_transfer: true,
        refund_application_fee: true,
      });

      await service
        .from('stripe_payment_orders')
        .update({ status: 'REFUNDED' })
        .eq('id', order.id);

      await service.from('audit_logs').insert({
        tenant_id: tenantId,
        branch_id: order.branch_id,
        actor_id: user.id,
        action: 'STRIPE_REFUND',
        entity_type: 'StripePaymentOrder',
        entity_id: order.id,
        new_values: { refund_id: refund.id, amount_cents: refundAmount },
      });

      return jsonResponse(req, 200, { refund });
    }

    return jsonResponse(req, 400, { error: `Unknown Connect action: ${action}` });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected Stripe Connect error.';
    const status = message.startsWith('UNAUTHORIZED')
      ? 401
      : message.startsWith('FORBIDDEN')
        ? 403
        : 500;
    return jsonResponse(req, status, { error: message });
  }
});
