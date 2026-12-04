import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/common/StatusBadge';
import { JengaTransactionQueryDialog } from '@/components/payments/JengaTransactionQueryDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  fetchJengaReconciliationRunDetail,
  fetchJengaReconciliationRuns,
  resolveJengaReconciliationItem,
  runJengaEndOfDayReconciliation,
} from '@/lib/api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type {
  JengaReconciliationItem,
  JengaReconciliationMatchStatus,
} from '@/types/types';

const MATCH_BADGE: Record<
  JengaReconciliationMatchStatus,
  { label: string; tone: 'neutral' | 'positive' | 'caution' | 'critical' }
> = {
  MATCHED: { label: 'Matched', tone: 'positive' },
  UNMATCHED_STATEMENT: { label: 'Unmatched statement', tone: 'caution' },
  MISSING_IN_STATEMENT: { label: 'Missing in statement', tone: 'critical' },
  AMOUNT_MISMATCH: { label: 'Amount mismatch', tone: 'critical' },
  MANUALLY_RESOLVED: { label: 'Resolved', tone: 'positive' },
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function JengaEodReconciliationPanel({ tenantId }: { tenantId: string }) {
  const queryClient = useQueryClient();
  const [fromDate, setFromDate] = useState(todayIso);
  const [toDate, setToDate] = useState(todayIso);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [onlyExceptions, setOnlyExceptions] = useState(false);
  const [resolvingItemId, setResolvingItemId] = useState<string | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [verifyRef, setVerifyRef] = useState<string | null>(null);

  const runsQuery = useQuery({
    queryKey: ['jenga-reconciliation-runs', tenantId],
    queryFn: () => fetchJengaReconciliationRuns(tenantId),
    enabled: Boolean(tenantId),
  });

  const runs = useMemo(() => runsQuery.data ?? [], [runsQuery.data]);
  const activeRunId = selectedRunId ?? runs[0]?.id ?? null;

  useEffect(() => {
    if (!selectedRunId && runs[0]?.id) {
      setSelectedRunId(runs[0].id);
    }
  }, [runs, selectedRunId]);

  const detailQuery = useQuery({
    queryKey: ['jenga-reconciliation-detail', tenantId, activeRunId],
    queryFn: () => fetchJengaReconciliationRunDetail(tenantId, activeRunId!),
    enabled: Boolean(tenantId && activeRunId),
  });

  const runEodMutation = useMutation({
    mutationFn: () =>
      runJengaEndOfDayReconciliation({
        tenantId,
        fromDate,
        toDate,
      }),
    onSuccess: (detail) => {
      setSelectedRunId(detail.run.id);
      queryClient.setQueryData(['jenga-reconciliation-detail', tenantId, detail.run.id], detail);
      void queryClient.invalidateQueries({ queryKey: ['jenga-reconciliation-runs', tenantId] });
      toast.success(
        detail.run.status === 'RECONCILED'
          ? 'End-of-day statement reconciled with zero discrepancies.'
          : 'End-of-day statement fetched. Review flagged discrepancies below.'
      );
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Unable to run EOD reconciliation.');
    },
  });

  const resolveMutation = useMutation({
    mutationFn: (params: { itemId: string; note: string }) =>
      resolveJengaReconciliationItem({
        tenantId,
        itemId: params.itemId,
        note: params.note,
      }),
    onSuccess: () => {
      setResolvingItemId(null);
      setResolutionNote('');
      void queryClient.invalidateQueries({ queryKey: ['jenga-reconciliation-runs', tenantId] });
      if (activeRunId) {
        void queryClient.invalidateQueries({
          queryKey: ['jenga-reconciliation-detail', tenantId, activeRunId],
        });
      }
      toast.success('Reconciliation item marked resolved.');
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Could not resolve reconciliation item.');
    },
  });

  const activeDetail = detailQuery.data ?? null;
  const activeRun = activeDetail?.run ?? runs.find((r) => r.id === activeRunId) ?? null;
  const items = activeDetail?.items ?? [];
  const visibleItems = onlyExceptions
    ? items.filter((item) =>
        ['UNMATCHED_STATEMENT', 'MISSING_IN_STATEMENT', 'AMOUNT_MISMATCH'].includes(item.match_status)
      )
    : items;

  const isUnresolved = (item: JengaReconciliationItem) =>
    ['UNMATCHED_STATEMENT', 'MISSING_IN_STATEMENT', 'AMOUNT_MISMATCH'].includes(item.match_status);

  return (
    <div className="space-y-6">
      <Card className="paper-surface">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            Jenga Account Full Statement · End-of-Day Reconciliation
          </CardTitle>
          <CardDescription>
            Fetch the Equity settlement account full statement and match credits/debits against M-Pesa STK receipts, bank fee payments, and PesaLink payouts.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="recon-from-date">From date</Label>
              <Input
                id="recon-from-date"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="recon-to-date">To date</Label>
              <Input
                id="recon-to-date"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                className="flex-1"
                onClick={() => runEodMutation.mutate()}
                disabled={runEodMutation.isPending}
              >
                <RefreshCw className={`h-4 w-4 ${runEodMutation.isPending ? 'animate-spin' : ''}`} />
                {runEodMutation.isPending ? 'Reconciling…' : 'Run End-of-Day Reconciliation'}
              </Button>
            </div>
          </div>

          {runs.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <Label htmlFor="recon-run-select" className="text-xs text-muted-foreground">
                Saved runs:
              </Label>
              <select
                id="recon-run-select"
                value={activeRunId ?? ''}
                onChange={(e) => setSelectedRunId(e.target.value || null)}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {runs.map((run) => (
                  <option key={run.id} value={run.id}>
                    {run.from_date} to {run.to_date} · {run.status} ({run.total_statement_lines} lines)
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {activeRun ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Closing bank balance</p>
                <p className="tabular mt-1 text-xl font-semibold text-foreground">
                  {activeRun.closing_balance !== null
                    ? formatCurrency(activeRun.closing_balance, activeRun.currency)
                    : '—'}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Acct {activeRun.account_number}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Statement credits / debits</p>
                <p className="tabular mt-1 text-base font-semibold text-foreground">
                  +{formatCurrency(activeRun.statement_credits_total, activeRun.currency)} / -
                  {formatCurrency(activeRun.statement_debits_total, activeRun.currency)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {activeRun.total_statement_lines} statement lines
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Matched transactions</p>
                <p className="tabular mt-1 text-xl font-semibold text-foreground">
                  {activeRun.matched_count}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {activeRun.unmatched_statement_count} unmatched ·{' '}
                  {activeRun.missing_from_statement_count} missing
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">Run status</p>
                  <StatusBadge
                    label={activeRun.status === 'RECONCILED' ? 'Reconciled' : 'Variance flagged'}
                    tone={activeRun.status === 'RECONCILED' ? 'positive' : 'caution'}
                  />
                </div>
                <p className="tabular mt-1 text-xl font-semibold text-foreground">
                  {formatCurrency(activeRun.variance_amount, activeRun.currency)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Run {formatDateTime(activeRun.created_at)}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Statement vs Ledger Comparison</CardTitle>
                <CardDescription>
                  Review statement lines and resolve unexplained bank fees or timing differences.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={onlyExceptions ? 'outline' : 'default'}
                  onClick={() => setOnlyExceptions(false)}
                >
                  All lines ({items.length})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={onlyExceptions ? 'default' : 'outline'}
                  onClick={() => setOnlyExceptions(true)}
                >
                  Exceptions only ({items.filter(isUnresolved).length})
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {visibleItems.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">
                  No reconciliation lines match the current filter.
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  <table className="w-full min-w-max text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                        <th className="px-4 py-3 font-medium">Date</th>
                        <th className="px-4 py-3 font-medium">Reference</th>
                        <th className="px-4 py-3 font-medium">Description</th>
                        <th className="px-4 py-3 font-medium">Type</th>
                        <th className="px-4 py-3 text-right font-medium">Statement</th>
                        <th className="px-4 py-3 text-right font-medium">Ledger</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleItems.map((item) => {
                        const badge = MATCH_BADGE[item.match_status] ?? {
                          label: item.match_status,
                          tone: 'neutral' as const,
                        };
                        const refToQuery = item.statement_reference ?? item.matched_reference;
                        return (
                          <tr key={item.id} className="border-b border-border/60 last:border-0">
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {item.transaction_date ?? '—'}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-foreground">
                              {refToQuery ?? '—'}
                            </td>
                            <td className="max-w-xs px-4 py-3 text-xs">
                              <div className="text-foreground">{item.description}</div>
                              {item.resolution_note ? (
                                <div className="mt-0.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                                  Note: {item.resolution_note}
                                </div>
                              ) : null}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge
                                label={item.direction}
                                tone={item.direction === 'CREDIT' ? 'positive' : 'neutral'}
                              />
                            </td>
                            <td className="tabular px-4 py-3 text-right font-medium">
                              {item.source === 'STATEMENT'
                                ? formatCurrency(item.amount, activeRun.currency)
                                : '—'}
                            </td>
                            <td className="tabular px-4 py-3 text-right font-medium text-muted-foreground">
                              {item.ledger_amount !== null
                                ? formatCurrency(item.ledger_amount, activeRun.currency)
                                : '—'}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge label={badge.label} tone={badge.tone} />
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                {refToQuery ? (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setVerifyRef(refToQuery)}
                                  >
                                    <Search className="h-3.5 w-3.5" />
                                    Query
                                  </Button>
                                ) : null}
                                {isUnresolved(item) ? (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setResolvingItemId(item.id);
                                      setResolutionNote('');
                                    }}
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Resolve
                                  </Button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {resolvingItemId ? (
            <Card className="border-primary/40 bg-primary/5">
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="recon-resolve-note">Discrepancy resolution note</Label>
                  <Input
                    id="recon-resolve-note"
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    placeholder="e.g. Posted monthly excise duty & maintenance fee to 5000 Expenses"
                    maxLength={300}
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setResolvingItemId(null);
                      setResolutionNote('');
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    disabled={resolveMutation.isPending || resolutionNote.trim().length < 3}
                    onClick={() =>
                      resolveMutation.mutate({
                        itemId: resolvingItemId,
                        note: resolutionNote.trim(),
                      })
                    }
                  >
                    {resolveMutation.isPending ? 'Saving…' : 'Confirm resolution'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}

      <JengaTransactionQueryDialog
        open={Boolean(verifyRef)}
        onOpenChange={(open) => {
          if (!open) setVerifyRef(null);
        }}
        tenantId={tenantId}
        initialReference={verifyRef ?? ''}
        onRecovered={() => {
          void queryClient.invalidateQueries({ queryKey: ['jenga-reconciliation-runs', tenantId] });
        }}
      />
    </div>
  );
}
