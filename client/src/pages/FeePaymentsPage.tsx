import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  Banknote,
  Building2,
  CreditCard,
  Eye,
  FileSearch,
  Plus,
  Search,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { ExportButton } from '@/components/common/ExportButton';
import { PendingApprovalGuardNotice } from '@/components/common/PendingApprovalBanner';
import { TablePagination } from '@/components/common/TablePagination';
import { FinanceCycleHeader } from '@/components/finance/FinanceCycleHeader';
import {
  FinanceAccessDenied,
  FinanceErrorCard,
  JournalEntryDetailPanel,
} from '@/components/finance/FinanceShared';
import { JengaTransactionLookupPanel } from '@/components/payments/JengaTransactionQueryDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FloatingInput } from '@/components/ui/floating-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import { usePagination } from '@/hooks/use-pagination';
import {
  fetchAccounts,
  fetchCostCentres,
  fetchFeePayments,
  fetchFinanceSettings,
  fetchFiscalPeriods,
  fetchInvoices,
  fetchJournalEntries,
  fetchJournalLines,
  fetchStudents,
  recordPayment,
} from '@/lib/api';
import type { ExportColumn } from '@/lib/export';
import { buildInvoiceOriginMap } from '@/lib/fee-cycle';
import { extractFeePlansState } from '@/lib/fee-plans';
import {
  FEE_PAYMENT_METHOD_LABEL,
  formatCurrency,
  formatDate,
  formatDateTime,
  INVOICE_STATUS_LABEL,
  outstanding,
} from '@/lib/format';
import { getTenantApprovalGate } from '@/lib/school-approvals';
import { cn } from '@/lib/utils';
import type {
  Account,
  CostCentre,
  FeePayment,
  FeePaymentMethod,
  FinanceSettings,
  FiscalPeriod,
  Invoice,
  JournalEntry,
  JournalLine,
  Student,
} from '@/types/types';

type PaymentsPrimaryTab = 'register' | 'record' | 'jenga';

const METHOD_TABS: Array<{ key: 'all' | FeePaymentMethod; label: string }> = [
  { key: 'all', label: 'All methods' },
  { key: 'MPESA', label: 'M-Pesa' },
  { key: 'BANK', label: 'Bank' },
  { key: 'CASH', label: 'Cash' },
  { key: 'STRIPE', label: 'Stripe & Link' },
];

