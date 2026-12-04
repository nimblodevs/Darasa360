import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  FileSpreadsheet,
  LayoutGrid,
  Link2,
  MessageSquareText,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { ExportButton } from '@/components/common/ExportButton';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FinanceCycleHeader } from '@/components/finance/FinanceCycleHeader';
import { FinanceAccessDenied, FinanceErrorCard } from '@/components/finance/FinanceShared';
import { FeePlanDetailView } from '@/components/finance/fees/FeePlanDetailView';
import { FeeSetupWorkspace } from '@/components/finance/fees/FeeSetupWizardDialog';
import { GenerateTermInvoicesWorkspace } from '@/components/finance/fees/GenerateTermInvoicesDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
  bulkGenerateTermInvoices,
  fetchAcademicTerms,
  fetchAcademicYears,
  fetchClassrooms,
  fetchEnrollments,
  fetchFeePayments,
  fetchFinanceSettings,
  fetchGradeLevels,
  fetchInvoices,
  fetchStudents,
  saveTenantFeePlansState,
} from '@/lib/api';
import type { ExportColumn } from '@/lib/export';
import {
  analyzeFeePlanClassLinks,
  extractFeePlansState,
  getFeePlanAnnualTotal,
  getFeePlanTermTotal,
  orderedTermsForYear,
} from '@/lib/fee-plans';
import { formatCurrency, formatDate } from '@/lib/format';
import { extractSchoolProfile } from '@/lib/school-profile';
import { cn } from '@/lib/utils';
import type {
  AcademicTerm,
  AcademicYear,
  Classroom,
  Enrollment,
  FeeBillingBatch,
  FeeLetterheadSettings,
  FeePayment,
  FeePlan,
  FeePlanStatus,
  FinanceSettings,
  GradeLevel,
  Invoice,
  Student,
} from '@/types/types';

type PrimaryTab = 'plans' | 'overview' | 'collections' | 'links';
type PlansSubTab = 'all' | 'setup';
type BillingSubTab = 'queue' | 'generate' | 'batches';
type CollectionsSubTab = 'balances' | 'reports';
type BalanceStatusFilter = 'all' | 'owing' | 'cleared';
type LinksSubTab = 'all' | 'attention';

const PRIMARY_TABS: Array<{ key: PrimaryTab; label: string; icon: typeof LayoutGrid }> = [
  { key: 'plans', label: 'Fee plans', icon: FileSpreadsheet },
  { key: 'overview', label: 'Billing', icon: LayoutGrid },
  { key: 'collections', label: 'Balances & reports', icon: Users },
  { key: 'links', label: 'Class links', icon: Link2 },
];

