import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Eye,
  Landmark,
  Pencil,
  Plus,
  Scale,
  Search,
  TrendingUp,
  Wallet,
  X,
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
} from '@/components/finance/FinanceShared';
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
import { cn } from '@/lib/utils';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  createGlAccount,
  fetchAccounts,
  fetchFinanceAccountMappings,
  fetchFinanceSettings,
  fetchJournalEntries,
  fetchJournalLines,
  updateGlAccount,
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
  NormalBalance,
} from '@/types/types';

interface AccountTrialRow extends Account {
  debits: number;
  credits: number;
  netBalance: number;
  postingCount: number;
}

interface StatementExportRow {
  section: string;
  code: string;
  name: string;
  amount: number;
}

interface CashBookRow {
  id: string;
  entryDate: string;
  entryNo: string;
  reference: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

const ACCOUNT_TYPES: ('ALL' | AccountType)[] = [
  'ALL',
  'ASSET',
  'LIABILITY',
  'EQUITY',
  'INCOME',
  'EXPENSE',
];

const SELECT_CLS =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50';

function defaultNormalBalance(type: AccountType): NormalBalance {
  return type === 'ASSET' || type === 'EXPENSE' ? 'DEBIT' : 'CREDIT';
}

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

  const [primaryTab, setPrimaryTab] = useState<'chart' | 'trial-balance' | 'statements'>('chart');
  const [statementTab, setStatementTab] = useState<'income-expenditure' | 'balance-sheet' | 'cash-book'>(
    'income-expenditure'
  );
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | AccountType>('ALL');
  const [asAtDate, setAsAtDate] = useState('');
  const [stmtFromDate, setStmtFromDate] = useState('');
  const [stmtToDate, setStmtToDate] = useState('');
  const [cashBookAccountId, setCashBookAccountId] = useState('');
  const [inspectAccountId, setInspectAccountId] = useState<string | null>(null);

  // Create Account Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<AccountType>('EXPENSE');
  const [newNormal, setNewNormal] = useState<NormalBalance>('DEBIT');
  const [newParentId, setNewParentId] = useState('');
  const [newIsPostable, setNewIsPostable] = useState(true);
  const [savingAccount, setSavingAccount] = useState(false);

  // Edit Account Modal
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [editName, setEditName] = useState('');
  const [editParentId, setEditParentId] = useState('');
  const [editIsActive, setEditIsActive] = useState(true);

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

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const sortedAccounts = useMemo(() => {
    return [...accounts].sort((a, b) => {
      const aGroup = (a.parent_id ? accountMap.get(a.parent_id)?.code : undefined) ?? a.code;
      const bGroup = (b.parent_id ? accountMap.get(b.parent_id)?.code : undefined) ?? b.code;
      const groupCmp = aGroup.localeCompare(bGroup);
      if (groupCmp !== 0) return groupCmp;
      const postableCmp = (a.is_postable ? 1 : 0) - (b.is_postable ? 1 : 0);
      if (postableCmp !== 0) return postableCmp;
      return a.code.localeCompare(b.code);
    });
  }, [accounts, accountMap]);

  const scopedEntries = useMemo(
    () => entries.filter((entry) => inScope(entry.branch_id, currentBranchId)),
    [entries, currentBranchId]
  );

  const asAtEntries = useMemo(() => {
    if (!asAtDate) return scopedEntries;
    return scopedEntries.filter((entry) => entry.entry_date <= asAtDate);
  }, [scopedEntries, asAtDate]);

