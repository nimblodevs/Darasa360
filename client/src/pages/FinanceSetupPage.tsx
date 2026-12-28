import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, CalendarRange, Coins, GitFork, Layers } from 'lucide-react';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import {
  FinanceAccessDenied,
  FinanceErrorCard,
  FinanceSummaryCard,
} from '@/components/finance/FinanceShared';
import { ConnectPayoutsPanel } from '@/components/payments/ConnectPayoutsPanel';
import { DarajaTreasuryPanel } from '@/components/payments/DarajaTreasuryPanel';
import { JengaConfigPanel } from '@/components/payments/JengaConfigPanel';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  fetchAccounts,
  fetchCostCentres,
  fetchFinanceAccountMappings,
  fetchFinanceSettings,
  fetchFiscalPeriods,
  fetchFiscalYears,
  fetchProfiles,
} from '@/lib/api';
import { ACCOUNT_TYPE_LABEL, FINANCE_MAPPING_LABEL, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  Account,
  CostCentre,
  FinanceAccountMapping,
  FinanceSettings,
  FiscalPeriod,
  FiscalYear,
  Profile,
} from '@/types/types';

type SetupGroupTab = 'accounting' | 'channels';
type AccountingSubTab = 'periods' | 'cost-centres' | 'mappings';
type ChannelSubTab = 'payouts' | 'jenga' | 'daraja';
type PeriodsViewMode = 'all' | 'years' | 'periods';

