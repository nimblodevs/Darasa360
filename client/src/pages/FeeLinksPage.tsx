import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Layers,
  Receipt,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PendingApprovalGuardNotice } from '@/components/common/PendingApprovalBanner';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FinanceCycleHeader } from '@/components/finance/FinanceCycleHeader';
import { FinanceAccessDenied, FinanceErrorCard } from '@/components/finance/FinanceShared';
import {
  GenerateTermInvoicesWorkspace,
  type InvoiceTargetScope,
} from '@/components/finance/fees/GenerateTermInvoicesDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
  fetchClassrooms,
  fetchEnrollments,
  fetchFeePayments,
  fetchFinanceSettings,
  fetchGradeLevels,
  fetchInvoices,
  fetchStudents,
  saveTenantFeePlansState,
} from '@/lib/api';
import {
  analyzeFeePlanClassLinks,
  extractFeePlansState,
} from '@/lib/fee-plans';
import { formatCurrency } from '@/lib/format';
import { getTenantApprovalGate } from '@/lib/school-approvals';
import { cn } from '@/lib/utils';
import type {
  AcademicTerm,
  Classroom,
  Enrollment,
  FeeBillingBatch,
  FeePayment,
  FinanceSettings,
  GradeLevel,
  Invoice,
  Student,
} from '@/types/types';

type LinksSubTab = 'all' | 'attention';

interface ActiveInvoiceTarget {
  scope?: InvoiceTargetScope;
  planId?: string;
}

