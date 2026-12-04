import {
  authenticateRequest,
  buildCorsHeaders,
  fetchJengaAccessToken,
  getJengaBaseUrl,
  isLiveJengaConfigured,
  jsonResponse,
  sanitizeTransactionRef,
  signJengaPayload,
  userHasTenantModule,
} from '../_shared/jenga.ts';

interface JengaTransactionDetailsData {
  state?: string;
  stateCode?: number;
  dateCreated?: string;
  code?: number;
  message?: string;
  amount?: number | string;
  charge?: number | string;
  transactionReference?: string;
  serviceName?: string;
  biller?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  try {
    const { user, profile, service } = await authenticateRequest(req);
    const url = new URL(req.url);
    const body =
      req.method === 'POST' ? ((await req.json()) as Record<string, unknown>) : {};

    const requestedTenantId = String(
      body.tenantId ?? url.searchParams.get('tenantId') ?? profile.tenant_id ?? ''
    ).trim();
    const rawRef = String(body.reference ?? url.searchParams.get('reference') ?? '').trim();

    if (!requestedTenantId) {
      return jsonResponse(req, 400, { error: 'A school tenant context is required.' });
    }
    if (!profile.is_platform_admin && profile.tenant_id !== requestedTenantId) {
      return jsonResponse(req, 403, { error: 'Cross-tenant transaction queries are not permitted.' });
    }

    const canQuery =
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
        'invoices'
      )) ||
      (await userHasTenantModule(
        service,
        user.id,
        requestedTenantId,
        profile.role,
        profile.is_platform_admin,
        'organization'
      ));

    if (!canQuery) {
      return jsonResponse(req, 403, { error: 'Finance or Invoices permission is required.' });
    }

    const reference = sanitizeTransactionRef(rawRef);

    if (!isLiveJengaConfigured()) {
      return jsonResponse(req, 503, {
        error: 'Jenga API server credentials are not configured on the Edge Function runtime.',
      });
    }

    const accessToken = await fetchJengaAccessToken();
    const privateKeyPem = Deno.env.get('JENGA_PRIVATE_KEY_PEM')?.trim() ?? '';
    const signature = await signJengaPayload(reference, privateKeyPem);

    const gatewayRes = await fetch(
      `${getJengaBaseUrl()}/v3-apis/transaction-api/v3.0/transactions/details/${encodeURIComponent(reference)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Signature: signature,
        },
      }
    );

    const gatewayPayload = (await gatewayRes.json()) as {
      status?: boolean;
      code?: number;
      message?: string;
      data?: JengaTransactionDetailsData;
    };

    if (!gatewayRes.ok || gatewayPayload.status === false || !gatewayPayload.data) {
      return jsonResponse(req, 502, {
        error:
          gatewayPayload.message ||
          `Jenga transaction lookup failed (${gatewayRes.status}).`,
      });
    }

    const txData = gatewayPayload.data;

    // Cross-reference against local tenant records safely using parameterized OR filters
    const [{ data: stkMatches }, { data: pesalinkMatches }, { data: feeMatches }] =
      await Promise.all([
        service
          .from('jenga_payment_requests')
          .select('*')
          .eq('tenant_id', requestedTenantId)
          .or(
            `payment_ref.eq.${reference},telco_reference.eq.${reference},jenga_transaction_id.eq.${reference}`
          )
          .limit(1),
        service
          .from('jenga_pesalink_transfers')
          .select('*')
          .eq('tenant_id', requestedTenantId)
          .or(`transfer_reference.eq.${reference},jenga_transaction_id.eq.${reference}`)
          .limit(1),
        service
          .from('fee_payments')
          .select('id, invoice_id, amount, method, reference, paid_at, journal_entry_id')
          .eq('tenant_id', requestedTenantId)
          .eq('reference', reference)
          .limit(1),
      ]);

    let matchedStkRequest = stkMatches?.[0] ?? null;
    const matchedPesaLinkTransfer = pesalinkMatches?.[0] ?? null;
    const matchedFeePayment = feeMatches?.[0] ?? null;
    let autoReconciled = false;

    // If a local STK push is still awaiting callback and Jenga confirms Success (stateCode 2), recover settlement idempotently
    const gatewaySucceeded =
      Number(txData.stateCode) === 2 || String(txData.state ?? '').toLowerCase() === 'success';
    const gatewayAmountCents = Math.round(Number(txData.amount ?? 0) * 100);

    if (
      matchedStkRequest &&
      ['PENDING', 'ACKNOWLEDGED'].includes(matchedStkRequest.status) &&
      gatewaySucceeded &&
      gatewayAmountCents >= Number(matchedStkRequest.amount_cents)
    ) {
      const refForLedger = String(txData.transactionReference || reference);
      await service
        .from('jenga_payment_requests')
        .update({
          telco_reference: matchedStkRequest.telco_reference ?? refForLedger,
          debited_amount: Number(txData.amount ?? 0) || null,
          charge_amount: Number(txData.charge ?? 0) || null,
        })
        .eq('id', matchedStkRequest.id);

      if (matchedStkRequest.purpose === 'INVOICE') {
        await service.rpc('settle_jenga_invoice_payment', {
          p_payment_request_id: matchedStkRequest.id,
          p_invoice_id: matchedStkRequest.target_entity_id,
          p_amount_cents: matchedStkRequest.amount_cents,
          p_telco_reference: refForLedger,
        });
      } else if (matchedStkRequest.purpose === 'WALLET_TOPUP') {
        await service.rpc('credit_wallet_from_jenga', {
          p_payment_request_id: matchedStkRequest.id,
          p_guardian_id: matchedStkRequest.target_entity_id,
          p_amount_cents: matchedStkRequest.amount_cents,
          p_description: `M-Pesa ${matchedStkRequest.telco} wallet top-up (${refForLedger})`,
        });
      } else if (matchedStkRequest.purpose === 'LIBRARY_FINE') {
        await service.rpc('mark_library_fine_paid_by_jenga', {
          p_payment_request_id: matchedStkRequest.id,
          p_loan_id: matchedStkRequest.target_entity_id,
        });
      } else if (matchedStkRequest.purpose === 'ACTIVITY_EVENT') {
        await service.rpc('mark_activity_fee_paid_by_jenga', {
          p_payment_request_id: matchedStkRequest.id,
          p_participant_id: matchedStkRequest.target_entity_id,
        });
      }

      const { data: refreshedStk } = await service
        .from('jenga_payment_requests')
        .select('*')
        .eq('id', matchedStkRequest.id)
        .single();
      if (refreshedStk) {
        matchedStkRequest = refreshedStk;
        autoReconciled = true;
      }
    }

    await service.from('audit_logs').insert({
      tenant_id: requestedTenantId,
      actor_id: user.id,
      action: 'JENGA_TRANSACTION_QUERIED',
      entity_type: 'JengaTransactionQuery',
      entity_id: reference,
      new_values: {
        state: txData.state ?? null,
        state_code: txData.stateCode ?? null,
        amount: txData.amount ?? null,
        auto_reconciled: autoReconciled,
      },
    });

    return jsonResponse(req, 200, {
      reference,
      gateway: txData,
      matchedStkRequest,
      matchedPesaLinkTransfer,
      matchedFeePayment,
      autoReconciled,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected transaction query error.';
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
