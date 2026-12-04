import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckoutElementsProvider,
  ExpressCheckoutElement,
  PaymentElement,
  useCheckoutElements,
} from '@stripe/react-stripe-js/checkout';
import type { StripeExpressCheckoutElementConfirmEvent } from '@stripe/stripe-js';
import {
  CheckCircle2,
  CreditCard,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  confirmMockDarajaStk,
  confirmMockJengaPayment,
  confirmMockStripePaymentOrder,
  createStripeCheckoutSession,
  fetchDarajaStkStatus,
  fetchJengaPaymentStatus,
  fetchStripePaymentOrderStatus,
  initiateDarajaStkPush,
  initiateJengaStkPush,
  queryDarajaStkStatus,
} from '@/lib/api';
import { formatCurrency } from '@/lib/format';
import { getStripeAppearance, getStripePromise, hasLiveStripeConfig } from '@/lib/stripe';
import { useUiStore } from '@/stores/useUiStore';
import type {
  BillingInterval,
  DarajaPaymentPurpose,
  DarajaStkPushResponse,
  DarajaStkRequest,
  JengaPaymentPurpose,
  JengaPaymentRequest,
  JengaPushType,
  JengaStkPushResponse,
  JengaTelco,
  StripeCheckoutSessionResponse,
  StripePaymentOrder,
  StripePaymentPurpose,
  SubscriptionTier,
} from '@/types/types';

export interface StripeCheckoutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantId: string;
  purpose: StripePaymentPurpose;
  title: string;
  description?: string;
  email?: string;
  phone?: string;
  invoiceId?: string;
  amountCents?: number;
  guardianId?: string;
  participantId?: string;
  loanId?: string;
  tier?: SubscriptionTier;
  billingInterval?: BillingInterval;
  onSuccess?: (order: StripePaymentOrder) => void;
}

function toOrderSnapshotFromJenga(req: JengaPaymentRequest): StripePaymentOrder {
  return {
    id: req.id,
    tenant_id: req.tenant_id,
    branch_id: req.branch_id,
    actor_user_id: req.actor_user_id,
    guardian_id: req.guardian_id,
    student_id: req.student_id,
    purpose: req.purpose,
    target_entity_id: req.target_entity_id,
    currency: req.currency,
    gross_amount_cents: req.amount_cents,
    application_fee_cents: 0,
    status: req.status === 'SUCCEEDED' ? 'SUCCEEDED' : 'PENDING',
    stripe_checkout_session_id: null,
    stripe_payment_intent_id: req.telco_reference ?? req.payment_ref,
    stripe_charge_id: null,
    stripe_transfer_id: null,
    payment_method_type: 'mpesa',
    receipt_url: null,
    failure_reason: req.failure_reason,
    idempotency_key: req.idempotency_key,
    metadata: req.metadata,
    fulfilled_at: req.fulfilled_at,
    created_at: req.created_at,
    updated_at: req.updated_at,
  };
}

function toOrderSnapshotFromDaraja(req: DarajaStkRequest): StripePaymentOrder {
  return {
    id: req.id,
    tenant_id: req.tenant_id,
    branch_id: req.branch_id,
    actor_user_id: req.actor_user_id,
    guardian_id: req.guardian_id,
    student_id: req.student_id,
    purpose: req.purpose,
    target_entity_id: req.target_entity_id,
    currency: req.currency,
    gross_amount_cents: req.amount_cents,
    application_fee_cents: 0,
    status: req.status === 'SUCCEEDED' ? 'SUCCEEDED' : 'PENDING',
    stripe_checkout_session_id: null,
    stripe_payment_intent_id: req.mpesa_receipt_number ?? req.checkout_request_id ?? req.account_reference,
    stripe_charge_id: null,
    stripe_transfer_id: null,
    payment_method_type: 'mpesa_daraja',
    receipt_url: null,
    failure_reason: req.result_desc,
    idempotency_key: req.idempotency_key,
    metadata: req.metadata,
    fulfilled_at: req.fulfilled_at,
    created_at: req.created_at,
    updated_at: req.updated_at,
  };
}