  const entryMap = useMemo(
    () => new Map(asAtEntries.map((entry) => [entry.id, entry])),
    [asAtEntries]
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

    return sortedAccounts.map((account) => {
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
  }, [sortedAccounts, lines, entryMap]);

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
      activeCount: accounts.filter((a) => a.is_active && a.is_postable).length,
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
      { header: 'Level', value: (row) => (row.is_postable ? 'Postable' : 'Header'), width: 12 },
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

  const rowsPagination = usePagination(filteredRows, 100);
  const inspectedLinesPagination = usePagination(inspectedLines);

  const groupedTrialBalance = useMemo(() => {
    const groups: AccountType[] = ['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'];
    return groups.map((groupType) => {
      const groupRows = trialRows.filter((r) => r.account_type === groupType && r.is_postable);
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

  // Financial Statements Computations
  const incomeExpenditure = useMemo(() => {
    const rangedEntryIds = new Set(
      scopedEntries
        .filter((e) => {
          if (stmtFromDate && e.entry_date < stmtFromDate) return false;
          if (stmtToDate && e.entry_date > stmtToDate) return false;
          return true;
        })
        .map((e) => e.id)
    );
    const sums = new Map<string, { dr: number; cr: number }>();
    lines.forEach((l) => {
      if (!rangedEntryIds.has(l.entry_id)) return;
      const cur = sums.get(l.account_id) ?? { dr: 0, cr: 0 };
      cur.dr += Number(l.debit ?? 0);
      cur.cr += Number(l.credit ?? 0);
      sums.set(l.account_id, cur);
    });

    const incomeRows = sortedAccounts
      .filter((a) => a.is_postable && a.account_type === 'INCOME')
      .map((a) => {
        const s = sums.get(a.id) ?? { dr: 0, cr: 0 };
        return { account: a, amount: s.cr - s.dr };
      })
      .filter((r) => Math.abs(r.amount) > 0.001 || r.account.is_active);

    const expenseRows = sortedAccounts
      .filter((a) => a.is_postable && a.account_type === 'EXPENSE')
      .map((a) => {
        const s = sums.get(a.id) ?? { dr: 0, cr: 0 };
        return { account: a, amount: s.dr - s.cr };
      })
      .filter((r) => Math.abs(r.amount) > 0.001 || r.account.is_active);

    const totalIncome = incomeRows.reduce((s, r) => s + r.amount, 0);
    const totalExpense = expenseRows.reduce((s, r) => s + r.amount, 0);
    const netSurplus = totalIncome - totalExpense;

    const exportRows: StatementExportRow[] = [
      ...incomeRows.map((r) => ({
        section: 'Income',
        code: r.account.code,
        name: r.account.name,
        amount: r.amount,
      })),
      { section: 'Income', code: '', name: 'Total Income', amount: totalIncome },
      ...expenseRows.map((r) => ({
        section: 'Expenditure',
        code: r.account.code,
        name: r.account.name,
        amount: r.amount,
      })),
      { section: 'Expenditure', code: '', name: 'Total Expenditure', amount: totalExpense },
      { section: 'Summary', code: '', name: 'Net Surplus / (Deficit)', amount: netSurplus },
    ];

    return { incomeRows, expenseRows, totalIncome, totalExpense, netSurplus, exportRows };
  }, [scopedEntries, lines, sortedAccounts, stmtFromDate, stmtToDate]);

  const balanceSheet = useMemo(() => {
    const assetRows = trialRows.filter((r) => r.is_postable && r.account_type === 'ASSET');
    const liabilityRows = trialRows.filter((r) => r.is_postable && r.account_type === 'LIABILITY');
    const equityRows = trialRows.filter((r) => r.is_postable && r.account_type === 'EQUITY');
    const incomeTotal = trialRows
      .filter((r) => r.is_postable && r.account_type === 'INCOME')
      .reduce((s, r) => s + (r.credits - r.debits), 0);
    const expenseTotal = trialRows
      .filter((r) => r.is_postable && r.account_type === 'EXPENSE')
      .reduce((s, r) => s + (r.debits - r.credits), 0);
    const currentSurplus = incomeTotal - expenseTotal;

    const totalAssets = assetRows.reduce((s, r) => s + r.netBalance, 0);
    const totalLiabilities = liabilityRows.reduce((s, r) => s + r.netBalance, 0);
    const totalEquity = equityRows.reduce((s, r) => s + r.netBalance, 0) + currentSurplus;
    const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;
    const balanced = Math.abs(totalAssets - totalLiabilitiesAndEquity) < 0.01;

    const exportRows: StatementExportRow[] = [
      ...assetRows.map((r) => ({
        section: 'Assets',
        code: r.code,
        name: r.name,
        amount: r.netBalance,
      })),
      { section: 'Assets', code: '', name: 'Total Assets', amount: totalAssets },
      ...liabilityRows.map((r) => ({
        section: 'Liabilities',
        code: r.code,
        name: r.name,
        amount: r.netBalance,
      })),
      { section: 'Liabilities', code: '', name: 'Total Liabilities', amount: totalLiabilities },
      ...equityRows.map((r) => ({
        section: 'Equity',
        code: r.code,
        name: r.name,
        amount: r.netBalance,
      })),
      {
        section: 'Equity',
        code: 'SURPLUS',
        name: 'Current Period Surplus / (Deficit)',
        amount: currentSurplus,
      },
      {
        section: 'Summary',
        code: '',
        name: 'Total Liabilities & Equity',
        amount: totalLiabilitiesAndEquity,
      },
    ];

    return {
      assetRows,
      liabilityRows,
      equityRows,
      currentSurplus,
      totalAssets,
      totalLiabilities,
      totalEquity,
      totalLiabilitiesAndEquity,
      balanced,
      exportRows,
    };
  }, [trialRows]);

  const cashAccounts = useMemo(() => {
    const cashMappingIds = new Set(
      mappings
        .filter((m) =>
          ['FEE_CASH', 'FEE_BANK', 'FEE_MPESA', 'FEE_STRIPE', 'PETTY_CASH'].includes(m.mapping_key)
        )
        .map((m) => m.account_id)
    );
    const flagged = sortedAccounts.filter(
      (a) =>
        a.is_postable &&
        a.account_type === 'ASSET' &&
        (cashMappingIds.has(a.id) ||
          /^10\d\d$/.test(a.code) ||
          /cash|bank|mpesa|m-pesa|stripe|petty/i.test(a.name))
    );
    if (flagged.length > 0) return flagged;
    return sortedAccounts.filter((a) => a.is_postable && a.account_type === 'ASSET');
  }, [sortedAccounts, mappings]);

  const effectiveCashAccountId =
    cashBookAccountId && cashAccounts.some((a) => a.id === cashBookAccountId)
      ? cashBookAccountId
      : cashAccounts[0]?.id ?? '';

  const cashBook = useMemo(() => {
    if (!effectiveCashAccountId) {
      return { openingBalance: 0, rows: [] as CashBookRow[], closingBalance: 0, inflows: 0, outflows: 0 };
    }
    const scopedEntryMap = new Map(scopedEntries.map((e) => [e.id, e]));
    const matching = lines
      .filter((l) => l.account_id === effectiveCashAccountId && scopedEntryMap.has(l.entry_id))
      .map((l) => ({ line: l, entry: scopedEntryMap.get(l.entry_id)! }))
      .sort((a, b) => {
        const d = a.entry.entry_date.localeCompare(b.entry.entry_date);
        return d !== 0 ? d : a.entry.entry_no.localeCompare(b.entry.entry_no);
      });

    let openingBalance = 0;
    const rows: CashBookRow[] = [];
    let running = 0;
    let inflows = 0;
    let outflows = 0;

    matching.forEach(({ line, entry }) => {
      const dr = Number(line.debit ?? 0);
      const cr = Number(line.credit ?? 0);
      if (stmtFromDate && entry.entry_date < stmtFromDate) {
        openingBalance += dr - cr;
        return;
      }
      if (stmtToDate && entry.entry_date > stmtToDate) return;
      if (rows.length === 0) running = openingBalance;
      running += dr - cr;
      inflows += dr;
      outflows += cr;
      rows.push({
        id: line.id,
        entryDate: entry.entry_date,
        entryNo: entry.entry_no,
        reference: entry.reference ?? '',
        description: line.memo || entry.description,
        debit: dr,
        credit: cr,
        runningBalance: running,
      });
    });

    const closingBalance = rows.length === 0 ? openingBalance : running;
    return { openingBalance, rows, closingBalance, inflows, outflows };
  }, [effectiveCashAccountId, scopedEntries, lines, stmtFromDate, stmtToDate]);

  const statementExportColumns = useMemo<ExportColumn<StatementExportRow>[]>(
    () => [
      { header: 'Section', value: (r) => r.section, width: 16 },
      { header: 'Code', value: (r) => r.code, width: 12 },
      { header: 'Account / Line item', value: (r) => r.name, width: 32 },
      { header: 'Amount', value: (r) => r.amount, width: 16 },
    ],
    []
  );

  const cashBookExportColumns = useMemo<ExportColumn<CashBookRow>[]>(
    () => [
      { header: 'Date', value: (r) => formatDate(r.entryDate), width: 14 },
      { header: 'Entry no.', value: (r) => r.entryNo, width: 16 },
      { header: 'Reference', value: (r) => r.reference, width: 16 },
      { header: 'Description', value: (r) => r.description, width: 32 },
      { header: 'Inflow (Dr)', value: (r) => r.debit, width: 14 },
      { header: 'Outflow (Cr)', value: (r) => r.credit, width: 14 },
      { header: 'Running balance', value: (r) => r.runningBalance, width: 16 },
    ],
    []
  );

  const openCreateModal = () => {
    setNewCode('');
    setNewName('');
    setNewType('EXPENSE');
    setNewNormal('DEBIT');
    setNewParentId('');
    setNewIsPostable(true);
    setCreateOpen(true);
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newName.trim()) {
      toast.error('Account code and name are required.');
      return;
    }
    setSavingAccount(true);
    try {
      await createGlAccount({
        code: newCode.trim(),
        name: newName.trim(),
        account_type: newType,
        normal_balance: newNormal,
        parent_id: newParentId || null,
        is_postable: newIsPostable,
      });
      toast.success(`Account ${newCode.trim()} created.`);
      setCreateOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create GL account.');
    } finally {
      setSavingAccount(false);
    }
  };

  const openEditModal = (account: Account) => {
    setEditingAccount(account);
    setEditName(account.name);
    setEditParentId(account.parent_id ?? '');
    setEditIsActive(account.is_active);
  };

  const handleUpdateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount || !editName.trim()) {
      toast.error('Account name is required.');
      return;
    }
    setSavingAccount(true);
    try {
      await updateGlAccount({
        account_id: editingAccount.id,
        name: editName.trim(),
        parent_id: editParentId || null,
        is_active: editingAccount.is_system ? editingAccount.is_active : editIsActive,
      });
      toast.success(`Account ${editingAccount.code} updated.`);
      setEditingAccount(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update GL account.');
    } finally {
      setSavingAccount(false);
    }
  };

  if (!hasAccess) {
    return <FinanceAccessDenied title="Chart of accounts" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Chart of accounts"
        description={`Account hierarchy, trial balance, and statutory financial statements for ${branchName(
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
            <Button variant="outline" size="sm" asChild className="whitespace-nowrap">
              <Link to="/finance/ledger">
                <BookOpen className="h-4 w-4" />
                General ledger
              </Link>
            </Button>
            <Button size="sm" onClick={openCreateModal} className="whitespace-nowrap">
              <Plus className="h-4 w-4" />
              New account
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
              hint={`${accounts.length} total accounts & headers`}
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
                              <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-muted-foreground">
                                {formatDate(entry.entry_date)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-medium text-foreground">
                                {entry.entry_no}
                              </td>
                              <td className="max-w-xs truncate px-3 py-2.5 text-foreground">
                                {line.memo || entry.description}
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-right text-foreground">
                                {Number(line.debit) > 0
                                  ? formatCurrency(line.debit, baseCurrency)
                                  : '—'}
                              </td>
                              <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-right text-foreground">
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
            onValueChange={(value) =>
              setPrimaryTab(value as 'chart' | 'trial-balance' | 'statements')
            }
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <TabsList className="flex-wrap">
                <TabsTrigger value="chart" className="whitespace-nowrap">
                  Chart &amp; balances ({accounts.length})
                </TabsTrigger>
                <TabsTrigger value="trial-balance" className="whitespace-nowrap">
                  Trial balance statement
                </TabsTrigger>
                <TabsTrigger value="statements" className="whitespace-nowrap">
                  Financial statements
                </TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-2">
                <Label htmlFor="coa-as-at-date" className="whitespace-nowrap text-xs text-muted-foreground">
                  As-at date
                </Label>
                <Input
                  id="coa-as-at-date"
                  type="date"
                  value={asAtDate}
                  onChange={(e) => setAsAtDate(e.target.value)}
                  className="h-9 w-40"
                />
                {asAtDate ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setAsAtDate('')}
                    className="h-9 whitespace-nowrap px-2 text-xs"
                  >
                    Clear
                  </Button>
                ) : null}
              </div>
            </div>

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
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rowsPagination.pageItems.map((row) => {
                            const isHeader = !row.is_postable;
                            const isChild = Boolean(row.parent_id);
                            return (
                              <tr
                                key={row.id}
                                className={cn(
                                  'border-b border-border/60 transition-colors last:border-0 hover:bg-muted/50',
                                  isHeader && 'bg-page/60',
                                  inspectAccountId === row.id && 'bg-mint-soft/40'
                                )}
                              >
                                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-foreground">
                                  {row.code}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <div className={cn('flex items-center gap-2', isChild && 'pl-4')}>
                                    {isChild ? (
                                      <span className="text-xs text-muted-foreground" aria-hidden="true">
                                        ↳
                                      </span>
                                    ) : null}
                                    <span
                                      className={cn(
                                        isHeader
                                          ? 'font-semibold uppercase tracking-wide text-xs text-muted-foreground'
                                          : 'font-medium text-foreground'
                                      )}
                                    >
                                      {row.name}
                                    </span>
                                    {isHeader ? (
                                      <span className="rounded border border-border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                                        Group
                                      </span>
                                    ) : null}
                                    {row.is_system ? (
                                      <span className="rounded border border-border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                                        System
                                      </span>
                                    ) : null}
                                  </div>
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {ACCOUNT_TYPE_LABEL[row.account_type]}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                                  {row.normal_balance === 'DEBIT' ? 'Debit' : 'Credit'}
                                </td>
                                <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right text-foreground">
                                  {isHeader ? '—' : formatCurrency(row.debits, baseCurrency)}
                                </td>
                                <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right text-foreground">
                                  {isHeader ? '—' : formatCurrency(row.credits, baseCurrency)}
                                </td>
                                <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right font-medium text-foreground">
                                  {isHeader ? '—' : formatCurrency(row.netBalance, baseCurrency)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <StatusBadge
                                    label={row.is_active ? 'Active' : 'Inactive'}
                                    tone={row.is_active ? 'positive' : 'neutral'}
                                  />
                                </td>
                                <td className="whitespace-nowrap px-4 py-2 text-right">
                                  <div className="inline-flex items-center justify-end gap-1">
                                    {!isHeader ? (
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
                                    ) : null}
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      title="Edit account"
                                      aria-label={`Edit account ${row.code} ${row.name}`}
                                      onClick={() => openEditModal(row)}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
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
                                <td className="tabular-nums px-4 py-2.5 text-right text-foreground">
                                  {formatCurrency(row.debits, baseCurrency)}
                                </td>
                                <td className="tabular-nums px-4 py-2.5 text-right text-foreground">
                                  {formatCurrency(row.credits, baseCurrency)}
                                </td>
                                <td className="tabular-nums px-4 py-2.5 text-right font-semibold text-foreground">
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

            <TabsContent value="statements" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1"
                  role="tablist"
                  aria-label="Financial statement views"
                >
                  {(
                    [
                      { key: 'income-expenditure', label: 'Income & expenditure' },
                      { key: 'balance-sheet', label: 'Balance sheet' },
                      { key: 'cash-book', label: 'Cash book' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      role="tab"
                      aria-selected={statementTab === item.key}
                      onClick={() => setStatementTab(item.key)}
                      className={cn(
                        'whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                        statementTab === item.key
                          ? 'bg-forest font-semibold text-on-forest'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {statementTab !== 'balance-sheet' ? (
                    <>
                      <Label htmlFor="stmt-from" className="text-xs text-muted-foreground">
                        From
                      </Label>
                      <Input
                        id="stmt-from"
                        type="date"
                        value={stmtFromDate}
                        onChange={(e) => setStmtFromDate(e.target.value)}
                        className="h-9 w-36"
                      />
                      <Label htmlFor="stmt-to" className="text-xs text-muted-foreground">
                        To
                      </Label>
                      <Input
                        id="stmt-to"
                        type="date"
                        value={stmtToDate}
                        onChange={(e) => setStmtToDate(e.target.value)}
                        className="h-9 w-36"
                      />
                    </>
                  ) : null}

                  {statementTab === 'income-expenditure' ? (
                    <ExportButton
                      filename="income-and-expenditure"
                      sheetName="Income & Expenditure"
                      columns={statementExportColumns}
                      rows={incomeExpenditure.exportRows}
                    />
                  ) : statementTab === 'balance-sheet' ? (
                    <ExportButton
                      filename="balance-sheet"
                      sheetName="Balance Sheet"
                      columns={statementExportColumns}
                      rows={balanceSheet.exportRows}
                    />
                  ) : (
                    <ExportButton
                      filename="cash-book"
                      sheetName="Cash Book"
                      columns={cashBookExportColumns}
                      rows={cashBook.rows}
                    />
                  )}
                </div>
              </div>

              {statementTab === 'income-expenditure' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <FinanceSummaryCard
                      label="Total income"
                      value={formatCurrency(incomeExpenditure.totalIncome, baseCurrency)}
                      hint="Credits net of reversals"
                      icon={TrendingUp}
                    />
                    <FinanceSummaryCard
                      label="Total expenditure"
                      value={formatCurrency(incomeExpenditure.totalExpense, baseCurrency)}
                      hint="Posted operating expenses"
                      icon={Wallet}
                    />
                    <FinanceSummaryCard
                      label={incomeExpenditure.netSurplus >= 0 ? 'Net surplus' : 'Net deficit'}
                      value={formatCurrency(incomeExpenditure.netSurplus, baseCurrency)}
                      hint="Income less expenditure"
                      icon={Scale}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <Card>
                      <CardHeader className="border-b border-border bg-page/40 pb-3">
                        <CardTitle className="text-sm font-semibold">Income accounts</CardTitle>
                      </CardHeader>
                      <CardContent className="p-0">
                        <table className="w-full text-sm">
                          <tbody className="divide-y divide-border/60">
                            {incomeExpenditure.incomeRows.map((row) => (
                              <tr key={row.account.id}>
                                <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                                  {row.account.code}
                                </td>
                                <td className="px-4 py-2.5 text-foreground">{row.account.name}</td>
                                <td className="tabular-nums px-4 py-2.5 text-right font-medium text-foreground">
                                  {formatCurrency(row.amount, baseCurrency)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="border-t border-border bg-page/60 font-semibold">
                              <td colSpan={2} className="px-4 py-2.5 text-foreground">
                                Total Income
                              </td>
                              <td className="tabular-nums px-4 py-2.5 text-right text-foreground">
                                {formatCurrency(incomeExpenditure.totalIncome, baseCurrency)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader className="border-b border-border bg-page/40 pb-3">
                        <CardTitle className="text-sm font-semibold">Expenditure accounts</CardTitle>
                      </CardHeader>
                      <CardContent className="p-0">
                        <table className="w-full text-sm">
                          <tbody className="divide-y divide-border/60">
                            {incomeExpenditure.expenseRows.map((row) => (
                              <tr key={row.account.id}>
                                <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                                  {row.account.code}
                                </td>
                                <td className="px-4 py-2.5 text-foreground">{row.account.name}</td>
                                <td className="tabular-nums px-4 py-2.5 text-right font-medium text-foreground">
                                  {formatCurrency(row.amount, baseCurrency)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="border-t border-border bg-page/60 font-semibold">
                              <td colSpan={2} className="px-4 py-2.5 text-foreground">
                                Total Expenditure
                              </td>
                              <td className="tabular-nums px-4 py-2.5 text-right text-foreground">
                                {formatCurrency(incomeExpenditure.totalExpense, baseCurrency)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </CardContent>
                    </Card>
                  </div>
                </div>
              ) : null}

              {statementTab === 'balance-sheet' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <FinanceSummaryCard
                      label="Total assets"
                      value={formatCurrency(balanceSheet.totalAssets, baseCurrency)}
                      hint={asAtDate ? `As at ${formatDate(asAtDate)}` : 'Cumulative balance'}
                      icon={Landmark}
                    />
                    <FinanceSummaryCard
                      label="Liabilities & equity"
                      value={formatCurrency(balanceSheet.totalLiabilitiesAndEquity, baseCurrency)}
                      hint={`Includes ${formatCurrency(balanceSheet.currentSurplus, baseCurrency)} surplus`}
                      icon={Scale}
                    />
                    <FinanceSummaryCard
                      label="Accounting equation"
                      value={balanceSheet.balanced ? 'Balanced' : 'Variance'}
                      hint="Assets = Liabilities + Equity"
                      icon={BookOpen}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <Card>
                      <CardHeader className="border-b border-border bg-page/40 pb-3">
                        <CardTitle className="text-sm font-semibold">Assets</CardTitle>
                      </CardHeader>
                      <CardContent className="p-0">
                        <table className="w-full text-sm">
                          <tbody className="divide-y divide-border/60">
                            {balanceSheet.assetRows.map((row) => (
                              <tr key={row.id}>
                                <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                                  {row.code}
                                </td>
                                <td className="px-4 py-2.5 text-foreground">{row.name}</td>
                                <td className="tabular-nums px-4 py-2.5 text-right font-medium text-foreground">
                                  {formatCurrency(row.netBalance, baseCurrency)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="border-t border-border bg-page/60 font-semibold">
                              <td colSpan={2} className="px-4 py-2.5 text-foreground">
                                Total Assets
                              </td>
                              <td className="tabular-nums px-4 py-2.5 text-right text-foreground">
                                {formatCurrency(balanceSheet.totalAssets, baseCurrency)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader className="border-b border-border bg-page/40 pb-3">
                        <CardTitle className="text-sm font-semibold">Liabilities &amp; Equity</CardTitle>
                      </CardHeader>
                      <CardContent className="p-0">
                        <table className="w-full text-sm">
                          <tbody className="divide-y divide-border/60">
                            {balanceSheet.liabilityRows.map((row) => (
                              <tr key={row.id}>
                                <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                                  {row.code}
                                </td>
                                <td className="px-4 py-2.5 text-foreground">{row.name}</td>
                                <td className="tabular-nums px-4 py-2.5 text-right font-medium text-foreground">
                                  {formatCurrency(row.netBalance, baseCurrency)}
                                </td>
                              </tr>
                            ))}
                            {balanceSheet.equityRows.map((row) => (
                              <tr key={row.id}>
                                <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                                  {row.code}
                                </td>
                                <td className="px-4 py-2.5 text-foreground">{row.name}</td>
                                <td className="tabular-nums px-4 py-2.5 text-right font-medium text-foreground">
                                  {formatCurrency(row.netBalance, baseCurrency)}
                                </td>
                              </tr>
                            ))}
                            <tr>
                              <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                                SURPLUS
                              </td>
                              <td className="px-4 py-2.5 font-medium text-foreground">
                                Current Period Surplus / (Deficit)
                              </td>
                              <td className="tabular-nums px-4 py-2.5 text-right font-medium text-foreground">
                                {formatCurrency(balanceSheet.currentSurplus, baseCurrency)}
                              </td>
                            </tr>
                          </tbody>
                          <tfoot>
                            <tr className="border-t border-border bg-page/60 font-semibold">
                              <td colSpan={2} className="px-4 py-2.5 text-foreground">
                                Total Liabilities &amp; Equity
                              </td>
                              <td className="tabular-nums px-4 py-2.5 text-right text-foreground">
                                {formatCurrency(balanceSheet.totalLiabilitiesAndEquity, baseCurrency)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </CardContent>
                    </Card>
                  </div>
                </div>
              ) : null}

              {statementTab === 'cash-book' ? (
                <div className="space-y-4">
                  <Card>
                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                      <div className="min-w-[240px] flex-1">
                        <Label htmlFor="cash-book-account" className="text-xs text-muted-foreground">
                          Cash or bank account
                        </Label>
                        <select
                          id="cash-book-account"
                          value={effectiveCashAccountId}
                          onChange={(e) => setCashBookAccountId(e.target.value)}
                          className={cn(SELECT_CLS, 'mt-1 max-w-sm')}
                        >
                          {cashAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.code} · {acc.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-wrap items-center gap-6 text-sm">
                        <div>
                          <p className="text-xs text-muted-foreground">Opening balance</p>
                          <p className="tabular-nums font-semibold text-foreground">
                            {formatCurrency(cashBook.openingBalance, baseCurrency)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Inflows (Dr)</p>
                          <p className="tabular-nums font-semibold text-foreground">
                            {formatCurrency(cashBook.inflows, baseCurrency)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Outflows (Cr)</p>
                          <p className="tabular-nums font-semibold text-foreground">
                            {formatCurrency(cashBook.outflows, baseCurrency)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Closing balance</p>
                          <p className="tabular-nums font-semibold text-forest">
                            {formatCurrency(cashBook.closingBalance, baseCurrency)}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {cashBook.rows.length === 0 ? (
                    <EmptyState
                      title="No cash movements in this range"
                      description="Select another cash/bank account or widen the date filter."
                    />
                  ) : (
                    <Card>
                      <CardContent className="p-0">
                        <div className="w-full overflow-x-auto bg-card">
                          <table className="w-full min-w-max text-sm">
                            <thead>
                              <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                                <th className="px-4 py-3 font-medium">Date</th>
                                <th className="px-4 py-3 font-medium">Entry no.</th>
                                <th className="px-4 py-3 font-medium">Reference</th>
                                <th className="px-4 py-3 font-medium">Description</th>
                                <th className="px-4 py-3 text-right font-medium">Inflow (Dr)</th>
                                <th className="px-4 py-3 text-right font-medium">Outflow (Cr)</th>
                                <th className="px-4 py-3 text-right font-medium">Running balance</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60">
                              {cashBook.rows.map((row) => (
                                <tr key={row.id} className="hover:bg-muted/40">
                                  <td className="tabular-nums px-4 py-2.5 text-muted-foreground">
                                    {formatDate(row.entryDate)}
                                  </td>
                                  <td className="px-4 py-2.5 font-mono text-xs text-foreground">
                                    {row.entryNo}
                                  </td>
                                  <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                                    {row.reference || '—'}
                                  </td>
                                  <td className="max-w-xs truncate px-4 py-2.5 text-foreground">
                                    {row.description}
                                  </td>
                                  <td className="tabular-nums px-4 py-2.5 text-right text-foreground">
                                    {row.debit > 0 ? formatCurrency(row.debit, baseCurrency) : '—'}
                                  </td>
                                  <td className="tabular-nums px-4 py-2.5 text-right text-foreground">
                                    {row.credit > 0 ? formatCurrency(row.credit, baseCurrency) : '—'}
                                  </td>
                                  <td className="tabular-nums px-4 py-2.5 text-right font-semibold text-foreground">
                                    {formatCurrency(row.runningBalance, baseCurrency)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </div>
              ) : null}
            </TabsContent>
          </Tabs>
        </>
      )}

      {/* Create GL Account Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New GL account</DialogTitle>
            <DialogDescription>
              Add a postable account or group header to your Chart of Accounts.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateAccount} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-acc-code">Account code</Label>
                <Input
                  id="new-acc-code"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="e.g. 5240"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-acc-type">Account type</Label>
                <select
                  id="new-acc-type"
                  value={newType}
                  onChange={(e) => {
                    const next = e.target.value as AccountType;
                    setNewType(next);
                    setNewNormal(defaultNormalBalance(next));
                  }}
                  className={SELECT_CLS}
                >
                  <option value="ASSET">Asset</option>
                  <option value="LIABILITY">Liability</option>
                  <option value="EQUITY">Equity</option>
                  <option value="INCOME">Income</option>
                  <option value="EXPENSE">Expense</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-acc-name">Account name</Label>
              <Input
                id="new-acc-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Science Lab Consumables"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-acc-normal">Normal balance</Label>
              <select
                id="new-acc-normal"
                value={newNormal}
                onChange={(e) => setNewNormal(e.target.value as NormalBalance)}
                className={SELECT_CLS}
              >
                <option value="DEBIT">Debit</option>
                <option value="CREDIT">Credit</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-acc-parent">Parent group (optional)</Label>
              <select
                id="new-acc-parent"
                value={newParentId}
                onChange={(e) => setNewParentId(e.target.value)}
                className={SELECT_CLS}
              >
                <option value="">Top-level (no parent)</option>
                {sortedAccounts
                  .filter((a) => !a.is_postable || a.account_type === newType)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} · {a.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                id="new-acc-postable"
                checked={newIsPostable}
                onCheckedChange={(checked) => setNewIsPostable(Boolean(checked))}
              />
              <Label htmlFor="new-acc-postable" className="text-sm font-normal">
                Allow direct journal postings (uncheck for summary group header)
              </Label>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={savingAccount}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingAccount}>
                {savingAccount ? 'Saving…' : 'Create account'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit GL Account Dialog */}
      <Dialog
        open={Boolean(editingAccount)}
        onOpenChange={(open) => (!open ? setEditingAccount(null) : undefined)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit GL account {editingAccount?.code}</DialogTitle>
            <DialogDescription>
              Update account display name, parent grouping, or active status.
            </DialogDescription>
          </DialogHeader>
          {editingAccount ? (
            <form onSubmit={handleUpdateAccount} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-acc-name">Account name</Label>
                <Input
                  id="edit-acc-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-acc-parent">Parent group</Label>
                <select
                  id="edit-acc-parent"
                  value={editParentId}
                  onChange={(e) => setEditParentId(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Top-level (no parent)</option>
                  {sortedAccounts
                    .filter((a) => a.id !== editingAccount.id && !a.is_postable)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} · {a.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Checkbox
                  id="edit-acc-active"
                  checked={editIsActive}
                  disabled={editingAccount.is_system}
                  onCheckedChange={(checked) => setEditIsActive(Boolean(checked))}
                />
                <Label htmlFor="edit-acc-active" className="text-sm font-normal">
                  Account active for new postings
                  {editingAccount.is_system ? ' (system control accounts remain active)' : ''}
                </Label>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingAccount(null)}
                  disabled={savingAccount}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingAccount}>
                  {savingAccount ? 'Updating…' : 'Save changes'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
