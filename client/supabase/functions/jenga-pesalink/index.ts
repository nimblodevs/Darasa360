import {
  authenticateRequest,
  buildCorsHeaders,
  buildPesaLinkSignaturePlaintext,
  fetchJengaAccessToken,
  generatePesaLinkReference,
  getJengaBaseUrl,
  isLiveJengaConfigured,
  jsonResponse,
  normalizePesaLinkMobile,
  signJengaPayload,
  userHasTenantModule,
} from '../_shared/jenga.ts';

type PesaLinkPurposeCategory =
  | 'SUPPLIER_PAYOUT'
  | 'REFUND'
  | 'STAFF_REIMBURSEMENT'
  | 'INTERNAL_SWEEP'
  | 'OTHER';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  try {
    const { user, profile, service } = await authenticateRequest(req);
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? 'send_bank');
    const requestedTenantId = String(body.tenantId ?? profile.tenant_id ?? '').trim();

    if (!requestedTenantId) {
      return jsonResponse(req, 400, { error: 'A school tenant context is required.' });
    }
    if (!profile.is_platform_admin && profile.tenant_id !== requestedTenantId) {
      return jsonResponse(req, 403, { error: 'Cross-tenant treasury access is not permitted.' });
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

    if (action === 'list') {
      const { data: transfers, error: listErr } = await service
        .from('jenga_pesalink_transfers')
        .select('*')
        .eq('tenant_id', requestedTenantId)
        .order('created_at', { ascending: false })
        .limit(100);

      if (listErr) {
        return jsonResponse(req, 500, { error: listErr.message });
      }
      return jsonResponse(req, 200, { transfers: transfers ?? [] });
    }

    if (action !== 'send_bank' && action !== 'send_mobile') {
      return jsonResponse(req, 400, { error: 'Unsupported PesaLink action.' });
    }

    const destinationType = action === 'send_bank' ? 'BANK' : 'MOBILE';
    const destinationName = String(body.destinationName ?? '').trim();
    const destinationBankCode = String(body.destinationBankCode ?? '').trim();
    const destinationCountryCode = String(body.destinationCountryCode ?? 'KE')
      .trim()
      .toUpperCase();
    const currencyCode = String(body.currencyCode ?? 'KES').trim().toUpperCase();
    const description = String(body.description ?? '').trim();
    const rawPurposeCategory = String(body.purposeCategory ?? 'SUPPLIER_PAYOUT') as PesaLinkPurposeCategory;
    const purposeCategory: PesaLinkPurposeCategory = [
      'SUPPLIER_PAYOUT',
      'REFUND',
      'STAFF_REIMBURSEMENT',
      'INTERNAL_SWEEP',
      'OTHER',
    ].includes(rawPurposeCategory)
      ? rawPurposeCategory
      : 'SUPPLIER_PAYOUT';
    const branchId =
      typeof body.branchId === 'string' && body.branchId.trim().length > 0
        ? body.branchId.trim()
        : null;
    const amountCents = Math.round(Number(body.amountCents ?? 0));

    if (destinationName.length < 2 || destinationName.length > 120) {
      return jsonResponse(req, 400, {
        error: 'Recipient name must be between 2 and 120 characters.',
      });
    }
    if (!/^[A-Za-z0-9]{2,16}$/.test(destinationBankCode)) {
      return jsonResponse(req, 400, {
        error: 'Destination bank code must be 2–16 alphanumeric characters.',
      });
    }
    if (!/^[A-Z]{2}$/.test(destinationCountryCode)) {
      return jsonResponse(req, 400, { error: 'Destination country code must be 2 ISO letters.' });
    }
    if (currencyCode !== 'KES') {
      return jsonResponse(req, 400, { error: 'PesaLink remittances support KES transfers.' });
    }
    if (!Number.isFinite(amountCents) || amountCents < 100 || amountCents > 99_999_900) {
      return jsonResponse(req, 400, {
        error: 'PesaLink transfer amount must be between KES 1.00 and KES 999,999.00.',
      });
    }
    if (description.length < 2 || description.length > 240) {
      return jsonResponse(req, 400, {
        error: 'Transfer description must be between 2 and 240 characters.',
      });
    }

    let destinationAccountNumber: string | null = null;
    let destinationMobileNumber: string | null = null;
    if (destinationType === 'BANK') {
      const acct = String(body.destinationAccountNumber ?? '').trim();
      if (!/^[A-Za-z0-9]{4,32}$/.test(acct)) {
        return jsonResponse(req, 400, {
          error: 'Recipient bank account number must be 4–32 alphanumeric characters.',
        });
      }
      destinationAccountNumber = acct;
    } else {
      destinationMobileNumber = normalizePesaLinkMobile(String(body.destinationMobileNumber ?? ''));
    }

    const idempotencyKey =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim().length > 0
        ? body.idempotencyKey.trim().slice(0, 120)
        : crypto.randomUUID();

    const { data: existingTransfer } = await service
      .from('jenga_pesalink_transfers')
      .select('*')
      .eq('tenant_id', requestedTenantId)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existingTransfer) {
      return jsonResponse(req, 200, { transfer: existingTransfer });
    }

    const { data: tenantConfig } = await service
      .from('jenga_merchant_configs')
      .select('*')
      .eq('tenant_id', requestedTenantId)
      .maybeSingle();

    if (tenantConfig && !tenantConfig.is_enabled) {
      return jsonResponse(req, 409, {
        error: 'Jenga settlement account is disabled for this school. Enable it under Finance Setup.',
      });
    }

    const sourceAccountNumber =
      tenantConfig?.account_number || Deno.env.get('JENGA_DEFAULT_ACCOUNT_NUMBER')?.trim() || '';
    if (!sourceAccountNumber) {
      return jsonResponse(req, 409, {
        error: 'Configure your Equity settlement account under Finance Setup -> M-Pesa (Jenga) first.',
      });
    }

    const { data: tenantRow } = await service
      .from('tenants')
      .select('name')
      .eq('id', requestedTenantId)
      .maybeSingle();

    const sourceName = (
      tenantConfig?.account_name ||
      Deno.env.get('JENGA_DEFAULT_MERCHANT_NAME')?.trim() ||
      tenantRow?.name ||
      'Darasa360 School'
    ).slice(0, 120);
    const sourceCountryCode = (
      tenantConfig?.country_code ||
      Deno.env.get('JENGA_DEFAULT_COUNTRY_CODE')?.trim() ||
      'KE'
    ).toUpperCase();

    if (!isLiveJengaConfigured()) {
      return jsonResponse(req, 503, {
        error: 'Jenga API server credentials are not configured on the Edge Function runtime.',
      });
    }

    const transferReference = generatePesaLinkReference();
    const transferDate = new Date().toISOString().slice(0, 10);
    const formattedAmount = (amountCents / 100).toFixed(2);

    const { data: createdTransfer, error: insertErr } = await service
      .from('jenga_pesalink_transfers')
      .insert({
        tenant_id: requestedTenantId,
        branch_id: branchId,
        actor_user_id: user.id,
        destination_type: destinationType,
        source_account_number: sourceAccountNumber,
        source_country_code: sourceCountryCode,
        source_name: sourceName,
        destination_name: destinationName,
        destination_bank_code: destinationBankCode,
        destination_account_number: destinationAccountNumber,
        destination_mobile_number: destinationMobileNumber,
        destination_country_code: destinationCountryCode,
        currency: currencyCode,
        amount_cents: amountCents,
        transfer_reference: transferReference,
        transfer_date: transferDate,
        description,
        purpose_category: purposeCategory,
        status: 'PENDING',
        idempotency_key: idempotencyKey,
      })
      .select('*')
      .single();

    if (insertErr || !createdTransfer) {
      return jsonResponse(req, 500, { error: 'Could not initialize PesaLink transfer record.' });
    }

    const accessToken = await fetchJengaAccessToken();
    const privateKeyPem = Deno.env.get('JENGA_PRIVATE_KEY_PEM')?.trim() ?? '';
    const signaturePlaintext = buildPesaLinkSignaturePlaintext({
      amount: formattedAmount,
      currencyCode,
      reference: transferReference,
      destinationName,
      sourceAccountNumber,
    });
    const signature = await signJengaPayload(signaturePlaintext, privateKeyPem);

    const endpointPath =
      destinationType === 'BANK'
        ? '/v3-apis/transaction-api/v3.0/remittance/pesalinkacc'
        : '/v3-apis/transaction-api/v3.0/remittance/pesalinkMobile';

    const gatewayBody =
      destinationType === 'BANK'
        ? {
            source: {
              countryCode: sourceCountryCode,
              name: sourceName,
              accountNumber: sourceAccountNumber,
            },
            destination: {
              type: 'bank',
              countryCode: destinationCountryCode,
              name: destinationName,
              bankCode: destinationBankCode,
              accountNumber: destinationAccountNumber,
            },
            transfer: {
              type: 'PesaLink',
              amount: formattedAmount,
              currencyCode,
              reference: transferReference,
              date: transferDate,
              description,
            },
          }
        : {
            source: {
              countryCode: sourceCountryCode,
              name: sourceName,
              accountNumber: sourceAccountNumber,
            },
            destination: {
              type: 'mobile',
              countryCode: destinationCountryCode,
              name: destinationName,
              bankCode: destinationBankCode,
              mobileNumber: destinationMobileNumber,
            },
            transfer: {
              type: 'PesaLink',
              amount: formattedAmount,
              currencyCode,
              reference: transferReference,
              date: transferDate,
              description,
            },
          };

    const jengaRes = await fetch(`${getJengaBaseUrl()}${endpointPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        Signature: signature,
      },
      body: JSON.stringify(gatewayBody),
    });

    const jengaPayload = (await jengaRes.json()) as {
      status?: boolean;
      code?: number;
      message?: string;
      data?: {
        transactionId?: string;
        status?: string;
        description?: string;
      };
    };

    if (!jengaRes.ok || jengaPayload.status === false) {
      const failureMessage =
        jengaPayload.message ||
        jengaPayload.data?.description ||
        `Jenga PesaLink transfer rejected (${jengaRes.status}).`;
      const { data: failedRow } = await service
        .from('jenga_pesalink_transfers')
        .update({ status: 'FAILED', failure_reason: failureMessage })
        .eq('id', createdTransfer.id)
        .select('*')
        .single();

      return jsonResponse(req, 502, {
        error: failureMessage,
        transfer: failedRow ?? createdTransfer,
      });
    }

    await service
      .from('jenga_pesalink_transfers')
      .update({
        jenga_transaction_id: jengaPayload.data?.transactionId ?? transferReference,
        gateway_message: jengaPayload.data?.description || jengaPayload.message || 'Success',
      })
      .eq('id', createdTransfer.id);

    await service.rpc('post_jenga_pesalink_journal', {
      p_transfer_id: createdTransfer.id,
    });

    const { data: finalTransfer } = await service
      .from('jenga_pesalink_transfers')
      .select('*')
      .eq('id', createdTransfer.id)
      .single();

    return jsonResponse(req, 200, {
      transfer: finalTransfer ?? createdTransfer,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected PesaLink error.';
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
