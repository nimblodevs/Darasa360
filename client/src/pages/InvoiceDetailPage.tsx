import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Ban,
  Banknote,
  CheckCircle2,
  CreditCard,
  MoreHorizontal,
  Printer,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PendingApprovalGuardNotice } from '@/components/common/PendingApprovalBanner';
import { INVOICE_STATUS_TONE, StatusBadge } from '@/components/common/StatusBadge';
import { JournalEntryDetailPanel } from '@/components/finance/FinanceShared';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FloatingInput } from '@/components/ui/floating-input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  fetchAccounts,
  fetchClassrooms,
  fetchCostCentres,
  fetchEnrollments,
  fetchFeePayments,
  fetchFiscalPeriods,
  fetchGradeLevels,
  fetchInvoices,
  fetchJournalEntries,
  fetchJournalLines,
  fetchProfiles,
  fetchStudents,
  logAudit,
  recordPayment,
  setInvoiceStatus,
} from '@/lib/api';
import { buildInvoiceOriginMap, buildStudentClassMap } from '@/lib/fee-cycle';
import { extractFeePlansState } from '@/lib/fee-plans';
import {
  FEE_PAYMENT_METHOD_LABEL,
  formatCurrency,
  formatDate,
  formatDateTime,
  INVOICE_STATUS_LABEL,
  isPastDue,
  outstanding,
} from '@/lib/format';
import { buildInvoiceBreakdown } from '@/lib/invoice-breakdown';
import { fetchLibraryFinesForInvoice } from '@/lib/libraryApi';
import { getTenantApprovalGate } from '@/lib/school-approvals';
import { cn } from '@/lib/utils';
import type {
  Account,
  Classroom,
  CostCentre,
  Enrollment,
  FeePayment,
  FeePaymentMethod,
  FiscalPeriod,
  GradeLevel,
  Invoice,
  JournalEntry,
  JournalLine,
  LibraryFine,
  Profile,
  Student,
} from '@/types/types';

