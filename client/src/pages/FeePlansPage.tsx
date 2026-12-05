import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  CheckCircle2,
  FileSpreadsheet,
  Link2,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { FinanceCycleHeader } from '@/components/finance/FinanceCycleHeader';
import { FinanceAccessDenied, FinanceErrorCard } from '@/components/finance/FinanceShared';
import { FeePlanDetailView } from '@/components/finance/fees/FeePlanDetailView';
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
  fetchAcademicTerms,
  fetchAcademicYears,
  fetchClassrooms,
  fetchFeePayments,
  fetchFinanceSettings,
  fetchGradeLevels,
  fetchInvoices,
  saveTenantFeePlansState,
} from '@/lib/api';
import {
  analyzeFeePlanClassLinks,
  extractFeePlansState,
  getFeePlanAnnualTotal,
  orderedTermsForYear,
} from '@/lib/fee-plans';
import { formatCurrency } from '@/lib/format';
import { extractSchoolProfile } from '@/lib/school-profile';
import { cn } from '@/lib/utils';
import type {
  AcademicTerm,
  AcademicYear,
  Classroom,
  FeePayment,
  FeePlan,
  FeePlanStatus,
  FinanceSettings,
  GradeLevel,
  Invoice,
} from '@/types/types';
import { toast } from 'sonner';

export default function FeePlansPage() {
  const navigate = useNavigate();
  const {
    tenant,
    can,
    currentBranchId,
    scopedBranches,
    branchName,
    refresh: refreshWorkspace,
  } = useWorkspace();
  const hasAccess = can('finance') || can('invoices');

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [academicTerms, setAcademicTerms] = useState<AcademicTerm[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [feePayments, setFeePayments] = useState<FeePayment[]>([]);
  const [financeSettings, setFinanceSettings] = useState<FinanceSettings | null>(null);
  const [loading, setLoading] = useState(hasAccess);
  const [error, setError] = useState<string | null>(null);

  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | FeePlanStatus>('ALL');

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
        nextInvoices,
        nextPayments,
        nextSettings,
      ] = await Promise.all([
        fetchAcademicYears(),
        fetchAcademicTerms(),
        fetchGradeLevels(),
        fetchClassrooms(),
        fetchInvoices(),
        fetchFeePayments(),
        fetchFinanceSettings(),
      ]);
      setAcademicYears(nextYears);
      setAcademicTerms(nextTerms);
      setGradeLevels(nextGrades);
      setClassrooms(nextClassrooms);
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

  const handleOpenNewPlanSetup = () => {
    navigate('/finance/fees/setup');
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

  const activePlans = useMemo(() => feePlans.filter((p) => p.status === 'ACTIVE'), [feePlans]);
  const plansWithClasses = useMemo(
    () => feePlans.filter((p) => p.linkedClassroomIds.length > 0),
    [feePlans]
  );
  const unbilledPlans = useMemo(
    () => feePlans.filter((p) => p.status !== 'ARCHIVED' && p.billedBatchCount === 0),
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
    return { count: live.length };
  }, [scopedInvoices]);

  if (!hasAccess) {
    return <FinanceAccessDenied title="Fee Plans" />;
  }

  return (
    <div className="space-y-5">
      <FinanceCycleHeader
        stage="plans"
        title="Fee plans"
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
      />

      {loading ? (
        <LoadingBlock label="Loading fee plans…" />
      ) : error ? (
        <FinanceErrorCard
          title="Could not load fee plans"
          error={error}
          onRetry={() => void loadData()}
        />
      ) : selectedPlan ? (
        <FeePlanDetailView
          plan={selectedPlan}
          academicTerms={academicTerms}
          gradeLevels={scopedGrades}
          classrooms={scopedClassrooms}
          letterhead={feeLetterhead}
          logoDataUrl={schoolSnapshot.logoDataUrl}
          currency={currency}
          tenant={tenant}
          branchId={currentBranchId === ALL_BRANCHES ? null : currentBranchId}
          onBack={() => setSelectedPlanId(null)}
          onEditAmounts={() => navigate(`/finance/fees/setup?edit=${selectedPlan.id}&step=2`)}
          onBillPlan={() => navigate('/invoices')}
          onUpdatePlan={handleUpdatePlan}
          onDuplicatePlan={handleDuplicatePlan}
          onDeletePlan={handleDeletePlan}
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
                    After saving, link the plan to classes and generate invoices under Invoices.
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
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
