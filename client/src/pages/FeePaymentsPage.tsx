import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Building2, CreditCard, Eye, FileSearch, Receipt, Search, Smartphone, Wallet } from 'lucide-react';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { ExportButton } from '@/components/common/ExportButton';
import { PageHeader } from '@/components/common/PageHeader';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import {
  FinanceAccessDenied,
  FinanceErrorCard,
  FinanceSummaryCard,
  JournalEntryDetailDialog,
} from '@/components/finance/FinanceShared';
import { JengaTransactionQueryDialog } from '@/components/payments/JengaTransactionQueryDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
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
} from '@/lib/api';
import type { ExportColumn } from '@/lib/export';
import { FEE_PAYMENT_METHOD_LABEL, formatCurrency, formatDateTime } from '@/lib/format';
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

const METHOD_OPTIONS: FeePaymentMethod[] = ['CASH', 'BANK', 'MPESA', 'STRIPE', 'UNSPECIFIED'];

export default function FeePaymentsPage() {
  const { tenant, can, currentBranchId, scopedBranches, branchName } = useWorkspace();
  const hasAccess = can('finance');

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

  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | FeePaymentMethod>('all');
  const [branchOverride, setBranchOverride] = useState<{ scope: string; value: string } | null>(null);
  const branchFilter = branchOverride?.scope === currentBranchId ? branchOverride.value : currentBranchId;
  const setBranchFilter = (value: string) => setBranchOverride({ scope: currentBranchId, value });
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [jengaDialogOpen, setJengaDialogOpen] = useState(false);
  const [jengaLookupRef, setJengaLookupRef] = useState('');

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

  const filteredPayments = useMemo(() => {
    const term = search.trim().toLowerCase();
    return scopedPayments.filter((payment) => {
      if (branchFilter !== ALL_BRANCHES && payment.branch_id !== branchFilter) return false;
      if (methodFilter !== 'all' && payment.method !== methodFilter) return false;
      if (!term) return true;
      const invoice = invoiceMap.get(payment.invoice_id);
      const student = invoice ? studentMap.get(invoice.student_id) : undefined;
      const entry = entryMap.get(payment.journal_entry_id);
      const haystack = [
        payment.reference ?? '',
        invoice?.invoice_number ?? '',
        student?.first_name ?? '',
        student?.last_name ?? '',
        student?.admission_number ?? '',
        entry?.entry_no ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [scopedPayments, branchFilter, methodFilter, search, invoiceMap, studentMap, entryMap]);

  const paymentsPagination = usePagination(filteredPayments);

  const totals = useMemo(() => {
    const sumByMethod = (method: FeePaymentMethod) =>
      scopedPayments
        .filter((item) => item.method === method)
        .reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
    return {
      total: scopedPayments.reduce((sum, item) => sum + Number(item.amount ?? 0), 0),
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

  if (!hasAccess) {
    return <FinanceAccessDenied title="Fee payments" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Fee payments"
        description={`Immutable receipt register and journal postings for ${branchName(
          currentBranchId === ALL_BRANCHES ? null : currentBranchId
        )}.`}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setJengaLookupRef('');
                setJengaDialogOpen(true);
              }}
            >
              <FileSearch className="h-4 w-4" />
              Query Jenga
            </Button>
            <ExportButton
              filename="fee-payments"
              sheetName="Fee payments"
              columns={exportColumns}
              rows={filteredPayments}
              disabled={loading}
            />
            <Button variant="outline" size="sm" asChild>
              <Link to="/invoices">
                <Receipt className="h-4 w-4" />
                Go to invoices
              </Link>
            </Button>
          </>
        }
      />

      {loading ? (
        <LoadingBlock label="Loading fee payments" />
      ) : error ? (
        <FinanceErrorCard
          title="Could not load fee payments"
          error={error}
          onRetry={() => void load()}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <FinanceSummaryCard
              label="Total collected"
              value={formatCurrency(totals.total, baseCurrency)}
              hint={`${scopedPayments.length} recorded ${scopedPayments.length === 1 ? 'receipt' : 'receipts'}`}
              icon={Wallet}
            />
            <FinanceSummaryCard
              label="Cash receipts"
              value={formatCurrency(totals.cash, baseCurrency)}
              hint="Cleared to Cash on Hand"
              icon={Banknote}
            />
            <FinanceSummaryCard
              label="Bank transfers"
              value={formatCurrency(totals.bank, baseCurrency)}
              hint="Cleared to Bank Clearing"
              icon={Building2}
            />
            <FinanceSummaryCard
              label="M-Pesa receipts"
              value={formatCurrency(totals.mpesa, baseCurrency)}
              hint="Cleared to M-Pesa Clearing"
              icon={Smartphone}
            />
            <FinanceSummaryCard
              label="Stripe & Link"
              value={formatCurrency(totals.stripe, baseCurrency)}
              hint="Cleared to Stripe Clearing"
              icon={CreditCard}
            />
          </div>

          <Card>
            <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    paymentsPagination.setPage(1);
                  }}
                  placeholder="Search reference, invoice no., journal no. or student"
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
                <SelectTrigger className="h-9 w-full px-3 md:w-44" aria-label="Filter by payment method">
                  <SelectValue placeholder="All methods" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All methods</SelectItem>
                  {METHOD_OPTIONS.map((method) => (
                    <SelectItem key={method} value={method}>
                      {FEE_PAYMENT_METHOD_LABEL[method]}
                    </SelectItem>
                  ))}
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
            </CardContent>
          </Card>

          {filteredPayments.length === 0 ? (
            <EmptyState
              title="No fee payments match these filters"
              description="Record a payment from an issued invoice, or clear the search and branch filters."
              action={
                <Button size="sm" variant="outline" asChild>
                  <Link to="/invoices">Open invoices</Link>
                </Button>
              }
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <div className="w-full max-w-full overflow-x-auto bg-card">
                  <table className="w-full min-w-max text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Paid at</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Invoice &amp; student</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Branch</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Method</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Reference</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Journal</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Amount</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Inspect</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paymentsPagination.pageItems.map((payment) => {
                        const invoice = invoiceMap.get(payment.invoice_id);
                        const student = invoice ? studentMap.get(invoice.student_id) : undefined;
                        const entry = entryMap.get(payment.journal_entry_id);
                        return (
                          <tr
                            key={payment.id}
                            className="border-b border-border/60 transition-colors last:border-0 hover:bg-muted/50"
                          >
                            <td className="tabular whitespace-nowrap px-4 py-3 text-muted-foreground">
                              {formatDateTime(payment.paid_at)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="font-medium text-foreground">
                                {invoice?.invoice_number ?? 'Unknown invoice'}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {student
                                  ? `${student.first_name} ${student.last_name} · ${student.admission_number}`
                                  : 'Unknown student'}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                              {branchName(payment.branch_id)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-foreground">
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
                                  className="font-mono text-xs font-medium text-primary underline-offset-4 hover:underline"
                                >
                                  {entry.entry_no}
                                </button>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                            <td className="tabular whitespace-nowrap px-4 py-3 text-right font-medium text-foreground">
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
                                    onClick={() => {
                                      setJengaLookupRef(payment.reference ?? '');
                                      setJengaDialogOpen(true);
                                    }}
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

      <JournalEntryDetailDialog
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

      <JengaTransactionQueryDialog
        open={jengaDialogOpen}
        onOpenChange={setJengaDialogOpen}
        tenantId={tenant?.id ?? payments[0]?.tenant_id ?? ''}
        initialReference={jengaLookupRef}
        onRecovered={() => void load()}
      />
    </div>
  );
}
