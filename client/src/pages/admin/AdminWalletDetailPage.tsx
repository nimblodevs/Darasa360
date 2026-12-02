import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChevronDown,
  Download,
  Loader2,
  Mail,
  MinusCircle,
  Phone,
  PlusCircle,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge, STUDENT_STATUS_TONE } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatMoneyCents } from '@/lib/wallet-format';
import { TransactionRow } from '@/components/wallets/TransactionRow';
import { WalletAccessDenied } from '@/components/wallets/WalletAccessDenied';
import { WalletBalanceCard } from '@/components/wallets/WalletBalanceCard';
import { WalletPaymentDialog } from '@/components/wallets/WalletPaymentDialog';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { useSchoolSettings } from '@/hooks/use-school-settings';
import {
  fetchAdminWalletDetail,
  fetchAllAdminWalletTransactionsForCsv,
  type WalletTransactionCursor,
} from '@/lib/api';
import { downloadCsv, type ExportColumn } from '@/lib/export';
import { STUDENT_STATUS_LABEL } from '@/lib/format';
import { getWalletErrorMessage } from '@/lib/wallet-errors';
import { walletKeys } from '@/lib/wallet-keys';
import type { WalletTransaction } from '@/types/types';

const PAGE_SIZE = 25;

export default function AdminWalletDetailPage() {
  const { parentId = '' } = useParams<{ parentId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { canWallet } = useWorkspace();
  const { currency, locale, timezone } = useSchoolSettings();

  const canReadAll = canWallet('WALLET_READ_ALL');
  const canCredit = canWallet('WALLET_CREDIT');
  const canDebit = canWallet('WALLET_DEBIT');

  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const {
    data,
    isLoading,
    isFetching,
    isError,
    error,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: walletKeys.detail(parentId),
    queryFn: ({ pageParam }) =>
      fetchAdminWalletDetail({
        parentId,
        cursor: (pageParam as WalletTransactionCursor | null) ?? null,
        limit: PAGE_SIZE,
      }),
    initialPageParam: null as WalletTransactionCursor | null,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
    enabled: canReadAll && Boolean(parentId),
  });

  const firstPage = data?.pages[0];
  const guardian = firstPage?.guardian;
  const wallet = firstPage?.wallet;
  const children = firstPage?.children ?? [];

  const transactions = useMemo(
    () => data?.pages.flatMap((page) => page.transactions) ?? [],
    [data]
  );

  if (!canReadAll) {
    return (
      <WalletAccessDenied
        message="You do not have permission to view guardian wallet details."
        fallbackTo="/wallet"
        fallbackLabel="Back to my wallet"
      />
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Finance · Wallets" title="Guardian wallet" description="Loading wallet details." />
        <LoadingBlock label="Loading wallet record" />
      </div>
    );
  }

  if (isError || !guardian || !wallet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Finance · Wallets"
          title="Guardian wallet"
          actions={
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/wallets">
                <ArrowLeft className="h-4 w-4" />
                All wallets
              </Link>
            </Button>
          }
        />
        <Card className="rounded-2xl border-border/80 bg-card">
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm text-destructive">
              {isError ? getWalletErrorMessage(error) : 'Guardian wallet could not be found.'}
            </p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const guardianFullName = `${guardian.first_name} ${guardian.last_name}`;

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const rows = await fetchAllAdminWalletTransactionsForCsv(parentId);
      if (rows.length === 0) {
        toast.info('No transactions to export.');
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
      downloadCsv(`wallet-${guardianFullName.toLowerCase().replace(/\s+/g, '-')}-${stamp}.csv`, columns, rows);
      toast.success(`Exported ${rows.length} ledger rows to CSV.`);
    } catch (err) {
      toast.error(getWalletErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance · Wallets"
        title={guardianFullName}
        description="Prepaid wallet ledger, linked students, and manual bursar adjustments."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/wallets">
                <ArrowLeft className="h-4 w-4" />
                All wallets
              </Link>
            </Button>

            {canCredit || canDebit ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm">
                    Adjust
                    <ChevronDown className="ml-1.5 h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {canCredit ? (
                    <DropdownMenuItem
                      onSelect={() =>
                        navigate(`/admin/wallets/${parentId}/credit`, {
                          state: { backgroundLocation: location },
                        })
                      }
                    >
                      <PlusCircle className="mr-2 h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      Credit wallet
                    </DropdownMenuItem>
                  ) : null}
                  {canDebit ? (
                    <DropdownMenuItem
                      onSelect={() =>
                        navigate(`/admin/wallets/${parentId}/debit`, {
                          state: { backgroundLocation: location },
                        })
                      }
                    >
                      <MinusCircle className="mr-2 h-4 w-4 text-rose-600 dark:text-rose-400" />
                      Debit wallet
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-4">
          <WalletBalanceCard
            balanceCents={wallet.balance_cents}
            updatedAt={wallet.updated_at}
            lowBalanceThresholdCents={wallet.low_balance_threshold_cents}
            showSettleCta={false}
            onRefreshClick={() => void refetch()}
            isRefreshing={isFetching}
          />

          <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
            <CardHeader className="border-b border-border/60 px-5 py-4">
              <CardTitle className="text-base">Guardian profile</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-5 text-sm">
              <div className="flex items-center gap-2.5 text-muted-foreground">
                <Phone className="h-4 w-4 shrink-0" />
                <span className="text-foreground">{guardian.phone || '—'}</span>
              </div>
              <div className="flex items-center gap-2.5 text-muted-foreground">
                <Mail className="h-4 w-4 shrink-0" />
                <span className="truncate text-foreground">{guardian.email || '—'}</span>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between border-b border-border/60 px-5 py-4">
              <CardTitle className="text-base">Linked students</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="divide-y divide-border/60 p-0">
              {children.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">No students linked to this guardian.</p>
              ) : (
                children.map((child) => (
                  <div key={child.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <Link
                        to={`/students/${child.id}`}
                        className="truncate text-sm font-medium text-primary underline-offset-2 hover:underline"
                      >
                        {child.first_name} {child.last_name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {child.admission_number} · {child.relationship}
                      </p>
                    </div>
                    <StatusBadge
                      label={STUDENT_STATUS_LABEL[child.status]}
                      tone={STUDENT_STATUS_TONE[child.status]}
                    />
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-8">
          <Card className="overflow-hidden rounded-2xl border-border/80 bg-card shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
              <div>
                <CardTitle className="text-base">Wallet ledger</CardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Immutable chronological record of credits and debits.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleExportCsv()}
                disabled={exporting || transactions.length === 0}
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Export CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {transactions.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="No transactions yet"
                    description="Manual credits, debits, and guardian invoice settlements will appear here."
                  />
                </div>
              ) : (
                <>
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
                  {hasNextPage ? (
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
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <WalletPaymentDialog
        paymentId={selectedPaymentId}
        onClose={() => setSelectedPaymentId(null)}
      />
    </div>
  );
}
