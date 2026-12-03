import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertOctagon, CheckCircle2, RefreshCw } from 'lucide-react';
import { LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { MoneyDisplay } from '@/components/wallets/MoneyDisplay';
import { WalletAccessDenied } from '@/components/wallets/WalletAccessDenied';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { useSchoolSettings } from '@/hooks/use-school-settings';
import { reconcileWallets } from '@/lib/api';
import { getWalletErrorMessage } from '@/lib/wallet-errors';
import { walletKeys } from '@/lib/wallet-keys';

export default function AdminWalletsReconcilePage() {
  const { canWallet } = useWorkspace();
  const { timezone } = useSchoolSettings();
  const canReconcile = canWallet('WALLET_RECONCILE');

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: walletKeys.reconcile(),
    queryFn: reconcileWallets,
    enabled: canReconcile,
  });

  const drifts = useMemo(() => data?.drifts ?? [], [data?.drifts]);
  const pagination = usePagination(drifts);

  if (!canReconcile) {
    return (
      <WalletAccessDenied
        title="Platform admin access required"
        message="Wallet reconciliation diagnostics are restricted to platform administrators."
        fallbackTo="/"
        fallbackLabel="Back to dashboard"
      />
    );
  }

  const formatRunTime = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: timezone,
    }).format(d);
  };

  const lastRunTime = formatRunTime(data?.checked_at);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform Diagnostics"
        title="Wallet reconciliation"
        description="Read-only integrity check comparing cached wallet balances against append-only ledger totals."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            Re-run check
          </Button>
        }
      />

      {isLoading ? (
        <LoadingBlock label="Running wallet reconciliation" />
      ) : isError ? (
        <Alert variant="destructive">
          <AlertOctagon className="h-4 w-4" />
          <AlertTitle>Reconciliation failed</AlertTitle>
          <AlertDescription>{getWalletErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : drifts.length === 0 ? (
        <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
          <CardContent className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" strokeWidth={1.75} />
            </div>
            <p className="text-sm font-semibold text-foreground">
              All wallets reconcile. Last run: {lastRunTime}.
            </p>
            <p className="max-w-md text-xs text-muted-foreground">
              Every cached wallet balance matches the sum of its append-only ledger transactions.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <Alert variant="destructive" role="alert">
            <AlertOctagon className="h-4 w-4" />
            <AlertTitle>Ledger drift detected</AlertTitle>
            <AlertDescription>
              Ledger drift detected. Do not attempt to fix from this page. Escalate to platform.
            </AlertDescription>
          </Alert>

          <Card className="overflow-hidden rounded-2xl border-border/80 bg-card shadow-xs">
            <CardHeader className="border-b border-border/60 px-5 py-4">
              <CardTitle className="text-base">
                Discrepancies detected ({drifts.length}) · Last run: {lastRunTime}
              </CardTitle>
            </CardHeader>
            <div className="w-full overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>wallet_id</TableHead>
                    <TableHead>guardian</TableHead>
                    <TableHead className="text-right">balance_cents</TableHead>
                    <TableHead className="text-right">ledger_balance</TableHead>
                    <TableHead className="text-right">delta</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagination.pageItems.map((row) => (
                    <TableRow key={row.wallet_id}>
                      <TableCell className="font-mono text-xs">{row.wallet_id}</TableCell>
                      <TableCell className="font-medium">{row.guardian_name}</TableCell>
                      <TableCell className="text-right">
                        <MoneyDisplay cents={row.balance_cents} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyDisplay cents={row.ledger_balance_cents} />
                      </TableCell>
                      <TableCell className="text-right font-semibold">
                        <MoneyDisplay
                          cents={Math.abs(row.delta_cents)}
                          showSign={row.delta_cents >= 0 ? 'CREDIT' : 'DEBIT'}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <TablePagination
              page={pagination.page}
              pageSize={pagination.pageSize}
              totalItems={pagination.totalItems}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
              itemLabel="discrepancies"
              className="px-5"
            />
          </Card>
        </div>
      )}
    </div>
  );
}
