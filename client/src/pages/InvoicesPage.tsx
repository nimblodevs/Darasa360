import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Banknote,
  CreditCard,
  Eye,
  FileSpreadsheet,
  Layers,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  Receipt,
  Search,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { ExportButton } from '@/components/common/ExportButton';
import { PendingApprovalGuardNotice } from '@/components/common/PendingApprovalBanner';
import { StatusBadge, INVOICE_STATUS_TONE } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { FinanceCycleHeader } from '@/components/finance/FinanceCycleHeader';
import { JournalEntryDetailPanel } from '@/components/finance/FinanceShared';
import { GenerateTermInvoicesWorkspace } from '@/components/finance/fees/GenerateTermInvoicesDialog';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { DatePicker } from '@/components/ui/date-picker';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FloatingInput } from '@/components/ui/floating-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import { usePagination } from '@/hooks/use-pagination';
import {
  bulkGenerateTermInvoices,
  createInvoice,
  fetchAcademicTerms,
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
  fetchStudents,
  logAudit,
  nextInvoiceNumber,
  recordPayment,
  setInvoiceStatus,
} from '@/lib/api';
import type { ExportColumn } from '@/lib/export';
import {
  buildInvoiceOriginMap,
  buildPaymentsByInvoiceMap,
  buildStudentClassMap,
  getSuggestedTermAmountForStudent,
  resolvePlanForStudent,
  resolvePlanTerms,
} from '@/lib/fee-cycle';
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
import { getTenantApprovalGate } from '@/lib/school-approvals';
import { cn } from '@/lib/utils';
import type {
  AcademicTerm,
  Account,
  Classroom,
  CostCentre,
  Enrollment,
  FeePayment,
  FeePaymentMethod,
  FiscalPeriod,
  GradeLevel,
  Invoice,
  InvoiceStatus,
  JournalEntry,
  JournalLine,
  Student,
} from '@/types/types';

type InvoicePageTab = 'ledger' | 'new' | 'bulk';
type InspectorSubTab = 'summary' | 'record-payment' | 'journal';

const STATUS_TABS: Array<{ key: 'all' | InvoiceStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'ISSUED', label: 'Issued' },
  { key: 'PARTIALLY_PAID', label: 'Partial' },
  { key: 'OVERDUE', label: 'Overdue' },
  { key: 'PAID', label: 'Paid' },
  { key: 'DRAFT', label: 'Draft' },
  { key: 'VOID', label: 'Void' },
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
    status: 'ISSUED',
  };
}

function balanceOf(invoice: Invoice): number {
  return outstanding(invoice.total_amount, invoice.paid_amount);
}

function isUnsettledPastDue(invoice: Invoice): boolean {
  return invoice.status !== 'VOID' && balanceOf(invoice) > 0 && isPastDue(invoice.due_date);
}

