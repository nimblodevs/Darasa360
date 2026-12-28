import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatMoneyCents } from '@/lib/wallet-format';
import { TransactionRow } from '@/components/wallets/TransactionRow';
import { WalletAccessDenied } from '@/components/wallets/WalletAccessDenied';
import { WalletPaymentDialog } from '@/components/wallets/WalletPaymentDialog';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { useSchoolSettings } from '@/hooks/use-school-settings';
import {
  fetchAcademicTerms,
  fetchAllMyWalletTransactionsForCsv,
  fetchMyWalletTransactions,
  type WalletTransactionCursor,
} from '@/lib/api';
import { downloadCsv, type ExportColumn } from '@/lib/export';
import { getWalletErrorMessage } from '@/lib/wallet-errors';
import { walletKeys } from '@/lib/wallet-keys';
import type { WalletTransaction, WalletTransactionType } from '@/types/types';

type DatePreset = 'current-term' | 'last-30' | 'all' | 'custom';
const MAX_DISPLAY_ROWS = 500;
const PAGE_SIZE = 25;

export default function WalletTransactionsPage() {
  const { guardian, canWallet, isPlatformAdmin } = useWorkspace();
  const { currency, locale, timezone } = useSchoolSettings();
  const canReadOwn = canWallet('WALLET_READ_OWN') || isPlatformAdmin;
  const parentId = guardian?.id ?? 'none';

  const [preset, setPreset] = useState<DatePreset>('current-term');
  const [typeFilter, setTypeFilter] = useState<WalletTransactionType | 'ALL'>('ALL');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const { data: terms = [] } = useQuery({
    queryKey: ['academic-terms'],
    queryFn: fetchAcademicTerms,
    enabled: canReadOwn,
  });

  const currentTerm = useMemo(
    () => terms.find((t) => t.is_current) ?? terms[terms.length - 1] ?? null,
    [terms]
  );

  const dateBounds = useMemo(() => {
    if (preset === 'current-term') {
      if (!currentTerm) {
        return { from: null, to: null };
      }
      return {
        from: `${currentTerm.start_date}T00:00:00.000Z`,
        to: `${currentTerm.end_date}T23:59:59.999Z`,
      };
    }
    if (preset === 'last-30') {
      const now = new Date();
      const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      return {
        from: start.toISOString(),
        to: now.toISOString(),
      };
    }
    if (preset === 'custom') {
      return {
        from: customFrom ? `${customFrom}T00:00:00.000Z` : null,
        to: customTo ? `${customTo}T23:59:59.999Z` : null,
      };
    }
    return { from: null, to: null };
  }, [preset, currentTerm, customFrom, customTo]);

  const filterParams = useMemo(
    () => ({
      type: typeFilter,
      from: dateBounds.from,
      to: dateBounds.to,
    }),
    [typeFilter, dateBounds.from, dateBounds.to]
  );

  const {
    data,
    isLoading,
    isError,
    error,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: walletKeys.transactions(parentId, filterParams),
    queryFn: ({ pageParam }) =>
      fetchMyWalletTransactions({
        cursor: (pageParam as WalletTransactionCursor | null) ?? null,
        limit: PAGE_SIZE,
        type: filterParams.type,
        from: filterParams.from,
        to: filterParams.to,
      }),
    initialPageParam: null as WalletTransactionCursor | null,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
    enabled: canReadOwn && Boolean(guardian),
  });

  const transactions = useMemo(() => {
    const flattened = data?.pages.flatMap((page) => page.items) ?? [];
    return flattened.slice(0, MAX_DISPLAY_ROWS);
  }, [data]);

  const hitCap = transactions.length >= MAX_DISPLAY_ROWS;

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const rows = await fetchAllMyWalletTransactionsForCsv({
        type: filterParams.type,
        from: filterParams.from,
        to: filterParams.to,
      });
      if (rows.length === 0) {
        toast.info('No transactions match these filters.');
        return;
      }
      const columns: ExportColumn<WalletTransaction>[] = [
        {
          header: 'Date (EAT)',
          value: (row) =>
            new Intl.DateTimeFormat('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
              timeZone: timezone,
            }).format(new Date(row.created_at)),
        },
        { header: 'Type', value: (row) => row.type },
        {
          header: 'Amount',
          value: (row) =>
            `${row.type === 'CREDIT' ? '+' : '-'}${formatMoneyCents(row.amount_cents, currency, locale)}`,
        },
        {
          header: 'Balance After',
          value: (row) => formatMoneyCents(row.balance_after_cents, currency, locale),
        },
        { header: 'Reason', value: (row) => row.reason_code },
        { header: 'Description', value: (row) => row.description },
      ];
      const stamp = new Date().toISOString().slice(0, 10);
      downloadCsv(`wallet-transactions-${stamp}.csv`, columns, rows);
      toast.success(`Exported ${rows.length} wallet transactions to CSV.`);
    } catch (err) {
      toast.error(getWalletErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  if (!canReadOwn) {
    return (
      <WalletAccessDenied
        message="You do not have permission to view guardian wallet transactions."
        fallbackTo="/"
        fallbackLabel="Back to dashboard"
      />
    );
  }

  if (!guardian) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Guardian Wallet"
          title="Transaction history"
          description="Super administrator view — no guardian record is attached to this login."
        />
        <EmptyState
          title="No personal guardian ledger linked"
          description="Select a guardian in Student Wallets to inspect their transaction history and record credits or debits."
          action={
            <Button asChild size="sm">
              <Link to="/admin/wallets">Open Student Wallets</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Guardian Wallet"
        title="Transaction history"
        description="Append-only ledger of all wallet top-ups, adjustments, and invoice settlements."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/wallet">
                <ArrowLeft className="h-4 w-4" />
                Back to wallet
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleExportCsv()}
              disabled={exporting || isLoading}
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Export CSV
            </Button>
          </div>
        }
      />

      <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
        <CardHeader className="border-b border-border/60 px-5 py-4">
          <CardTitle className="text-base">Filters</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3 p-5">
          <div className="space-y-1">
            <label htmlFor="tx-period" className="text-xs font-medium text-muted-foreground">
              Period
            </label>
            <select
              id="tx-period"
              aria-label="Filter by period"
              value={preset}
              onChange={(e) => setPreset(e.target.value as DatePreset)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="current-term">
                Current term{currentTerm ? ` (${currentTerm.name})` : ''}
              </option>
              <option value="last-30">Last 30 days</option>
              <option value="all">All dates</option>
              <option value="custom">Custom range</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="tx-type" className="text-xs font-medium text-muted-foreground">
              Type
            </label>
            <select
              id="tx-type"
              aria-label="Filter by transaction type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as WalletTransactionType | 'ALL')}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="ALL">All</option>
              <option value="CREDIT">Credits</option>
              <option value="DEBIT">Debits</option>
            </select>
          </div>

          {preset === 'custom' ? (
            <>
              <div className="space-y-1">
                <label htmlFor="tx-from" className="text-xs font-medium text-muted-foreground">
                  From
                </label>
                <Input
                  id="tx-from"
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="h-9 w-40"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="tx-to" className="text-xs font-medium text-muted-foreground">
                  To
                </label>
                <Input
                  id="tx-to"
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="h-9 w-40"
                />
              </div>
            </>
          ) : null}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setPreset('current-term');
              setTypeFilter('ALL');
              setCustomFrom('');
              setCustomTo('');
            }}
          >
            Reset
          </Button>
        </CardContent>
      </Card>

      {hitCap ? (
        <Alert>
          <AlertDescription>
            Showing the maximum of {MAX_DISPLAY_ROWS} loaded rows. Refine your filters to see more.
          </AlertDescription>
        </Alert>
      ) : null}

      {isLoading ? (
        <LoadingBlock label="Loading wallet transactions" />
      ) : isError ? (
        <Card className="rounded-2xl border-border/80 bg-card">
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm text-destructive">{getWalletErrorMessage(error)}</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : transactions.length === 0 ? (
        <EmptyState
          title="No matching transactions"
          description="Try broadening your period or switching the transaction type filter."
        />
      ) : (
        <Card className="overflow-hidden rounded-2xl border-border/80 bg-card shadow-xs">
          <CardContent className="p-0">
            {transactions.map((tx) => (
              <TransactionRow
                key={tx.id}
                id={tx.id}
                type={tx.type}
                amountCents={tx.amount_cents}
                balanceAfterCents={tx.balance_after_cents}
                description={tx.description}
                relatedPaymentId={tx.related_payment_id}
                createdAt={tx.created_at}
                onPaymentClick={setSelectedPaymentId}
              />
            ))}
          </CardContent>
          {hasNextPage && !hitCap ? (
            <div className="flex justify-center border-t border-border/60 p-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
              >
                {isFetchingNextPage ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : null}
                Load more
              </Button>
            </div>
          ) : null}
        </Card>
      )}

      <WalletPaymentDialog
        paymentId={selectedPaymentId}
        onClose={() => setSelectedPaymentId(null)}
      />
    </div>
  );
}
