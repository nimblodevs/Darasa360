import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Check,
  Coins,
  CreditCard,
  History,
  Plus,
  Receipt,
  Search,
  Trash2,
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
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import { useAuth } from '@/contexts/AuthContext';
import {
  approveBudget,
  approveExpense,
  createOrSubmitExpense,
  fetchAccounts,
  fetchApprovalActions,
  fetchBudgetLines,
  fetchBudgets,
  fetchCostCentres,
  fetchExpenses,
  fetchFinanceSettings,
  fetchFiscalYears,
  fetchJournalEntries,
  fetchJournalLines,
  fetchPettyCashFloats,
  fetchPettyCashTransactions,
  fetchProfiles,
  openPettyCashFloat,
  payExpense,
  recordPettyCashDisbursement,
  rejectExpense,
  replenishPettyCashFloat,
  saveBudgetWithLines,
} from '@/lib/api';
import type { ExportColumn } from '@/lib/export';
import {
  EXPENSE_PAYMENT_METHOD_LABEL,
  EXPENSE_STATUS_LABEL,
  formatCurrency,
  formatDate,
  formatDateTime,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  Account,
  ApprovalAction,
  Budget,
  BudgetLine,
  CostCentre,
  Expense,
  ExpensePaymentMethod,
  ExpenseStatus,
  FinanceSettings,
  FiscalYear,
  JournalEntry,
  JournalLine,
  PettyCashFloat,
  PettyCashTransaction,
  Profile,
} from '@/types/types';

type ExpensesMainTab = 'expenses' | 'approvals' | 'petty-cash' | 'budgets';

const SELECT_CLS =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

interface BudgetLineDraft {
  key: string;
  accountId: string;
  allocatedAmount: string;
  notes: string;
}