export default function InvoicesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile } = useAuth();
  const {
    tenant,
    can,
    currentBranchId,
    scopedBranches,
    branchName,
    refresh: refreshWorkspace,
  } = useWorkspace();

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [feePayments, setFeePayments] = useState<FeePayment[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [academicTerms, setAcademicTerms] = useState<AcademicTerm[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [journalLines, setJournalLines] = useState<JournalLine[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [costCentres, setCostCentres] = useState<CostCentre[]>([]);
  const [fiscalPeriods, setFiscalPeriods] = useState<FiscalPeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [primaryTab, setPrimaryTab] = useState<InvoicePageTab>('ledger');
  const [inspectorTab, setInspectorTab] = useState<InspectorSubTab>('summary');

  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>(() => {
    const raw = searchParams.get('status');
    if (
      raw === 'DRAFT' ||
      raw === 'ISSUED' ||
      raw === 'PARTIALLY_PAID' ||
      raw === 'PAID' ||
      raw === 'OVERDUE' ||
      raw === 'VOID'
    ) {
      return raw;
    }
    return 'all';
  });
  const [branchFilter, setBranchFilter] = useState<string>(currentBranchId);
  const [pastDueOnly, setPastDueOnly] = useState(false);

  const planFilterId = searchParams.get('plan') ?? '';
  const batchFilterId = searchParams.get('batch') ?? '';
  const deepLinkInvoiceParam = searchParams.get('invoice') ?? '';

  // Inline New invoice form state
  const [form, setForm] = useState<InvoiceFormState>(blankForm('', 'KES'));
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [numberLoading, setNumberLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Fee plan picker inside New Invoice workspace
  const [amountMode, setAmountMode] = useState<'plan' | 'custom'>('plan');
  const [selectedPlanIdForNew, setSelectedPlanIdForNew] = useState<string>('');
  const [selectedTermIdForNew, setSelectedTermIdForNew] = useState<string>('');
  const [selectedLineKeysForNew, setSelectedLineKeysForNew] = useState<string[]>([]);

  // Inline payment capture inside Inspector
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<FeePaymentMethod>('MPESA');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentRequestId, setPaymentRequestId] = useState('');
  const [paying, setPaying] = useState(false);

  const [voidTarget, setVoidTarget] = useState<Invoice | null>(null);
  const [voiding, setVoiding] = useState(false);

  const [detailTarget, setDetailTarget] = useState<Invoice | null>(null);
  const [onlinePayTarget, setOnlinePayTarget] = useState<Invoice | null>(null);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);

  const { feePlans, feeBillingBatches } = useMemo(
    () => extractFeePlansState(tenant),
    [tenant]
  );
  const approvalGate = useMemo(() => getTenantApprovalGate(tenant), [tenant]);
  const issuingBlocked = !approvalGate.canPerform('ISSUE_REAL_INVOICES');
  const paymentsBlocked = !approvalGate.canPerform('COLLECT_PAYMENTS');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        nextInvoices,
        nextStudents,
        nextPayments,
        nextEnrollments,
        nextClassrooms,
        nextGrades,
        nextTerms,
        nextEntries,
        nextLines,
        nextAccounts,
        nextCostCentres,
        nextPeriods,
      ] = await Promise.all([
        fetchInvoices(),
        fetchStudents(),
        fetchFeePayments(),
        fetchEnrollments(),
        fetchClassrooms(),
        fetchGradeLevels(),
        fetchAcademicTerms(),
        fetchJournalEntries(),
        fetchJournalLines(),
        fetchAccounts(),
        fetchCostCentres(),
        fetchFiscalPeriods(),
      ]);
      setInvoices(nextInvoices);
      setStudents(nextStudents);
      setFeePayments(nextPayments);
      setEnrollments(nextEnrollments);
      setClassrooms(nextClassrooms);
      setGradeLevels(nextGrades);
      setAcademicTerms(nextTerms);
      setJournalEntries(nextEntries);
      setJournalLines(nextLines);
      setAccounts(nextAccounts);
      setCostCentres(nextCostCentres);
      setFiscalPeriods(nextPeriods);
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

  useEffect(() => {
    if (!deepLinkInvoiceParam || invoices.length === 0) return;
    const match = invoices.find(
      (i) => i.id === deepLinkInvoiceParam || i.invoice_number === deepLinkInvoiceParam
    );
    if (match) {
      setDetailTarget(match);
      setInspectorTab('summary');
      setPrimaryTab('ledger');
    }
  }, [deepLinkInvoiceParam, invoices]);

  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const studentClassMap = useMemo(
    () => buildStudentClassMap(enrollments, classrooms, gradeLevels),
    [enrollments, classrooms, gradeLevels]
  );
  const invoiceOriginMap = useMemo(
    () => buildInvoiceOriginMap(feePlans, feeBillingBatches),
    [feePlans, feeBillingBatches]
  );
  const paymentsByInvoice = useMemo(() => buildPaymentsByInvoiceMap(feePayments), [feePayments]);

  const entryMap = useMemo(() => new Map(journalEntries.map((e) => [e.id, e])), [journalEntries]);
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const costCentreMap = useMemo(
    () => new Map(costCentres.map((c) => [c.id, c])),
    [costCentres]
  );
  const periodMap = useMemo(
    () => new Map(fiscalPeriods.map((p) => [p.id, p])),
    [fiscalPeriods]
  );

  const scopedInvoices = useMemo(
    () => invoices.filter((invoice) => inScope(invoice.branch_id, currentBranchId)),
    [invoices, currentBranchId]
  );

  const scopedPayments = useMemo(
    () => feePayments.filter((p) => inScope(p.branch_id, currentBranchId)),
    [feePayments, currentBranchId]
  );

  const activePlans = useMemo(
    () => feePlans.filter((p) => p.status === 'ACTIVE'),
    [feePlans]
  );

  const readyToBillPlans = useMemo(
    () => activePlans.filter((p) => p.linkedClassroomIds.length > 0),
    [activePlans]
  );

  const displayCurrency = useMemo(() => {
    if (currentBranchId !== ALL_BRANCHES) {
      return scopedBranches.find((b) => b.id === currentBranchId)?.currency ?? 'KES';
    }
    return scopedBranches[0]?.currency ?? 'KES';
  }, [currentBranchId, scopedBranches]);

  const activeContextFilter = useMemo(() => {
    if (batchFilterId) {
      const batch = feeBillingBatches.find((b) => b.id === batchFilterId);
      const plan = batch ? feePlans.find((p) => p.id === batch.fee_plan_id) : undefined;
      return {
        type: 'batch' as const,
        label: batch
          ? `${batch.academic_term_name}${plan ? ` · ${plan.name}` : ''}`
          : 'Billing batch',
        invoiceIds: new Set(batch?.invoice_ids ?? []),
      };
    }
    if (planFilterId) {
      const plan = feePlans.find((p) => p.id === planFilterId);
      const matchingBatches = feeBillingBatches.filter((b) => b.fee_plan_id === planFilterId);
      return {
        type: 'plan' as const,
        label: plan ? plan.name : 'Fee plan',
        invoiceIds: new Set(matchingBatches.flatMap((b) => b.invoice_ids)),
      };
    }
    return null;
  }, [batchFilterId, planFilterId, feeBillingBatches, feePlans]);

  const totals = useMemo(() => {
    const live = scopedInvoices.filter((invoice) => invoice.status !== 'VOID');
    const billed = live.reduce((sum, invoice) => sum + Number(invoice.total_amount ?? 0), 0);
    const collected = live.reduce((sum, invoice) => sum + Number(invoice.paid_amount ?? 0), 0);
    const balance = live.reduce((sum, invoice) => sum + balanceOf(invoice), 0);
    const overdueList = scopedInvoices.filter(isUnsettledPastDue);
    const overdue = overdueList.reduce((sum, invoice) => sum + balanceOf(invoice), 0);
    const rate = billed > 0 ? Math.round((collected / billed) * 100) : 0;
    return {
      liveCount: live.length,
      billed,
      collected,
      balance,
      overdue,
      overdueCount: overdueList.length,
      rate,
    };
  }, [scopedInvoices]);

  const statusCounts = useMemo(() => {
    const counts: Record<'all' | InvoiceStatus, number> = {
      all: scopedInvoices.length,
      DRAFT: 0,
      ISSUED: 0,
      PARTIALLY_PAID: 0,
      PAID: 0,
      OVERDUE: 0,
      VOID: 0,
    };
    for (const inv of scopedInvoices) {
      counts[inv.status] = (counts[inv.status] ?? 0) + 1;
    }
    return counts;
  }, [scopedInvoices]);

  const filteredInvoices = useMemo(() => {
    const term = search.trim().toLowerCase();
    return scopedInvoices.filter((invoice) => {
      if (branchFilter !== ALL_BRANCHES && invoice.branch_id !== branchFilter) return false;
      if (statusFilter !== 'all' && invoice.status !== statusFilter) return false;
      if (pastDueOnly && !isUnsettledPastDue(invoice)) return false;
      if (activeContextFilter && !activeContextFilter.invoiceIds.has(invoice.id)) return false;
      if (!term) return true;
      const student = studentMap.get(invoice.student_id);
      const classCtx = studentClassMap.get(invoice.student_id);
      const origin = invoiceOriginMap.get(invoice.id);
      const haystack = [
        invoice.invoice_number,
        student?.first_name ?? '',
        student?.last_name ?? '',
        student?.admission_number ?? '',
        classCtx?.classroom?.name ?? '',
        classCtx?.gradeLevel?.name ?? '',
        origin?.plan?.name ?? '',
        origin?.batch.academic_term_name ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [
    scopedInvoices,
    branchFilter,
    statusFilter,
    pastDueOnly,
    activeContextFilter,
    search,
    studentMap,
    studentClassMap,
    invoiceOriginMap,
  ]);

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
      {
        header: 'Class',
        value: (invoice) => studentClassMap.get(invoice.student_id)?.classroom?.name ?? '',
        width: 16,
      },
      {
        header: 'Fee plan / Term',
        value: (invoice) => {
          const origin = invoiceOriginMap.get(invoice.id);
          return origin ? `${origin.batch.academic_term_name} · ${origin.plan?.name ?? ''}` : '';
        },
        width: 28,
      },
      { header: 'Branch', value: (invoice) => branchName(invoice.branch_id), width: 24 },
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
    [studentMap, studentClassMap, invoiceOriginMap, branchName]
  );

  const defaultBranchId =
    branchFilter !== ALL_BRANCHES ? branchFilter : scopedBranches[0]?.id ?? '';

  const defaultCurrency =
    scopedBranches.find((b) => b.id === defaultBranchId)?.currency ?? displayCurrency;

  const liveDetailTarget = detailTarget
    ? invoices.find((invoice) => invoice.id === detailTarget.id) ?? detailTarget
    : null;

  const detailPayments = useMemo(
    () => (liveDetailTarget ? paymentsByInvoice.get(liveDetailTarget.id) ?? [] : []),
    [liveDetailTarget, paymentsByInvoice]
  );

  // Fee Plan builder helpers inside New Invoice tab
  const selectedPlanForNew = useMemo(
    () => feePlans.find((p) => p.id === selectedPlanIdForNew) ?? activePlans[0],
    [feePlans, activePlans, selectedPlanIdForNew]
  );

  const selectedPlanTermsForNew = useMemo(
    () => (selectedPlanForNew ? resolvePlanTerms(selectedPlanForNew, academicTerms) : []),
    [selectedPlanForNew, academicTerms]
  );

  const syncAmountFromPlan = useCallback(
    (
      planObj: (typeof feePlans)[number] | undefined,
      termId: string,
      lineKeys: string[],
      studentId: string
    ) => {
      if (!planObj || !termId) return;
      const gradeId = studentClassMap.get(studentId)?.gradeLevel?.id;
      const computed = getSuggestedTermAmountForStudent(planObj, termId, gradeId, lineKeys);
      setForm((prev) => ({
        ...prev,
        total_amount: computed > 0 ? String(computed) : prev.total_amount,
      }));
    },
    [studentClassMap]
  );

  async function openCreateTab() {
    const nextBlank = blankForm(defaultBranchId, defaultCurrency);
    if (issuingBlocked) {
      nextBlank.status = 'DRAFT';
    }
    setForm(nextBlank);
    const hasPlans = activePlans.length > 0;
    setAmountMode(hasPlans ? 'plan' : 'custom');
    if (hasPlans) {
      const firstPlan = activePlans[0];
      const terms = resolvePlanTerms(firstPlan, academicTerms);
      const defaultTerm = terms.find((t) => t.is_current)?.id ?? terms[0]?.id ?? '';
      const keys = firstPlan.lineItems.map((l) => l.key);
      setSelectedPlanIdForNew(firstPlan.id);
      setSelectedTermIdForNew(defaultTerm);
      setSelectedLineKeysForNew(keys);
    } else {
      setSelectedPlanIdForNew('');
      setSelectedTermIdForNew('');
      setSelectedLineKeysForNew([]);
    }
    setInvoiceNumber('');
    setPrimaryTab('new');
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

  function openInspector(invoice: Invoice, initialTab: InspectorSubTab = 'summary') {
    setDetailTarget(invoice);
    setInspectorTab(initialTab);
    setSelectedEntryId(null);
    if (initialTab === 'record-payment') {
      setPaymentAmount(String(balanceOf(invoice)));
      setPaymentMethod('MPESA');
      setPaymentReference('');
      setPaymentRequestId(crypto.randomUUID());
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

  function handleStudentChangeForNew(studentId: string) {
    setForm((prev) => ({ ...prev, student_id: studentId }));
    if (amountMode !== 'plan' || activePlans.length === 0) return;

    const matchedPlan = resolvePlanForStudent(studentId, feePlans, studentClassMap);
    if (!matchedPlan) return;
    const terms = resolvePlanTerms(matchedPlan, academicTerms);
    const termId = terms.find((t) => t.is_current)?.id ?? terms[0]?.id ?? '';
    const keys = matchedPlan.lineItems.map((l) => l.key);
    setSelectedPlanIdForNew(matchedPlan.id);
    setSelectedTermIdForNew(termId);
    setSelectedLineKeysForNew(keys);
    syncAmountFromPlan(matchedPlan, termId, keys, studentId);
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenant) {
      toast.error('Workspace is not ready yet. Please try again.');
      return;
    }
    if (issuingBlocked && form.status !== 'DRAFT') {
      toast.error(
        approvalGate.blockReason('ISSUE_REAL_INVOICES') ??
          'Only Draft invoices can be saved while school verification is pending.'
      );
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
      setPrimaryTab('ledger');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create the invoice.');
    } finally {
      setSaving(false);
    }
  }

  async function handlePayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!liveDetailTarget) return;
    if (paymentsBlocked) {
      toast.error(
        approvalGate.blockReason('COLLECT_PAYMENTS') ??
          'Collecting payments is disabled while school verification is pending.'
      );
      return;
    }
    const amount = Number(paymentAmount);
    const balance = balanceOf(liveDetailTarget);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a payment amount greater than zero.');
      return;
    }
    if (amount > balance) {
      toast.error(
        `The amount exceeds the outstanding balance of ${formatCurrency(
          balance,
          liveDetailTarget.currency
        )}.`
      );
      return;
    }

    setPaying(true);
    try {
      const updated = await recordPayment(
        liveDetailTarget.id,
        amount,
        paymentMethod,
        paymentReference.trim() || null,
        paymentRequestId
      );
      const nextStatus = updated?.status ?? liveDetailTarget.status;
      toast.success(`Payment recorded. Invoice is now ${INVOICE_STATUS_LABEL[nextStatus]}.`);
      setPaymentAmount('');
      setPaymentReference('');
      setPaymentRequestId('');
      setInspectorTab('summary');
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

  const clearContextFilter = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('plan');
    next.delete('batch');
    next.delete('invoice');
    setSearchParams(next, { replace: true });
  };

  const detailProgress =
    liveDetailTarget && Number(liveDetailTarget.total_amount) > 0
      ? Math.min(
          100,
          Math.round(
            (Number(liveDetailTarget.paid_amount) / Number(liveDetailTarget.total_amount)) * 100
          )
        )
      : 0;

  const selectedEntry = selectedEntryId ? entryMap.get(selectedEntryId) ?? null : null;
  const selectedEntryLines = useMemo(
    () => (selectedEntry ? journalLines.filter((l) => l.entry_id === selectedEntry.id) : []),
    [selectedEntry, journalLines]
  );

  const canUseFinancePlans = can('finance') || can('invoices');

  const selectedNewStudent = form.student_id ? studentMap.get(form.student_id) : undefined;
  const selectedNewStudentClass = form.student_id
    ? studentClassMap.get(form.student_id)
    : undefined;

  return (
    <div className="space-y-5">
      <FinanceCycleHeader
        stage="invoices"
        title="Invoices"
        description="Issue student bills from fee plans or ad-hoc charges, track arrears, and settle balances."
        scopeLabel={branchName(currentBranchId === ALL_BRANCHES ? null : currentBranchId)}
        counts={{
          plans: activePlans.length,
          invoices: totals.liveCount,
          payments: scopedPayments.length,
        }}
        actions={
          <>
            <Button variant="outline" size="sm" asChild className="whitespace-nowrap">
              <Link to="/communications/sms?audience=OVERDUE_FEES">
                <MessageSquareText className="h-4 w-4" />
                Fee reminder SMS
              </Link>
            </Button>
            <ExportButton
              filename="invoices"
              sheetName="Invoices"
              columns={exportColumns}
              rows={filteredInvoices}
              disabled={loading}
            />
            <Button
              size="sm"
              onClick={() => void openCreateTab()}
              className="whitespace-nowrap bg-forest text-on-forest hover:bg-forest-dark"
            >
              <Plus className="h-4 w-4" />
              New invoice
            </Button>
          </>
        }
        subNav={
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Invoice sections">
            <button
              type="button"
              role="tab"
              aria-selected={primaryTab === 'ledger'}
              onClick={() => setPrimaryTab('ledger')}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors',
                primaryTab === 'ledger'
                  ? 'bg-foreground font-semibold text-background'
                  : 'text-muted-foreground hover:bg-soft hover:text-foreground'
              )}
            >
              <Receipt className="h-3.5 w-3.5" />
              <span>Invoices ledger ({totals.liveCount})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={primaryTab === 'new'}
              onClick={() => void openCreateTab()}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors',
                primaryTab === 'new'
                  ? 'bg-foreground font-semibold text-background'
                  : 'text-muted-foreground hover:bg-soft hover:text-foreground'
              )}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New invoice</span>
            </button>
            {readyToBillPlans.length > 0 && canUseFinancePlans ? (
              <button
                type="button"
                role="tab"
                aria-selected={primaryTab === 'bulk'}
                onClick={() => setPrimaryTab('bulk')}
                className={cn(
                  'inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors',
                  primaryTab === 'bulk'
                    ? 'bg-foreground font-semibold text-background'
                    : 'text-muted-foreground hover:bg-soft hover:text-foreground'
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Bulk term bill</span>
              </button>
            ) : null}
          </div>
        }
      />

      <PendingApprovalGuardNotice action="ISSUE_REAL_INVOICES" />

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
      ) : primaryTab === 'new' ? (
        /* Inline New Invoice Workspace (Two-Column, Zero Modals) */
        <div
          role="region"
          aria-label="New invoice workspace"
          className="grid grid-cols-1 gap-5 lg:grid-cols-12"
        >
          <Card className="lg:col-span-8">
            <CardHeader className="border-b border-border pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold">New student invoice</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Bill an individual student from an active fee plan or enter a custom charge.
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                  {numberLoading ? 'Generating…' : invoiceNumber || '—'}
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-5">
              <form onSubmit={handleCreate} className="space-y-4">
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
                      onValueChange={handleStudentChangeForNew}
                      disabled={!form.branch_id}
                    >
                      <SelectTrigger id="invoice-student" className="h-9 w-full px-3">
                        <SelectValue placeholder="Select student" />
                      </SelectTrigger>
                      <SelectContent>
                        {students
                          .filter((student) => student.branch_id === form.branch_id)
                          .map((student) => {
                            const cls = studentClassMap.get(student.id)?.classroom;
                            return (
                              <SelectItem key={student.id} value={student.id}>
                                {student.first_name} {student.last_name} ·{' '}
                                {student.admission_number}
                                {cls ? ` (${cls.name})` : ''}
                              </SelectItem>
                            );
                          })}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {activePlans.length > 0 ? (
                  <div className="space-y-3 rounded-lg border border-border bg-page/40 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">Pricing source</span>
                      <div className="inline-flex items-center gap-1 rounded-md border border-border bg-card p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setAmountMode('plan');
                            syncAmountFromPlan(
                              selectedPlanForNew,
                              selectedTermIdForNew,
                              selectedLineKeysForNew,
                              form.student_id
                            );
                          }}
                          className={cn(
                            'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                            amountMode === 'plan'
                              ? 'bg-forest text-on-forest'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          From fee plan
                        </button>
                        <button
                          type="button"
                          onClick={() => setAmountMode('custom')}
                          className={cn(
                            'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                            amountMode === 'custom'
                              ? 'bg-forest text-on-forest'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          Custom amount
                        </button>
                      </div>
                    </div>

                    {amountMode === 'plan' && selectedPlanForNew ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label className="text-xs">Fee plan</Label>
                            <Select
                              value={selectedPlanForNew.id}
                              onValueChange={(nextId) => {
                                const nextPlan = activePlans.find((p) => p.id === nextId);
                                if (!nextPlan) return;
                                const terms = resolvePlanTerms(nextPlan, academicTerms);
                                const nextTerm =
                                  terms.find((t) => t.is_current)?.id ?? terms[0]?.id ?? '';
                                const keys = nextPlan.lineItems.map((l) => l.key);
                                setSelectedPlanIdForNew(nextPlan.id);
                                setSelectedTermIdForNew(nextTerm);
                                setSelectedLineKeysForNew(keys);
                                syncAmountFromPlan(nextPlan, nextTerm, keys, form.student_id);
                              }}
                            >
                              <SelectTrigger className="h-9 text-xs">
                                <SelectValue placeholder="Choose fee plan" />
                              </SelectTrigger>
                              <SelectContent>
                                {activePlans.map((p) => (
                                  <SelectItem key={p.id} value={p.id}>
                                    {p.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Term</Label>
                            <Select
                              value={selectedTermIdForNew}
                              onValueChange={(nextTermId) => {
                                setSelectedTermIdForNew(nextTermId);
                                syncAmountFromPlan(
                                  selectedPlanForNew,
                                  nextTermId,
                                  selectedLineKeysForNew,
                                  form.student_id
                                );
                              }}
                            >
                              <SelectTrigger className="h-9 text-xs">
                                <SelectValue placeholder="Choose term" />
                              </SelectTrigger>
                              <SelectContent>
                                {selectedPlanTermsForNew.map((t) => (
                                  <SelectItem key={t.id} value={t.id}>
                                    {t.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-xs text-muted-foreground">Included fee lines</span>
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {selectedPlanForNew.lineItems.map((line) => {
                              const checked = selectedLineKeysForNew.includes(line.key);
                              const gradeId = form.student_id
                                ? studentClassMap.get(form.student_id)?.gradeLevel?.id
                                : undefined;
                              const lineVal = getSuggestedTermAmountForStudent(
                                selectedPlanForNew,
                                selectedTermIdForNew,
                                gradeId,
                                [line.key]
                              );
                              return (
                                <label
                                  key={line.key}
                                  className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs"
                                >
                                  <span className="flex items-center gap-2 truncate">
                                    <Checkbox
                                      checked={checked}
                                      onCheckedChange={() => {
                                        const nextKeys = checked
                                          ? selectedLineKeysForNew.filter((k) => k !== line.key)
                                          : [...selectedLineKeysForNew, line.key];
                                        setSelectedLineKeysForNew(nextKeys);
                                        syncAmountFromPlan(
                                          selectedPlanForNew,
                                          selectedTermIdForNew,
                                          nextKeys,
                                          form.student_id
                                        );
                                      }}
                                    />
                                    <span className="truncate font-medium text-foreground">
                                      {line.label}
                                    </span>
                                  </span>
                                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                                    {formatCurrency(lineVal, form.currency)}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
                        <SelectItem value="ISSUED" disabled={issuingBlocked}>
                          Issued{issuingBlocked ? ' (Held until approval)' : ''}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-border pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPrimaryTab('ledger')}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={saving || numberLoading}
                    className="bg-forest text-on-forest hover:bg-forest-dark"
                  >
                    {saving ? 'Creating…' : 'Create invoice'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-4">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-sm font-semibold">Live invoice summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-5 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Invoice number</p>
                <p className="font-mono font-semibold text-foreground">
                  {numberLoading ? 'Generating…' : invoiceNumber || '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Student</p>
                <p className="font-medium text-foreground">
                  {selectedNewStudent
                    ? `${selectedNewStudent.first_name} ${selectedNewStudent.last_name}`
                    : 'Not selected yet'}
                </p>
                {selectedNewStudentClass?.classroom ? (
                  <p className="text-xs text-muted-foreground">
                    {selectedNewStudentClass.classroom.name}
                    {selectedNewStudentClass.gradeLevel
                      ? ` · ${selectedNewStudentClass.gradeLevel.name}`
                      : ''}
                  </p>
                ) : null}
              </div>
              <div className="border-t border-border pt-3">
                <p className="text-xs text-muted-foreground">Amount payable</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-forest">
                  {Number(form.total_amount) > 0
                    ? formatCurrency(Number(form.total_amount), form.currency || 'KES')
                    : formatCurrency(0, form.currency || 'KES')}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Due {formatDate(form.due_date)} · {INVOICE_STATUS_LABEL[form.status]}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : primaryTab === 'bulk' ? (
        /* Inline Bulk Term Bill Workspace */
        <GenerateTermInvoicesWorkspace
          feePlans={feePlans}
          initialPlanId={readyToBillPlans[0]?.id}
          academicTerms={academicTerms}
          gradeLevels={gradeLevels}
          classrooms={classrooms}
          enrollments={enrollments}
          students={students}
          existingInvoices={invoices}
          existingBatches={feeBillingBatches}
          currency={displayCurrency}
          onCancel={() => setPrimaryTab('ledger')}
          onGenerate={async (payload) => {
            if (!tenant) return;
            if (issuingBlocked && payload.status !== 'DRAFT') {
              toast.error(
                approvalGate.blockReason('ISSUE_REAL_INVOICES') ??
                  'Bulk issuing live invoices is disabled until your school is approved. Choose Draft mode instead.'
              );
              return;
            }
            const result = await bulkGenerateTermInvoices({
              tenant,
              plan: payload.plan,
              term: payload.term,
              classrooms,
              enrollments,
              students,
              selectedClassroomIds: payload.selectedClassroomIds,
              selectedLineKeys: payload.selectedLineKeys,
              dueDate: payload.dueDate,
              status: payload.status,
              note: payload.note,
              currency: displayCurrency,
              existingPlans: feePlans,
              existingBatches: feeBillingBatches,
            });
            await Promise.all([refreshWorkspace(), load()]);
            setPrimaryTab('ledger');
            toast.success(
              `Generated ${result.createdCount} ${payload.term.name} ${
                result.createdCount === 1 ? 'invoice' : 'invoices'
              } (${formatCurrency(result.totalAmount, displayCurrency)}).`
            );
          }}
        />
      ) : (
        <>
          {/* Unified 4-column Ledger Summary Strip */}
          <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
            <div className="p-4">
              <p className="text-xs font-medium text-muted-foreground">Total billed</p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
                {formatCurrency(totals.billed, displayCurrency)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Across {totals.liveCount} active {totals.liveCount === 1 ? 'invoice' : 'invoices'}
              </p>
            </div>

            <div className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">Collected</p>
                <span className="font-mono text-xs font-semibold tabular-nums text-forest">
                  {totals.rate}%
                </span>
              </div>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-forest">
                {formatCurrency(totals.collected, displayCurrency)}
              </p>
              <Progress value={totals.rate} className="mt-2 h-1.5" />
            </div>

            <div className="p-4">
              <p className="text-xs font-medium text-muted-foreground">Outstanding</p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
                {formatCurrency(totals.balance, displayCurrency)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                <Link to="/finance/payments" className="font-medium text-forest hover:underline">
                  View receipt register →
                </Link>
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setPastDueOnly((v) => !v);
                invoicesPagination.setPage(1);
              }}
              className={cn(
                'p-4 text-left transition-colors hover:bg-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                pastDueOnly && 'bg-error-soft/50'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">Overdue balance</p>
                <span className="text-xs font-medium tabular-nums text-cinnabar">
                  {totals.overdueCount} {totals.overdueCount === 1 ? 'bill' : 'bills'}
                </span>
              </div>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-cinnabar">
                {formatCurrency(totals.overdue, displayCurrency)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {pastDueOnly ? 'Showing overdue only · Click to reset' : 'Click to filter overdue'}
              </p>
            </button>
          </div>

          {/* Inline Invoice & Settlement Inspector Panel (replaces Detail, Payment & Journal modals) */}
          {liveDetailTarget ? (
            <Card
              role="region"
              aria-label={`Invoice ${liveDetailTarget.invoice_number}`}
              className="border-forest/30 bg-card"
            >
              <CardHeader className="border-b border-border bg-page/40 pb-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-bold text-foreground">
                        {liveDetailTarget.invoice_number}
                      </span>
                      <StatusBadge
                        label={INVOICE_STATUS_LABEL[liveDetailTarget.status]}
                        tone={INVOICE_STATUS_TONE[liveDetailTarget.status]}
                      />
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Due {formatDate(liveDetailTarget.due_date)} · Created{' '}
                      {formatDate(liveDetailTarget.created_at)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-card p-1"
                      role="tablist"
                      aria-label="Invoice inspector sections"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={inspectorTab === 'summary'}
                        onClick={() => setInspectorTab('summary')}
                        className={cn(
                          'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                          inspectorTab === 'summary'
                            ? 'bg-forest text-on-forest'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        Summary &amp; receipts
                      </button>
                      {liveDetailTarget.status !== 'VOID' &&
                      liveDetailTarget.status !== 'PAID' &&
                      balanceOf(liveDetailTarget) > 0 ? (
                        <button
                          type="button"
                          role="tab"
                          aria-selected={inspectorTab === 'record-payment'}
                          onClick={() => openInspector(liveDetailTarget, 'record-payment')}
                          className={cn(
                            'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                            inspectorTab === 'record-payment'
                              ? 'bg-forest text-on-forest'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          Record payment
                        </button>
                      ) : null}
                      {selectedEntry ? (
                        <button
                          type="button"
                          role="tab"
                          aria-selected={inspectorTab === 'journal'}
                          onClick={() => setInspectorTab('journal')}
                          className={cn(
                            'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                            inspectorTab === 'journal'
                              ? 'bg-forest text-on-forest'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          Journal {selectedEntry.entry_no}
                        </button>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setDetailTarget(null)}
                      aria-label="Close invoice inspector"
                      className="h-8 w-8"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 p-5">
                {inspectorTab === 'summary' ? (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                        <span>Settlement progress</span>
                        <span className="font-mono font-semibold tabular-nums text-foreground">
                          {detailProgress}%
                        </span>
                      </div>
                      <Progress value={detailProgress} className="h-2" />
                    </div>

                    {(() => {
                      const student = studentMap.get(liveDetailTarget.student_id);
                      const classCtx = studentClassMap.get(liveDetailTarget.student_id);
                      const origin = invoiceOriginMap.get(liveDetailTarget.id);
                      return (
                        <div className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-lg border border-border bg-page/40 p-4 text-sm md:grid-cols-4">
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">Student</p>
                            <p className="mt-0.5 font-medium text-foreground">
                              {student
                                ? `${student.first_name} ${student.last_name}`
                                : 'Unknown student'}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {student?.admission_number ?? '—'}
                              {classCtx?.classroom ? ` · ${classCtx.classroom.name}` : ''}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">Branch</p>
                            <p className="mt-0.5 text-foreground">
                              {branchName(liveDetailTarget.branch_id)}
                            </p>
                            {origin ? (
                              <p className="mt-0.5 text-xs text-forest">
                                {origin.batch.academic_term_name}
                                {origin.plan ? ` · ${origin.plan.name}` : ''}
                              </p>
                            ) : null}
                          </div>
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">Total billed</p>
                            <p className="mt-0.5 font-medium tabular-nums text-foreground">
                              {formatCurrency(
                                liveDetailTarget.total_amount,
                                liveDetailTarget.currency
                              )}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">
                              Paid / Balance
                            </p>
                            <p className="mt-0.5 tabular-nums text-foreground">
                              <span className="text-forest">
                                {formatCurrency(
                                  liveDetailTarget.paid_amount,
                                  liveDetailTarget.currency
                                )}
                              </span>
                              <span className="mx-1.5 text-muted-foreground">/</span>
                              <span className="font-semibold">
                                {formatCurrency(
                                  balanceOf(liveDetailTarget),
                                  liveDetailTarget.currency
                                )}
                              </span>
                            </p>
                          </div>
                        </div>
                      );
                    })()}

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Payment receipts ({detailPayments.length})
                        </h3>
                        {detailPayments.length > 0 ? (
                          <Link
                            to={`/finance/payments?search=${encodeURIComponent(liveDetailTarget.invoice_number)}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-forest hover:underline"
                          >
                            Open in Fee payments
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : null}
                      </div>

                      {detailPayments.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                          No receipts recorded against this invoice yet.
                        </p>
                      ) : (
                        <div className="overflow-x-auto rounded-lg border border-border">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b border-border bg-page/60 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                                <th className="px-3 py-2 font-medium">Date</th>
                                <th className="px-3 py-2 font-medium">Method</th>
                                <th className="px-3 py-2 font-medium">Ref / Journal</th>
                                <th className="px-3 py-2 text-right font-medium">Amount</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/70">
                              {detailPayments.map((pay) => {
                                const entry = entryMap.get(pay.journal_entry_id);
                                return (
                                  <tr key={pay.id}>
                                    <td className="px-3 py-2 tabular-nums text-muted-foreground">
                                      {formatDateTime(pay.paid_at)}
                                    </td>
                                    <td className="px-3 py-2 font-medium text-foreground">
                                      {FEE_PAYMENT_METHOD_LABEL[pay.method]}
                                    </td>
                                    <td className="px-3 py-2">
                                      <span className="font-mono text-muted-foreground">
                                        {pay.reference || '—'}
                                      </span>
                                      {entry ? (
                                        <>
                                          <span className="mx-1.5 text-muted-foreground">·</span>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSelectedEntryId(entry.id);
                                              setInspectorTab('journal');
                                            }}
                                            className="font-mono font-medium text-forest hover:underline"
                                          >
                                            {entry.entry_no}
                                          </button>
                                        </>
                                      ) : null}
                                    </td>
                                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-foreground">
                                      {formatCurrency(pay.amount, liveDetailTarget.currency)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={
                          paymentsBlocked ||
                          liveDetailTarget.status === 'VOID' ||
                          liveDetailTarget.status === 'PAID' ||
                          balanceOf(liveDetailTarget) <= 0
                        }
                        onClick={() => setOnlinePayTarget(liveDetailTarget)}
                      >
                        <CreditCard className="h-4 w-4" />
                        Pay online
                      </Button>
                      <Button
                        size="sm"
                        className="bg-forest text-on-forest hover:bg-forest-dark"
                        disabled={
                          paymentsBlocked ||
                          liveDetailTarget.status === 'VOID' ||
                          liveDetailTarget.status === 'PAID' ||
                          balanceOf(liveDetailTarget) <= 0
                        }
                        onClick={() => openInspector(liveDetailTarget, 'record-payment')}
                      >
                        <Banknote className="h-4 w-4" />
                        Record payment
                      </Button>
                    </div>
                  </>
                ) : inspectorTab === 'record-payment' ? (
                  <form onSubmit={handlePayment} className="grid grid-cols-1 gap-5 md:grid-cols-12">
                    <div className="space-y-4 md:col-span-7">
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
                            <SelectItem value="MPESA">M-Pesa</SelectItem>
                            <SelectItem value="BANK">Bank</SelectItem>
                            <SelectItem value="CASH">Cash</SelectItem>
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
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>
                            Max{' '}
                            {formatCurrency(balanceOf(liveDetailTarget), liveDetailTarget.currency)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPaymentAmount(
                                  String(Math.round(balanceOf(liveDetailTarget) * 0.5))
                                )
                              }
                              className="rounded border border-border px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-soft"
                            >
                              50%
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPaymentAmount(String(balanceOf(liveDetailTarget)))
                              }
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
                          onClick={() => setInspectorTab('summary')}
                        >
                          Back to summary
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
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Settlement preview
                      </p>
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <span className="text-muted-foreground">Invoice total</span>
                        <span className="font-medium tabular-nums text-foreground">
                          {formatCurrency(liveDetailTarget.total_amount, liveDetailTarget.currency)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-muted-foreground">Already paid</span>
                        <span className="font-medium tabular-nums text-foreground">
                          {formatCurrency(liveDetailTarget.paid_amount, liveDetailTarget.currency)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 border-t border-border pt-2 font-semibold">
                        <span className="text-muted-foreground">Outstanding balance</span>
                        <span className="tabular-nums text-forest">
                          {formatCurrency(balanceOf(liveDetailTarget), liveDetailTarget.currency)}
                        </span>
                      </div>
                    </div>
                  </form>
                ) : (
                  <JournalEntryDetailPanel
                    entry={selectedEntry}
                    lines={selectedEntryLines}
                    accountMap={accountMap}
                    costCentreMap={costCentreMap}
                    periodMap={periodMap}
                    branchName={branchName}
                    currency={displayCurrency}
                    reversalEntry={
                      selectedEntry?.reversed_by_entry_id
                        ? entryMap.get(selectedEntry.reversed_by_entry_id) ?? null
                        : null
                    }
                    onClose={() => setInspectorTab('summary')}
                  />
                )}
              </CardContent>
            </Card>
          ) : null}

          {/* Context Banner if coming from a Fee Plan or Billing Batch */}
          {activeContextFilter ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-mint-strong bg-mint-soft px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-foreground">
                <FileSpreadsheet className="h-4 w-4 text-forest" />
                <span>
                  Showing invoices from <strong>{activeContextFilter.label}</strong>
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearContextFilter}
                className="h-7 px-2 text-xs text-forest hover:text-forest-dark"
              >
                <X className="mr-1 h-3.5 w-3.5" />
                Show all invoices
              </Button>
            </div>
          ) : null}

          {/* Status Sub-tabs & Filter Bar */}
          <Card>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-page p-1"
                  role="tablist"
                  aria-label="Invoice status sub-tabs"
                >
                  {STATUS_TABS.map((tab) => {
                    const active = statusFilter === tab.key;
                    const count = statusCounts[tab.key];
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setStatusFilter(tab.key);
                          invoicesPagination.setPage(1);
                        }}
                        className={cn(
                          'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                          active
                            ? 'bg-card font-semibold text-foreground shadow-xs'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        <span>{tab.label}</span>
                        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex h-9 items-center gap-2 rounded-lg border border-border px-3">
                  <Switch
                    id="past-due-only"
                    checked={pastDueOnly}
                    onCheckedChange={(checked) => {
                      setPastDueOnly(checked);
                      invoicesPagination.setPage(1);
                    }}
                    aria-label="Show past due invoices only"
                  />
                  <Label
                    htmlFor="past-due-only"
                    className="whitespace-nowrap text-xs font-medium text-muted-foreground"
                  >
                    Past due only
                  </Label>
                </div>
              </div>

              <div className="flex flex-col gap-3 md:flex-row md:items-center">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      invoicesPagination.setPage(1);
                    }}
                    placeholder="Search invoice no., student, admission no., class, or fee plan…"
                    className="h-9 px-3 pl-9"
                    aria-label="Search invoices"
                  />
                </div>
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
              </div>
            </CardContent>
          </Card>

          {filteredInvoices.length === 0 ? (
            <EmptyState
              title="No invoices match these filters"
              description="Adjust the search, status, or branch scope, raise an individual invoice, or run bulk term billing from Fee plans."
              action={
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/finance/fees">Open Fee plans</Link>
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => void openCreateTab()}
                    className="bg-forest text-on-forest hover:bg-forest-dark"
                  >
                    <Plus className="h-4 w-4" />
                    New invoice
                  </Button>
                </div>
              }
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <div className="w-full max-w-full overflow-x-auto bg-card">
                  <table className="w-full min-w-[880px] text-sm">
                    <thead>
                      <tr className="border-b border-border bg-page/50 text-left text-xs uppercase tracking-[0.12em] text-muted-foreground">
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Invoice</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">
                          Student &amp; Class
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Total</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Paid</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                          Balance
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Due date</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {invoicesPagination.pageItems.map((invoice) => {
                        const student = studentMap.get(invoice.student_id);
                        const classCtx = studentClassMap.get(invoice.student_id);
                        const origin = invoiceOriginMap.get(invoice.id);
                        const receiptCount = (paymentsByInvoice.get(invoice.id) ?? []).length;
                        const balance = balanceOf(invoice);
                        const pastDue = isUnsettledPastDue(invoice);
                        const canPay =
                          invoice.status !== 'VOID' && invoice.status !== 'PAID' && balance > 0;
                        const canMarkOverdue =
                          (invoice.status === 'ISSUED' || invoice.status === 'PARTIALLY_PAID') &&
                          isPastDue(invoice.due_date);
                        const canVoid = invoice.status !== 'PAID' && invoice.status !== 'VOID';
                        const isInspected = liveDetailTarget?.id === invoice.id;
                        const pctPaid =
                          Number(invoice.total_amount) > 0
                            ? Math.min(
                                100,
                                Math.round(
                                  (Number(invoice.paid_amount) / Number(invoice.total_amount)) * 100
                                )
                              )
                            : 0;

                        return (
                          <tr
                            key={invoice.id}
                            className={cn(
                              'transition-colors hover:bg-muted/40',
                              isInspected && 'bg-mint-soft/40'
                            )}
                          >
                            <td className="whitespace-nowrap px-4 py-3">
                              <button
                                type="button"
                                onClick={() => openInspector(invoice, 'summary')}
                                className="font-mono text-sm font-semibold text-foreground underline-offset-4 hover:text-forest hover:underline"
                              >
                                {invoice.invoice_number}
                              </button>
                              <div className="mt-0.5 text-xs text-muted-foreground">
                                {origin ? (
                                  <span>
                                    {origin.batch.academic_term_name}
                                    {origin.plan ? ` · ${origin.plan.name}` : ''}
                                  </span>
                                ) : (
                                  <span>{branchName(invoice.branch_id)}</span>
                                )}
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="font-medium text-foreground">
                                {student
                                  ? `${student.first_name} ${student.last_name}`
                                  : 'Unknown student'}
                              </div>
                              <div className="mt-0.5 text-xs text-muted-foreground">
                                <span>{student?.admission_number ?? '—'}</span>
                                {classCtx?.classroom ? (
                                  <>
                                    <span className="mx-1.5" aria-hidden="true">
                                      ·
                                    </span>
                                    <span>{classCtx.classroom.name}</span>
                                  </>
                                ) : null}
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-foreground">
                              {formatCurrency(invoice.total_amount, invoice.currency)}
                            </td>

                            <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-muted-foreground">
                              <div>{formatCurrency(invoice.paid_amount, invoice.currency)}</div>
                              {receiptCount > 0 ? (
                                <div className="text-[11px] text-forest">
                                  {pctPaid}% · {receiptCount}{' '}
                                  {receiptCount === 1 ? 'receipt' : 'receipts'}
                                </div>
                              ) : null}
                            </td>

                            <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                              {formatCurrency(balance, invoice.currency)}
                            </td>

                            <td className="whitespace-nowrap px-4 py-3">
                              <div
                                className={cn(
                                  'tabular-nums',
                                  pastDue ? 'font-medium text-cinnabar' : 'text-muted-foreground'
                                )}
                              >
                                {formatDate(invoice.due_date)}
                              </div>
                              {pastDue ? (
                                <div className="text-[11px] text-cinnabar">Past due</div>
                              ) : null}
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
                                  title="View invoice & receipts"
                                  aria-label={`View invoice ${invoice.invoice_number}`}
                                  onClick={() => openInspector(invoice, 'summary')}
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                                {canPay ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 whitespace-nowrap px-2.5 text-xs"
                                    aria-label={`Record payment for ${invoice.invoice_number}`}
                                    onClick={() => openInspector(invoice, 'record-payment')}
                                  >
                                    <Banknote className="mr-1 h-3.5 w-3.5 text-forest" />
                                    Pay
                                  </Button>
                                ) : null}
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      aria-label={`More actions for ${invoice.invoice_number}`}
                                    >
                                      <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                      onClick={() => openInspector(invoice, 'summary')}
                                    >
                                      <Eye className="mr-2 h-3.5 w-3.5" />
                                      View details &amp; receipts
                                    </DropdownMenuItem>
                                    {canPay ? (
                                      <DropdownMenuItem
                                        onClick={() => setOnlinePayTarget(invoice)}
                                      >
                                        <CreditCard className="mr-2 h-3.5 w-3.5" />
                                        Pay online (Stripe &amp; Link)
                                      </DropdownMenuItem>
                                    ) : null}
                                    {receiptCount > 0 ? (
                                      <DropdownMenuItem asChild>
                                        <Link
                                          to={`/finance/payments?search=${encodeURIComponent(invoice.invoice_number)}`}
                                        >
                                          <ArrowUpRight className="mr-2 h-3.5 w-3.5" />
                                          View payments register
                                        </Link>
                                      </DropdownMenuItem>
                                    ) : null}
                                    {canMarkOverdue ? (
                                      <DropdownMenuItem
                                        disabled={statusBusyId === invoice.id}
                                        onClick={() => void handleMarkOverdue(invoice)}
                                      >
                                        <AlertTriangle className="mr-2 h-3.5 w-3.5" />
                                        Mark overdue
                                      </DropdownMenuItem>
                                    ) : null}
                                    {canVoid ? (
                                      <DropdownMenuItem
                                        onClick={() => setVoidTarget(invoice)}
                                        className="text-destructive focus:text-destructive"
                                      >
                                        <Ban className="mr-2 h-3.5 w-3.5" />
                                        Void invoice
                                      </DropdownMenuItem>
                                    ) : null}
                                  </DropdownMenuContent>
                                </DropdownMenu>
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