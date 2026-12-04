import {
  authenticateRequest,
  buildCorsHeaders,
  buildJengaSignaturePlaintext,
  fetchJengaAccessToken,
  generateJengaPaymentRef,
  getJengaBaseUrl,
  isLiveJengaConfigured,
  jsonResponse,
  normalizeJengaPushType,
  normalizeJengaTelco,
  normalizeKenyanMsisdn,
  signJengaPayload,
  userHasTenantModule,
} from '../_shared/jenga.ts';

type JengaPurpose = 'INVOICE' | 'WALLET_TOPUP' | 'ACTIVITY_EVENT' | 'LIBRARY_FINE';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  try {
    const { user, profile, service } = await authenticateRequest(req);
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? 'initiate');

    if (action === 'config_get') {
      const requestedTenantId = String(body.tenantId ?? profile.tenant_id ?? '').trim();
      if (!requestedTenantId) {
        return jsonResponse(req, 400, { error: 'A school tenant context is required.' });
      }
      if (!profile.is_platform_admin && profile.tenant_id !== requestedTenantId) {
        return jsonResponse(req, 403, { error: 'Cross-tenant configuration access is not permitted.' });
      }

      const { data: config } = await service
        .from('jenga_merchant_configs')
        .select('*')
        .eq('tenant_id', requestedTenantId)
        .maybeSingle();

      return jsonResponse(req, 200, {
        config: config ?? null,
        liveGatewayConfigured: isLiveJengaConfigured(),
      });
    }

    if (action === 'config_save') {
      const requestedTenantId = String(body.tenantId ?? profile.tenant_id ?? '').trim();
      if (!requestedTenantId) {
        return jsonResponse(req, 400, { error: 'A school tenant context is required.' });
      }
      if (!profile.is_platform_admin && profile.tenant_id !== requestedTenantId) {
        return jsonResponse(req, 403, { error: 'Cross-tenant configuration update is not permitted.' });
      }

      const canManage =
        (await userHasTenantModule(
          service,
          user.id,
          requestedTenantId,
          profile.role,
          profile.is_platform_admin,
          'finance'
        )) ||
        (await userHasTenantModule(
          service,
          user.id,
          requestedTenantId,
          profile.role,
          profile.is_platform_admin,
          'organization'
        ));

      if (!canManage) {
        return jsonResponse(req, 403, { error: 'Finance or Organization permission is required.' });
      }

      const accountNumber = String(body.accountNumber ?? '').trim();
      const accountName = String(body.accountName ?? '').trim();
      const countryCode = String(body.countryCode ?? 'KE').trim().toUpperCase();
      const defaultTelco = normalizeJengaTelco(body.defaultTelco ?? 'Safaricom');
      const isEnabled = Boolean(body.isEnabled);

      if (!/^[A-Za-z0-9]{6,32}$/.test(accountNumber)) {
        return jsonResponse(req, 400, {
          error: 'Equity settlement account number must be 6–32 alphanumeric characters.',
        });
      }
      if (accountName.length < 2 || accountName.length > 120) {
        return jsonResponse(req, 400, {
          error: 'Merchant account display name must be between 2 and 120 characters.',
        });
      }
      if (!/^[A-Z]{2}$/.test(countryCode)) {
        return jsonResponse(req, 400, { error: 'Country code must be a 2-letter ISO code (e.g. KE).' });
      }

      const { data: saved, error: saveErr } = await service
        .from('jenga_merchant_configs')
        .upsert(
          {
            tenant_id: requestedTenantId,
            account_number: accountNumber,
            account_name: accountName,
            country_code: countryCode,
            default_telco: defaultTelco,
            is_enabled: isEnabled,
          },
          { onConflict: 'tenant_id' }
        )
        .select('*')
        .single();

      if (saveErr || !saved) {
        return jsonResponse(req, 500, { error: saveErr?.message || 'Unable to save Jenga configuration.' });
      }

      await service.from('audit_logs').insert({
        tenant_id: requestedTenantId,
        actor_id: user.id,
        action: 'JENGA_CONFIG_UPDATED',
        entity_type: 'JengaMerchantConfig',
        entity_id: requestedTenantId,
        new_values: {
          account_number: accountNumber,
          account_name: accountName,
          country_code: countryCode,
          default_telco: defaultTelco,
          is_enabled: isEnabled,
        },
      });

      return jsonResponse(req, 200, {
        config: saved,
        liveGatewayConfigured: isLiveJengaConfigured(),
      });
    }

    if (action === 'status') {
      const paymentRequestId = String(body.paymentRequestId ?? '').trim();
      if (!paymentRequestId) {
        return jsonResponse(req, 400, { error: 'paymentRequestId is required.' });
      }

      const { data: requestRow, error: reqErr } = await service
        .from('jenga_payment_requests')
        .select('*')
        .eq('id', paymentRequestId)
        .single();

      if (reqErr || !requestRow) {
        return jsonResponse(req, 404, { error: 'Jenga payment request not found.' });
      }

      const canAccess =
        requestRow.actor_user_id === user.id ||
        profile.is_platform_admin ||
        (profile.tenant_id === requestRow.tenant_id &&
          (await userHasTenantModule(
            service,
            user.id,
            requestRow.tenant_id,
            profile.role,
            profile.is_platform_admin,
            'finance'
          )));

      if (!canAccess) {
        return jsonResponse(req, 403, { error: 'Access denied to this Jenga payment request.' });
      }

      return jsonResponse(req, 200, { paymentRequest: requestRow });
    }

    if (action !== 'initiate') {
      return jsonResponse(req, 400, { error: 'Unsupported Jenga action.' });
    }

    const purpose = String(body.purpose ?? '') as JengaPurpose;
    if (!['INVOICE', 'WALLET_TOPUP', 'ACTIVITY_EVENT', 'LIBRARY_FINE'].includes(purpose)) {
      return jsonResponse(req, 400, { error: 'Unsupported payment purpose for M-Pesa STK push.' });
    }

    const requestedTenantId = String(body.tenantId ?? profile.tenant_id ?? '').trim();
    if (!requestedTenantId) {
      return jsonResponse(req, 400, { error: 'A school tenant context is required.' });
    }
    if (!profile.is_platform_admin && profile.tenant_id !== requestedTenantId) {
      return jsonResponse(req, 403, { error: 'Cross-tenant payment creation is not permitted.' });
    }

    const mobileNumber = normalizeKenyanMsisdn(String(body.mobileNumber ?? ''));
    const telco = normalizeJengaTelco(body.telco ?? 'Safaricom');
    const pushType = normalizeJengaPushType(body.pushType ?? 'STK');

    const idempotencyKey =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim().length > 0
        ? body.idempotencyKey.trim().slice(0, 120)
        : crypto.randomUUID();

    // Reuse existing pending/acknowledged STK push for identical idempotency key
    const { data: existingRequest } = await service
      .from('jenga_payment_requests')
      .select('*')
      .eq('tenant_id', requestedTenantId)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existingRequest && ['PENDING', 'ACKNOWLEDGED', 'SUCCEEDED'].includes(existingRequest.status)) {
      return jsonResponse(req, 200, {
        paymentRequest: existingRequest,
        gatewayMessage: 'Existing M-Pesa STK push request reused.',
      });
    }

    // Load tenant merchant configuration
    const { data: tenantConfig } = await service
      .from('jenga_merchant_configs')
      .select('*')
      .eq('tenant_id', requestedTenantId)
      .maybeSingle();

    if (tenantConfig && !tenantConfig.is_enabled) {
      return jsonResponse(req, 409, {
        error: 'M-Pesa STK Push (Jenga) is disabled for this school. Enable it under Finance Setup.',
      });
    }

    const fallbackAccountNumber = Deno.env.get('JENGA_DEFAULT_ACCOUNT_NUMBER')?.trim() ?? '';
    const merchantAccountNumber = tenantConfig?.account_number ?? fallbackAccountNumber;
    if (!merchantAccountNumber) {
      return jsonResponse(req, 409, {
        error:
          'This school has not configured its Equity / Jenga settlement account yet. Ask an administrator to configure Jenga M-Pesa under Finance Setup.',
      });
    }

    const { data: tenantRow } = await service
      .from('tenants')
      .select('name')
      .eq('id', requestedTenantId)
      .maybeSingle();

    const merchantName = (
      tenantConfig?.account_name ||
      Deno.env.get('JENGA_DEFAULT_MERCHANT_NAME')?.trim() ||
      tenantRow?.name ||
      'Darasa360 School'
    ).slice(0, 120);
    const merchantCountryCode = (
      tenantConfig?.country_code ||
      Deno.env.get('JENGA_DEFAULT_COUNTRY_CODE')?.trim() ||
      'KE'
    ).toUpperCase();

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
    let amountCents = 0;
    const extraMetadata: Record<string, string> = {};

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
      amountCents = requestedCents;
      extraMetadata.invoice_id = invoice.id;
      extraMetadata.invoice_number = invoice.invoice_number;
    } else if (purpose === 'WALLET_TOPUP') {
      const requestedAmountCents = Math.round(Number(body.amountCents ?? 0));
      if (!Number.isFinite(requestedAmountCents) || requestedAmountCents < 100 || requestedAmountCents > 50_000_000) {
        return jsonResponse(req, 400, {
          error: 'Top-up amount must be between KES 1.00 and KES 500,000.00.',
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
      amountCents = requestedAmountCents;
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
      amountCents = Math.round(Number(event.fee_amount) * 100);
      extraMetadata.participant_id = participant.id;
      extraMetadata.event_id = event.id;
    } else if (purpose === 'LIBRARY_FINE') {
      const loanId = String(body.loanId ?? '').trim();
      if (!loanId) {
        return jsonResponse(req, 400, { error: 'loanId is required.' });
      }

      const { data: loan, error: loanErr } = await service
        .from('library_loans')
        .select('id, tenant_id, branch_id, book_id, borrower_type, borrower_id, borrower_name, due_date, fine_amount, fine_paid')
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
      amountCents = Math.round(fineMajor * 100);
      extraMetadata.loan_id = loan.id;
    }

    if (currency !== 'KES') {
      return jsonResponse(req, 400, {
        error: 'Jenga M-Pesa STK/USSD Push only supports KES payments.',
      });
    }

    if (!isLiveJengaConfigured()) {
      return jsonResponse(req, 503, {
        error: 'Jenga API server credentials are not configured on the Edge Function runtime.',
      });
    }

    const paymentRef = generateJengaPaymentRef();
    const formattedAmount = (amountCents / 100).toFixed(2);
    const paymentDate = new Date().toISOString().slice(0, 10);

    const { data: createdRequest, error: insertErr } = await service
      .from('jenga_payment_requests')
      .insert({
        tenant_id: requestedTenantId,
        branch_id: branchId,
        actor_user_id: user.id,
        guardian_id: guardianId,
        student_id: studentId,
        purpose,
        target_entity_id: targetEntityId,
        payment_ref: paymentRef,
        mobile_number: mobileNumber,
        telco,
        push_type: pushType,
        currency: 'KES',
        amount_cents: amountCents,
        merchant_account_number: merchantAccountNumber,
        status: 'PENDING',
        idempotency_key: idempotencyKey,
        metadata: {
          ...extraMetadata,
          merchant_name: merchantName,
        },
      })
      .select('*')
      .single();

    if (insertErr || !createdRequest) {
      return jsonResponse(req, 500, { error: 'Could not initialize Jenga payment request.' });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim().replace(/\/+$/, '') ?? '';
    const callbackToken = Deno.env.get('JENGA_CALLBACK_TOKEN')?.trim() ?? '';
    const callBackUrl = `${supabaseUrl}/functions/v1/jenga-webhook?token=${encodeURIComponent(callbackToken)}`;
    const privateKeyPem = Deno.env.get('JENGA_PRIVATE_KEY_PEM')?.trim() ?? '';

    const accessToken = await fetchJengaAccessToken();
    const signaturePlaintext = buildJengaSignaturePlaintext({
      accountNumber: merchantAccountNumber,
      ref: paymentRef,
      mobileNumber,
      telco,
      amount: formattedAmount,
      currency: 'KES',
    });
    const signature = await signJengaPayload(signaturePlaintext, privateKeyPem);

    const jengaRes = await fetch(`${getJengaBaseUrl()}/v3-apis/payment-api/v3.0/stkussdpush/initiate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        Signature: signature,
      },
      body: JSON.stringify({
        merchant: {
          accountNumber: merchantAccountNumber,
          countryCode: merchantCountryCode,
          name: merchantName,
        },
        payment: {
          ref: paymentRef,
          amount: formattedAmount,
          currency: 'KES',
          telco,
          mobileNumber,
          date: paymentDate,
          callBackUrl,
          pushType,
        },
      }),
    });

    const jengaPayload = (await jengaRes.json()) as {
      status?: boolean;
      code?: number;
      message?: string;
      reference?: string;
      transactionId?: string;
    };

    if (!jengaRes.ok || jengaPayload.status === false) {
      const failureMessage =
        jengaPayload.message || `Jenga M-Pesa push rejected request (${jengaRes.status}).`;
      const { data: failedRow } = await service
        .from('jenga_payment_requests')
        .update({ status: 'FAILED', failure_reason: failureMessage })
        .eq('id', createdRequest.id)
        .select('*')
        .single();

      return jsonResponse(req, 502, {
        error: failureMessage,
        paymentRequest: failedRow ?? createdRequest,
      });
    }

    const { data: acknowledgedRow } = await service
      .from('jenga_payment_requests')
      .update({
        status: 'ACKNOWLEDGED',
        jenga_transaction_id: jengaPayload.transactionId ?? jengaPayload.reference ?? null,
      })
      .eq('id', createdRequest.id)
      .select('*')
      .single();

    return jsonResponse(req, 200, {
      paymentRequest: acknowledgedRow ?? createdRequest,
      gatewayMessage:
        jengaPayload.message || 'Check your phone prompt and enter your M-Pesa PIN to complete.',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected Jenga payment error.';
    const status = message.startsWith('UNAUTHORIZED')
      ? 401
      : message.startsWith('FORBIDDEN')
        ? 403
        : message.startsWith('INVALID_')
          ? 400
          : 500;
    return jsonResponse(req, status, { error: message });
  }
});
