import { createServiceClient, verifyJengaCallbackRequest } from '../_shared/jenga.ts';

interface JengaCallbackPayload {
  status?: boolean;
  code?: number;
  message?: string;
  transactionReference?: string;
  reference?: string;
  telcoReference?: string;
  mobileNumber?: string;
  currency?: string;
  requestAmount?: number | string;
  debitedAmount?: number | string;
  amount?: number | string;
  charge?: number | string;
  telco?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  if (!verifyJengaCallbackRequest(req)) {
    return new Response('Unauthorized Jenga callback signature or token.', { status: 401 });
  }

  let payload: JengaCallbackPayload;
  try {
    payload = (await req.json()) as JengaCallbackPayload;
  } catch {
    return new Response('Invalid JSON callback payload.', { status: 400 });
  }

  const paymentRef = String(payload.transactionReference ?? payload.reference ?? '')
    .trim()
    .toUpperCase();
  if (!paymentRef) {
    return new Response('Missing transactionReference in Jenga callback.', { status: 400 });
  }

  const service = createServiceClient();
  const { data: paymentRequest, error: fetchErr } = await service
    .from('jenga_payment_requests')
    .select('*')
    .eq('payment_ref', paymentRef)
    .maybeSingle();

  if (fetchErr || !paymentRequest) {
    return new Response('Jenga payment request not found.', { status: 404 });
  }

  if (paymentRequest.status === 'SUCCEEDED') {
    return new Response(JSON.stringify({ received: true, duplicate: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const callbackCode = Number(payload.code);
  const callbackStatus = Boolean(payload.status);
  const telcoReference = String(payload.telcoReference ?? '').trim() || null;
  const debitedNum = Number(payload.debitedAmount ?? payload.requestAmount ?? payload.amount ?? 0);
  const chargeNum = Number(payload.charge ?? 0);
  const callbackCurrency = String(payload.currency ?? paymentRequest.currency).toUpperCase();

  if (callbackStatus && callbackCode === 3) {
    if (callbackCurrency !== String(paymentRequest.currency).toUpperCase()) {
      await service
        .from('jenga_payment_requests')
        .update({
          status: 'FAILED',
          failure_reason: `Currency mismatch in callback (${callbackCurrency}).`,
        })
        .eq('id', paymentRequest.id);
      return new Response('Callback currency mismatch.', { status: 400 });
    }

    if (Number.isFinite(debitedNum) && debitedNum > 0) {
      const debitedCents = Math.round(debitedNum * 100);
      if (debitedCents < Number(paymentRequest.amount_cents)) {
        await service
          .from('jenga_payment_requests')
          .update({
            status: 'FAILED',
            failure_reason: 'Debited M-Pesa amount was lower than expected.',
          })
          .eq('id', paymentRequest.id);
        return new Response('Callback amount mismatch.', { status: 400 });
      }
    }

    await service
      .from('jenga_payment_requests')
      .update({
        telco_reference: telcoReference,
        debited_amount: Number.isFinite(debitedNum) && debitedNum > 0 ? debitedNum : null,
        charge_amount: Number.isFinite(chargeNum) && chargeNum >= 0 ? chargeNum : null,
      })
      .eq('id', paymentRequest.id);

    const refForLedger = telcoReference ?? paymentRequest.payment_ref;

    if (paymentRequest.purpose === 'INVOICE') {
      await service.rpc('settle_jenga_invoice_payment', {
        p_payment_request_id: paymentRequest.id,
        p_invoice_id: paymentRequest.target_entity_id,
        p_amount_cents: paymentRequest.amount_cents,
        p_telco_reference: refForLedger,
      });
    } else if (paymentRequest.purpose === 'WALLET_TOPUP') {
      await service.rpc('credit_wallet_from_jenga', {
        p_payment_request_id: paymentRequest.id,
        p_guardian_id: paymentRequest.target_entity_id,
        p_amount_cents: paymentRequest.amount_cents,
        p_description: `M-Pesa ${paymentRequest.telco} wallet top-up (${refForLedger})`,
      });
    } else if (paymentRequest.purpose === 'LIBRARY_FINE') {
      await service.rpc('mark_library_fine_paid_by_jenga', {
        p_payment_request_id: paymentRequest.id,
        p_loan_id: paymentRequest.target_entity_id,
      });
    } else if (paymentRequest.purpose === 'ACTIVITY_EVENT') {
      await service.rpc('mark_activity_fee_paid_by_jenga', {
        p_payment_request_id: paymentRequest.id,
        p_participant_id: paymentRequest.target_entity_id,
      });
    }
  } else {
    const nextStatus = callbackCode === 5 || callbackCode === 6 ? 'CANCELED' : 'FAILED';
    await service
      .from('jenga_payment_requests')
      .update({
        status: nextStatus,
        telco_reference: telcoReference,
        failure_reason:
          payload.message ||
          (nextStatus === 'CANCELED'
            ? 'M-Pesa prompt was cancelled on the customer handset.'
            : 'M-Pesa STK/USSD transaction failed.'),
      })
      .eq('id', paymentRequest.id);
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
