import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search, ShieldCheck } from 'lucide-react';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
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
import { fetchAdminWallets } from '@/lib/api';
import { getWalletErrorMessage } from '@/lib/wallet-errors';
import { walletKeys } from '@/lib/wallet-keys';

const PAGE_SIZE = 25;

function parseMajorToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

export default function AdminWalletsPage() {
  const { canWallet, isPlatformAdmin, tenant } = useWorkspace();
  const { currency, timezone } = useSchoolSettings();
  const canReadAll = canWallet('WALLET_READ_ALL');
  const canReconcile = canWallet('WALLET_RECONCILE');
  const missingTenantContext = isPlatformAdmin && !tenant;

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [minMajor, setMinMajor] = useState('');
  const [maxMajor, setMaxMajor] = useState('');
  const [lowBalanceOnly, setLowBalanceOnly] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPageIndex(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const minBalanceCents = parseMajorToCents(minMajor);
  const maxBalanceCents = parseMajorToCents(maxMajor);

  const queryParams = {
    search: debouncedSearch,
    minBalanceCents,
    maxBalanceCents,
    lowBalanceOnly,
    limit: PAGE_SIZE,
    offset: pageIndex * PAGE_SIZE,
  };

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: walletKeys.adminList(queryParams),
    queryFn: () => fetchAdminWallets(queryParams),
    enabled: canReadAll && !missingTenantContext,
  });

  if (!canReadAll) {
    return (
      <WalletAccessDenied
        message="You do not have permission to view student and guardian wallets."
        fallbackTo="/wallet"
        fallbackLabel="Go to my wallet"
      />
    );
  }

  if (missingTenantContext) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Finance · Wallets"
          title="Student wallets"
          description="Select a school to inspect guardian prepaid balances and transaction ledgers."
          actions={
            canReconcile ? (
              <Button asChild variant="outline" size="sm">
                <Link to="/admin/wallets/reconcile">
                  <ShieldCheck className="h-4 w-4" />
                  Reconcile
                </Link>
              </Button>
            ) : null
          }
        />
        <EmptyState
          title="No school selected"
          description="Choose a school from the school switcher above or open School Directory to view its student and guardian wallets."
          action={
            <Button asChild size="sm">
              <Link to="/schools">Open School Directory</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const items = data?.items ?? [];
  const totalCount = data?.total_count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const formatLastTx = (iso: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: timezone,
    }).format(d);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance · Wallets"
        title="Student wallets"
        description="Review guardian prepaid balances, inspect transaction ledgers, and perform audited adjustments."
        actions={
          canReconcile ? (
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/wallets/reconcile">
                <ShieldCheck className="h-4 w-4" />
                Reconcile
              </Link>
            </Button>
          ) : null
        }
      />

      <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
        <CardHeader className="border-b border-border/60 px-5 py-4">
          <CardTitle className="text-base">Directory filters</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-4 p-5">
          <div className="min-w-[220px] flex-1 space-y-1">
            <label htmlFor="wallet-search" className="text-xs font-medium text-muted-foreground">
              Search guardian
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="wallet-search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Name or phone number"
                className="pl-9"
              />
            </div>
          </div>

          <div className="w-36 space-y-1">
            <label htmlFor="wallet-min" className="text-xs font-medium text-muted-foreground">
              Min balance ({currency})
            </label>
            <Input
              id="wallet-min"
              type="number"
              min="0"
              step="0.01"
              value={minMajor}
              onChange={(e) => {
                setMinMajor(e.target.value);
                setPageIndex(0);
              }}
              placeholder="0.00"
            />
          </div>

          <div className="w-36 space-y-1">
            <label htmlFor="wallet-max" className="text-xs font-medium text-muted-foreground">
              Max balance ({currency})
            </label>
            <Input
              id="wallet-max"
              type="number"
              min="0"
              step="0.01"
              value={maxMajor}
              onChange={(e) => {
                setMaxMajor(e.target.value);
                setPageIndex(0);
              }}
              placeholder="Any"
            />
          </div>

          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 text-sm">
            <Checkbox
              checked={lowBalanceOnly}
              onCheckedChange={(checked) => {
                setLowBalanceOnly(checked === true);
                setPageIndex(0);
              }}
            />
            <span>Low balance only</span>
          </label>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchInput('');
              setDebouncedSearch('');
              setMinMajor('');
              setMaxMajor('');
              setLowBalanceOnly(false);
              setPageIndex(0);
            }}
          >
            Reset
          </Button>
        </CardContent>
      </Card>

      {isLoading ? (
        <LoadingBlock label="Loading guardian wallets" />
      ) : isError ? (
        <Card className="rounded-2xl border-border/80 bg-card">
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm text-destructive">{getWalletErrorMessage(error)}</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <EmptyState
          title="No guardian wallets found"
          description="No wallets match your current search or balance filters."
        />
      ) : (
        <Card className="overflow-hidden rounded-2xl border-border/80 bg-card shadow-xs">
          <div className="w-full overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Guardian</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead className="text-right">Children</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead>Last transaction</TableHead>
                  <TableHead>Flag</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.wallet_id}>
                    <TableCell className="font-medium">
                      <Link
                        to={`/admin/wallets/${item.guardian_id}`}
                        className="text-primary underline-offset-2 hover:underline"
                      >
                        {item.guardian_name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{item.phone || '—'}</TableCell>
                    <TableCell className="tabular text-right">{item.children_count}</TableCell>
                    <TableCell className="text-right font-semibold">
                      {item.balance_cents === 0 ? (
                        <span className="font-normal text-muted-foreground">No balance</span>
                      ) : (
                        <MoneyDisplay cents={item.balance_cents} />
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatLastTx(item.last_transaction_at)}
                    </TableCell>
                    <TableCell>
                      {item.is_low_balance ? (
                        <Badge
                          variant="outline"
                          className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                        >
                          Low balance
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-border/60 px-5 py-3">
            <p className="text-xs text-muted-foreground">
              Showing {pageIndex * PAGE_SIZE + 1}–{Math.min((pageIndex + 1) * PAGE_SIZE, totalCount)} of{' '}
              {totalCount}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pageIndex === 0}
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pageIndex + 1 >= totalPages}
                onClick={() => setPageIndex((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
