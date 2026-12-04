import { useEffect, useMemo, useState } from 'react';
import { Check, Receipt, Send } from 'lucide-react';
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

export interface GenerateTermInvoicesWorkspaceProps {
  feePlans: FeePlan[];
  initialPlanId?: string;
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
  }) => Promise<void>;
}

export function GenerateTermInvoicesWorkspace({
  feePlans,
  initialPlanId,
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

  const [planId, setPlanId] = useState<string>(initialPlanId ?? activePlans[0]?.id ?? '');
  const [termId, setTermId] = useState<string>('');
  const [selectedClassroomIds, setSelectedClassroomIds] = useState<string[]>([]);
  const [selectedLineKeys, setSelectedLineKeys] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState<string>('');
  const [invoiceStatus, setInvoiceStatus] = useState<'ISSUED' | 'DRAFT'>('ISSUED');
  const [note, setNote] = useState<string>('');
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

  useEffect(() => {
    const targetPlan =
      activePlans.find((p) => p.id === initialPlanId) ?? activePlans[0];
    if (!targetPlan) return;
    setPlanId(targetPlan.id);
    const terms = orderedTermsForYear(academicTerms, targetPlan.academic_year_id);
    const firstTermId =
      terms.find((t) => t.is_current)?.id ?? terms[0]?.id ?? targetPlan.termIds[0] ?? '';
    setTermId(firstTermId);
    setSelectedClassroomIds([...targetPlan.linkedClassroomIds]);
    setSelectedLineKeys(targetPlan.lineItems.map((l) => l.key));
    setDueDate('');
    setInvoiceStatus('ISSUED');
    setNote('');
  }, [initialPlanId, activePlans, academicTerms]);

  const handlePlanChange = (nextPlanId: string) => {
    setPlanId(nextPlanId);
    const nextPlan = activePlans.find((p) => p.id === nextPlanId);
    if (!nextPlan) return;
    const terms = orderedTermsForYear(academicTerms, nextPlan.academic_year_id);
    setTermId(terms[0]?.id ?? nextPlan.termIds[0] ?? '');
    setSelectedClassroomIds([...nextPlan.linkedClassroomIds]);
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
  const studentMap = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students]
  );

  const linkedClassrooms = useMemo(() => {
    if (!plan) return [];
    const linkedSet = new Set(plan.linkedClassroomIds);
    return classrooms.filter((c) => linkedSet.has(c.id));
  }, [plan, classrooms]);

  const studentsByClassroom = useMemo(() => {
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
  }, [enrollments, studentMap]);

  const selectedStudentCount = useMemo(() => {
    const seen = new Set<string>();
    for (const classId of selectedClassroomIds) {
      const set = studentsByClassroom.get(classId);
      if (set) {
        for (const sid of set) seen.add(sid);
      }
    }
    return seen.size;
  }, [selectedClassroomIds, studentsByClassroom]);

  const alreadyBilledCount = useMemo(() => {
    if (!plan || !selectedTerm) return 0;
    const batches = existingBatches.filter(
      (b) => b.fee_plan_id === plan.id && b.academic_term_id === selectedTerm.id
    );
    const invIds = new Set(batches.flatMap((b) => b.invoice_ids));
    const billedStudents = new Set(
      existingInvoices
        .filter((inv) => inv.status !== 'VOID' && invIds.has(inv.id))
        .map((inv) => inv.student_id)
    );
    let count = 0;
    for (const classId of selectedClassroomIds) {
      const set = studentsByClassroom.get(classId);
      if (!set) continue;
      for (const sid of set) {
        if (billedStudents.has(sid)) count += 1;
      }
    }
    return count;
  }, [plan, selectedTerm, existingBatches, existingInvoices, selectedClassroomIds, studentsByClassroom]);

  const perStudentAmount = useMemo(() => {
    if (!plan || !selectedTerm) return 0;
    return selectedLineKeys.reduce(
      (sum, key) => sum + Number(plan.termAmounts[key]?.[selectedTerm.id] ?? 0),
      0
    );
  }, [plan, selectedTerm, selectedLineKeys]);

  const fullTermAmount = plan && selectedTerm ? getFeePlanTermTotal(plan, selectedTerm.id) : 0;
  const billableStudentCount = Math.max(0, selectedStudentCount - alreadyBilledCount);
  const totalBatchAmount = perStudentAmount * billableStudentCount;

  const step1Done = Boolean(plan && selectedTerm);
  const step2Done = selectedClassroomIds.length > 0;
  const step3Done = selectedLineKeys.length > 0;
  const step4Done = Boolean(dueDate.trim());
  const readyToGenerate = step1Done && step2Done && step3Done && step4Done && billableStudentCount > 0;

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
      toast.error('Select at least one linked class to bill.');
      return;
    }
    if (selectedLineKeys.length === 0) {
      toast.error('Select at least one fee line item.');
      return;
    }
    if (!dueDate) {
      toast.error('Set a payment due date before generating invoices.');
      return;
    }
    if (billableStudentCount === 0) {
      toast.error('No unbilled active students found in the selected classes for this term.');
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
      });
      onCancel?.();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card role="region" aria-label="Generate term invoices" className="overflow-hidden">
      {/* Top Header */}
      <div className="border-b border-border bg-card px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest text-on-forest">
              <Receipt className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-foreground">Generate term invoices</h3>
              <p className="truncate text-xs text-muted-foreground">
                {plan ? `${plan.name} · ${selectedTerm?.name ?? ''}` : 'Select a fee plan'}
              </p>
            </div>
          </div>

          {plan ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-mint-strong/80 bg-mint-soft px-3 py-2 text-xs text-forest">
              <span className="font-semibold">{plan.name}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedTerm?.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium tabular-nums">{linkedClassrooms.length} linked</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold tabular-nums">
                {selectedStudentCount} students selected
              </span>
            </div>
          ) : null}
        </div>

        {/* 4-Step Progress Strip */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { n: 1, label: 'Structure', done: step1Done },
            { n: 2, label: 'Classes', done: step2Done },
            { n: 3, label: 'Fees', done: step3Done },
            { n: 4, label: 'Dates', done: step4Done },
          ].map((s) => (
            <div
              key={s.n}
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-center',
                s.done
                  ? 'border-mint-strong bg-mint-soft/70 text-forest'
                  : 'border-border bg-page/60 text-muted-foreground'
              )}
            >
              <span
                className={cn(
                  'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                  s.done ? 'bg-forest text-on-forest' : 'border border-border bg-card text-foreground'
                )}
              >
                {s.done ? <Check className="h-3 w-3" /> : s.n}
              </span>
              <span className="text-xs font-medium">{s.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Two-Column Body */}
      <CardContent className="grid grid-cols-1 gap-5 bg-page/30 p-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          {/* 1. Structure & term */}
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-start gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest text-xs font-bold text-on-forest">
                1
              </span>
              <div>
                <h4 className="text-sm font-semibold text-foreground">Structure &amp; term</h4>
                <p className="text-xs text-muted-foreground">
                  Pick what you&apos;re billing and which term the invoice covers.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Fee plan</Label>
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
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Term</Label>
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
              <div className="rounded-lg border border-border bg-page/60 px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Year
                </p>
                <p className="mt-0.5 text-sm font-semibold text-foreground">
                  {plan?.academic_year_name ?? '—'}
                </p>
              </div>
              <div className="rounded-lg border border-mint-strong/70 bg-mint-soft/60 px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Full term / student
                </p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-forest">
                  {formatCurrency(fullTermAmount, currency)}
                </p>
              </div>
            </div>
          </div>

          {/* 2. Classes to bill */}
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest text-xs font-bold text-on-forest">
                  2
                </span>
                <div>
                  <h4 className="text-sm font-semibold text-foreground">Classes to bill</h4>
                  <p className="text-xs text-muted-foreground">
                    {linkedClassrooms.length} classes linked to this structure — choose who gets an
                    invoice.
                  </p>
                </div>
              </div>
              {linkedClassrooms.length > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedClassroomIds(
                      selectedClassroomIds.length === linkedClassrooms.length
                        ? []
                        : linkedClassrooms.map((c) => c.id)
                    )
                  }
                  className="text-xs font-semibold text-forest hover:underline"
                >
                  {selectedClassroomIds.length === linkedClassrooms.length
                    ? 'Clear all'
                    : 'Select all'}
                </button>
              ) : null}
            </div>

            {linkedClassrooms.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                No classes are linked to this fee plan yet. Link classes under Class links or in
                the plan&apos;s Classes tab first.
              </p>
            ) : (
              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {linkedClassrooms.map((cls) => {
                  const checked = selectedClassroomIds.includes(cls.id);
                  const count = studentsByClassroom.get(cls.id)?.size ?? 0;
                  const gradeName = gradeMap.get(cls.grade_level_id)?.name;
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
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          {/* 3. Fee line items */}
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest text-xs font-bold text-on-forest">
                  3
                </span>
                <div>
                  <h4 className="text-sm font-semibold text-foreground">Fee line items</h4>
                  <p className="text-xs text-muted-foreground">
                    Charges for {selectedTerm?.name ?? 'this term'}.
                  </p>
                </div>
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
              <div className="space-y-2">
                {plan.lineItems.map((line) => {
                  const checked = selectedLineKeys.includes(line.key);
                  const amount = selectedTerm
                    ? Number(plan.termAmounts[line.key]?.[selectedTerm.id] ?? 0)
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
              </div>
            ) : null}
          </div>

          {/* 4. Dates & note */}
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-start gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest text-xs font-bold text-on-forest">
                4
              </span>
              <div>
                <h4 className="text-sm font-semibold text-foreground">Dates &amp; note</h4>
                <p className="text-xs text-muted-foreground">
                  Due date is required. Parents see the note on the invoice.
                </p>
              </div>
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
                    <SelectItem value="ISSUED">Issued (ready for payment)</SelectItem>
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
                  rows={2}
                  placeholder="e.g. Pay via M-Pesa Paybill quoting your child's admission number."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>
      </CardContent>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-5 py-3.5">
        <p className="text-xs font-medium text-muted-foreground">
          {!step2Done
            ? 'Select at least one class to bill'
            : !step3Done
              ? 'Select at least one fee line item'
              : billableStudentCount === 0
                ? 'All selected students are already billed (or no active enrollments)'
                : !step4Done
                  ? 'Set a payment due date'
                  : `Ready to generate ${billableStudentCount} invoices (${formatCurrency(
                      totalBatchAmount,
                      currency
                    )})`}
        </p>
        <div className="flex items-center gap-2">
          {onCancel ? (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={submitting}
            >
              Cancel
            </Button>
          ) : null}
          <Button
            type="button"
            disabled={!readyToGenerate || submitting}
            onClick={() => void handleSubmit()}
            className="bg-forest text-on-forest hover:bg-forest-dark"
          >
            <Send className="mr-1.5 h-3.5 w-3.5" />
            {submitting ? 'Generating…' : 'Generate'}
          </Button>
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
