import {
  createServiceClient,
  extractCallbackItemsMap,
  verifyDarajaCallbackRequest,
} from '../_shared/daraja.ts';

function jsonCallbackResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function extractResultParametersMap(
  params: Array<{ Key?: string; Value?: unknown }> | undefined
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const item of params ?? []) {
    if (item?.Key) {
      out[item.Key] = item.Value;
    }
  }
  return out;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  if (!verifyDarajaCallbackRequest(req)) {
    return new Response('Unauthorized Safaricom Daraja callback token.', { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return new Response('Invalid JSON callback payload.', { status: 400 });
  }

  const url = new URL(req.url);
  const kind = url.searchParams.get('kind')?.trim() ?? 'stk';
  const service = createServiceClient();

  /* ---------------------------------------------------------------- */
  /* 1. STK Push Async Callback                                       */
  /* ---------------------------------------------------------------- */
  if (kind === 'stk') {
    const stkCallback = (payload.Body as { stkCallback?: Record<string, unknown> } | undefined)
      ?.stkCallback;
    const checkoutRequestId = String(stkCallback?.CheckoutRequestID ?? '').trim();
    if (!checkoutRequestId) {
      return new Response('Missing CheckoutRequestID in STK callback.', { status: 400 });
    }

    const { data: requestRow } = await service
      .from('daraja_stk_requests')
      .select('*')
      .eq('checkout_request_id', checkoutRequestId)
      .maybeSingle();

    if (!requestRow) {
      return new Response('Daraja STK request not found.', { status: 404 });
    }

    if (requestRow.status === 'SUCCEEDED') {
      return jsonCallbackResponse({ ResultCode: 0, ResultDesc: 'Duplicate accepted' });
    }

    const resultCode = String(stkCallback?.ResultCode ?? '');
    const resultDesc = String(stkCallback?.ResultDesc ?? '');

    if (resultCode === '0') {
      const items = (
        stkCallback?.CallbackMetadata as { Item?: Array<{ Name?: string; Value?: unknown }> } | undefined
      )?.Item;
      const meta = extractCallbackItemsMap(items);
      const receipt = String(meta.MpesaReceiptNumber ?? checkoutRequestId).trim();
      const callbackAmount = Number(meta.Amount ?? 0);
      const expectedWhole = Math.max(1, Math.round(Number(requestRow.amount_cents) / 100));

      if (Number.isFinite(callbackAmount) && callbackAmount > 0 && callbackAmount + 0.01 < expectedWhole) {
        await service
          .from('daraja_stk_requests')
          .update({
            status: 'FAILED',
            result_code: 'AMOUNT_MISMATCH',
            result_desc: `Callback amount KES ${callbackAmount} was lower than expected KES ${expectedWhole}.`,
          })
          .eq('id', requestRow.id);
        return jsonCallbackResponse({ ResultCode: 0, ResultDesc: 'Rejected partial callback amount' });
      }

      await service
        .from('daraja_stk_requests')
        .update({
          mpesa_receipt_number: receipt,
          result_code: '0',
          result_desc: resultDesc || 'Confirmed',
        })
        .eq('id', requestRow.id);

      if (requestRow.purpose === 'INVOICE') {
        await service.rpc('settle_daraja_stk_invoice', {
          p_stk_request_id: requestRow.id,
          p_invoice_id: requestRow.target_entity_id,
          p_amount_cents: requestRow.amount_cents,
          p_mpesa_receipt: receipt,
        });
      } else if (requestRow.purpose === 'WALLET_TOPUP') {
        await service.rpc('credit_wallet_from_daraja', {
          p_stk_request_id: requestRow.id,
          p_guardian_id: requestRow.target_entity_id,
          p_amount_cents: requestRow.amount_cents,
          p_description: `Safaricom M-Pesa wallet top-up (${receipt})`,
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
    } else {
      const nextStatus = resultCode === '1032' ? 'CANCELED' : 'FAILED';
      await service
        .from('daraja_stk_requests')
        .update({
          status: nextStatus,
          result_code: resultCode,
          result_desc: resultDesc || 'STK Push did not complete.',
        })
        .eq('id', requestRow.id);
    }

    return jsonCallbackResponse({ ResultCode: 0, ResultDesc: 'Success' });
  }

  /* ---------------------------------------------------------------- */
  /* 2. C2B Hakikisha Validation URL (Accept or Reject Before Settle) */
  /* ---------------------------------------------------------------- */
  if (kind === 'c2b_validation') {
    const shortcode = String(payload.BusinessShortCode ?? '').trim();
    const transId = String(payload.TransID ?? '').trim();
    const billRefNumber = String(payload.BillRefNumber ?? '').trim();
    const msisdn = String(payload.MSISDN ?? '').trim();
    const transAmount = Number(payload.TransAmount ?? 0);
    const transTime = String(payload.TransTime ?? '');
    const transactionType = String(payload.TransactionType ?? 'Pay Bill');
    const firstName = payload.FirstName ? String(payload.FirstName) : null;
    const middleName = payload.MiddleName ? String(payload.MiddleName) : null;
    const lastName = payload.LastName ? String(payload.LastName) : null;

    const { data: config } = await service
      .from('daraja_merchant_configs')
      .select('*')
      .eq('shortcode', shortcode)
      .maybeSingle();

    if (!config || !config.is_enabled) {
      return jsonCallbackResponse({ ResultCode: 'C2B00016', ResultDesc: 'Merchant shortcode inactive' });
    }

    if (!/^[A-Za-z0-9]{6,64}$/.test(msisdn)) {
      return jsonCallbackResponse({ ResultCode: 'C2B00011', ResultDesc: 'Invalid MSISDN' });
    }

    if (!Number.isFinite(transAmount) || transAmount <= 0) {
      return jsonCallbackResponse({ ResultCode: 'C2B00013', ResultDesc: 'Invalid Amount' });
    }

    let matchedStudentId: string | null = null;
    let matchedInvoiceId: string | null = null;

    if (billRefNumber) {
      const { data: invByNo } = await service
        .from('invoices')
        .select('id, student_id')
        .eq('tenant_id', config.tenant_id)
        .ilike('invoice_number', billRefNumber)
        .in('status', ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'])
        .maybeSingle();

      if (invByNo) {
        matchedInvoiceId = invByNo.id;
        matchedStudentId = invByNo.student_id;
      } else {
        const { data: studentByAdm } = await service
          .from('students')
          .select('id')
          .eq('tenant_id', config.tenant_id)
          .ilike('admission_number', billRefNumber)
          .eq('status', 'ACTIVE')
          .maybeSingle();
        if (studentByAdm) {
          matchedStudentId = studentByAdm.id;
        }
      }
    }

    if (config.c2b_hakikisha_enabled && !matchedInvoiceId && !matchedStudentId) {
      await service.from('daraja_c2b_transactions').upsert(
        {
          tenant_id: config.tenant_id,
          trans_id: transId || `VAL_${crypto.randomUUID().slice(0, 12)}`,
          transaction_type: transactionType,
          trans_time: transTime,
          trans_amount: transAmount,
          shortcode,
          bill_ref_number: billRefNumber,
          msisdn,
          payer_first_name: firstName,
          payer_middle_name: middleName,
          payer_last_name: lastName,
          validation_status: 'REJECTED',
          validation_code: 'C2B00012',
          validation_reason: `Account reference "${billRefNumber || 'blank'}" did not match an active admission number or open invoice.`,
          status: 'REJECTED',
        },
        { onConflict: 'trans_id' }
      );
      return jsonCallbackResponse({ ResultCode: 'C2B00012', ResultDesc: 'Invalid Account Number' });
    }

    await service.from('daraja_c2b_transactions').upsert(
      {
        tenant_id: config.tenant_id,
        trans_id: transId || `VAL_${crypto.randomUUID().slice(0, 12)}`,
        transaction_type: transactionType,
        trans_time: transTime,
        trans_amount: transAmount,
        shortcode,
        bill_ref_number: billRefNumber,
        msisdn,
        payer_first_name: firstName,
        payer_middle_name: middleName,
        payer_last_name: lastName,
        validation_status: config.c2b_hakikisha_enabled ? 'ACCEPTED' : 'NOT_APPLICABLE',
        validation_code: '0',
        validation_reason: matchedInvoiceId
          ? 'Matched open school invoice'
          : matchedStudentId
            ? 'Matched active student admission number'
            : 'Accepted without Hakikisha check',
        matched_student_id: matchedStudentId,
        matched_invoice_id: matchedInvoiceId,
        status: 'VALIDATED',
      },
      { onConflict: 'trans_id' }
    );

    return jsonCallbackResponse({ ResultCode: '0', ResultDesc: 'Accepted' });
  }

  /* ---------------------------------------------------------------- */
  /* 3. C2B Confirmation URL (Post Paybill Payment to Ledger)         */
  /* ---------------------------------------------------------------- */
  if (kind === 'c2b_confirmation') {
    const shortcode = String(payload.BusinessShortCode ?? '').trim();
    const transId = String(payload.TransID ?? '').trim();
    if (!transId || !shortcode) {
      return new Response('Missing TransID or BusinessShortCode in C2B confirmation.', { status: 400 });
    }

    const { data: config } = await service
      .from('daraja_merchant_configs')
      .select('*')
      .eq('shortcode', shortcode)
      .maybeSingle();

    if (!config) {
      return new Response('No school configured for Safaricom shortcode.', { status: 404 });
    }

    const { data: existingC2B } = await service
      .from('daraja_c2b_transactions')
      .select('*')
      .eq('trans_id', transId)
      .maybeSingle();

    const transAmount = Number(payload.TransAmount ?? existingC2B?.trans_amount ?? 0);
    const { data: c2bRow, error: upErr } = await service
      .from('daraja_c2b_transactions')
      .upsert(
        {
          tenant_id: config.tenant_id,
          trans_id: transId,
          transaction_type: String(payload.TransactionType ?? 'Pay Bill'),
          trans_time: String(payload.TransTime ?? ''),
          trans_amount: transAmount,
          shortcode,
          bill_ref_number: String(payload.BillRefNumber ?? existingC2B?.bill_ref_number ?? '').trim(),
          msisdn: String(payload.MSISDN ?? existingC2B?.msisdn ?? ''),
          payer_first_name: payload.FirstName ? String(payload.FirstName) : existingC2B?.payer_first_name ?? null,
          payer_middle_name: payload.MiddleName ? String(payload.MiddleName) : existingC2B?.payer_middle_name ?? null,
          payer_last_name: payload.LastName ? String(payload.LastName) : existingC2B?.payer_last_name ?? null,
          validation_status: existingC2B?.validation_status ?? 'ACCEPTED',
          validation_code: existingC2B?.validation_code ?? '0',
          matched_student_id: existingC2B?.matched_student_id ?? null,
          matched_invoice_id: existingC2B?.matched_invoice_id ?? null,
        },
        { onConflict: 'trans_id' }
      )
      .select('*')
      .single();

    if (upErr || !c2bRow) {
      return new Response('Could not save C2B confirmation.', { status: 500 });
    }

    await service.rpc('settle_daraja_c2b_confirmation', {
      p_c2b_id: c2bRow.id,
    });

    return jsonCallbackResponse({ ResultCode: 0, ResultDesc: 'Success' });
  }

  /* ---------------------------------------------------------------- */
  /* 4. B2C / Transaction Status / Reversal / Hakikisha ResultHooks   */
  /* ---------------------------------------------------------------- */
  const result = (payload.Result as Record<string, unknown> | undefined) ?? payload;
  const origConvId = String(result.OriginatorConversationID ?? '').trim();
  const convId = String(result.ConversationID ?? '').trim();
  const resultCode = String(result.ResultCode ?? '');
  const resultDesc = String(result.ResultDesc ?? '');
  const transactionId = String(result.TransactionID ?? '').trim() || null;
  const resultParams = extractResultParametersMap(
    (result.ResultParameters as { ResultParameter?: Array<{ Key?: string; Value?: unknown }> } | undefined)
      ?.ResultParameter
  );

  if (kind === 'b2c_result') {
    const { data: payout } = origConvId
      ? await service
          .from('daraja_b2c_payouts')
          .select('*')
          .eq('originator_conversation_id', origConvId)
          .maybeSingle()
      : await service
          .from('daraja_b2c_payouts')
          .select('*')
          .eq('conversation_id', convId)
          .maybeSingle();

    if (payout) {
      await service
        .from('daraja_b2c_payouts')
        .update({
          transaction_id: transactionId,
          result_code: resultCode,
          result_desc: resultDesc,
          hakikisha_customer_name: resultParams.ReceiverPartyPublicName
            ? String(resultParams.ReceiverPartyPublicName)
            : payout.hakikisha_customer_name,
        })
        .eq('id', payout.id);

      if (resultCode === '0') {
        await service.rpc('post_daraja_b2c_journal', { p_payout_id: payout.id });
      } else {
        await service
          .from('daraja_b2c_payouts')
          .update({ status: 'FAILED' })
          .eq('id', payout.id);
      }
    }
    return jsonCallbackResponse({ ResultCode: 0, ResultDesc: 'Success' });
  }

  if (kind === 'b2c_timeout') {
    if (origConvId) {
      await service
        .from('daraja_b2c_payouts')
        .update({ status: 'TIMEOUT', result_desc: 'Daraja queue timeout received.' })
        .eq('originator_conversation_id', origConvId);
      await service
        .from('daraja_transaction_ops')
        .update({ status: 'TIMEOUT', result_desc: 'Daraja queue timeout received.' })
        .eq('originator_conversation_id', origConvId);
    }
    return jsonCallbackResponse({ ResultCode: 0, ResultDesc: 'Timeout recorded' });
  }

  if (kind === 'tx_status_result' || kind === 'reversal_result' || kind === 'hakikisha_result') {
    const { data: opRow } = origConvId
      ? await service
          .from('daraja_transaction_ops')
          .select('*')
          .eq('originator_conversation_id', origConvId)
          .maybeSingle()
      : await service
          .from('daraja_transaction_ops')
          .select('*')
          .eq('conversation_id', convId)
          .maybeSingle();

    if (opRow) {
      const nextStatus = resultCode === '0' ? 'COMPLETED' : 'FAILED';
      const customerName = resultParams.CustomerName || resultParams.ReceiverPartyPublicName || null;
      await service
        .from('daraja_transaction_ops')
        .update({
          status: nextStatus,
          result_code: resultCode,
          result_desc: resultDesc,
          verified_customer_name: customerName ? String(customerName) : opRow.verified_customer_name,
          response_payload: result,
        })
        .eq('id', opRow.id);

      if (kind === 'reversal_result' && resultCode === '0') {
        await service.rpc('post_daraja_reversal_journal', { p_op_id: opRow.id });
      }
    }
    return jsonCallbackResponse({ ResultCode: 0, ResultDesc: 'Success' });
  }

  return jsonCallbackResponse({ ResultCode: 0, ResultDesc: 'Ignored unknown callback kind' });
});
