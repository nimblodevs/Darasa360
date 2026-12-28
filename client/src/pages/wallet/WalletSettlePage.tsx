import { useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { InvoiceSettleRow } from '@/components/wallets/InvoiceSettleRow';
import { MoneyDisplay } from '@/components/wallets/MoneyDisplay';
import { WalletAccessDenied } from '@/components/wallets/WalletAccessDenied';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  fetchMyWalletOverview,
  fetchSettleableInvoices,
  settleInvoicesFromWallet,
} from '@/lib/api';
import { getWalletErrorMessage, WalletApiError } from '@/lib/wallet-errors';
import { walletKeys } from '@/lib/wallet-keys';
import type { SettleAllocationInput, SettleableInvoice } from '@/types/types';

interface AllocationRowState {
  selected: boolean;
  amountCents: number | null;
  error: string | null;
}

function getAllocationPayloadHash(allocations: SettleAllocationInput[]): string {
  const sorted = [...allocations].sort((a, b) => a.invoice_id.localeCompare(b.invoice_id));
  return JSON.stringify(sorted);
}

function getOrCreateIdempotencyKey(payloadHash: string): string {
  const storageKey = `wallet_settle_idem:${payloadHash}`;
  try {
    const existing = window.sessionStorage.getItem(storageKey);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    window.sessionStorage.setItem(storageKey, generated);
    return generated;
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

function clearIdempotencyKey(payloadHash: string): void {
  try {
    window.sessionStorage.removeItem(`wallet_settle_idem:${payloadHash}`);
  } catch {
    // ignore storage errors
  }
}

export default function WalletSettlePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { guardian, canWallet, isPlatformAdmin } = useWorkspace();
  const canSettle = canWallet('WALLET_SETTLE_OWN') || isPlatformAdmin;
  const parentId = guardian?.id ?? 'none';
  const submitLockRef = useRef(false);

  const [rowsState, setRowsState] = useState<Record<string, AllocationRowState>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const overviewQuery = useQuery({
    queryKey: walletKeys.overview(parentId),
    queryFn: fetchMyWalletOverview,
    enabled: canSettle && Boolean(guardian),
    staleTime: 0,
    gcTime: 0,
  });

  const invoicesQuery = useQuery({
    queryKey: walletKeys.settleInvoices(parentId),
    queryFn: fetchSettleableInvoices,
    enabled: canSettle && Boolean(guardian),
  });

  const balanceCents = overviewQuery.data?.wallet.balance_cents ?? 0;
  const openInvoices = useMemo(() => invoicesQuery.data ?? [], [invoicesQuery.data]);

  const groupedByStudent = useMemo(() => {
    const groups = new Map<
      string,
      { studentId: string; studentName: string; admissionNumber: string; invoices: SettleableInvoice[] }
    >();
    for (const inv of openInvoices) {
      const existing = groups.get(inv.student_id);
      if (existing) {
        existing.invoices.push(inv);
      } else {
        groups.set(inv.student_id, {
          studentId: inv.student_id,
          studentName: inv.student_name,
          admissionNumber: inv.admission_number,
          invoices: [inv],
        });
      }
    }
    return Array.from(groups.values());
  }, [openInvoices]);

  const selectedAllocations = useMemo<SettleAllocationInput[]>(() => {
    const items: SettleAllocationInput[] = [];
    for (const inv of openInvoices) {
      const row = rowsState[inv.id];
      if (row?.selected && row.amountCents && row.amountCents > 0) {
        items.push({ invoice_id: inv.id, amount_cents: row.amountCents });
      }
    }
    return items.sort((a, b) => a.invoice_id.localeCompare(b.invoice_id));
  }, [openInvoices, rowsState]);

  const totalSelectedCents = useMemo(
    () => selectedAllocations.reduce((sum, item) => sum + item.amount_cents, 0),
    [selectedAllocations]
  );

  const selectedCount = useMemo(
    () => openInvoices.filter((inv) => rowsState[inv.id]?.selected).length,
    [openInvoices, rowsState]
  );

  const hasRowErrors = useMemo(
    () =>
      openInvoices.some((inv) => {
        const row = rowsState[inv.id];
        if (!row?.selected) return false;
        return Boolean(row.error) || !row.amountCents || row.amountCents <= 0;
      }),
    [openInvoices, rowsState]
  );

  const exceedsBalance = totalSelectedCents > balanceCents;

  const settleMutation = useMutation({
    mutationFn: async (input: { allocations: SettleAllocationInput[]; idempotencyKey: string }) =>
      settleInvoicesFromWallet(input),
    onSuccess: async (_result, variables) => {
      clearIdempotencyKey(getAllocationPayloadHash(variables.allocations));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: walletKeys.overview(parentId) }),
        queryClient.invalidateQueries({ queryKey: ['wallet', parentId, 'transactions'] }),
        queryClient.invalidateQueries({ queryKey: walletKeys.settleInvoices(parentId) }),
        queryClient.invalidateQueries({ queryKey: ['invoices'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-overview'] }),
      ]);
      toast.success('Invoices settled from wallet');
      navigate('/wallet', { replace: true });
    },
    onError: (err) => {
      const message =
        err instanceof WalletApiError ? err.message : getWalletErrorMessage(err);
      setSubmitError(message);
    },
    onSettled: () => {
      submitLockRef.current = false;
    },
  });

  if (!canSettle) {
    return (
      <WalletAccessDenied
        message="You do not have permission to settle invoices from a guardian wallet."
        fallbackTo="/wallet"
        fallbackLabel="Back to wallet"
      />
    );
  }

  if (!guardian) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Guardian Wallet"
          title="Settle invoices"
          description="Super administrator view — no guardian record is attached to this login."
        />
        <EmptyState
          title="No personal guardian wallet linked"
          description="Guardian self-settlement requires a linked guardian profile. Use Student Wallets to inspect guardian balances or settle invoices on behalf of families."
          action={
            <Button asChild size="sm">
              <Link to="/admin/wallets">Open Student Wallets</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (overviewQuery.isLoading || invoicesQuery.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Guardian Wallet" title="Settle invoices" description="Loading open invoices." />
        <LoadingBlock label="Loading settleable invoices" />
      </div>
    );
  }

  if (overviewQuery.data && overviewQuery.data.wallet.balance_cents === 0) {
    return <Navigate to="/wallet?toast=no-balance" replace />;
  }

  if (overviewQuery.isError || invoicesQuery.isError) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Guardian Wallet" title="Settle invoices" />
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Unable to load settlement data</AlertTitle>
          <AlertDescription>
            {getWalletErrorMessage(overviewQuery.error ?? invoicesQuery.error)}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const handleToggle = (inv: SettleableInvoice, checked: boolean) => {
    setSubmitError(null);
    setRowsState((prev) => {
      const otherSelectedTotal = openInvoices.reduce((sum, item) => {
        if (item.id === inv.id) return sum;
        const r = prev[item.id];
        return r?.selected && r.amountCents ? sum + r.amountCents : sum;
      }, 0);
      const remainingBudget = Math.max(0, balanceCents - otherSelectedTotal);
      const defaultAmount = Math.min(inv.outstanding_cents, remainingBudget);

      return {
        ...prev,
        [inv.id]: {
          selected: checked,
          amountCents: checked ? (defaultAmount > 0 ? defaultAmount : inv.outstanding_cents) : inv.outstanding_cents,
          error: null,
        },
      };
    });
  };

  const handleAmountChange = (invId: string, cents: number | null) => {
    setSubmitError(null);
    setRowsState((prev) => ({
      ...prev,
      [invId]: {
        ...(prev[invId] ?? { selected: true, amountCents: null, error: null }),
        amountCents: cents,
      },
    }));
  };

  const handleRowError = (invId: string, error: string | null) => {
    setRowsState((prev) => ({
      ...prev,
      [invId]: {
        ...(prev[invId] ?? { selected: true, amountCents: null, error: null }),
        error,
      },
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || settleMutation.isPending) return;
    if (selectedAllocations.length === 0) {
      setSubmitError('Select at least one invoice to settle.');
      return;
    }
    if (exceedsBalance) {
      setSubmitError('Selected total exceeds your available wallet balance.');
      return;
    }
    if (hasRowErrors) {
      setSubmitError('Fix the highlighted invoice amounts before submitting.');
      return;
    }

    setSubmitError(null);
    submitLockRef.current = true;
    const payloadHash = getAllocationPayloadHash(selectedAllocations);
    const idempotencyKey = getOrCreateIdempotencyKey(payloadHash);
    settleMutation.mutate({ allocations: selectedAllocations, idempotencyKey });
  };

  const isBusy = settleMutation.isPending;
  const canSubmit =
    !isBusy &&
    selectedAllocations.length > 0 &&
    !hasRowErrors &&
    !exceedsBalance &&
    totalSelectedCents > 0;

  return (
    <div className="relative space-y-6 pb-20 sm:pb-6">
      {isBusy ? (
        <div
          aria-live="assertive"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 backdrop-blur-xs"
        >
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-6 py-4 shadow-lg">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span className="text-sm font-medium text-foreground">Processing…</span>
          </div>
        </div>
      ) : null}

      <PageHeader
        eyebrow="Guardian Wallet"
        title="Settle invoices"
        description="Choose open student invoices and allocate funds from your available wallet balance."
        actions={
          <Button asChild variant="outline" size="sm" disabled={isBusy}>
            <Link to="/wallet">
              <ArrowLeft className="h-4 w-4" />
              Back to wallet
            </Link>
          </Button>
        }
      />

      <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Available wallet balance</p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              <MoneyDisplay cents={balanceCents} />
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-muted-foreground">Selected total</p>
            <p
              className={`mt-1 text-xl font-semibold ${
                exceedsBalance ? 'text-destructive' : 'text-foreground'
              }`}
            >
              <MoneyDisplay cents={totalSelectedCents} />
            </p>
          </div>
        </CardContent>
      </Card>

      {submitError ? (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Settlement failed</AlertTitle>
          <AlertDescription>{submitError}</AlertDescription>
        </Alert>
      ) : null}

      {exceedsBalance ? (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Total allocation exceeds your available wallet balance. Lower one or more invoice
            amounts.
          </AlertDescription>
        </Alert>
      ) : null}

      {openInvoices.length === 0 ? (
        <EmptyState
          title="No open invoices"
          description="All invoices for your linked students are currently paid."
          action={
            <Button asChild variant="outline" size="sm">
              <Link to="/wallet">Return to wallet</Link>
            </Button>
          }
        />
      ) : (
        <form onSubmit={handleSubmit} aria-busy={isBusy} className="space-y-6">
          {groupedByStudent.map((group) => (
            <Card key={group.studentId} className="rounded-2xl border-border/80 bg-card shadow-xs">
              <CardHeader className="border-b border-border/60 px-5 py-4">
                <CardTitle className="text-base">{group.studentName}</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Admission #{group.admissionNumber}
                </p>
              </CardHeader>
              <CardContent className="space-y-3 p-4 sm:p-5">
                {group.invoices.map((inv) => {
                  const row = rowsState[inv.id] ?? {
                    selected: false,
                    amountCents: inv.outstanding_cents,
                    error: null,
                  };
                  const otherSelected = selectedAllocations
                    .filter((item) => item.invoice_id !== inv.id)
                    .reduce((sum, item) => sum + item.amount_cents, 0);
                  const maxForThisRow = Math.max(0, balanceCents - otherSelected);

                  return (
                    <InvoiceSettleRow
                      key={inv.id}
                      invoice={inv}
                      selected={row.selected}
                      amountCents={row.amountCents}
                      maxSelectableCents={maxForThisRow}
                      error={row.error}
                      disabled={isBusy}
                      onToggle={(checked) => handleToggle(inv, checked)}
                      onAmountChange={(cents) => handleAmountChange(inv.id, cents)}
                      onErrorChange={(err) => handleRowError(inv.id, err)}
                    />
                  );
                })}
              </CardContent>
            </Card>
          ))}

          <div className="sticky bottom-0 z-10 -mx-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur-sm sm:static sm:mx-0 sm:rounded-2xl sm:border sm:bg-card sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5 text-sm">
                <p className="font-medium text-foreground">
                  {selectedCount} {selectedCount === 1 ? 'invoice' : 'invoices'} selected ·{' '}
                  <MoneyDisplay cents={totalSelectedCents} className="font-semibold" />
                </p>
                <p className="text-xs text-muted-foreground">
                  Remaining balance after settlement:{' '}
                  <MoneyDisplay
                    cents={Math.max(0, balanceCents - totalSelectedCents)}
                    className="font-medium text-foreground"
                  />
                </p>
              </div>

              <Button
                type="submit"
                disabled={!canSubmit}
                aria-disabled={!canSubmit}
                className="w-full sm:w-auto"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Processing…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    Confirm &amp; settle
                  </>
                )}
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
