import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Layers, Receipt, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { getSuggestedTermAmountForStudent } from '@/lib/fee-cycle';
import { getFeePlanTermTotal, orderedTermsForYear } from '@/lib/fee-plans';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  AcademicTerm,
  Classroom,
  Enrollment,
  FeeBillingBatch,
  FeePlan,
  GradeLevel,
  Invoice,
  Student,
} from '@/types/types';

export interface InvoiceTargetScope {
  classroom: Classroom;
  grade?: GradeLevel;
  gradeStreams: Classroom[];
}

type WizardStep = 1 | 2 | 3 | 4;

const WIZARD_STEPS: Array<{
  step: WizardStep;
  label: string;
  subtitle: string;
}> = [
  {
    step: 1,
    label: 'Plan & term',
    subtitle: 'Select the fee plan and term this invoice batch covers.',
  },
  {
    step: 2,
    label: 'Classes & streams',
    subtitle: 'Confirm the classroom or grade streams to include in this batch.',
  },
  {
    step: 3,
    label: 'Fee lines',
    subtitle: 'Choose the billable line items and verify student totals.',
  },
  {
    step: 4,
    label: 'Dates & generate',
    subtitle: 'Set the due date, review the batch summary, and generate invoices.',
  },
];

export interface GenerateTermInvoicesWorkspaceProps {
  feePlans: FeePlan[];
  initialPlanId?: string;
  initialTermId?: string;
  targetScope?: InvoiceTargetScope;
  issuingBlocked?: boolean;
  academicTerms: AcademicTerm[];
  gradeLevels: GradeLevel[];
  classrooms: Classroom[];
  enrollments: Enrollment[];
  students: Student[];
  existingInvoices: Invoice[];
  existingBatches: FeeBillingBatch[];
  currency: string;
  onCancel?: () => void;
  onGenerate: (payload: {
    plan: FeePlan;
    term: AcademicTerm;
    selectedClassroomIds: string[];
    selectedLineKeys: string[];
    dueDate: string;
    status: 'DRAFT' | 'ISSUED';
    note: string;
    autoLinkClassroomIds?: string[];
  }) => Promise<void>;
}

