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
  allowPartial?: boolean;
  guardianId?: string;
  participantId?: string;
  loanId?: string;
  tier?: SubscriptionTier;
  billingInterval?: BillingInterval;
  onSuccess?: (order: StripePaymentOrder) => void;
}

function generateIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatEditableMajor(cents: number): string {
  const major = cents / 100;
  return Number.isInteger(major) ? String(major) : major.toFixed(2);
}

function formatCheckoutCurrency(amount: number, currency = 'KES'): string {
  if (Number.isInteger(Math.round(amount * 100) / 100)) {
    return formatCurrency(amount, currency);
  }
  return new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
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
          : `Pay ${formatCheckoutCurrency(order.gross_amount_cents / 100, order.currency)}`}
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
  allowPartial,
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
  const [baseAmountCents, setBaseAmountCents] = useState<number>(amountCents ?? 0);
  const [paymentMode, setPaymentMode] = useState<'full' | 'partial'>('full');
  const [partialAmountInput, setPartialAmountInput] = useState('');

  const [session, setSession] = useState<StripeCheckoutSessionResponse | null>(null);
  const [settledOrder, setSettledOrder] = useState<StripePaymentOrder | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [mockMethod, setMockMethod] = useState<'link' | 'card'>('link');
  const [mockSubmitting, setMockSubmitting] = useState(false);
  const idempotencyRef = useRef<string>('');
  const lastStripeRequestKeyRef = useRef<string>('');
  const stripeRequestSeqRef = useRef(0);

  // Jenga M-Pesa STK / USSD state
  const [mobileNumber, setMobileNumber] = useState(phone ?? '');
  const [telco, setTelco] = useState<JengaTelco>('Safaricom');
  const [pushType, setPushType] = useState<JengaPushType>('STK');
  const [jengaResponse, setJengaResponse] = useState<JengaStkPushResponse | null>(null);
  const [jengaSettled, setJengaSettled] = useState<JengaPaymentRequest | null>(null);
  const [jengaSubmitting, setJengaSubmitting] = useState(false);
  const [jengaError, setJengaError] = useState<string | null>(null);
  const jengaIdempotencyRef = useRef<string>('');
  const jengaAmountRef = useRef<number>(0);

  // Safaricom Daraja STK Push state
  const [darajaPhone, setDarajaPhone] = useState(phone ?? '');
  const [darajaResponse, setDarajaResponse] = useState<DarajaStkPushResponse | null>(null);
  const [darajaSettled, setDarajaSettled] = useState<DarajaStkRequest | null>(null);
  const [darajaSubmitting, setDarajaSubmitting] = useState(false);
  const [darajaError, setDarajaError] = useState<string | null>(null);
  const darajaIdempotencyRef = useRef<string>('');
  const darajaAmountRef = useRef<number>(0);

  const prevOpenRef = useRef(false);
  const prevTargetKeyRef = useRef('');
  const targetKey = `${purpose}:${invoiceId ?? guardianId ?? participantId ?? loanId ?? tier ?? ''}:${billingInterval ?? ''}`;

  const canPartialPay =
    (allowPartial ?? purpose === 'INVOICE') && baseAmountCents > 1;
  const minPartialCents = baseAmountCents >= 100 ? 100 : 1;

  const partialEvaluation = useMemo(() => {
    if (paymentMode === 'full' || !canPartialPay) {
      return {
        effectiveCents: baseAmountCents,
        error: null as string | null,
      };
    }

    const trimmed = partialAmountInput.trim();
    if (!trimmed) {
      return {
        effectiveCents: 0,
        error: null as string | null,
      };
    }

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return {
        effectiveCents: 0,
        error: 'Enter a payment amount greater than zero.',
      };
    }

    const cents = Math.round(parsed * 100);
    if (cents < minPartialCents) {
      return {
        effectiveCents: 0,
        error: 'Minimum partial payment is 1.00.',
      };
    }

    if (cents > baseAmountCents) {
      return {
        effectiveCents: 0,
        error: 'Amount exceeds the outstanding balance.',
      };
    }

    return {
      effectiveCents: cents,
      error: null as string | null,
    };
  }, [baseAmountCents, canPartialPay, minPartialCents, partialAmountInput, paymentMode]);

  const effectiveAmountCents = partialEvaluation.effectiveCents;
  const partialAmountError = partialEvaluation.error;

  const initializeSession = useCallback(
    async (requestedAmountCents: number | undefined, forceFreshKey = false) => {
      if (!open || !tenantId || rail !== 'stripe') return;
      if (!idempotencyRef.current || forceFreshKey) {
        idempotencyRef.current = generateIdempotencyKey();
      }

      const requestSeq = ++stripeRequestSeqRef.current;
      setLoadingSession(true);
      setSessionError(null);
      setSettledOrder(null);
      try {
        const created = await createStripeCheckoutSession({
          purpose,
          tenantId,
          invoiceId,
          amountCents: requestedAmountCents,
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
        if (requestSeq !== stripeRequestSeqRef.current) return;
        setSession(created);
      } catch (err) {
        if (requestSeq !== stripeRequestSeqRef.current) return;
        lastStripeRequestKeyRef.current = '';
        setSessionError(err instanceof Error ? err.message : 'Unable to start Stripe checkout.');
      } finally {
        if (requestSeq === stripeRequestSeqRef.current) {
          setLoadingSession(false);
        }
      }
    },
    [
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
    ]
  );

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      prevTargetKeyRef.current = '';
      idempotencyRef.current = '';
      lastStripeRequestKeyRef.current = '';
      stripeRequestSeqRef.current += 1;
      jengaIdempotencyRef.current = '';
      jengaAmountRef.current = 0;
      darajaIdempotencyRef.current = '';
      darajaAmountRef.current = 0;
      setRail('stripe');
      setBaseAmountCents(amountCents ?? 0);
      setPaymentMode('full');
      setPartialAmountInput('');
      setSession(null);
      setSettledOrder(null);
      setLoadingSession(false);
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
      return;
    }

    if (!prevOpenRef.current || prevTargetKeyRef.current !== targetKey) {
      prevOpenRef.current = true;
      prevTargetKeyRef.current = targetKey;
      idempotencyRef.current = '';
      lastStripeRequestKeyRef.current = '';
      stripeRequestSeqRef.current += 1;
      jengaIdempotencyRef.current = '';
      jengaAmountRef.current = 0;
      darajaIdempotencyRef.current = '';
      darajaAmountRef.current = 0;
      setBaseAmountCents(amountCents ?? 0);
      setPaymentMode('full');
      setPartialAmountInput('');
      setSession(null);
      setSettledOrder(null);
      setLoadingSession(false);
      setSessionError(null);
      setJengaResponse(null);
      setJengaSettled(null);
      setJengaError(null);
      setDarajaResponse(null);
      setDarajaSettled(null);
      setDarajaError(null);
      setMobileNumber(phone ?? '');
      setDarajaPhone(phone ?? '');
    } else if (
      baseAmountCents === 0 &&
      (amountCents ?? 0) > 0 &&
      !settledOrder &&
      !jengaSettled &&
      !darajaSettled
    ) {
      setBaseAmountCents(amountCents ?? 0);
    }
  }, [
    amountCents,
    baseAmountCents,
    darajaSettled,
    jengaSettled,
    open,
    phone,
    settledOrder,
    targetKey,
  ]);

  useEffect(() => {
    if (!open || !tenantId || rail !== 'stripe' || settledOrder) return;
    if (paymentMode === 'partial' && effectiveAmountCents <= 0) {
      stripeRequestSeqRef.current += 1;
      setLoadingSession(false);
      return;
    }

    const sessionAmountArg =
      paymentMode === 'partial'
        ? effectiveAmountCents
        : baseAmountCents > 0
          ? baseAmountCents
          : amountCents;
    const requestKey = `${targetKey}:${paymentMode}:${sessionAmountArg ?? 'auto'}`;
    if (lastStripeRequestKeyRef.current === requestKey) {
      return;
    }

    const isInitialLoad = lastStripeRequestKeyRef.current === '';
    const delayMs = isInitialLoad ? 0 : 250;
    const timer = setTimeout(() => {
      lastStripeRequestKeyRef.current = requestKey;
      void initializeSession(sessionAmountArg, !isInitialLoad);
    }, delayMs);

    return () => clearTimeout(timer);
  }, [
    amountCents,
    baseAmountCents,
    effectiveAmountCents,
    initializeSession,
    open,
    paymentMode,
    rail,
    settledOrder,
    targetKey,
    tenantId,
  ]);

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
    if (paymentMode === 'partial' && session.paymentOrder.gross_amount_cents !== effectiveAmountCents) {
      return;
    }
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
    if (canPartialPay && paymentMode === 'partial' && effectiveAmountCents <= 0) {
      setJengaError(partialAmountError ?? 'Enter a valid partial payment amount.');
      return;
    }
    const sendAmountCents =
      paymentMode === 'partial' ? effectiveAmountCents : (baseAmountCents || amountCents);
    if (!jengaIdempotencyRef.current || jengaAmountRef.current !== (sendAmountCents ?? 0)) {
      jengaIdempotencyRef.current = generateIdempotencyKey();
      jengaAmountRef.current = sendAmountCents ?? 0;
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
        amountCents: sendAmountCents,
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
    if (canPartialPay && paymentMode === 'partial' && effectiveAmountCents <= 0) {
      setDarajaError(partialAmountError ?? 'Enter a valid partial payment amount.');
      return;
    }
    const sendAmountCents =
      paymentMode === 'partial' ? effectiveAmountCents : (baseAmountCents || amountCents);
    if (!darajaIdempotencyRef.current || darajaAmountRef.current !== (sendAmountCents ?? 0)) {
      darajaIdempotencyRef.current = generateIdempotencyKey();
      darajaAmountRef.current = sendAmountCents ?? 0;
    }
    setDarajaSubmitting(true);
    setDarajaError(null);
    try {
      const res = await initiateDarajaStkPush({
        purpose: purpose as DarajaPaymentPurpose,
        tenantId,
        phoneNumber: darajaPhone.trim(),
        invoiceId,
        amountCents: sendAmountCents,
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

  const isSettled = Boolean(settledOrder || jengaSettled || darajaSettled);
  const hasActiveMpesaPrompt = Boolean(
    (rail === 'jenga' && jengaResponse && !jengaError) ||
      (rail === 'daraja' && darajaResponse && !darajaError)
  );
  const canEditPaymentAmount = canPartialPay && !isSettled && !hasActiveMpesaPrompt;

  const settledCents =
    rail === 'daraja' && darajaSettled
      ? darajaSettled.amount_cents
      : rail === 'jenga' && jengaSettled
        ? jengaSettled.amount_cents
        : settledOrder
          ? settledOrder.gross_amount_cents
          : null;

  const amountCentsToDisplay =
    settledCents !== null
      ? settledCents
      : rail === 'daraja' && activeDaraja
        ? activeDaraja.amount_cents
        : rail === 'jenga' && activeJenga
          ? activeJenga.amount_cents
          : paymentMode === 'partial'
            ? effectiveAmountCents
            : activeOrder
              ? activeOrder.gross_amount_cents
              : baseAmountCents;

  const amountMajor = amountCentsToDisplay / 100;
  const outstandingMajor = baseAmountCents / 100;
  const remainingAfterCents =
    canPartialPay && amountCentsToDisplay > 0
      ? Math.max(0, baseAmountCents - amountCentsToDisplay)
      : baseAmountCents;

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

  const stripeAmountSynced =
    paymentMode === 'full'
      ? !baseAmountCents || session?.paymentOrder.gross_amount_cents === baseAmountCents
      : effectiveAmountCents > 0 && session?.paymentOrder.gross_amount_cents === effectiveAmountCents;

  const handleSelectQuickFraction = (fraction: number) => {
    const rawCents = Math.round(baseAmountCents * fraction);
    const clampedCents = Math.min(baseAmountCents, Math.max(minPartialCents, rawCents));
    setPartialAmountInput(formatEditableMajor(clampedCents));
  };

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

        {supportsJenga && !isSettled ? (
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

        {outstandingMajor > 0 || amountMajor > 0 ? (
          <div className="space-y-3 rounded-lg border border-border bg-muted/25 px-4 py-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">
                  {paymentMode === 'partial' && canPartialPay ? 'Paying now' : 'Total due'}
                </p>
                <p className="tabular mt-0.5 text-lg font-semibold text-foreground">
                  {paymentMode === 'partial' && effectiveAmountCents <= 0
                    ? `— / ${formatCheckoutCurrency(outstandingMajor, currency)}`
                    : formatCheckoutCurrency(amountMajor, currency)}
                </p>
                {paymentMode === 'partial' && canPartialPay && effectiveAmountCents > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    of {formatCheckoutCurrency(outstandingMajor, currency)} outstanding
                  </p>
                ) : null}
              </div>
              {displayRef ? (
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Order reference</p>
                  <p className="mt-0.5 font-mono text-xs text-foreground">{displayRef}</p>
                </div>
              ) : null}
            </div>

            {canEditPaymentAmount ? (
              <div className="space-y-2.5 border-t border-border/70 pt-3">
                <div
                  role="group"
                  aria-label="Payment amount option"
                  className="grid grid-cols-2 gap-1.5 rounded-md border border-border bg-muted/30 p-1"
                >
                  <button
                    type="button"
                    aria-pressed={paymentMode === 'full'}
                    onClick={() => setPaymentMode('full')}
                    className={`rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      paymentMode === 'full'
                        ? 'bg-background text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Pay full balance
                  </button>
                  <button
                    type="button"
                    aria-pressed={paymentMode === 'partial'}
                    onClick={() => setPaymentMode('partial')}
                    className={`rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      paymentMode === 'partial'
                        ? 'bg-background text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Partial payment
                  </button>
                </div>

                {paymentMode === 'partial' ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="checkout-partial-amount" className="text-xs font-medium">
                        Amount to pay ({currency})
                      </Label>
                      <div className="flex items-center gap-1">
                        {[
                          { label: '25%', fraction: 0.25 },
                          { label: '50%', fraction: 0.5 },
                          { label: '75%', fraction: 0.75 },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => handleSelectQuickFraction(preset.fraction)}
                            className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <Input
                      id="checkout-partial-amount"
                      type="number"
                      min={minPartialCents / 100}
                      max={outstandingMajor}
                      step="0.01"
                      inputMode="decimal"
                      value={partialAmountInput}
                      onChange={(e) => setPartialAmountInput(e.target.value)}
                      placeholder={`Up to ${formatEditableMajor(baseAmountCents)}`}
                      aria-invalid={Boolean(partialAmountError)}
                      className="bg-background"
                    />
                    {partialAmountError ? (
                      <p role="alert" className="text-xs text-destructive">
                        {partialAmountError}
                      </p>
                    ) : effectiveAmountCents > 0 ? (
                      <p className="text-xs text-muted-foreground">
                        Remaining balance after payment:{' '}
                        <span className="font-medium text-foreground">
                          {formatCheckoutCurrency(remainingAfterCents / 100, currency)}
                        </span>
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Enter any amount between {formatCheckoutCurrency(minPartialCents / 100, currency)} and{' '}
                        {formatCheckoutCurrency(outstandingMajor, currency)}.
                      </p>
                    )}
                  </div>
                ) : null}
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
                {canPartialPay && remainingAfterCents > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Remaining invoice balance: {formatCheckoutCurrency(remainingAfterCents / 100, currency)}
                  </p>
                ) : null}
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
                      : `Simulate Safaricom PIN Confirm (${formatCheckoutCurrency(amountMajor, currency)})`}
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

              <Button
                type="submit"
                className="w-full"
                disabled={darajaSubmitting || (paymentMode === 'partial' && effectiveAmountCents <= 0)}
              >
                <Smartphone className="h-4 w-4" />
                {darajaSubmitting
                  ? 'Sending Safaricom STK…'
                  : paymentMode === 'partial' && effectiveAmountCents > 0
                    ? `Send Safaricom STK Push (${formatCheckoutCurrency(amountMajor, currency)})`
                    : 'Send Safaricom STK Push'}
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
                {canPartialPay && remainingAfterCents > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Remaining invoice balance: {formatCheckoutCurrency(remainingAfterCents / 100, currency)}
                  </p>
                ) : null}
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
                      : `Simulate M-Pesa PIN Confirm (${formatCheckoutCurrency(amountMajor, currency)})`}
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

              <Button
                type="submit"
                className="w-full"
                disabled={jengaSubmitting || (paymentMode === 'partial' && effectiveAmountCents <= 0)}
              >
                <Smartphone className="h-4 w-4" />
                {jengaSubmitting
                  ? 'Sending STK prompt…'
                  : paymentMode === 'partial' && effectiveAmountCents > 0
                    ? `Send M-Pesa ${pushType} Push (${formatCheckoutCurrency(amountMajor, currency)})`
                    : `Send M-Pesa ${pushType} Push`}
              </Button>
            </form>
          )
        ) : settledOrder ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-5 text-center">
              <CheckCircle2 className="h-9 w-9 text-primary" />
              <p className="text-base font-semibold text-foreground">Payment settled</p>
              <p className="text-xs text-muted-foreground">
                Settled via {settledOrder.payment_method_type === 'link' ? 'Link one-click' : 'Card'} · Ref{' '}
                <span className="font-mono">{settledOrder.stripe_payment_intent_id ?? settledOrder.id.slice(0, 10)}</span>
              </p>
              {canPartialPay && remainingAfterCents > 0 ? (
                <p className="text-xs text-muted-foreground">
                  Remaining invoice balance: {formatCheckoutCurrency(remainingAfterCents / 100, currency)}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button className="w-full" onClick={() => onOpenChange(false)}>
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : paymentMode === 'partial' && effectiveAmountCents <= 0 ? (
          <div className="rounded-lg border border-border bg-muted/20 p-4 text-center text-xs text-muted-foreground">
            {partialAmountError
              ? 'Adjust the partial payment amount above to continue with Card & Link.'
              : 'Enter a valid partial payment amount above to continue with Card & Link.'}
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
              <Button
                size="sm"
                onClick={() => {
                  lastStripeRequestKeyRef.current = '';
                  void initializeSession(
                    paymentMode === 'partial'
                      ? effectiveAmountCents
                      : baseAmountCents > 0
                        ? baseAmountCents
                        : amountCents,
                    true
                  );
                }}
              >
                Try again
              </Button>
            </DialogFooter>
          </div>
        ) : !session && loadingSession ? (
          <div className="space-y-3 py-2" aria-busy="true">
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-32 w-full rounded-lg" />
          </div>
        ) : useLiveStripe && session && stripePromise ? (
          loadingSession || !stripeAmountSynced ? (
            <div className="space-y-3 py-2" aria-busy="true">
              <p className="text-center text-xs text-muted-foreground">
                Updating Card &amp; Link checkout for {formatCheckoutCurrency(amountMajor, currency)}…
              </p>
              <Skeleton className="h-32 w-full rounded-lg" />
            </div>
          ) : (
            <CheckoutElementsProvider
              key={session.checkoutSessionId}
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
          )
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
              {loadingSession || !stripeAmountSynced ? (
                <p className="font-medium text-foreground/80" aria-live="polite">
                  Syncing checkout amount…
                </p>
              ) : null}
            </div>

            <Button
              type="button"
              className="w-full"
              disabled={mockSubmitting || loadingSession || !stripeAmountSynced}
              onClick={() => void handleMockConfirm()}
            >
              <Lock className="h-4 w-4" />
              {mockSubmitting
                ? 'Confirming settlement…'
                : loadingSession || !stripeAmountSynced
                  ? `Updating ${formatCheckoutCurrency(amountMajor, currency)}…`
                  : `Confirm ${formatCheckoutCurrency(amountMajor, currency)}`}
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
