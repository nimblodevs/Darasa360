import type Stripe from 'npm:stripe@20.0.0';
import {
  createServiceClient,
  createStripeClient,
  extractConnectReadiness,
  stripeV2Request,
  type V2AccountResponse,
} from '../_shared/stripe.ts';

function mapSubscriptionStatus(stripeStatus: string): string {
  switch (stripeStatus) {
    case 'trialing':
      return 'TRIALING';
    case 'active':
      return 'ACTIVE';
    case 'past_due':
      return 'PAST_DUE';
    case 'canceled':
      return 'CANCELED';
    case 'unpaid':
      return 'UNPAID';
    default:
      return 'INCOMPLETE';
  }
}

async function fulfillCheckoutSession(
  stripe: Stripe,
  service: ReturnType<typeof createServiceClient>,
  session: Stripe.Checkout.Session
) {
  if (session.payment_status === 'unpaid') {
    if (session.client_reference_id) {
      await service
        .from('stripe_payment_orders')
        .update({ status: 'PROCESSING', stripe_checkout_session_id: session.id })
        .eq('id', session.client_reference_id);
    }
    return;
  }

  const orderId = session.metadata?.payment_order_id ?? session.client_reference_id ?? '';
  if (!orderId) return;

  const { data: order } = await service
    .from('stripe_payment_orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();

  if (!order) return;

  const paymentIntentId: string | null =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id ?? null;
  let chargeId: string | null = null;
  let transferId: string | null = null;
  let receiptUrl: string | null = null;
  let paymentMethodType: string | null = null;

  if (paymentIntentId) {
    const pi = await stripe.paymentIntents.retrieve(paymentIntentId, {
      expand: ['latest_charge'],
    });
    const latestCharge = pi.latest_charge && typeof pi.latest_charge !== 'string' ? pi.latest_charge : null;
    chargeId = latestCharge?.id ?? null;
    receiptUrl = latestCharge?.receipt_url ?? null;
    transferId =
      typeof latestCharge?.transfer === 'string'
        ? latestCharge.transfer
        : latestCharge?.transfer?.id ?? null;
    paymentMethodType = latestCharge?.payment_method_details?.type ?? null;
  }

  await service
    .from('stripe_payment_orders')
    .update({
      stripe_checkout_session_id: session.id,
      stripe_payment_intent_id: paymentIntentId,
      stripe_charge_id: chargeId,
      stripe_transfer_id: transferId,
      receipt_url: receiptUrl,
      payment_method_type: paymentMethodType,
    })
    .eq('id', order.id);

  if (order.purpose === 'INVOICE') {
    await service.rpc('settle_stripe_invoice_payment', {
      p_payment_order_id: order.id,
      p_invoice_id: order.target_entity_id,
      p_amount_cents: order.gross_amount_cents,
      p_stripe_reference: paymentIntentId ?? session.id,
    });
  } else if (order.purpose === 'WALLET_TOPUP') {
    await service.rpc('credit_wallet_from_stripe', {
      p_payment_order_id: order.id,
      p_guardian_id: order.target_entity_id,
      p_amount_cents: order.gross_amount_cents,
      p_description: `Online wallet top-up (${paymentMethodType ?? 'stripe'})`,
    });
  } else if (order.purpose === 'LIBRARY_FINE') {
    await service.rpc('mark_library_fine_paid_by_stripe', {
      p_payment_order_id: order.id,
      p_loan_id: order.target_entity_id,
    });
  } else if (order.purpose === 'ACTIVITY_EVENT') {
    await service.rpc('mark_activity_fee_paid_by_stripe', {
      p_payment_order_id: order.id,
      p_participant_id: order.target_entity_id,
    });
  } else if (order.purpose === 'TENANT_SUBSCRIPTION') {
    const subscriptionId =
      typeof session.subscription === 'string'
        ? session.subscription
        : session.subscription?.id ?? null;
    await service
      .from('stripe_payment_orders')
      .update({ status: 'SUCCEEDED', fulfilled_at: new Date().toISOString() })
      .eq('id', order.id);

    if (subscriptionId) {
      const sub = await stripe.subscriptions.retrieve(subscriptionId);
      const item = sub.items.data[0];
      await service.from('tenant_subscriptions').upsert(
        {
          tenant_id: order.tenant_id,
          tier: String(order.metadata?.tier ?? 'CAMPUS_CORE'),
          billing_interval: String(order.metadata?.billing_interval ?? 'month'),
          status: mapSubscriptionStatus(sub.status),
          stripe_customer_account_id:
            (sub as unknown as { customer_account?: string }).customer_account ?? null,
          stripe_subscription_id: sub.id,
          stripe_price_id: item?.price?.id ?? null,
          current_period_start: item?.current_period_start
            ? new Date(item.current_period_start * 1000).toISOString()
            : null,
          current_period_end: item?.current_period_end
            ? new Date(item.current_period_end * 1000).toISOString()
            : null,
          cancel_at_period_end: Boolean(sub.cancel_at_period_end),
        },
        { onConflict: 'tenant_id' }
      );
      await service.from('tenants').update({ status: 'ACTIVE' }).eq('id', order.tenant_id);
    }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')?.trim();
  const signature = req.headers.get('stripe-signature');
  if (!webhookSecret || !signature) {
    return new Response('Missing Stripe webhook configuration or signature header.', { status: 400 });
  }

  const stripe = createStripeClient();
  const service = createServiceClient();
  const rawBody = await req.text();

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid Stripe webhook signature.';
    return new Response(`Webhook signature verification failed: ${msg}`, { status: 400 });
  }

  const { error: dedupeErr } = await service.from('stripe_webhook_events').insert({
    stripe_event_id: event.id,
    event_type: event.type,
    status: 'PROCESSED',
    payload_summary: { livemode: event.livemode, created: event.created },
  });

  if (dedupeErr) {
    if (dedupeErr.code === '23505') {
      return new Response(JSON.stringify({ received: true, duplicate: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(`Webhook dedupe error: ${dedupeErr.message}`, { status: 500 });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        await fulfillCheckoutSession(stripe, service, event.data.object as Stripe.Checkout.Session);
        break;
      }

      case 'checkout.session.async_payment_failed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const orderId = session.metadata?.payment_order_id ?? session.client_reference_id;
        if (orderId) {
          await service
            .from('stripe_payment_orders')
            .update({ status: 'FAILED', failure_reason: 'Asynchronous payment failed.' })
            .eq('id', orderId);
        }
        break;
      }

      case 'charge.dispute.created': {
        const dispute = event.data.object as Stripe.Dispute;
        const chargeId =
          typeof dispute.charge === 'string' ? dispute.charge : dispute.charge?.id ?? '';
        if (chargeId) {
          const charge = await stripe.charges.retrieve(chargeId);
          const transferId =
            typeof charge.transfer === 'string' ? charge.transfer : charge.transfer?.id ?? null;
          if (transferId) {
            await stripe.transfers.createReversal(transferId, {
              amount: dispute.amount,
              metadata: { dispute_id: dispute.id, reason: dispute.reason },
            });
          }

          const piId =
            typeof dispute.payment_intent === 'string'
              ? dispute.payment_intent
              : dispute.payment_intent?.id ?? null;
          if (piId) {
            const { data: ord } = await service
              .from('stripe_payment_orders')
              .update({
                status: 'DISPUTED',
                failure_reason: `Disputed: ${dispute.reason}`,
              })
              .eq('stripe_payment_intent_id', piId)
              .select('tenant_id, branch_id, id')
              .maybeSingle();

            if (ord) {
              await service.from('audit_logs').insert({
                tenant_id: ord.tenant_id,
                branch_id: ord.branch_id,
                action: 'STRIPE_DISPUTE_REVERSAL',
                entity_type: 'StripePaymentOrder',
                entity_id: ord.id,
                new_values: { dispute_id: dispute.id, transfer_reversed: Boolean(transferId) },
              });
            }
          }
        }
        break;
      }

      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge;
        const piId =
          typeof charge.payment_intent === 'string'
            ? charge.payment_intent
            : charge.payment_intent?.id ?? null;
        if (piId) {
          await service
            .from('stripe_payment_orders')
            .update({ status: 'REFUNDED' })
            .eq('stripe_payment_intent_id', piId);
        }
        break;
      }

      case 'radar.early_fraud_warning.created': {
        const warning = event.data.object as Stripe.Radar.EarlyFraudWarning;
        const piId =
          typeof warning.payment_intent === 'string'
            ? warning.payment_intent
            : warning.payment_intent?.id ?? null;
        if (piId) {
          const { data: ord } = await service
            .from('stripe_payment_orders')
            .select('tenant_id, branch_id, id')
            .eq('stripe_payment_intent_id', piId)
            .maybeSingle();
          if (ord) {
            await service.from('audit_logs').insert({
              tenant_id: ord.tenant_id,
              branch_id: ord.branch_id,
              action: 'STRIPE_RADAR_FRAUD_WARNING',
              entity_type: 'StripePaymentOrder',
              entity_id: ord.id,
              new_values: { fraud_type: warning.fraud_type, actionable: warning.actionable },
            });
          }
        }
        break;
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        const tenantId = sub.metadata?.tenant_id;
        if (tenantId) {
          const item = sub.items.data[0];
          const mappedStatus = mapSubscriptionStatus(sub.status);
          await service.from('tenant_subscriptions').upsert(
            {
              tenant_id: tenantId,
              tier: String(sub.metadata?.tier ?? 'CAMPUS_CORE'),
              billing_interval: String(sub.metadata?.billing_interval ?? 'month'),
              status: mappedStatus,
              stripe_customer_account_id:
                (sub as unknown as { customer_account?: string }).customer_account ?? null,
              stripe_subscription_id: sub.id,
              stripe_price_id: item?.price?.id ?? null,
              current_period_start: item?.current_period_start
                ? new Date(item.current_period_start * 1000).toISOString()
                : null,
              current_period_end: item?.current_period_end
                ? new Date(item.current_period_end * 1000).toISOString()
                : null,
              cancel_at_period_end: Boolean(sub.cancel_at_period_end),
            },
            { onConflict: 'tenant_id' }
          );
          if (mappedStatus === 'ACTIVE') {
            await service.from('tenants').update({ status: 'ACTIVE' }).eq('id', tenantId);
          } else if (mappedStatus === 'CANCELED' || mappedStatus === 'UNPAID') {
            await service.from('tenants').update({ status: 'SUSPENDED' }).eq('id', tenantId);
          }
        }
        break;
      }

      case 'invoice.payment_failed': {
        const inv = event.data.object as Stripe.Invoice;
        const subId =
          typeof inv.parent?.subscription_details?.subscription === 'string'
            ? inv.parent.subscription_details.subscription
            : null;
        if (subId) {
          await service
            .from('tenant_subscriptions')
            .update({ status: 'PAST_DUE' })
            .eq('stripe_subscription_id', subId);
        }
        break;
      }

      default: {
        // Handle Accounts v2 capability/requirement thin/snapshot events when emitted
        if (event.type.startsWith('v2.core.account')) {
          const acctRef = (event as unknown as { related_object?: { id?: string } }).related_object?.id;
          if (acctRef) {
            const v2Acct = await stripeV2Request<V2AccountResponse>(
              `/v2/core/accounts/${acctRef}?include=configuration.recipient&include=requirements`
            );
            const readiness = extractConnectReadiness(v2Acct);
            await service
              .from('stripe_connected_accounts')
              .update({
                onboarding_status: readiness.onboardingStatus,
                transfers_capability_status: readiness.transfersStatus,
                requirements_status: readiness.requirementsStatus,
                payouts_enabled: readiness.isActive,
                details_submitted: readiness.isActive,
                last_synced_at: new Date().toISOString(),
              })
              .eq('stripe_account_id', acctRef);
          }
        }
        break;
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Webhook processing failed.';
    await service
      .from('stripe_webhook_events')
      .update({ status: 'FAILED', error_message: msg })
      .eq('stripe_event_id', event.id);
    return new Response(msg, { status: 500 });
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