function balanceOf(invoice: Invoice): number {
  return outstanding(invoice.total_amount, invoice.paid_amount);
}

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const { tenant, branchName } = useWorkspace();

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [feePayments, setFeePayments] = useState<FeePayment[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [journalLines, setJournalLines] = useState<JournalLine[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [costCentres, setCostCentres] = useState<CostCentre[]>([]);
  const [fiscalPeriods, setFiscalPeriods] = useState<FiscalPeriod[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [linkedFines, setLinkedFines] = useState<LibraryFine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [onlinePayOpen, setOnlinePayOpen] = useState(false);
  const [recordPaymentOpen, setRecordPaymentOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<FeePaymentMethod>('MPESA');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentRequestId, setPaymentRequestId] = useState('');
  const [paying, setPaying] = useState(false);

  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  const { feePlans, feeBillingBatches } = useMemo(
    () => extractFeePlansState(tenant),
    [tenant]
  );
  const approvalGate = useMemo(() => getTenantApprovalGate(tenant), [tenant]);
  const paymentsBlocked = !approvalGate.canPerform('COLLECT_PAYMENTS');

  const load = useCallback(async () => {
    if (!id) {
      setInvoice(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [
        allInvoices,
        nextStudents,
        nextPayments,
        nextEnrollments,
        nextClassrooms,
        nextGrades,
        nextEntries,
        nextLines,
        nextAccounts,
        nextCostCentres,
        nextPeriods,
        nextProfiles,
      ] = await Promise.all([
        fetchInvoices(),
        fetchStudents(),
        fetchFeePayments(),
        fetchEnrollments(),
        fetchClassrooms(),
        fetchGradeLevels(),
        fetchJournalEntries(),
        fetchJournalLines(),
        fetchAccounts(),
        fetchCostCentres(),
        fetchFiscalPeriods(),
        fetchProfiles().catch(() => [] as Profile[]),
      ]);

      const matched =
        allInvoices.find((item) => item.id === id || item.invoice_number === id) ?? null;
      const fines = matched ? await fetchLibraryFinesForInvoice(matched.id) : [];

      setInvoice(matched);
      setStudents(nextStudents);
      setFeePayments(nextPayments);
      setEnrollments(nextEnrollments);
      setClassrooms(nextClassrooms);
      setGradeLevels(nextGrades);
      setJournalEntries(nextEntries);
      setJournalLines(nextLines);
      setAccounts(nextAccounts);
      setCostCentres(nextCostCentres);
      setFiscalPeriods(nextPeriods);
      setProfiles(nextProfiles);
      setLinkedFines(fines);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load invoice details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const student = useMemo(
    () => (invoice ? students.find((s) => s.id === invoice.student_id) ?? null : null),
    [invoice, students]
  );

  const studentClassMap = useMemo(
    () => buildStudentClassMap(enrollments, classrooms, gradeLevels),
    [enrollments, classrooms, gradeLevels]
  );
  const studentClassCtx = invoice ? studentClassMap.get(invoice.student_id) : undefined;

  const invoiceOriginMap = useMemo(
    () => buildInvoiceOriginMap(feePlans, feeBillingBatches),
    [feePlans, feeBillingBatches]
  );
  const origin = invoice ? invoiceOriginMap.get(invoice.id) : undefined;

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const entryMap = useMemo(() => new Map(journalEntries.map((e) => [e.id, e])), [journalEntries]);
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const costCentreMap = useMemo(() => new Map(costCentres.map((c) => [c.id, c])), [costCentres]);
  const periodMap = useMemo(() => new Map(fiscalPeriods.map((p) => [p.id, p])), [fiscalPeriods]);

  const receipts = useMemo(() => {
    if (!invoice) return [];
    return feePayments
      .filter((payment) => payment.invoice_id === invoice.id)
      .sort((a, b) => b.paid_at.localeCompare(a.paid_at));
  }, [feePayments, invoice]);

  const receiptsTotal = useMemo(
    () => receipts.reduce((sum, receipt) => sum + Number(receipt.amount ?? 0), 0),
    [receipts]
  );

  const invoiceJournalEntries = useMemo(() => {
    if (!invoice) return [];
    const receiptEntryIds = new Set(receipts.map((r) => r.journal_entry_id).filter(Boolean));
    return journalEntries
      .filter(
        (entry) =>
          (entry.source_type === 'FEE_INVOICE' && entry.source_id === invoice.id) ||
          receiptEntryIds.has(entry.id)
      )
      .sort((a, b) => b.posted_at.localeCompare(a.posted_at));
  }, [invoice, receipts, journalEntries]);

  const selectedEntry = selectedEntryId ? entryMap.get(selectedEntryId) ?? null : null;
  const selectedEntryLines = useMemo(
    () => (selectedEntryId ? journalLines.filter((line) => line.entry_id === selectedEntryId) : []),
    [selectedEntryId, journalLines]
  );

  const breakdown = useMemo(() => {
    if (!invoice) return { lines: [], itemizedTotal: 0 };
    return buildInvoiceBreakdown({
      invoice,
      origin,
      studentGradeId: studentClassCtx?.gradeLevel?.id,
      linkedFines,
      branchLabel: branchName(invoice.branch_id),
    });
  }, [invoice, origin, studentClassCtx, linkedFines, branchName]);

  if (loading) {
    return (
      <div className="space-y-5">
        <LoadingBlock label="Loading invoice" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-5">
        <Link
          to="/invoices"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to invoices
        </Link>
        <Card>
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm font-medium text-destructive">Could not load invoice</p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="space-y-5">
        <Link
          to="/invoices"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to invoices
        </Link>
        <EmptyState
          title="Invoice not found"
          description="This invoice may have been removed or belongs to another school scope."
          action={
            <Button asChild size="sm" variant="outline">
              <Link to="/invoices">Return to invoices</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const balance = balanceOf(invoice);
  const pastDue =
    invoice.status !== 'VOID' && balance > 0 && isPastDue(invoice.due_date);
  const canPay = invoice.status !== 'VOID' && invoice.status !== 'PAID' && balance > 0;
  const canMarkOverdue =
    (invoice.status === 'ISSUED' || invoice.status === 'PARTIALLY_PAID') &&
    isPastDue(invoice.due_date);
  const canVoid = invoice.status !== 'PAID' && invoice.status !== 'VOID';
  const pctPaid =
    Number(invoice.total_amount) > 0
      ? Math.min(
          100,
          Math.round((Number(invoice.paid_amount) / Number(invoice.total_amount)) * 100)
        )
      : 0;

  function openRecordPaymentForm() {
    if (!invoice) return;
    setPaymentAmount(String(balanceOf(invoice)));
    setPaymentMethod('MPESA');
    setPaymentReference('');
    setPaymentRequestId(crypto.randomUUID());
    setRecordPaymentOpen(true);
  }

  async function handlePaymentSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!invoice) return;
    if (paymentsBlocked) {
      toast.error(
        approvalGate.blockReason('COLLECT_PAYMENTS') ??
          'Collecting payments is disabled while school verification is pending.'
      );
      return;
    }

    const amount = Number(paymentAmount);
    const currentBalance = balanceOf(invoice);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a payment amount greater than zero.');
      return;
    }
    if (amount > currentBalance) {
      toast.error(
        `The amount exceeds the outstanding balance of ${formatCurrency(
          currentBalance,
          invoice.currency
        )}.`
      );
      return;
    }

    setPaying(true);
    try {
      const updated = await recordPayment(
        invoice.id,
        amount,
        paymentMethod,
        paymentReference.trim() || null,
        paymentRequestId || crypto.randomUUID()
      );
      const nextStatus = updated?.status ?? invoice.status;
      toast.success(`Payment recorded. Invoice is now ${INVOICE_STATUS_LABEL[nextStatus]}.`);
      setRecordPaymentOpen(false);
      setPaymentAmount('');
      setPaymentReference('');
      setPaymentRequestId('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to record the payment.');
    } finally {
      setPaying(false);
    }
  }

  async function handleMarkOverdue() {
    if (!invoice) return;
    setStatusBusy(true);
    try {
      await setInvoiceStatus(invoice.id, 'OVERDUE');
      await logAudit({
        action: 'UPDATE',
        entity_type: 'Invoice',
        entity_id: invoice.id,
        branch_id: invoice.branch_id,
        old_values: { status: invoice.status, paid_amount: Number(invoice.paid_amount ?? 0) },
        new_values: { status: 'OVERDUE', paid_amount: Number(invoice.paid_amount ?? 0) },
      });
      toast.success(`Invoice ${invoice.invoice_number} marked overdue.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update the invoice status.');
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleVoid() {
    if (!invoice) return;
    setVoiding(true);
    try {
      await setInvoiceStatus(invoice.id, 'VOID');
      await logAudit({
        action: 'UPDATE',
        entity_type: 'Invoice',
        entity_id: invoice.id,
        branch_id: invoice.branch_id,
        old_values: { status: invoice.status, paid_amount: Number(invoice.paid_amount ?? 0) },
        new_values: { status: 'VOID', paid_amount: Number(invoice.paid_amount ?? 0) },
      });
      toast.success(`Invoice ${invoice.invoice_number} voided.`);
      setVoidOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to void the invoice.');
    } finally {
      setVoiding(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Header */}
      <div className="space-y-3 border-b border-border pb-5">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-xs text-muted-foreground print:hidden"
        >
          <Link to="/invoices" className="font-medium hover:text-foreground hover:underline">
            Invoices
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-mono text-foreground">{invoice.invoice_number}</span>
        </nav>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="text-xs text-muted-foreground">
              <span>{branchName(invoice.branch_id)}</span>
              {origin ? (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>{origin.batch.academic_term_name}</span>
                  {origin.plan ? (
                    <>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>{origin.plan.name}</span>
                    </>
                  ) : null}
                </>
              ) : null}
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>Created {formatDate(invoice.created_at)}</span>
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-mono text-2xl font-bold tracking-tight text-foreground md:text-[28px]">
                {invoice.invoice_number}
              </h1>
              <StatusBadge
                label={INVOICE_STATUS_LABEL[invoice.status]}
                tone={INVOICE_STATUS_TONE[invoice.status]}
              />
            </div>

            <p className="text-sm text-muted-foreground">
              <span>
                Student:{' '}
                <span className="font-medium text-foreground">
                  {student ? `${student.first_name} ${student.last_name}` : 'Unknown student'}
                </span>
              </span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className={cn('tabular-nums', pastDue && 'font-medium text-cinnabar')}>
                Due {formatDate(invoice.due_date)}
                {pastDue ? ' (Past due)' : ''}
              </span>
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 print:hidden">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="whitespace-nowrap shrink-0"
              onClick={() => window.print()}
            >
              <Printer className="h-4 w-4" />
              Print
            </Button>

            {canPay ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  disabled={paymentsBlocked}
                  onClick={() => setOnlinePayOpen(true)}
                >
                  <CreditCard className="h-4 w-4 text-forest" />
                  Pay online
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={paymentsBlocked}
                  onClick={openRecordPaymentForm}
                  className="whitespace-nowrap shrink-0 bg-forest text-on-forest hover:bg-forest-dark"
                >
                  <Banknote className="h-4 w-4" />
                  Record payment
                </Button>
              </>
            ) : null}

            {canMarkOverdue || canVoid ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 shrink-0"
                    aria-label="More invoice actions"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {canMarkOverdue ? (
                    <DropdownMenuItem
                      disabled={statusBusy}
                      onClick={() => void handleMarkOverdue()}
                    >
                      <AlertTriangle className="mr-2 h-3.5 w-3.5" />
                      Mark overdue
                    </DropdownMenuItem>
                  ) : null}
                  {canVoid ? (
                    <DropdownMenuItem
                      onClick={() => setVoidOpen(true)}
                      className="text-destructive focus:text-destructive"
                    >
                      <Ban className="mr-2 h-3.5 w-3.5" />
                      Void invoice
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>
      </div>

      <PendingApprovalGuardNotice action="COLLECT_PAYMENTS" />

      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Total billed</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            {formatCurrency(invoice.total_amount, invoice.currency)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {breakdown.lines.length}{' '}
            {breakdown.lines.length === 1 ? 'charge line' : 'charge lines'}
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Receipts paid</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-forest">
            {formatCurrency(invoice.paid_amount, invoice.currency)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {receipts.length} {receipts.length === 1 ? 'receipt' : 'receipts'} recorded
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Outstanding balance</p>
          <p
            className={cn(
              'mt-1.5 text-2xl font-bold tabular-nums',
              pastDue ? 'text-cinnabar' : 'text-foreground'
            )}
          >
            {formatCurrency(balance, invoice.currency)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {invoice.status === 'VOID'
              ? 'Invoice voided'
              : balance <= 0
                ? 'Settled in full'
                : `Due ${formatDate(invoice.due_date)}`}
          </p>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">Settlement</p>
            <span className="font-mono text-xs font-semibold tabular-nums text-forest">
              {pctPaid}%
            </span>
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            {INVOICE_STATUS_LABEL[invoice.status]}
          </p>
          <Progress value={pctPaid} className="mt-2 h-1.5" />
        </div>
      </div>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Invoice Breakdown */}
          <Card>
            <CardHeader className="border-b border-border bg-page/40 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold">Invoice breakdown</CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {origin?.plan
                      ? `${origin.batch.academic_term_name} charges from ${origin.plan.name}`
                      : 'Itemized fees and charges applied to this invoice.'}
                  </p>
                </div>
                <span className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
                  {invoice.currency}
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-page/50 text-left text-xs font-medium text-muted-foreground">
                      <th className="px-4 py-3">Item</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Details</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {breakdown.lines.map((line) => (
                      <tr key={line.id} className="transition-colors hover:bg-muted/30">
                        <td className="px-4 py-3 font-medium text-foreground">{line.label}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                          {line.category}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{line.detail}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-foreground">
                          {formatCurrency(line.amount, invoice.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border bg-page/30 text-sm">
                      <td colSpan={3} className="px-4 py-2.5 text-right text-muted-foreground">
                        Total billed
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums text-foreground">
                        {formatCurrency(invoice.total_amount, invoice.currency)}
                      </td>
                    </tr>
                    <tr className="border-t border-border/60 bg-page/30 text-sm">
                      <td colSpan={3} className="px-4 py-2.5 text-right text-muted-foreground">
                        Less receipts paid
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-medium tabular-nums text-forest">
                        − {formatCurrency(invoice.paid_amount, invoice.currency)}
                      </td>
                    </tr>
                    <tr className="border-t border-border bg-page/60 text-sm font-semibold">
                      <td colSpan={3} className="px-4 py-3 text-right text-foreground">
                        Outstanding balance
                      </td>
                      <td
                        className={cn(
                          'whitespace-nowrap px-4 py-3 text-right tabular-nums',
                          pastDue ? 'text-cinnabar' : 'text-foreground'
                        )}
                      >
                        {formatCurrency(balance, invoice.currency)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Inline Record Payment Form */}
          {recordPaymentOpen && canPay ? (
            <Card role="region" aria-label="Record payment" className="border-forest/30">
              <CardHeader className="border-b border-border bg-page/40 py-4">
                <CardTitle className="text-base font-semibold">Record payment receipt</CardTitle>
              </CardHeader>
              <CardContent className="p-5">
                <form
                  onSubmit={handlePaymentSubmit}
                  className="grid grid-cols-1 gap-5 md:grid-cols-12"
                >
                  <div className="space-y-4 md:col-span-7">
                    <div className="space-y-1.5">
                      <Label htmlFor="detail-payment-method">Payment method</Label>
                      <Select
                        value={paymentMethod}
                        onValueChange={(value) => {
                          if (value === 'CASH' || value === 'BANK' || value === 'MPESA') {
                            setPaymentMethod(value);
                          }
                        }}
                      >
                        <SelectTrigger id="detail-payment-method">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="MPESA">M-Pesa</SelectItem>
                          <SelectItem value="BANK">Bank</SelectItem>
                          <SelectItem value="CASH">Cash</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <FloatingInput
                      id="detail-payment-reference"
                      label="Receipt / transaction reference (optional)"
                      value={paymentReference}
                      onChange={(event) => setPaymentReference(event.target.value)}
                      maxLength={120}
                    />

                    <div className="space-y-1.5">
                      <FloatingInput
                        id="detail-payment-amount"
                        label="Amount"
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={paymentAmount}
                        onChange={(event) => setPaymentAmount(event.target.value)}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>Max {formatCurrency(balance, invoice.currency)}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPaymentAmount(String(Math.round(balance * 0.5)))}
                            className="rounded border border-border px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-soft"
                          >
                            50%
                          </button>
                          <button
                            type="button"
                            onClick={() => setPaymentAmount(String(balance))}
                            className="rounded border border-border px-2 py-0.5 text-[11px] font-medium text-forest hover:bg-mint-soft"
                          >
                            Full balance
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setRecordPaymentOpen(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={paying}
                        className="bg-forest text-on-forest hover:bg-forest-dark"
                      >
                        {paying ? 'Recording…' : 'Confirm payment'}
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-lg border border-border bg-page/60 p-4 text-sm md:col-span-5">
                    <p className="text-xs font-semibold text-muted-foreground">
                      Settlement preview
                    </p>
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-muted-foreground">Invoice total</span>
                      <span className="font-medium tabular-nums text-foreground">
                        {formatCurrency(invoice.total_amount, invoice.currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">Already paid</span>
                      <span className="font-medium tabular-nums text-foreground">
                        {formatCurrency(invoice.paid_amount, invoice.currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-border pt-2 font-semibold">
                      <span className="text-muted-foreground">Outstanding balance</span>
                      <span className="tabular-nums text-forest">
                        {formatCurrency(balance, invoice.currency)}
                      </span>
                    </div>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {/* Payment Receipts */}
          <Card>
            <CardHeader className="border-b border-border bg-page/40 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold">
                    Payment receipts ({receipts.length})
                  </CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Receipts and settlements recorded against {invoice.invoice_number}.
                  </p>
                </div>
                {receipts.length > 0 ? (
                  <Link
                    to={`/finance/payments?search=${encodeURIComponent(invoice.invoice_number)}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-forest hover:underline print:hidden"
                  >
                    Open in Fee payments
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {receipts.length === 0 ? (
                <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
                  <p className="text-sm text-muted-foreground">
                    No receipts have been recorded against this invoice yet.
                  </p>
                  {canPay ? (
                    <div className="flex flex-wrap justify-center gap-2 print:hidden">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={paymentsBlocked}
                        onClick={() => setOnlinePayOpen(true)}
                      >
                        <CreditCard className="h-4 w-4 text-forest" />
                        Pay online
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={paymentsBlocked}
                        onClick={openRecordPaymentForm}
                        className="bg-forest text-on-forest hover:bg-forest-dark"
                      >
                        <Banknote className="h-4 w-4" />
                        Record payment
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-page/50 text-left text-xs font-medium text-muted-foreground">
                        <th className="px-4 py-3">Date &amp; time</th>
                        <th className="px-4 py-3">Method</th>
                        <th className="px-4 py-3">Reference</th>
                        <th className="px-4 py-3">Received by</th>
                        <th className="px-4 py-3">Journal</th>
                        <th className="px-4 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {receipts.map((receipt) => {
                        const receiver = receipt.received_by
                          ? profileMap.get(receipt.received_by)
                          : undefined;
                        const entry = receipt.journal_entry_id
                          ? entryMap.get(receipt.journal_entry_id)
                          : undefined;
                        return (
                          <tr key={receipt.id} className="transition-colors hover:bg-muted/30">
                            <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted-foreground">
                              {formatDateTime(receipt.paid_at)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                              {FEE_PAYMENT_METHOD_LABEL[receipt.method]}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">
                              {receipt.reference || '—'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                              {receiver ? `${receiver.first_name} ${receiver.last_name}` : '—'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              {entry ? (
                                <button
                                  type="button"
                                  onClick={() => setSelectedEntryId(entry.id)}
                                  className="font-mono text-xs font-medium text-forest hover:underline"
                                >
                                  {entry.entry_no}
                                </button>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                              {formatCurrency(receipt.amount, invoice.currency)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-border bg-page/60 text-sm font-semibold">
                        <td colSpan={5} className="px-4 py-3 text-right text-foreground">
                          Total receipts recorded
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-forest">
                          {formatCurrency(receiptsTotal, invoice.currency)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Inline Journal Entry Inspector */}
          {selectedEntry ? (
            <JournalEntryDetailPanel
              entry={selectedEntry}
              lines={selectedEntryLines}
              accountMap={accountMap}
              costCentreMap={costCentreMap}
              periodMap={periodMap}
              branchName={branchName}
              currency={invoice.currency}
              reversalEntry={
                selectedEntry.reversed_by_entry_id
                  ? entryMap.get(selectedEntry.reversed_by_entry_id) ?? null
                  : null
              }
              onClose={() => setSelectedEntryId(null)}
            />
          ) : null}
        </div>

        {/* Right Sidebar Metadata & Settlement */}
        <div className="space-y-6 lg:col-span-4">
          <Card>
            <CardHeader className="border-b border-border bg-page/40 py-4">
              <CardTitle className="text-base font-semibold">Student &amp; billing details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 p-5 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Student</p>
                {student ? (
                  <Link
                    to={`/students/${student.id}`}
                    className="mt-0.5 inline-block font-semibold text-foreground hover:text-forest hover:underline"
                  >
                    {student.first_name} {student.last_name}
                  </Link>
                ) : (
                  <p className="mt-0.5 font-medium text-foreground">Unknown student</p>
                )}
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {student?.admission_number ?? '—'}
                  {studentClassCtx?.classroom ? ` · ${studentClassCtx.classroom.name}` : ''}
                  {studentClassCtx?.gradeLevel ? ` · ${studentClassCtx.gradeLevel.name}` : ''}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
                <div>
                  <p className="text-xs text-muted-foreground">Branch</p>
                  <p className="mt-0.5 font-medium text-foreground">
                    {branchName(invoice.branch_id)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Currency</p>
                  <p className="mt-0.5 font-mono font-medium text-foreground">
                    {invoice.currency}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Issued / Created</p>
                  <p className="mt-0.5 tabular-nums text-foreground">
                    {formatDate(invoice.issued_at ?? invoice.created_at)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Due date</p>
                  <p
                    className={cn(
                      'mt-0.5 tabular-nums',
                      pastDue ? 'font-medium text-cinnabar' : 'text-foreground'
                    )}
                  >
                    {formatDate(invoice.due_date)}
                  </p>
                </div>
              </div>

              {origin ? (
                <div className="border-t border-border pt-3">
                  <p className="text-xs text-muted-foreground">Fee plan &amp; term</p>
                  <p className="mt-0.5 font-medium text-foreground">
                    {origin.batch.academic_term_name}
                    {origin.plan ? ` · ${origin.plan.name}` : ''}
                  </p>
                  <Link
                    to="/finance/fees"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-forest hover:underline print:hidden"
                  >
                    View fee plans
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </div>
              ) : null}

              {invoiceJournalEntries.length > 0 ? (
                <div className="border-t border-border pt-3">
                  <p className="text-xs text-muted-foreground">Linked journal entries</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {invoiceJournalEntries.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => setSelectedEntryId(entry.id)}
                        className={cn(
                          'rounded border px-2 py-0.5 font-mono text-xs transition-colors',
                          selectedEntryId === entry.id
                            ? 'border-forest bg-mint-soft font-semibold text-forest'
                            : 'border-border text-foreground hover:bg-soft'
                        )}
                      >
                        {entry.entry_no}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card className="print:hidden">
            <CardHeader className="border-b border-border bg-page/40 py-4">
              <CardTitle className="text-base font-semibold">Settlement summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Invoice total</span>
                <span className="font-medium tabular-nums text-foreground">
                  {formatCurrency(invoice.total_amount, invoice.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Paid to date</span>
                <span className="font-medium tabular-nums text-forest">
                  {formatCurrency(invoice.paid_amount, invoice.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-3 font-semibold">
                <span className="text-foreground">Balance due</span>
                <span className={cn('tabular-nums', pastDue ? 'text-cinnabar' : 'text-foreground')}>
                  {formatCurrency(balance, invoice.currency)}
                </span>
              </div>

              {invoice.status === 'PAID' ? (
                <div className="flex items-center gap-2 rounded-lg border border-border bg-mint-soft/40 px-3 py-2.5 text-xs font-medium text-forest">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  This invoice is settled in full.
                </div>
              ) : canPay ? (
                <div className="flex flex-col gap-2 pt-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={paymentsBlocked}
                    onClick={() => setOnlinePayOpen(true)}
                    className="w-full justify-center bg-forest text-on-forest hover:bg-forest-dark"
                  >
                    <CreditCard className="h-4 w-4" />
                    Pay online
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={paymentsBlocked}
                    onClick={openRecordPaymentForm}
                    className="w-full justify-center"
                  >
                    <Banknote className="h-4 w-4" />
                    Record manual payment
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      {voidOpen ? (
        <ConfirmationDialog
          title="Void this invoice?"
          description={`Invoice ${invoice.invoice_number} will be marked void and excluded from billing totals. This action is recorded in the audit trail.`}
          confirmLabel={voiding ? 'Voiding…' : 'Void invoice'}
          isPending={voiding}
          isDestructive
          onConfirm={() => void handleVoid()}
          onCancel={() => setVoidOpen(false)}
        />
      ) : null}

      {onlinePayOpen && tenant ? (
        <StripeCheckoutDialog
          open={onlinePayOpen}
          onOpenChange={setOnlinePayOpen}
          tenantId={tenant.id}
          purpose="INVOICE"
          invoiceId={invoice.id}
          amountCents={Math.round(balance * 100)}
          email={profile?.email ?? undefined}
          title={`Pay ${invoice.invoice_number}`}
          description={`Settle outstanding tuition balance for ${
            student ? `${student.first_name} ${student.last_name}` : 'student'
          } via Link or card.`}
          onSuccess={() => {
            void load();
          }}
        />
      ) : null}
    </div>
  );
}
