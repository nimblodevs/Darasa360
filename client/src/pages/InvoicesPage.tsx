import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Ban,
  Banknote,
  CreditCard,
  Eye,
  MessageSquareText,
  Plus,
  Receipt,
  Search,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { ExportButton } from '@/components/common/ExportButton';
import type { ExportColumn } from '@/lib/export';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge, INVOICE_STATUS_TONE } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FloatingInput } from '@/components/ui/floating-input';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/ui/date-picker';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import {
  createInvoice,
  fetchInvoices,
  fetchStudents,
  logAudit,
  nextInvoiceNumber,
  recordPayment,
  setInvoiceStatus,
} from '@/lib/api';
import {
  formatCurrency,
  formatDate,
  INVOICE_STATUS_LABEL,
  isPastDue,
  outstanding,
} from '@/lib/format';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import { useAuth } from '@/contexts/AuthContext';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import type { FeePaymentMethod, Invoice, InvoiceStatus, Student } from '@/types/types';

const STATUS_OPTIONS: InvoiceStatus[] = [
  'DRAFT',
  'ISSUED',
  'PARTIALLY_PAID',
  'PAID',
  'OVERDUE',
  'VOID',
];

interface InvoiceFormState {
  branch_id: string;
  student_id: string;
  total_amount: string;
  currency: string;
  due_date: string;
  status: 'DRAFT' | 'ISSUED';
}

function isoDateOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function blankForm(branchId: string, currency: string): InvoiceFormState {
  return {
    branch_id: branchId,
    student_id: '',
    total_amount: '',
    currency,
    due_date: isoDateOffset(30),
    status: 'DRAFT',
  };
}

function balanceOf(invoice: Invoice): number {
  return outstanding(invoice.total_amount, invoice.paid_amount);
}

function isUnsettledPastDue(invoice: Invoice): boolean {
  return invoice.status !== 'VOID' && balanceOf(invoice) > 0 && isPastDue(invoice.due_date);
}

function SummaryCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
}) {
  return (
    <Card className="paper-surface h-full">
      <CardContent className="flex h-full items-start justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-semibold leading-none text-foreground">{value}</p>
          <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
        </div>
        <Icon className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.5} />
      </CardContent>
    </Card>
  );
}

