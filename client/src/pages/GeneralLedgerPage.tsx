import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Eye,
  Landmark,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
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
  JournalEntryDetailPanel,
} from '@/components/finance/FinanceShared';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  fetchAccounts,
  fetchCostCentres,
  fetchFinanceSettings,
  fetchFiscalPeriods,
  fetchJournalEntries,
  fetchJournalLines,
  postManualJournal,
  reverseGlJournal,
} from '@/lib/api';
import type { ExportColumn } from '@/lib/export';
import { formatCurrency, formatDate, JOURNAL_SOURCE_LABEL } from '@/lib/format';
import type {
  Account,
  CostCentre,
  FinanceSettings,
  FiscalPeriod,
  JournalEntry,
  JournalEntryStatus,
  JournalLine,
  JournalSourceType,
} from '@/types/types';

const SOURCE_OPTIONS: JournalSourceType[] = [
  'FEE_INVOICE',
  'FEE_PAYMENT',
  'WALLET_TOPUP',
  'WALLET_SETTLEMENT',
  'ADJUSTMENT',
  'MANUAL',
  'REVERSAL',
  'OPENING_BALANCE',
  'EXPENSE',
  'PETTY_CASH',
  'SUPPLIER_INVOICE',
  'SUPPLIER_PAYMENT',
  'GOODS_RECEIPT',
  'STOCK_ISSUE',
  'STOCK_SALE',
  'STOCK_ADJUSTMENT',
];

const NON_REVERSIBLE_SOURCES = new Set<JournalSourceType>([
  'FEE_INVOICE',
  'FEE_PAYMENT',
  'REVERSAL',
]);

const SELECT_CLS =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50';