function LiveStripeCheckoutForm({
  order,
  email,
  onConfirmed,
}: {
  order: StripePaymentOrder;
  email?: string;
  onConfirmed: (order: StripePaymentOrder) => void;
}) {
  const checkoutState = useCheckoutElements();
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const pollUntilSettled = useCallback(async () => {
    setVerifying(true);
    for (let attempt = 0; attempt < 15; attempt += 1) {
      const latest = await fetchStripePaymentOrderStatus(order.id);
      if (latest.status === 'SUCCEEDED') {
        setVerifying(false);
        onConfirmed(latest);
        return;
      }
      if (latest.status === 'FAILED' || latest.status === 'CANCELED') {
        setVerifying(false);
        setErrorMessage(latest.failure_reason || 'Payment did not settle. Please try another method.');
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }
    setVerifying(false);
    const latest = await fetchStripePaymentOrderStatus(order.id);
    onConfirmed(latest);
  }, [onConfirmed, order.id]);

  const handleExpressConfirm = useCallback(
    async (event: StripeExpressCheckoutElementConfirmEvent) => {
      if (checkoutState.type !== 'success') return;
      setSubmitting(true);
      setErrorMessage(null);
      const result = await checkoutState.checkout.confirm({
        redirect: 'if_required',
        expressCheckoutConfirmEvent: event,
        ...(email ? { email } : {}),
      });
      setSubmitting(false);
      if (result.type === 'error') {
        setErrorMessage(result.error.message);
        return;
      }
      await pollUntilSettled();
    },
    [checkoutState, email, pollUntilSettled]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkoutState.type !== 'success' || submitting || verifying) return;
    setSubmitting(true);
    setErrorMessage(null);
    const result = await checkoutState.checkout.confirm({
      redirect: 'if_required',
      ...(email ? { email } : {}),
    });
    setSubmitting(false);
    if (result.type === 'error') {
      setErrorMessage(result.error.message);
      return;
    }
    await pollUntilSettled();
  };

  if (checkoutState.type === 'loading') {
    return (
      <div className="space-y-3 py-2" aria-busy="true">
        <Skeleton className="h-11 w-full rounded-lg" />
        <Skeleton className="h-36 w-full rounded-lg" />
      </div>
    );
  }

  if (checkoutState.type === 'error') {
    return (
      <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
        {checkoutState.error.message}
      </div>
    );
  }

  if (verifying) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-muted/20 p-6 text-center">
        <RefreshCw className="h-5 w-5 animate-spin text-primary" />
        <p className="text-sm font-medium text-foreground">Confirming webhook settlement…</p>
        <p className="text-xs text-muted-foreground">
          Updating Darasa360° ledger and issuing your receipt.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <ExpressCheckoutElement onConfirm={handleExpressConfirm} />
      </div>
      <div className="rounded-lg border border-border bg-background p-3">
        <PaymentElement options={{ layout: 'tabs' }} />
      </div>

      {errorMessage ? (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
          {errorMessage}
        </div>
      ) : null}

      <Button type="submit" className="w-full" disabled={submitting}>
        <Lock className="h-4 w-4" />
        {submitting
          ? 'Processing payment…'
          : `Pay ${formatCurrency(order.gross_amount_cents / 100, order.currency)}`}
      </Button>
    </form>
  );
}

