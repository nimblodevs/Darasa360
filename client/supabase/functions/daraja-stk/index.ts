import {
  authenticateRequest,
  buildCorsHeaders,
  buildDarajaStkPassword,
  fetchDarajaAccessToken,
  formatDarajaTimestamp,
  getDarajaBaseUrl,
  isDarajaInitiatorConfigured,
  isLiveDarajaConfigured,
  jsonResponse,
  normalizeDarajaMsisdn,
  sanitizeDarajaCheckoutId,
  userHasTenantModule,
} from '../_shared/daraja.ts';

type DarajaPurpose = 'INVOICE' | 'WALLET_TOPUP' | 'ACTIVITY_EVENT' | 'LIBRARY_FINE';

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
        .from('daraja_merchant_configs')
        .select('*')
        .eq('tenant_id', requestedTenantId)
        .maybeSingle();

      return jsonResponse(req, 200, {
        config: config ?? null,
        liveGatewayConfigured: isLiveDarajaConfigured(),
        initiatorConfigured: isDarajaInitiatorConfigured(),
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

      const shortcode = String(body.shortcode ?? '').trim();
      const shortcodeType = String(body.shortcodeType ?? 'PAYBILL').trim().toUpperCase();
      const accountName = String(body.accountName ?? '').trim();
      const c2bHakikishaEnabled = body.c2bHakikishaEnabled !== false;
      const b2cHakikishaEnabled = body.b2cHakikishaEnabled !== false;
      const c2bResponseType = String(body.c2bResponseType ?? 'Completed').trim();
      const isEnabled = Boolean(body.isEnabled);

      if (!/^[0-9]{5,12}$/.test(shortcode)) {
        return jsonResponse(req, 400, {
          error: 'Safaricom Paybill / Till shortcode must be 5–12 digits.',
        });
      }
      if (shortcodeType !== 'PAYBILL' && shortcodeType !== 'TILL') {
        return jsonResponse(req, 400, { error: 'Shortcode type must be PAYBILL or TILL.' });
      }
      if (accountName.length < 2 || accountName.length > 120) {
        return jsonResponse(req, 400, {
          error: 'Merchant account display name must be between 2 and 120 characters.',
        });
      }
      if (c2bResponseType !== 'Completed' && c2bResponseType !== 'Cancelled') {
        return jsonResponse(req, 400, { error: 'C2B response type must be Completed or Cancelled.' });
      }

      const { data: saved, error: saveErr } = await service
        .from('daraja_merchant_configs')
        .upsert(
          {
            tenant_id: requestedTenantId,
            shortcode,
            shortcode_type: shortcodeType,
            account_name: accountName,
            c2b_hakikisha_enabled: c2bHakikishaEnabled,
            b2c_hakikisha_enabled: b2cHakikishaEnabled,
            c2b_response_type: c2bResponseType,
            is_enabled: isEnabled,
          },
          { onConflict: 'tenant_id' }
        )
        .select('*')
        .single();

      if (saveErr || !saved) {
        return jsonResponse(req, 500, {
          error: saveErr?.message || 'Unable to save Safaricom Daraja configuration.',
        });
      }

      await service.from('audit_logs').insert({
        tenant_id: requestedTenantId,
        actor_id: user.id,
        action: 'DARAJA_CONFIG_UPDATED',
        entity_type: 'DarajaMerchantConfig',
        entity_id: requestedTenantId,
        new_values: {
          shortcode,
          shortcode_type: shortcodeType,
          account_name: accountName,
          c2b_hakikisha_enabled: c2bHakikishaEnabled,
          b2c_hakikisha_enabled: b2cHakikishaEnabled,
          c2b_response_type: c2bResponseType,
          is_enabled: isEnabled,
        },
      });

      return jsonResponse(req, 200, {
        config: saved,
        liveGatewayConfigured: isLiveDarajaConfigured(),
        initiatorConfigured: isDarajaInitiatorConfigured(),
      });
    }

    if (action === 'status') {
      const stkRequestId = String(body.stkRequestId ?? '').trim();
      if (!stkRequestId) {
        return jsonResponse(req, 400, { error: 'stkRequestId is required.' });
      }

      const { data: requestRow, error: reqErr } = await service
        .from('daraja_stk_requests')
        .select('*')
        .eq('id', stkRequestId)
        .single();

      if (reqErr || !requestRow) {
        return jsonResponse(req, 404, { error: 'Daraja STK request not found.' });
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
        return jsonResponse(req, 403, { error: 'Access denied to this Daraja STK request.' });
      }

      return jsonResponse(req, 200, { stkRequest: requestRow });
    }

    if (action === 'stk_query') {
      const stkRequestId = String(body.stkRequestId ?? '').trim();
      const rawCheckoutId = String(body.checkoutRequestId ?? '').trim();
      if (!stkRequestId && !rawCheckoutId) {
        return jsonResponse(req, 400, { error: 'stkRequestId or checkoutRequestId is required.' });
      }

      const queryBuilder = service.from('daraja_stk_requests').select('*');
      const { data: requestRow, error: reqErr } = stkRequestId
        ? await queryBuilder.eq('id', stkRequestId).single()
        : await queryBuilder.eq('checkout_request_id', sanitizeDarajaCheckoutId(rawCheckoutId)).single();

      if (reqErr || !requestRow) {
        return jsonResponse(req, 404, { error: 'Daraja STK request not found.' });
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
        return jsonResponse(req, 403, { error: 'Access denied to this Daraja STK query.' });
      }

      if (requestRow.status === 'SUCCEEDED') {
        return jsonResponse(req, 200, { stkRequest: requestRow, recovered: false });
      }

      if (!requestRow.checkout_request_id) {
        return jsonResponse(req, 409, {
          error: 'No CheckoutRequestID was issued for this STK push yet.',
        });
      }

      if (!isLiveDarajaConfigured()) {
        return jsonResponse(req, 503, {
          error: 'Safaricom Daraja credentials are not configured on the Edge Function runtime.',
        });
      }

      const passkey = Deno.env.get('MPESA_PASSKEY')?.trim() ?? '';
      const timestamp = formatDarajaTimestamp();
      const password = buildDarajaStkPassword(requestRow.shortcode, passkey, timestamp);
      const accessToken = await fetchDarajaAccessToken();

      const darajaRes = await fetch(`${getDarajaBaseUrl()}/mpesa/stkpushquery/v1/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          BusinessShortCode: requestRow.shortcode,
          Password: password,
          Timestamp: timestamp,
          CheckoutRequestID: requestRow.checkout_request_id,
        }),
      });

      const gateway = (await darajaRes.json()) as {
        ResponseCode?: string;
        ResponseDescription?: string;
        MerchantRequestID?: string;
        CheckoutRequestID?: string;
        ResultCode?: string | number;
        ResultDesc?: string;
        errorMessage?: string;
      };

      if (!darajaRes.ok) {
        return jsonResponse(req, 502, {
          error: gateway.errorMessage || gateway.ResultDesc || `Daraja STK Query failed (${darajaRes.status}).`,
          gateway,
        });
      }

      const resultCodeStr = String(gateway.ResultCode ?? '');
      const resultDesc = gateway.ResultDesc || gateway.ResponseDescription || '';
      let recovered = false;

      if (resultCodeStr === '0') {
        const refForLedger = requestRow.mpesa_receipt_number || requestRow.checkout_request_id;
        if (requestRow.purpose === 'INVOICE') {
          await service.rpc('settle_daraja_stk_invoice', {
            p_stk_request_id: requestRow.id,
            p_invoice_id: requestRow.target_entity_id,
            p_amount_cents: requestRow.amount_cents,
            p_mpesa_receipt: refForLedger,
          });
        } else if (requestRow.purpose === 'WALLET_TOPUP') {
          await service.rpc('credit_wallet_from_daraja', {
            p_stk_request_id: requestRow.id,
            p_guardian_id: requestRow.target_entity_id,
            p_amount_cents: requestRow.amount_cents,
            p_description: `Safaricom M-Pesa wallet top-up (${refForLedger})`,
          });
        } else if (requestRow.purpose === 'LIBRARY_FINE') {
          await service.rpc('mark_library_fine_paid_by_daraja', {
            p_stk_request_id: requestRow.id,
            p_loan_id: requestRow.target_entity_id,
          });
        } else if (requestRow.purpose === 'ACTIVITY_EVENT') {
          await service.rpc('mark_activity_fee_paid_by_daraja', {
            p_stk_request_id: requestRow.id,
            p_participant_id: requestRow.target_entity_id,
          });
        }
        await service
          .from('daraja_stk_requests')
          .update({ result_code: '0', result_desc: resultDesc })
          .eq('id', requestRow.id);
        recovered = true;
      } else if (resultCodeStr !== '') {
        const nextStatus = resultCodeStr === '1032' ? 'CANCELED' : 'FAILED';
        await service
          .from('daraja_stk_requests')
          .update({
            status: nextStatus,
            result_code: resultCodeStr,
            result_desc: resultDesc || 'STK Push query returned non-zero status.',
          })
          .eq('id', requestRow.id);
      }

      const { data: latestRow } = await service
        .from('daraja_stk_requests')
        .select('*')
        .eq('id', requestRow.id)
        .single();

      return jsonResponse(req, 200, {
        stkRequest: latestRow ?? requestRow,
        gateway,
        recovered,
      });
    }

    if (action !== 'initiate') {
      return jsonResponse(req, 400, { error: 'Unsupported Daraja STK action.' });
    }

    const purpose = String(body.purpose ?? '') as DarajaPurpose;
    if (!['INVOICE', 'WALLET_TOPUP', 'ACTIVITY_EVENT', 'LIBRARY_FINE'].includes(purpose)) {
      return jsonResponse(req, 400, { error: 'Unsupported payment purpose for Safaricom M-Pesa STK push.' });
    }

    const requestedTenantId = String(body.tenantId ?? profile.tenant_id ?? '').trim();
    if (!requestedTenantId) {
      return jsonResponse(req, 400, { error: 'A school tenant context is required.' });
    }
    if (!profile.is_platform_admin && profile.tenant_id !== requestedTenantId) {
      return jsonResponse(req, 403, { error: 'Cross-tenant payment creation is not permitted.' });
    }

    const phoneNumber = normalizeDarajaMsisdn(String(body.phoneNumber ?? ''));
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim().length > 0
        ? body.idempotencyKey.trim().slice(0, 120)
        : crypto.randomUUID();

    const { data: existingRequest } = await service
      .from('daraja_stk_requests')
      .select('*')
      .eq('tenant_id', requestedTenantId)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existingRequest && ['PENDING', 'ACKNOWLEDGED', 'SUCCEEDED'].includes(existingRequest.status)) {
      return jsonResponse(req, 200, {
        stkRequest: existingRequest,
        gatewayMessage: 'Existing Safaricom M-Pesa STK push request reused.',
      });
    }

    const { data: tenantConfig } = await service
      .from('daraja_merchant_configs')
      .select('*')
      .eq('tenant_id', requestedTenantId)
      .maybeSingle();

    if (tenantConfig && !tenantConfig.is_enabled) {
      return jsonResponse(req, 409, {
        error: 'Safaricom Daraja M-Pesa STK Push is disabled for this school. Enable it under Finance Setup.',
      });
    }

    const shortcode = tenantConfig?.shortcode || Deno.env.get('MPESA_SHORTCODE')?.trim() || '';
    const shortcodeType = (tenantConfig?.shortcode_type ?? 'PAYBILL') as 'PAYBILL' | 'TILL';
    if (!shortcode) {
      return jsonResponse(req, 409, {
        error:
          'This school has not configured its Safaricom Paybill / Till shortcode yet. Ask an administrator to configure Safaricom (Daraja) under Finance Setup.',
      });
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
    let amountCents = 0;
    let accountReference = 'SCHOOLFEE';
    let transactionDesc = 'School payment';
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
      accountReference = String(invoice.invoice_number).replace(/[^A-Za-z0-9-]/g, '').slice(0, 12) || 'FEEINV';
      transactionDesc = `Fee ${invoice.invoice_number}`.slice(0, 13);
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
      accountReference = `WAL${resolvedGuardianId.replace(/-/g, '').slice(0, 9)}`.toUpperCase();
      transactionDesc = 'Wallet topup';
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
      accountReference = `EVT${event.id.replace(/-/g, '').slice(0, 9)}`.toUpperCase();
      transactionDesc = 'Activity fee';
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
      accountReference = `LIB${loan.id.replace(/-/g, '').slice(0, 9)}`.toUpperCase();
      transactionDesc = 'Library fine';
      extraMetadata.loan_id = loan.id;
    }

    if (currency !== 'KES') {
      return jsonResponse(req, 400, {
        error: 'Safaricom M-Pesa STK Push only supports KES payments.',
      });
    }

    if (!isLiveDarajaConfigured()) {
      return jsonResponse(req, 503, {
        error: 'Safaricom Daraja credentials are not configured on the Edge Function runtime.',
      });
    }

    const customRef = String(body.accountReference ?? '').trim();
    if (customRef) {
      accountReference = customRef.replace(/[^A-Za-z0-9-]/g, '').slice(0, 12) || accountReference;
    }

    const { data: createdRequest, error: insertErr } = await service
      .from('daraja_stk_requests')
      .insert({
        tenant_id: requestedTenantId,
        branch_id: branchId,
        actor_user_id: user.id,
        guardian_id: guardianId,
        student_id: studentId,
        purpose,
        target_entity_id: targetEntityId,
        shortcode,
        phone_number: phoneNumber,
        account_reference: accountReference,
        transaction_desc: transactionDesc,
        currency: 'KES',
        amount_cents: amountCents,
        status: 'PENDING',
        idempotency_key: idempotencyKey,
        metadata: {
          ...extraMetadata,
          shortcode_type: shortcodeType,
        },
      })
      .select('*')
      .single();

    if (insertErr || !createdRequest) {
      return jsonResponse(req, 500, { error: 'Could not initialize Safaricom Daraja STK request.' });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim().replace(/\/+$/, '') ?? '';
    const callbackToken = Deno.env.get('MPESA_CALLBACK_TOKEN')?.trim() ?? '';
    const callBackUrl = `${supabaseUrl}/functions/v1/daraja-callback?token=${encodeURIComponent(callbackToken)}&kind=stk`;
    const passkey = Deno.env.get('MPESA_PASSKEY')?.trim() ?? '';
    const timestamp = formatDarajaTimestamp();
    const password = buildDarajaStkPassword(shortcode, passkey, timestamp);
    const accessToken = await fetchDarajaAccessToken();
    const stkWholeShillings = Math.max(1, Math.round(amountCents / 100));

    const darajaRes = await fetch(`${getDarajaBaseUrl()}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType:
          shortcodeType === 'TILL' ? 'CustomerBuyGoodsOnline' : 'CustomerPayBillOnline',
        Amount: stkWholeShillings,
        PartyA: phoneNumber,
        PartyB: shortcode,
        PhoneNumber: phoneNumber,
        CallBackURL: callBackUrl,
        AccountReference: accountReference,
        TransactionDesc: transactionDesc,
      }),
    });

    const darajaPayload = (await darajaRes.json()) as {
      MerchantRequestID?: string;
      CheckoutRequestID?: string;
      ResponseCode?: string;
      ResponseDescription?: string;
      CustomerMessage?: string;
      errorMessage?: string;
    };

    if (!darajaRes.ok || darajaPayload.ResponseCode !== '0') {
      const failureMessage =
        darajaPayload.errorMessage ||
        darajaPayload.ResponseDescription ||
        `Safaricom Daraja STK Push rejected request (${darajaRes.status}).`;

      const { data: failedRow } = await service
        .from('daraja_stk_requests')
        .update({
          status: 'FAILED',
          result_code: darajaPayload.ResponseCode ?? String(darajaRes.status),
          result_desc: failureMessage,
        })
        .eq('id', createdRequest.id)
        .select('*')
        .single();

      return jsonResponse(req, 502, {
        error: failureMessage,
        stkRequest: failedRow ?? createdRequest,
      });
    }

    const { data: acknowledgedRow } = await service
      .from('daraja_stk_requests')
      .update({
        status: 'ACKNOWLEDGED',
        merchant_request_id: darajaPayload.MerchantRequestID ?? null,
        checkout_request_id: darajaPayload.CheckoutRequestID ?? null,
        result_code: darajaPayload.ResponseCode,
        result_desc:
          darajaPayload.CustomerMessage ||
          darajaPayload.ResponseDescription ||
          'Success. Request accepted for processing.',
      })
      .eq('id', createdRequest.id)
      .select('*')
      .single();

    return jsonResponse(req, 200, {
      stkRequest: acknowledgedRow ?? createdRequest,
      gatewayMessage:
        darajaPayload.CustomerMessage ||
        'Check your Safaricom M-Pesa prompt and enter your PIN to confirm.',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected Safaricom Daraja STK error.';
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
