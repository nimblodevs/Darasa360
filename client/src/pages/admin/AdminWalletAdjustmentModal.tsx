import { useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, AlertTriangle, ArrowLeft, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { CurrencyInput } from '@/components/wallets/CurrencyInput';
import { MoneyDisplay } from '@/components/wallets/MoneyDisplay';
import { WalletAccessDenied } from '@/components/wallets/WalletAccessDenied';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { useSchoolSettings } from '@/hooks/use-school-settings';
import { adminAdjustWallet, fetchAdminWalletDetail, fetchFeePayments } from '@/lib/api';
import { getWalletErrorMessage, WalletApiError } from '@/lib/wallet-errors';
import { walletKeys } from '@/lib/wallet-keys';
import type {
  WalletCreditReason,
  WalletDebitReason,
  WalletReasonCode,
  WalletTransactionType,
} from '@/types/types';

const CREDIT_REASONS: Array<{ value: WalletCreditReason; label: string }> = [
  { value: 'CASH_TOPUP', label: 'Cash top-up' },
  { value: 'BURSARY', label: 'Bursary / sponsorship' },
  { value: 'CORRECTION', label: 'Balance correction' },
  { value: 'OTHER', label: 'Other' },
];

const DEBIT_REASONS: Array<{ value: WalletDebitReason; label: string }> = [
  { value: 'INVOICE_SETTLEMENT', label: 'Invoice settlement' },
  { value: 'CORRECTION', label: 'Balance correction' },
  { value: 'OTHER', label: 'Other' },
];

export default function AdminWalletAdjustmentModal({
  mode,
}: {
  mode?: WalletTransactionType;
}) {
  const { parentId = '' } = useParams<{ parentId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const { canWallet } = useWorkspace();
  const { manualAdjustmentThresholdCents } = useSchoolSettings();

  const resolvedType: WalletTransactionType =
    mode ?? (location.pathname.endsWith('/debit') ? 'DEBIT' : 'CREDIT');
  const isDebit = resolvedType === 'DEBIT';
  const hasPerm = isDebit ? canWallet('WALLET_DEBIT') : canWallet('WALLET_CREDIT');

  const isModal = Boolean(
    (location.state as { backgroundLocation?: unknown } | null)?.backgroundLocation
  );

  const [amountCents, setAmountCents] = useState<number | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [reasonCode, setReasonCode] = useState<WalletReasonCode>(
    isDebit ? 'CORRECTION' : 'CASH_TOPUP'
  );
  const [relatedPaymentId, setRelatedPaymentId] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const submitLockRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadHashRef = useRef<string | null>(null);

  const detailQuery = useQuery({
    queryKey: walletKeys.detail(parentId),
    queryFn: () => fetchAdminWalletDetail({ parentId, limit: 10 }),
    enabled: hasPerm && Boolean(parentId),
  });

  const paymentsQuery = useQuery({
    queryKey: ['fee-payments-picker'],
    queryFn: fetchFeePayments,
    enabled: hasPerm,
  });

  const closeRoute = () => {
    if (isModal) {
      navigate(-1);
    } else {
      navigate(`/admin/wallets/${parentId}`, { replace: true });
    }
  };

  const mutation = useMutation({
    mutationFn: adminAdjustWallet,
    onSuccess: async () => {
      idempotencyKeyRef.current = null;
      lastPayloadHashRef.current = null;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: walletKeys.detail(parentId) }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'wallets', 'list'] }),
        queryClient.invalidateQueries({ queryKey: walletKeys.overview(parentId) }),
        queryClient.invalidateQueries({ queryKey: ['wallet', parentId, 'transactions'] }),
      ]);
      toast.success(isDebit ? 'Wallet debited successfully.' : 'Wallet credited successfully.');
      closeRoute();
    },
    onError: (err) => {
      setSubmitError(err instanceof WalletApiError ? err.message : getWalletErrorMessage(err));
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  const guardian = detailQuery.data?.guardian;
  const wallet = detailQuery.data?.wallet;
  const currentBalance = wallet?.balance_cents ?? 0;

  const requiresTypeToConfirm =
    amountCents !== null && amountCents > manualAdjustmentThresholdCents;
  const confirmMatched = !requiresTypeToConfirm || confirmPhrase.trim() === 'CONFIRM';

  const trimmedDescription = description.trim();
  const descriptionValid = trimmedDescription.length >= 1 && trimmedDescription.length <= 200;
  const exceedsBalance = isDebit && amountCents !== null && amountCents > currentBalance;

  const projectedBalance = useMemo(() => {
    if (!amountCents) return currentBalance;
    return isDebit
      ? Math.max(0, currentBalance - amountCents)
      : currentBalance + amountCents;
  }, [amountCents, currentBalance, isDebit]);

  const canSubmit =
    !mutation.isPending &&
    Boolean(wallet) &&
    amountCents !== null &&
    amountCents > 0 &&
    !amountError &&
    !exceedsBalance &&
    descriptionValid &&
    confirmMatched;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || mutation.isPending || !canSubmit || amountCents === null) return;

    setSubmitError(null);
    submitLockRef.current = true;
    const payloadHash = JSON.stringify({
      parentId,
      type: resolvedType,
      amountCents,
      description: trimmedDescription,
      reasonCode,
      relatedPaymentId: relatedPaymentId || null,
    });
    if (lastPayloadHashRef.current !== payloadHash || !idempotencyKeyRef.current) {
      lastPayloadHashRef.current = payloadHash;
      idempotencyKeyRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }

    mutation.mutate({
      parentId,
      type: resolvedType,
      amountCents,
      description: trimmedDescription,
      reasonCode,
      relatedPaymentId: relatedPaymentId || null,
      idempotencyKey: idempotencyKeyRef.current,
    });
  };

  if (!hasPerm) {
    return (
      <WalletAccessDenied
        message={`You do not have permission to ${isDebit ? 'debit' : 'credit'} guardian wallets.`}
        fallbackTo={`/admin/wallets/${parentId}`}
        fallbackLabel="Back to wallet detail"
      />
    );
  }

  const formContent = detailQuery.isLoading ? (
    <LoadingBlock label="Loading wallet record" />
  ) : detailQuery.isError || !guardian || !wallet ? (
    <Alert variant="destructive">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>Unable to load wallet</AlertTitle>
      <AlertDescription>
        {detailQuery.isError ? getWalletErrorMessage(detailQuery.error) : 'Wallet record not found.'}
      </AlertDescription>
    </Alert>
  ) : (
    <form onSubmit={handleSubmit} aria-busy={mutation.isPending} className="space-y-4">
      {isDebit ? (
        <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <AlertTitle>Manual debit notice</AlertTitle>
          <AlertDescription>
            Manual debits bypass the settlement flow. Prefer /wallet/settle for invoice payments.
          </AlertDescription>
        </Alert>
      ) : null}

      {submitError ? (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{submitError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="adjust-amount" className="font-medium text-foreground">
            Amount
          </label>
          <span className="text-muted-foreground">
            Current balance: <MoneyDisplay cents={currentBalance} className="font-semibold text-foreground" />
          </span>
        </div>
        <CurrencyInput
          id="adjust-amount"
          valueCents={amountCents}
          onChangeCents={setAmountCents}
          maxCents={isDebit ? currentBalance : undefined}
          error={amountError}
          onErrorChange={setAmountError}
          disabled={mutation.isPending}
          ariaLabel="Adjustment amount"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="adjust-reason" className="text-xs font-medium text-foreground">
          Reason code
        </label>
        <select
          id="adjust-reason"
          value={reasonCode}
          onChange={(e) => setReasonCode(e.target.value as WalletReasonCode)}
          disabled={mutation.isPending}
          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
        >
          {(isDebit ? DEBIT_REASONS : CREDIT_REASONS).map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="adjust-description" className="text-xs font-medium text-foreground">
          Description
        </label>
        <Textarea
          id="adjust-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={200}
          rows={3}
          disabled={mutation.isPending}
          placeholder="Explain why this adjustment is being recorded"
        />
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Do not include phone numbers or ID numbers</span>
          <span>{description.length}/200</span>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="adjust-payment" className="text-xs font-medium text-foreground">
          Related payment (optional)
        </label>
        <select
          id="adjust-payment"
          value={relatedPaymentId}
          onChange={(e) => setRelatedPaymentId(e.target.value)}
          disabled={mutation.isPending}
          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
        >
          <option value="">None</option>
          {(paymentsQuery.data ?? []).slice(0, 50).map((p) => (
            <option key={p.id} value={p.id}>
              {p.method} · {p.reference || p.id.slice(0, 8)} · KES {Number(p.amount).toLocaleString()}
            </option>
          ))}
        </select>
      </div>

      {requiresTypeToConfirm ? (
        <div className="space-y-1.5 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3.5">
          <label htmlFor="adjust-confirm" className="text-xs font-semibold text-foreground">
            Large adjustment confirmation — type <span className="font-mono">CONFIRM</span> to proceed
          </label>
          <Input
            id="adjust-confirm"
            value={confirmPhrase}
            onChange={(e) => setConfirmPhrase(e.target.value)}
            placeholder="CONFIRM"
            disabled={mutation.isPending}
          />
        </div>
      ) : null}

      <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5 text-xs">
        <p className="font-semibold text-foreground">Audit preview</p>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-muted-foreground">
          <div>
            <dt>Actor</dt>
            <dd className="truncate font-medium text-foreground">{profile?.email ?? 'Staff'}</dd>
          </div>
          <div>
            <dt>Guardian</dt>
            <dd className="truncate font-medium text-foreground">
              {guardian.first_name} {guardian.last_name}
            </dd>
          </div>
          <div>
            <dt>Operation</dt>
            <dd className="font-medium text-foreground">{resolvedType}</dd>
          </div>
          <div>
            <dt>Projected balance</dt>
            <dd className="font-semibold text-foreground">
              <MoneyDisplay cents={projectedBalance} />
            </dd>
          </div>
        </dl>
      </div>

      <div className="flex items-center justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={closeRoute} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant={isDebit ? 'destructive' : 'default'}
          disabled={!canSubmit}
          aria-disabled={!canSubmit}
        >
          {mutation.isPending ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Processing…
            </>
          ) : isDebit ? (
            'Record debit'
          ) : (
            'Record credit'
          )}
        </Button>
      </div>
    </form>
  );

  if (isModal) {
    return (
      <Dialog open onOpenChange={(open) => (!open && !mutation.isPending ? closeRoute() : undefined)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{isDebit ? 'Debit wallet' : 'Credit wallet'}</DialogTitle>
            <DialogDescription>
              {guardian
                ? `Record an audited ${resolvedType.toLowerCase()} for ${guardian.first_name} ${guardian.last_name}.`
                : `Record an audited ${resolvedType.toLowerCase()}.`}
            </DialogDescription>
          </DialogHeader>
          {formContent}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        eyebrow="Finance · Wallets"
        title={isDebit ? 'Debit wallet' : 'Credit wallet'}
        description={
          guardian
            ? `Record an audited ${resolvedType.toLowerCase()} on ${guardian.first_name} ${guardian.last_name}'s wallet.`
            : undefined
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to={`/admin/wallets/${parentId}`}>
              <ArrowLeft className="h-4 w-4" />
              Back to wallet
            </Link>
          </Button>
        }
      />
      <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
        <CardContent className="p-6">{formContent}</CardContent>
      </Card>
    </div>
  );
}