function makeBudgetLineDraft(idx: number, accountId = ''): BudgetLineDraft {
  return {
    key: `bl-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    accountId,
    allocatedAmount: '',
    notes: '',
  };
}

export default function ExpensesPage() {
  const { user } = useAuth();
  const { can, currentBranchId, scopedBranches, branchName } = useWorkspace();
  const hasAccess = can('finance');

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [budgetLines, setBudgetLines] = useState<BudgetLine[]>([]);
  const [floats, setFloats] = useState<PettyCashFloat[]>([]);
  const [pettyTxs, setPettyTxs] = useState<PettyCashTransaction[]>([]);
  const [approvalActions, setApprovalActions] = useState<ApprovalAction[]>([]);
  const [costCentres, setCostCentres] = useState<CostCentre[]>([]);
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [settings, setSettings] = useState<FinanceSettings | null>(null);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [lines, setLines] = useState<JournalLine[]>([]);
  const [loading, setLoading] = useState(hasAccess);
  const [error, setError] = useState<string | null>(null);
  const [actionAlert, setActionAlert] = useState<string | null>(null);

  const [mainTab, setMainTab] = useState<ExpensesMainTab>('expenses');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ExpenseStatus>('ALL');
  const [search, setSearch] = useState('');

  // Create Expense Dialog
  const [createExpenseOpen, setCreateExpenseOpen] = useState(false);
  const [expDate, setExpDate] = useState(todayIso);
  const [expBranchId, setExpBranchId] = useState('');
  const [expVendor, setExpVendor] = useState('');
  const [expCostCentreId, setExpCostCentreId] = useState('');
  const [expAccountId, setExpAccountId] = useState('');
  const [expSubtotal, setExpSubtotal] = useState('');
  const [expTax, setExpTax] = useState('0');
  const [expReceiptRef, setExpReceiptRef] = useState('');
  const [expPaymentMethod, setExpPaymentMethod] = useState<ExpensePaymentMethod>('BANK');
  const [expDesc, setExpDesc] = useState('');
  const [expSubmitNow, setExpSubmitNow] = useState(true);
  const [savingExpense, setSavingExpense] = useState(false);

  // Pay Expense Dialog
  const [payTarget, setPayTarget] = useState<Expense | null>(null);
  const [payRef, setPayRef] = useState('');
  const [payingExpense, setPayingExpense] = useState(false);

  // Reject Expense Dialog
  const [rejectTarget, setRejectTarget] = useState<Expense | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectingExpense, setRejectingExpense] = useState(false);

  // Audit History Dialog
  const [historyTarget, setHistoryTarget] = useState<Expense | null>(null);

  // Petty Cash Dialogs
  const [openFloatOpen, setOpenFloatOpen] = useState(false);
  const [floatName, setFloatName] = useState('');
  const [floatBranchId, setFloatBranchId] = useState('');
  const [floatCustodianId, setFloatCustodianId] = useState('');
  const [floatLimit, setFloatLimit] = useState('25000');
  const [floatInitial, setFloatInitial] = useState('15000');
  const [savingFloat, setSavingFloat] = useState(false);

  const [disburseTarget, setDisburseTarget] = useState<PettyCashFloat | null>(null);
  const [disbDate, setDisbDate] = useState(todayIso);
  const [disbPayee, setDisbPayee] = useState('');
  const [disbAccountId, setDisbAccountId] = useState('');
  const [disbCostCentreId, setDisbCostCentreId] = useState('');
  const [disbAmount, setDisbAmount] = useState('');
  const [disbReceiptRef, setDisbReceiptRef] = useState('');
  const [disbDesc, setDisbDesc] = useState('');
  const [savingDisb, setSavingDisb] = useState(false);

  const [replenishTarget, setReplenishTarget] = useState<PettyCashFloat | null>(null);
  const [repSource, setRepSource] = useState<'BANK' | 'MPESA' | 'CASH'>('BANK');
  const [repAmount, setRepAmount] = useState('');
  const [repRef, setRepRef] = useState('');
  const [savingRep, setSavingRep] = useState(false);

  // Budgets Tab & Editor
  const [selectedFiscalYearId, setSelectedFiscalYearId] = useState('');
  const [selectedBudgetCostCentreId, setSelectedBudgetCostCentreId] = useState('');
  const [budgetEditorOpen, setBudgetEditorOpen] = useState(false);
  const [budgetLineDrafts, setBudgetLineDrafts] = useState<BudgetLineDraft[]>([]);
  const [savingBudget, setSavingBudget] = useState(false);

  const fetchAll = useCallback(async () => {
    const [
      nextExpenses,
      nextBudgets,
      nextBudgetLines,
      nextFloats,
      nextPettyTxs,
      nextApprovals,
      nextCostCentres,
      nextFiscalYears,
      nextAccounts,
      nextProfiles,
      nextSettings,
      nextEntries,
      nextLines,
    ] = await Promise.all([
      fetchExpenses(),
      fetchBudgets(),
      fetchBudgetLines(),
      fetchPettyCashFloats(),
      fetchPettyCashTransactions(),
      fetchApprovalActions(),
      fetchCostCentres(),
      fetchFiscalYears(),
      fetchAccounts(),
      fetchProfiles(),
      fetchFinanceSettings(),
      fetchJournalEntries(),
      fetchJournalLines(),
    ]);
    return {
      nextExpenses,
      nextBudgets,
      nextBudgetLines,
      nextFloats,
      nextPettyTxs,
      nextApprovals,
      nextCostCentres,
      nextFiscalYears,
      nextAccounts,
      nextProfiles,
      nextSettings,
      nextEntries,
      nextLines,
    };
  }, []);

  const load = useCallback(async () => {
    if (!hasAccess) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAll();
      setExpenses(data.nextExpenses);
      setBudgets(data.nextBudgets);
      setBudgetLines(data.nextBudgetLines);
      setFloats(data.nextFloats);
      setPettyTxs(data.nextPettyTxs);
      setApprovalActions(data.nextApprovals);
      setCostCentres(data.nextCostCentres);
      setFiscalYears(data.nextFiscalYears);
      setAccounts(data.nextAccounts);
      setProfiles(data.nextProfiles);
      setSettings(data.nextSettings);
      setEntries(data.nextEntries);
      setLines(data.nextLines);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load expenses and budgets.');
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
        setExpenses(data.nextExpenses);
        setBudgets(data.nextBudgets);
        setBudgetLines(data.nextBudgetLines);
        setFloats(data.nextFloats);
        setPettyTxs(data.nextPettyTxs);
        setApprovalActions(data.nextApprovals);
        setCostCentres(data.nextCostCentres);
        setFiscalYears(data.nextFiscalYears);
        setAccounts(data.nextAccounts);
        setProfiles(data.nextProfiles);
        setSettings(data.nextSettings);
        setEntries(data.nextEntries);
        setLines(data.nextLines);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load expenses and budgets.');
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

  const receiptThreshold = settings?.receipt_required_above ?? 500;

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const costCentreMap = useMemo(() => new Map(costCentres.map((c) => [c.id, c])), [costCentres]);
  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const entryMap = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const floatMap = useMemo(() => new Map(floats.map((f) => [f.id, f])), [floats]);

  const expenseAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.is_active && a.is_postable && a.account_type === 'EXPENSE')
        .sort((a, b) => a.code.localeCompare(b.code)),
    [accounts]
  );

  const scopedCostCentres = useMemo(
    () => costCentres.filter((c) => c.is_active && inScope(c.branch_id, currentBranchId)),
    [costCentres, currentBranchId]
  );

  const scopedExpenses = useMemo(
    () => expenses.filter((e) => inScope(e.branch_id, currentBranchId)),
    [expenses, currentBranchId]
  );

  const scopedFloats = useMemo(
    () => floats.filter((f) => inScope(f.branch_id, currentBranchId)),
    [floats, currentBranchId]
  );

  const scopedFloatIds = useMemo(() => new Set(scopedFloats.map((f) => f.id)), [scopedFloats]);
  const scopedPettyTxs = useMemo(
    () => pettyTxs.filter((tx) => scopedFloatIds.has(tx.float_id)),
    [pettyTxs, scopedFloatIds]
  );

  const filteredExpenses = useMemo(() => {
    const term = search.trim().toLowerCase();
    return scopedExpenses.filter((e) => {
      if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
      if (!term) return true;
      const cc = e.cost_centre_id ? costCentreMap.get(e.cost_centre_id)?.name ?? '' : '';
      const acc = accountMap.get(e.account_id)?.name ?? '';
      return `${e.expense_no} ${e.payee_name} ${e.description} ${e.receipt_url ?? ''} ${cc} ${acc}`
        .toLowerCase()
        .includes(term);
    });
  }, [scopedExpenses, statusFilter, search, costCentreMap, accountMap]);

  const submittedExpenses = useMemo(
    () => scopedExpenses.filter((e) => e.status === 'SUBMITTED'),
    [scopedExpenses]
  );

  const summary = useMemo(() => {
    const submittedAmt = submittedExpenses.reduce((s, e) => s + Number(e.total_amount ?? 0), 0);
    const approvedList = scopedExpenses.filter((e) => e.status === 'APPROVED');
    const approvedAmt = approvedList.reduce((s, e) => s + Number(e.total_amount ?? 0), 0);
    const paidAmt = scopedExpenses
      .filter((e) => e.status === 'PAID')
      .reduce((s, e) => s + Number(e.total_amount ?? 0), 0);
    const pettyTotal = scopedFloats
      .filter((f) => f.is_active)
      .reduce((s, f) => s + Number(f.current_balance ?? 0), 0);
    const pettyLimit = scopedFloats
      .filter((f) => f.is_active)
      .reduce((s, f) => s + Number(f.float_limit ?? 0), 0);
    return {
      submittedCount: submittedExpenses.length,
      submittedAmt,
      approvedCount: approvedList.length,
      approvedAmt,
      paidAmt,
      pettyTotal,
      pettyLimit,
    };
  }, [scopedExpenses, submittedExpenses, scopedFloats]);

  const expensesPagination = usePagination(filteredExpenses);
  const pettyTxsPagination = usePagination(scopedPettyTxs);

  const exportColumns = useMemo<ExportColumn<Expense>[]>(
    () => [
      { header: 'Expense no.', value: (e) => e.expense_no, width: 16 },
      { header: 'Date', value: (e) => formatDate(e.expense_date), width: 14 },
      { header: 'Vendor / Payee', value: (e) => e.payee_name, width: 24 },
      {
        header: 'Cost centre',
        value: (e) => (e.cost_centre_id ? costCentreMap.get(e.cost_centre_id)?.name ?? '' : ''),
        width: 18,
      },
      {
        header: 'GL Account',
        value: (e) => {
          const acc = accountMap.get(e.account_id);
          return acc ? `${acc.code} ${acc.name}` : '';
        },
        width: 24,
      },
      { header: 'Total amount', value: (e) => Number(e.total_amount), width: 14 },
      { header: 'Status', value: (e) => EXPENSE_STATUS_LABEL[e.status], width: 14 },
      { header: 'Receipt ref', value: (e) => e.receipt_url ?? '', width: 16 },
    ],
    [costCentreMap, accountMap]
  );

  // Effective Fiscal Year + Cost Centre for Budgets Tab
  const effectiveFiscalYearId =
    selectedFiscalYearId && fiscalYears.some((y) => y.id === selectedFiscalYearId)
      ? selectedFiscalYearId
      : fiscalYears[0]?.id ?? '';

  const effectiveBudgetCostCentreId =
    selectedBudgetCostCentreId && scopedCostCentres.some((c) => c.id === selectedBudgetCostCentreId)
      ? selectedBudgetCostCentreId
      : scopedCostCentres[0]?.id ?? '';

  const activeBudget = useMemo(() => {
    return (
      budgets.find(
        (b) =>
          b.fiscal_year_id === effectiveFiscalYearId &&
          b.cost_centre_id === effectiveBudgetCostCentreId
      ) ?? null
    );
  }, [budgets, effectiveFiscalYearId, effectiveBudgetCostCentreId]);

  const activeBudgetLines = useMemo(() => {
    if (!activeBudget) return [];
    return budgetLines.filter((l) => l.budget_id === activeBudget.id);
  }, [activeBudget, budgetLines]);

  const budgetVarianceRows = useMemo(() => {
    const selectedYear = fiscalYears.find((y) => y.id === effectiveFiscalYearId);
    const validEntryIds = new Set(
      entries
        .filter((e) => {
          if (e.status !== 'POSTED') return false;
          if (!selectedYear) return true;
          return e.entry_date >= selectedYear.start_date && e.entry_date <= selectedYear.end_date;
        })
        .map((e) => e.id)
    );

    const actualByAccount = new Map<string, number>();
    lines.forEach((l) => {
      if (!validEntryIds.has(l.entry_id)) return;
      if (effectiveBudgetCostCentreId && l.cost_centre_id !== effectiveBudgetCostCentreId) return;
      const net = Number(l.debit ?? 0) - Number(l.credit ?? 0);
      actualByAccount.set(l.account_id, (actualByAccount.get(l.account_id) ?? 0) + net);
    });

    return activeBudgetLines.map((bl) => {
      const account = accountMap.get(bl.account_id);
      const allocated = Number(bl.allocated_amount ?? 0);
      const actual = Math.max(0, actualByAccount.get(bl.account_id) ?? 0);
      const variance = allocated - actual;
      const pct = allocated > 0 ? Math.round((actual / allocated) * 100) : 0;
      return {
        ...bl,
        account,
        allocated,
        actual,
        variance,
        pct,
      };
    });
  }, [
    activeBudgetLines,
    fiscalYears,
    effectiveFiscalYearId,
    entries,
    lines,
    effectiveBudgetCostCentreId,
    accountMap,
  ]);

  const budgetTotals = useMemo(() => {
    const allocated = budgetVarianceRows.reduce((s, r) => s + r.allocated, 0);
    const actual = budgetVarianceRows.reduce((s, r) => s + r.actual, 0);
    const remaining = allocated - actual;
    const pct = allocated > 0 ? Math.round((actual / allocated) * 100) : 0;
    return { allocated, actual, remaining, pct };
  }, [budgetVarianceRows]);

  // Handlers
  const openNewExpenseDialog = () => {
    setActionAlert(null);
    setExpDate(todayIso());
    setExpBranchId(currentBranchId === ALL_BRANCHES ? '' : currentBranchId);
    setExpVendor('');
    setExpCostCentreId(scopedCostCentres[0]?.id ?? '');
    setExpAccountId(expenseAccounts[0]?.id ?? '');
    setExpSubtotal('');
    setExpTax('0');
    setExpReceiptRef('');
    setExpPaymentMethod('BANK');
    setExpDesc('');
    setExpSubmitNow(true);
    setCreateExpenseOpen(true);
  };

  const expTotalNum = (Number(expSubtotal) || 0) + (Number(expTax) || 0);
  const receiptRequiredNow = expTotalNum > receiptThreshold;

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionAlert(null);
    if (!expVendor.trim() || !expAccountId || !expDesc.trim()) {
      toast.error('Vendor, GL account, and description are required.');
      return;
    }
    if ((Number(expSubtotal) || 0) <= 0) {
      toast.error('Subtotal must be greater than zero.');
      return;
    }
    if (receiptRequiredNow && !expReceiptRef.trim()) {
      toast.error(
        `A receipt or invoice reference is required for expenses above ${formatCurrency(
          receiptThreshold,
          baseCurrency
        )}.`
      );
      return;
    }
    setSavingExpense(true);
    try {
      const created = await createOrSubmitExpense({
        branch_id: expBranchId || null,
        expense_date: expDate,
        cost_centre_id: expCostCentreId || null,
        account_id: expAccountId,
        payee_name: expVendor.trim(),
        description: expDesc.trim(),
        amount: Number(expSubtotal),
        vat_amount: Number(expTax) || 0,
        payment_method: expPaymentMethod,
        receipt_url: expReceiptRef.trim() || null,
        submit: expSubmitNow,
      });
      toast.success(
        `${created.expense_no} ${expSubmitNow ? 'submitted for approval' : 'saved as draft'}.`
      );
      setCreateExpenseOpen(false);
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save expense.';
      setActionAlert(msg);
      toast.error(msg);
    } finally {
      setSavingExpense(false);
    }
  };

  const handleApproveExpense = async (expense: Expense) => {
    setActionAlert(null);
    try {
      await approveExpense(expense.id);
      toast.success(`Expense ${expense.expense_no} approved.`);
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to approve expense.';
      setActionAlert(msg);
      toast.error(msg);
    }
  };

  const handleRejectExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget || !rejectReason.trim()) {
      toast.error('Please enter a rejection reason.');
      return;
    }
    setRejectingExpense(true);
    setActionAlert(null);
    try {
      await rejectExpense(rejectTarget.id, rejectReason.trim());
      toast.success(`Expense ${rejectTarget.expense_no} rejected.`);
      setRejectTarget(null);
      setRejectReason('');
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reject expense.';
      setActionAlert(msg);
      toast.error(msg);
    } finally {
      setRejectingExpense(false);
    }
  };

  const openPayDialog = (expense: Expense) => {
    setActionAlert(null);
    setPayTarget(expense);
    setPayRef('');
  };

  const handlePayExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setPayingExpense(true);
    setActionAlert(null);
    try {
      const paid = await payExpense(payTarget.id, payRef.trim() || undefined);
      toast.success(`Expense ${paid.expense_no} paid and posted to General Ledger.`);
      setPayTarget(null);
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to pay expense.';
      setActionAlert(msg);
      toast.error(msg);
    } finally {
      setPayingExpense(false);
    }
  };

  const openNewFloatDialog = () => {
    setFloatName('');
    setFloatBranchId(currentBranchId === ALL_BRANCHES ? '' : currentBranchId);
    setFloatCustodianId(profiles[0]?.id ?? '');
    setFloatLimit('25000');
    setFloatInitial('15000');
    setOpenFloatOpen(true);
  };

  const handleOpenFloat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!floatName.trim() || !floatCustodianId) {
      toast.error('Float name and custodian are required.');
      return;
    }
    setSavingFloat(true);
    try {
      await openPettyCashFloat({
        branch_id: floatBranchId || null,
        name: floatName.trim(),
        custodian_id: floatCustodianId,
        float_limit: Number(floatLimit) || 0,
        initial_funding: Number(floatInitial) || 0,
      });
      toast.success(`Petty cash float "${floatName.trim()}" opened.`);
      setOpenFloatOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to open petty cash float.');
    } finally {
      setSavingFloat(false);
    }
  };

  const openDisburseDialog = (pf: PettyCashFloat) => {
    setDisburseTarget(pf);
    setDisbDate(todayIso());
    setDisbPayee('');
    setDisbAccountId(expenseAccounts[0]?.id ?? '');
    setDisbCostCentreId(scopedCostCentres[0]?.id ?? '');
    setDisbAmount('');
    setDisbReceiptRef('');
    setDisbDesc('');
  };

  const handleDisburseVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disburseTarget || !disbPayee.trim() || !disbAccountId || !disbDesc.trim()) {
      toast.error('Payee, expense account, and description are required.');
      return;
    }
    const amt = Number(disbAmount) || 0;
    if (amt <= 0) {
      toast.error('Disbursement amount must be greater than zero.');
      return;
    }
    setSavingDisb(true);
    try {
      const tx = await recordPettyCashDisbursement({
        float_id: disburseTarget.id,
        tx_date: disbDate,
        account_id: disbAccountId,
        cost_centre_id: disbCostCentreId || null,
        payee_name: disbPayee.trim(),
        description: disbDesc.trim(),
        amount: amt,
        receipt_ref: disbReceiptRef.trim() || null,
      });
      toast.success(`Posted petty cash voucher ${tx.tx_no}.`);
      setDisburseTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to record petty cash voucher.');
    } finally {
      setSavingDisb(false);
    }
  };

  const openReplenishDialog = (pf: PettyCashFloat) => {
    setReplenishTarget(pf);
    setRepSource('BANK');
    setRepAmount(String(Math.max(0, Number(pf.float_limit) - Number(pf.current_balance))));
    setRepRef('');
  };

  const handleReplenishFloat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replenishTarget) return;
    const amt = Number(repAmount) || 0;
    if (amt <= 0) {
      toast.error('Replenishment amount must be greater than zero.');
      return;
    }
    setSavingRep(true);
    try {
      const tx = await replenishPettyCashFloat({
        float_id: replenishTarget.id,
        amount: amt,
        funding_source: repSource,
        reference: repRef.trim() || null,
      });
      toast.success(`Float replenished (${tx.tx_no}).`);
      setReplenishTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to replenish petty cash float.');
    } finally {
      setSavingRep(false);
    }
  };

  const openBudgetEditor = () => {
    if (activeBudgetLines.length > 0) {
      setBudgetLineDrafts(
        activeBudgetLines.map((bl, idx) => ({
          key: `bl-edit-${idx}-${bl.id}`,
          accountId: bl.account_id,
          allocatedAmount: String(bl.allocated_amount),
          notes: bl.notes ?? '',
        }))
      );
    } else {
      setBudgetLineDrafts([makeBudgetLineDraft(1, expenseAccounts[0]?.id ?? '')]);
    }
    setBudgetEditorOpen(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveFiscalYearId || !effectiveBudgetCostCentreId) {
      toast.error('Select both a fiscal year and a cost centre.');
      return;
    }
    const cleanLines = budgetLineDrafts.filter(
      (l) => l.accountId && (Number(l.allocatedAmount) || 0) >= 0
    );
    if (cleanLines.length === 0) {
      toast.error('Add at least one expense account budget line.');
      return;
    }
    setSavingBudget(true);
    try {
      const fyName = fiscalYears.find((y) => y.id === effectiveFiscalYearId)?.name ?? 'Fiscal Year';
      const ccName = costCentreMap.get(effectiveBudgetCostCentreId)?.name ?? 'Department';
      await saveBudgetWithLines({
        fiscal_year_id: effectiveFiscalYearId,
        cost_centre_id: effectiveBudgetCostCentreId,
        name: activeBudget?.name ?? `${fyName} · ${ccName} Budget`,
        lines: cleanLines.map((l) => ({
          account_id: l.accountId,
          allocated_amount: Number(l.allocatedAmount) || 0,
          notes: l.notes.trim() || undefined,
        })),
      });
      toast.success('Budget allocations saved.');
      setBudgetEditorOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save budget.');
    } finally {
      setSavingBudget(false);
    }
  };

  const handleApproveBudget = async () => {
    if (!activeBudget) return;
    setActionAlert(null);
    try {
      await approveBudget(activeBudget.id);
      toast.success('Budget approved.');
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to approve budget.';
      setActionAlert(msg);
      toast.error(msg);
    }
  };

  const historyActions = useMemo(() => {
    if (!historyTarget) return [];
    return approvalActions.filter(
      (a) => a.entity_type === 'EXPENSE' && a.entity_id === historyTarget.id
    );
  }, [approvalActions, historyTarget]);

  if (!hasAccess) {
    return <FinanceAccessDenied title="Expenses, Petty Cash & Budgets" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Expenses, petty cash &amp; budgets"
        description={`Cost-centre expenditure control, approvals with Segregation of Duties, imprest petty cash, and GL-posted vouchers for ${branchName(
          currentBranchId === ALL_BRANCHES ? null : currentBranchId
        )}.`}
        actions={
          <>
            <ExportButton
              filename="expenses-register"
              sheetName="Expenses"
              columns={exportColumns}
              rows={filteredExpenses}
              disabled={loading}
            />
            <Button size="sm" onClick={openNewExpenseDialog} className="whitespace-nowrap">
              <Plus className="h-4 w-4" />
              New expense
            </Button>
          </>
        }
      />

      {loading ? (
        <LoadingBlock label="Loading expenses, petty cash and budgets" />
      ) : error ? (
        <FinanceErrorCard
          title="Could not load expenses and budgets"
          error={error}
          onRetry={() => void load()}
        />
      ) : (
        <>
          {actionAlert ? (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{actionAlert}</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 shrink-0"
                onClick={() => setActionAlert(null)}
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <FinanceSummaryCard
              label="Pending approval"
              value={String(summary.submittedCount)}
              hint={`${formatCurrency(summary.submittedAmt, baseCurrency)} awaiting sign-off`}
              icon={Receipt}
            />
            <FinanceSummaryCard
              label="Awaiting disbursement"
              value={formatCurrency(summary.approvedAmt, baseCurrency)}
              hint={`${summary.approvedCount} approved expense(s)`}
              icon={CreditCard}
            />
            <FinanceSummaryCard
              label="Paid expenditure"
              value={formatCurrency(summary.paidAmt, baseCurrency)}
              hint="Disbursed and posted to GL"
              icon={Coins}
            />
            <FinanceSummaryCard
              label="Petty cash on hand"
              value={formatCurrency(summary.pettyTotal, baseCurrency)}
              hint={`Imprest limit ${formatCurrency(summary.pettyLimit, baseCurrency)}`}
              icon={Wallet}
            />
          </div>

          <Tabs
            value={mainTab}
            onValueChange={(v) => setMainTab(v as ExpensesMainTab)}
            className="space-y-4"
          >
            <TabsList className="flex-wrap">
              <TabsTrigger value="expenses" className="whitespace-nowrap">
                Expenses ({scopedExpenses.length})
              </TabsTrigger>
              <TabsTrigger value="approvals" className="whitespace-nowrap">
                Approvals queue ({submittedExpenses.length})
              </TabsTrigger>
              <TabsTrigger value="petty-cash" className="whitespace-nowrap">
                Petty cash ({scopedFloats.length})
              </TabsTrigger>
              <TabsTrigger value="budgets" className="whitespace-nowrap">
                Budgets &amp; variance
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: Expenses Register */}
            <TabsContent value="expenses" className="space-y-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div
                  className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1"
                  role="tablist"
                  aria-label="Expense status filter"
                >
                  {(
                    [
                      { key: 'ALL', label: 'All' },
                      { key: 'SUBMITTED', label: 'Submitted' },
                      { key: 'APPROVED', label: 'Approved' },
                      { key: 'PAID', label: 'Paid' },
                      { key: 'REJECTED', label: 'Rejected' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === st.key}
                      onClick={() => {
                        setStatusFilter(st.key);
                        expensesPagination.setPage(1);
                      }}
                      className={cn(
                        'whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors',
                        statusFilter === st.key
                          ? 'bg-forest font-semibold text-on-forest'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      expensesPagination.setPage(1);
                    }}
                    placeholder="Search expense no., vendor or receipt"
                    className="h-9 px-3 pl-9"
                    aria-label="Search expenses"
                  />
                </div>
              </div>

              {filteredExpenses.length === 0 ? (
                <EmptyState
                  title="No expenses match these filters"
                  description="Record a new school expenditure or widen your status and search filters."
                />
              ) : (
                <Card>
                  <CardContent className="p-0">
                    <div className="w-full overflow-x-auto bg-card">
                      <table className="w-full min-w-max text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Expense no.</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Date</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Vendor / Payee</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Cost centre</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">GL Account</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Amount</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {expensesPagination.pageItems.map((exp) => {
                            const cc = exp.cost_centre_id
                              ? costCentreMap.get(exp.cost_centre_id)
                              : undefined;
                            const acc = accountMap.get(exp.account_id);
                            const linkedJrn = exp.journal_entry_id
                              ? entryMap.get(exp.journal_entry_id)
                              : undefined;
                            const isSelfPreparer = Boolean(user?.id && exp.created_by === user.id);
                            return (
                              <tr
                                key={exp.id}
                                className="border-b border-border/60 transition-colors last:border-0 hover:bg-muted/50"
                              >
                                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-foreground">
                                  <div>{exp.expense_no}</div>
                                  {linkedJrn ? (
                                    <div className="text-[11px] text-muted-foreground">
                                      GL {linkedJrn.entry_no}
                                    </div>
                                  ) : null}
                                </td>
                                <td className="tabular-nums whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {formatDate(exp.expense_date)}
                                </td>
                                <td className="max-w-xs px-4 py-3">
                                  <div className="truncate font-medium text-foreground">
                                    {exp.payee_name}
                                  </div>
                                  <div className="truncate text-xs text-muted-foreground">
                                    {exp.description}
                                    {exp.receipt_url ? ` · Ref ${exp.receipt_url}` : ''}
                                  </div>
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {cc?.name ?? '—'}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {acc ? `${acc.code} · ${acc.name}` : '—'}
                                </td>
                                <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right font-semibold text-foreground">
                                  {formatCurrency(exp.total_amount, baseCurrency)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <StatusBadge
                                    label={EXPENSE_STATUS_LABEL[exp.status]}
                                    tone={
                                      exp.status === 'PAID' || exp.status === 'APPROVED'
                                        ? 'positive'
                                        : exp.status === 'REJECTED'
                                          ? 'critical'
                                          : 'caution'
                                    }
                                  />
                                </td>
                                <td className="whitespace-nowrap px-4 py-2 text-right">
                                  <div className="inline-flex items-center justify-end gap-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      title="Approval history"
                                      aria-label={`View approval history for ${exp.expense_no}`}
                                      onClick={() => setHistoryTarget(exp)}
                                    >
                                      <History className="h-3.5 w-3.5" />
                                    </Button>
                                    {exp.status === 'SUBMITTED' ? (
                                      <>
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          onClick={() => void handleApproveExpense(exp)}
                                          title={
                                            isSelfPreparer
                                              ? 'Segregation of duties blocks approving your own submission'
                                              : 'Approve expense'
                                          }
                                          className="h-8 whitespace-nowrap"
                                        >
                                          <Check className="h-3.5 w-3.5" />
                                          Approve
                                        </Button>
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => {
                                            setRejectTarget(exp);
                                            setRejectReason('');
                                          }}
                                          className="h-8 whitespace-nowrap text-destructive"
                                        >
                                          Reject
                                        </Button>
                                      </>
                                    ) : null}
                                    {exp.status === 'APPROVED' ? (
                                      <Button
                                        type="button"
                                        size="sm"
                                        onClick={() => openPayDialog(exp)}
                                        className="h-8 whitespace-nowrap"
                                      >
                                        Pay &amp; post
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
                      page={expensesPagination.page}
                      pageSize={expensesPagination.pageSize}
                      totalItems={expensesPagination.totalItems}
                      onPageChange={expensesPagination.setPage}
                      onPageSizeChange={expensesPagination.setPageSize}
                      itemLabel="expenses"
                    />
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            {/* Tab 2: Approvals Queue */}
            <TabsContent value="approvals" className="space-y-4">
              {submittedExpenses.length === 0 ? (
                <EmptyState
                  title="Approvals queue is clear"
                  description="All submitted expenses have been reviewed."
                />
              ) : (
                <Card>
                  <CardContent className="p-0">
                    <div className="w-full overflow-x-auto bg-card">
                      <table className="w-full min-w-max text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            <th className="px-4 py-3 font-medium">Expense no.</th>
                            <th className="px-4 py-3 font-medium">Prepared by</th>
                            <th className="px-4 py-3 font-medium">Vendor &amp; details</th>
                            <th className="px-4 py-3 font-medium">Cost centre</th>
                            <th className="px-4 py-3 text-right font-medium">Amount</th>
                            <th className="px-4 py-3 text-right font-medium">Decision</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {submittedExpenses.map((exp) => {
                            const preparer = exp.created_by
                              ? profileMap.get(exp.created_by)
                              : undefined;
                            const isSelf = Boolean(user?.id && exp.created_by === user.id);
                            return (
                              <tr key={exp.id} className="hover:bg-muted/40">
                                <td className="px-4 py-3 font-mono text-xs font-medium text-foreground">
                                  <div>{exp.expense_no}</div>
                                  <div className="text-[11px] text-muted-foreground">
                                    {formatDate(exp.expense_date)}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-muted-foreground">
                                  <div>
                                    {preparer
                                      ? `${preparer.first_name} ${preparer.last_name}`
                                      : 'Staff member'}
                                  </div>
                                  {isSelf ? (
                                    <div className="text-[11px] font-medium text-amber-700">
                                      Your submission (requires second approver)
                                    </div>
                                  ) : null}
                                </td>
                                <td className="max-w-xs px-4 py-3">
                                  <div className="font-medium text-foreground">{exp.payee_name}</div>
                                  <div className="truncate text-xs text-muted-foreground">
                                    {exp.description}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-muted-foreground">
                                  {exp.cost_centre_id
                                    ? costCentreMap.get(exp.cost_centre_id)?.name ?? '—'
                                    : '—'}
                                </td>
                                <td className="tabular-nums px-4 py-3 text-right font-semibold text-foreground">
                                  {formatCurrency(exp.total_amount, baseCurrency)}
                                </td>
                                <td className="px-4 py-2 text-right">
                                  <div className="inline-flex items-center justify-end gap-2">
                                    <Button
                                      type="button"
                                      size="sm"
                                      onClick={() => void handleApproveExpense(exp)}
                                      className="h-8 whitespace-nowrap"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                      Approve
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        setRejectTarget(exp);
                                        setRejectReason('');
                                      }}
                                      className="h-8 whitespace-nowrap text-destructive"
                                    >
                                      Reject
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            {/* Tab 3: Petty Cash */}
            <TabsContent value="petty-cash" className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  Imprest floats controlled via Account 1005 with voucher-level GL expense postings.
                </p>
                <Button size="sm" onClick={openNewFloatDialog} className="whitespace-nowrap">
                  <Plus className="h-4 w-4" />
                  Open float
                </Button>
              </div>

              {scopedFloats.length === 0 ? (
                <EmptyState
                  title="No petty cash floats open"
                  description="Open an imprest float for a campus custodian to disburse small cash vouchers."
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {scopedFloats.map((pf) => {
                    const custodian = pf.custodian_id
                      ? profileMap.get(pf.custodian_id)
                      : undefined;
                    const limit = Number(pf.float_limit) || 1;
                    const pct = Math.min(100, Math.round((Number(pf.current_balance) / limit) * 100));
                    return (
                      <Card key={pf.id}>
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <CardTitle className="text-base font-semibold text-foreground">
                                {pf.name}
                              </CardTitle>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                Custodian:{' '}
                                {custodian
                                  ? `${custodian.first_name} ${custodian.last_name}`
                                  : 'Unassigned'}
                              </p>
                            </div>
                            <StatusBadge
                              label={pf.is_active ? 'Active' : 'Closed'}
                              tone={pf.is_active ? 'positive' : 'neutral'}
                            />
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          <div className="flex items-baseline justify-between">
                            <span className="tabular-nums text-2xl font-semibold text-foreground">
                              {formatCurrency(pf.current_balance, baseCurrency)}
                            </span>
                            <span className="tabular-nums text-xs text-muted-foreground">
                              of {formatCurrency(pf.float_limit, baseCurrency)} limit
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-forest transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openDisburseDialog(pf)}
                              disabled={!pf.is_active || Number(pf.current_balance) <= 0}
                              className="flex-1 whitespace-nowrap"
                            >
                              <ArrowUpCircle className="h-3.5 w-3.5" />
                              Disburse voucher
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openReplenishDialog(pf)}
                              disabled={!pf.is_active}
                              className="flex-1 whitespace-nowrap"
                            >
                              <ArrowDownCircle className="h-3.5 w-3.5" />
                              Replenish
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}

              <Card>
                <CardHeader className="border-b border-border bg-page/40 pb-3">
                  <CardTitle className="text-base">Petty cash voucher register</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  {scopedPettyTxs.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                      No petty cash vouchers recorded yet.
                    </p>
                  ) : (
                    <>
                      <div className="w-full overflow-x-auto bg-card">
                        <table className="w-full min-w-max text-sm">
                          <thead>
                            <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                              <th className="px-4 py-3 font-medium">Voucher no.</th>
                              <th className="px-4 py-3 font-medium">Date</th>
                              <th className="px-4 py-3 font-medium">Float</th>
                              <th className="px-4 py-3 font-medium">Type</th>
                              <th className="px-4 py-3 font-medium">Payee / Description</th>
                              <th className="px-4 py-3 font-medium">GL Account</th>
                              <th className="px-4 py-3 text-right font-medium">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60">
                            {pettyTxsPagination.pageItems.map((tx) => {
                              const pf = floatMap.get(tx.float_id);
                              const acc = tx.account_id
                                ? accountMap.get(tx.account_id)
                                : undefined;
                              const linkedJrn = tx.journal_entry_id
                                ? entryMap.get(tx.journal_entry_id)
                                : undefined;
                              return (
                                <tr key={tx.id} className="hover:bg-muted/40">
                                  <td className="px-4 py-3 font-mono text-xs font-medium text-foreground">
                                    <div>{tx.tx_no}</div>
                                    {linkedJrn ? (
                                      <div className="text-[11px] text-muted-foreground">
                                        GL {linkedJrn.entry_no}
                                      </div>
                                    ) : null}
                                  </td>
                                  <td className="tabular-nums px-4 py-3 text-muted-foreground">
                                    {formatDate(tx.tx_date)}
                                  </td>
                                  <td className="px-4 py-3 text-foreground">{pf?.name ?? '—'}</td>
                                  <td className="px-4 py-3">
                                    <StatusBadge
                                      label={tx.tx_type}
                                      tone={
                                        tx.tx_type === 'DISBURSEMENT'
                                          ? 'caution'
                                          : 'positive'
                                      }
                                    />
                                  </td>
                                  <td className="max-w-xs px-4 py-3">
                                    <div className="font-medium text-foreground">
                                      {tx.payee_name || 'Treasury'}
                                    </div>
                                    <div className="truncate text-xs text-muted-foreground">
                                      {tx.description}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 text-muted-foreground">
                                    {acc ? `${acc.code} · ${acc.name}` : '1005 · Petty Cash'}
                                  </td>
                                  <td className="tabular-nums px-4 py-3 text-right font-semibold text-foreground">
                                    {formatCurrency(tx.amount, baseCurrency)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <TablePagination
                        page={pettyTxsPagination.page}
                        pageSize={pettyTxsPagination.pageSize}
                        totalItems={pettyTxsPagination.totalItems}
                        onPageChange={pettyTxsPagination.setPage}
                        onPageSizeChange={pettyTxsPagination.setPageSize}
                        itemLabel="vouchers"
                      />
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab 4: Budgets & Variance */}
            <TabsContent value="budgets" className="space-y-4">
              <Card>
                <CardContent className="flex flex-wrap items-end justify-between gap-4 p-4">
                  <div className="flex flex-wrap items-end gap-4">
                    <div className="min-w-[200px] space-y-1.5">
                      <Label htmlFor="budget-fy" className="text-xs text-muted-foreground">
                        Fiscal year
                      </Label>
                      <select
                        id="budget-fy"
                        value={effectiveFiscalYearId}
                        onChange={(e) => setSelectedFiscalYearId(e.target.value)}
                        className={SELECT_CLS}
                      >
                        {fiscalYears.map((fy) => (
                          <option key={fy.id} value={fy.id}>
                            {fy.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-[220px] space-y-1.5">
                      <Label htmlFor="budget-cc" className="text-xs text-muted-foreground">
                        Cost centre
                      </Label>
                      <select
                        id="budget-cc"
                        value={effectiveBudgetCostCentreId}
                        onChange={(e) => setSelectedBudgetCostCentreId(e.target.value)}
                        className={SELECT_CLS}
                      >
                        {scopedCostCentres.map((cc) => (
                          <option key={cc.id} value={cc.id}>
                            {cc.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {activeBudget ? (
                      <StatusBadge
                        label={activeBudget.status}
                        tone={activeBudget.status === 'APPROVED' ? 'positive' : 'caution'}
                      />
                    ) : null}
                    <Button variant="outline" size="sm" onClick={openBudgetEditor}>
                      {activeBudget ? 'Edit allocations' : 'Create budget'}
                    </Button>
                    {activeBudget && activeBudget.status === 'DRAFT' ? (
                      <Button size="sm" onClick={() => void handleApproveBudget()}>
                        <Check className="h-3.5 w-3.5" />
                        Approve budget
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                <FinanceSummaryCard
                  label="Allocated budget"
                  value={formatCurrency(budgetTotals.allocated, baseCurrency)}
                  hint="Approved departmental cap"
                  icon={Coins}
                />
                <FinanceSummaryCard
                  label="Actual spend (GL)"
                  value={formatCurrency(budgetTotals.actual, baseCurrency)}
                  hint="Posted debits net of credits"
                  icon={Receipt}
                />
                <FinanceSummaryCard
                  label="Remaining variance"
                  value={formatCurrency(budgetTotals.remaining, baseCurrency)}
                  hint={budgetTotals.remaining >= 0 ? 'Within budget' : 'Over budget'}
                  icon={Wallet}
                />
                <FinanceSummaryCard
                  label="Utilization"
                  value={`${budgetTotals.pct}%`}
                  hint={settings?.strict_budget ? 'Strict cap enabled' : 'Advisory monitoring'}
                  icon={CreditCard}
                />
              </div>

              {budgetVarianceRows.length === 0 ? (
                <EmptyState
                  title="No budget lines defined for this cost centre"
                  description="Click Create budget to allocate expenditure caps across GL accounts."
                />
              ) : (
                <Card>
                  <CardContent className="p-0">
                    <div className="w-full overflow-x-auto bg-card">
                      <table className="w-full min-w-max text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            <th className="px-4 py-3 font-medium">Expense account</th>
                            <th className="px-4 py-3 font-medium">Notes</th>
                            <th className="px-4 py-3 text-right font-medium">Allocated</th>
                            <th className="px-4 py-3 text-right font-medium">Actual (GL)</th>
                            <th className="px-4 py-3 text-right font-medium">Variance</th>
                            <th className="px-4 py-3 text-right font-medium">Used %</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {budgetVarianceRows.map((row) => (
                            <tr key={row.id} className="hover:bg-muted/40">
                              <td className="px-4 py-3 font-medium text-foreground">
                                {row.account
                                  ? `${row.account.code} · ${row.account.name}`
                                  : row.account_id}
                              </td>
                              <td className="px-4 py-3 text-muted-foreground">
                                {row.notes || '—'}
                              </td>
                              <td className="tabular-nums px-4 py-3 text-right text-foreground">
                                {formatCurrency(row.allocated, baseCurrency)}
                              </td>
                              <td className="tabular-nums px-4 py-3 text-right text-foreground">
                                {formatCurrency(row.actual, baseCurrency)}
                              </td>
                              <td
                                className={cn(
                                  'tabular-nums px-4 py-3 text-right font-semibold',
                                  row.variance < 0 ? 'text-destructive' : 'text-forest'
                                )}
                              >
                                {formatCurrency(row.variance, baseCurrency)}
                              </td>
                              <td className="tabular-nums px-4 py-3 text-right text-muted-foreground">
                                {row.pct}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          </Tabs>
        </>
      )}

      {/* New / Submit Expense Dialog */}
      <Dialog open={createExpenseOpen} onOpenChange={setCreateExpenseOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-xl">
          <DialogHeader>
            <DialogTitle>Record expenditure</DialogTitle>
            <DialogDescription>
              Create and optionally submit a departmental expense for Segregation-of-Duties approval.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateExpense} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exp-date">Expense date</Label>
                <Input
                  id="exp-date"
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-branch">Branch scope</Label>
                <select
                  id="exp-branch"
                  value={expBranchId}
                  onChange={(e) => setExpBranchId(e.target.value)}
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
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exp-vendor">Vendor / Payee</Label>
                <Input
                  id="exp-vendor"
                  value={expVendor}
                  onChange={(e) => setExpVendor(e.target.value)}
                  placeholder="e.g. Kenya Power & Lighting Co."
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-method">Payment channel</Label>
                <select
                  id="exp-method"
                  value={expPaymentMethod}
                  onChange={(e) => setExpPaymentMethod(e.target.value as ExpensePaymentMethod)}
                  className={SELECT_CLS}
                >
                  {(Object.keys(EXPENSE_PAYMENT_METHOD_LABEL) as ExpensePaymentMethod[]).map(
                    (method) => (
                      <option key={method} value={method}>
                        {EXPENSE_PAYMENT_METHOD_LABEL[method]}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exp-cc">Cost centre</Label>
                <select
                  id="exp-cc"
                  value={expCostCentreId}
                  onChange={(e) => setExpCostCentreId(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">None</option>
                  {scopedCostCentres.map((cc) => (
                    <option key={cc.id} value={cc.id}>
                      {cc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-acc">Expense GL account</Label>
                <select
                  id="exp-acc"
                  value={expAccountId}
                  onChange={(e) => setExpAccountId(e.target.value)}
                  className={SELECT_CLS}
                  required
                >
                  <option value="">Select account…</option>
                  {expenseAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} · {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="exp-sub">Subtotal</Label>
                <Input
                  id="exp-sub"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={expSubtotal}
                  onChange={(e) => setExpSubtotal(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-tax">VAT / Tax</Label>
                <Input
                  id="exp-tax"
                  type="number"
                  min="0"
                  step="0.01"
                  value={expTax}
                  onChange={(e) => setExpTax(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-receipt">
                  Receipt ref {receiptRequiredNow ? '(required)' : '(optional)'}
                </Label>
                <Input
                  id="exp-receipt"
                  value={expReceiptRef}
                  onChange={(e) => setExpReceiptRef(e.target.value)}
                  placeholder="e.g. INV-9921"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exp-desc">Description</Label>
              <Input
                id="exp-desc"
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder="e.g. Campus electricity bill for Term 2"
                required
              />
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="exp-submit-now"
                checked={expSubmitNow}
                onCheckedChange={(v) => setExpSubmitNow(Boolean(v))}
              />
              <Label htmlFor="exp-submit-now" className="text-sm font-normal">
                Submit immediately to Approvals queue (total {formatCurrency(expTotalNum, baseCurrency)})
              </Label>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateExpenseOpen(false)}
                disabled={savingExpense}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingExpense}>
                {savingExpense ? 'Saving…' : expSubmitNow ? 'Submit expense' : 'Save draft'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Pay Expense Dialog */}
      <Dialog
        open={Boolean(payTarget)}
        onOpenChange={(open) => (!open ? setPayTarget(null) : undefined)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Disburse {payTarget?.expense_no}</DialogTitle>
            <DialogDescription>
              Posts Dr Expense (+ recoverable VAT if enabled) and Cr selected settlement account to the General Ledger.
            </DialogDescription>
          </DialogHeader>
          {payTarget ? (
            <form onSubmit={handlePayExpense} className="space-y-4">
              <div className="rounded-lg border border-border bg-page/40 p-3 text-sm">
                <div className="font-medium text-foreground">{payTarget.payee_name}</div>
                <div className="tabular-nums text-lg font-semibold text-forest">
                  {formatCurrency(payTarget.total_amount, baseCurrency)}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Settlement channel: {EXPENSE_PAYMENT_METHOD_LABEL[payTarget.payment_method]}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-ref">Payment reference</Label>
                <Input
                  id="pay-ref"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="e.g. EFT-4821"
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPayTarget(null)}
                  disabled={payingExpense}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={payingExpense}>
                  {payingExpense ? 'Posting…' : 'Confirm payment & post GL'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Reject Expense Dialog */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => (!open ? setRejectTarget(null) : undefined)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject {rejectTarget?.expense_no}</DialogTitle>
            <DialogDescription>
              Provide a clear reason for returning this expense claim.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRejectExpense} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reject-reason">Rejection reason</Label>
              <Input
                id="reject-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Missing official tax invoice"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRejectTarget(null)}
                disabled={rejectingExpense}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={rejectingExpense}>
                {rejectingExpense ? 'Rejecting…' : 'Reject expense'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Expense Approval History Dialog */}
      <Dialog
        open={Boolean(historyTarget)}
        onOpenChange={(open) => (!open ? setHistoryTarget(null) : undefined)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Audit trail · {historyTarget?.expense_no}</DialogTitle>
            <DialogDescription>{historyTarget?.description}</DialogDescription>
          </DialogHeader>
          {historyActions.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">No approval events recorded.</p>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border text-sm">
              {historyActions.map((act) => {
                const actor = act.actor_id ? profileMap.get(act.actor_id) : undefined;
                return (
                  <div key={act.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{act.action}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(act.created_at)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      By {actor ? `${actor.first_name} ${actor.last_name}` : act.actor_id ?? 'System'}
                      {act.comment ? ` · ${act.comment}` : ''}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setHistoryTarget(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Open Petty Cash Float Dialog */}
      <Dialog open={openFloatOpen} onOpenChange={setOpenFloatOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Open petty cash float</DialogTitle>
            <DialogDescription>
              Establish a custodial imprest float funded from the main bank account.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleOpenFloat} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pf-name">Float name</Label>
              <Input
                id="pf-name"
                value={floatName}
                onChange={(e) => setFloatName(e.target.value)}
                placeholder="e.g. Westlands Campus Petty Cash"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pf-branch">Branch</Label>
                <select
                  id="pf-branch"
                  value={floatBranchId}
                  onChange={(e) => setFloatBranchId(e.target.value)}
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
                <Label htmlFor="pf-custodian">Custodian</Label>
                <select
                  id="pf-custodian"
                  value={floatCustodianId}
                  onChange={(e) => setFloatCustodianId(e.target.value)}
                  className={SELECT_CLS}
                  required
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.first_name} {p.last_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pf-limit">Imprest limit</Label>
                <Input
                  id="pf-limit"
                  type="number"
                  min="1"
                  step="0.01"
                  value={floatLimit}
                  onChange={(e) => setFloatLimit(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-init">Opening funding</Label>
                <Input
                  id="pf-init"
                  type="number"
                  min="0"
                  step="0.01"
                  value={floatInitial}
                  onChange={(e) => setFloatInitial(e.target.value)}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpenFloatOpen(false)}
                disabled={savingFloat}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingFloat}>
                {savingFloat ? 'Opening…' : 'Open float'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Disburse Petty Cash Voucher Dialog */}
      <Dialog
        open={Boolean(disburseTarget)}
        onOpenChange={(open) => (!open ? setDisburseTarget(null) : undefined)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Disburse voucher · {disburseTarget?.name}</DialogTitle>
            <DialogDescription>
              Posts Dr Expense Account / Cr Petty Cash (1005) immediately.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDisburseVoucher} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pc-date">Voucher date</Label>
                <Input
                  id="pc-date"
                  type="date"
                  value={disbDate}
                  onChange={(e) => setDisbDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pc-amt">Amount</Label>
                <Input
                  id="pc-amt"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={disbAmount}
                  onChange={(e) => setDisbAmount(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pc-payee">Payee</Label>
              <Input
                id="pc-payee"
                value={disbPayee}
                onChange={(e) => setDisbPayee(e.target.value)}
                placeholder="e.g. Naivas Stationery"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pc-acc">Expense account</Label>
                <select
                  id="pc-acc"
                  value={disbAccountId}
                  onChange={(e) => setDisbAccountId(e.target.value)}
                  className={SELECT_CLS}
                  required
                >
                  {expenseAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} · {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pc-cc">Cost centre</Label>
                <select
                  id="pc-cc"
                  value={disbCostCentreId}
                  onChange={(e) => setDisbCostCentreId(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">None</option>
                  {scopedCostCentres.map((cc) => (
                    <option key={cc.id} value={cc.id}>
                      {cc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pc-ref">Receipt ref</Label>
                <Input
                  id="pc-ref"
                  value={disbReceiptRef}
                  onChange={(e) => setDisbReceiptRef(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pc-desc">Description</Label>
                <Input
                  id="pc-desc"
                  value={disbDesc}
                  onChange={(e) => setDisbDesc(e.target.value)}
                  placeholder="Purpose"
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDisburseTarget(null)}
                disabled={savingDisb}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingDisb}>
                {savingDisb ? 'Posting…' : 'Post voucher'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Replenish Petty Cash Dialog */}
      <Dialog
        open={Boolean(replenishTarget)}
        onOpenChange={(open) => (!open ? setReplenishTarget(null) : undefined)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Replenish {replenishTarget?.name}</DialogTitle>
            <DialogDescription>
              Posts Dr Petty Cash (1005) / Cr Source Account to top up the imprest float.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReplenishFloat} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rep-amt">Replenishment amount</Label>
              <Input
                id="rep-amt"
                type="number"
                min="0.01"
                step="0.01"
                value={repAmount}
                onChange={(e) => setRepAmount(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="rep-source">Source channel</Label>
                <select
                  id="rep-source"
                  value={repSource}
                  onChange={(e) => setRepSource(e.target.value as 'BANK' | 'MPESA' | 'CASH')}
                  className={SELECT_CLS}
                >
                  <option value="BANK">Bank Account</option>
                  <option value="MPESA">M-Pesa Clearing</option>
                  <option value="CASH">Cash on Hand</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rep-ref">Reference</Label>
                <Input
                  id="rep-ref"
                  value={repRef}
                  onChange={(e) => setRepRef(e.target.value)}
                  placeholder="Optional"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReplenishTarget(null)}
                disabled={savingRep}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingRep}>
                {savingRep ? 'Posting…' : 'Replenish float'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Budget Editor Dialog */}
      <Dialog open={budgetEditorOpen} onOpenChange={setBudgetEditorOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit departmental budget</DialogTitle>
            <DialogDescription>
              Allocate annual expenditure limits per GL expense account.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveBudget} className="space-y-4">
            <div className="flex items-center justify-between">
              <Label>Budget lines</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setBudgetLineDrafts((prev) => [
                    ...prev,
                    makeBudgetLineDraft(prev.length + 1, expenseAccounts[0]?.id ?? ''),
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add line
              </Button>
            </div>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-page/60 text-left text-xs uppercase tracking-[0.12em] text-muted-foreground">
                    <th className="px-2.5 py-2 font-medium">Expense account</th>
                    <th className="px-2.5 py-2 text-right font-medium">Allocated</th>
                    <th className="px-2.5 py-2 font-medium">Notes</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {budgetLineDrafts.map((line, idx) => (
                    <tr key={line.key}>
                      <td className="px-2 py-2">
                        <select
                          aria-label={`Budget row ${idx + 1} account`}
                          value={line.accountId}
                          onChange={(e) =>
                            setBudgetLineDrafts((prev) =>
                              prev.map((r) =>
                                r.key === line.key ? { ...r, accountId: e.target.value } : r
                              )
                            )
                          }
                          className={SELECT_CLS}
                        >
                          <option value="">Select account…</option>
                          {expenseAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.code} · {acc.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          aria-label={`Budget row ${idx + 1} amount`}
                          value={line.allocatedAmount}
                          onChange={(e) =>
                            setBudgetLineDrafts((prev) =>
                              prev.map((r) =>
                                r.key === line.key ? { ...r, allocatedAmount: e.target.value } : r
                              )
                            )
                          }
                          className="h-9 w-32 text-right tabular-nums"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          aria-label={`Budget row ${idx + 1} notes`}
                          value={line.notes}
                          onChange={(e) =>
                            setBudgetLineDrafts((prev) =>
                              prev.map((r) =>
                                r.key === line.key ? { ...r, notes: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Allocation note"
                          className="h-9"
                        />
                      </td>
                      <td className="px-2 py-2 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={budgetLineDrafts.length <= 1}
                          onClick={() =>
                            setBudgetLineDrafts((prev) => prev.filter((r) => r.key !== line.key))
                          }
                          className="h-8 w-8"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBudgetEditorOpen(false)}
                disabled={savingBudget}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingBudget}>
                {savingBudget ? 'Saving…' : 'Save budget'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