export function GenerateTermInvoicesWorkspace({
  feePlans,
  initialPlanId,
  initialTermId,
  targetScope,
  issuingBlocked = false,
  academicTerms,
  gradeLevels,
  classrooms,
  enrollments,
  students,
  existingInvoices,
  existingBatches,
  currency,
  onCancel,
  onGenerate,
}: GenerateTermInvoicesWorkspaceProps) {
  const activePlans = useMemo(
    () => feePlans.filter((p) => p.status !== 'ARCHIVED'),
    [feePlans]
  );

  const [step, setStep] = useState<WizardStep>(1);
  const [planId, setPlanId] = useState<string>(initialPlanId ?? activePlans[0]?.id ?? '');
  const [termId, setTermId] = useState<string>(initialTermId ?? '');
  const [selectedClassroomIds, setSelectedClassroomIds] = useState<string[]>([]);
  const [selectedLineKeys, setSelectedLineKeys] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState<string>('');
  const [invoiceStatus, setInvoiceStatus] = useState<'ISSUED' | 'DRAFT'>(
    issuingBlocked ? 'DRAFT' : 'ISSUED'
  );
  const [note, setNote] = useState<string>('');
  const [autoLinkUnlinkedStreams, setAutoLinkUnlinkedStreams] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState(false);

  const plan = useMemo(
    () => activePlans.find((p) => p.id === planId) ?? activePlans[0],
    [activePlans, planId]
  );

  const planTerms = useMemo<AcademicTerm[]>(() => {
    if (!plan) return [];
    const real = orderedTermsForYear(academicTerms, plan.academic_year_id);
    if (real.length > 0) return real;
    return plan.termIds.map((id, idx) => ({
      id,
      tenant_id: plan.tenant_id,
      academic_year_id: plan.academic_year_id,
      name: `Term ${idx + 1}`,
      start_date: '',
      end_date: '',
      is_current: idx === 0,
    }));
  }, [plan, academicTerms]);

  const targetScopeKey = useMemo(() => {
    if (!targetScope) return '';
    return `${targetScope.classroom.id}:${targetScope.gradeStreams.map((c) => c.id).join(',')}`;
  }, [targetScope]);

  useEffect(() => {
    const targetPlan =
      activePlans.find((p) => p.id === initialPlanId) ?? activePlans[0];
    if (!targetPlan) return;
    setStep(1);
    setPlanId(targetPlan.id);
    const terms = orderedTermsForYear(academicTerms, targetPlan.academic_year_id);
    const matchedInitialTerm =
      initialTermId && terms.some((t) => t.id === initialTermId) ? initialTermId : undefined;
    const firstTermId =
      matchedInitialTerm ??
      terms.find((t) => t.is_current)?.id ??
      terms[0]?.id ??
      targetPlan.termIds[0] ??
      '';
    setTermId(firstTermId);
    if (targetScope) {
      setSelectedClassroomIds(
        targetScope.gradeStreams.length > 1
          ? targetScope.gradeStreams.map((c) => c.id)
          : [targetScope.classroom.id]
      );
    } else {
      setSelectedClassroomIds([...targetPlan.linkedClassroomIds]);
    }
    setSelectedLineKeys(targetPlan.lineItems.map((l) => l.key));
    setDueDate('');
    setInvoiceStatus(issuingBlocked ? 'DRAFT' : 'ISSUED');
    setNote('');
    setAutoLinkUnlinkedStreams(true);
  }, [
    initialPlanId,
    initialTermId,
    targetScopeKey,
    targetScope,
    activePlans,
    academicTerms,
    issuingBlocked,
  ]);

  const handlePlanChange = (nextPlanId: string) => {
    setPlanId(nextPlanId);
    const nextPlan = activePlans.find((p) => p.id === nextPlanId);
    if (!nextPlan) return;
    const terms = orderedTermsForYear(academicTerms, nextPlan.academic_year_id);
    setTermId(
      terms.find((t) => t.is_current)?.id ?? terms[0]?.id ?? nextPlan.termIds[0] ?? ''
    );
    if (!targetScope) {
      setSelectedClassroomIds([...nextPlan.linkedClassroomIds]);
    }
    setSelectedLineKeys(nextPlan.lineItems.map((l) => l.key));
  };

  const selectedTerm = useMemo(
    () => planTerms.find((t) => t.id === termId) ?? planTerms[0],
    [planTerms, termId]
  );

  const gradeMap = useMemo(
    () => new Map(gradeLevels.map((g) => [g.id, g])),
    [gradeLevels]
  );
  const classroomMap = useMemo(
    () => new Map(classrooms.map((c) => [c.id, c])),
    [classrooms]
  );
  const studentMap = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students]
  );

  const linkedClassrooms = useMemo(() => {
    if (!plan) return [];
    const linkedSet = new Set(plan.linkedClassroomIds);
    return classrooms.filter((c) => linkedSet.has(c.id));
  }, [plan, classrooms]);

  const availableClassrooms = useMemo(() => {
    if (targetScope) {
      return targetScope.gradeStreams;
    }
    return linkedClassrooms;
  }, [targetScope, linkedClassrooms]);

  const assignedPlanByClassroom = useMemo(() => {
    const map = new Map<string, FeePlan>();
    for (const activePlan of activePlans) {
      for (const cid of activePlan.linkedClassroomIds) {
        if (!map.has(cid)) {
          map.set(cid, activePlan);
        }
      }
    }
    return map;
  }, [activePlans]);

  const unlinkedSelectedClassroomIds = useMemo(() => {
    if (!targetScope) return [];
    return selectedClassroomIds.filter((cid) => !assignedPlanByClassroom.has(cid));
  }, [targetScope, selectedClassroomIds, assignedPlanByClassroom]);

  const studentsByClassroom = useMemo(() => {
    const yearId = plan?.academic_year_id;
    const availableSet = new Set(availableClassrooms.map((c) => c.id));
    const yearMatched = yearId
      ? enrollments.filter(
          (enr) =>
            enr.is_active &&
            enr.classroom_id &&
            (availableSet.size === 0 || availableSet.has(enr.classroom_id)) &&
            (!enr.academic_year_id || enr.academic_year_id === yearId)
        )
      : [];
    const scoped =
      yearMatched.length > 0
        ? yearMatched
        : enrollments.filter((enr) => enr.is_active && Boolean(enr.classroom_id));

    const map = new Map<string, Set<string>>();
    for (const enr of scoped) {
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
  }, [enrollments, studentMap, plan?.academic_year_id, availableClassrooms]);

  const alreadyBilledStudentIds = useMemo(() => {
    const billedStudents = new Set<string>();
    if (!plan || !selectedTerm) return billedStudents;
    const batches = existingBatches.filter(
      (b) => b.fee_plan_id === plan.id && b.academic_term_id === selectedTerm.id
    );
    const invIds = new Set(batches.flatMap((b) => b.invoice_ids));
    for (const inv of existingInvoices) {
      if (inv.status !== 'VOID' && invIds.has(inv.id)) {
        billedStudents.add(inv.student_id);
      }
    }
    return billedStudents;
  }, [plan, selectedTerm, existingBatches, existingInvoices]);

  const { selectedStudentCount, alreadyBilledCount, billableStudentCount, totalBatchAmount } =
    useMemo(() => {
      const seenAll = new Set<string>();
      const seenBilled = new Set<string>();
      const seenBillable = new Set<string>();
      let batchSum = 0;

      for (const classId of selectedClassroomIds) {
        const set = studentsByClassroom.get(classId);
        if (!set) continue;
        const cls = classroomMap.get(classId);
        const gradeId = cls?.grade_level_id || targetScope?.grade?.id;
        const classAmount =
          plan && selectedTerm
            ? getSuggestedTermAmountForStudent(plan, selectedTerm.id, gradeId, selectedLineKeys)
            : 0;

        for (const sid of set) {
          seenAll.add(sid);
          if (alreadyBilledStudentIds.has(sid)) {
            seenBilled.add(sid);
            continue;
          }
          if (!seenBillable.has(sid)) {
            seenBillable.add(sid);
            if (classAmount > 0) {
              batchSum += classAmount;
            }
          }
        }
      }

      return {
        selectedStudentCount: seenAll.size,
        alreadyBilledCount: seenBilled.size,
        billableStudentCount: seenBillable.size,
        totalBatchAmount: batchSum,
      };
    }, [
      selectedClassroomIds,
      studentsByClassroom,
      classroomMap,
      targetScope?.grade?.id,
      plan,
      selectedTerm,
      selectedLineKeys,
      alreadyBilledStudentIds,
    ]);

  const referenceGradeId = useMemo(() => {
    if (targetScope) {
      return targetScope.grade?.id ?? targetScope.classroom.grade_level_id;
    }
    const gradeIds = new Set<string>();
    for (const cid of selectedClassroomIds) {
      const g = classroomMap.get(cid)?.grade_level_id;
      if (g) gradeIds.add(g);
    }
    return gradeIds.size === 1 ? Array.from(gradeIds)[0] : undefined;
  }, [targetScope, selectedClassroomIds, classroomMap]);

  const perStudentAmount = useMemo(() => {
    if (!plan || !selectedTerm) return 0;
    return getSuggestedTermAmountForStudent(
      plan,
      selectedTerm.id,
      referenceGradeId,
      selectedLineKeys
    );
  }, [plan, selectedTerm, referenceGradeId, selectedLineKeys]);

  const fullTermAmount =
    plan && selectedTerm ? getFeePlanTermTotal(plan, selectedTerm.id, referenceGradeId) : 0;

  const step1Done = Boolean(plan && selectedTerm);
  const step2Done = selectedClassroomIds.length > 0;
  const step3Done = selectedLineKeys.length > 0 && billableStudentCount > 0 && totalBatchAmount > 0;
  const step4Done = Boolean(dueDate.trim());
  const readyToGenerate =
    step1Done &&
    step2Done &&
    step3Done &&
    step4Done &&
    (!issuingBlocked || invoiceStatus === 'DRAFT');

  const canEnterStep = (targetStep: WizardStep) => {
    if (targetStep === 1) return true;
    if (targetStep === 2) return step1Done;
    if (targetStep === 3) return step1Done && step2Done;
    return step1Done && step2Done && step3Done;
  };

  const canContinueCurrentStep =
    step === 1
      ? step1Done
      : step === 2
        ? step2Done
        : step === 3
          ? step3Done
          : readyToGenerate;

  const handleNextStep = () => {
    if (step === 1 && step1Done) {
      setStep(2);
    } else if (step === 2 && step2Done) {
      setStep(3);
    } else if (step === 3 && step3Done) {
      setStep(4);
    }
  };

  const handleBackStep = () => {
    if (step === 4) setStep(3);
    else if (step === 3) setStep(2);
    else if (step === 2) setStep(1);
  };

  const handleToggleClassroom = (id: string) => {
    setSelectedClassroomIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleLine = (key: string) => {
    setSelectedLineKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleSubmit = async () => {
    if (!plan || !selectedTerm) return;
    if (selectedClassroomIds.length === 0) {
      toast.error('Select at least one class to bill.');
      setStep(2);
      return;
    }
    if (selectedLineKeys.length === 0) {
      toast.error('Select at least one fee line item.');
      setStep(3);
      return;
    }
    if (billableStudentCount === 0) {
      toast.error('No unbilled active students found in the selected classes for this term.');
      setStep(3);
      return;
    }
    if (totalBatchAmount <= 0) {
      toast.error('Selected fee line items total zero for this grade and term.');
      setStep(3);
      return;
    }
    if (!dueDate) {
      toast.error('Set a payment due date before generating invoices.');
      setStep(4);
      return;
    }
    if (issuingBlocked && invoiceStatus !== 'DRAFT') {
      toast.error('Only Draft invoices can be generated while school verification is pending.');
      return;
    }

    setSubmitting(true);
    try {
      await onGenerate({
        plan,
        term: selectedTerm,
        selectedClassroomIds,
        selectedLineKeys,
        dueDate,
        status: invoiceStatus,
        note,
        autoLinkClassroomIds:
          targetScope && autoLinkUnlinkedStreams ? unlinkedSelectedClassroomIds : undefined,
      });
      onCancel?.();
    } finally {
      setSubmitting(false);
    }
  };

  const allGradeStreamsSelected =
    Boolean(targetScope && targetScope.gradeStreams.length > 1) &&
    targetScope!.gradeStreams.every((c) => selectedClassroomIds.includes(c.id));

  const onlyClickedClassroomSelected =
    Boolean(targetScope) &&
    selectedClassroomIds.length === 1 &&
    selectedClassroomIds[0] === targetScope!.classroom.id;

  const currentStepMeta = WIZARD_STEPS.find((s) => s.step === step) ?? WIZARD_STEPS[0];

  const selectedClassNames = useMemo(
    () =>
      selectedClassroomIds
        .map((id) => classroomMap.get(id)?.name)
        .filter((name): name is string => Boolean(name)),
    [selectedClassroomIds, classroomMap]
  );

  return (
    <Card role="region" aria-label="Generate term invoices wizard" className="overflow-hidden">
      {/* Top Wizard Header */}
      <div className="border-b border-border bg-card px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest text-on-forest">
              <Receipt className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-bold tracking-tight text-foreground">
                Generate term invoices wizard
              </h3>
              <p className="truncate text-xs text-muted-foreground">
                Step {step} of 4 · {currentStepMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {plan ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-mint-strong/80 bg-mint-soft px-3 py-1.5 text-xs text-forest">
                <span className="font-semibold">{plan.name}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedTerm?.name ?? 'Term'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium tabular-nums">
                  {targetScope
                    ? `${selectedClassroomIds.length}/${availableClassrooms.length} ${
                        availableClassrooms.length === 1 ? 'class' : 'streams'
                      }`
                    : `${selectedClassroomIds.length} ${
                        selectedClassroomIds.length === 1 ? 'class' : 'classes'
                      }`}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold tabular-nums">
                  {selectedStudentCount} students selected
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* 4-Step Interactive Indicator Bar */}
      <div className="border-b border-border bg-page/50 px-6 py-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WIZARD_STEPS.map((item) => {
            const isActive = step === item.step;
            const isComplete = step > item.step;
            const enabled = canEnterStep(item.step);
            return (
              <button
                key={item.step}
                type="button"
                disabled={!enabled}
                aria-current={isActive ? 'step' : undefined}
                onClick={() => {
                  if (enabled) setStep(item.step);
                }}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors',
                  isActive
                    ? 'bg-mint font-semibold text-forest'
                    : isComplete
                      ? 'text-foreground hover:bg-soft'
                      : 'text-muted-foreground',
                  !enabled && 'cursor-not-allowed opacity-50'
                )}
              >
                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                    isActive || isComplete
                      ? 'bg-forest text-on-forest'
                      : 'border border-border bg-card text-foreground'
                  )}
                >
                  {isComplete ? <Check className="h-3 w-3" /> : item.step}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Focused Step Body */}
      <CardContent className="bg-page/30 p-6">
        {step === 1 ? (
          <div className="mx-auto max-w-3xl space-y-5">
            {targetScope ? (
              <div className="flex items-start gap-3 rounded-xl border border-mint-strong/70 bg-mint-soft/60 px-4 py-3 text-xs text-forest">
                <Layers className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">
                    Invoicing {targetScope.classroom.name}
                    {targetScope.grade ? ` · ${targetScope.grade.name}` : ''}
                    {targetScope.gradeStreams.length > 1
                      ? ` (${targetScope.gradeStreams.length} streams in grade)`
                      : ''}
                  </p>
                  <p className="mt-0.5 text-forest/90">
                    {targetScope.gradeStreams.length > 1
                      ? `All ${targetScope.gradeStreams.length} streams in ${
                          targetScope.grade?.name ?? 'this grade'
                        } (${targetScope.gradeStreams.map((c) => c.name).join(', ')}) will be preselected in Step 2.`
                      : `Students currently enrolled in ${targetScope.classroom.name} will be queued for billing.`}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">Fee plan</Label>
                <Select value={plan?.id ?? ''} onValueChange={handlePlanChange}>
                  <SelectTrigger aria-label="Fee plan">
                    <SelectValue placeholder="Select fee plan" />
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
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">Billing term</Label>
                <Select value={selectedTerm?.id ?? ''} onValueChange={setTermId}>
                  <SelectTrigger aria-label="Billing term">
                    <SelectValue placeholder="Select term" />
                  </SelectTrigger>
                  <SelectContent>
                    {planTerms.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="rounded-lg border border-border bg-page/60 px-3.5 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Academic year &amp; pricing
                </p>
                <p className="mt-0.5 text-sm font-semibold text-foreground">
                  {plan?.academic_year_name ?? '—'} ·{' '}
                  {plan?.pricingMode === 'PER_GRADE' ? 'Per-grade schedule' : 'Uniform schedule'}
                </p>
              </div>
              <div className="rounded-lg border border-mint-strong/70 bg-mint-soft/60 px-3.5 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Full term / student
                </p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-forest">
                  {formatCurrency(fullTermAmount, currency)}
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="mx-auto max-w-3xl space-y-4 rounded-xl border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-foreground">
                  {targetScope
                    ? targetScope.gradeStreams.length > 1
                      ? `${targetScope.grade?.name ?? 'Grade'} streams to bill`
                      : 'Classroom & grade to bill'
                    : 'Classes to bill'}
                </h4>
                <p className="text-xs text-muted-foreground">
                  {targetScope
                    ? targetScope.gradeStreams.length > 1
                      ? `${targetScope.grade?.name ?? 'This grade'} has ${targetScope.gradeStreams.length} streams — post to all streams or narrow to a single classroom.`
                      : `Billing students in ${targetScope.classroom.name}${
                          targetScope.grade ? ` (${targetScope.grade.name})` : ''
                        }.`
                    : `${linkedClassrooms.length} classes linked to this structure — choose who gets an invoice.`}
                </p>
              </div>
              {availableClassrooms.length > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedClassroomIds(
                      selectedClassroomIds.length === availableClassrooms.length
                        ? []
                        : availableClassrooms.map((c) => c.id)
                    )
                  }
                  className="shrink-0 text-xs font-semibold text-forest hover:underline"
                >
                  {selectedClassroomIds.length === availableClassrooms.length
                    ? 'Clear all'
                    : 'Select all'}
                </button>
              ) : null}
            </div>

            {targetScope && targetScope.gradeStreams.length > 1 ? (
              <div className="space-y-2">
                <div
                  className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-page p-1"
                  role="group"
                  aria-label="Grade stream billing scope"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedClassroomIds(targetScope.gradeStreams.map((c) => c.id))
                    }
                    className={cn(
                      'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                      allGradeStreamsSelected
                        ? 'bg-forest text-on-forest'
                        : 'text-muted-foreground hover:bg-card hover:text-foreground'
                    )}
                  >
                    All {targetScope.gradeStreams.length} streams in{' '}
                    {targetScope.grade?.name ?? 'grade'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedClassroomIds([targetScope.classroom.id])}
                    className={cn(
                      'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                      onlyClickedClassroomSelected
                        ? 'bg-forest text-on-forest'
                        : 'text-muted-foreground hover:bg-card hover:text-foreground'
                    )}
                  >
                    Only {targetScope.classroom.name}
                  </button>
                </div>

                {allGradeStreamsSelected ? (
                  <div className="flex items-start gap-2 rounded-lg border border-mint-strong/80 bg-mint-soft/70 px-3 py-2 text-xs text-forest">
                    <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Multi-stream grade: invoices will be posted to all enrolled students across{' '}
                      {targetScope.gradeStreams.map((c) => c.name).join(', ')}.
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}

            {availableClassrooms.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                No classes are linked to this fee plan yet. Link classes under Class links or in
                the plan&apos;s Classes tab first.
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {availableClassrooms.map((cls) => {
                  const checked = selectedClassroomIds.includes(cls.id);
                  const count = studentsByClassroom.get(cls.id)?.size ?? 0;
                  const gradeName = gradeMap.get(cls.grade_level_id)?.name;
                  const assignedStreamPlan = assignedPlanByClassroom.get(cls.id);
                  const linkStatusText = !targetScope
                    ? null
                    : !assignedStreamPlan
                      ? 'Not linked to a plan yet'
                      : assignedStreamPlan.id === plan?.id
                        ? 'Linked to this plan'
                        : `Linked to ${assignedStreamPlan.name}`;

                  return (
                    <label
                      key={cls.id}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors',
                        checked
                          ? 'border-forest bg-mint-soft/60'
                          : 'border-border bg-card hover:bg-soft/40'
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => handleToggleClassroom(cls.id)}
                        />
                        <div>
                          <p className="text-sm font-semibold text-foreground">{cls.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {gradeName ? `${gradeName} · ` : ''}
                            Enrolled students: {count}
                            {linkStatusText ? ` · ${linkStatusText}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-medium tabular-nums text-muted-foreground">
                        {count} {count === 1 ? 'student' : 'students'}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {targetScope && unlinkedSelectedClassroomIds.length > 0 && plan ? (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-page/60 px-3 py-2 text-xs text-foreground">
                <Checkbox
                  checked={autoLinkUnlinkedStreams}
                  onCheckedChange={(val) => setAutoLinkUnlinkedStreams(Boolean(val))}
                />
                <span>
                  Also link {unlinkedSelectedClassroomIds.length} unlinked{' '}
                  {unlinkedSelectedClassroomIds.length === 1 ? 'stream' : 'streams'} in{' '}
                  {targetScope.grade?.name ?? 'this grade'} to <strong>{plan.name}</strong>
                </span>
              </label>
            ) : null}
          </div>
        ) : null}

        {step === 3 ? (
          <div className="mx-auto max-w-3xl space-y-4 rounded-xl border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-foreground">Fee line items</h4>
                <p className="text-xs text-muted-foreground">
                  Select charges to include for {selectedTerm?.name ?? 'this term'}.
                </p>
              </div>
              {plan && plan.lineItems.length > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedLineKeys(
                      selectedLineKeys.length === plan.lineItems.length
                        ? []
                        : plan.lineItems.map((l) => l.key)
                    )
                  }
                  className="text-xs font-semibold text-forest hover:underline"
                >
                  {selectedLineKeys.length === plan.lineItems.length ? 'Clear all' : 'Select all'}
                </button>
              ) : null}
            </div>

            {plan ? (
              <div className="space-y-2.5">
                {plan.lineItems.map((line) => {
                  const checked = selectedLineKeys.includes(line.key);
                  const amount = selectedTerm
                    ? getSuggestedTermAmountForStudent(plan, selectedTerm.id, referenceGradeId, [
                        line.key,
                      ])
                    : 0;
                  return (
                    <label
                      key={line.key}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors',
                        checked
                          ? 'border-forest bg-mint-soft/60'
                          : 'border-border bg-card hover:bg-soft/40'
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => handleToggleLine(line.key)}
                        />
                        <div>
                          <p className="text-sm font-semibold text-foreground">{line.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {line.required ? 'Included by default' : 'Optional line item'}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-semibold tabular-nums text-foreground">
                        {formatCurrency(amount, currency)}
                      </span>
                    </label>
                  );
                })}

                <div className="flex items-center justify-between rounded-lg border border-border bg-page/70 px-3.5 py-2.5 text-xs">
                  <span className="text-muted-foreground">
                    {formatCurrency(perStudentAmount, currency)} / student × {billableStudentCount}{' '}
                    {billableStudentCount === 1 ? 'student' : 'students'}
                  </span>
                  <span className="text-sm font-bold tabular-nums text-foreground">
                    {formatCurrency(totalBatchAmount, currency)}
                  </span>
                </div>

                {alreadyBilledCount > 0 ? (
                  <p className="text-xs font-medium text-forest">
                    {alreadyBilledCount} enrolled student{alreadyBilledCount === 1 ? '' : 's'} in
                    these classes already have a {selectedTerm?.name} invoice for this plan and will
                    be skipped.
                  </p>
                ) : null}

                {billableStudentCount === 0 ? (
                  <p className="rounded-lg border border-error-border bg-error-soft px-3.5 py-2.5 text-xs font-medium text-error">
                    All enrolled students in the selected classes already have a{' '}
                    {selectedTerm?.name ?? 'term'} invoice for this plan, or no active student
                    enrollments were found.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {step === 4 ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-4 rounded-xl border border-border bg-card p-5 lg:col-span-7">
              <div>
                <h4 className="text-sm font-semibold text-foreground">Dates &amp; invoice note</h4>
                <p className="text-xs text-muted-foreground">
                  Due date is required. Parents see the optional note on their student invoice.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="term-invoice-due-date" className="text-xs font-medium">
                    Payment due date
                  </Label>
                  <Input
                    id="term-invoice-due-date"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="term-invoice-status" className="text-xs font-medium">
                    Initial invoice status
                  </Label>
                  <Select
                    value={invoiceStatus}
                    onValueChange={(v) => setInvoiceStatus(v as 'ISSUED' | 'DRAFT')}
                  >
                    <SelectTrigger id="term-invoice-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ISSUED" disabled={issuingBlocked}>
                        Issued{issuingBlocked ? ' (Held until approval)' : ' (ready for payment)'}
                      </SelectItem>
                      <SelectItem value="DRAFT">Draft (review before issuing)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="term-invoice-note" className="text-xs font-medium">
                    Parent invoice note (optional)
                  </Label>
                  <Textarea
                    id="term-invoice-note"
                    rows={3}
                    placeholder="e.g. Pay via M-Pesa Paybill quoting your child's admission number."
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4 rounded-xl border border-mint-strong/80 bg-card p-5 lg:col-span-5">
              <div>
                <h4 className="text-sm font-semibold text-foreground">Summary before posting</h4>
                <p className="text-xs text-muted-foreground">
                  Review batch scope and totals before generating invoices.
                </p>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">Fee plan</dt>
                  <dd className="text-right font-semibold text-foreground">{plan?.name ?? '—'}</dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">Billing term</dt>
                  <dd className="text-right font-semibold text-foreground">
                    {selectedTerm?.name ?? '—'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">Classes / streams</dt>
                  <dd className="text-right font-medium text-foreground">
                    {selectedClassNames.length > 0 ? selectedClassNames.join(', ') : '—'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">Students to invoice</dt>
                  <dd className="text-right font-semibold tabular-nums text-foreground">
                    {billableStudentCount}{' '}
                    {billableStudentCount === 1 ? 'student' : 'students'}
                    {alreadyBilledCount > 0 ? ` (${alreadyBilledCount} already billed skipped)` : ''}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">Payment due date</dt>
                  <dd className="text-right font-medium tabular-nums text-foreground">
                    {dueDate || 'Not set'}
                  </dd>
                </div>
                <div className="border-t border-border pt-2.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-xs font-semibold text-muted-foreground">Total batch value</dt>
                    <dd className="text-lg font-bold tabular-nums text-forest">
                      {formatCurrency(totalBatchAmount, currency)}
                    </dd>
                  </div>
                </div>
              </dl>
            </div>
          </div>
        ) : null}
      </CardContent>

      {/* Wizard Navigation Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-6 py-3.5">
        <div className="flex items-center gap-2">
          {step > 1 ? (
            <Button
              type="button"
              variant="outline"
              onClick={handleBackStep}
              disabled={submitting}
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back
            </Button>
          ) : null}
          {onCancel ? (
            <Button
              type="button"
              variant={step === 1 ? 'outline' : 'ghost'}
              onClick={onCancel}
              disabled={submitting}
            >
              Cancel
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs font-medium text-muted-foreground">
            {step === 2 && !step2Done
              ? 'Select at least one class to bill'
              : step === 3 && !selectedLineKeys.length
                ? 'Select at least one fee line item'
                : step === 3 && billableStudentCount === 0
                  ? 'All selected students are already billed (or no active enrollments)'
                  : step === 3 && totalBatchAmount <= 0
                    ? 'Selected fee lines total zero for this grade and term'
                    : step === 4 && !step4Done
                      ? 'Set a payment due date'
                      : `Ready: ${billableStudentCount} ${
                          billableStudentCount === 1 ? 'invoice' : 'invoices'
                        } (${formatCurrency(totalBatchAmount, currency)})`}
          </p>

          {step < 4 ? (
            <Button
              type="button"
              disabled={!canContinueCurrentStep}
              onClick={handleNextStep}
              className="bg-forest text-on-forest hover:bg-forest-dark"
            >
              {step === 1
                ? 'Continue to classes'
                : step === 2
                  ? 'Continue to fee lines'
                  : 'Continue to dates & generate'}
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          ) : (
            <Button
              type="button"
              disabled={!readyToGenerate || submitting}
              onClick={() => void handleSubmit()}
              className="bg-forest text-on-forest hover:bg-forest-dark"
            >
              <Send className="mr-1.5 h-3.5 w-3.5" />
              {submitting ? 'Generating…' : 'Generate invoices'}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

export interface GenerateTermInvoicesDialogProps extends GenerateTermInvoicesWorkspaceProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GenerateTermInvoicesDialog({
  open,
  onOpenChange,
  ...rest
}: GenerateTermInvoicesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-y-auto p-0 md:max-w-3xl">
        <DialogTitle className="sr-only">Generate term invoices</DialogTitle>
        <DialogDescription className="sr-only">
          Bulk generate student invoices from a fee plan.
        </DialogDescription>
        <GenerateTermInvoicesWorkspace
          {...rest}
          onCancel={() => onOpenChange(false)}
          onGenerate={async (payload) => {
            await rest.onGenerate(payload);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