export default function FeePlansPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    tenant,
    can,
    currentBranchId,
    scopedBranches,
    branchName,
    refresh: refreshWorkspace,
  } = useWorkspace();
  const hasAccess = can('finance') || can('invoices');

  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<PrimaryTab>(() => {
    if (initialTabParam === 'overview') return 'overview';
    if (initialTabParam === 'balances' || initialTabParam === 'reports' || initialTabParam === 'collections') {
      return 'collections';
    }
    if (initialTabParam === 'links') return 'links';
    return 'plans';
  });

  const [plansSubTab, setPlansSubTab] = useState<PlansSubTab>('all');
  const [billingSubTab, setBillingSubTab] = useState<BillingSubTab>('queue');
  const [collectionsSubTab, setCollectionsSubTab] = useState<CollectionsSubTab>(() =>
    initialTabParam === 'reports' ? 'reports' : 'balances'
  );
  const [balanceStatusFilter, setBalanceStatusFilter] = useState<BalanceStatusFilter>('all');
  const [linksSubTab, setLinksSubTab] = useState<LinksSubTab>('all');

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [academicTerms, setAcademicTerms] = useState<AcademicTerm[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [feePayments, setFeePayments] = useState<FeePayment[]>([]);
  const [financeSettings, setFinanceSettings] = useState<FinanceSettings | null>(null);
  const [loading, setLoading] = useState(hasAccess);
  const [error, setError] = useState<string | null>(null);

  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [wizardInitialPlan, setWizardInitialPlan] = useState<FeePlan | null>(null);
  const [wizardInitialStep, setWizardInitialStep] = useState<1 | 2 | 3>(1);
  const [billPlanId, setBillPlanId] = useState<string | undefined>(undefined);

  const [searchTerm, setSearchTerm] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | FeePlanStatus>('ALL');
  const [balanceSearch, setBalanceSearch] = useState('');
  const [balanceClassFilter, setBalanceClassFilter] = useState<string>('ALL');

  const { feePlans, feeLetterhead, feeBillingBatches } = useMemo(
    () => extractFeePlansState(tenant),
    [tenant]
  );

  const schoolSnapshot = useMemo(() => extractSchoolProfile(tenant), [tenant]);

  const loadData = useCallback(async () => {
    if (!hasAccess) return;
    setLoading(true);
    setError(null);
    try {
      const [
        nextYears,
        nextTerms,
        nextGrades,
        nextClassrooms,
        nextEnrollments,
        nextStudents,
        nextInvoices,
        nextPayments,
        nextSettings,
      ] = await Promise.all([
        fetchAcademicYears(),
        fetchAcademicTerms(),
        fetchGradeLevels(),
        fetchClassrooms(),
        fetchEnrollments(),
        fetchStudents(),
        fetchInvoices(),
        fetchFeePayments(),
        fetchFinanceSettings(),
      ]);
      setAcademicYears(nextYears);
      setAcademicTerms(nextTerms);
      setGradeLevels(nextGrades);
      setClassrooms(nextClassrooms);
      setEnrollments(nextEnrollments);
      setStudents(nextStudents);
      setInvoices(nextInvoices);
      setFeePayments(nextPayments);
      setFinanceSettings(nextSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load fee plans data.');
    } finally {
      setLoading(false);
    }
  }, [hasAccess]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const currency = useMemo(() => {
    if (currentBranchId !== ALL_BRANCHES) {
      return scopedBranches.find((b) => b.id === currentBranchId)?.currency ?? 'KES';
    }
    return financeSettings?.base_currency ?? scopedBranches[0]?.currency ?? 'KES';
  }, [currentBranchId, scopedBranches, financeSettings]);

  const scopedGrades = useMemo(
    () => gradeLevels.filter((g) => inScope(g.branch_id, currentBranchId)),
    [gradeLevels, currentBranchId]
  );

  const scopedClassrooms = useMemo(
    () => classrooms.filter((c) => inScope(c.branch_id, currentBranchId)),
    [classrooms, currentBranchId]
  );

  const scopedInvoices = useMemo(
    () => invoices.filter((inv) => inScope(inv.branch_id, currentBranchId)),
    [invoices, currentBranchId]
  );

  const scopedStudents = useMemo(
    () => students.filter((s) => inScope(s.branch_id, currentBranchId)),
    [students, currentBranchId]
  );

  const scopedPayments = useMemo(
    () => feePayments.filter((p) => inScope(p.branch_id, currentBranchId)),
    [feePayments, currentBranchId]
  );

  const currentYear = useMemo(
    () => academicYears.find((y) => y.is_current) ?? academicYears[0],
    [academicYears]
  );

  const currentYearTerms = useMemo(
    () => (currentYear ? orderedTermsForYear(academicTerms, currentYear.id) : []),
    [academicTerms, currentYear]
  );

  const linkStats = useMemo(
    () => analyzeFeePlanClassLinks(feePlans, scopedClassrooms),
    [feePlans, scopedClassrooms]
  );

  const selectedPlan = useMemo(
    () => feePlans.find((p) => p.id === selectedPlanId) ?? null,
    [feePlans, selectedPlanId]
  );

  const switchTab = (tab: PrimaryTab) => {
    setActiveTab(tab);
    setSelectedPlanId(null);
    if (tab === 'plans') setPlansSubTab('all');
    if (tab === 'overview') setBillingSubTab('queue');
    setSearchParams(tab === 'plans' ? {} : { tab }, { replace: true });
  };

  const handleOpenNewPlanSetup = () => {
    setWizardInitialPlan(null);
    setWizardInitialStep(1);
    setSelectedPlanId(null);
    setActiveTab('plans');
    setPlansSubTab('setup');
  };

  const handleOpenEditPlan = (plan: FeePlan, step: 1 | 2 | 3 = 1) => {
    setWizardInitialPlan(plan);
    setWizardInitialStep(step);
    setSelectedPlanId(null);
    setActiveTab('plans');
    setPlansSubTab('setup');
  };

  const handleOpenGenerateInvoices = (planId?: string) => {
    setBillPlanId(planId);
    setSelectedPlanId(null);
    setActiveTab('overview');
    setBillingSubTab('generate');
    setSearchParams({ tab: 'overview' }, { replace: true });
  };

  const handleSaveLetterhead = async (next: FeeLetterheadSettings) => {
    if (!tenant) return;
    await saveTenantFeePlansState({
      tenant,
      feePlans,
      feeLetterhead: next,
      feeBillingBatches,
      auditSummary: 'Updated school fee letterhead & payment instructions',
    });
    await refreshWorkspace();
    toast.success('School letterhead saved to school profile.');
  };

  const handleSavePlan = async (plan: FeePlan) => {
    if (!tenant) return;
    const exists = feePlans.some((p) => p.id === plan.id);
    const nextPlans = exists
      ? feePlans.map((p) => (p.id === plan.id ? plan : p))
      : [plan, ...feePlans];

    await saveTenantFeePlansState({
      tenant,
      feePlans: nextPlans,
      feeLetterhead,
      feeBillingBatches,
      auditSummary: `${exists ? 'Updated' : 'Created'} fee plan "${plan.name}"`,
    });
    await refreshWorkspace();
    setPlansSubTab('all');
    setSelectedPlanId(plan.id);
    toast.success(exists ? `Saved changes to "${plan.name}".` : `Fee plan "${plan.name}" created.`);
  };

  const handleUpdatePlan = async (plan: FeePlan, auditSummary?: string) => {
    if (!tenant) return;
    const nextPlans = feePlans.map((p) => (p.id === plan.id ? plan : p));
    await saveTenantFeePlansState({
      tenant,
      feePlans: nextPlans,
      feeLetterhead,
      feeBillingBatches,
      auditSummary: auditSummary ?? `Updated fee plan "${plan.name}"`,
    });
    await refreshWorkspace();
    toast.success('Fee plan updated.');
  };

  const handleDuplicatePlan = async (plan: FeePlan) => {
    if (!tenant) return;
    const nowIso = new Date().toISOString();
    const clone: FeePlan = {
      ...plan,
      id: crypto.randomUUID(),
      name: `${plan.name} (Copy)`,
      linkedClassroomIds: [],
      billedBatchCount: 0,
      lastBilledAt: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    await saveTenantFeePlansState({
      tenant,
      feePlans: [clone, ...feePlans],
      feeLetterhead,
      feeBillingBatches,
      auditSummary: `Duplicated fee plan "${plan.name}"`,
    });
    await refreshWorkspace();
    setSelectedPlanId(clone.id);
    toast.success(`Created copy "${clone.name}".`);
  };

  const handleDeletePlan = async (plan: FeePlan) => {
    if (!tenant) return;
    const nextPlans = feePlans.filter((p) => p.id !== plan.id);
    await saveTenantFeePlansState({
      tenant,
      feePlans: nextPlans,
      feeLetterhead,
      feeBillingBatches,
      auditSummary: `Deleted fee plan "${plan.name}"`,
    });
    await refreshWorkspace();
    setSelectedPlanId(null);
    toast.success(`Deleted fee plan "${plan.name}".`);
  };

  const handleGenerateInvoices = async (payload: {
    plan: FeePlan;
    term: AcademicTerm;
    selectedClassroomIds: string[];
    selectedLineKeys: string[];
    dueDate: string;
    status: 'DRAFT' | 'ISSUED';
    note: string;
  }) => {
    if (!tenant) return;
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
      currency,
      existingPlans: feePlans,
      existingBatches: feeBillingBatches,
    });
    await Promise.all([refreshWorkspace(), loadData()]);
    setBillingSubTab('batches');
    toast.success(
      `Generated ${result.createdCount} ${payload.term.name} ${
        result.createdCount === 1 ? 'invoice' : 'invoices'
      } (${formatCurrency(result.totalAmount, currency)}).`
    );
  };

  const handleAssignClassToPlan = async (classroomId: string, nextPlanId: string) => {
    if (!tenant) return;
    const nextPlans = feePlans.map((p) => {
      const filtered = p.linkedClassroomIds.filter((id) => id !== classroomId);
      if (p.id === nextPlanId) {
        return {
          ...p,
          linkedClassroomIds: [...filtered, classroomId],
          updated_at: new Date().toISOString(),
        };
      }
      return filtered.length !== p.linkedClassroomIds.length
        ? { ...p, linkedClassroomIds: filtered, updated_at: new Date().toISOString() }
        : p;
    });

    await saveTenantFeePlansState({
      tenant,
      feePlans: nextPlans,
      feeLetterhead,
      feeBillingBatches,
      auditSummary: 'Updated classroom fee plan assignment',
    });
    await refreshWorkspace();
    toast.success('Class link updated.');
  };

  // Derived aggregates
  const activePlans = useMemo(() => feePlans.filter((p) => p.status === 'ACTIVE'), [feePlans]);
  const plansWithClasses = useMemo(
    () => feePlans.filter((p) => p.linkedClassroomIds.length > 0),
    [feePlans]
  );
  const unbilledPlans = useMemo(
    () => feePlans.filter((p) => p.status !== 'ARCHIVED' && p.billedBatchCount === 0),
    [feePlans]
  );
  const readyToBillPlans = useMemo(
    () => feePlans.filter((p) => p.status === 'ACTIVE' && p.linkedClassroomIds.length > 0),
    [feePlans]
  );

  const filteredPlans = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return feePlans.filter((plan) => {
      if (yearFilter !== 'ALL' && plan.academic_year_id !== yearFilter) return false;
      if (statusFilter !== 'ALL' && plan.status !== statusFilter) return false;
      if (!q) return true;
      return (
        plan.name.toLowerCase().includes(q) ||
        plan.academic_year_name.toLowerCase().includes(q)
      );
    });
  }, [feePlans, yearFilter, statusFilter, searchTerm]);

  const plansGroupedByYear = useMemo(() => {
    const groups = new Map<string, { yearId: string; yearName: string; plans: FeePlan[] }>();
    for (const plan of filteredPlans) {
      const existing = groups.get(plan.academic_year_id);
      if (existing) {
        existing.plans.push(plan);
      } else {
        groups.set(plan.academic_year_id, {
          yearId: plan.academic_year_id,
          yearName: plan.academic_year_name,
          plans: [plan],
        });
      }
    }
    return Array.from(groups.values());
  }, [filteredPlans]);

  const invoiceTotals = useMemo(() => {
    const live = scopedInvoices.filter((i) => i.status !== 'VOID');
    const billed = live.reduce((s, i) => s + Number(i.total_amount ?? 0), 0);
    const collected = live.reduce((s, i) => s + Number(i.paid_amount ?? 0), 0);
    const outstanding = Math.max(0, billed - collected);
    const rate = billed > 0 ? Math.round((collected / billed) * 100) : 0;
    return { billed, collected, outstanding, rate, count: live.length };
  }, [scopedInvoices]);

  const gradeMap = useMemo(
    () => new Map(gradeLevels.map((g) => [g.id, g])),
    [gradeLevels]
  );
  const classroomMap = useMemo(
    () => new Map(classrooms.map((c) => [c.id, c])),
    [classrooms]
  );

  const studentBalanceRows = useMemo(() => {
    const invByStudent = new Map<string, { billed: number; paid: number; count: number }>();
    for (const inv of scopedInvoices) {
      if (inv.status === 'VOID') continue;
      const cur = invByStudent.get(inv.student_id) ?? { billed: 0, paid: 0, count: 0 };
      cur.billed += Number(inv.total_amount ?? 0);
      cur.paid += Number(inv.paid_amount ?? 0);
      cur.count += 1;
      invByStudent.set(inv.student_id, cur);
    }

    const enrollmentByStudent = new Map<string, Enrollment>();
    for (const enr of enrollments) {
      if (enr.is_active && !enrollmentByStudent.has(enr.student_id)) {
        enrollmentByStudent.set(enr.student_id, enr);
      }
    }

    return scopedStudents
      .filter((s) => s.status === 'ACTIVE' || s.status === 'APPLICANT')
      .map((student) => {
        const enr = enrollmentByStudent.get(student.id);
        const cls = enr?.classroom_id ? classroomMap.get(enr.classroom_id) : undefined;
        const grade = enr?.grade_level_id ? gradeMap.get(enr.grade_level_id) : undefined;
        const agg = invByStudent.get(student.id) ?? { billed: 0, paid: 0, count: 0 };
        const balance = Math.max(0, agg.billed - agg.paid);
        return {
          id: student.id,
          admissionNumber: student.admission_number,
          name: `${student.first_name} ${student.last_name}`,
          classroomId: cls?.id ?? '',
          classroomName: cls?.name ?? 'Unassigned',
          gradeName: grade?.name ?? '—',
          billed: agg.billed,
          paid: agg.paid,
          balance,
          invoiceCount: agg.count,
        };
      });
  }, [scopedStudents, scopedInvoices, enrollments, classroomMap, gradeMap]);

  const filteredBalanceRows = useMemo(() => {
    const q = balanceSearch.trim().toLowerCase();
    return studentBalanceRows.filter((row) => {
      if (balanceClassFilter !== 'ALL' && row.classroomId !== balanceClassFilter) return false;
      if (balanceStatusFilter === 'owing' && row.balance <= 0) return false;
      if (balanceStatusFilter === 'cleared' && !(row.billed > 0 && row.balance === 0)) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.admissionNumber.toLowerCase().includes(q) ||
        row.classroomName.toLowerCase().includes(q)
      );
    });
  }, [studentBalanceRows, balanceClassFilter, balanceStatusFilter, balanceSearch]);

  const classReportRows = useMemo(() => {
    return scopedClassrooms.map((cls) => {
      const grade = gradeMap.get(cls.grade_level_id);
      const rows = studentBalanceRows.filter((r) => r.classroomId === cls.id);
      const billed = rows.reduce((s, r) => s + r.billed, 0);
      const paid = rows.reduce((s, r) => s + r.paid, 0);
      const balance = rows.reduce((s, r) => s + r.balance, 0);
      const rate = billed > 0 ? Math.round((paid / billed) * 100) : 0;
      return {
        id: cls.id,
        className: cls.name,
        gradeName: grade?.name ?? '—',
        studentsCount: rows.length,
        billed,
        paid,
        balance,
        rate,
      };
    });
  }, [scopedClassrooms, gradeMap, studentBalanceRows]);

  const reportExportColumns: ExportColumn<(typeof classReportRows)[number]>[] = [
    { header: 'Class', value: (r) => r.className, width: 22 },
    { header: 'Grade', value: (r) => r.gradeName, width: 16 },
    { header: 'Students', value: (r) => r.studentsCount, width: 12 },
    { header: 'Total Billed', value: (r) => r.billed, width: 16 },
    { header: 'Collected', value: (r) => r.paid, width: 16 },
    { header: 'Balance', value: (r) => r.balance, width: 16 },
    { header: 'Collection %', value: (r) => `${r.rate}%`, width: 14 },
  ];

  const attentionClassrooms = useMemo(() => {
    return scopedClassrooms.filter((cls) => {
      const assignedPlan = feePlans.find(
        (p) => p.status !== 'ARCHIVED' && p.linkedClassroomIds.includes(cls.id)
      );
      return !assignedPlan || linkStats.conflictClassroomIds.has(cls.id);
    });
  }, [scopedClassrooms, feePlans, linkStats.conflictClassroomIds]);

  const displayedClassrooms =
    linksSubTab === 'attention' ? attentionClassrooms : scopedClassrooms;

  const headerTitle =
    PRIMARY_TABS.find((t) => t.key === activeTab)?.label ?? 'Fee plans';

  if (!hasAccess) {
    return <FinanceAccessDenied title="Fee plans &amp; billing" />;
  }

  return (
    <div className="space-y-5">
      <FinanceCycleHeader
        stage="plans"
        title={headerTitle}
        description="Set term fee structures, link classrooms, generate term invoices, and track student balances."
        scopeLabel={branchName(currentBranchId === ALL_BRANCHES ? null : currentBranchId)}
        counts={{
          plans: activePlans.length,
          invoices: invoiceTotals.count,
          payments: scopedPayments.length,
        }}
        actions={
          <Button
            type="button"
            size="sm"
            onClick={handleOpenNewPlanSetup}
            className="whitespace-nowrap bg-forest text-on-forest hover:bg-forest-dark"
          >
            <Plus className="h-4 w-4" />
            New fee plan
          </Button>
        }
        subNav={
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Fee plans sections">
            {PRIMARY_TABS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key;
              const linkBadgeCount =
                linkStats.conflictClassroomIds.size + linkStats.unlinkedClassrooms.length;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => switchTab(item.key)}
                  className={cn(
                    'inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors',
                    isActive
                      ? 'bg-foreground font-semibold text-background'
                      : 'text-muted-foreground hover:bg-soft hover:text-foreground'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                  {item.key === 'links' && linkBadgeCount > 0 ? (
                    <span
                      className={cn(
                        'font-mono text-[11px] font-semibold tabular-nums',
                        isActive ? 'text-background/80' : 'text-cinnabar'
                      )}
                    >
                      {linkBadgeCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        }
      />

      {loading ? (
        <LoadingBlock label="Loading fee plans &amp; billing workspace…" />
      ) : error ? (
        <FinanceErrorCard
          title="Could not load fee plans"
          error={error}
          onRetry={() => void loadData()}
        />
      ) : activeTab === 'plans' ? (
        <div className="space-y-4">
          {!selectedPlan ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex items-center gap-1 rounded-xl border border-border bg-card p-1"
                role="tablist"
                aria-label="Fee plan sub-tabs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={plansSubTab === 'all'}
                  onClick={() => setPlansSubTab('all')}
                  className={cn(
                    'whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                    plansSubTab === 'all'
                      ? 'bg-forest text-on-forest'
                      : 'text-muted-foreground hover:bg-soft hover:text-foreground'
                  )}
                >
                  All plans ({feePlans.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={plansSubTab === 'setup'}
                  onClick={handleOpenNewPlanSetup}
                  className={cn(
                    'whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                    plansSubTab === 'setup'
                      ? 'bg-forest text-on-forest'
                      : 'text-muted-foreground hover:bg-soft hover:text-foreground'
                  )}
                >
                  {wizardInitialPlan ? `Edit: ${wizardInitialPlan.name}` : 'Setup fee plan'}
                </button>
              </div>
            </div>
          ) : null}

          {selectedPlan ? (
            <FeePlanDetailView
              plan={selectedPlan}
              academicTerms={academicTerms}
              gradeLevels={scopedGrades}
              classrooms={scopedClassrooms}
              letterhead={feeLetterhead}
              logoDataUrl={schoolSnapshot.logoDataUrl}
              currency={currency}
              onBack={() => setSelectedPlanId(null)}
              onEditAmounts={() => handleOpenEditPlan(selectedPlan, 2)}
              onBillPlan={() => handleOpenGenerateInvoices(selectedPlan.id)}
              onUpdatePlan={handleUpdatePlan}
              onDuplicatePlan={handleDuplicatePlan}
              onDeletePlan={handleDeletePlan}
            />
          ) : plansSubTab === 'setup' && tenant ? (
            <FeeSetupWorkspace
              tenantId={tenant.id}
              currency={currency}
              academicYears={academicYears}
              academicTerms={academicTerms}
              gradeLevels={scopedGrades}
              classrooms={scopedClassrooms}
              letterhead={feeLetterhead}
              logoDataUrl={schoolSnapshot.logoDataUrl}
              initialPlan={wizardInitialPlan}
              initialStep={wizardInitialStep}
              onSaveLetterhead={handleSaveLetterhead}
              onSavePlan={handleSavePlan}
              onCancel={() => {
                setPlansSubTab('all');
                setWizardInitialPlan(null);
              }}
            />
          ) : feePlans.length === 0 ? (
            <Card>
              <CardContent className="p-0">
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6">
                    <div className="space-y-4">
                      <p className="text-xs font-medium text-muted-foreground">
                        <span>{currentYear?.name ?? String(new Date().getFullYear())}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{currentYearTerms.length > 0 ? currentYearTerms.length : 3} terms</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>No fee plans configured</span>
                      </p>
                      <div>
                        <h2 className="font-editorial text-balance text-3xl font-bold tracking-tight text-foreground">
                          Set this year&apos;s fees
                        </h2>
                        <p className="mt-2 max-w-md text-pretty text-sm leading-relaxed text-muted-foreground">
                          Three quick steps: set the term total, split it into fee lines, then
                          preview the parent letter and save.
                        </p>
                      </div>

                      <div className="pt-2">
                        <Button
                          type="button"
                          size="lg"
                          onClick={handleOpenNewPlanSetup}
                          className="bg-forest px-5 text-sm font-semibold text-on-forest hover:bg-forest-dark"
                        >
                          <FileSpreadsheet className="mr-2 h-4 w-4" />
                          Start fee setup
                          <ArrowRight className="ml-2 h-4 w-4" />
                        </Button>
                        <p className="mt-3 text-xs text-muted-foreground">
                          You can change grades, terms and fee lines at any time before you start
                          billing.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-border bg-page/50 p-6 sm:p-8 lg:col-span-6 lg:border-l lg:border-t-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      How it works
                    </p>
                    <div className="mt-5 space-y-5">
                      <div className="flex items-start gap-3.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-forest text-xs font-bold tabular-nums text-on-forest">
                          1
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-foreground">
                              Set the fee plan
                            </h3>
                            <span className="text-xs font-medium text-forest">· Start here</span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            Choose the grades and the total each student pays in one term.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-card text-xs font-semibold tabular-nums text-muted-foreground">
                          2
                        </span>
                        <div>
                          <h3 className="text-sm font-semibold text-foreground">
                            Split into fee lines
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            Break the total into tuition, lunch, transport and any other charges.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-card text-xs font-semibold tabular-nums text-muted-foreground">
                          3
                        </span>
                        <div>
                          <h3 className="text-sm font-semibold text-foreground">Preview and save</h3>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            Check the term totals and the fee letter, then save the plan.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 flex items-center gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
                      <Link2 className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        After saving, link the plan to classes and generate invoices under Stage 02.
                      </span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              <Card>
                <CardContent className="space-y-4 p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="font-editorial text-2xl font-bold tracking-tight text-foreground">
                        {feePlans.length} fee {feePlans.length === 1 ? 'plan' : 'plans'}
                      </h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {plansGroupedByYear.length} school{' '}
                        {plansGroupedByYear.length === 1 ? 'year' : 'years'} ·{' '}
                        {linkStats.linkedClassroomIds.size}/{scopedClassrooms.length} classes linked
                        · {unbilledPlans.length} awaiting billing
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleOpenNewPlanSetup}
                      className="self-start bg-foreground text-background hover:bg-foreground/90"
                    >
                      <Plus className="mr-1.5 h-4 w-4" />
                      New fee plan
                    </Button>
                  </div>

                  {/* 4-column summary strip */}
                  <div className="grid grid-cols-2 divide-y divide-border rounded-xl border border-border bg-card md:grid-cols-4 md:divide-x md:divide-y-0">
                    <div className="p-3.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Active
                      </p>
                      <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                        {activePlans.length}
                      </p>
                    </div>
                    <div className="p-3.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        With classes
                      </p>
                      <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                        {plansWithClasses.length}
                      </p>
                    </div>
                    <div className="p-3.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Not billed
                      </p>
                      <p className="mt-1.5 text-xl font-bold tabular-nums text-cinnabar">
                        {unbilledPlans.length}
                      </p>
                    </div>
                    <div className="p-3.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Conflicts
                      </p>
                      <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                        {linkStats.conflictClassroomIds.size}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {linkStats.conflictClassroomIds.size === 0
                          ? 'All clear'
                          : 'Resolve in Class links'}
                      </p>
                    </div>
                  </div>

                  {unbilledPlans.length > 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-page/60 px-4 py-2.5 text-xs">
                      <span className="text-muted-foreground">
                        {unbilledPlans.length} fee {unbilledPlans.length === 1 ? 'plan has' : 'plans have'}{' '}
                        no invoices yet.{' '}
                        <button
                          type="button"
                          onClick={() => handleOpenGenerateInvoices(unbilledPlans[0]?.id)}
                          className="font-semibold text-forest hover:underline"
                        >
                          Generate invoices in Billing
                        </button>
                        .
                      </span>
                    </div>
                  ) : null}

                  {/* Filter strip */}
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-page p-1">
                      <button
                        type="button"
                        onClick={() => setYearFilter('ALL')}
                        className={cn(
                          'whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold transition-colors',
                          yearFilter === 'ALL'
                            ? 'bg-card text-foreground shadow-xs'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        All
                      </button>
                      {academicYears.map((yr) => (
                        <button
                          key={yr.id}
                          type="button"
                          onClick={() => setYearFilter(yr.id)}
                          className={cn(
                            'whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold transition-colors',
                            yearFilter === yr.id
                              ? 'bg-card text-foreground shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {yr.name}
                        </button>
                      ))}
                    </div>

                    <div className="relative min-w-0 flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder="Search name or year…"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="h-9 pl-8 text-xs"
                      />
                    </div>

                    <Select
                      value={statusFilter}
                      onValueChange={(v) => setStatusFilter(v as 'ALL' | FeePlanStatus)}
                    >
                      <SelectTrigger className="h-9 w-full text-xs sm:w-36" aria-label="Filter status">
                        <SelectValue placeholder="All status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All status</SelectItem>
                        <SelectItem value="ACTIVE">Active</SelectItem>
                        <SelectItem value="DRAFT">Draft</SelectItem>
                        <SelectItem value="ARCHIVED">Archived</SelectItem>
                      </SelectContent>
                    </Select>

                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Refresh fee plans"
                      onClick={() => void loadData()}
                      className="h-9 w-9 shrink-0"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  {/* Grouped Year Panels */}
                  {plansGroupedByYear.length === 0 ? (
                    <EmptyState
                      title="No fee plans match your filters"
                      description="Clear the search or status filter to see all school fee plans."
                    />
                  ) : (
                    plansGroupedByYear.map((group) => {
                      const isCurrentYr = group.yearId === currentYear?.id;
                      const yrTerms = orderedTermsForYear(academicTerms, group.yearId);
                      const termCount = yrTerms.length || group.plans[0]?.termIds.length || 3;
                      return (
                        <div
                          key={group.yearId}
                          className="overflow-hidden rounded-xl border border-border bg-card"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-page/50 px-4 py-3">
                            <div>
                              <h3 className="text-base font-bold text-foreground">
                                {group.yearName}
                              </h3>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {isCurrentYr ? 'Current year · ' : ''}
                                {group.plans.length} fee{' '}
                                {group.plans.length === 1 ? 'plan' : 'plans'} · {termCount} terms
                              </p>
                            </div>
                            <span className="text-xs font-medium tabular-nums text-forest">
                              {linkStats.linkedClassroomIds.size}/{scopedClassrooms.length} classes
                              linked
                            </span>
                          </div>

                          <div className="overflow-x-auto">
                            <table className="w-full min-w-[600px] text-sm">
                              <thead>
                                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                                  <th className="px-4 py-2.5 font-medium">Plan</th>
                                  <th className="px-4 py-2.5 font-medium">Terms</th>
                                  <th className="px-4 py-2.5 font-medium">Grades</th>
                                  <th className="px-4 py-2.5 font-medium">Billing</th>
                                  <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border/70">
                                {group.plans.map((plan) => {
                                  const annual = getFeePlanAnnualTotal(plan);
                                  return (
                                    <tr
                                      key={plan.id}
                                      onClick={() => setSelectedPlanId(plan.id)}
                                      className="cursor-pointer transition-colors hover:bg-muted/40"
                                    >
                                      <td className="px-4 py-3 font-semibold text-foreground">
                                        <div>{plan.name}</div>
                                        {plan.billedBatchCount > 0 ? (
                                          <div className="mt-0.5 text-xs font-normal text-muted-foreground">
                                            {plan.billedBatchCount} billing{' '}
                                            {plan.billedBatchCount === 1 ? 'batch' : 'batches'}{' '}
                                            generated
                                          </div>
                                        ) : null}
                                      </td>
                                      <td className="px-4 py-3 tabular-nums text-muted-foreground">
                                        {plan.termIds.length}/{termCount} terms
                                      </td>
                                      <td className="px-4 py-3">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-forest">
                                          <CheckCircle2 className="h-3.5 w-3.5" />
                                          {plan.gradeIds.length}{' '}
                                          {plan.gradeIds.length === 1 ? 'grade' : 'grades'} ·{' '}
                                          {plan.linkedClassroomIds.length}{' '}
                                          {plan.linkedClassroomIds.length === 1
                                            ? 'class'
                                            : 'classes'}
                                        </span>
                                      </td>
                                      <td className="px-4 py-3 tabular-nums text-muted-foreground">
                                        1 student ·{' '}
                                        <strong className="font-semibold text-foreground">
                                          {formatCurrency(annual, currency)}
                                        </strong>{' '}
                                        / year
                                      </td>
                                      <td
                                        className="px-4 py-2.5 text-right"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <div className="flex items-center justify-end gap-2">
                                          {plan.billedBatchCount > 0 ? (
                                            <Button
                                              type="button"
                                              variant="ghost"
                                              size="sm"
                                              asChild
                                              className="whitespace-nowrap"
                                            >
                                              <Link
                                                to={`/invoices?plan=${encodeURIComponent(plan.id)}`}
                                              >
                                                Invoices
                                                <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
                                              </Link>
                                            </Button>
                                          ) : null}
                                          <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setSelectedPlanId(plan.id)}
                                            className="whitespace-nowrap"
                                          >
                                            <Link2 className="mr-1.5 h-3.5 w-3.5" />
                                            Manage grades
                                          </Button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {/* Ready to bill callout banner */}
                  {readyToBillPlans.length > 0 ? (
                    <div className="flex flex-col justify-between gap-3 rounded-xl border border-mint-strong bg-mint-soft/70 p-4 sm:flex-row sm:items-center">
                      <div>
                        <p className="text-sm font-semibold text-forest">
                          Ready to bill linked classes
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Generate term invoices inline under Billing when you are ready to charge
                          students.
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleOpenGenerateInvoices(readyToBillPlans[0].id)}
                        className="shrink-0 bg-forest text-on-forest hover:bg-forest-dark"
                      >
                        <LayoutGrid className="mr-1.5 h-3.5 w-3.5" />
                        Create invoices
                      </Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      ) : activeTab === 'overview' ? (
        /* Billing Tab with Sub-tabs */
        <div className="space-y-4">
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1"
            role="tablist"
            aria-label="Billing sub-tabs"
          >
            {(
              [
                { key: 'queue', label: 'Summary & queue' },
                { key: 'generate', label: 'Generate invoices' },
                { key: 'batches', label: `Billing batches (${feeBillingBatches.length})` },
              ] as const
            ).map((sub) => (
              <button
                key={sub.key}
                type="button"
                role="tab"
                aria-selected={billingSubTab === sub.key}
                onClick={() => setBillingSubTab(sub.key)}
                className={cn(
                  'whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                  billingSubTab === sub.key
                    ? 'bg-forest text-on-forest'
                    : 'text-muted-foreground hover:bg-soft hover:text-foreground'
                )}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {billingSubTab === 'generate' ? (
            <GenerateTermInvoicesWorkspace
              feePlans={feePlans}
              initialPlanId={billPlanId ?? readyToBillPlans[0]?.id}
              academicTerms={academicTerms}
              gradeLevels={scopedGrades}
              classrooms={scopedClassrooms}
              enrollments={enrollments}
              students={students}
              existingInvoices={invoices}
              existingBatches={feeBillingBatches}
              currency={currency}
              onCancel={() => setBillingSubTab('queue')}
              onGenerate={handleGenerateInvoices}
            />
          ) : billingSubTab === 'batches' ? (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base font-semibold">Recent billing batches</CardTitle>
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/invoices">Open all invoices</Link>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {feeBillingBatches.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="No billing batches generated yet"
                      description="Run Generate invoices to create student invoices for a term."
                      action={
                        readyToBillPlans.length > 0 ? (
                          <Button
                            size="sm"
                            onClick={() => handleOpenGenerateInvoices(readyToBillPlans[0].id)}
                            className="bg-forest text-on-forest hover:bg-forest-dark"
                          >
                            Generate term invoices
                          </Button>
                        ) : undefined
                      }
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[540px] text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                          <th className="px-4 py-3 font-medium">Term</th>
                          <th className="px-4 py-3 font-medium">Fee plan</th>
                          <th className="px-4 py-3 text-right font-medium">Invoices</th>
                          <th className="px-4 py-3 text-right font-medium">Total billed</th>
                          <th className="px-4 py-3 font-medium">Due date</th>
                          <th className="px-4 py-3 font-medium">Status</th>
                          <th className="px-4 py-3 text-right font-medium">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {feeBillingBatches.map((batch: FeeBillingBatch) => {
                          const batchPlan = feePlans.find((p) => p.id === batch.fee_plan_id);
                          return (
                            <tr key={batch.id} className="hover:bg-muted/40">
                              <td className="px-4 py-3 font-medium text-foreground">
                                {batch.academic_term_name}
                              </td>
                              <td className="px-4 py-3 text-muted-foreground">
                                {batchPlan?.name ?? 'Fee plan'}
                              </td>
                              <td className="px-4 py-3 text-right tabular-nums text-foreground">
                                {batch.invoice_count}
                              </td>
                              <td className="px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                                {formatCurrency(batch.total_amount, currency)}
                              </td>
                              <td className="px-4 py-3 text-muted-foreground">
                                {formatDate(batch.due_date)}
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge
                                  label={batch.status === 'ISSUED' ? 'Issued' : 'Draft'}
                                  tone={batch.status === 'ISSUED' ? 'positive' : 'neutral'}
                                />
                              </td>
                              <td className="px-4 py-3 text-right">
                                <Button variant="ghost" size="sm" asChild className="whitespace-nowrap">
                                  <Link to={`/invoices?batch=${encodeURIComponent(batch.id)}`}>
                                    Open invoices
                                    <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
                                  </Link>
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">
                      Total billed
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
                      {formatCurrency(invoiceTotals.billed, currency)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Across {invoiceTotals.count} live invoices
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">
                      Fees collected
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-forest">
                      {formatCurrency(invoiceTotals.collected, currency)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {invoiceTotals.rate}% collection rate
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">
                      Outstanding arrears
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
                      {formatCurrency(invoiceTotals.outstanding, currency)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">Pending parent settlement</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">
                      Active fee plans
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
                      {activePlans.length}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {feeBillingBatches.length} billing batches run
                    </p>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-base font-semibold">Term billing queue</CardTitle>
                      <p className="text-xs text-muted-foreground">
                        Generate term invoices for any active fee plan with linked classes.
                      </p>
                    </div>
                    {feePlans.length === 0 ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleOpenNewPlanSetup}
                        className="bg-forest text-on-forest hover:bg-forest-dark"
                      >
                        Create first fee plan
                      </Button>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {readyToBillPlans.length === 0 ? (
                    <EmptyState
                      title="No linked fee plans ready to bill"
                      description="Set up a fee plan under Fee plans and link classes to generate student invoices in bulk."
                      action={
                        <Button size="sm" onClick={() => switchTab('plans')}>
                          Go to Fee plans
                        </Button>
                      }
                    />
                  ) : (
                    readyToBillPlans.map((plan) => {
                      const terms = orderedTermsForYear(academicTerms, plan.academic_year_id);
                      const firstTermId = terms[0]?.id ?? plan.termIds[0] ?? '';
                      const perTerm = getFeePlanTermTotal(plan, firstTermId);
                      return (
                        <div
                          key={plan.id}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-page/40 p-4 sm:flex-row sm:items-center"
                        >
                          <div>
                            <p className="text-sm font-semibold text-foreground">{plan.name}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {plan.linkedClassroomIds.length} linked classes ·{' '}
                              {formatCurrency(perTerm, currency)} / term · {plan.billedBatchCount}{' '}
                              term {plan.billedBatchCount === 1 ? 'batch' : 'batches'} generated
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setActiveTab('plans');
                                setPlansSubTab('all');
                                setSelectedPlanId(plan.id);
                              }}
                            >
                              View structure
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => handleOpenGenerateInvoices(plan.id)}
                              className="bg-forest text-on-forest hover:bg-forest-dark"
                            >
                              <Receipt className="mr-1.5 h-3.5 w-3.5" />
                              Generate term invoices
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      ) : activeTab === 'collections' ? (
        /* Balances & Reports Tab with Sub-tabs */
        <div className="space-y-4">
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1"
            role="tablist"
            aria-label="Balances and reports sub-tabs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={collectionsSubTab === 'balances'}
              onClick={() => setCollectionsSubTab('balances')}
              className={cn(
                'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                collectionsSubTab === 'balances'
                  ? 'bg-forest text-on-forest'
                  : 'text-muted-foreground hover:bg-soft hover:text-foreground'
              )}
            >
              <Users className="h-3.5 w-3.5" />
              Student balances
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={collectionsSubTab === 'reports'}
              onClick={() => setCollectionsSubTab('reports')}
              className={cn(
                'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                collectionsSubTab === 'reports'
                  ? 'bg-forest text-on-forest'
                  : 'text-muted-foreground hover:bg-soft hover:text-foreground'
              )}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Class collection report
            </button>
          </div>

          {collectionsSubTab === 'balances' ? (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-base font-semibold">Student fee balances</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Live billed, collected, and outstanding balances across enrolled students.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/communications/sms?audience=OVERDUE_FEES">
                        <MessageSquareText className="mr-1.5 h-3.5 w-3.5" />
                        Send fee reminder SMS
                      </Link>
                    </Button>
                    <Button size="sm" asChild>
                      <Link to="/invoices">Manage invoices</Link>
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-page p-1">
                    {(
                      [
                        { key: 'all', label: 'All students' },
                        { key: 'owing', label: 'Owing / Partial' },
                        { key: 'cleared', label: 'Cleared' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setBalanceStatusFilter(item.key)}
                        className={cn(
                          'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                          balanceStatusFilter === item.key
                            ? 'bg-card font-semibold text-foreground shadow-xs'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search student name, admission no., or class…"
                      value={balanceSearch}
                      onChange={(e) => setBalanceSearch(e.target.value)}
                      className="h-9 pl-9 text-sm"
                    />
                  </div>
                  <Select value={balanceClassFilter} onValueChange={setBalanceClassFilter}>
                    <SelectTrigger className="h-9 w-full sm:w-52">
                      <SelectValue placeholder="All classes" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All classes</SelectItem>
                      {scopedClassrooms.map((cls) => (
                        <SelectItem key={cls.id} value={cls.id}>
                          {cls.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {filteredBalanceRows.length === 0 ? (
                  <EmptyState
                    title="No students match this filter"
                    description="Clear the search or select another class to inspect balances."
                  />
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full min-w-[600px] text-sm">
                      <thead>
                        <tr className="border-b border-border bg-page/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
                          <th className="px-4 py-3 font-medium">Student</th>
                          <th className="px-4 py-3 font-medium">Class</th>
                          <th className="px-4 py-3 text-right font-medium">Billed</th>
                          <th className="px-4 py-3 text-right font-medium">Paid</th>
                          <th className="px-4 py-3 text-right font-medium">Balance</th>
                          <th className="px-4 py-3 font-medium">Status</th>
                          <th className="px-4 py-3 text-right font-medium">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {filteredBalanceRows.map((row) => (
                          <tr key={row.id} className="hover:bg-muted/40">
                            <td className="px-4 py-3">
                              <div className="font-medium text-foreground">{row.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {row.admissionNumber}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-muted-foreground">
                              {row.classroomName}
                              {row.gradeName !== '—' ? ` · ${row.gradeName}` : ''}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {formatCurrency(row.billed, currency)}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                              {formatCurrency(row.paid, currency)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold tabular-nums">
                              {formatCurrency(row.balance, currency)}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge
                                label={
                                  row.billed === 0
                                    ? 'Not billed'
                                    : row.balance === 0
                                      ? 'Cleared'
                                      : row.paid > 0
                                        ? 'Partial'
                                        : 'Owing'
                                }
                                tone={
                                  row.billed === 0
                                    ? 'neutral'
                                    : row.balance === 0
                                      ? 'positive'
                                      : row.paid > 0
                                        ? 'caution'
                                        : 'critical'
                                }
                              />
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Button variant="outline" size="sm" asChild className="whitespace-nowrap">
                                <Link
                                  to={`/invoices?search=${encodeURIComponent(row.admissionNumber)}`}
                                >
                                  {row.balance > 0 ? 'Collect / Invoices' : 'Invoices'}
                                </Link>
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base font-semibold">
                      Class fee collection report
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Collection performance grouped by classroom across active students.
                    </p>
                  </div>
                  <ExportButton
                    filename="class-fee-collection-report"
                    sheetName="Class Collection"
                    columns={reportExportColumns}
                    rows={classReportRows}
                    disabled={classReportRows.length === 0}
                  />
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {classReportRows.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="No classrooms available for reporting"
                      description="Add classrooms and generate term invoices to view class collection performance."
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                          <th className="px-4 py-3 font-medium">Class</th>
                          <th className="px-4 py-3 font-medium">Grade</th>
                          <th className="px-4 py-3 text-right font-medium">Students</th>
                          <th className="px-4 py-3 text-right font-medium">Billed</th>
                          <th className="px-4 py-3 text-right font-medium">Collected</th>
                          <th className="px-4 py-3 text-right font-medium">Balance</th>
                          <th className="px-4 py-3 text-right font-medium">Collection rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {classReportRows.map((row) => (
                          <tr key={row.id} className="hover:bg-muted/40">
                            <td className="px-4 py-3 font-medium text-foreground">{row.className}</td>
                            <td className="px-4 py-3 text-muted-foreground">{row.gradeName}</td>
                            <td className="px-4 py-3 text-right tabular-nums">{row.studentsCount}</td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {formatCurrency(row.billed, currency)}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-forest">
                              {formatCurrency(row.paid, currency)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold tabular-nums">
                              {formatCurrency(row.balance, currency)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold tabular-nums">
                              {row.rate}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        /* Class Links Tab with Sub-tabs */
        <div className="space-y-4">
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1"
            role="tablist"
            aria-label="Class link sub-tabs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={linksSubTab === 'all'}
              onClick={() => setLinksSubTab('all')}
              className={cn(
                'whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                linksSubTab === 'all'
                  ? 'bg-forest text-on-forest'
                  : 'text-muted-foreground hover:bg-soft hover:text-foreground'
              )}
            >
              All classes ({scopedClassrooms.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={linksSubTab === 'attention'}
              onClick={() => setLinksSubTab('attention')}
              className={cn(
                'whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                linksSubTab === 'attention'
                  ? 'bg-forest text-on-forest'
                  : 'text-muted-foreground hover:bg-soft hover:text-foreground'
              )}
            >
              Needs attention ({attentionClassrooms.length})
            </button>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold">
                    Class to fee plan links
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Every active class should belong to one fee plan so bulk term invoicing stays
                    accurate without double-billing conflicts.
                  </p>
                </div>
                {linkStats.conflictClassroomIds.size > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-error-border bg-error-soft px-3 py-1.5 text-xs font-semibold text-error">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {linkStats.conflictClassroomIds.size} class link conflict(s) detected
                  </span>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {displayedClassrooms.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title={
                      linksSubTab === 'attention'
                        ? 'All classrooms are cleanly linked'
                        : 'No classrooms found'
                    }
                    description={
                      linksSubTab === 'attention'
                        ? 'Every active classroom belongs to a single fee plan with zero conflicts.'
                        : 'Create classrooms under Academics -> Classrooms before linking fee plans.'
                    }
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                        <th className="px-4 py-3 font-medium">Classroom</th>
                        <th className="px-4 py-3 font-medium">Grade</th>
                        <th className="px-4 py-3 font-medium">Assigned fee plan</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {displayedClassrooms.map((cls) => {
                        const grade = gradeMap.get(cls.grade_level_id);
                        const assignedPlan = feePlans.find(
                          (p) => p.status !== 'ARCHIVED' && p.linkedClassroomIds.includes(cls.id)
                        );
                        const isConflict = linkStats.conflictClassroomIds.has(cls.id);
                        return (
                          <tr key={cls.id} className="hover:bg-muted/40">
                            <td className="px-4 py-3 font-medium text-foreground">{cls.name}</td>
                            <td className="px-4 py-3 text-muted-foreground">
                              {grade?.name ?? '—'}
                            </td>
                            <td className="px-4 py-2.5">
                              <Select
                                value={assignedPlan?.id ?? 'UNLINKED'}
                                disabled={feePlans.length === 0}
                                onValueChange={(val) =>
                                  void handleAssignClassToPlan(
                                    cls.id,
                                    val === 'UNLINKED' ? '' : val
                                  )
                                }
                              >
                                <SelectTrigger className="h-9 w-64 text-xs">
                                  <SelectValue placeholder="Assign fee plan…" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="UNLINKED">Not linked</SelectItem>
                                  {feePlans
                                    .filter((p) => p.status !== 'ARCHIVED')
                                    .map((p) => (
                                      <SelectItem key={p.id} value={p.id}>
                                        {p.name}
                                      </SelectItem>
                                    ))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge
                                label={
                                  isConflict
                                    ? 'Conflict'
                                    : assignedPlan
                                      ? 'Linked'
                                      : 'Unlinked'
                                }
                                tone={
                                  isConflict ? 'critical' : assignedPlan ? 'positive' : 'caution'
                                }
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