export default function FeePaymentsPage() {
  const [searchParams] = useSearchParams();
  const { tenant, can, currentBranchId, scopedBranches, branchName } = useWorkspace();
  const hasAccess = can('finance');
  const approvalGate = useMemo(() => getTenantApprovalGate(tenant), [tenant]);
  const paymentsBlocked = !approvalGate.canPerform('COLLECT_PAYMENTS');

  const [payments, setPayments] = useState<FeePayment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [lines, setLines] = useState<JournalLine[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [costCentres, setCostCentres] = useState<CostCentre[]>([]);
  const [periods, setPeriods] = useState<FiscalPeriod[]>([]);
  const [settings, setSettings] = useState<FinanceSettings | null>(null);
  const [loading, setLoading] = useState(hasAccess);
  const [error, setError] = useState<string | null>(null);

  const [primaryTab, setPrimaryTab] = useState<PaymentsPrimaryTab>('register');
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [methodFilter, setMethodFilter] = useState<'all' | FeePaymentMethod>('all');
  const [branchOverride, setBranchOverride] = useState<{ scope: string; value: string } | null>(
    null
  );
  const branchFilter =
    branchOverride?.scope === currentBranchId ? branchOverride.value : currentBranchId;
  const setBranchFilter = (value: string) => setBranchOverride({ scope: currentBranchId, value });
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [jengaLookupRef, setJengaLookupRef] = useState('');

  // Inline payment capture state
  const [recordInvoiceId, setRecordInvoiceId] = useState('');
  const [recordAmount, setRecordAmount] = useState('');
  const [recordMethod, setRecordMethod] = useState<FeePaymentMethod>('MPESA');
  const [recordReference, setRecordReference] = useState('');
  const [recordRequestId, setRecordRequestId] = useState('');
  const [recording, setRecording] = useState(false);

  const { feePlans, feeBillingBatches } = useMemo(
    () => extractFeePlansState(tenant ?? null),
    [tenant]
  );

  const fetchAll = useCallback(async () => {
    const [
      nextPayments,
      nextInvoices,
      nextStudents,
      nextEntries,
      nextLines,
      nextAccounts,
      nextCostCentres,
      nextPeriods,
      nextSettings,
    ] = await Promise.all([
      fetchFeePayments(),
      fetchInvoices(),
      fetchStudents(),
      fetchJournalEntries(),
      fetchJournalLines(),
      fetchAccounts(),
      fetchCostCentres(),
      fetchFiscalPeriods(),
      fetchFinanceSettings(),
    ]);
    return {
      nextPayments,
      nextInvoices,
      nextStudents,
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
      setPayments(data.nextPayments);
      setInvoices(data.nextInvoices);
      setStudents(data.nextStudents);
      setEntries(data.nextEntries);
      setLines(data.nextLines);
      setAccounts(data.nextAccounts);
      setCostCentres(data.nextCostCentres);
      setPeriods(data.nextPeriods);
      setSettings(data.nextSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load fee payment records.');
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
        setPayments(data.nextPayments);
        setInvoices(data.nextInvoices);
        setStudents(data.nextStudents);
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
        setError(err instanceof Error ? err.message : 'Unable to load fee payment records.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hasAccess, fetchAll]);

  const invoiceMap = useMemo(() => new Map(invoices.map((item) => [item.id, item])), [invoices]);
  const studentMap = useMemo(() => new Map(students.map((item) => [item.id, item])), [students]);
  const entryMap = useMemo(() => new Map(entries.map((item) => [item.id, item])), [entries]);
  const accountMap = useMemo(() => new Map(accounts.map((item) => [item.id, item])), [accounts]);
  const costCentreMap = useMemo(
    () => new Map(costCentres.map((item) => [item.id, item])),
    [costCentres]
  );
  const periodMap = useMemo(() => new Map(periods.map((item) => [item.id, item])), [periods]);
  const invoiceOriginMap = useMemo(
    () => buildInvoiceOriginMap(feePlans, feeBillingBatches),
    [feePlans, feeBillingBatches]
  );

  const baseCurrency = useMemo(() => {
    if (settings?.base_currency) return settings.base_currency;
    if (currentBranchId !== ALL_BRANCHES) {
      return scopedBranches.find((b) => b.id === currentBranchId)?.currency ?? 'KES';
    }
    return scopedBranches[0]?.currency ?? 'KES';
  }, [settings, currentBranchId, scopedBranches]);

  const scopedPayments = useMemo(
    () => payments.filter((payment) => inScope(payment.branch_id, currentBranchId)),
    [payments, currentBranchId]
  );

  const scopedInvoices = useMemo(
    () => invoices.filter((invoice) => inScope(invoice.branch_id, currentBranchId)),
    [invoices, currentBranchId]
  );

  const payableInvoices = useMemo(
    () =>
      scopedInvoices.filter(
        (inv) =>
          inv.status !== 'VOID' &&
          inv.status !== 'PAID' &&
          outstanding(inv.total_amount, inv.paid_amount) > 0
      ),
    [scopedInvoices]
  );

  const filteredPayments = useMemo(() => {
    const term = search.trim().toLowerCase();
    return scopedPayments.filter((payment) => {
      if (branchFilter !== ALL_BRANCHES && payment.branch_id !== branchFilter) return false;
      if (methodFilter !== 'all' && payment.method !== methodFilter) return false;
      if (!term) return true;
      const invoice = invoiceMap.get(payment.invoice_id);
      const student = invoice ? studentMap.get(invoice.student_id) : undefined;
      const entry = entryMap.get(payment.journal_entry_id);
      const origin = invoice ? invoiceOriginMap.get(invoice.id) : undefined;
      const haystack = [
        payment.reference ?? '',
        invoice?.invoice_number ?? '',
        student?.first_name ?? '',
        student?.last_name ?? '',
        student?.admission_number ?? '',
        entry?.entry_no ?? '',
        origin?.plan?.name ?? '',
        origin?.batch.academic_term_name ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [
    scopedPayments,
    branchFilter,
    methodFilter,
    search,
    invoiceMap,
    studentMap,
    entryMap,
    invoiceOriginMap,
  ]);

  const paymentsPagination = usePagination(filteredPayments);

  const totals = useMemo(() => {
    const sumByMethod = (method: FeePaymentMethod) =>
      scopedPayments
        .filter((item) => item.method === method)
        .reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
    const total = scopedPayments.reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
    return {
      total,
      cash: sumByMethod('CASH'),
      bank: sumByMethod('BANK'),
      mpesa: sumByMethod('MPESA'),
      stripe: sumByMethod('STRIPE'),
    };
  }, [scopedPayments]);

  const exportColumns = useMemo<ExportColumn<FeePayment>[]>(
    () => [
      { header: 'Paid at', value: (payment) => formatDateTime(payment.paid_at), width: 20 },
      {
        header: 'Invoice number',
        value: (payment) => invoiceMap.get(payment.invoice_id)?.invoice_number ?? '',
        width: 18,
      },
      {
        header: 'Student',
        value: (payment) => {
          const invoice = invoiceMap.get(payment.invoice_id);
          const student = invoice ? studentMap.get(invoice.student_id) : undefined;
          return student ? `${student.first_name} ${student.last_name}` : '';
        },
        width: 24,
      },
      { header: 'Branch', value: (payment) => branchName(payment.branch_id), width: 24 },
      { header: 'Method', value: (payment) => FEE_PAYMENT_METHOD_LABEL[payment.method], width: 14 },
      { header: 'Reference', value: (payment) => payment.reference ?? '', width: 20 },
      {
        header: 'Journal entry',
        value: (payment) => entryMap.get(payment.journal_entry_id)?.entry_no ?? '',
        width: 16,
      },
      { header: 'Amount', value: (payment) => Number(payment.amount ?? 0), width: 14 },
    ],
    [invoiceMap, studentMap, entryMap, branchName]
  );

  const selectedEntry = selectedEntryId ? entryMap.get(selectedEntryId) ?? null : null;
  const selectedEntryLines = useMemo(
    () => (selectedEntry ? lines.filter((line) => line.entry_id === selectedEntry.id) : []),
    [selectedEntry, lines]
  );

  const selectedRecordInvoice = recordInvoiceId
    ? payableInvoices.find((i) => i.id === recordInvoiceId) ?? null
    : null;

  const openRecordTab = () => {
    const firstInv = payableInvoices[0];
    setRecordInvoiceId(firstInv?.id ?? '');
    setRecordAmount(
      firstInv ? String(outstanding(firstInv.total_amount, firstInv.paid_amount)) : ''
    );
    setRecordMethod('MPESA');
    setRecordReference('');
    setRecordRequestId(crypto.randomUUID());
    setPrimaryTab('record');
  };

  const openJengaTab = (ref = '') => {
    setJengaLookupRef(ref);
    setPrimaryTab('jenga');
  };

  const handleRecordPayment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (paymentsBlocked) {
      toast.error(
        approvalGate.blockReason('COLLECT_PAYMENTS') ??
          'Collecting payments is disabled until your school verification passes approval.'
      );
      return;
    }
    if (!selectedRecordInvoice) {
      toast.error('Select an open invoice to apply this receipt.');
      return;
    }
    const amt = Number(recordAmount);
    const bal = outstanding(selectedRecordInvoice.total_amount, selectedRecordInvoice.paid_amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Enter a payment amount greater than zero.');
      return;
    }
    if (amt > bal) {
      toast.error(
        `The amount exceeds the outstanding balance of ${formatCurrency(
          bal,
          selectedRecordInvoice.currency
        )}.`
      );
      return;
    }

    setRecording(true);
    try {
      const updated = await recordPayment(
        selectedRecordInvoice.id,
        amt,
        recordMethod,
        recordReference.trim() || null,
        recordRequestId
      );
      const nextStatus = updated?.status ?? selectedRecordInvoice.status;
      toast.success(
        `Receipt recorded for ${selectedRecordInvoice.invoice_number}. Status: ${INVOICE_STATUS_LABEL[nextStatus]}.`
      );
      setPrimaryTab('register');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to record the payment.');
    } finally {
      setRecording(false);
    }
  };

  if (!hasAccess) {
    return <FinanceAccessDenied title="Fee payments" />;
  }

  const activePlansCount = feePlans.filter((p) => p.status === 'ACTIVE').length;
  const openInvoicesCount = scopedInvoices.filter((i) => i.status !== 'VOID').length;

  const channelSummaryItems: Array<{
    key: 'all' | FeePaymentMethod;
    label: string;
    value: number;
    hint: string;
    icon: typeof Wallet;
  }> = [
    {
      key: 'all',
      label: 'Total collected',
      value: totals.total,
      hint: `${scopedPayments.length} recorded ${scopedPayments.length === 1 ? 'receipt' : 'receipts'}`,
      icon: Wallet,
    },
    {
      key: 'CASH',
      label: 'Cash receipts',
      value: totals.cash,
      hint: 'Cash on Hand',
      icon: Banknote,
    },
    {
      key: 'BANK',
      label: 'Bank transfers',
      value: totals.bank,
      hint: 'Bank Clearing',
      icon: Building2,
    },
    {
      key: 'MPESA',
      label: 'M-Pesa receipts',
      value: totals.mpesa,
      hint: 'M-Pesa Clearing',
      icon: Smartphone,
    },
    {
      key: 'STRIPE',
      label: 'Stripe & Link',
      value: totals.stripe,
      hint: 'Stripe Clearing',
      icon: CreditCard,
    },
  ];

  return (
    <div className="space-y-5">
      <FinanceCycleHeader
        stage="payments"
        title="Fee payments"
        description="Record student fee receipts, verify M-Pesa & bank settlements, and inspect ledger postings."
        scopeLabel={branchName(currentBranchId === ALL_BRANCHES ? null : currentBranchId)}
        counts={{
          plans: activePlansCount > 0 ? activePlansCount : undefined,
          invoices: openInvoicesCount,
          payments: scopedPayments.length,
        }}
        actions={
          <>
            <ExportButton
              filename="fee-payments"
              sheetName="Fee payments"
              columns={exportColumns}
              rows={filteredPayments}
              disabled={loading}
            />
            <Button
              type="button"
              size="sm"
              onClick={openRecordTab}
              disabled={loading || payableInvoices.length === 0 || paymentsBlocked}
              className="whitespace-nowrap bg-forest text-on-forest hover:bg-forest-dark"
            >
              <Plus className="h-4 w-4" />
              Record payment
            </Button>
          </>
        }
        subNav={
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Fee payments sections">
            <button
              type="button"
              role="tab"
              aria-selected={primaryTab === 'register'}
              onClick={() => setPrimaryTab('register')}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors',
                primaryTab === 'register'
                  ? 'bg-foreground font-semibold text-background'
                  : 'text-muted-foreground hover:bg-soft hover:text-foreground'
              )}
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>Receipt register ({scopedPayments.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={primaryTab === 'record'}
              onClick={openRecordTab}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors',
                primaryTab === 'record'
                  ? 'bg-foreground font-semibold text-background'
                  : 'text-muted-foreground hover:bg-soft hover:text-foreground'
              )}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Record payment</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={primaryTab === 'jenga'}
              onClick={() => openJengaTab('')}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors',
                primaryTab === 'jenga'
                  ? 'bg-foreground font-semibold text-background'
                  : 'text-muted-foreground hover:bg-soft hover:text-foreground'
              )}
            >
              <FileSearch className="h-3.5 w-3.5" />
              <span>Verify Jenga</span>
            </button>
          </div>
        }
      />

      <PendingApprovalGuardNotice action="COLLECT_PAYMENTS" />

      {loading ? (
        <LoadingBlock label="Loading fee payments" />
      ) : error ? (
        <FinanceErrorCard
          title="Could not load fee payments"
          error={error}
          onRetry={() => void load()}
        />
      ) : primaryTab === 'record' ? (
        /* Inline Record Fee Payment Workspace (Two-Column, Zero Modal) */
        <div
          role="region"
          aria-label="Record fee payment workspace"
          className="grid grid-cols-1 gap-5 lg:grid-cols-12"
        >
          <Card className="lg:col-span-7">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base font-semibold">Record fee payment</CardTitle>
              <p className="text-xs text-muted-foreground">
                Select an open invoice to apply a payment. Updates invoice balance and posts to the
                General Ledger automatically.
              </p>
            </CardHeader>
            <CardContent className="p-5">
              {payableInvoices.length === 0 ? (
                <EmptyState
                  title="No open invoices awaiting payment"
                  description="All issued invoices are settled. Generate or issue an invoice first."
                  action={
                    <Button size="sm" variant="outline" asChild>
                      <Link to="/invoices">Open invoices</Link>
                    </Button>
                  }
                />
              ) : (
                <form onSubmit={handleRecordPayment} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="record-invoice-select">Open invoice</Label>
                    <Select
                      value={recordInvoiceId}
                      onValueChange={(nextId) => {
                        setRecordInvoiceId(nextId);
                        const inv = payableInvoices.find((i) => i.id === nextId);
                        if (inv) {
                          setRecordAmount(String(outstanding(inv.total_amount, inv.paid_amount)));
                        }
                      }}
                    >
                      <SelectTrigger id="record-invoice-select" className="h-9 w-full">
                        <SelectValue placeholder="Choose open invoice" />
                      </SelectTrigger>
                      <SelectContent>
                        {payableInvoices.map((inv) => {
                          const stu = studentMap.get(inv.student_id);
                          const bal = outstanding(inv.total_amount, inv.paid_amount);
                          return (
                            <SelectItem key={inv.id} value={inv.id}>
                              {inv.invoice_number} ·{' '}
                              {stu ? `${stu.first_name} ${stu.last_name}` : 'Student'} · Bal{' '}
                              {formatCurrency(bal, inv.currency)}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="direct-payment-method">Payment method</Label>
                    <Select
                      value={recordMethod}
                      onValueChange={(value) => {
                        if (value === 'CASH' || value === 'BANK' || value === 'MPESA') {
                          setRecordMethod(value);
                        }
                      }}
                    >
                      <SelectTrigger id="direct-payment-method">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MPESA">M-Pesa</SelectItem>
                        <SelectItem value="BANK">Bank transfer</SelectItem>
                        <SelectItem value="CASH">Cash</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <FloatingInput
                    id="direct-payment-reference"
                    label="Receipt / transaction reference (optional)"
                    value={recordReference}
                    onChange={(event) => setRecordReference(event.target.value)}
                    maxLength={120}
                  />

                  <div className="space-y-1.5">
                    <FloatingInput
                      id="direct-payment-amount"
                      label="Amount"
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={recordAmount}
                      onChange={(event) => setRecordAmount(event.target.value)}
                    />
                    {selectedRecordInvoice ? (
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                          Max{' '}
                          {formatCurrency(
                            outstanding(
                              selectedRecordInvoice.total_amount,
                              selectedRecordInvoice.paid_amount
                            ),
                            selectedRecordInvoice.currency
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRecordAmount(
                              String(
                                outstanding(
                                  selectedRecordInvoice.total_amount,
                                  selectedRecordInvoice.paid_amount
                                )
                              )
                            )
                          }
                          className="rounded border border-border px-2 py-0.5 text-[11px] font-medium text-forest hover:bg-mint-soft"
                        >
                          Full balance
                        </button>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex justify-end gap-2 border-t border-border pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPrimaryTab('register')}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={recording || !selectedRecordInvoice || paymentsBlocked}
                      className="bg-forest text-on-forest hover:bg-forest-dark"
                    >
                      {recording ? 'Recording…' : 'Record payment'}
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-sm font-semibold">Selected invoice breakdown</CardTitle>
            </CardHeader>
            <CardContent className="p-5">
              {selectedRecordInvoice ? (
                <div className="space-y-3 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground">Invoice</p>
                    <p className="font-mono font-semibold text-foreground">
                      {selectedRecordInvoice.invoice_number}
                    </p>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Student</span>
                    <span className="font-medium text-foreground">
                      {studentMap.get(selectedRecordInvoice.student_id)
                        ? `${studentMap.get(selectedRecordInvoice.student_id)!.first_name} ${studentMap.get(selectedRecordInvoice.student_id)!.last_name}`
                        : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Due date</span>
                    <span className="tabular-nums text-foreground">
                      {formatDate(selectedRecordInvoice.due_date)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Invoice total</span>
                    <span className="tabular-nums text-foreground">
                      {formatCurrency(
                        selectedRecordInvoice.total_amount,
                        selectedRecordInvoice.currency
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 border-t border-border pt-2 font-semibold">
                    <span className="text-muted-foreground">Outstanding balance</span>
                    <span className="tabular-nums text-forest">
                      {formatCurrency(
                        outstanding(
                          selectedRecordInvoice.total_amount,
                          selectedRecordInvoice.paid_amount
                        ),
                        selectedRecordInvoice.currency
                      )}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Choose an open invoice on the left to inspect its balance and settlement impact.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      ) : primaryTab === 'jenga' ? (
        /* Inline Jenga Transaction Verification Sub-tab */
        <JengaTransactionLookupPanel
          tenantId={tenant?.id ?? payments[0]?.tenant_id ?? ''}
          initialReference={jengaLookupRef}
          autoQueryOnMount={Boolean(jengaLookupRef)}
          onRecovered={() => void load()}
        />
      ) : (
        <>
          {/* Unified 5-Channel Collection Ledger Bar */}
          <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-5">
            {channelSummaryItems.map((item) => {
              const Icon = item.icon;
              const isSelected = methodFilter === item.key;
              const sharePct =
                totals.total > 0 && item.key !== 'all'
                  ? Math.round((item.value / totals.total) * 100)
                  : null;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setMethodFilter(item.key);
                    paymentsPagination.setPage(1);
                  }}
                  className={cn(
                    'flex flex-col justify-between p-4 text-left transition-colors hover:bg-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected && item.key !== 'all' && 'bg-mint-soft/60'
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        isSelected && item.key !== 'all' ? 'text-forest' : 'text-muted-foreground'
                      )}
                      strokeWidth={1.6}
                    />
                  </div>
                  <p
                    className={cn(
                      'mt-2 text-xl font-bold leading-none tabular-nums',
                      item.key === 'all' ? 'text-forest' : 'text-foreground'
                    )}
                  >
                    {formatCurrency(item.value, baseCurrency)}
                  </p>
                  <p className="mt-1.5 text-xs tabular-nums text-muted-foreground">
                    {sharePct !== null ? `${sharePct}% · ${item.hint}` : item.hint}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Inline Journal Entry Inspector (Replaces Modal) */}
          <JournalEntryDetailPanel
            entry={selectedEntry}
            lines={selectedEntryLines}
            accountMap={accountMap}
            costCentreMap={costCentreMap}
            periodMap={periodMap}
            branchName={branchName}
            currency={baseCurrency}
            reversalEntry={
              selectedEntry?.reversed_by_entry_id
                ? entryMap.get(selectedEntry.reversed_by_entry_id) ?? null
                : null
            }
            onClose={() => setSelectedEntryId(null)}
          />

          {/* Search & Segmented Channel Sub-tabs */}
          <Card>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-page p-1"
                  role="tablist"
                  aria-label="Payment channel sub-tabs"
                >
                  {METHOD_TABS.map((tab) => {
                    const active = methodFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setMethodFilter(tab.key);
                          paymentsPagination.setPage(1);
                        }}
                        className={cn(
                          'whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors',
                          active
                            ? 'bg-card font-semibold text-foreground shadow-xs'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-3 md:flex-row md:items-center">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      paymentsPagination.setPage(1);
                    }}
                    placeholder="Search reference, invoice no., journal no., or student"
                    className="h-9 px-3 pl-9"
                    aria-label="Search fee payments"
                  />
                </div>
                <Select
                  value={methodFilter}
                  onValueChange={(value) => {
                    setMethodFilter(value as 'all' | FeePaymentMethod);
                    paymentsPagination.setPage(1);
                  }}
                >
                  <SelectTrigger
                    className="h-9 w-full px-3 md:w-44"
                    aria-label="Filter by payment method"
                  >
                    <SelectValue placeholder="All methods" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All methods</SelectItem>
                    {(['CASH', 'BANK', 'MPESA', 'STRIPE', 'UNSPECIFIED'] as FeePaymentMethod[]).map(
                      (method) => (
                        <SelectItem key={method} value={method}>
                          {FEE_PAYMENT_METHOD_LABEL[method]}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
                <Select
                  value={branchFilter}
                  onValueChange={(value) => {
                    setBranchFilter(value);
                    paymentsPagination.setPage(1);
                  }}
                >
                  <SelectTrigger className="h-9 w-full px-3 md:w-52" aria-label="Filter by branch">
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
              </div>
            </CardContent>
          </Card>

          {filteredPayments.length === 0 ? (
            <EmptyState
              title="No fee payments match these filters"
              description="Record a payment against an open invoice or clear the search and channel filters."
              action={
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/invoices">Open invoices</Link>
                  </Button>
                  {payableInvoices.length > 0 ? (
                    <Button
                      size="sm"
                      onClick={openRecordTab}
                      className="bg-forest text-on-forest hover:bg-forest-dark"
                    >
                      <Plus className="h-4 w-4" />
                      Record payment
                    </Button>
                  ) : null}
                </div>
              }
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <div className="w-full max-w-full overflow-x-auto bg-card">
                  <table className="w-full min-w-[820px] text-sm">
                    <thead>
                      <tr className="border-b border-border bg-page/50 text-left text-xs uppercase tracking-[0.12em] text-muted-foreground">
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Paid at</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">
                          Invoice &amp; student
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Branch</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Method</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Reference</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Journal</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                          Amount
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                          Inspect
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {paymentsPagination.pageItems.map((payment) => {
                        const invoice = invoiceMap.get(payment.invoice_id);
                        const student = invoice ? studentMap.get(invoice.student_id) : undefined;
                        const entry = entryMap.get(payment.journal_entry_id);
                        const origin = invoice ? invoiceOriginMap.get(invoice.id) : undefined;
                        const isInspected = Boolean(entry && selectedEntryId === entry.id);
                        return (
                          <tr
                            key={payment.id}
                            className={cn(
                              'transition-colors hover:bg-muted/40',
                              isInspected && 'bg-mint-soft/40'
                            )}
                          >
                            <td className="tabular whitespace-nowrap px-4 py-3 text-muted-foreground">
                              {formatDateTime(payment.paid_at)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="flex items-center gap-1.5 font-medium text-foreground">
                                {invoice ? (
                                  <Link
                                    to={`/invoices?invoice=${encodeURIComponent(invoice.id)}`}
                                    className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-foreground underline-offset-4 hover:text-forest hover:underline"
                                  >
                                    <span>{invoice.invoice_number}</span>
                                    <ArrowUpRight className="h-3 w-3 text-muted-foreground" />
                                  </Link>
                                ) : (
                                  <span>Unknown invoice</span>
                                )}
                              </div>
                              <div className="mt-0.5 text-xs text-muted-foreground">
                                {student
                                  ? `${student.first_name} ${student.last_name} · ${student.admission_number}`
                                  : 'Unknown student'}
                                {origin ? ` · ${origin.batch.academic_term_name}` : ''}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                              {branchName(payment.branch_id)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                              {FEE_PAYMENT_METHOD_LABEL[payment.method]}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">
                              {payment.reference || '—'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              {entry ? (
                                <button
                                  type="button"
                                  onClick={() => setSelectedEntryId(entry.id)}
                                  className="font-mono text-xs font-semibold text-forest underline-offset-4 hover:underline"
                                >
                                  {entry.entry_no}
                                </button>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                            <td className="tabular whitespace-nowrap px-4 py-3 text-right font-semibold text-foreground">
                              {formatCurrency(payment.amount, invoice?.currency ?? baseCurrency)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2 text-right">
                              <div className="inline-flex items-center justify-end gap-1">
                                {payment.reference ? (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    title="Verify transaction on Jenga"
                                    aria-label={`Verify Jenga status for ${payment.reference}`}
                                    onClick={() => openJengaTab(payment.reference ?? '')}
                                  >
                                    <FileSearch className="h-4 w-4" />
                                  </Button>
                                ) : null}
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  title="Inspect journal posting"
                                  aria-label={`Inspect journal for payment ${payment.reference ?? payment.id}`}
                                  disabled={!entry}
                                  onClick={() => entry && setSelectedEntryId(entry.id)}
                                >
                                  <Eye className="h-4 w-4" />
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
                  page={paymentsPagination.page}
                  pageSize={paymentsPagination.pageSize}
                  totalItems={paymentsPagination.totalItems}
                  onPageChange={paymentsPagination.setPage}
                  onPageSizeChange={paymentsPagination.setPageSize}
                  itemLabel="payments"
                />
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