interface ManualLineDraft {
  key: string;
  accountId: string;
  costCentreId: string;
  memo: string;
  debit: string;
  credit: string;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeLineDraft(idx: number): ManualLineDraft {
  return {
    key: `line-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    accountId: '',
    costCentreId: '',
    memo: '',
    debit: '',
    credit: '',
  };
}

export default function GeneralLedgerPage() {
  const { can, currentBranchId, scopedBranches, branchName } = useWorkspace();
  const hasAccess = can('finance');

  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [lines, setLines] = useState<JournalLine[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [costCentres, setCostCentres] = useState<CostCentre[]>([]);
  const [periods, setPeriods] = useState<FiscalPeriod[]>([]);
  const [settings, setSettings] = useState<FinanceSettings | null>(null);
  const [loading, setLoading] = useState(hasAccess);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'entries' | 'lines' | 'sources'>('entries');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | JournalSourceType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | JournalEntryStatus>('all');
  const [periodFilter, setPeriodFilter] = useState<string>('all');
  const [branchOverride, setBranchOverride] = useState<{ scope: string; value: string } | null>(null);
  const branchFilter = branchOverride?.scope === currentBranchId ? branchOverride.value : currentBranchId;
  const setBranchFilter = (value: string) => setBranchOverride({ scope: currentBranchId, value });
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);

  // Manual Journal Modal state
  const [manualOpen, setManualOpen] = useState(false);
  const [manualDate, setManualDate] = useState(todayIso);
  const [manualBranchId, setManualBranchId] = useState<string>('');
  const [manualReference, setManualReference] = useState('');
  const [manualDescription, setManualDescription] = useState('');
  const [manualIdempotencyKey, setManualIdempotencyKey] = useState('');
  const [manualLines, setManualLines] = useState<ManualLineDraft[]>([
    makeLineDraft(1),
    makeLineDraft(2),
  ]);
  const [postingManual, setPostingManual] = useState(false);

  // Reversal Modal state
  const [reverseTarget, setReverseTarget] = useState<JournalEntry | null>(null);
  const [reversalDate, setReversalDate] = useState(todayIso);
  const [reversalReason, setReversalReason] = useState('');
  const [reversing, setReversing] = useState(false);

  const fetchAll = useCallback(async () => {
    const [
      nextEntries,
      nextLines,
      nextAccounts,
      nextCostCentres,
      nextPeriods,
      nextSettings,
    ] = await Promise.all([
      fetchJournalEntries(),
      fetchJournalLines(),
      fetchAccounts(),
      fetchCostCentres(),
      fetchFiscalPeriods(),
      fetchFinanceSettings(),
    ]);
    return {
      nextEntries,
      nextLines,
      nextAccounts,
      nextCostCentres,
      nextPeriods,
      nextSettings,
    };
  }, []);

  const load = useCallback(async () => {
    if (!hasAccess) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAll();
      setEntries(data.nextEntries);
      setLines(data.nextLines);
      setAccounts(data.nextAccounts);
      setCostCentres(data.nextCostCentres);
      setPeriods(data.nextPeriods);
      setSettings(data.nextSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load general ledger entries.');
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
        setEntries(data.nextEntries);
        setLines(data.nextLines);
        setAccounts(data.nextAccounts);
        setCostCentres(data.nextCostCentres);
        setPeriods(data.nextPeriods);
        setSettings(data.nextSettings);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load general ledger entries.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hasAccess, fetchAll]);

  const accountMap = useMemo(() => new Map(accounts.map((item) => [item.id, item])), [accounts]);
  const postableAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.is_active && a.is_postable)
        .sort((a, b) => a.code.localeCompare(b.code)),
    [accounts]
  );
  const activeCostCentres = useMemo(
    () => costCentres.filter((c) => c.is_active),
    [costCentres]
  );
  const costCentreMap = useMemo(
    () => new Map(costCentres.map((item) => [item.id, item])),
    [costCentres]
  );
  const periodMap = useMemo(() => new Map(periods.map((item) => [item.id, item])), [periods]);
  const entryMap = useMemo(() => new Map(entries.map((item) => [item.id, item])), [entries]);

  const linesByEntry = useMemo(() => {
    const grouped = new Map<string, JournalLine[]>();
    lines.forEach((line) => {
      const bucket = grouped.get(line.entry_id) ?? [];
      bucket.push(line);
      grouped.set(line.entry_id, bucket);
    });
    return grouped;
  }, [lines]);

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

  const filteredEntries = useMemo(() => {
    const term = search.trim().toLowerCase();
    return scopedEntries.filter((entry) => {
      if (branchFilter !== ALL_BRANCHES && entry.branch_id !== null && entry.branch_id !== branchFilter) {
        return false;
      }
      if (sourceFilter !== 'all' && entry.source_type !== sourceFilter) return false;
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (periodFilter !== 'all' && entry.period_id !== periodFilter) return false;
      if (!term) return true;
      const entryLines = linesByEntry.get(entry.id) ?? [];
      const lineAccounts = entryLines
        .map((line) => {
          const acc = accountMap.get(line.account_id);
          return `${acc?.code ?? ''} ${acc?.name ?? ''} ${line.memo ?? ''}`;
        })
        .join(' ');
      const haystack = `${entry.entry_no} ${entry.reference ?? ''} ${entry.description} ${lineAccounts}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [
    scopedEntries,
    branchFilter,
    sourceFilter,
    statusFilter,
    periodFilter,
    search,
    linesByEntry,
    accountMap,
  ]);

  const filteredEntryIds = useMemo(
    () => new Set(filteredEntries.map((entry) => entry.id)),
    [filteredEntries]
  );

  const filteredLines = useMemo(
    () => lines.filter((line) => filteredEntryIds.has(line.entry_id)),
    [lines, filteredEntryIds]
  );

  const entriesPagination = usePagination(filteredEntries);
  const linesPagination = usePagination(filteredLines);

  const summary = useMemo(() => {
    const scopedIds = new Set(scopedEntries.map((entry) => entry.id));
    const scopedLines = lines.filter((line) => scopedIds.has(line.entry_id));
    return {
      postedCount: scopedEntries.filter((entry) => entry.status === 'POSTED').length,
      reversedCount: scopedEntries.filter((entry) => entry.status === 'REVERSED').length,
      debitTotal: scopedLines.reduce((sum, line) => sum + Number(line.debit ?? 0), 0),
      creditTotal: scopedLines.reduce((sum, line) => sum + Number(line.credit ?? 0), 0),
    };
  }, [scopedEntries, lines]);

  const sourceBreakdown = useMemo(() => {
    return SOURCE_OPTIONS.map((source) => {
      const matchingEntries = scopedEntries.filter((e) => e.source_type === source);
      const volume = matchingEntries.reduce(
        (sum, entry) =>
          sum + (linesByEntry.get(entry.id) ?? []).reduce((s, l) => s + Number(l.debit ?? 0), 0),
        0
      );
      return {
        source,
        label: JOURNAL_SOURCE_LABEL[source],
        count: matchingEntries.length,
        postedCount: matchingEntries.filter((e) => e.status === 'POSTED').length,
        volume,
      };
    });
  }, [scopedEntries, linesByEntry]);

  const entryExportColumns = useMemo<ExportColumn<JournalEntry>[]>(
    () => [
      { header: 'Entry number', value: (entry) => entry.entry_no, width: 16 },
      { header: 'Entry date', value: (entry) => formatDate(entry.entry_date), width: 14 },
      { header: 'Source', value: (entry) => JOURNAL_SOURCE_LABEL[entry.source_type], width: 16 },
      { header: 'Reference', value: (entry) => entry.reference ?? '', width: 16 },
      { header: 'Description', value: (entry) => entry.description, width: 34 },
      {
        header: 'Branch',
        value: (entry) => (entry.branch_id ? branchName(entry.branch_id) : 'Tenant-wide'),
        width: 22,
      },
      { header: 'Period', value: (entry) => periodMap.get(entry.period_id)?.name ?? '', width: 16 },
      {
        header: 'Amount',
        value: (entry) =>
          (linesByEntry.get(entry.id) ?? []).reduce((sum, l) => sum + Number(l.debit ?? 0), 0),
        width: 14,
      },
      { header: 'Status', value: (entry) => entry.status, width: 12 },
    ],
    [branchName, periodMap, linesByEntry]
  );

  const lineExportColumns = useMemo<ExportColumn<JournalLine>[]>(
    () => [
      {
        header: 'Entry number',
        value: (line) => entryMap.get(line.entry_id)?.entry_no ?? '',
        width: 16,
      },
      {
        header: 'Entry date',
        value: (line) => {
          const entry = entryMap.get(line.entry_id);
          return entry ? formatDate(entry.entry_date) : '';
        },
        width: 14,
      },
      {
        header: 'Account code',
        value: (line) => accountMap.get(line.account_id)?.code ?? '',
        width: 14,
      },
      {
        header: 'Account name',
        value: (line) => accountMap.get(line.account_id)?.name ?? '',
        width: 26,
      },
      {
        header: 'Cost centre',
        value: (line) => (line.cost_centre_id ? costCentreMap.get(line.cost_centre_id)?.name ?? '' : ''),
        width: 18,
      },
      { header: 'Memo', value: (line) => line.memo ?? '', width: 28 },
      { header: 'Debit', value: (line) => Number(line.debit ?? 0), width: 14 },
      { header: 'Credit', value: (line) => Number(line.credit ?? 0), width: 14 },
    ],
    [entryMap, accountMap, costCentreMap]
  );

  const selectedEntry = selectedEntryId ? entryMap.get(selectedEntryId) ?? null : null;
  const selectedEntryLines = selectedEntry ? linesByEntry.get(selectedEntry.id) ?? [] : [];

  const canReverseEntry = (entry: JournalEntry) =>
    entry.status === 'POSTED' && !NON_REVERSIBLE_SOURCES.has(entry.source_type);

  const manualTotals = useMemo(() => {
    const totalDebit = manualLines.reduce((sum, l) => sum + (Number(l.debit) || 0), 0);
    const totalCredit = manualLines.reduce((sum, l) => sum + (Number(l.credit) || 0), 0);
    const diff = Math.abs(totalDebit - totalCredit);
    const validLines = manualLines.every(
      (l) =>
        Boolean(l.accountId) &&
        ((Number(l.debit) || 0) > 0 !== (Number(l.credit) || 0) > 0) &&
        (Number(l.debit) || 0) >= 0 &&
        (Number(l.credit) || 0) >= 0
    );
    const balanced = diff < 0.005 && totalDebit > 0 && validLines && manualLines.length >= 2;
    return { totalDebit, totalCredit, diff, balanced };
  }, [manualLines]);

  const openManualDialog = () => {
    setManualDate(todayIso());
    setManualBranchId(currentBranchId === ALL_BRANCHES ? '' : currentBranchId);
    setManualReference('');
    setManualDescription('');
    setManualIdempotencyKey(
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `jrn-${Date.now()}`
    );
    const firstAcc = postableAccounts[0]?.id ?? '';
    const secondAcc = postableAccounts[1]?.id ?? firstAcc;
    setManualLines([
      { ...makeLineDraft(1), accountId: firstAcc },
      { ...makeLineDraft(2), accountId: secondAcc },
    ]);
    setManualOpen(true);
  };

  const handlePostManualJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualDescription.trim()) {
      toast.error('Journal description is required.');
      return;
    }
    if (!manualTotals.balanced) {
      toast.error('Debits must equal credits and every line must have an account and positive amount.');
      return;
    }
    setPostingManual(true);
    try {
      const created = await postManualJournal({
        entry_date: manualDate,
        description: manualDescription.trim(),
        reference: manualReference.trim() || null,
        branch_id: manualBranchId || null,
        idempotency_key: manualIdempotencyKey || undefined,
        lines: manualLines.map((l) => ({
          account_id: l.accountId,
          cost_centre_id: l.costCentreId || null,
          memo: l.memo.trim() || undefined,
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
        })),
      });
      toast.success(`Posted manual journal ${created.entry_no}.`);
      setManualOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to post manual journal.');
    } finally {
      setPostingManual(false);
    }
  };

  const openReverseDialog = (entry: JournalEntry) => {
    setReverseTarget(entry);
    setReversalDate(todayIso());
    setReversalReason('');
  };

  const handleConfirmReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget || !reversalReason.trim()) {
      toast.error('Please enter a reason for reversing this journal entry.');
      return;
    }
    setReversing(true);
    try {
      const rev = await reverseGlJournal({
        entry_id: reverseTarget.id,
        reversal_date: reversalDate,
        reason: reversalReason.trim(),
      });
      toast.success(`Reversed ${reverseTarget.entry_no} via ${rev.entry_no}.`);
      setReverseTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to reverse journal entry.');
    } finally {
      setReversing(false);
    }
  };

  if (!hasAccess) {
    return <FinanceAccessDenied title="General ledger" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="General ledger"
        description={`Double-entry journal entries, manual postings, and reversals for ${branchName(
          currentBranchId === ALL_BRANCHES ? null : currentBranchId
        )}.`}
        actions={
          <>
            {activeTab === 'entries' ? (
              <ExportButton
                filename="journal-entries"
                sheetName="Journal entries"
                columns={entryExportColumns}
                rows={filteredEntries}
                disabled={loading}
              />
            ) : (
              <ExportButton
                filename="journal-lines"
                sheetName="Ledger lines"
                columns={lineExportColumns}
                rows={filteredLines}
                disabled={loading}
              />
            )}
            <Button variant="outline" size="sm" asChild className="whitespace-nowrap">
              <Link to="/finance/accounts">
                <Landmark className="h-4 w-4" />
                Chart of accounts
              </Link>
            </Button>
            <Button size="sm" onClick={openManualDialog} className="whitespace-nowrap">
              <Plus className="h-4 w-4" />
              New manual journal
            </Button>
          </>
        }
      />

      {loading ? (
        <LoadingBlock label="Loading general ledger" />
      ) : error ? (
        <FinanceErrorCard
          title="Could not load general ledger"
          error={error}
          onRetry={() => void load()}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <FinanceSummaryCard
              label="Posted entries"
              value={String(summary.postedCount)}
              hint="Active journal batches in scope"
              icon={BookOpen}
            />
            <FinanceSummaryCard
              label="Total debits"
              value={formatCurrency(summary.debitTotal, baseCurrency)}
              hint="Cumulative posted debit volume"
              icon={ArrowUpRight}
            />
            <FinanceSummaryCard
              label="Total credits"
              value={formatCurrency(summary.creditTotal, baseCurrency)}
              hint="Cumulative posted credit volume"
              icon={ArrowDownLeft}
            />
            <FinanceSummaryCard
              label="Reversed entries"
              value={String(summary.reversedCount)}
              hint="Voided or adjusted via reversal"
              icon={RotateCcw}
            />
          </div>

          <Card>
            <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    entriesPagination.setPage(1);
                    linesPagination.setPage(1);
                  }}
                  placeholder="Search entry no., reference, description, account or memo"
                  className="h-9 px-3 pl-9"
                  aria-label="Search journal entries"
                />
              </div>
              <Select
                value={sourceFilter}
                onValueChange={(value) => {
                  setSourceFilter(value as 'all' | JournalSourceType);
                  entriesPagination.setPage(1);
                  linesPagination.setPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-full px-3 lg:w-44" aria-label="Filter by source">
                  <SelectValue placeholder="All sources" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All sources</SelectItem>
                  {SOURCE_OPTIONS.map((source) => (
                    <SelectItem key={source} value={source}>
                      {JOURNAL_SOURCE_LABEL[source]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value as 'all' | JournalEntryStatus);
                  entriesPagination.setPage(1);
                  linesPagination.setPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-full px-3 lg:w-36" aria-label="Filter by status">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="POSTED">Posted</SelectItem>
                  <SelectItem value="REVERSED">Reversed</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={periodFilter}
                onValueChange={(value) => {
                  setPeriodFilter(value);
                  entriesPagination.setPage(1);
                  linesPagination.setPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-full px-3 lg:w-44" aria-label="Filter by fiscal period">
                  <SelectValue placeholder="All periods" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All periods</SelectItem>
                  {periods.map((period) => (
                    <SelectItem key={period.id} value={period.id}>
                      {period.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={branchFilter}
                onValueChange={(value) => {
                  setBranchFilter(value);
                  entriesPagination.setPage(1);
                  linesPagination.setPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-full px-3 lg:w-48" aria-label="Filter by branch">
                  <SelectValue placeholder="All branches" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_BRANCHES}>All branches</SelectItem>
                  {scopedBranches.map((branch) => (
                    <SelectItem key={branch.id} value={branch.id}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {selectedEntry ? (
            <JournalEntryDetailPanel
              entry={selectedEntry}
              lines={selectedEntryLines}
              accountMap={accountMap}
              costCentreMap={costCentreMap}
              periodMap={periodMap}
              branchName={branchName}
              currency={baseCurrency}
              reversalEntry={
                selectedEntry.reversed_by_entry_id
                  ? entryMap.get(selectedEntry.reversed_by_entry_id) ?? null
                  : null
              }
              headerActions={
                canReverseEntry(selectedEntry) ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openReverseDialog(selectedEntry)}
                    className="whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reverse entry
                  </Button>
                ) : null
              }
              onClose={() => setSelectedEntryId(null)}
            />
          ) : null}

          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as 'entries' | 'lines' | 'sources')}
            className="space-y-4"
          >
            <TabsList className="flex-wrap">
              <TabsTrigger value="entries">Journal entries ({filteredEntries.length})</TabsTrigger>
              <TabsTrigger value="lines">Ledger lines ({filteredLines.length})</TabsTrigger>
              <TabsTrigger value="sources">Source summary</TabsTrigger>
            </TabsList>

            <TabsContent value="entries" className="space-y-3">
              <div
                className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1"
                role="tablist"
                aria-label="Journal entry status sub-tabs"
              >
                {(
                  [
                    { key: 'all', label: `All (${scopedEntries.length})` },
                    { key: 'POSTED', label: `Posted (${summary.postedCount})` },
                    { key: 'REVERSED', label: `Reversed (${summary.reversedCount})` },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.key}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === sub.key}
                    onClick={() => {
                      setStatusFilter(sub.key);
                      entriesPagination.setPage(1);
                      linesPagination.setPage(1);
                    }}
                    className={cn(
                      'whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors',
                      statusFilter === sub.key
                        ? 'bg-forest font-semibold text-on-forest'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {filteredEntries.length === 0 ? (
                <EmptyState
                  title="No journal entries match these filters"
                  description="Issue an invoice, record a payment, or post a manual journal entry to generate balanced postings."
                />
              ) : (
                <Card>
                  <CardContent className="p-0">
                    <div className="w-full max-w-full overflow-x-auto bg-card">
                      <table className="w-full min-w-max text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Entry no.</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Date</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Source</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Description</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Branch</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Period</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Amount</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {entriesPagination.pageItems.map((entry) => {
                            const entryLines = linesByEntry.get(entry.id) ?? [];
                            const total = entryLines.reduce(
                              (sum, line) => sum + Number(line.debit ?? 0),
                              0
                            );
                            const period = periodMap.get(entry.period_id);
                            const isSelected = selectedEntryId === entry.id;
                            return (
                              <tr
                                key={entry.id}
                                className={cn(
                                  'border-b border-border/60 transition-colors last:border-0 hover:bg-muted/50',
                                  isSelected && 'bg-mint-soft/40'
                                )}
                              >
                                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-foreground">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedEntryId(entry.id)}
                                    className="font-mono text-xs font-medium text-primary underline-offset-4 hover:underline"
                                  >
                                    {entry.entry_no}
                                  </button>
                                </td>
                                <td className="tabular-nums whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {formatDate(entry.entry_date)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-foreground">
                                  {JOURNAL_SOURCE_LABEL[entry.source_type]}
                                </td>
                                <td className="max-w-xs truncate px-4 py-3 text-foreground">
                                  <span>{entry.description}</span>
                                  {entry.reference ? (
                                    <span className="ml-2 font-mono text-xs text-muted-foreground">
                                      ({entry.reference})
                                    </span>
                                  ) : null}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {entry.branch_id ? branchName(entry.branch_id) : 'Tenant-wide'}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {period?.name ?? '—'}
                                </td>
                                <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right font-medium text-foreground">
                                  {formatCurrency(total, baseCurrency)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <StatusBadge
                                    label={entry.status === 'POSTED' ? 'Posted' : 'Reversed'}
                                    tone={entry.status === 'POSTED' ? 'positive' : 'caution'}
                                  />
                                </td>
                                <td className="whitespace-nowrap px-4 py-2 text-right">
                                  <div className="inline-flex items-center justify-end gap-1">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      title="Inspect journal lines"
                                      aria-label={`Inspect journal entry ${entry.entry_no}`}
                                      onClick={() => setSelectedEntryId(entry.id)}
                                    >
                                      <Eye className="h-4 w-4" />
                                    </Button>
                                    {canReverseEntry(entry) ? (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8"
                                        title="Reverse journal entry"
                                        aria-label={`Reverse journal entry ${entry.entry_no}`}
                                        onClick={() => openReverseDialog(entry)}
                                      >
                                        <RotateCcw className="h-3.5 w-3.5" />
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
                    <TablePagination
                      page={entriesPagination.page}
                      pageSize={entriesPagination.pageSize}
                      totalItems={entriesPagination.totalItems}
                      onPageChange={entriesPagination.setPage}
                      onPageSizeChange={entriesPagination.setPageSize}
                      itemLabel="entries"
                    />
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="lines">
              {filteredLines.length === 0 ? (
                <EmptyState
                  title="No ledger lines match these filters"
                  description="Adjust the search, source, period or branch filter to view ledger lines."
                />
              ) : (
                <Card>
                  <CardContent className="p-0">
                    <div className="w-full max-w-full overflow-x-auto bg-card">
                      <table className="w-full min-w-max text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Entry no.</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Date</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Account</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Cost centre</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Memo</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Debit</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Credit</th>
                          </tr>
                        </thead>
                        <tbody>
                          {linesPagination.pageItems.map((line) => {
                            const entry = entryMap.get(line.entry_id);
                            const account = accountMap.get(line.account_id);
                            const costCentre = line.cost_centre_id
                              ? costCentreMap.get(line.cost_centre_id)
                              : undefined;
                            return (
                              <tr
                                key={line.id}
                                className="border-b border-border/60 transition-colors last:border-0 hover:bg-muted/50"
                              >
                                <td className="whitespace-nowrap px-4 py-3">
                                  {entry ? (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedEntryId(entry.id)}
                                      className="font-mono text-xs font-medium text-primary underline-offset-4 hover:underline"
                                    >
                                      {entry.entry_no}
                                    </button>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="tabular-nums whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {entry ? formatDate(entry.entry_date) : '—'}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <span className="font-mono text-xs text-muted-foreground">
                                    {account?.code ?? '—'}
                                  </span>{' '}
                                  <span className="font-medium text-foreground">
                                    {account?.name ?? 'Unknown account'}
                                  </span>
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {costCentre?.name ?? '—'}
                                </td>
                                <td className="px-4 py-3 text-muted-foreground">
                                  {line.memo ?? '—'}
                                </td>
                                <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right text-foreground">
                                  {Number(line.debit) > 0
                                    ? formatCurrency(line.debit, baseCurrency)
                                    : '—'}
                                </td>
                                <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right text-foreground">
                                  {Number(line.credit) > 0
                                    ? formatCurrency(line.credit, baseCurrency)
                                    : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <TablePagination
                      page={linesPagination.page}
                      pageSize={linesPagination.pageSize}
                      totalItems={linesPagination.totalItems}
                      onPageChange={linesPagination.setPage}
                      onPageSizeChange={linesPagination.setPageSize}
                      itemLabel="lines"
                    />
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="sources">
              <Card>
                <CardContent className="p-0">
                  <div className="w-full overflow-x-auto bg-card">
                    <table className="w-full min-w-[480px] text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                          <th className="px-4 py-3 font-medium">Posting source</th>
                          <th className="px-4 py-3 text-right font-medium">Total entries</th>
                          <th className="px-4 py-3 text-right font-medium">Posted</th>
                          <th className="px-4 py-3 text-right font-medium">Posted volume</th>
                          <th className="px-4 py-3 text-right font-medium">Filter</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {sourceBreakdown.map((item) => (
                          <tr key={item.source} className="hover:bg-muted/40">
                            <td className="px-4 py-3 font-medium text-foreground">{item.label}</td>
                            <td className="tabular-nums px-4 py-3 text-right text-muted-foreground">
                              {item.count}
                            </td>
                            <td className="tabular-nums px-4 py-3 text-right text-muted-foreground">
                              {item.postedCount}
                            </td>
                            <td className="tabular-nums px-4 py-3 text-right font-semibold text-foreground">
                              {formatCurrency(item.volume, baseCurrency)}
                            </td>
                            <td className="px-4 py-2 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={item.count === 0}
                                onClick={() => {
                                  setSourceFilter(item.source);
                                  setActiveTab('entries');
                                  entriesPagination.setPage(1);
                                }}
                                className="text-xs text-forest"
                              >
                                View entries
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}

      {/* New Manual Journal Dialog */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-3xl">
          <DialogHeader>
            <DialogTitle>New manual journal entry</DialogTitle>
            <DialogDescription>
              Post balanced adjustment or accrual lines directly to an open fiscal period.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePostManualJournal} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="manual-date">Entry date</Label>
                <Input
                  id="manual-date"
                  type="date"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="manual-branch">Branch scope</Label>
                <select
                  id="manual-branch"
                  value={manualBranchId}
                  onChange={(e) => setManualBranchId(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Tenant-wide</option>
                  {scopedBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="manual-ref">Reference (optional)</Label>
                <Input
                  id="manual-ref"
                  value={manualReference}
                  onChange={(e) => setManualReference(e.target.value)}
                  placeholder="e.g. JV-2026-014"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manual-desc">Description</Label>
              <Input
                id="manual-desc"
                value={manualDescription}
                onChange={(e) => setManualDescription(e.target.value)}
                placeholder="e.g. Month-end utilities accrual for Main Campus"
                required
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Journal lines</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setManualLines((prev) => [...prev, makeLineDraft(prev.length + 1)])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add line
                </Button>
              </div>

              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-border bg-page/60 text-left text-xs uppercase tracking-[0.12em] text-muted-foreground">
                      <th className="px-2.5 py-2 font-medium">Account</th>
                      <th className="px-2.5 py-2 font-medium">Cost centre</th>
                      <th className="px-2.5 py-2 font-medium">Memo</th>
                      <th className="px-2.5 py-2 text-right font-medium">Debit</th>
                      <th className="px-2.5 py-2 text-right font-medium">Credit</th>
                      <th className="px-2 py-2 text-right font-medium" aria-label="Remove" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {manualLines.map((line, index) => (
                      <tr key={line.key}>
                        <td className="px-2 py-2">
                          <select
                            aria-label={`Line ${index + 1} account`}
                            value={line.accountId}
                            onChange={(e) =>
                              setManualLines((prev) =>
                                prev.map((row) =>
                                  row.key === line.key ? { ...row, accountId: e.target.value } : row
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
                          <select
                            aria-label={`Line ${index + 1} cost centre`}
                            value={line.costCentreId}
                            onChange={(e) =>
                              setManualLines((prev) =>
                                prev.map((row) =>
                                  row.key === line.key
                                    ? { ...row, costCentreId: e.target.value }
                                    : row
                                )
                              )
                            }
                            className={SELECT_CLS}
                          >
                            <option value="">None</option>
                            {activeCostCentres.map((cc) => (
                              <option key={cc.id} value={cc.id}>
                                {cc.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-2">
                          <Input
                            aria-label={`Line ${index + 1} memo`}
                            value={line.memo}
                            onChange={(e) =>
                              setManualLines((prev) =>
                                prev.map((row) =>
                                  row.key === line.key ? { ...row, memo: e.target.value } : row
                                )
                              )
                            }
                            placeholder="Line memo"
                            className="h-9"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <Input
                            aria-label={`Line ${index + 1} debit`}
                            type="number"
                            step="0.01"
                            min="0"
                            value={line.debit}
                            onChange={(e) =>
                              setManualLines((prev) =>
                                prev.map((row) =>
                                  row.key === line.key
                                    ? { ...row, debit: e.target.value, credit: e.target.value ? '' : row.credit }
                                    : row
                                )
                              )
                            }
                            className="h-9 w-28 text-right tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <Input
                            aria-label={`Line ${index + 1} credit`}
                            type="number"
                            step="0.01"
                            min="0"
                            value={line.credit}
                            onChange={(e) =>
                              setManualLines((prev) =>
                                prev.map((row) =>
                                  row.key === line.key
                                    ? { ...row, credit: e.target.value, debit: e.target.value ? '' : row.debit }
                                    : row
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
                            disabled={manualLines.length <= 2}
                            onClick={() =>
                              setManualLines((prev) => prev.filter((row) => row.key !== line.key))
                            }
                            aria-label={`Remove line ${index + 1}`}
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
                      <td colSpan={3} className="px-3 py-2 text-xs text-muted-foreground">
                        {manualTotals.balanced
                          ? 'Balanced entry ready to post'
                          : `Out of balance by ${formatCurrency(manualTotals.diff, baseCurrency)}`}
                      </td>
                      <td className="tabular-nums px-2.5 py-2 text-right text-foreground">
                        {formatCurrency(manualTotals.totalDebit, baseCurrency)}
                      </td>
                      <td className="tabular-nums px-2.5 py-2 text-right text-foreground">
                        {formatCurrency(manualTotals.totalCredit, baseCurrency)}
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
                onClick={() => setManualOpen(false)}
                disabled={postingManual}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={postingManual || !manualTotals.balanced}>
                {postingManual ? 'Posting…' : 'Post journal entry'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reverse Journal Entry Dialog */}
      <Dialog
        open={Boolean(reverseTarget)}
        onOpenChange={(open) => (!open ? setReverseTarget(null) : undefined)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reverse journal {reverseTarget?.entry_no}</DialogTitle>
            <DialogDescription>
              Posts an equal-and-opposite reversal batch in an open fiscal period and marks the original entry as Reversed.
            </DialogDescription>
          </DialogHeader>
          {reverseTarget ? (
            <form onSubmit={handleConfirmReverse} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="rev-date">Reversal date</Label>
                <Input
                  id="rev-date"
                  type="date"
                  value={reversalDate}
                  onChange={(e) => setReversalDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rev-reason">Reason for reversal</Label>
                <Input
                  id="rev-reason"
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  placeholder="e.g. Posted to wrong expense account"
                  required
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReverseTarget(null)}
                  disabled={reversing}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="destructive" disabled={reversing}>
                  {reversing ? 'Reversing…' : 'Confirm reversal'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