export function StripeCheckoutDialog({
  open,
  onOpenChange,
  tenantId,
  purpose,
  title,
  description,
  email,
  phone,
  invoiceId,
  amountCents,
  guardianId,
  participantId,
  loanId,
  tier,
  billingInterval,
  onSuccess,
}: StripeCheckoutDialogProps) {
  const theme = useUiStore((s) => s.theme);
  const isDark = theme === 'dark';
  const supportsJenga = purpose !== 'TENANT_SUBSCRIPTION';

  const [rail, setRail] = useState<'stripe' | 'jenga' | 'daraja'>('stripe');
  const [session, setSession] = useState<StripeCheckoutSessionResponse | null>(null);
  const [settledOrder, setSettledOrder] = useState<StripePaymentOrder | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [mockMethod, setMockMethod] = useState<'link' | 'card'>('link');
  const [mockSubmitting, setMockSubmitting] = useState(false);
  const idempotencyRef = useRef<string>('');

  // Jenga M-Pesa STK / USSD state
  const [mobileNumber, setMobileNumber] = useState(phone ?? '');
  const [telco, setTelco] = useState<JengaTelco>('Safaricom');
  const [pushType, setPushType] = useState<JengaPushType>('STK');
  const [jengaResponse, setJengaResponse] = useState<JengaStkPushResponse | null>(null);
  const [jengaSettled, setJengaSettled] = useState<JengaPaymentRequest | null>(null);
  const [jengaSubmitting, setJengaSubmitting] = useState(false);
  const [jengaError, setJengaError] = useState<string | null>(null);
  const jengaIdempotencyRef = useRef<string>('');

  // Safaricom Daraja STK Push state
  const [darajaPhone, setDarajaPhone] = useState(phone ?? '');
  const [darajaResponse, setDarajaResponse] = useState<DarajaStkPushResponse | null>(null);
  const [darajaSettled, setDarajaSettled] = useState<DarajaStkRequest | null>(null);
  const [darajaSubmitting, setDarajaSubmitting] = useState(false);
  const [darajaError, setDarajaError] = useState<string | null>(null);
  const darajaIdempotencyRef = useRef<string>('');

  const initializeSession = useCallback(async () => {
    if (!open || !tenantId || rail !== 'stripe') return;
    if (!idempotencyRef.current) {
      idempotencyRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }

    setLoadingSession(true);
    setSessionError(null);
    setSettledOrder(null);
    try {
      const created = await createStripeCheckoutSession({
        purpose,
        tenantId,
        invoiceId,
        amountCents,
        guardianId,
        participantId,
        loanId,
        tier,
        billingInterval,
        idempotencyKey: idempotencyRef.current,
        returnUrl:
          typeof window !== 'undefined'
            ? `${window.location.origin}${window.location.pathname}?stripe=return`
            : undefined,
      });
      setSession(created);
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Unable to start Stripe checkout.');
    } finally {
      setLoadingSession(false);
    }
  }, [
    amountCents,
    billingInterval,
    guardianId,
    invoiceId,
    loanId,
    open,
    participantId,
    purpose,
    rail,
    tenantId,
    tier,
  ]);

  useEffect(() => {
    if (open) {
      void initializeSession();
    } else {
      idempotencyRef.current = '';
      jengaIdempotencyRef.current = '';
      darajaIdempotencyRef.current = '';
      setRail('stripe');
      setSession(null);
      setSettledOrder(null);
      setSessionError(null);
      setMockSubmitting(false);
      setJengaResponse(null);
      setJengaSettled(null);
      setJengaError(null);
      setJengaSubmitting(false);
      setMobileNumber(phone ?? '');
      setDarajaResponse(null);
      setDarajaSettled(null);
      setDarajaError(null);
      setDarajaSubmitting(false);
      setDarajaPhone(phone ?? '');
    }
  }, [open, initializeSession, phone]);

  const stripePromise = useMemo(() => (hasLiveStripeConfig() ? getStripePromise() : null), []);

  const handleFulfilled = useCallback(
    (order: StripePaymentOrder) => {
      setSettledOrder(order);
      toast.success('Payment confirmed and ledger updated.');
      onSuccess?.(order);
    },
    [onSuccess]
  );

  const handleJengaSettled = useCallback(
    (reqRow: JengaPaymentRequest) => {
      setJengaSettled(reqRow);
      toast.success('M-Pesa payment confirmed and ledger updated.');
      onSuccess?.(toOrderSnapshotFromJenga(reqRow));
    },
    [onSuccess]
  );

  const handleDarajaSettled = useCallback(
    (reqRow: DarajaStkRequest) => {
      setDarajaSettled(reqRow);
      toast.success('Safaricom M-Pesa payment confirmed and ledger updated.');
      onSuccess?.(toOrderSnapshotFromDaraja(reqRow));
    },
    [onSuccess]
  );

  useEffect(() => {
    const activeReq = jengaResponse?.paymentRequest;
    if (
      !open ||
      rail !== 'jenga' ||
      !activeReq ||
      jengaResponse?.mockMode ||
      jengaSettled ||
      activeReq.status === 'FAILED' ||
      activeReq.status === 'CANCELED'
    ) {
      return;
    }

    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const latest = await fetchJengaPaymentStatus(activeReq.id);
        if (cancelled) return;
        setJengaResponse((prev) => (prev ? { ...prev, paymentRequest: latest } : prev));
        if (latest.status === 'SUCCEEDED') {
          clearInterval(interval);
          handleJengaSettled(latest);
        } else if (latest.status === 'FAILED' || latest.status === 'CANCELED') {
          clearInterval(interval);
          setJengaError(latest.failure_reason || 'M-Pesa transaction did not complete.');
        }
      } catch {
        // Ignore transient poll errors; next interval retries
      }
    }, 2500);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [handleJengaSettled, jengaResponse, jengaSettled, open, rail]);

  useEffect(() => {
    const activeReq = darajaResponse?.stkRequest;
    if (
      !open ||
      rail !== 'daraja' ||
      !activeReq ||
      darajaResponse?.mockMode ||
      darajaSettled ||
      activeReq.status === 'FAILED' ||
      activeReq.status === 'CANCELED'
    ) {
      return;
    }

    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const latest = await fetchDarajaStkStatus(activeReq.id);
        if (cancelled) return;
        setDarajaResponse((prev) => (prev ? { ...prev, stkRequest: latest } : prev));
        if (latest.status === 'SUCCEEDED') {
          clearInterval(interval);
          handleDarajaSettled(latest);
        } else if (latest.status === 'FAILED' || latest.status === 'CANCELED') {
          clearInterval(interval);
          setDarajaError(latest.result_desc || 'Safaricom M-Pesa transaction did not complete.');
        }
      } catch {
        // Retry next interval
      }
    }, 2500);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [darajaResponse, darajaSettled, handleDarajaSettled, open, rail]);

  const handleMockConfirm = async () => {
    if (!session || mockSubmitting) return;
    setMockSubmitting(true);
    try {
      const fulfilled = await confirmMockStripePaymentOrder(session.paymentOrder.id, mockMethod);
      handleFulfilled(fulfilled);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to confirm payment.');
    } finally {
      setMockSubmitting(false);
    }
  };

  const handleInitiateJenga = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportsJenga || jengaSubmitting) return;
    if (!jengaIdempotencyRef.current) {
      jengaIdempotencyRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    setJengaSubmitting(true);
    setJengaError(null);
    try {
      const res = await initiateJengaStkPush({
        purpose: purpose as JengaPaymentPurpose,
        tenantId,
        mobileNumber: mobileNumber.trim(),
        telco,
        pushType,
        invoiceId,
        amountCents,
        guardianId,
        participantId,
        loanId,
        idempotencyKey: jengaIdempotencyRef.current,
      });
      setJengaResponse(res);
      toast.success('M-Pesa STK prompt sent to your phone.');
    } catch (err) {
      setJengaError(err instanceof Error ? err.message : 'Unable to send M-Pesa STK push.');
    } finally {
      setJengaSubmitting(false);
    }
  };

  const handleMockJengaConfirm = async (outcome: 'SUCCEEDED' | 'CANCELED') => {
    if (!jengaResponse || jengaSubmitting) return;
    setJengaSubmitting(true);
    try {
      const updated = await confirmMockJengaPayment(jengaResponse.paymentRequest.id, outcome);
      if (updated.status === 'SUCCEEDED') {
        handleJengaSettled(updated);
      } else {
        setJengaResponse((prev) => (prev ? { ...prev, paymentRequest: updated } : prev));
        setJengaError(updated.failure_reason || 'M-Pesa prompt was cancelled.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to complete M-Pesa confirmation.');
    } finally {
      setJengaSubmitting(false);
    }
  };

  const handleRefreshJengaStatus = async () => {
    if (!jengaResponse) return;
    setJengaSubmitting(true);
    try {
      const latest = await fetchJengaPaymentStatus(jengaResponse.paymentRequest.id);
      setJengaResponse((prev) => (prev ? { ...prev, paymentRequest: latest } : prev));
      if (latest.status === 'SUCCEEDED') {
        handleJengaSettled(latest);
      } else if (latest.status === 'FAILED' || latest.status === 'CANCELED') {
        setJengaError(latest.failure_reason || 'M-Pesa payment did not complete.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to refresh M-Pesa status.');
    } finally {
      setJengaSubmitting(false);
    }
  };

  const handleInitiateDaraja = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportsJenga || darajaSubmitting) return;
    if (!darajaIdempotencyRef.current) {
      darajaIdempotencyRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    setDarajaSubmitting(true);
    setDarajaError(null);
    try {
      const res = await initiateDarajaStkPush({
        purpose: purpose as DarajaPaymentPurpose,
        tenantId,
        phoneNumber: darajaPhone.trim(),
        invoiceId,
        amountCents,
        guardianId,
        participantId,
        loanId,
        idempotencyKey: darajaIdempotencyRef.current,
      });
      setDarajaResponse(res);
      toast.success('Safaricom STK prompt sent to your phone.');
    } catch (err) {
      setDarajaError(err instanceof Error ? err.message : 'Unable to initiate Safaricom STK push.');
    } finally {
      setDarajaSubmitting(false);
    }
  };

  const handleMockDarajaConfirm = async (outcome: 'SUCCEEDED' | 'CANCELED') => {
    if (!darajaResponse || darajaSubmitting) return;
    setDarajaSubmitting(true);
    try {
      const updated = await confirmMockDarajaStk(darajaResponse.stkRequest.id, outcome);
      if (updated.status === 'SUCCEEDED') {
        handleDarajaSettled(updated);
      } else {
        setDarajaResponse((prev) => (prev ? { ...prev, stkRequest: updated } : prev));
        setDarajaError(updated.result_desc || 'Safaricom M-Pesa prompt was cancelled.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to complete Safaricom confirmation.');
    } finally {
      setDarajaSubmitting(false);
    }
  };

  const handleQueryDarajaStk = async () => {
    if (!darajaResponse || darajaSubmitting) return;
    setDarajaSubmitting(true);
    try {
      const res = await queryDarajaStkStatus({ stkRequestId: darajaResponse.stkRequest.id });
      setDarajaResponse((prev) => (prev ? { ...prev, stkRequest: res.stkRequest } : prev));
      if (res.stkRequest.status === 'SUCCEEDED') {
        handleDarajaSettled(res.stkRequest);
      } else if (res.stkRequest.status === 'FAILED' || res.stkRequest.status === 'CANCELED') {
        setDarajaError(res.stkRequest.result_desc || 'Safaricom M-Pesa transaction did not complete.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to query Daraja STK status.');
    } finally {
      setDarajaSubmitting(false);
    }
  };

  const activeOrder = settledOrder ?? session?.paymentOrder ?? null;
  const activeJenga = jengaSettled ?? jengaResponse?.paymentRequest ?? null;
  const activeDaraja = darajaSettled ?? darajaResponse?.stkRequest ?? null;
  const amountMajor =
    rail === 'daraja' && activeDaraja
      ? activeDaraja.amount_cents / 100
      : rail === 'jenga' && activeJenga
        ? activeJenga.amount_cents / 100
        : activeOrder
          ? activeOrder.gross_amount_cents / 100
          : (amountCents ?? 0) / 100;
  const currency =
    rail === 'daraja' && activeDaraja
      ? activeDaraja.currency
      : rail === 'jenga' && activeJenga
        ? activeJenga.currency
        : activeOrder?.currency ?? (purpose === 'TENANT_SUBSCRIPTION' ? 'USD' : 'KES');
  const displayRef =
    rail === 'daraja' && activeDaraja
      ? activeDaraja.account_reference
      : rail === 'jenga' && activeJenga
        ? activeJenga.payment_ref
        : activeOrder
          ? activeOrder.id.slice(0, 8).toUpperCase()
          : null;
  const useLiveStripe = Boolean(
    stripePromise && session?.clientSecret && !session.mockMode && hasLiveStripeConfig()
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="h-5 w-5 text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription>
            {description ??
              (supportsJenga
                ? 'Pay using Card & Link, Jenga M-Pesa STK/USSD push, or Safaricom Daraja STK Express.'
                : 'Complete your payment securely using Link one-click checkout or card.')}
          </DialogDescription>
        </DialogHeader>

        {supportsJenga && !settledOrder && !jengaSettled && !darajaSettled ? (
          <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-border bg-muted/20 p-1">
            <button
              type="button"
              onClick={() => setRail('stripe')}
              className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium transition-colors ${
                rail === 'stripe'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <CreditCard className="h-3.5 w-3.5" />
              Card &amp; Link
            </button>
            <button
              type="button"
              onClick={() => setRail('jenga')}
              className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium transition-colors ${
                rail === 'jenga'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              M-Pesa (Jenga STK)
            </button>
            <button
              type="button"
              onClick={() => setRail('daraja')}
              className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium transition-colors ${
                rail === 'daraja'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              Safaricom (Daraja)
            </button>
          </div>
        ) : null}

        {amountMajor > 0 ? (
          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/25 px-4 py-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Total due</p>
              <p className="tabular mt-0.5 text-lg font-semibold text-foreground">
                {formatCurrency(amountMajor, currency)}
              </p>
            </div>
            {displayRef ? (
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Order reference</p>
                <p className="mt-0.5 font-mono text-xs text-foreground">{displayRef}</p>
              </div>
            ) : null}
          </div>
        ) : null}

        {rail === 'daraja' && supportsJenga ? (
          darajaSettled ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-5 text-center">
                <CheckCircle2 className="h-9 w-9 text-primary" />
                <p className="text-base font-semibold text-foreground">Safaricom M-Pesa settled</p>
                <p className="text-xs text-muted-foreground">
                  {darajaSettled.phone_number} · Receipt{' '}
                  <span className="font-mono">
                    {darajaSettled.mpesa_receipt_number ?? darajaSettled.checkout_request_id}
                  </span>
                </p>
              </div>
              <DialogFooter>
                <Button className="w-full" onClick={() => onOpenChange(false)}>
                  Done
                </Button>
              </DialogFooter>
            </div>
          ) : darajaResponse && !darajaError ? (
            <div className="space-y-4">
              <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <Smartphone className="h-4 w-4 text-primary" />
                  Safaricom STK sent to {darajaResponse.stkRequest.phone_number}
                </div>
                <p className="text-xs text-muted-foreground">
                  {darajaResponse.gatewayMessage ??
                    'Check your Safaricom M-Pesa prompt and enter your PIN to confirm.'}
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    Paybill:{' '}
                    <span className="font-mono text-foreground">{darajaResponse.stkRequest.shortcode}</span>
                  </span>
                  <span>
                    Account Ref:{' '}
                    <span className="font-mono text-foreground">{darajaResponse.stkRequest.account_reference}</span>
                  </span>
                </div>
              </div>

              {darajaResponse.mockMode ? (
                <div className="space-y-2">
                  <Button
                    type="button"
                    className="w-full"
                    disabled={darajaSubmitting}
                    onClick={() => void handleMockDarajaConfirm('SUCCEEDED')}
                  >
                    <Lock className="h-4 w-4" />
                    {darajaSubmitting
                      ? 'Confirming M-Pesa PIN…'
                      : `Simulate Safaricom PIN Confirm (${formatCurrency(amountMajor, currency)})`}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={darajaSubmitting}
                    onClick={() => void handleQueryDarajaStk()}
                  >
                    <RefreshCw className={`h-4 w-4 ${darajaSubmitting ? 'animate-spin' : ''}`} />
                    Query Daraja STK Status
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    disabled={darajaSubmitting}
                    onClick={() => void handleMockDarajaConfirm('CANCELED')}
                  >
                    Cancel prompt
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={darajaSubmitting}
                  onClick={() => void handleQueryDarajaStk()}
                >
                  <RefreshCw className={`h-4 w-4 ${darajaSubmitting ? 'animate-spin' : ''}`} />
                  Query Daraja STK Status
                </Button>
              )}
            </div>
          ) : (
            <form onSubmit={handleInitiateDaraja} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="daraja-phone-number">Safaricom M-Pesa number</Label>
                <Input
                  id="daraja-phone-number"
                  type="tel"
                  value={darajaPhone}
                  onChange={(e) => setDarajaPhone(e.target.value)}
                  placeholder="0712345678 or 254712345678"
                  required
                />
              </div>

              {darajaError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive"
                >
                  {darajaError}
                </div>
              ) : null}

              <Button type="submit" className="w-full" disabled={darajaSubmitting}>
                <Smartphone className="h-4 w-4" />
                {darajaSubmitting ? 'Sending Safaricom STK…' : 'Send Safaricom STK Push'}
              </Button>
            </form>
          )
        ) : rail === 'jenga' && supportsJenga ? (
          jengaSettled ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-5 text-center">
                <CheckCircle2 className="h-9 w-9 text-primary" />
                <p className="text-base font-semibold text-foreground">M-Pesa payment settled</p>
                <p className="text-xs text-muted-foreground">
                  {jengaSettled.telco} ({jengaSettled.mobile_number}) · Receipt{' '}
                  <span className="font-mono">
                    {jengaSettled.telco_reference ?? jengaSettled.payment_ref}
                  </span>
                </p>
              </div>
              <DialogFooter>
                <Button className="w-full" onClick={() => onOpenChange(false)}>
                  Done
                </Button>
              </DialogFooter>
            </div>
          ) : jengaResponse && !jengaError ? (
            <div className="space-y-4">
              <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <Smartphone className="h-4 w-4 text-primary" />
                  Prompt sent to {jengaResponse.paymentRequest.mobile_number}
                </div>
                <p className="text-xs text-muted-foreground">
                  {jengaResponse.gatewayMessage ??
                    'Check your phone prompt and enter your M-Pesa PIN to confirm.'}
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    Ref: <span className="font-mono text-foreground">{jengaResponse.paymentRequest.payment_ref}</span>
                  </span>
                  <span>
                    Account:{' '}
                    <span className="font-mono text-foreground">
                      {jengaResponse.paymentRequest.merchant_account_number}
                    </span>
                  </span>
                </div>
              </div>

              {jengaResponse.mockMode ? (
                <div className="space-y-2">
                  <Button
                    type="button"
                    className="w-full"
                    disabled={jengaSubmitting}
                    onClick={() => void handleMockJengaConfirm('SUCCEEDED')}
                  >
                    <Lock className="h-4 w-4" />
                    {jengaSubmitting
                      ? 'Confirming M-Pesa PIN…'
                      : `Simulate M-Pesa PIN Confirm (${formatCurrency(amountMajor, currency)})`}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={jengaSubmitting}
                    onClick={() => void handleMockJengaConfirm('CANCELED')}
                  >
                    Cancel prompt
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={jengaSubmitting}
                  onClick={() => void handleRefreshJengaStatus()}
                >
                  <RefreshCw className={`h-4 w-4 ${jengaSubmitting ? 'animate-spin' : ''}`} />
                  Check M-Pesa payment status
                </Button>
              )}
            </div>
          ) : (
            <form onSubmit={handleInitiateJenga} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="jenga-mobile-number">M-Pesa mobile number</Label>
                <Input
                  id="jenga-mobile-number"
                  type="tel"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="0712345678 or 254712345678"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="jenga-telco">Network</Label>
                  <select
                    id="jenga-telco"
                    value={telco}
                    onChange={(e) => setTelco(e.target.value as JengaTelco)}
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="Safaricom">Safaricom</option>
                    <option value="Airtel">Airtel</option>
                    <option value="Equitel">Equitel</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="jenga-push-type">Push type</Label>
                  <select
                    id="jenga-push-type"
                    value={pushType}
                    onChange={(e) => setPushType(e.target.value as JengaPushType)}
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="STK">STK Push</option>
                    <option value="USSD">USSD Push</option>
                  </select>
                </div>
              </div>

              {jengaError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive"
                >
                  {jengaError}
                </div>
              ) : null}

              <Button type="submit" className="w-full" disabled={jengaSubmitting}>
                <Smartphone className="h-4 w-4" />
                {jengaSubmitting
                  ? 'Sending STK prompt…'
                  : `Send M-Pesa ${pushType} Push`}
              </Button>
            </form>
          )
        ) : loadingSession ? (
          <div className="space-y-3 py-2" aria-busy="true">
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-32 w-full rounded-lg" />
          </div>
        ) : sessionError ? (
          <div className="space-y-3">
            <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
              {sessionError}
            </div>
            <DialogFooter>
              <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button size="sm" onClick={() => void initializeSession()}>
                Try again
              </Button>
            </DialogFooter>
          </div>
        ) : settledOrder ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-5 text-center">
              <CheckCircle2 className="h-9 w-9 text-primary" />
              <p className="text-base font-semibold text-foreground">Payment settled</p>
              <p className="text-xs text-muted-foreground">
                Settled via {settledOrder.payment_method_type === 'link' ? 'Link one-click' : 'Card'} · Ref{' '}
                <span className="font-mono">{settledOrder.stripe_payment_intent_id ?? settledOrder.id.slice(0, 10)}</span>
              </p>
            </div>
            <DialogFooter>
              <Button className="w-full" onClick={() => onOpenChange(false)}>
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : useLiveStripe && session && stripePromise ? (
          <CheckoutElementsProvider
            stripe={stripePromise}
            options={{
              clientSecret: session.clientSecret,
              elementsOptions: {
                appearance: getStripeAppearance(isDark),
                loader: 'auto',
              },
              ...(email ? { defaultValues: { email } } : {}),
            }}
          >
            <LiveStripeCheckoutForm
              order={session.paymentOrder}
              email={email}
              onConfirmed={handleFulfilled}
            />
          </CheckoutElementsProvider>
        ) : session ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMockMethod('link')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                  mockMethod === 'link'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-card text-foreground hover:bg-muted/40'
                }`}
              >
                <Zap className="h-4 w-4" />
                Pay with Link
              </button>
              <button
                type="button"
                onClick={() => setMockMethod('card')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                  mockMethod === 'card'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-card text-foreground hover:bg-muted/40'
                }`}
              >
                <CreditCard className="h-4 w-4" />
                Card
              </button>
            </div>

            <div className="space-y-2 rounded-lg border border-border bg-card p-3.5 text-xs text-muted-foreground">
              {mockMethod === 'link' ? (
                <>
                  <p className="font-medium text-foreground">
                    Link fast checkout {email ? `· ${email}` : ''}
                  </p>
                  <p>One-click saved funding settlement backed by Darasa360° webhook verification.</p>
                </>
              ) : (
                <>
                  <p className="font-medium text-foreground">Visa •••• 4242 · Exp 12/29</p>
                  <p>Card payment element checkout routed directly to the school payout balance.</p>
                </>
              )}
            </div>

            <Button
              type="button"
              className="w-full"
              disabled={mockSubmitting}
              onClick={() => void handleMockConfirm()}
            >
              <Lock className="h-4 w-4" />
              {mockSubmitting
                ? 'Confirming settlement…'
                : `Confirm ${formatCurrency(amountMajor, currency)}`}
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