export default function FeeLinksPage() {
  const {
    tenant,
    can,
    canAction,
    currentBranchId,
    scopedBranches,
    branchName,
    refresh: refreshWorkspace,
  } = useWorkspace();
  const hasAccess = can('finance') || can('invoices');
  const canEditLinks =
    hasAccess &&
    (typeof canAction === 'function' ? canAction('finance', 'edit') || canAction('invoices', 'edit') : true);
  const canCreateInvoices =
    hasAccess &&
    (typeof canAction === 'function' ? canAction('invoices', 'add') || canAction('finance', 'add') : true);

  const [linksSubTab, setLinksSubTab] = useState<LinksSubTab>('all');
  const [selectedTermId, setSelectedTermId] = useState<string>('');
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [academicTerms, setAcademicTerms] = useState<AcademicTerm[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [feePayments, setFeePayments] = useState<FeePayment[]>([]);
  const [financeSettings, setFinanceSettings] = useState<FinanceSettings | null>(null);
  const [loading, setLoading] = useState(hasAccess);
  const [error, setError] = useState<string | null>(null);
  const [invoiceTarget, setInvoiceTarget] = useState<ActiveInvoiceTarget | null>(null);

  const { feePlans, feeLetterhead, feeBillingBatches } = useMemo(
    () => extractFeePlansState(tenant),
    [tenant]
  );

  const approvalGate = useMemo(() => getTenantApprovalGate(tenant), [tenant]);
  const issuingBlocked = !approvalGate.canPerform('ISSUE_REAL_INVOICES');

  const loadData = useCallback(async () => {
    if (!hasAccess) return;
    setLoading(true);
    setError(null);
    try {
      const [
        nextGrades,
        nextClassrooms,
        nextEnrollments,
        nextStudents,
        nextTerms,
        nextInvoices,
        nextPayments,
        nextSettings,
      ] = await Promise.all([
        fetchGradeLevels(),
        fetchClassrooms(),
        fetchEnrollments(),
        fetchStudents(),
        fetchAcademicTerms(),
        fetchInvoices(),
        fetchFeePayments(),
        fetchFinanceSettings(),
      ]);
      setGradeLevels(nextGrades);
      setClassrooms(nextClassrooms);
      setEnrollments(nextEnrollments);
      setStudents(nextStudents);
      setAcademicTerms(nextTerms);
      setInvoices(nextInvoices);
      setFeePayments(nextPayments);
      setFinanceSettings(nextSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load classroom fee links.');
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

  const scopedClassrooms = useMemo(
    () => classrooms.filter((c) => inScope(c.branch_id, currentBranchId)),
    [classrooms, currentBranchId]
  );

  const scopedGrades = useMemo(
    () => gradeLevels.filter((g) => inScope(g.branch_id, currentBranchId)),
    [gradeLevels, currentBranchId]
  );

  const scopedInvoices = useMemo(
    () => invoices.filter((inv) => inScope(inv.branch_id, currentBranchId)),
    [invoices, currentBranchId]
  );

  const scopedPayments = useMemo(
    () => feePayments.filter((p) => inScope(p.branch_id, currentBranchId)),
    [feePayments, currentBranchId]
  );

  const activePlans = useMemo(() => feePlans.filter((p) => p.status === 'ACTIVE'), [feePlans]);
  const nonArchivedPlans = useMemo(
    () => feePlans.filter((p) => p.status !== 'ARCHIVED'),
    [feePlans]
  );

  const invoiceTotals = useMemo(() => {
    const live = scopedInvoices.filter((i) => i.status !== 'VOID');
    return { count: live.length };
  }, [scopedInvoices]);

  const linkStats = useMemo(
    () => analyzeFeePlanClassLinks(feePlans, scopedClassrooms),
    [feePlans, scopedClassrooms]
  );

  const gradeMap = useMemo(() => new Map(gradeLevels.map((g) => [g.id, g])), [gradeLevels]);

  const gradeStreamsMap = useMemo(() => {
    const map = new Map<string, Classroom[]>();
    for (const cls of scopedClassrooms) {
      if (!cls.grade_level_id) continue;
      const list = map.get(cls.grade_level_id);
      if (list) {
        list.push(cls);
      } else {
        map.set(cls.grade_level_id, [cls]);
      }
    }
    return map;
  }, [scopedClassrooms]);

  const studentsByClassroom = useMemo(() => {
    const studentMap = new Map(students.map((s) => [s.id, s]));
    const map = new Map<string, Set<string>>();
    for (const enr of enrollments) {
      if (!enr.is_active || !enr.classroom_id) continue;
      const stu = studentMap.get(enr.student_id);
      if (!stu || (stu.status !== 'ACTIVE' && stu.status !== 'APPLICANT')) continue;
      let set = map.get(enr.classroom_id);
      if (!set) {
        set = new Set<string>();
        map.set(enr.classroom_id, set);
      }
      set.add(enr.student_id);
    }
    return map;
  }, [enrollments, students]);

  const termOptions = useMemo<AcademicTerm[]>(() => {
    if (academicTerms.length > 0) {
      return [...academicTerms].sort((a, b) => a.start_date.localeCompare(b.start_date));
    }
    const fallbackPlan = activePlans[0] ?? nonArchivedPlans[0];
    if (!fallbackPlan) return [];
    return fallbackPlan.termIds.map((id, idx) => ({
      id,
      tenant_id: fallbackPlan.tenant_id,
      academic_year_id: fallbackPlan.academic_year_id,
      name: `Term ${idx + 1}`,
      start_date: '',
      end_date: '',
      is_current: idx === 0,
    }));
  }, [academicTerms, activePlans, nonArchivedPlans]);

  const activeTermId = useMemo(() => {
    if (selectedTermId && termOptions.some((t) => t.id === selectedTermId)) {
      return selectedTermId;
    }
    return termOptions.find((t) => t.is_current)?.id ?? termOptions[0]?.id ?? '';
  }, [selectedTermId, termOptions]);

  const activeTermName = useMemo(
    () => termOptions.find((t) => t.id === activeTermId)?.name ?? 'current term',
    [termOptions, activeTermId]
  );

  const classroomBillingMap = useMemo(() => {
    const liveInvoicesById = new Map<string, Invoice>();
    for (const inv of scopedInvoices) {
      if (inv.status !== 'VOID') {
        liveInvoicesById.set(inv.id, inv);
      }
    }

    const sortedBatches = [...feeBillingBatches].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );

    const map = new Map<
      string,
      {
        isInvoiced: boolean;
        invoicedCount: number;
        totalStudents: number;
        latestBatch?: FeeBillingBatch;
      }
    >();

    for (const cls of scopedClassrooms) {
      const assignedPlan = nonArchivedPlans.find((p) => p.linkedClassroomIds.includes(cls.id));
      const classStudents = studentsByClassroom.get(cls.id) ?? new Set<string>();
      const matchingBatches = sortedBatches.filter(
        (b) =>
          (!activeTermId || b.academic_term_id === activeTermId) &&
          (!assignedPlan || b.fee_plan_id === assignedPlan.id) &&
          b.classroom_ids.includes(cls.id)
      );

      const billedStudentIds = new Set<string>();
      let latestBatch: FeeBillingBatch | undefined;
      for (const batch of matchingBatches) {
        let batchHasLiveInvoice = false;
        for (const invId of batch.invoice_ids) {
          const inv = liveInvoicesById.get(invId);
          if (!inv) continue;
          batchHasLiveInvoice = true;
          billedStudentIds.add(inv.student_id);
        }
        if (batchHasLiveInvoice && !latestBatch) {
          latestBatch = batch;
        }
      }

      const totalStudents = classStudents.size;
      const invoicedCount =
        totalStudents > 0
          ? Array.from(classStudents).filter((sid) => billedStudentIds.has(sid)).length
          : billedStudentIds.size;
      const isInvoiced =
        Boolean(latestBatch) &&
        billedStudentIds.size > 0 &&
        (totalStudents === 0 ? true : invoicedCount >= totalStudents);

      map.set(cls.id, {
        isInvoiced,
        invoicedCount,
        totalStudents,
        latestBatch,
      });
    }

    return map;
  }, [
    scopedInvoices,
    feeBillingBatches,
    scopedClassrooms,
    nonArchivedPlans,
    studentsByClassroom,
    activeTermId,
  ]);

  const invoicedClassroomCount = useMemo(
    () =>
      scopedClassrooms.filter((cls) => classroomBillingMap.get(cls.id)?.isInvoiced).length,
    [scopedClassrooms, classroomBillingMap]
  );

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

  const handleAssignClassToPlan = async (classroomId: string, nextPlanId: string) => {
    if (!tenant || !canEditLinks) return;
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

  const handleOpenInvoiceForClassroom = (cls: Classroom) => {
    if (!canCreateInvoices) {
      toast.error('You do not have permission to generate invoices.');
      return;
    }
    if (nonArchivedPlans.length === 0) {
      toast.error('Create a fee plan before generating student invoices.');
      return;
    }

    const grade = gradeMap.get(cls.grade_level_id);
    const gradeStreams = cls.grade_level_id
      ? (gradeStreamsMap.get(cls.grade_level_id) ?? [cls])
      : [cls];

    const assignedPlan = nonArchivedPlans.find((p) => p.linkedClassroomIds.includes(cls.id));
    const siblingStreamPlan = gradeStreams
      .map((stream) => nonArchivedPlans.find((p) => p.linkedClassroomIds.includes(stream.id)))
      .find(Boolean);
    const gradeMatchedPlan = cls.grade_level_id
      ? nonArchivedPlans.find((p) => p.gradeIds.includes(cls.grade_level_id))
      : undefined;

    const resolvedPlan =
      assignedPlan ??
      siblingStreamPlan ??
      gradeMatchedPlan ??
      activePlans[0] ??
      nonArchivedPlans[0];

    setInvoiceTarget({
      scope: {
        classroom: cls,
        grade,
        gradeStreams,
      },
      planId: resolvedPlan?.id,
    });
  };

  const handleOpenBulkLinkedInvoicing = () => {
    if (!canCreateInvoices) {
      toast.error('You do not have permission to generate invoices.');
      return;
    }
    const preferredPlan =
      activePlans.find((p) => p.linkedClassroomIds.length > 0) ??
      nonArchivedPlans.find((p) => p.linkedClassroomIds.length > 0) ??
      activePlans[0] ??
      nonArchivedPlans[0];
    if (!preferredPlan) {
      toast.error('Create a fee plan before generating student invoices.');
      return;
    }
    setInvoiceTarget({ planId: preferredPlan.id });
  };

  if (!hasAccess) {
    return <FinanceAccessDenied title="Class Fee Plan Links" />;
  }

  return (
    <div className="space-y-5">
      <FinanceCycleHeader
        stage="plans"
        title="Class Fee Plan Links"
        description="Link classrooms to active fee plans and invoice students by classroom or across all streams in a grade."
        scopeLabel={branchName(currentBranchId === ALL_BRANCHES ? null : currentBranchId)}
        counts={{
          plans: activePlans.length,
          invoices: invoiceTotals.count,
          payments: scopedPayments.length,
        }}
        actions={
          invoiceTarget ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setInvoiceTarget(null)}
              className="whitespace-nowrap"
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back to class links
            </Button>
          ) : scopedClassrooms.length > 0 && nonArchivedPlans.length > 0 && canCreateInvoices ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleOpenBulkLinkedInvoicing}
              className="whitespace-nowrap"
            >
              <Layers className="mr-1.5 h-4 w-4" />
              Generate term invoices
            </Button>
          ) : null
        }
      />

      <PendingApprovalGuardNotice action="ISSUE_REAL_INVOICES" />

      {loading ? (
        <LoadingBlock label="Loading class fee links…" />
      ) : error ? (
        <FinanceErrorCard
          title="Could not load class fee links"
          error={error}
          onRetry={() => void loadData()}
        />
      ) : invoiceTarget ? (
        <GenerateTermInvoicesWorkspace
          feePlans={feePlans}
          initialPlanId={invoiceTarget.planId}
          initialTermId={activeTermId || undefined}
          targetScope={invoiceTarget.scope}
          issuingBlocked={issuingBlocked}
          academicTerms={academicTerms}
          gradeLevels={scopedGrades.length > 0 ? scopedGrades : gradeLevels}
          classrooms={scopedClassrooms}
          enrollments={enrollments}
          students={students}
          existingInvoices={scopedInvoices}
          existingBatches={feeBillingBatches}
          currency={currency}
          onCancel={() => setInvoiceTarget(null)}
          onGenerate={async (payload) => {
            if (!tenant || !canCreateInvoices) return;
            if (issuingBlocked && payload.status !== 'DRAFT') {
              toast.error(
                approvalGate.blockReason('ISSUE_REAL_INVOICES') ??
                  'Issuing live invoices is disabled until your school is approved. Choose Draft mode instead.'
              );
              return;
            }

            const allowedClassIds = new Set(scopedClassrooms.map((c) => c.id));
            const safeClassroomIds = payload.selectedClassroomIds.filter((id) =>
              allowedClassIds.has(id)
            );
            if (safeClassroomIds.length === 0) {
              toast.error('Select at least one classroom in scope.');
              return;
            }

            const autoLinkIds = (payload.autoLinkClassroomIds ?? []).filter((id) =>
              allowedClassIds.has(id)
            );
            const nowIso = new Date().toISOString();
            const plansForBatch =
              autoLinkIds.length > 0
                ? feePlans.map((p) =>
                    p.id === payload.plan.id
                      ? {
                          ...p,
                          linkedClassroomIds: Array.from(
                            new Set([...p.linkedClassroomIds, ...autoLinkIds])
                          ),
                          updated_at: nowIso,
                        }
                      : p
                  )
                : feePlans;
            const resolvedPlanForBatch =
              plansForBatch.find((p) => p.id === payload.plan.id) ?? payload.plan;

            const result = await bulkGenerateTermInvoices({
              tenant,
              plan: resolvedPlanForBatch,
              term: payload.term,
              classrooms: scopedClassrooms,
              enrollments,
              students,
              selectedClassroomIds: safeClassroomIds,
              selectedLineKeys: payload.selectedLineKeys,
              dueDate: payload.dueDate,
              status: payload.status,
              note: payload.note,
              currency,
              existingPlans: plansForBatch,
              existingBatches: feeBillingBatches,
            });

            await Promise.all([refreshWorkspace(), loadData()]);
            setSelectedTermId(payload.term.id);
            setInvoiceTarget(null);

            if (result.createdCount > 0) {
              const scopeText =
                safeClassroomIds.length > 1
                  ? ` across ${safeClassroomIds.length} ${
                      invoiceTarget.scope ? 'grade streams' : 'classes'
                    }`
                  : '';
              const skippedText =
                result.skippedExistingCount > 0
                  ? ` (${result.skippedExistingCount} already billed skipped)`
                  : '';
              toast.success(
                `Posted ${result.createdCount} ${payload.term.name} ${
                  result.createdCount === 1 ? 'invoice' : 'invoices'
                }${scopeText} (${formatCurrency(result.totalAmount, currency)})${skippedText}.`
              );
            } else if (result.skippedExistingCount > 0) {
              toast.info(
                `All ${result.skippedExistingCount} enrolled students already have a ${payload.term.name} invoice for this plan.`
              );
            } else {
              toast.info('No eligible active students found in the selected classes.');
            }
          }}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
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

            {termOptions.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  {invoicedClassroomCount}/{scopedClassrooms.length} invoiced for {activeTermName}
                </span>
                <Select value={activeTermId} onValueChange={setSelectedTermId}>
                  <SelectTrigger
                    className="h-9 w-40 bg-card text-xs"
                    aria-label="Billing term filter"
                  >
                    <SelectValue placeholder="Select term" />
                  </SelectTrigger>
                  <SelectContent>
                    {termOptions.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </div>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold">
                    Class to fee plan links
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Every active class should belong to one fee plan. Click Invoice on a classroom
                    to open the Generate term invoices wizard—multi-stream grades automatically
                    include all streams.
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
                  <table className="w-full min-w-[680px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                        <th className="px-4 py-3 font-medium">Classroom</th>
                        <th className="px-4 py-3 font-medium">Grade</th>
                        <th className="px-4 py-3 font-medium">Assigned fee plan</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {displayedClassrooms.map((cls) => {
                        const grade = gradeMap.get(cls.grade_level_id);
                        const gradeStreams = cls.grade_level_id
                          ? (gradeStreamsMap.get(cls.grade_level_id) ?? [cls])
                          : [cls];
                        const studentCount = studentsByClassroom.get(cls.id)?.size ?? 0;
                        const assignedPlan = feePlans.find(
                          (p) => p.status !== 'ARCHIVED' && p.linkedClassroomIds.includes(cls.id)
                        );
                        const isConflict = linkStats.conflictClassroomIds.has(cls.id);
                        const billing = classroomBillingMap.get(cls.id);
                        const isInvoiced = Boolean(billing?.isInvoiced);
                        const partialInvoicedCount =
                          !isInvoiced && billing && billing.invoicedCount > 0
                            ? billing.invoicedCount
                            : 0;
                        return (
                          <tr key={cls.id} className="hover:bg-muted/40">
                            <td className="px-4 py-3">
                              <div className="font-medium text-foreground">{cls.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {studentCount} {studentCount === 1 ? 'student' : 'students'}
                                {partialInvoicedCount > 0
                                  ? ` · ${partialInvoicedCount}/${studentCount} invoiced`
                                  : ''}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="text-muted-foreground">{grade?.name ?? '—'}</div>
                              {gradeStreams.length > 1 ? (
                                <div className="text-xs font-medium text-forest">
                                  {gradeStreams.length} streams in grade
                                </div>
                              ) : null}
                            </td>
                            <td className="px-4 py-2.5">
                              <Select
                                value={assignedPlan?.id ?? 'UNLINKED'}
                                disabled={feePlans.length === 0 || !canEditLinks}
                                onValueChange={(val) =>
                                  void handleAssignClassToPlan(
                                    cls.id,
                                    val === 'UNLINKED' ? '' : val
                                  )
                                }
                              >
                                <SelectTrigger
                                  className="h-9 w-64 text-xs"
                                  aria-label={`Assigned fee plan for ${cls.name}`}
                                >
                                  <SelectValue placeholder="Assign fee plan…" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="UNLINKED">Not linked</SelectItem>
                                  {nonArchivedPlans.map((p) => (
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
                            <td className="px-4 py-3 text-right">
                              {isInvoiced ? (
                                <div className="inline-flex items-center justify-end gap-2">
                                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-mint-strong bg-mint-soft px-3 py-1.5 text-xs font-semibold text-forest">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Invoiced
                                  </span>
                                  {billing?.latestBatch ? (
                                    <Link
                                      to={`/invoices?batch=${billing.latestBatch.id}`}
                                      className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-forest hover:underline"
                                    >
                                      View
                                    </Link>
                                  ) : null}
                                </div>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={assignedPlan && !isConflict ? 'default' : 'outline'}
                                  disabled={!canCreateInvoices || nonArchivedPlans.length === 0}
                                  title={
                                    nonArchivedPlans.length === 0
                                      ? 'Create a fee plan before invoicing'
                                      : gradeStreams.length > 1
                                        ? `Invoice all ${gradeStreams.length} streams in ${grade?.name ?? 'this grade'}`
                                        : `Invoice students in ${cls.name}`
                                  }
                                  onClick={() => handleOpenInvoiceForClassroom(cls)}
                                  className={cn(
                                    'whitespace-nowrap',
                                    assignedPlan &&
                                      !isConflict &&
                                      'bg-forest text-on-forest hover:bg-forest-dark'
                                  )}
                                >
                                  <Receipt className="mr-1.5 h-3.5 w-3.5" />
                                  Invoice
                                </Button>
                              )}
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
