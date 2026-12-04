import {
  authenticateRequest,
  buildCorsHeaders,
  detectKenyanCarrier,
  fetchDarajaAccessToken,
  getDarajaBaseUrl,
  isDarajaInitiatorConfigured,
  isLiveDarajaConfigured,
  jsonResponse,
  normalizeDarajaMsisdn,
  sanitizeDarajaTransactionId,
  userHasTenantModule,
} from '../_shared/daraja.ts';

type DarajaB2CPurposeCategory =
  | 'SUPPLIER_PAYOUT'
  | 'REFUND'
  | 'STAFF_REIMBURSEMENT'
  | 'BURSARY'
  | 'OTHER';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  try {
    const { user, profile, service } = await authenticateRequest(req);
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? 'list_state');
    const requestedTenantId = String(body.tenantId ?? profile.tenant_id ?? '').trim();

    if (!requestedTenantId) {
      return jsonResponse(req, 400, { error: 'A school tenant context is required.' });
    }
    if (!profile.is_platform_admin && profile.tenant_id !== requestedTenantId) {
      return jsonResponse(req, 403, { error: 'Cross-tenant Safaricom Daraja access is not permitted.' });
    }

    const canManageFinance =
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

    if (!canManageFinance) {
      return jsonResponse(req, 403, { error: 'Finance or Organization permission is required.' });
    }

    if (action === 'list_state') {
      const [c2bRes, b2cRes, opsRes, stkRes] = await Promise.all([
        service
          .from('daraja_c2b_transactions')
          .select('*')
          .eq('tenant_id', requestedTenantId)
          .order('created_at', { ascending: false })
          .limit(50),
        service
          .from('daraja_b2c_payouts')
          .select('*')
          .eq('tenant_id', requestedTenantId)
          .order('created_at', { ascending: false })
          .limit(50),
        service
          .from('daraja_transaction_ops')
          .select('*')
          .eq('tenant_id', requestedTenantId)
          .order('created_at', { ascending: false })
          .limit(50),
        service
          .from('daraja_stk_requests')
          .select('*')
          .eq('tenant_id', requestedTenantId)
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      return jsonResponse(req, 200, {
        c2bTransactions: c2bRes.data ?? [],
        b2cPayouts: b2cRes.data ?? [],
        transactionOps: opsRes.data ?? [],
        stkRequests: stkRes.data ?? [],
      });
    }

    const { data: tenantConfig } = await service
      .from('daraja_merchant_configs')
      .select('*')
      .eq('tenant_id', requestedTenantId)
      .maybeSingle();

    const shortcode = tenantConfig?.shortcode || Deno.env.get('MPESA_SHORTCODE')?.trim() || '';
    const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim().replace(/\/+$/, '') ?? '';
    const callbackToken = Deno.env.get('MPESA_CALLBACK_TOKEN')?.trim() ?? '';
    const buildCallbackUrl = (kind: string) =>
      `${supabaseUrl}/functions/v1/daraja-callback?token=${encodeURIComponent(callbackToken)}&kind=${kind}`;

    if (action === 'register_c2b_urls') {
      if (!shortcode) {
        return jsonResponse(req, 409, {
          error: 'Configure your Safaricom Paybill / Till shortcode first.',
        });
      }
      if (!isLiveDarajaConfigured()) {
        return jsonResponse(req, 503, {
          error: 'Safaricom Daraja API credentials are not configured on the Edge Function runtime.',
        });
      }

      const responseType =
        tenantConfig?.c2b_response_type === 'Cancelled' ? 'Cancelled' : 'Completed';
      const accessToken = await fetchDarajaAccessToken();
      const res = await fetch(`${getDarajaBaseUrl()}/mpesa/c2b/v2/registerurl`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          ShortCode: shortcode,
          ResponseType: responseType,
          ConfirmationURL: buildCallbackUrl('c2b_confirmation'),
          ValidationURL: buildCallbackUrl('c2b_validation'),
        }),
      });

      const gateway = (await res.json()) as {
        OriginatorCoversationID?: string;
        OriginatorConversationID?: string;
        ResponseCode?: string;
        ResponseDescription?: string;
        errorMessage?: string;
      };

      if (!res.ok || (gateway.ResponseCode && gateway.ResponseCode !== '0' && gateway.ResponseCode !== '00000000')) {
        return jsonResponse(req, 502, {
          error:
            gateway.errorMessage ||
            gateway.ResponseDescription ||
            `C2B URL registration rejected (${res.status}).`,
          gateway,
        });
      }

      const nowIso = new Date().toISOString();
      const { data: updatedConfig } = await service
        .from('daraja_merchant_configs')
        .update({ c2b_registered_at: nowIso })
        .eq('tenant_id', requestedTenantId)
        .select('*')
        .maybeSingle();

      await service.from('audit_logs').insert({
        tenant_id: requestedTenantId,
        actor_id: user.id,
        action: 'DARAJA_C2B_URLS_REGISTERED',
        entity_type: 'DarajaMerchantConfig',
        entity_id: requestedTenantId,
        new_values: { shortcode, response_type: responseType, registered_at: nowIso },
      });

      return jsonResponse(req, 200, {
        config: updatedConfig ?? tenantConfig,
        gateway,
      });
    }

    if (action === 'validate_mobile') {
      const normalizedMsisdn = normalizeDarajaMsisdn(String(body.phoneNumber ?? ''));
      const carrierName = detectKenyanCarrier(normalizedMsisdn);
      const nationalId = String(body.nationalId ?? '').trim();

      let kycSupported = false;
      let kycMatched: boolean | null = null;
      let gatewayPayload: Record<string, unknown> = {
        normalizedMsisdn,
        carrierName,
        msisdnFormatValid: true,
      };
      let opDesc = `Valid Kenyan mobile number (${carrierName}).`;

      if (nationalId && isLiveDarajaConfigured()) {
        if (!/^[A-Za-z0-9]{5,16}$/.test(nationalId)) {
          return jsonResponse(req, 400, { error: 'National ID number must be 5–16 alphanumeric characters.' });
        }
        try {
          const accessToken = await fetchDarajaAccessToken();
          const kycRes = await fetch(`${getDarajaBaseUrl()}/v1/KYC-validation/validateID`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              PhoneNumber: normalizedMsisdn,
              DocumentType: '1',
              DocumentNumber: nationalId,
            }),
          });
          const kycBody = (await kycRes.json()) as Record<string, unknown>;
          gatewayPayload = { ...gatewayPayload, kycHttpStatus: kycRes.status, kycResponse: kycBody };
          if (kycRes.ok) {
            kycSupported = true;
            const code = String(kycBody.ResultCode ?? kycBody.ResponseCode ?? '');
            kycMatched = code === '0' || kycBody.valid === true;
            opDesc = String(kycBody.ResultDesc ?? kycBody.ResponseDescription ?? opDesc);
          } else {
            opDesc = `${opDesc} Safaricom KYC ID endpoint requires enterprise product approval on the Daraja portal (${kycRes.status}).`;
          }
        } catch (err) {
          opDesc = `${opDesc} KYC lookup unavailable: ${err instanceof Error ? err.message : 'Network error'}.`;
        }
      }

      const { data: opRow } = await service
        .from('daraja_transaction_ops')
        .insert({
          tenant_id: requestedTenantId,
          actor_user_id: user.id,
          operation_type: 'MOBILE_VALIDATION',
          target_msisdn: normalizedMsisdn,
          status: 'COMPLETED',
          carrier_name: carrierName,
          is_valid_msisdn: true,
          result_code: kycMatched === false ? 'MISMATCH' : '0',
          result_desc: opDesc,
          response_payload: gatewayPayload,
        })
        .select('*')
        .single();

      return jsonResponse(req, 200, {
        operation: opRow,
        validation: {
          isValid: true,
          normalizedMsisdn,
          carrierName,
          kycSupported,
          kycMatched,
          message: opDesc,
        },
      });
    }

    if (action === 'b2c_hakikisha') {
      if (!shortcode) {
        return jsonResponse(req, 409, { error: 'Configure your Safaricom shortcode first.' });
      }
      if (!isLiveDarajaConfigured() || !isDarajaInitiatorConfigured()) {
        return jsonResponse(req, 503, {
          error:
            'Safaricom Daraja InitiatorName and SecurityCredential are required on the Edge Function runtime.',
        });
      }

      const phoneNumber = normalizeDarajaMsisdn(String(body.phoneNumber ?? ''));
      const remarks = String(body.remarks ?? 'Pre-payout Hakikisha verification').trim().slice(0, 100);
      const originatorConversationId = `HK_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

      const { data: opRow, error: opErr } = await service
        .from('daraja_transaction_ops')
        .insert({
          tenant_id: requestedTenantId,
          actor_user_id: user.id,
          operation_type: 'B2C_HAKIKISHA',
          target_msisdn: phoneNumber,
          originator_conversation_id: originatorConversationId,
          status: 'PENDING',
          remarks,
        })
        .select('*')
        .single();

      if (opErr || !opRow) {
        return jsonResponse(req, 500, { error: 'Could not initialize B2C Hakikisha lookup.' });
      }

      const accessToken = await fetchDarajaAccessToken();
      const initiatorName = Deno.env.get('MPESA_INITIATOR_NAME')?.trim() ?? '';
      const securityCredential = Deno.env.get('MPESA_SECURITY_CREDENTIAL')?.trim() ?? '';

      const res = await fetch(`${getDarajaBaseUrl()}/mpesa/b2c/hakikisha/v1/hakikisha`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          OriginatorConversationID: originatorConversationId,
          InitiatorName: initiatorName,
          SecurityCredential: securityCredential,
          CommandID: 'B2CHakikisha',
          PartyA: shortcode,
          PartyB: phoneNumber,
          Remarks: remarks,
          QueueTimeOutURL: buildCallbackUrl('b2c_timeout'),
          ResultURL: buildCallbackUrl('hakikisha_result'),
        }),
      });

      const gateway = (await res.json()) as {
        ConversationID?: string;
        OriginatorConversationID?: string;
        ResponseCode?: string;
        ResponseDescription?: string;
        errorMessage?: string;
      };

      if (!res.ok || gateway.ResponseCode !== '0') {
        const failureMsg =
          gateway.errorMessage ||
          gateway.ResponseDescription ||
          `B2C Hakikisha request returned ${res.status} (note: Safaricom restricts B2C Hakikisha to vetted business accounts).`;

        const { data: failedOp } = await service
          .from('daraja_transaction_ops')
          .update({
            status: 'FAILED',
            result_code: gateway.ResponseCode ?? String(res.status),
            result_desc: failureMsg,
            response_payload: gateway,
          })
          .eq('id', opRow.id)
          .select('*')
          .single();

        return jsonResponse(req, 502, {
          error: failureMsg,
          operation: failedOp ?? opRow,
        });
      }

      const { data: updatedOp } = await service
        .from('daraja_transaction_ops')
        .update({
          conversation_id: gateway.ConversationID ?? null,
          result_code: gateway.ResponseCode,
          result_desc: gateway.ResponseDescription || 'B2C Hakikisha accepted for async verification.',
          response_payload: gateway,
        })
        .eq('id', opRow.id)
        .select('*')
        .single();

      return jsonResponse(req, 200, { operation: updatedOp ?? opRow, gateway });
    }

    if (action === 'send_b2c') {
      if (tenantConfig && !tenantConfig.is_enabled) {
        return jsonResponse(req, 409, { error: 'Safaricom Daraja is disabled for this school.' });
      }
      if (!shortcode) {
        return jsonResponse(req, 409, { error: 'Configure your Safaricom shortcode first.' });
      }
      if (!isLiveDarajaConfigured() || !isDarajaInitiatorConfigured()) {
        return jsonResponse(req, 503, {
          error: 'Safaricom Daraja Initiator credentials are not configured on the Edge Function runtime.',
        });
      }

      const phoneNumber = normalizeDarajaMsisdn(String(body.phoneNumber ?? ''));
      const recipientName = String(body.recipientName ?? '').trim();
      const commandId = String(body.commandId ?? 'BusinessPayment').trim();
      const remarks = String(body.remarks ?? '').trim();
      const occasion = String(body.occasion ?? '').trim().slice(0, 100) || null;
      const amountCents = Math.round(Number(body.amountCents ?? 0));
      const purposeCategory = (String(body.purposeCategory ?? 'SUPPLIER_PAYOUT') as DarajaB2CPurposeCategory);
      const branchId =
        typeof body.branchId === 'string' && body.branchId.trim().length > 0
          ? body.branchId.trim()
          : null;
      const hakikishaVerified = Boolean(body.hakikishaVerified);
      const hakikishaCustomerName =
        typeof body.hakikishaCustomerName === 'string' && body.hakikishaCustomerName.trim()
          ? body.hakikishaCustomerName.trim().slice(0, 120)
          : null;

      if (recipientName.length < 2 || recipientName.length > 120) {
        return jsonResponse(req, 400, { error: 'Recipient name must be 2–120 characters.' });
      }
      if (!['BusinessPayment', 'SalaryPayment', 'PromotionPayment'].includes(commandId)) {
        return jsonResponse(req, 400, { error: 'Invalid Daraja B2C CommandID.' });
      }
      if (!Number.isFinite(amountCents) || amountCents < 1000 || amountCents > 15_000_000) {
        return jsonResponse(req, 400, {
          error: 'Safaricom M-Pesa B2C payout must be between KES 10.00 and KES 150,000.00.',
        });
      }
      if (remarks.length < 2 || remarks.length > 100) {
        return jsonResponse(req, 400, { error: 'Remarks must be between 2 and 100 characters.' });
      }

      const idempotencyKey =
        typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim().length > 0
          ? body.idempotencyKey.trim().slice(0, 120)
          : crypto.randomUUID();

      const { data: existingPayout } = await service
        .from('daraja_b2c_payouts')
        .select('*')
        .eq('tenant_id', requestedTenantId)
        .eq('idempotency_key', idempotencyKey)
        .maybeSingle();

      if (existingPayout) {
        return jsonResponse(req, 200, { payout: existingPayout });
      }

      const originatorConversationId = `B2C_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

      const { data: payoutRow, error: insErr } = await service
        .from('daraja_b2c_payouts')
        .insert({
          tenant_id: requestedTenantId,
          branch_id: branchId,
          actor_user_id: user.id,
          command_id: commandId,
          party_a: shortcode,
          party_b: phoneNumber,
          recipient_name: recipientName,
          hakikisha_verified: hakikishaVerified,
          hakikisha_customer_name: hakikishaCustomerName,
          amount_cents: amountCents,
          currency: 'KES',
          originator_conversation_id: originatorConversationId,
          remarks,
          occasion,
          purpose_category: purposeCategory,
          status: 'PENDING',
          idempotency_key: idempotencyKey,
        })
        .select('*')
        .single();

      if (insErr || !payoutRow) {
        return jsonResponse(req, 500, { error: 'Could not initialize Daraja B2C payout record.' });
      }

      const accessToken = await fetchDarajaAccessToken();
      const initiatorName = Deno.env.get('MPESA_INITIATOR_NAME')?.trim() ?? '';
      const securityCredential = Deno.env.get('MPESA_SECURITY_CREDENTIAL')?.trim() ?? '';
      const amountWhole = Math.max(10, Math.round(amountCents / 100));

      const res = await fetch(`${getDarajaBaseUrl()}/mpesa/b2c/v3/paymentrequest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          OriginatorConversationID: originatorConversationId,
          InitiatorName: initiatorName,
          SecurityCredential: securityCredential,
          CommandID: commandId,
          Amount: amountWhole,
          PartyA: shortcode,
          PartyB: phoneNumber,
          Remarks: remarks,
          QueueTimeOutURL: buildCallbackUrl('b2c_timeout'),
          ResultURL: buildCallbackUrl('b2c_result'),
          ...(occasion ? { Occasion: occasion } : {}),
        }),
      });

      const gateway = (await res.json()) as {
        ConversationID?: string;
        OriginatorConversationID?: string;
        ResponseCode?: string;
        ResponseDescription?: string;
        errorMessage?: string;
      };

      if (!res.ok || gateway.ResponseCode !== '0') {
        const failureMsg =
          gateway.errorMessage ||
          gateway.ResponseDescription ||
          `Daraja B2C payout request rejected (${res.status}).`;

        const { data: failedPayout } = await service
          .from('daraja_b2c_payouts')
          .update({
            status: 'FAILED',
            result_code: gateway.ResponseCode ?? String(res.status),
            result_desc: failureMsg,
          })
          .eq('id', payoutRow.id)
          .select('*')
          .single();

        return jsonResponse(req, 502, {
          error: failureMsg,
          payout: failedPayout ?? payoutRow,
        });
      }

      const { data: ackPayout } = await service
        .from('daraja_b2c_payouts')
        .update({
          status: 'ACKNOWLEDGED',
          conversation_id: gateway.ConversationID ?? null,
          result_code: gateway.ResponseCode,
          result_desc: gateway.ResponseDescription || 'B2C payout accepted for processing.',
        })
        .eq('id', payoutRow.id)
        .select('*')
        .single();

      return jsonResponse(req, 200, {
        payout: ackPayout ?? payoutRow,
        gateway,
      });
    }

    if (action === 'tx_status') {
      if (!shortcode) {
        return jsonResponse(req, 409, { error: 'Configure your Safaricom shortcode first.' });
      }
      if (!isLiveDarajaConfigured() || !isDarajaInitiatorConfigured()) {
        return jsonResponse(req, 503, {
          error: 'Safaricom Daraja Initiator credentials are not configured on the Edge Function runtime.',
        });
      }

      const transactionId = sanitizeDarajaTransactionId(String(body.transactionId ?? ''));
      const remarks = String(body.remarks ?? 'Darasa360 transaction verification').trim().slice(0, 100);
      const occasion = String(body.occasion ?? 'FinanceAudit').trim().slice(0, 100);
      const originatorConversationId = `TX_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

      const { data: opRow, error: opErr } = await service
        .from('daraja_transaction_ops')
        .insert({
          tenant_id: requestedTenantId,
          actor_user_id: user.id,
          operation_type: 'TX_STATUS',
          target_transaction_id: transactionId,
          originator_conversation_id: originatorConversationId,
          status: 'PENDING',
          remarks,
        })
        .select('*')
        .single();

      if (opErr || !opRow) {
        return jsonResponse(req, 500, { error: 'Could not initialize Transaction Status query.' });
      }

      const accessToken = await fetchDarajaAccessToken();
      const initiator = Deno.env.get('MPESA_INITIATOR_NAME')?.trim() ?? '';
      const securityCredential = Deno.env.get('MPESA_SECURITY_CREDENTIAL')?.trim() ?? '';

      const res = await fetch(`${getDarajaBaseUrl()}/mpesa/transactionstatus/v1/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          Initiator: initiator,
          SecurityCredential: securityCredential,
          CommandID: 'TransactionStatusQuery',
          TransactionID: transactionId,
          OriginalConversationID: originatorConversationId,
          PartyA: shortcode,
          IdentifierType: '4',
          ResultURL: buildCallbackUrl('tx_status_result'),
          QueueTimeOutURL: buildCallbackUrl('b2c_timeout'),
          Remarks: remarks,
          Occasion: occasion,
        }),
      });

      const gateway = (await res.json()) as {
        ConversationID?: string;
        OriginatorConversationID?: string;
        ResponseCode?: string;
        ResponseDescription?: string;
        errorMessage?: string;
      };

      if (!res.ok || gateway.ResponseCode !== '0') {
        const failureMsg =
          gateway.errorMessage || gateway.ResponseDescription || `Transaction Status Query failed (${res.status}).`;
        const { data: failedOp } = await service
          .from('daraja_transaction_ops')
          .update({
            status: 'FAILED',
            result_code: gateway.ResponseCode ?? String(res.status),
            result_desc: failureMsg,
            response_payload: gateway,
          })
          .eq('id', opRow.id)
          .select('*')
          .single();

        return jsonResponse(req, 502, { error: failureMsg, operation: failedOp ?? opRow });
      }

      const { data: updatedOp } = await service
        .from('daraja_transaction_ops')
        .update({
          conversation_id: gateway.ConversationID ?? null,
          result_code: gateway.ResponseCode,
          result_desc: gateway.ResponseDescription || 'Status query submitted.',
          response_payload: gateway,
        })
        .eq('id', opRow.id)
        .select('*')
        .single();

      return jsonResponse(req, 200, { operation: updatedOp ?? opRow, gateway });
    }

    if (action === 'reverse_tx') {
      if (!shortcode) {
        return jsonResponse(req, 409, { error: 'Configure your Safaricom shortcode first.' });
      }
      if (!isLiveDarajaConfigured() || !isDarajaInitiatorConfigured()) {
        return jsonResponse(req, 503, {
          error: 'Safaricom Daraja Initiator credentials are not configured on the Edge Function runtime.',
        });
      }

      const transactionId = sanitizeDarajaTransactionId(String(body.transactionId ?? ''));
      const amount = Number(body.amount ?? 0);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 500_000) {
        return jsonResponse(req, 400, {
          error: 'Reversal amount must be between KES 1 and KES 500,000.',
        });
      }

      const remarks = String(body.remarks ?? 'Duplicate fee receipt reversal').trim().slice(0, 100);
      const occasion = String(body.occasion ?? 'Reversal').trim().slice(0, 100);
      const originatorConversationId = `REV_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

      const { data: opRow, error: opErr } = await service
        .from('daraja_transaction_ops')
        .insert({
          tenant_id: requestedTenantId,
          actor_user_id: user.id,
          operation_type: 'REVERSAL',
          target_transaction_id: transactionId,
          amount,
          originator_conversation_id: originatorConversationId,
          status: 'PENDING',
          remarks,
        })
        .select('*')
        .single();

      if (opErr || !opRow) {
        return jsonResponse(req, 500, { error: 'Could not initialize Safaricom reversal request.' });
      }

      const accessToken = await fetchDarajaAccessToken();
      const initiator = Deno.env.get('MPESA_INITIATOR_NAME')?.trim() ?? '';
      const securityCredential = Deno.env.get('MPESA_SECURITY_CREDENTIAL')?.trim() ?? '';

      const res = await fetch(`${getDarajaBaseUrl()}/mpesa/reversal/v1/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          Initiator: initiator,
          SecurityCredential: securityCredential,
          CommandID: 'TransactionReversal',
          TransactionID: transactionId,
          Amount: Math.max(1, Math.round(amount)),
          ReceiverParty: shortcode,
          RecieverIdentifierType: '11',
          ResultURL: buildCallbackUrl('reversal_result'),
          QueueTimeOutURL: buildCallbackUrl('b2c_timeout'),
          Remarks: remarks,
          Occasion: occasion,
        }),
      });

      const gateway = (await res.json()) as {
        ConversationID?: string;
        OriginatorConversationID?: string;
        ResponseCode?: string;
        ResponseDescription?: string;
        errorMessage?: string;
      };

      if (!res.ok || gateway.ResponseCode !== '0') {
        const failureMsg =
          gateway.errorMessage || gateway.ResponseDescription || `Transaction Reversal failed (${res.status}).`;
        const { data: failedOp } = await service
          .from('daraja_transaction_ops')
          .update({
            status: 'FAILED',
            result_code: gateway.ResponseCode ?? String(res.status),
            result_desc: failureMsg,
            response_payload: gateway,
          })
          .eq('id', opRow.id)
          .select('*')
          .single();

        return jsonResponse(req, 502, { error: failureMsg, operation: failedOp ?? opRow });
      }

      const { data: updatedOp } = await service
        .from('daraja_transaction_ops')
        .update({
          conversation_id: gateway.ConversationID ?? null,
          result_code: gateway.ResponseCode,
          result_desc: gateway.ResponseDescription || 'Reversal submitted to Safaricom M-Pesa.',
          response_payload: gateway,
        })
        .eq('id', opRow.id)
        .select('*')
        .single();

      return jsonResponse(req, 200, { operation: updatedOp ?? opRow, gateway });
    }

    return jsonResponse(req, 400, { error: 'Unsupported Daraja treasury action.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected Safaricom Daraja treasury error.';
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