export default function FinanceSetupPage() {
  const [searchParams] = useSearchParams();
  const { tenant, can, currentBranchId, branchName } = useWorkspace();
  const hasAccess = can('finance');

  const [settings, setSettings] = useState<FinanceSettings | null>(null);
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [fiscalPeriods, setFiscalPeriods] = useState<FiscalPeriod[]>([]);
  const [costCentres, setCostCentres] = useState<CostCentre[]>([]);
  const [mappings, setMappings] = useState<FinanceAccountMapping[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(hasAccess);
  const [error, setError] = useState<string | null>(null);

  const requestedTab = searchParams.get('tab');
  const [groupTab, setGroupTab] = useState<SetupGroupTab>(() =>
    requestedTab === 'payouts' || requestedTab === 'jenga' || requestedTab === 'daraja'
      ? 'channels'
      : 'accounting'
  );
  const [accountingSubTab, setAccountingSubTab] = useState<AccountingSubTab>(() =>
    requestedTab === 'cost-centres' || requestedTab === 'mappings' ? requestedTab : 'periods'
  );
  const [channelSubTab, setChannelSubTab] = useState<ChannelSubTab>(() =>
    requestedTab === 'payouts' || requestedTab === 'jenga' || requestedTab === 'daraja'
      ? requestedTab
      : 'payouts'
  );
  const [periodsViewMode, setPeriodsViewMode] = useState<PeriodsViewMode>('all');

  const fetchAll = useCallback(async () => {
    const [
      nextSettings,
      nextYears,
      nextPeriods,
      nextCentres,
      nextMappings,
      nextAccounts,
      nextProfiles,
    ] = await Promise.all([
      fetchFinanceSettings(),
      fetchFiscalYears(),
      fetchFiscalPeriods(),
      fetchCostCentres(),
      fetchFinanceAccountMappings(),
      fetchAccounts(),
      fetchProfiles(),
    ]);
    return {
      nextSettings,
      nextYears,
      nextPeriods,
      nextCentres,
      nextMappings,
      nextAccounts,
      nextProfiles,
    };
  }, []);

  const load = useCallback(async () => {
    if (!hasAccess) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAll();
      setSettings(data.nextSettings);
      setFiscalYears(data.nextYears);
      setFiscalPeriods(data.nextPeriods);
      setCostCentres(data.nextCentres);
      setMappings(data.nextMappings);
      setAccounts(data.nextAccounts);
      setProfiles(data.nextProfiles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load finance setup.');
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
        setSettings(data.nextSettings);
        setFiscalYears(data.nextYears);
        setFiscalPeriods(data.nextPeriods);
        setCostCentres(data.nextCentres);
        setMappings(data.nextMappings);
        setAccounts(data.nextAccounts);
        setProfiles(data.nextProfiles);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load finance setup.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hasAccess, fetchAll]);

  const yearMap = useMemo(
    () => new Map(fiscalYears.map((item) => [item.id, item])),
    [fiscalYears]
  );
  const accountMap = useMemo(
    () => new Map(accounts.map((item) => [item.id, item])),
    [accounts]
  );
  const profileMap = useMemo(
    () => new Map(profiles.map((item) => [item.id, item])),
    [profiles]
  );

  const scopedCostCentres = useMemo(
    () => costCentres.filter((centre) => inScope(centre.branch_id, currentBranchId)),
    [costCentres, currentBranchId]
  );

  const openPeriodCount = fiscalPeriods.filter((period) => period.status === 'OPEN').length;
  const yearsPagination = usePagination(fiscalYears);
  const periodsPagination = usePagination(fiscalPeriods);
  const centresPagination = usePagination(scopedCostCentres);
  const mappingsPagination = usePagination(mappings);

  if (!hasAccess) {
    return <FinanceAccessDenied title="Finance setup" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Fiscal &amp; setup"
        description="Base currency, fiscal years and periods synced with the academic calendar, cost centres, and fee posting mappings."
      />

      {loading ? (
        <LoadingBlock label="Loading finance configuration" />
      ) : error ? (
        <FinanceErrorCard
          title="Could not load finance setup"
          error={error}
          onRetry={() => void load()}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <FinanceSummaryCard
              label="Ledger currency"
              value={settings?.base_currency ?? 'KES'}
              hint="Functional school currency"
              icon={Coins}
            />
            <FinanceSummaryCard
              label="Open periods"
              value={String(openPeriodCount)}
              hint={`${fiscalPeriods.length} synced accounting periods`}
              icon={CalendarRange}
            />
            <FinanceSummaryCard
              label="Cost centres"
              value={String(scopedCostCentres.length)}
              hint="Departmental tracking units"
              icon={Building2}
            />
            <FinanceSummaryCard
              label="Ledger mappings"
              value={String(mappings.length)}
              hint="Automated fee posting rules"
              icon={GitFork}
            />
          </div>

          <Tabs
            value={groupTab}
            onValueChange={(value) => setGroupTab(value as SetupGroupTab)}
            className="space-y-4"
          >
            <TabsList className="flex-wrap">
              <TabsTrigger value="accounting" className="whitespace-nowrap">
                Accounting &amp; structure
              </TabsTrigger>
              <TabsTrigger value="channels" className="whitespace-nowrap">
                Payment channels
              </TabsTrigger>
            </TabsList>

            <TabsContent value="accounting" className="space-y-4">
              <Tabs
                value={accountingSubTab}
                onValueChange={(value) => setAccountingSubTab(value as AccountingSubTab)}
                className="space-y-4"
              >
                <TabsList className="flex-wrap bg-page/70">
                  <TabsTrigger value="periods" className="whitespace-nowrap">
                    Fiscal years &amp; periods
                  </TabsTrigger>
                  <TabsTrigger value="cost-centres" className="whitespace-nowrap">
                    Cost centres
                  </TabsTrigger>
                  <TabsTrigger value="mappings" className="whitespace-nowrap">
                    Account mappings
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="periods" className="space-y-4">
                  <div
                    className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1"
                    role="tablist"
                    aria-label="Fiscal calendar view"
                  >
                    {(
                      [
                        { key: 'all', label: 'All years & periods' },
                        { key: 'years', label: `Fiscal years (${fiscalYears.length})` },
                        { key: 'periods', label: `Fiscal periods (${fiscalPeriods.length})` },
                      ] as const
                    ).map((mode) => (
                      <button
                        key={mode.key}
                        type="button"
                        role="tab"
                        aria-selected={periodsViewMode === mode.key}
                        onClick={() => setPeriodsViewMode(mode.key)}
                        className={cn(
                          'whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors',
                          periodsViewMode === mode.key
                            ? 'bg-forest font-semibold text-on-forest'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>

                  {periodsViewMode === 'all' || periodsViewMode === 'years' ? (
                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base">Fiscal years</CardTitle>
                      </CardHeader>
                      <CardContent className="p-0">
                  {fiscalYears.length === 0 ? (
                    <div className="p-6">
                      <EmptyState
                        title="No fiscal years configured"
                        description="Create an academic year in Academic Calendar to automatically provision its fiscal year."
                      />
                    </div>
                  ) : (
                    <div className="w-full max-w-full overflow-x-auto bg-card">
                      <table className="w-full min-w-max text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Fiscal year</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Start date</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">End date</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Calendar link</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {yearsPagination.pageItems.map((year) => (
                            <tr
                              key={year.id}
                              className="border-b border-border/60 last:border-0 hover:bg-muted/50"
                            >
                              <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                                {year.name}
                              </td>
                              <td className="tabular whitespace-nowrap px-4 py-3 text-muted-foreground">
                                {formatDate(year.start_date)}
                              </td>
                              <td className="tabular whitespace-nowrap px-4 py-3 text-muted-foreground">
                                {formatDate(year.end_date)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                                {year.academic_year_id ? 'Synced from Academic Year' : 'Standalone'}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <StatusBadge
                                  label={year.status === 'OPEN' ? 'Open' : 'Closed'}
                                  tone={year.status === 'OPEN' ? 'positive' : 'neutral'}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <TablePagination
                    page={yearsPagination.page}
                    pageSize={yearsPagination.pageSize}
                    totalItems={yearsPagination.totalItems}
                    onPageChange={yearsPagination.setPage}
                    onPageSizeChange={yearsPagination.setPageSize}
                    itemLabel="years"
                  />
                </CardContent>
              </Card>
                  ) : null}

                  {periodsViewMode === 'all' || periodsViewMode === 'periods' ? (
                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base">Fiscal periods</CardTitle>
                      </CardHeader>
                      <CardContent className="p-0">
                  {fiscalPeriods.length === 0 ? (
                    <div className="p-6">
                      <EmptyState
                        title="No fiscal periods configured"
                        description="Add academic terms in Academic Calendar to open posting periods for invoices and payments."
                      />
                    </div>
                  ) : (
                    <div className="w-full max-w-full overflow-x-auto bg-card">
                      <table className="w-full min-w-max text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Period</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Fiscal year</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Start date</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">End date</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {periodsPagination.pageItems.map((period) => (
                            <tr
                              key={period.id}
                              className="border-b border-border/60 last:border-0 hover:bg-muted/50"
                            >
                              <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                                {period.name}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                {yearMap.get(period.fiscal_year_id)?.name ?? '—'}
                              </td>
                              <td className="tabular whitespace-nowrap px-4 py-3 text-muted-foreground">
                                {formatDate(period.start_date)}
                              </td>
                              <td className="tabular whitespace-nowrap px-4 py-3 text-muted-foreground">
                                {formatDate(period.end_date)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <StatusBadge
                                  label={period.status === 'OPEN' ? 'Open' : 'Locked'}
                                  tone={period.status === 'OPEN' ? 'positive' : 'caution'}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <TablePagination
                    page={periodsPagination.page}
                    pageSize={periodsPagination.pageSize}
                    totalItems={periodsPagination.totalItems}
                    onPageChange={periodsPagination.setPage}
                    onPageSizeChange={periodsPagination.setPageSize}
                    itemLabel="periods"
                  />
                </CardContent>
              </Card>
                  ) : null}
                </TabsContent>

            <TabsContent value="cost-centres">
              {scopedCostCentres.length === 0 ? (
                <EmptyState
                  title="No cost centres in this scope"
                  description="Tenant-wide and branch-specific cost centres appear here once configured."
                />
              ) : (
                <Card>
                  <CardContent className="p-0">
                    <div className="w-full max-w-full overflow-x-auto bg-card">
                      <table className="w-full min-w-max text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Cost centre</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Branch scope</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Head of centre</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {centresPagination.pageItems.map((centre) => {
                            const head = centre.head_staff_id
                              ? profileMap.get(centre.head_staff_id)
                              : undefined;
                            return (
                              <tr
                                key={centre.id}
                                className="border-b border-border/60 last:border-0 hover:bg-muted/50"
                              >
                                <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                                  {centre.name}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {centre.branch_id ? branchName(centre.branch_id) : 'All branches'}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {head ? `${head.first_name} ${head.last_name}` : 'Unassigned'}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <StatusBadge
                                    label={centre.is_active ? 'Active' : 'Inactive'}
                                    tone={centre.is_active ? 'positive' : 'neutral'}
                                  />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <TablePagination
                      page={centresPagination.page}
                      pageSize={centresPagination.pageSize}
                      totalItems={centresPagination.totalItems}
                      onPageChange={centresPagination.setPage}
                      onPageSizeChange={centresPagination.setPageSize}
                      itemLabel="cost centres"
                    />
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="mappings">
              {mappings.length === 0 ? (
                <EmptyState
                  title="No account mappings found"
                  description="Default fee receivable, income and clearing account mappings will appear here."
                />
              ) : (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Layers className="h-4 w-4 text-primary" />
                      Automated fee posting rules
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="w-full max-w-full overflow-x-auto bg-card">
                      <table className="w-full min-w-max text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Posting role</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Mapping key</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Mapped account</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Account type</th>
                          </tr>
                        </thead>
                        <tbody>
                          {mappingsPagination.pageItems.map((mapping) => {
                            const account = accountMap.get(mapping.account_id);
                            return (
                              <tr
                                key={mapping.mapping_key}
                                className="border-b border-border/60 last:border-0 hover:bg-muted/50"
                              >
                                <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                                  {FINANCE_MAPPING_LABEL[mapping.mapping_key]}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">
                                  {mapping.mapping_key}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <span className="font-mono text-xs text-muted-foreground">
                                    {account?.code ?? '—'}
                                  </span>{' '}
                                  <span className="font-medium text-foreground">
                                    {account?.name ?? 'Missing account'}
                                  </span>
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {account ? ACCOUNT_TYPE_LABEL[account.account_type] : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <TablePagination
                      page={mappingsPagination.page}
                      pageSize={mappingsPagination.pageSize}
                      totalItems={mappingsPagination.totalItems}
                      onPageChange={mappingsPagination.setPage}
                      onPageSizeChange={mappingsPagination.setPageSize}
                      itemLabel="mappings"
                    />
                  </CardContent>
                </Card>
              )}
            </TabsContent>
              </Tabs>
            </TabsContent>

            <TabsContent value="channels" className="space-y-4">
              <Tabs
                value={channelSubTab}
                onValueChange={(value) => setChannelSubTab(value as ChannelSubTab)}
                className="space-y-4"
              >
                <TabsList className="flex-wrap bg-page/70">
                  <TabsTrigger value="payouts" className="whitespace-nowrap">
                    Payouts &amp; Stripe Connect
                  </TabsTrigger>
                  <TabsTrigger value="jenga" className="whitespace-nowrap">
                    M-Pesa (Jenga)
                  </TabsTrigger>
                  <TabsTrigger value="daraja" className="whitespace-nowrap">
                    Safaricom (Daraja)
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="payouts">
                  {tenant ? <ConnectPayoutsPanel tenantId={tenant.id} /> : null}
                </TabsContent>
                <TabsContent value="jenga">
                  {tenant ? <JengaConfigPanel tenantId={tenant.id} /> : null}
                </TabsContent>
                <TabsContent value="daraja">
                  {tenant ? <DarajaTreasuryPanel tenantId={tenant.id} /> : null}
                </TabsContent>
              </Tabs>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
