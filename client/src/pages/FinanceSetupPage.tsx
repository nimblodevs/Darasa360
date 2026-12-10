import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CalendarRange,
  CheckCircle2,
  Coins,
  GitFork,
  Layers,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import { toast } from 'sonner';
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
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
  lockFiscalPeriod,
  postOpeningBalances,
  reopenFiscalPeriod,
  runPeriodCloseChecks,
  updateFinanceAccountMapping,
  updateFinanceSettings,
  upsertCostCentre,
} from '@/lib/api';
import {
  ACCOUNT_TYPE_LABEL,
  FINANCE_MAPPING_LABEL,
  formatCurrency,
  formatDate,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  Account,
  CostCentre,
  FinanceAccountMapping,
  FinanceMappingKey,
  FinanceSettings,
  FiscalPeriod,
  FiscalYear,
  PeriodCloseCheckResult,
  Profile,
} from '@/types/types';

type SetupGroupTab = 'accounting' | 'channels';
type AccountingSubTab = 'periods' | 'cost-centres' | 'mappings' | 'policies';
type ChannelSubTab = 'payouts' | 'jenga' | 'daraja';
type PeriodsViewMode = 'all' | 'years' | 'periods';

const SELECT_CLS =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50';

interface OpeningRowDraft {
  key: string;
  accountId: string;
  debit: string;
  credit: string;
}

