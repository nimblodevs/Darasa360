import {
  authenticateRequest,
  buildCorsHeaders,
  computeApplicationFeeCents,
  createStripeClient,
  jsonResponse,
  randomIdentifierSuffix,
  stripeV2Request,
  userHasTenantModule,
  validateReturnUrl,
  type V2AccountResponse,
} from '../_shared/stripe.ts';

type CheckoutPurpose =
  | 'INVOICE'
  | 'WALLET_TOPUP'
  | 'ACTIVITY_EVENT'
  | 'LIBRARY_FINE'
  | 'TENANT_SUBSCRIPTION';

type SubscriptionTier = 'CAMPUS_CORE' | 'MULTI_BRANCH_GROWTH' | 'INSTITUTIONAL_ENTERPRISE';
type BillingInterval = 'month' | 'year';

const SAAS_PLAN_CATALOG: Record<
  SubscriptionTier,
  { name: string; monthlyCents: number; annualCents: number; envMonth: string; envYear: string }
> = {
  CAMPUS_CORE: {
    name: 'Darasa360 Campus Core',
    monthlyCents: 14900,
    annualCents: 149000,
    envMonth: 'STRIPE_PRICE_CAMPUS_CORE_MONTH',
    envYear: 'STRIPE_PRICE_CAMPUS_CORE_YEAR',
  },
  MULTI_BRANCH_GROWTH: {
    name: 'Darasa360 Multi-Branch Growth',
    monthlyCents: 34900,
    annualCents: 349000,
    envMonth: 'STRIPE_PRICE_MULTI_BRANCH_GROWTH_MONTH',
    envYear: 'STRIPE_PRICE_MULTI_BRANCH_GROWTH_YEAR',
  },
  INSTITUTIONAL_ENTERPRISE: {
    name: 'Darasa360 Institutional Enterprise',
    monthlyCents: 79900,
    annualCents: 799000,
    envMonth: 'STRIPE_PRICE_INSTITUTIONAL_ENTERPRISE_MONTH',
    envYear: 'STRIPE_PRICE_INSTITUTIONAL_ENTERPRISE_YEAR',
  },
};