export default function InvoicesPage() {
  const { profile } = useAuth();
  const { tenant, currentBranchId, scopedBranches, branchName } = useWorkspace();

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [branchFilter, setBranchFilter] = useState<string>(currentBranchId);
  const [pastDueOnly, setPastDueOnly] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<InvoiceFormState>(blankForm('', 'KES'));
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [numberLoading, setNumberLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [paymentTarget, setPaymentTarget] = useState<Invoice | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<FeePaymentMethod>('CASH');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentRequestId, setPaymentRequestId] = useState('');
  const [paying, setPaying] = useState(false);

  const [voidTarget, setVoidTarget] = useState<Invoice | null>(null);
  const [voiding, setVoiding] = useState(false);

  const [detailTarget, setDetailTarget] = useState<Invoice | null>(null);
  const [onlinePayTarget, setOnlinePayTarget] = useState<Invoice | null>(null);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextInvoices, nextStudents] = await Promise.all([fetchInvoices(), fetchStudents()]);
      setInvoices(nextInvoices);
      setStudents(nextStudents);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load invoice records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setBranchFilter(currentBranchId);
  }, [currentBranchId]);

  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  const scopedInvoices = useMemo(
    () => invoices.filter((invoice) => inScope(invoice.branch_id, currentBranchId)),
    [invoices, currentBranchId]
  );

  const displayCurrency = useMemo(() => {
    if (currentBranchId !== ALL_BRANCHES) {
      return scopedBranches.find((b) => b.id === currentBranchId)?.currency ?? 'KES';
    }
    return scopedBranches[0]?.currency ?? 'KES';
  }, [currentBranchId, scopedBranches]);

  const totals = useMemo(() => {
    const live = scopedInvoices.filter((invoice) => invoice.status !== 'VOID');
    return {
      billed: live.reduce((sum, invoice) => sum + Number(invoice.total_amount ?? 0), 0),
      collected: live.reduce((sum, invoice) => sum + Number(invoice.paid_amount ?? 0), 0),
      balance: live.reduce((sum, invoice) => sum + balanceOf(invoice), 0),
      overdue: scopedInvoices
        .filter(isUnsettledPastDue)
        .reduce((sum, invoice) => sum + balanceOf(invoice), 0),
    };
  }, [scopedInvoices]);

  const filteredInvoices = useMemo(() => {
    const term = search.trim().toLowerCase();
    return scopedInvoices.filter((invoice) => {
      if (branchFilter !== ALL_BRANCHES && invoice.branch_id !== branchFilter) return false;
      if (statusFilter !== 'all' && invoice.status !== statusFilter) return false;
      if (pastDueOnly && !isUnsettledPastDue(invoice)) return false;
      if (!term) return true;
      const student = studentMap.get(invoice.student_id);
      const haystack = [
        invoice.invoice_number,
        student?.first_name ?? '',
        student?.last_name ?? '',
        student?.admission_number ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [scopedInvoices, branchFilter, statusFilter, pastDueOnly, search, studentMap]);

  const invoicesPagination = usePagination(filteredInvoices);

  const exportColumns = useMemo<ExportColumn<Invoice>[]>(
    () => [
      { header: 'Invoice number', value: (invoice) => invoice.invoice_number, width: 18 },
      {
        header: 'Student',
        value: (invoice) => {
          const student = studentMap.get(invoice.student_id);
          return student ? `${student.first_name} ${student.last_name}` : '';
        },
        width: 26,
      },
      {
        header: 'Admission number',
        value: (invoice) => studentMap.get(invoice.student_id)?.admission_number ?? '',
        width: 18,
      },
      { header: 'Branch', value: (invoice) => branchName(invoice.branch_id), width: 26 },
      { header: 'Currency', value: (invoice) => invoice.currency, width: 10 },
      { header: 'Total', value: (invoice) => Number(invoice.total_amount ?? 0), width: 14 },
      { header: 'Paid', value: (invoice) => Number(invoice.paid_amount ?? 0), width: 14 },
      {
        header: 'Balance',
        value: (invoice) => Number(invoice.total_amount ?? 0) - Number(invoice.paid_amount ?? 0),
        width: 14,
      },
      { header: 'Due date', value: (invoice) => formatDate(invoice.due_date), width: 14 },
      { header: 'Status', value: (invoice) => INVOICE_STATUS_LABEL[invoice.status], width: 16 },
    ],
    [studentMap, branchName]
  );

  const defaultBranchId =
    branchFilter !== ALL_BRANCHES ? branchFilter : scopedBranches[0]?.id ?? '';

  const defaultCurrency =
    scopedBranches.find((b) => b.id === defaultBranchId)?.currency ?? displayCurrency;

  const livePaymentTarget = paymentTarget
    ? invoices.find((invoice) => invoice.id === paymentTarget.id) ?? paymentTarget
    : null;

  const liveDetailTarget = detailTarget
    ? invoices.find((invoice) => invoice.id === detailTarget.id) ?? detailTarget
    : null;

  async function openCreate() {
    setForm(blankForm(defaultBranchId, defaultCurrency));
    setInvoiceNumber('');
    setFormOpen(true);
    setNumberLoading(true);
    try {
      const number = await nextInvoiceNumber();
      setInvoiceNumber(number);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to generate an invoice number.');
    } finally {
      setNumberLoading(false);
    }
  }

  function handleBranchChange(branchId: string) {
    const branch = scopedBranches.find((b) => b.id === branchId);
    setForm((prev) => ({
      ...prev,
      branch_id: branchId,
      student_id: '',
      currency: branch?.currency ?? prev.currency,
    }));
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenant) {
      toast.error('Workspace is not ready yet. Please try again.');
      return;
    }
    const amount = Number(form.total_amount);
    if (!form.branch_id || !form.student_id) {
      toast.error('Select a branch and a student for this invoice.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a total amount greater than zero.');
      return;
    }
    if (!form.due_date) {
      toast.error('A due date is required.');
      return;
    }
    if (!invoiceNumber) {
      toast.error('The invoice number is still being generated. Please try again.');
      return;
    }

    const id = crypto.randomUUID();
    const payload = {
      id,
      tenant_id: tenant.id,
      branch_id: form.branch_id,
      student_id: form.student_id,
      invoice_number: invoiceNumber,
      currency: form.currency.trim().toUpperCase() || 'KES',
      total_amount: amount,
      paid_amount: 0,
      status: form.status,
      due_date: form.due_date,
    };

    setSaving(true);
    try {
      await createInvoice(payload);
      await logAudit({
        action: 'CREATE',
        entity_type: 'Invoice',
        entity_id: id,
        branch_id: form.branch_id,
        new_values: {
          invoice_number: payload.invoice_number,
          status: payload.status,
          total_amount: payload.total_amount,
          paid_amount: payload.paid_amount,
          currency: payload.currency,
          due_date: payload.due_date,
        },
      });
      toast.success(`Invoice ${payload.invoice_number} created.`);
      setFormOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create the invoice.');
    } finally {
      setSaving(false);
    }
  }

  function openPayment(invoice: Invoice) {
    setPaymentTarget(invoice);
    setPaymentAmount('');
    setPaymentMethod('CASH');
    setPaymentReference('');
    setPaymentRequestId(crypto.randomUUID());
  }

  async function handlePayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!livePaymentTarget) return;
    const amount = Number(paymentAmount);
    const balance = balanceOf(livePaymentTarget);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a payment amount greater than zero.');
      return;
    }
    if (amount > balance) {
      toast.error(
        `The amount exceeds the outstanding balance of ${formatCurrency(
          balance,
          livePaymentTarget.currency
        )}.`
      );
      return;
    }

    setPaying(true);
    try {
      const updated = await recordPayment(
        livePaymentTarget.id,
        amount,
        paymentMethod,
        paymentReference.trim() || null,
        paymentRequestId
      );
      const nextStatus = updated?.status ?? livePaymentTarget.status;
      toast.success(`Payment recorded. Invoice is now ${INVOICE_STATUS_LABEL[nextStatus]}.`);
      setPaymentTarget(null);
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

  async function handleMarkOverdue(invoice: Invoice) {
    setStatusBusyId(invoice.id);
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
      setStatusBusyId(null);
    }
  }

  async function handleVoid() {
    if (!voidTarget) return;
    setVoiding(true);
    try {
      await setInvoiceStatus(voidTarget.id, 'VOID');
      await logAudit({
        action: 'UPDATE',
        entity_type: 'Invoice',
        entity_id: voidTarget.id,
        branch_id: voidTarget.branch_id,
        old_values: { status: voidTarget.status, paid_amount: Number(voidTarget.paid_amount ?? 0) },
        new_values: { status: 'VOID', paid_amount: Number(voidTarget.paid_amount ?? 0) },
      });
      toast.success(`Invoice ${voidTarget.invoice_number} voided.`);
      setVoidTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to void the invoice.');
    } finally {
      setVoiding(false);
    }
  }

  const detailProgress =
    liveDetailTarget && Number(liveDetailTarget.total_amount) > 0
      ? Math.min(
          100,
          Math.round(
            (Number(liveDetailTarget.paid_amount) / Number(liveDetailTarget.total_amount)) * 100
          )
        )
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Invoices"
        description={`Tuition billing, settlement and arrears for ${branchName(
          currentBranchId === ALL_BRANCHES ? null : currentBranchId
        )}.`}
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link to="/communications/sms?audience=OVERDUE_FEES">
                <MessageSquareText className="h-4 w-4" />
                Fee Reminder SMS
              </Link>
            </Button>
            <ExportButton
              filename="invoices"
              sheetName="Invoices"
              columns={exportColumns}
              rows={filteredInvoices}
              disabled={loading}
            />
            <Button size="sm" onClick={() => void openCreate()}>
              <Plus className="h-4 w-4" />
              New invoice
            </Button>
          </>
        }
      />

      {loading ? (
        <LoadingBlock label="Loading invoices" />
      ) : error ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm font-medium text-destructive">Could not load invoices</p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <SummaryCard
              label="Total billed"
              value={formatCurrency(totals.billed, displayCurrency)}
              hint="Issued value in scope"
              icon={Receipt}
            />
            <SummaryCard
              label="Total collected"
              value={formatCurrency(totals.collected, displayCurrency)}
              hint="Payments received to date"
              icon={Banknote}
            />
            <SummaryCard
              label="Outstanding"
              value={formatCurrency(totals.balance, displayCurrency)}
              hint="Unsettled across all invoices"
              icon={Wallet}
            />
            <SummaryCard
              label="Overdue balance"
              value={formatCurrency(totals.overdue, displayCurrency)}
              hint="Past due and still unpaid"
              icon={AlertTriangle}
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
                    invoicesPagination.setPage(1);
                  }}
                  placeholder="Search invoice number, student or admission no."
                  className="h-9 px-3 pl-9"
                  aria-label="Search invoices"
                />
              </div>
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value as 'all' | InvoiceStatus);
                  invoicesPagination.setPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-full px-3 md:w-44" aria-label="Filter by status">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {STATUS_OPTIONS.map((status) => (
                    <SelectItem key={status} value={status}>
                      {INVOICE_STATUS_LABEL[status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={branchFilter}
                onValueChange={(value) => {
                  setBranchFilter(value);
                  invoicesPagination.setPage(1);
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
              <div className="flex h-9 items-center gap-2 rounded-sm border border-border px-3">
                <Switch
                  id="past-due-only"
                  checked={pastDueOnly}
                  onCheckedChange={(checked) => {
                    setPastDueOnly(checked);
                    invoicesPagination.setPage(1);
                  }}
                  aria-label="Show past due invoices only"
                />
                <Label htmlFor="past-due-only" className="whitespace-nowrap text-sm text-muted-foreground">
                  Past due only
                </Label>
              </div>
            </CardContent>
          </Card>

          {filteredInvoices.length === 0 ? (
            <EmptyState
              title="No invoices match these filters"
              description="Adjust the search, status or branch scope, or raise a new tuition invoice."
              action={
                <Button size="sm" variant="outline" onClick={() => void openCreate()}>
                  <Plus className="h-4 w-4" />
                  New invoice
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
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Invoice</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Student</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Branch</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Total</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Paid</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Balance</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Due date</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoicesPagination.pageItems.map((invoice) => {
                        const student = studentMap.get(invoice.student_id);
                        const balance = balanceOf(invoice);
                        const canPay =
                          invoice.status !== 'VOID' && invoice.status !== 'PAID' && balance > 0;
                        const canMarkOverdue =
                          (invoice.status === 'ISSUED' || invoice.status === 'PARTIALLY_PAID') &&
                          isPastDue(invoice.due_date);
                        const canVoid = invoice.status !== 'PAID' && invoice.status !== 'VOID';
                        return (
                          <tr
                            key={invoice.id}
                            className="border-b border-border/60 transition-colors last:border-0 hover:bg-muted/50"
                          >
                            <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                              {invoice.invoice_number}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="text-foreground">
                                {student ? `${student.first_name} ${student.last_name}` : 'Unknown student'}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {student?.admission_number ?? '—'}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                              {branchName(invoice.branch_id)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right text-foreground">
                              {formatCurrency(invoice.total_amount, invoice.currency)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right text-muted-foreground">
                              {formatCurrency(invoice.paid_amount, invoice.currency)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-foreground">
                              {formatCurrency(balance, invoice.currency)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                              {formatDate(invoice.due_date)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <StatusBadge
                                label={INVOICE_STATUS_LABEL[invoice.status]}
                                tone={INVOICE_STATUS_TONE[invoice.status]}
                              />
                            </td>
                            <td className="whitespace-nowrap px-4 py-2 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  title="View invoice"
                                  aria-label={`View invoice ${invoice.invoice_number}`}
                                  onClick={() => setDetailTarget(invoice)}
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-primary hover:text-primary"
                                  title="Pay online with Stripe & Link"
                                  aria-label={`Pay online for ${invoice.invoice_number}`}
                                  disabled={!canPay}
                                  onClick={() => setOnlinePayTarget(invoice)}
                                >
                                  <CreditCard className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  title="Record payment"
                                  aria-label={`Record payment for ${invoice.invoice_number}`}
                                  disabled={!canPay}
                                  onClick={() => openPayment(invoice)}
                                >
                                  <Banknote className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  title="Mark overdue"
                                  aria-label={`Mark ${invoice.invoice_number} overdue`}
                                  disabled={!canMarkOverdue || statusBusyId === invoice.id}
                                  onClick={() => void handleMarkOverdue(invoice)}
                                >
                                  <AlertTriangle className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-destructive hover:text-destructive"
                                  title="Void invoice"
                                  aria-label={`Void invoice ${invoice.invoice_number}`}
                                  disabled={!canVoid}
                                  onClick={() => setVoidTarget(invoice)}
                                >
                                  <Ban className="h-4 w-4" />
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
                  page={invoicesPagination.page}
                  pageSize={invoicesPagination.pageSize}
                  totalItems={invoicesPagination.totalItems}
                  onPageChange={invoicesPagination.setPage}
                  onPageSizeChange={invoicesPagination.setPageSize}
                  itemLabel="invoices"
                />
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* New invoice */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <DialogHeader>
            <DialogTitle>New invoice</DialogTitle>
            <DialogDescription>
              Raise a tuition invoice. The number is generated automatically and the entry is
              recorded in the audit trail.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-sm border border-border bg-muted/40 px-3 py-2">
              <span className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                Invoice number
              </span>
              <span className="font-mono text-sm font-medium text-foreground">
                {numberLoading ? 'Generating…' : invoiceNumber || '—'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="invoice-branch">Branch</Label>
                <Select value={form.branch_id} onValueChange={handleBranchChange}>
                  <SelectTrigger id="invoice-branch" className="h-9 w-full px-3">
                    <SelectValue placeholder="Select branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {scopedBranches.map((branch) => (
                      <SelectItem key={branch.id} value={branch.id}>
                        {branch.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invoice-student">Student</Label>
                <Select
                  value={form.student_id}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, student_id: value }))}
                  disabled={!form.branch_id}
                >
                  <SelectTrigger id="invoice-student" className="h-9 w-full px-3">
                    <SelectValue placeholder="Select student" />
                  </SelectTrigger>
                  <SelectContent>
                    {students
                      .filter((student) => student.branch_id === form.branch_id)
                      .map((student) => (
                        <SelectItem key={student.id} value={student.id}>
                          {student.first_name} {student.last_name} · {student.admission_number}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <FloatingInput
                id="invoice-amount"
                label="Total amount"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.total_amount}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, total_amount: event.target.value }))
                }
              />
              <FloatingInput
                id="invoice-currency"
                label="Currency"
                value={form.currency}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, currency: event.target.value.toUpperCase() }))
                }
                maxLength={3}
                className="font-mono uppercase"
              />
              <div className="flex flex-col justify-end">
                <DatePicker
                  label="Due date"
                  value={form.due_date}
                  onChange={(value) => setForm((prev) => ({ ...prev, due_date: value }))}
                  compact
                  floatingLabel
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invoice-status">Initial status</Label>
                <Select
                  value={form.status}
                  onValueChange={(value) =>
                    setForm((prev) => ({ ...prev, status: value as 'DRAFT' | 'ISSUED' }))
                  }
                >
                  <SelectTrigger id="invoice-status" className="h-9 w-full px-3">
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DRAFT">Draft</SelectItem>
                    <SelectItem value="ISSUED">Issued</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving || numberLoading}>
                {saving ? 'Creating…' : 'Create invoice'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Record payment */}
      <Dialog
        open={Boolean(livePaymentTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setPaymentTarget(null);
            setPaymentAmount('');
            setPaymentReference('');
            setPaymentRequestId('');
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <DialogHeader>
            <DialogTitle>Record payment</DialogTitle>
            <DialogDescription>
              {livePaymentTarget
                ? `Apply a payment against invoice ${livePaymentTarget.invoice_number}.`
                : 'Apply a payment against this invoice.'}
            </DialogDescription>
          </DialogHeader>
          {livePaymentTarget ? (
            <form onSubmit={handlePayment} className="space-y-4">
              <div className="space-y-2 rounded-sm border border-border bg-muted/40 p-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Invoice total</span>
                  <span className="font-medium text-foreground">
                    {formatCurrency(livePaymentTarget.total_amount, livePaymentTarget.currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Already paid</span>
                  <span className="font-medium text-foreground">
                    {formatCurrency(livePaymentTarget.paid_amount, livePaymentTarget.currency)}
                  </span>
                </div>
                <div className="ink-divider" />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Outstanding balance</span>
                  <span className="font-semibold text-foreground">
                    {formatCurrency(balanceOf(livePaymentTarget), livePaymentTarget.currency)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payment-method">Payment method</Label>
                <Select
                  value={paymentMethod}
                  onValueChange={(value) => {
                    if (value === 'CASH' || value === 'BANK' || value === 'MPESA') {
                      setPaymentMethod(value);
                    }
                  }}
                >
                  <SelectTrigger id="payment-method">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CASH">Cash</SelectItem>
                    <SelectItem value="BANK">Bank</SelectItem>
                    <SelectItem value="MPESA">M-Pesa</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <FloatingInput
                id="payment-reference"
                label="Receipt / transaction reference (optional)"
                value={paymentReference}
                onChange={(event) => setPaymentReference(event.target.value)}
                maxLength={120}
              />

              <div className="space-y-1.5">
                <FloatingInput
                  id="payment-amount"
                  label="Amount"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={paymentAmount}
                  onChange={(event) => setPaymentAmount(event.target.value)}
                  autoFocus
                />
                <p className="text-xs text-muted-foreground">
                  Maximum {formatCurrency(balanceOf(livePaymentTarget), livePaymentTarget.currency)}.
                </p>
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPaymentTarget(null);
                    setPaymentAmount('');
                    setPaymentReference('');
                    setPaymentRequestId('');
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={paying}>
                  {paying ? 'Recording…' : 'Record payment'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Void confirmation */}
      {voidTarget ? (
        <ConfirmationDialog
          title="Void this invoice?"
          description={`Invoice ${voidTarget.invoice_number} will be marked void and excluded from billing totals. This action is recorded in the audit trail.`}
          confirmLabel={voiding ? 'Voiding…' : 'Void invoice'}
          isPending={voiding}
          isDestructive
          onConfirm={() => void handleVoid()}
          onCancel={() => setVoidTarget(null)}
        />
      ) : null}

      {/* Invoice detail */}
      <Dialog
        open={Boolean(liveDetailTarget)}
        onOpenChange={(open) => {
          if (!open) setDetailTarget(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {liveDetailTarget ? liveDetailTarget.invoice_number : 'Invoice detail'}
            </DialogTitle>
            <DialogDescription>Full billing breakdown and settlement progress.</DialogDescription>
          </DialogHeader>
          {liveDetailTarget ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <StatusBadge
                  label={INVOICE_STATUS_LABEL[liveDetailTarget.status]}
                  tone={INVOICE_STATUS_TONE[liveDetailTarget.status]}
                />
                <span className="text-xs text-muted-foreground">
                  Due {formatDate(liveDetailTarget.due_date)}
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span>Payment progress</span>
                  <span>{detailProgress}%</span>
                </div>
                <Progress value={detailProgress} className="h-2" />
              </div>

              <div className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-sm border border-border p-4 text-sm md:grid-cols-2">
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Student</p>
                  <p className="mt-1 text-foreground">
                    {(() => {
                      const student = studentMap.get(liveDetailTarget.student_id);
                      return student
                        ? `${student.first_name} ${student.last_name}`
                        : 'Unknown student';
                    })()}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">
                    Admission no.
                  </p>
                  <p className="mt-1 text-foreground">
                    {studentMap.get(liveDetailTarget.student_id)?.admission_number ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Branch</p>
                  <p className="mt-1 text-foreground">{branchName(liveDetailTarget.branch_id)}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Currency</p>
                  <p className="mt-1 font-mono text-foreground">{liveDetailTarget.currency}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Total</p>
                  <p className="mt-1 text-foreground">
                    {formatCurrency(liveDetailTarget.total_amount, liveDetailTarget.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Paid</p>
                  <p className="mt-1 text-foreground">
                    {formatCurrency(liveDetailTarget.paid_amount, liveDetailTarget.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Balance</p>
                  <p className="mt-1 font-semibold text-foreground">
                    {formatCurrency(balanceOf(liveDetailTarget), liveDetailTarget.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Created</p>
                  <p className="mt-1 text-foreground">{formatDate(liveDetailTarget.created_at)}</p>
                </div>
              </div>

              <DialogFooter className="gap-2">
                <Button variant="outline" size="sm" onClick={() => setDetailTarget(null)}>
                  Close
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    liveDetailTarget.status === 'VOID' ||
                    liveDetailTarget.status === 'PAID' ||
                    balanceOf(liveDetailTarget) <= 0
                  }
                  onClick={() => {
                    const target = liveDetailTarget;
                    setDetailTarget(null);
                    setOnlinePayTarget(target);
                  }}
                >
                  <CreditCard className="h-4 w-4" />
                  Pay online
                </Button>
                <Button
                  size="sm"
                  disabled={
                    liveDetailTarget.status === 'VOID' ||
                    liveDetailTarget.status === 'PAID' ||
                    balanceOf(liveDetailTarget) <= 0
                  }
                  onClick={() => {
                    setDetailTarget(null);
                    openPayment(liveDetailTarget);
                  }}
                >
                  <Banknote className="h-4 w-4" />
                  Record payment
                </Button>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {onlinePayTarget && tenant ? (
        <StripeCheckoutDialog
          open={Boolean(onlinePayTarget)}
          onOpenChange={(open) => {
            if (!open) setOnlinePayTarget(null);
          }}
          tenantId={tenant.id}
          purpose="INVOICE"
          invoiceId={onlinePayTarget.id}
          amountCents={Math.round(balanceOf(onlinePayTarget) * 100)}
          email={profile?.email ?? undefined}
          title={`Pay ${onlinePayTarget.invoice_number}`}
          description={`Settle outstanding tuition balance for ${
            studentMap.get(onlinePayTarget.student_id)
              ? `${studentMap.get(onlinePayTarget.student_id)!.first_name} ${studentMap.get(onlinePayTarget.student_id)!.last_name}`
              : 'student'
          } via Link or card.`}
          onSuccess={() => {
            void load();
          }}
        />
      ) : null}
    </div>
  );
}