function makeOpeningRow(idx: number, accountId = ''): OpeningRowDraft {
  return {
    key: `ob-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    accountId,
    debit: '',
    credit: '',
  };
}

export default function FinanceSetupPage() {
  const [searchParams] = useSearchParams();
  const { tenant, can, currentBranchId, scopedBranches, branchName } = useWorkspace();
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
    requestedTab === 'cost-centres' ||
    requestedTab === 'mappings' ||
    requestedTab === 'policies'
      ? requestedTab
      : 'periods'
  );
  const [channelSubTab, setChannelSubTab] = useState<ChannelSubTab>(() =>
    requestedTab === 'payouts' || requestedTab === 'jenga' || requestedTab === 'daraja'
      ? requestedTab
      : 'payouts'
  );
  const [periodsViewMode, setPeriodsViewMode] = useState<PeriodsViewMode>('all');

  // Period Close / Reopen state
  const [closePeriodTarget, setClosePeriodTarget] = useState<FiscalPeriod | null>(null);
  const [closeCheckLoading, setCloseCheckLoading] = useState(false);
  const [closeCheckResult, setCloseCheckResult] = useState<PeriodCloseCheckResult | null>(null);
  const [lockingPeriod, setLockingPeriod] = useState(false);

  const [reopenPeriodTarget, setReopenPeriodTarget] = useState<FiscalPeriod | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [reopeningPeriod, setReopeningPeriod] = useState(false);

  // Cost Centre Modal state
  const [centreModalOpen, setCentreModalOpen] = useState(false);
  const [editingCentre, setEditingCentre] = useState<CostCentre | null>(null);
  const [centreName, setCentreName] = useState('');
  const [centreBranchId, setCentreBranchId] = useState('');
  const [centreHeadId, setCentreHeadId] = useState('');
  const [centreActive, setCentreActive] = useState(true);
  const [savingCentre, setSavingCentre] = useState(false);

  // Account Mapping Modal state
  const [editingMapping, setEditingMapping] = useState<FinanceAccountMapping | null>(null);
  const [mappingAccountId, setMappingAccountId] = useState('');
  const [savingMapping, setSavingMapping] = useState(false);

  // Finance Settings Form state
  const [baseCurrencyInput, setBaseCurrencyInput] = useState('KES');
  const [strictBudgetInput, setStrictBudgetInput] = useState(false);
  const [allowNegStockInput, setAllowNegStockInput] = useState(false);
  const [vatRecoverableInput, setVatRecoverableInput] = useState(false);
  const [matchToleranceInput, setMatchToleranceInput] = useState('2');
  const [paymentTermsInput, setPaymentTermsInput] = useState('30');
  const [receiptRequiredAboveInput, setReceiptRequiredAboveInput] = useState('500');
  const [savingSettings, setSavingSettings] = useState(false);

  // Opening Balances Modal state
  const [openingOpen, setOpeningOpen] = useState(false);
  const [openingDate, setOpeningDate] = useState(() => `${new Date().getFullYear()}-01-01`);
  const [openingDescription, setOpeningDescription] = useState('Opening General Ledger Balances');
  const [openingRows, setOpeningRows] = useState<OpeningRowDraft[]>([]);
  const [postingOpening, setPostingOpening] = useState(false);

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

  const syncSettingsDraft = (next: FinanceSettings | null) => {
    if (!next) return;
    setBaseCurrencyInput(next.base_currency || 'KES');
    setStrictBudgetInput(Boolean(next.strict_budget));
    setAllowNegStockInput(Boolean(next.allow_negative_stock));
    setVatRecoverableInput(Boolean(next.vat_recoverable));
    setMatchToleranceInput(String(next.match_tolerance_pct ?? 2));
    setPaymentTermsInput(String(next.default_payment_terms_days ?? 30));
    setReceiptRequiredAboveInput(String(next.receipt_required_above ?? 500));
  };

  const load = useCallback(async () => {
    if (!hasAccess) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAll();
      setSettings(data.nextSettings);
      syncSettingsDraft(data.nextSettings);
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
        syncSettingsDraft(data.nextSettings);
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
  const postableAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.is_active && a.is_postable)
        .sort((a, b) => a.code.localeCompare(b.code)),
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

  const baseCurrency = settings?.base_currency ?? 'KES';
  const openPeriodCount = fiscalPeriods.filter((period) => period.status === 'OPEN').length;
  const yearsPagination = usePagination(fiscalYears);
  const periodsPagination = usePagination(fiscalPeriods);
  const centresPagination = usePagination(scopedCostCentres);
  const mappingsPagination = usePagination(mappings, 50);

  // Handlers
  const openCloseChecks = async (period: FiscalPeriod) => {
    setClosePeriodTarget(period);
    setCloseCheckResult(null);
    setCloseCheckLoading(true);
    try {
      const checks = await runPeriodCloseChecks(period.id);
      setCloseCheckResult(checks);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to run period close checks.');
    } finally {
      setCloseCheckLoading(false);
    }
  };

  const handleLockPeriod = async () => {
    if (!closePeriodTarget) return;
    setLockingPeriod(true);
    try {
      await lockFiscalPeriod(closePeriodTarget.id);
      toast.success(`Fiscal period "${closePeriodTarget.name}" locked.`);
      setClosePeriodTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to lock fiscal period.');
    } finally {
      setLockingPeriod(false);
    }
  };

  const handleReopenPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenPeriodTarget) return;
    setReopeningPeriod(true);
    try {
      await reopenFiscalPeriod(reopenPeriodTarget.id);
      toast.success(`Fiscal period "${reopenPeriodTarget.name}" reopened.`);
      setReopenPeriodTarget(null);
      setReopenReason('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to reopen fiscal period.');
    } finally {
      setReopeningPeriod(false);
    }
  };

  const openCreateCentre = () => {
    setEditingCentre(null);
    setCentreName('');
    setCentreBranchId('');
    setCentreHeadId('');
    setCentreActive(true);
    setCentreModalOpen(true);
  };

  const openEditCentre = (centre: CostCentre) => {
    setEditingCentre(centre);
    setCentreName(centre.name);
    setCentreBranchId(centre.branch_id ?? '');
    setCentreHeadId(centre.head_staff_id ?? '');
    setCentreActive(centre.is_active);
    setCentreModalOpen(true);
  };

  const handleSaveCentre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!centreName.trim()) {
      toast.error('Cost centre name is required.');
      return;
    }
    setSavingCentre(true);
    try {
      await upsertCostCentre({
        id: editingCentre?.id ?? null,
        name: centreName.trim(),
        branch_id: centreBranchId || null,
        head_staff_id: centreHeadId || null,
        is_active: centreActive,
      });
      toast.success(
        editingCentre ? `Updated cost centre "${centreName.trim()}".` : `Created cost centre "${centreName.trim()}".`
      );
      setCentreModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save cost centre.');
    } finally {
      setSavingCentre(false);
    }
  };

  const openEditMapping = (mapping: FinanceAccountMapping) => {
    setEditingMapping(mapping);
    setMappingAccountId(mapping.account_id);
  };

  const handleSaveMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMapping || !mappingAccountId) return;
    setSavingMapping(true);
    try {
      await updateFinanceAccountMapping(
        editingMapping.mapping_key as FinanceMappingKey,
        mappingAccountId
      );
      toast.success(`Updated mapping for ${editingMapping.mapping_key}.`);
      setEditingMapping(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update account mapping.');
    } finally {
      setSavingMapping(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await updateFinanceSettings({
        base_currency: baseCurrencyInput.trim().toUpperCase() || 'KES',
        strict_budget: strictBudgetInput,
        allow_negative_stock: allowNegStockInput,
        vat_recoverable: vatRecoverableInput,
        match_tolerance_pct: Number(matchToleranceInput) || 0,
        default_payment_terms_days: Number(paymentTermsInput) || 30,
        receipt_required_above: Number(receiptRequiredAboveInput) || 0,
      });
      toast.success('Finance policies and control settings saved.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save finance settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const openOpeningBalancesModal = () => {
    const cashAcc = postableAccounts.find((a) => a.code === '1000') ?? postableAccounts[0];
    const equityAcc = postableAccounts.find((a) => a.account_type === 'EQUITY') ?? postableAccounts[1];
    setOpeningDate(`${new Date().getFullYear()}-01-01`);
    setOpeningDescription('Opening General Ledger Balances');
    setOpeningRows([
      makeOpeningRow(1, cashAcc?.id ?? ''),
      makeOpeningRow(2, equityAcc?.id ?? ''),
    ]);
    setOpeningOpen(true);
  };

  const openingTotals = useMemo(() => {
    const dr = openingRows.reduce((s, r) => s + (Number(r.debit) || 0), 0);
    const cr = openingRows.reduce((s, r) => s + (Number(r.credit) || 0), 0);
    const diff = Math.abs(dr - cr);
    const valid =
      openingRows.length >= 2 &&
      diff < 0.005 &&
      dr > 0 &&
      openingRows.every(
        (r) =>
          Boolean(r.accountId) &&
          ((Number(r.debit) || 0) > 0 !== (Number(r.credit) || 0) > 0)
      );
    return { dr, cr, diff, valid };
  }, [openingRows]);

  const handlePostOpeningBalances = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openingTotals.valid) {
      toast.error('Opening balances must balance (Dr = Cr) with at least two valid lines.');
      return;
    }
    setPostingOpening(true);
    try {
      const entry = await postOpeningBalances({
        entry_date: openingDate,
        description: openingDescription.trim() || 'Opening General Ledger Balances',
        lines: openingRows.map((r) => ({
          account_id: r.accountId,
          debit: Number(r.debit) || 0,
          credit: Number(r.credit) || 0,
        })),
      });
      toast.success(`Posted opening balances journal ${entry.entry_no}.`);
      setOpeningOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to post opening balances.');
    } finally {
      setPostingOpening(false);
    }
  };

  if (!hasAccess) {
    return <FinanceAccessDenied title="Finance setup" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Fiscal &amp; setup"
        description="Fiscal calendar period close, cost centres, ledger posting rules, accounting policies, and payment channels."
        actions={
          <Button variant="outline" size="sm" onClick={openOpeningBalancesModal} className="whitespace-nowrap">
            Opening balances
          </Button>
        }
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
              value={baseCurrency}
              hint={`Receipt threshold ${formatCurrency(settings?.receipt_required_above ?? 500, baseCurrency)}`}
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
              hint="Automated fee, wallet & expense rules"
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
                  <TabsTrigger value="policies" className="whitespace-nowrap">
                    Policies &amp; controls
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
                                    <td className="tabular-nums whitespace-nowrap px-4 py-3 text-muted-foreground">
                                      {formatDate(year.start_date)}
                                    </td>
                                    <td className="tabular-nums whitespace-nowrap px-4 py-3 text-muted-foreground">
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
                        <CardTitle className="text-base">Fiscal periods &amp; period close</CardTitle>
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
                                  <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Period close</th>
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
                                    <td className="tabular-nums whitespace-nowrap px-4 py-3 text-muted-foreground">
                                      {formatDate(period.start_date)}
                                    </td>
                                    <td className="tabular-nums whitespace-nowrap px-4 py-3 text-muted-foreground">
                                      {formatDate(period.end_date)}
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3">
                                      <StatusBadge
                                        label={period.status === 'OPEN' ? 'Open' : 'Locked'}
                                        tone={period.status === 'OPEN' ? 'positive' : 'caution'}
                                      />
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-2 text-right">
                                      {period.status === 'OPEN' ? (
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          onClick={() => void openCloseChecks(period)}
                                          className="whitespace-nowrap"
                                        >
                                          <Lock className="h-3.5 w-3.5" />
                                          Run close &amp; lock
                                        </Button>
                                      ) : (
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => {
                                            setReopenPeriodTarget(period);
                                            setReopenReason('');
                                          }}
                                          className="whitespace-nowrap"
                                        >
                                          <Unlock className="h-3.5 w-3.5" />
                                          Reopen
                                        </Button>
                                      )}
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

                <TabsContent value="cost-centres" className="space-y-4">
                  <div className="flex items-center justify-end">
                    <Button size="sm" onClick={openCreateCentre} className="whitespace-nowrap">
                      <Plus className="h-4 w-4" />
                      New cost centre
                    </Button>
                  </div>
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
                                <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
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
                                    <td className="whitespace-nowrap px-4 py-2 text-right">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8"
                                        aria-label={`Edit cost centre ${centre.name}`}
                                        onClick={() => openEditCentre(centre)}
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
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
                          Automated ledger posting rules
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
                                <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Change</th>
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
                                      {FINANCE_MAPPING_LABEL[mapping.mapping_key] ?? mapping.mapping_key}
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
                                    <td className="whitespace-nowrap px-4 py-2 text-right">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8"
                                        aria-label={`Edit mapping ${mapping.mapping_key}`}
                                        onClick={() => openEditMapping(mapping)}
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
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

                <TabsContent value="policies">
                  <Card>
                    <CardHeader className="border-b border-border bg-page/40 pb-3">
                      <CardTitle className="text-base">Accounting policies &amp; controls</CardTitle>
                    </CardHeader>
                    <CardContent className="p-6">
                      <form onSubmit={handleSaveSettings} className="space-y-5">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                          <div className="space-y-1.5">
                            <Label htmlFor="pol-currency">Base currency</Label>
                            <Input
                              id="pol-currency"
                              value={baseCurrencyInput}
                              onChange={(e) => setBaseCurrencyInput(e.target.value)}
                              maxLength={6}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="pol-receipt">Receipt required above</Label>
                            <Input
                              id="pol-receipt"
                              type="number"
                              min="0"
                              step="0.01"
                              value={receiptRequiredAboveInput}
                              onChange={(e) => setReceiptRequiredAboveInput(e.target.value)}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="pol-terms">Default payment terms (days)</Label>
                            <Input
                              id="pol-terms"
                              type="number"
                              min="0"
                              value={paymentTermsInput}
                              onChange={(e) => setPaymentTermsInput(e.target.value)}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="pol-tolerance">Match tolerance (%)</Label>
                            <Input
                              id="pol-tolerance"
                              type="number"
                              min="0"
                              step="0.1"
                              value={matchToleranceInput}
                              onChange={(e) => setMatchToleranceInput(e.target.value)}
                            />
                          </div>
                        </div>

                        <div className="space-y-3 rounded-lg border border-border bg-page/40 p-4">
                          <div className="flex items-center gap-2">
                            <Checkbox
                              id="pol-strict-budget"
                              checked={strictBudgetInput}
                              onCheckedChange={(v) => setStrictBudgetInput(Boolean(v))}
                            />
                            <Label htmlFor="pol-strict-budget" className="text-sm font-normal">
                              Enforce strict cost-centre budget limits on expense approval
                            </Label>
                          </div>
                          <div className="flex items-center gap-2">
                            <Checkbox
                              id="pol-vat"
                              checked={vatRecoverableInput}
                              onCheckedChange={(v) => setVatRecoverableInput(Boolean(v))}
                            />
                            <Label htmlFor="pol-vat" className="text-sm font-normal">
                              Recoverable input VAT enabled (split tax lines to Input Tax Control)
                            </Label>
                          </div>
                          <div className="flex items-center gap-2">
                            <Checkbox
                              id="pol-neg-stock"
                              checked={allowNegStockInput}
                              onCheckedChange={(v) => setAllowNegStockInput(Boolean(v))}
                            />
                            <Label htmlFor="pol-neg-stock" className="text-sm font-normal">
                              Allow negative stock balances on storeroom issues
                            </Label>
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <Button type="submit" disabled={savingSettings}>
                            {savingSettings ? 'Saving…' : 'Save finance policies'}
                          </Button>
                        </div>
                      </form>
                    </CardContent>
                  </Card>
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

      {/* Period Close Checklist & Lock Dialog */}
      <Dialog
        open={Boolean(closePeriodTarget)}
        onOpenChange={(open) => (!open ? setClosePeriodTarget(null) : undefined)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Close &amp; lock {closePeriodTarget?.name}</DialogTitle>
            <DialogDescription>
              Review automated General Ledger integrity checks before locking this period against further postings.
            </DialogDescription>
          </DialogHeader>

          {closeCheckLoading ? (
            <LoadingBlock label="Running period close verification checks" />
          ) : closeCheckResult ? (
            <div className="space-y-3">
              <div className="divide-y divide-border rounded-lg border border-border bg-page/40 text-sm">
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="font-medium text-foreground">Trial balance equality (Dr = Cr)</p>
                    <p className="text-xs text-muted-foreground">
                      Variance {formatCurrency(closeCheckResult.trial_balance_diff, baseCurrency)}
                    </p>
                  </div>
                  {closeCheckResult.trial_balance_ok ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-forest">
                      <CheckCircle2 className="h-4 w-4" />
                      Balanced
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-destructive">
                      <AlertTriangle className="h-4 w-4" />
                      Imbalance
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="font-medium text-foreground">AR control vs. student invoices</p>
                    <p className="text-xs text-muted-foreground">
                      GL {formatCurrency(closeCheckResult.gl_fees_receivable, baseCurrency)} · Sub-ledger{' '}
                      {formatCurrency(closeCheckResult.subledger_fees_receivable, baseCurrency)}
                    </p>
                  </div>
                  <span className="tabular-nums text-xs font-medium text-foreground">
                    Variance {formatCurrency(closeCheckResult.ar_variance, baseCurrency)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <p className="font-medium text-foreground">Unapproved expenses in period</p>
                  <span className="tabular-nums text-xs font-semibold text-foreground">
                    {closeCheckResult.unapproved_expenses_count}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <p className="font-medium text-foreground">Draft invoices in period</p>
                  <span className="tabular-nums text-xs font-semibold text-foreground">
                    {closeCheckResult.draft_invoices_count}
                  </span>
                </div>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setClosePeriodTarget(null)}
              disabled={lockingPeriod}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleLockPeriod()}
              disabled={
                lockingPeriod ||
                closeCheckLoading ||
                !closeCheckResult?.trial_balance_ok
              }
            >
              {lockingPeriod ? 'Locking…' : 'Confirm lock period'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reopen Period Dialog */}
      <Dialog
        open={Boolean(reopenPeriodTarget)}
        onOpenChange={(open) => (!open ? setReopenPeriodTarget(null) : undefined)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reopen {reopenPeriodTarget?.name}</DialogTitle>
            <DialogDescription>
              Reopening a locked fiscal period permits adjusting entries and is recorded in the audit log.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReopenPeriod} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reopen-reason">Reason</Label>
              <Input
                id="reopen-reason"
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="e.g. Audit accrual adjustment"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReopenPeriodTarget(null)}
                disabled={reopeningPeriod}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={reopeningPeriod}>
                {reopeningPeriod ? 'Reopening…' : 'Confirm reopen'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Cost Centre Create/Edit Dialog */}
      <Dialog open={centreModalOpen} onOpenChange={setCentreModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingCentre ? 'Edit cost centre' : 'New cost centre'}</DialogTitle>
            <DialogDescription>
              Organize departmental budgets, expenses, and journal allocations.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCentre} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cc-name">Cost centre name</Label>
              <Input
                id="cc-name"
                value={centreName}
                onChange={(e) => setCentreName(e.target.value)}
                placeholder="e.g. ICT & Labs"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cc-branch">Branch scope</Label>
              <select
                id="cc-branch"
                value={centreBranchId}
                onChange={(e) => setCentreBranchId(e.target.value)}
                className={SELECT_CLS}
              >
                <option value="">All branches</option>
                {scopedBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cc-head">Head of cost centre</Label>
              <select
                id="cc-head"
                value={centreHeadId}
                onChange={(e) => setCentreHeadId(e.target.value)}
                className={SELECT_CLS}
              >
                <option value="">Unassigned</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.first_name} {p.last_name} ({p.role})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                id="cc-active"
                checked={centreActive}
                onCheckedChange={(v) => setCentreActive(Boolean(v))}
              />
              <Label htmlFor="cc-active" className="text-sm font-normal">
                Cost centre active
              </Label>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCentreModalOpen(false)}
                disabled={savingCentre}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingCentre}>
                {savingCentre ? 'Saving…' : 'Save cost centre'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Account Mapping Dialog */}
      <Dialog
        open={Boolean(editingMapping)}
        onOpenChange={(open) => (!open ? setEditingMapping(null) : undefined)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit account mapping</DialogTitle>
            <DialogDescription>
              {editingMapping
                ? `${FINANCE_MAPPING_LABEL[editingMapping.mapping_key] ?? editingMapping.mapping_key} (${editingMapping.mapping_key})`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveMapping} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="map-account">Mapped GL account</Label>
              <select
                id="map-account"
                value={mappingAccountId}
                onChange={(e) => setMappingAccountId(e.target.value)}
                className={SELECT_CLS}
              >
                {postableAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.code} · {acc.name} ({ACCOUNT_TYPE_LABEL[acc.account_type]})
                  </option>
                ))}
              </select>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingMapping(null)}
                disabled={savingMapping}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingMapping}>
                {savingMapping ? 'Updating…' : 'Update mapping'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Opening Balances Dialog */}
      <Dialog open={openingOpen} onOpenChange={setOpeningOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Import opening balances</DialogTitle>
            <DialogDescription>
              Post a balanced opening-balance journal entry for legacy cash, receivables, payables, and accumulated funds.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePostOpeningBalances} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ob-date">Effective as-at date</Label>
                <Input
                  id="ob-date"
                  type="date"
                  value={openingDate}
                  onChange={(e) => setOpeningDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-desc">Description</Label>
                <Input
                  id="ob-desc"
                  value={openingDescription}
                  onChange={(e) => setOpeningDescription(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Account balances</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setOpeningRows((prev) => [...prev, makeOpeningRow(prev.length + 1)])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add account
                </Button>
              </div>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-page/60 text-left text-xs uppercase tracking-[0.12em] text-muted-foreground">
                      <th className="px-2.5 py-2 font-medium">Account</th>
                      <th className="px-2.5 py-2 text-right font-medium">Debit</th>
                      <th className="px-2.5 py-2 text-right font-medium">Credit</th>
                      <th className="px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {openingRows.map((row, idx) => (
                      <tr key={row.key}>
                        <td className="px-2 py-2">
                          <select
                            aria-label={`Opening row ${idx + 1} account`}
                            value={row.accountId}
                            onChange={(e) =>
                              setOpeningRows((prev) =>
                                prev.map((r) =>
                                  r.key === row.key ? { ...r, accountId: e.target.value } : r
                                )
                              )
                            }
                            className={SELECT_CLS}
                          >
                            <option value="">Select account…</option>
                            {postableAccounts.map((acc) => (
                              <option key={acc.id} value={acc.id}>
                                {acc.code} · {acc.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-2">
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            aria-label={`Opening row ${idx + 1} debit`}
                            value={row.debit}
                            onChange={(e) =>
                              setOpeningRows((prev) =>
                                prev.map((r) =>
                                  r.key === row.key
                                    ? { ...r, debit: e.target.value, credit: e.target.value ? '' : r.credit }
                                    : r
                                )
                              )
                            }
                            className="h-9 w-28 text-right tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            aria-label={`Opening row ${idx + 1} credit`}
                            value={row.credit}
                            onChange={(e) =>
                              setOpeningRows((prev) =>
                                prev.map((r) =>
                                  r.key === row.key
                                    ? { ...r, credit: e.target.value, debit: e.target.value ? '' : r.debit }
                                    : r
                                )
                              )
                            }
                            className="h-9 w-28 text-right tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-2 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={openingRows.length <= 2}
                            onClick={() =>
                              setOpeningRows((prev) => prev.filter((r) => r.key !== row.key))
                            }
                            className="h-8 w-8"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border bg-page/60 font-semibold">
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {openingTotals.valid
                          ? 'Balanced'
                          : `Difference ${formatCurrency(openingTotals.diff, baseCurrency)}`}
                      </td>
                      <td className="tabular-nums px-2.5 py-2 text-right">
                        {formatCurrency(openingTotals.dr, baseCurrency)}
                      </td>
                      <td className="tabular-nums px-2.5 py-2 text-right">
                        {formatCurrency(openingTotals.cr, baseCurrency)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpeningOpen(false)}
                disabled={postingOpening}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={postingOpening || !openingTotals.valid}>
                {postingOpening ? 'Posting…' : 'Post opening balances'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
