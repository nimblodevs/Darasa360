import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Eye, Landmark, Scale, Search, TrendingUp, Wallet, X } from 'lucide-react';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { ExportButton } from '@/components/common/ExportButton';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import {
  FinanceAccessDenied,
  FinanceErrorCard,
  FinanceSummaryCard,
} from '@/components/finance/FinanceShared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  fetchAccounts,
  fetchFinanceAccountMappings,
  fetchFinanceSettings,
  fetchJournalEntries,
  fetchJournalLines,
} from '@/lib/api';
import type { ExportColumn } from '@/lib/export';
import { ACCOUNT_TYPE_LABEL, formatCurrency, formatDate } from '@/lib/format';
import type {
  Account,
  AccountType,
  FinanceAccountMapping,
  FinanceSettings,
  JournalEntry,
  JournalLine,
} from '@/types/types';

interface AccountTrialRow extends Account {
  debits: number;
  credits: number;
  netBalance: number;
  postingCount: number;
}

const ACCOUNT_TYPES: ('ALL' | AccountType)[] = [
  'ALL',
  'ASSET',
  'LIABILITY',
  'EQUITY',
  'INCOME',
  'EXPENSE',
];

export default function ChartOfAccountsPage() {
  const { can, currentBranchId, scopedBranches, branchName } = useWorkspace();
  const hasAccess = can('finance');

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [mappings, setMappings] = useState<FinanceAccountMapping[]>([]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [lines, setLines] = useState<JournalLine[]>([]);
  const [settings, setSettings] = useState<FinanceSettings | null>(null);
  const [loading, setLoading] = useState(hasAccess);
  const [error, setError] = useState<string | null>(null);

  const [primaryTab, setPrimaryTab] = useState<'chart' | 'trial-balance'>('chart');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | AccountType>('ALL');
  const [inspectAccountId, setInspectAccountId] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    const [nextAccounts, nextMappings, nextEntries, nextLines, nextSettings] = await Promise.all([
      fetchAccounts(),
      fetchFinanceAccountMappings(),
      fetchJournalEntries(),
      fetchJournalLines(),
      fetchFinanceSettings(),
    ]);
    return { nextAccounts, nextMappings, nextEntries, nextLines, nextSettings };
  }, []);

  const load = useCallback(async () => {
    if (!hasAccess) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAll();
      setAccounts(data.nextAccounts);
      setMappings(data.nextMappings);
      setEntries(data.nextEntries);
      setLines(data.nextLines);
      setSettings(data.nextSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load chart of accounts.');
    } finally {
      setLoading(false);
    }
  }, [hasAccess, fetchAll]);

  useEffect(() => {
    if (!hasAccess) return;
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setAccounts(data.nextAccounts);
        setMappings(data.nextMappings);
        setEntries(data.nextEntries);
        setLines(data.nextLines);
        setSettings(data.nextSettings);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load chart of accounts.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hasAccess, fetchAll]);

  const baseCurrency = useMemo(() => {
    if (settings?.base_currency) return settings.base_currency;
    if (currentBranchId !== ALL_BRANCHES) {
      return scopedBranches.find((b) => b.id === currentBranchId)?.currency ?? 'KES';
    }
    return scopedBranches[0]?.currency ?? 'KES';
  }, [settings, currentBranchId, scopedBranches]);

  const scopedEntries = useMemo(
    () => entries.filter((entry) => inScope(entry.branch_id, currentBranchId)),
    [entries, currentBranchId]
  );

  const entryMap = useMemo(
    () => new Map(scopedEntries.map((entry) => [entry.id, entry])),
    [scopedEntries]
  );

  const trialRows = useMemo<AccountTrialRow[]>(() => {
    const totals = new Map<string, { debits: number; credits: number; count: number }>();
    lines.forEach((line) => {
      if (!entryMap.has(line.entry_id)) return;
      const current = totals.get(line.account_id) ?? { debits: 0, credits: 0, count: 0 };
      current.debits += Number(line.debit ?? 0);
      current.credits += Number(line.credit ?? 0);
      current.count += 1;
      totals.set(line.account_id, current);
    });

    return accounts.map((account) => {
      const agg = totals.get(account.id) ?? { debits: 0, credits: 0, count: 0 };
      const netBalance =
        account.normal_balance === 'DEBIT'
          ? agg.debits - agg.credits
          : agg.credits - agg.debits;
      return {
        ...account,
        debits: agg.debits,
        credits: agg.credits,
        netBalance,
        postingCount: agg.count,
      };
    });
  }, [accounts, lines, entryMap]);

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return trialRows.filter((row) => {
      if (typeFilter !== 'ALL' && row.account_type !== typeFilter) return false;
      if (!term) return true;
      return `${row.code} ${row.name} ${ACCOUNT_TYPE_LABEL[row.account_type]}`
        .toLowerCase()
        .includes(term);
    });
  }, [trialRows, typeFilter, search]);

  const summary = useMemo(() => {
    const totalDebits = trialRows.reduce((sum, row) => sum + row.debits, 0);
    const totalCredits = trialRows.reduce((sum, row) => sum + row.credits, 0);
    const receivableAccountId = mappings.find((m) => m.mapping_key === 'FEE_RECEIVABLE')?.account_id;
    const incomeAccountId = mappings.find((m) => m.mapping_key === 'FEE_INCOME')?.account_id;
    const receivable = trialRows.find((r) => r.id === receivableAccountId)?.netBalance ?? 0;
    const income = trialRows.find((r) => r.id === incomeAccountId)?.netBalance ?? 0;
    return {
      activeCount: accounts.filter((a) => a.is_active).length,
      totalDebits,
      totalCredits,
      balanced: Math.abs(totalDebits - totalCredits) < 0.01,
      receivable,
      income,
    };
  }, [trialRows, mappings, accounts]);

  const exportColumns = useMemo<ExportColumn<AccountTrialRow>[]>(
    () => [
      { header: 'Code', value: (row) => row.code, width: 12 },
      { header: 'Account name', value: (row) => row.name, width: 28 },
      { header: 'Type', value: (row) => ACCOUNT_TYPE_LABEL[row.account_type], width: 14 },
      { header: 'Normal balance', value: (row) => row.normal_balance, width: 16 },
      { header: 'Debits', value: (row) => row.debits, width: 14 },
      { header: 'Credits', value: (row) => row.credits, width: 14 },
      { header: 'Net balance', value: (row) => row.netBalance, width: 16 },
      { header: 'Status', value: (row) => (row.is_active ? 'Active' : 'Inactive'), width: 12 },
    ],
    []
  );

  const inspectedAccount = inspectAccountId
    ? trialRows.find((row) => row.id === inspectAccountId) ?? null
    : null;

  const inspectedLines = useMemo(() => {
    if (!inspectedAccount) return [];
    return lines
      .filter((line) => line.account_id === inspectedAccount.id && entryMap.has(line.entry_id))
      .map((line) => ({
        line,
        entry: entryMap.get(line.entry_id)!,
      }))
      .sort((a, b) => b.entry.entry_date.localeCompare(a.entry.entry_date));
  }, [inspectedAccount, lines, entryMap]);

  const rowsPagination = usePagination(filteredRows);
  const inspectedLinesPagination = usePagination(inspectedLines);

  const groupedTrialBalance = useMemo(() => {
    const groups: AccountType[] = ['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'];
    return groups.map((groupType) => {
      const groupRows = trialRows.filter((r) => r.account_type === groupType);
      return {
        type: groupType,
        label: ACCOUNT_TYPE_LABEL[groupType],
        rows: groupRows,
        debits: groupRows.reduce((s, r) => s + r.debits, 0),
        credits: groupRows.reduce((s, r) => s + r.credits, 0),
        net: groupRows.reduce((s, r) => s + r.netBalance, 0),
      };
    });
  }, [trialRows]);

  if (!hasAccess) {
    return <FinanceAccessDenied title="Chart of accounts" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Chart of accounts"
        description={`Account structure and trial balance for ${branchName(
          currentBranchId === ALL_BRANCHES ? null : currentBranchId
        )}.`}
        actions={
          <>
            <ExportButton
              filename="chart-of-accounts-trial-balance"
              sheetName="Trial balance"
              columns={exportColumns}
              rows={filteredRows}
              disabled={loading}
            />
            <Button variant="outline" size="sm" asChild>
              <Link to="/finance/ledger">
                <BookOpen className="h-4 w-4" />
                General ledger
              </Link>
            </Button>
          </>
        }
      />

      {loading ? (
        <LoadingBlock label="Loading chart of accounts" />
      ) : error ? (
        <FinanceErrorCard
          title="Could not load chart of accounts"
          error={error}
          onRetry={() => void load()}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <FinanceSummaryCard
              label="Active accounts"
              value={String(summary.activeCount)}
              hint={`${accounts.length} total ledger accounts`}
              icon={Landmark}
            />
            <FinanceSummaryCard
              label="Trial balance"
              value={formatCurrency(summary.totalDebits, baseCurrency)}
              hint={
                summary.balanced
                  ? `Balanced (Dr = Cr ${formatCurrency(summary.totalCredits, baseCurrency)})`
                  : `Out of balance by ${formatCurrency(
                      Math.abs(summary.totalDebits - summary.totalCredits),
                      baseCurrency
                    )}`
              }
              icon={Scale}
            />
            <FinanceSummaryCard
              label="Fees receivable"
              value={formatCurrency(summary.receivable, baseCurrency)}
              hint="Net open student fee balance"
              icon={Wallet}
            />
            <FinanceSummaryCard
              label="Fees income"
              value={formatCurrency(summary.income, baseCurrency)}
              hint="Recognized tuition revenue"
              icon={TrendingUp}
            />
          </div>

          {inspectedAccount ? (
            <Card
              role="region"
              aria-label={`Account activity ${inspectedAccount.code} ${inspectedAccount.name}`}
              className="border-forest/30 bg-card"
            >
              <CardHeader className="border-b border-border bg-page/40 pb-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      Account activity inspector
                    </p>
                    <CardTitle className="mt-0.5 text-base font-semibold text-foreground">
                      {inspectedAccount.code} · {inspectedAccount.name}
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {ACCOUNT_TYPE_LABEL[inspectedAccount.account_type]} account (
                      {inspectedAccount.normal_balance === 'DEBIT' ? 'Debit' : 'Credit'} normal
                      balance) · Net{' '}
                      <span className="font-semibold tabular-nums text-foreground">
                        {formatCurrency(inspectedAccount.netBalance, baseCurrency)}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" asChild className="whitespace-nowrap">
                      <Link to="/finance/ledger">Open General ledger</Link>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setInspectAccountId(null)}
                      aria-label={`Close activity for ${inspectedAccount.code} ${inspectedAccount.name}`}
                      className="h-8 w-8"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 p-4">
                {inspectedLines.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No journal lines have posted to this account in the current scope.
                  </p>
                ) : (
                  <>
                    <div className="w-full overflow-x-auto rounded-lg border border-border">
                      <table className="w-full min-w-max text-sm">
                        <thead>
                          <tr className="border-b border-border bg-page/60 text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            <th className="whitespace-nowrap px-3 py-2.5 font-medium">Date</th>
                            <th className="whitespace-nowrap px-3 py-2.5 font-medium">Entry no.</th>
                            <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                              Description
                            </th>
                            <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                              Debit
                            </th>
                            <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                              Credit
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {inspectedLinesPagination.pageItems.map(({ line, entry }) => (
                            <tr key={line.id} className="border-b border-border/60 last:border-0">
                              <td className="tabular whitespace-nowrap px-3 py-2.5 text-muted-foreground">
                                {formatDate(entry.entry_date)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-medium text-foreground">
                                {entry.entry_no}
                              </td>
                              <td className="max-w-xs truncate px-3 py-2.5 text-foreground">
                                {line.memo || entry.description}
                              </td>
                              <td className="tabular whitespace-nowrap px-3 py-2.5 text-right text-foreground">
                                {Number(line.debit) > 0
                                  ? formatCurrency(line.debit, baseCurrency)
                                  : '—'}
                              </td>
                              <td className="tabular whitespace-nowrap px-3 py-2.5 text-right text-foreground">
                                {Number(line.credit) > 0
                                  ? formatCurrency(line.credit, baseCurrency)
                                  : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <TablePagination
                      page={inspectedLinesPagination.page}
                      pageSize={inspectedLinesPagination.pageSize}
                      totalItems={inspectedLinesPagination.totalItems}
                      onPageChange={inspectedLinesPagination.setPage}
                      onPageSizeChange={inspectedLinesPagination.setPageSize}
                      itemLabel="lines"
                      className="rounded-lg border border-border px-3"
                    />
                  </>
                )}
              </CardContent>
            </Card>
          ) : null}

          <Tabs
            value={primaryTab}
            onValueChange={(value) => setPrimaryTab(value as 'chart' | 'trial-balance')}
            className="space-y-4"
          >
            <TabsList className="flex-wrap">
              <TabsTrigger value="chart" className="whitespace-nowrap">
                Chart &amp; balances ({accounts.length})
              </TabsTrigger>
              <TabsTrigger value="trial-balance" className="whitespace-nowrap">
                Trial balance statement
              </TabsTrigger>
            </TabsList>

            <TabsContent value="chart" className="space-y-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <Tabs
                  value={typeFilter}
                  onValueChange={(value) => {
                    setTypeFilter(value as 'ALL' | AccountType);
                    rowsPagination.setPage(1);
                  }}
                >
                  <TabsList className="flex-wrap">
                    {ACCOUNT_TYPES.map((type) => (
                      <TabsTrigger key={type} value={type} className="whitespace-nowrap">
                        {type === 'ALL' ? 'All types' : ACCOUNT_TYPE_LABEL[type]}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
                <div className="relative w-full md:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      rowsPagination.setPage(1);
                    }}
                    placeholder="Search code or account name"
                    className="h-9 px-3 pl-9"
                    aria-label="Search accounts"
                  />
                </div>
              </div>

              {filteredRows.length === 0 ? (
                <EmptyState
                  title="No accounts match these filters"
                  description="Adjust the account type sub-tab or search query to inspect ledger accounts."
                />
              ) : (
                <Card>
                  <CardContent className="p-0">
                    <div className="w-full max-w-full overflow-x-auto bg-card">
                      <table className="w-full min-w-max text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Code</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Account name</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Type</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Normal</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Debits</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Credits</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Net balance</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Activity</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rowsPagination.pageItems.map((row) => (
                            <tr
                              key={row.id}
                              className={cn(
                                'border-b border-border/60 transition-colors last:border-0 hover:bg-muted/50',
                                inspectAccountId === row.id && 'bg-mint-soft/40'
                              )}
                            >
                              <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-foreground">
                                {row.code}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                                {row.name}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                {ACCOUNT_TYPE_LABEL[row.account_type]}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                                {row.normal_balance === 'DEBIT' ? 'Debit' : 'Credit'}
                              </td>
                              <td className="tabular whitespace-nowrap px-4 py-3 text-right text-foreground">
                                {formatCurrency(row.debits, baseCurrency)}
                              </td>
                              <td className="tabular whitespace-nowrap px-4 py-3 text-right text-foreground">
                                {formatCurrency(row.credits, baseCurrency)}
                              </td>
                              <td className="tabular whitespace-nowrap px-4 py-3 text-right font-medium text-foreground">
                                {formatCurrency(row.netBalance, baseCurrency)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <StatusBadge
                                  label={row.is_active ? 'Active' : 'Inactive'}
                                  tone={row.is_active ? 'positive' : 'neutral'}
                                />
                              </td>
                              <td className="whitespace-nowrap px-4 py-2 text-right">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  title="View account activity"
                                  aria-label={`View activity for ${row.code} ${row.name}`}
                                  onClick={() => {
                                    setInspectAccountId(row.id);
                                    inspectedLinesPagination.setPage(1);
                                  }}
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <TablePagination
                      page={rowsPagination.page}
                      pageSize={rowsPagination.pageSize}
                      totalItems={rowsPagination.totalItems}
                      onPageChange={rowsPagination.setPage}
                      onPageSizeChange={rowsPagination.setPageSize}
                      itemLabel="accounts"
                    />
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="trial-balance" className="space-y-4">
              {groupedTrialBalance.map((group) => (
                <Card key={group.type}>
                  <CardHeader className="border-b border-border bg-page/40 pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-sm font-semibold">{group.label} accounts</CardTitle>
                      <span className="text-xs font-medium tabular-nums text-muted-foreground">
                        Dr {formatCurrency(group.debits, baseCurrency)} · Cr{' '}
                        {formatCurrency(group.credits, baseCurrency)}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    {group.rows.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-muted-foreground">
                        No accounts configured in this class.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[540px] text-sm">
                          <thead>
                            <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                              <th className="px-4 py-2.5 font-medium">Code</th>
                              <th className="px-4 py-2.5 font-medium">Account</th>
                              <th className="px-4 py-2.5 text-right font-medium">Debits</th>
                              <th className="px-4 py-2.5 text-right font-medium">Credits</th>
                              <th className="px-4 py-2.5 text-right font-medium">Net balance</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60">
                            {group.rows.map((row) => (
                              <tr key={row.id} className="hover:bg-muted/40">
                                <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                                  {row.code}
                                </td>
                                <td className="px-4 py-2.5 font-medium text-foreground">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInspectAccountId(row.id);
                                      inspectedLinesPagination.setPage(1);
                                    }}
                                    className="text-left hover:text-forest hover:underline"
                                  >
                                    {row.name}
                                  </button>
                                </td>
                                <td className="tabular px-4 py-2.5 text-right text-foreground">
                                  {formatCurrency(row.debits, baseCurrency)}
                                </td>
                                <td className="tabular px-4 py-2.5 text-right text-foreground">
                                  {formatCurrency(row.credits, baseCurrency)}
                                </td>
                                <td className="tabular px-4 py-2.5 text-right font-semibold text-foreground">
                                  {formatCurrency(row.netBalance, baseCurrency)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