function purposeIntegrationPrefix(purpose: CheckoutPurpose): string {
  switch (purpose) {
    case 'INVOICE':
      return 'darasa_fee_invoice';
    case 'WALLET_TOPUP':
      return 'darasa_wallet_topup';
    case 'ACTIVITY_EVENT':
      return 'darasa_activity_trip';
    case 'LIBRARY_FINE':
      return 'darasa_library_fine';
    case 'TENANT_SUBSCRIPTION':
      return 'darasa_tenant_saas';
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  try {
    const { user, profile, service } = await authenticateRequest(req);
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? 'create');

    if (action === 'status') {
      const paymentOrderId = String(body.paymentOrderId ?? '').trim();
      if (!paymentOrderId) {
        return jsonResponse(req, 400, { error: 'paymentOrderId is required.' });
      }

      const { data: order, error: orderErr } = await service
        .from('stripe_payment_orders')
        .select('*')
        .eq('id', paymentOrderId)
        .single();

      if (orderErr || !order) {
        return jsonResponse(req, 404, { error: 'Payment order not found.' });
      }

      const canAccess =
        order.actor_user_id === user.id ||
        profile.is_platform_admin ||
        (profile.tenant_id === order.tenant_id &&
          (await userHasTenantModule(
            service,
            user.id,
            order.tenant_id,
            profile.role,
            profile.is_platform_admin,
            'finance'
          )));

      if (!canAccess) {
        return jsonResponse(req, 403, { error: 'Access denied to this payment order.' });
      }

      return jsonResponse(req, 200, { order });
    }

    const purpose = String(body.purpose ?? '') as CheckoutPurpose;
    if (
      !['INVOICE', 'WALLET_TOPUP', 'ACTIVITY_EVENT', 'LIBRARY_FINE', 'TENANT_SUBSCRIPTION'].includes(
        purpose
      )
    ) {
      return jsonResponse(req, 400, { error: 'Unsupported payment purpose.' });
    }

    const requestedTenantId = String(body.tenantId ?? profile.tenant_id ?? '').trim();
    if (!requestedTenantId) {
      return jsonResponse(req, 400, { error: 'A school tenant context is required.' });
    }

    if (!profile.is_platform_admin && profile.tenant_id !== requestedTenantId) {
      return jsonResponse(req, 403, { error: 'Cross-tenant payment creation is not permitted.' });
    }

    const stripe = createStripeClient();
    const integrationIdentifier = `${purposeIntegrationPrefix(purpose)}_${randomIdentifierSuffix()}`;
    const returnUrl = validateReturnUrl(
      req,
      typeof body.returnUrl === 'string' ? body.returnUrl : undefined,
      purpose === 'TENANT_SUBSCRIPTION' ? '/organization?billing=return' : '/?payment=return'
    );

    const idempotencyKey =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim().length > 0
        ? body.idempotencyKey.trim().slice(0, 120)
        : crypto.randomUUID();

    // Reuse existing pending order if same idempotency key already created a session
    const { data: existingOrder } = await service
      .from('stripe_payment_orders')
      .select('*')
      .eq('tenant_id', requestedTenantId)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existingOrder?.stripe_checkout_session_id) {
      const existingSession = await stripe.checkout.sessions.retrieve(
        existingOrder.stripe_checkout_session_id
      );
      if (existingSession.client_secret) {
        return jsonResponse(req, 200, {
          clientSecret: existingSession.client_secret,
          checkoutSessionId: existingSession.id,
          paymentOrder: existingOrder,
        });
      }
    }

    const defaultCurrencyRes = await service
      .from('finance_settings')
      .select('base_currency')
      .eq('tenant_id', requestedTenantId)
      .maybeSingle();
    const tenantCurrency = String(defaultCurrencyRes.data?.base_currency ?? 'KES').toUpperCase();

    let branchId: string | null = null;
    let guardianId: string | null = null;
    let studentId: string | null = null;
    let targetEntityId = '';
    let currency = tenantCurrency;
    let grossAmountCents = 0;
    let lineTitle = '';
    let lineDescription = '';
    const extraMetadata: Record<string, string> = {};

    if (purpose === 'TENANT_SUBSCRIPTION') {
      const canManageOrg =
        (await userHasTenantModule(
          service,
          user.id,
          requestedTenantId,
          profile.role,
          profile.is_platform_admin,
          'organization'
        )) ||
        (await userHasTenantModule(
          service,
          user.id,
          requestedTenantId,
          profile.role,
          profile.is_platform_admin,
          'finance'
        ));

      if (!canManageOrg) {
        return jsonResponse(req, 403, { error: 'Organization or Finance permission is required.' });
      }

      const tier = String(body.tier ?? 'CAMPUS_CORE') as SubscriptionTier;
      const interval = (String(body.billingInterval ?? 'month') === 'year'
        ? 'year'
        : 'month') as BillingInterval;
      if (!(tier in SAAS_PLAN_CATALOG)) {
        return jsonResponse(req, 400, { error: 'Invalid subscription tier.' });
      }

      const plan = SAAS_PLAN_CATALOG[tier];
      const { data: tenant } = await service
        .from('tenants')
        .select('id, name, slug')
        .eq('id', requestedTenantId)
        .single();

      if (!tenant) {
        return jsonResponse(req, 404, { error: 'School tenant not found.' });
      }

      // Reuse or provision Accounts v2 record with configuration.customer for subscription billing
      let { data: connected } = await service
        .from('stripe_connected_accounts')
        .select('*')
        .eq('tenant_id', requestedTenantId)
        .maybeSingle();

      if (!connected) {
        const v2Account = await stripeV2Request<V2AccountResponse>('/v2/core/accounts', {
          method: 'POST',
          body: {
            display_name: tenant.name,
            contact_email: profile.email,
            dashboard: 'express',
            identity: { country: 'US', entity_type: 'company' },
            defaults: {
              responsibilities: {
                fees_collector: 'application',
                losses_collector: 'application',
              },
            },
            configuration: {
              recipient: {
                capabilities: {
                  stripe_balance: { stripe_transfers: { requested: true } },
                },
              },
              customer: {},
            },
          },
        });

        const { data: insertedAcct } = await service
          .from('stripe_connected_accounts')
          .insert({
            tenant_id: requestedTenantId,
            stripe_account_id: v2Account.id,
            onboarding_status: 'IN_PROGRESS',
            transfers_capability_status: 'inactive',
            requirements_status: 'currently_due',
            default_currency: tenantCurrency,
            country: 'US',
          })
          .select('*')
          .single();
        connected = insertedAcct;
      }

      if (!connected?.stripe_account_id) {
        return jsonResponse(req, 500, { error: 'Unable to resolve Stripe account for school.' });
      }

      const unitAmount = interval === 'year' ? plan.annualCents : plan.monthlyCents;
      const configuredPriceId = Deno.env.get(
        interval === 'year' ? plan.envYear : plan.envMonth
      )?.trim();

      let subscriptionLineItem:
        | { price: string; quantity: number }
        | {
            price_data: {
              currency: string;
              product: string;
              unit_amount: number;
              recurring: { interval: BillingInterval };
            };
            quantity: number;
          };

      if (configuredPriceId) {
        subscriptionLineItem = { price: configuredPriceId, quantity: 1 };
      } else {
        const existingProducts = await stripe.products.search({
          query: `metadata['darasa_tier']:'${tier}' AND active:'true'`,
          limit: 1,
        });
        const productId =
          existingProducts.data[0]?.id ??
          (
            await stripe.products.create({
              name: plan.name,
              metadata: { darasa_tier: tier },
            })
          ).id;

        subscriptionLineItem = {
          price_data: {
            currency: 'usd',
            product: productId,
            unit_amount: unitAmount,
            recurring: { interval },
          },
          quantity: 1,
        };
      }

      const orderInsert = await service
        .from('stripe_payment_orders')
        .insert({
          tenant_id: requestedTenantId,
          actor_user_id: user.id,
          purpose: 'TENANT_SUBSCRIPTION',
          target_entity_id: `${requestedTenantId}:${tier}:${interval}`,
          currency: 'USD',
          gross_amount_cents: unitAmount,
          application_fee_cents: 0,
          status: 'PENDING',
          idempotency_key: idempotencyKey,
          metadata: {
            tier,
            billing_interval: interval,
            integration_identifier: integrationIdentifier,
          },
        })
        .select('*')
        .single();

      if (orderInsert.error || !orderInsert.data) {
        return jsonResponse(req, 500, { error: 'Failed to create subscription payment order.' });
      }

      const enableAutomaticTax = Deno.env.get('STRIPE_ENABLE_AUTOMATIC_TAX') === 'true';
      const session = await stripe.checkout.sessions.create({
        ui_mode: 'custom',
        mode: 'subscription',
        customer_account: connected.stripe_account_id,
        return_url: returnUrl,
        line_items: [subscriptionLineItem],
        ...(enableAutomaticTax ? { automatic_tax: { enabled: true } } : {}),
        client_reference_id: orderInsert.data.id,
        metadata: {
          payment_order_id: orderInsert.data.id,
          tenant_id: requestedTenantId,
          purpose: 'TENANT_SUBSCRIPTION',
          tier,
          billing_interval: interval,
          integration_identifier: integrationIdentifier,
        },
        subscription_data: {
          metadata: {
            tenant_id: requestedTenantId,
            tier,
            billing_interval: interval,
            integration_identifier: integrationIdentifier,
          },
        },
      } as Parameters<typeof stripe.checkout.sessions.create>[0]);

      await service
        .from('stripe_payment_orders')
        .update({ stripe_checkout_session_id: session.id })
        .eq('id', orderInsert.data.id);

      return jsonResponse(req, 200, {
        clientSecret: session.client_secret,
        checkoutSessionId: session.id,
        paymentOrder: { ...orderInsert.data, stripe_checkout_session_id: session.id },
      });
    }

    // Destination charge validation: school payouts must be active
    const { data: connected } = await service
      .from('stripe_connected_accounts')
      .select('*')
      .eq('tenant_id', requestedTenantId)
      .maybeSingle();

    if (!connected || connected.transfers_capability_status !== 'active') {
      return jsonResponse(req, 409, {
        error:
          'This school has not completed Stripe Connect payout onboarding yet. Ask a school administrator to activate payouts under Finance Setup.',
      });
    }

    if (purpose === 'INVOICE') {
      const invoiceId = String(body.invoiceId ?? '').trim();
      if (!invoiceId) {
        return jsonResponse(req, 400, { error: 'invoiceId is required.' });
      }

      const { data: invoice, error: invErr } = await service
        .from('invoices')
        .select('*')
        .eq('id', invoiceId)
        .eq('tenant_id', requestedTenantId)
        .single();

      if (invErr || !invoice) {
        return jsonResponse(req, 404, { error: 'Invoice not found.' });
      }

      if (!['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(invoice.status)) {
        return jsonResponse(req, 400, { error: 'This invoice cannot accept online payments.' });
      }

      const canManageInvoices = await userHasTenantModule(
        service,
        user.id,
        requestedTenantId,
        profile.role,
        profile.is_platform_admin,
        'invoices'
      );

      if (!canManageInvoices) {
        const { data: guardian } = await service
          .from('guardians')
          .select('id')
          .eq('tenant_id', requestedTenantId)
          .eq('user_id', user.id)
          .maybeSingle();

        const { data: link } = guardian
          ? await service
              .from('guardian_students')
              .select('id, can_view_finance, is_financial_guardian, is_primary_fee_payer, access_revoked_at')
              .eq('tenant_id', requestedTenantId)
              .eq('guardian_id', guardian.id)
              .eq('student_id', invoice.student_id)
              .is('access_revoked_at', null)
              .maybeSingle()
          : { data: null };

        if (
          !link ||
          (!link.can_view_finance && !link.is_financial_guardian && !link.is_primary_fee_payer)
        ) {
          return jsonResponse(req, 403, { error: 'You are not authorized to pay this invoice.' });
        }
        guardianId = guardian!.id;
      }

      const outstandingCents = Math.max(
        0,
        Math.round((Number(invoice.total_amount) - Number(invoice.paid_amount)) * 100)
      );
      if (outstandingCents <= 0) {
        return jsonResponse(req, 400, { error: 'Invoice is already paid in full.' });
      }

      const requestedCents =
        typeof body.amountCents === 'number' && Number.isFinite(body.amountCents)
          ? Math.round(body.amountCents)
          : outstandingCents;

      if (requestedCents <= 0 || requestedCents > outstandingCents) {
        return jsonResponse(req, 400, {
          error: 'Payment amount must be positive and cannot exceed the outstanding balance.',
        });
      }

      branchId = invoice.branch_id;
      studentId = invoice.student_id;
      targetEntityId = invoice.id;
      currency = String(invoice.currency || tenantCurrency).toUpperCase();
      grossAmountCents = requestedCents;
      lineTitle = `School Fee Invoice ${invoice.invoice_number}`;
      lineDescription = `Darasa360 fee settlement (${invoice.invoice_number})`;
      extraMetadata.invoice_id = invoice.id;
      extraMetadata.invoice_number = invoice.invoice_number;
    } else if (purpose === 'WALLET_TOPUP') {
      const requestedAmountCents = Math.round(Number(body.amountCents ?? 0));
      if (!Number.isFinite(requestedAmountCents) || requestedAmountCents < 100 || requestedAmountCents > 50_000_000) {
        return jsonResponse(req, 400, {
          error: 'Top-up amount must be between 1.00 and 500,000.00.',
        });
      }

      const requestedGuardianId =
        typeof body.guardianId === 'string' && body.guardianId.trim().length > 0
          ? body.guardianId.trim()
          : null;

      let resolvedGuardianId = requestedGuardianId;
      if (resolvedGuardianId) {
        const canAdminFinance = await userHasTenantModule(
          service,
          user.id,
          requestedTenantId,
          profile.role,
          profile.is_platform_admin,
          'finance'
        );
        const { data: ownGuardian } = await service
          .from('guardians')
          .select('id')
          .eq('tenant_id', requestedTenantId)
          .eq('id', resolvedGuardianId)
          .eq('user_id', user.id)
          .maybeSingle();

        if (!canAdminFinance && !ownGuardian) {
          return jsonResponse(req, 403, { error: 'Access denied for target guardian wallet.' });
        }
      } else {
        const { data: ownGuardian } = await service
          .from('guardians')
          .select('id')
          .eq('tenant_id', requestedTenantId)
          .eq('user_id', user.id)
          .maybeSingle();

        if (!ownGuardian) {
          return jsonResponse(req, 404, { error: 'Guardian wallet profile not found.' });
        }
        resolvedGuardianId = ownGuardian.id;
      }

      const { data: wallet } = await service
        .from('wallets')
        .select('id, currency')
        .eq('tenant_id', requestedTenantId)
        .eq('guardian_id', resolvedGuardianId)
        .maybeSingle();

      guardianId = resolvedGuardianId;
      targetEntityId = resolvedGuardianId;
      currency = String(wallet?.currency || tenantCurrency).toUpperCase();
      grossAmountCents = requestedAmountCents;
      lineTitle = 'Guardian Wallet Top-up';
      lineDescription = 'Prepaid school fee wallet credit via Stripe & Link';
      extraMetadata.guardian_id = resolvedGuardianId;
    } else if (purpose === 'ACTIVITY_EVENT') {
      const participantId = String(body.participantId ?? '').trim();
      if (!participantId) {
        return jsonResponse(req, 400, { error: 'participantId is required.' });
      }

      const { data: participant, error: partErr } = await service
        .from('activity_event_participants')
        .select('id, tenant_id, branch_id, activity_id, event_id, student_id, fee_paid')
        .eq('id', participantId)
        .eq('tenant_id', requestedTenantId)
        .single();

      if (partErr || !participant) {
        return jsonResponse(req, 404, { error: 'Activity participant not found.' });
      }

      if (participant.fee_paid) {
        return jsonResponse(req, 400, { error: 'Participant activity fee is already settled.' });
      }

      const { data: event } = await service
        .from('activity_events')
        .select('id, title, fee_amount, currency')
        .eq('id', participant.event_id)
        .eq('tenant_id', requestedTenantId)
        .single();

      if (!event || Number(event.fee_amount) <= 0) {
        return jsonResponse(req, 400, { error: 'This activity event has no online fee configured.' });
      }

      const canManageActivities = await userHasTenantModule(
        service,
        user.id,
        requestedTenantId,
        profile.role,
        profile.is_platform_admin,
        'cocurricular'
      );
      if (!canManageActivities) {
        const { data: guardian } = await service
          .from('guardians')
          .select('id')
          .eq('tenant_id', requestedTenantId)
          .eq('user_id', user.id)
          .maybeSingle();
        const { data: link } = guardian
          ? await service
              .from('guardian_students')
              .select('id')
              .eq('tenant_id', requestedTenantId)
              .eq('guardian_id', guardian.id)
              .eq('student_id', participant.student_id)
              .is('access_revoked_at', null)
              .maybeSingle()
          : { data: null };
        if (!link) {
          return jsonResponse(req, 403, { error: 'You are not authorized to settle this trip fee.' });
        }
        guardianId = guardian!.id;
      }

      branchId = participant.branch_id;
      studentId = participant.student_id;
      targetEntityId = participant.id;
      currency = String(event.currency || tenantCurrency).toUpperCase();
      grossAmountCents = Math.round(Number(event.fee_amount) * 100);
      lineTitle = `Trip / Event Fee: ${event.title}`;
      lineDescription = `Co-curricular participant fee (${event.title})`;
      extraMetadata.participant_id = participant.id;
      extraMetadata.event_id = event.id;
    } else if (purpose === 'LIBRARY_FINE') {
      const loanId = String(body.loanId ?? '').trim();
      if (!loanId) {
        return jsonResponse(req, 400, { error: 'loanId is required.' });
      }

      const { data: loan, error: loanErr } = await service
        .from('library_loans')
        .select('id, tenant_id, branch_id, book_id, borrower_type, borrower_id, borrower_name, due_date, returned_date, status, fine_amount, fine_paid')
        .eq('id', loanId)
        .eq('tenant_id', requestedTenantId)
        .single();

      if (loanErr || !loan) {
        return jsonResponse(req, 404, { error: 'Library loan record not found.' });
      }

      if (loan.fine_paid) {
        return jsonResponse(req, 400, { error: 'Library fine is already marked paid.' });
      }

      const { data: book } = await service
        .from('library_books')
        .select('title, daily_fine_amount')
        .eq('id', loan.book_id)
        .single();

      let fineMajor = Number(loan.fine_amount ?? 0);
      if (fineMajor <= 0 && book) {
        const dueMs = Date.parse(`${String(loan.due_date).slice(0, 10)}T00:00:00.000Z`);
        const todayMs = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
        const daysOverdue = dueMs < todayMs ? Math.round((todayMs - dueMs) / 86_400_000) : 0;
        fineMajor = daysOverdue * Number(book.daily_fine_amount ?? 0);
      }

      if (fineMajor <= 0) {
        return jsonResponse(req, 400, { error: 'No payable library fine is due for this loan.' });
      }

      const canManageLibrary = await userHasTenantModule(
        service,
        user.id,
        requestedTenantId,
        profile.role,
        profile.is_platform_admin,
        'library'
      );

      if (!canManageLibrary && loan.borrower_id !== user.id) {
        const { data: guardian } = await service
          .from('guardians')
          .select('id')
          .eq('tenant_id', requestedTenantId)
          .eq('user_id', user.id)
          .maybeSingle();
        const { data: link } =
          guardian && loan.borrower_type === 'STUDENT'
            ? await service
                .from('guardian_students')
                .select('id')
                .eq('tenant_id', requestedTenantId)
                .eq('guardian_id', guardian.id)
                .eq('student_id', loan.borrower_id)
                .is('access_revoked_at', null)
                .maybeSingle()
            : { data: null };
        if (!link) {
          return jsonResponse(req, 403, { error: 'You are not authorized to pay this library fine.' });
        }
        guardianId = guardian!.id;
        studentId = loan.borrower_id;
      } else if (loan.borrower_type === 'STUDENT') {
        studentId = loan.borrower_id;
      }

      branchId = loan.branch_id;
      targetEntityId = loan.id;
      currency = tenantCurrency;
      grossAmountCents = Math.round(fineMajor * 100);
      lineTitle = `Library Fine: ${book?.title ?? 'Borrowed Book'}`;
      lineDescription = `Overdue / damage library fine for ${loan.borrower_name}`;
      extraMetadata.loan_id = loan.id;
    }

    const platformFeeBps = Number(
      connected.platform_fee_bps ?? Deno.env.get('STRIPE_PLATFORM_FEE_BPS') ?? 150
    );
    const applicationFeeCents = computeApplicationFeeCents(grossAmountCents, platformFeeBps);

    const { data: order, error: insertErr } = await service
      .from('stripe_payment_orders')
      .insert({
        tenant_id: requestedTenantId,
        branch_id: branchId,
        actor_user_id: user.id,
        guardian_id: guardianId,
        student_id: studentId,
        purpose,
        target_entity_id: targetEntityId,
        currency,
        gross_amount_cents: grossAmountCents,
        application_fee_cents: applicationFeeCents,
        status: 'PENDING',
        idempotency_key: idempotencyKey,
        metadata: {
          ...extraMetadata,
          integration_identifier: integrationIdentifier,
        },
      })
      .select('*')
      .single();

    if (insertErr || !order) {
      return jsonResponse(req, 500, { error: 'Could not initialize payment order record.' });
    }

    const session = await stripe.checkout.sessions.create({
      ui_mode: 'custom',
      mode: 'payment',
      return_url: returnUrl,
      customer_email: profile.email || user.email,
      client_reference_id: order.id,
      line_items: [
        {
          price_data: {
            currency: currency.toLowerCase(),
            unit_amount: grossAmountCents,
            product_data: {
              name: lineTitle,
              description: lineDescription,
            },
          },
          quantity: 1,
        },
      ],
      payment_intent_data: {
        application_fee_amount: applicationFeeCents,
        transfer_data: {
          destination: connected.stripe_account_id,
        },
        metadata: {
          payment_order_id: order.id,
          tenant_id: requestedTenantId,
          purpose,
          target_entity_id: targetEntityId,
          integration_identifier: integrationIdentifier,
          ...extraMetadata,
        },
      },
      metadata: {
        payment_order_id: order.id,
        tenant_id: requestedTenantId,
        purpose,
        target_entity_id: targetEntityId,
        integration_identifier: integrationIdentifier,
        ...extraMetadata,
      },
    });

    await service
      .from('stripe_payment_orders')
      .update({ stripe_checkout_session_id: session.id })
      .eq('id', order.id);

    return jsonResponse(req, 200, {
      clientSecret: session.client_secret,
      checkoutSessionId: session.id,
      paymentOrder: { ...order, stripe_checkout_session_id: session.id },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected Stripe checkout error.';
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
