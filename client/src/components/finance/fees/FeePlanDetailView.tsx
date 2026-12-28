import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  Link2,
  Mail,
  MoreHorizontal,
  Pencil,
  Printer,
  Receipt,
  Trash2,
  Wallet,
} from 'lucide-react';
import { FeeLetterLayoutSelector } from '@/components/finance/fees/FeeLetterLayoutThumb';
import { FeeLetterPreviewDialog } from '@/components/finance/fees/FeeLetterPreviewDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  findSimilarFeeLineAmounts,
  getFeePlanAnnualTotal,
  getFeePlanTermTotal,
  orderedTermsForYear,
} from '@/lib/fee-plans';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  AcademicTerm,
  Classroom,
  FeeLetterLayoutId,
  FeeLetterheadSettings,
  FeePlan,
  GradeLevel,
  Tenant,
} from '@/types/types';

export interface FeePlanDetailViewProps {
  plan: FeePlan;
  academicTerms: AcademicTerm[];
  gradeLevels: GradeLevel[];
  classrooms: Classroom[];
  letterhead: FeeLetterheadSettings;
  logoDataUrl?: string;
  currency: string;
  tenant?: Tenant | null;
  branchId?: string | null;
  onBack: () => void;
  onEditAmounts: () => void;
  onBillPlan: () => void;
  onUpdatePlan: (next: FeePlan, auditSummary?: string) => Promise<void>;
  onDuplicatePlan: (plan: FeePlan) => Promise<void>;
  onDeletePlan: (plan: FeePlan) => Promise<void>;
}

export function FeePlanDetailView({
  plan,
  academicTerms,
  gradeLevels,
  classrooms,
  letterhead,
  logoDataUrl,
  currency,
  tenant,
  branchId,
  onBack,
  onEditAmounts,
  onBillPlan,
  onUpdatePlan,
  onDuplicatePlan,
  onDeletePlan,
}: FeePlanDetailViewProps) {
  const [innerTab, setInnerTab] = useState<'schedule' | 'classes' | 'letter'>('schedule');
  const [showSimilarDetails, setShowSimilarDetails] = useState(false);
  const [showLetterheadDetails, setShowLetterheadDetails] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewModalEmailOpen, setPreviewModalEmailOpen] = useState(false);
  const [previewModalGradeId, setPreviewModalGradeId] = useState<string | null>(null);
  const [selectedGradeId, setSelectedGradeId] = useState<string>(
    plan.letterConfig.defaultGradeId || plan.gradeIds[0] || gradeLevels[0]?.id || ''
  );

  const planTerms = useMemo<AcademicTerm[]>(() => {
    const matched = orderedTermsForYear(academicTerms, plan.academic_year_id);
    if (matched.length > 0) return matched;
    return plan.termIds.map((id, idx) => ({
      id,
      tenant_id: plan.tenant_id,
      academic_year_id: plan.academic_year_id,
      name: `Term ${idx + 1}`,
      start_date: '',
      end_date: '',
      is_current: idx === 0,
    }));
  }, [academicTerms, plan]);

  const planGrades = useMemo(
    () => gradeLevels.filter((g) => plan.gradeIds.includes(g.id)),
    [gradeLevels, plan.gradeIds]
  );

  const gradeMap = useMemo(
    () => new Map(gradeLevels.map((g) => [g.id, g])),
    [gradeLevels]
  );

  const linkedClassrooms = useMemo(() => {
    const linked = new Set(plan.linkedClassroomIds);
    return classrooms.filter((c) => linked.has(c.id));
  }, [classrooms, plan.linkedClassroomIds]);

  const activeGradeId =
    plan.pricingMode === 'PER_GRADE' ? selectedGradeId || plan.gradeIds[0] : undefined;

  const annualTotal = getFeePlanAnnualTotal(plan, activeGradeId);
  const firstTermTotal = planTerms[0] ? getFeePlanTermTotal(plan, planTerms[0].id, activeGradeId) : 0;
  const termTotalsSame = planTerms.every(
    (t) => getFeePlanTermTotal(plan, t.id, activeGradeId) === firstTermTotal
  );

  const similarLines = useMemo(() => findSimilarFeeLineAmounts(plan), [plan]);

  const lineAmount = (lineKey: string, termId: string): number => {
    const source =
      plan.pricingMode === 'PER_GRADE' && activeGradeId && plan.gradeTermAmounts?.[activeGradeId]
        ? plan.gradeTermAmounts[activeGradeId]
        : plan.termAmounts;
    return Number(source[lineKey]?.[termId] ?? 0);
  };

  const handleToggleClassroomLink = async (classroomId: string) => {
    const exists = plan.linkedClassroomIds.includes(classroomId);
    const nextLinked = exists
      ? plan.linkedClassroomIds.filter((id) => id !== classroomId)
      : [...plan.linkedClassroomIds, classroomId];
    await onUpdatePlan(
      {
        ...plan,
        linkedClassroomIds: nextLinked,
        updated_at: new Date().toISOString(),
      },
      `Updated linked classes for ${plan.name}`
    );
  };

  const handleLetterConfigChange = async (
    patch: Partial<FeePlan['letterConfig']>
  ) => {
    await onUpdatePlan(
      {
        ...plan,
        letterConfig: {
          ...plan.letterConfig,
          ...patch,
        },
        updated_at: new Date().toISOString(),
      },
      `Updated parent fee letter configuration for ${plan.name}`
    );
  };

  const allTermsIncluded =
    planTerms.length > 0 &&
    planTerms.every((t) => plan.letterConfig.includedTermIds.includes(t.id));

  const modalGradeObj = gradeMap.get(
    previewModalGradeId || plan.letterConfig.defaultGradeId || selectedGradeId
  );

  const openPreviewModal = (options?: { gradeId?: string; composeEmail?: boolean }) => {
    setPreviewModalGradeId(
      options?.gradeId ?? (plan.letterConfig.defaultGradeId || selectedGradeId)
    );
    setPreviewModalEmailOpen(Boolean(options?.composeEmail));
    setPreviewModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Breadcrumb & Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="shrink-0 whitespace-nowrap text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Fee plans
          </Button>
          <span className="text-muted-foreground/50" aria-hidden="true">
            /
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold tracking-tight text-foreground">
              {plan.name}
            </h2>
            <p className="text-xs text-muted-foreground">
              {plan.academic_year_name} · {linkedClassrooms.length}{' '}
              {linkedClassrooms.length === 1 ? 'class' : 'classes'} · {planTerms.length}/
              {planTerms.length} terms
              {plan.billedBatchCount > 0 ? ` · ${plan.billedBatchCount} billed` : ''}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {plan.billedBatchCount > 0 ? (
            <Button type="button" variant="outline" size="sm" asChild className="whitespace-nowrap">
              <Link to={`/invoices?plan=${encodeURIComponent(plan.id)}`}>
                View invoices
                <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            onClick={onBillPlan}
            className="whitespace-nowrap bg-forest text-on-forest hover:bg-forest-dark"
          >
            <Receipt className="mr-1.5 h-3.5 w-3.5" />
            Bill
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Edit fee amounts"
            onClick={onEditAmounts}
            className="h-9 w-9"
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="More fee plan actions"
                className="h-9 w-9"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => void onDuplicatePlan(plan)}>
                <Copy className="mr-2 h-3.5 w-3.5" />
                Duplicate fee plan
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => void onDeletePlan(plan)}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="mr-2 h-3.5 w-3.5" />
                Delete fee plan
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* 4 Summary KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-start gap-3 p-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-page text-muted-foreground">
              <Wallet className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Annual total
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                {formatCurrency(annualTotal, currency)}
              </p>
              <p className="text-xs text-muted-foreground">{planTerms.length} terms</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-start gap-3 p-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-page text-muted-foreground">
              <Calendar className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Per term
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                {formatCurrency(firstTermTotal, currency)}
              </p>
              <p className="text-xs text-muted-foreground">
                {termTotalsSame ? 'Same every term' : 'Varies by term'}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-start gap-3 p-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-mint-soft text-forest">
              <Link2 className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Classes linked
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                {linkedClassrooms.length}
              </p>
              <p className="text-xs text-muted-foreground">On this fee plan</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-start gap-3 p-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-mint-soft text-forest">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Status
              </p>
              <p className="mt-1 text-lg font-bold text-foreground">
                {linkedClassrooms.length > 0 ? 'Ready' : 'Needs classes'}
              </p>
              <p className="text-xs text-muted-foreground">
                {linkedClassrooms.length > 0
                  ? 'Terms and classes are set'
                  : 'Link classes to generate invoices'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Sub-tabs */}
      <div className="flex w-fit items-center gap-1 rounded-xl border border-border bg-card p-1.5">
        {(
          [
            { key: 'schedule', label: 'Schedule' },
            { key: 'classes', label: 'Classes' },
            { key: 'letter', label: 'Parent letter' },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setInnerTab(t.key)}
            className={cn(
              'whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors',
              innerTab === t.key
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:bg-soft hover:text-foreground'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Main Split Content */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Main Area */}
        <div className={cn(innerTab === 'letter' ? 'lg:col-span-12' : 'lg:col-span-8')}>
          {innerTab === 'schedule' ? (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-semibold">Fee schedule</CardTitle>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatCurrency(firstTermTotal, currency)} per term ·{' '}
                      {termTotalsSame ? 'same every term' : 'varies per term'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        openPreviewModal({
                          gradeId: activeGradeId || selectedGradeId,
                          composeEmail: false,
                        })
                      }
                    >
                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                      Preview fee structure
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        openPreviewModal({
                          gradeId: activeGradeId || selectedGradeId,
                          composeEmail: true,
                        })
                      }
                    >
                      <Mail className="mr-1.5 h-3.5 w-3.5" />
                      Send via email
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={onEditAmounts}>
                      <Pencil className="mr-1.5 h-3.5 w-3.5" />
                      Edit amounts
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {plan.lineItems.length} categories · totals verified ·{' '}
                    {termTotalsSame ? 'same every term' : 'custom per term'}
                  </span>
                  {plan.pricingMode === 'PER_GRADE' && planGrades.length > 0 ? (
                    <Select value={activeGradeId} onValueChange={setSelectedGradeId}>
                      <SelectTrigger className="h-8 w-44 text-xs">
                        <SelectValue placeholder="Filter grade" />
                      </SelectTrigger>
                      <SelectContent>
                        {planGrades.map((g) => (
                          <SelectItem key={g.id} value={g.id}>
                            {g.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : null}
                </div>

                {similarLines.length > 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
                    <button
                      type="button"
                      onClick={() => setShowSimilarDetails((v) => !v)}
                      className="flex w-full items-center justify-between gap-2 text-left font-medium"
                    >
                      <span className="flex items-center gap-2">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        Similar amounts across categories
                      </span>
                      {showSimilarDetails ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {showSimilarDetails ? (
                      <p className="mt-1.5 pl-5 text-[11px] text-amber-900">
                        Categories sharing identical per-term amounts: {similarLines.join(' · ')}.
                        Double-check if any item should have a distinct amount before billing.
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full min-w-[460px] text-sm">
                    <thead>
                      <tr className="border-b border-border bg-page/60 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                        <th className="px-4 py-3 font-medium">Category</th>
                        {planTerms.map((term) => (
                          <th key={term.id} className="px-4 py-3 text-right font-medium">
                            <div>{term.name}</div>
                            <div className="mt-0.5 font-semibold text-forest">
                              {formatCurrency(
                                getFeePlanTermTotal(plan, term.id, activeGradeId),
                                currency
                              )}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {plan.lineItems.map((line) => (
                        <tr key={line.key} className="hover:bg-muted/30">
                          <td className="px-4 py-2.5 font-medium text-foreground">{line.label}</td>
                          {planTerms.map((term) => (
                            <td
                              key={term.id}
                              className="px-4 py-2.5 text-right font-semibold tabular-nums text-foreground"
                            >
                              {formatCurrency(lineAmount(line.key, term.id), currency)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-border bg-page/80 font-bold">
                        <td className="px-4 py-3 text-xs uppercase tracking-wider text-muted-foreground">
                          Term total
                        </td>
                        {planTerms.map((term) => (
                          <td
                            key={term.id}
                            className="px-4 py-3 text-right tabular-nums text-foreground"
                          >
                            {formatCurrency(
                              getFeePlanTermTotal(plan, term.id, activeGradeId),
                              currency
                            )}
                          </td>
                        ))}
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <div className="flex flex-col items-end gap-1 text-xs">
                  <p className="font-semibold text-foreground">
                    School year total{' '}
                    <span className="tabular-nums text-forest">
                      {formatCurrency(annualTotal, currency)} ✓
                    </span>
                  </p>
                  <p className="text-forest">✓ Year total = sum of term totals</p>
                </div>
              </CardContent>
            </Card>
          ) : innerTab === 'classes' ? (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base font-semibold">Manage linked classes</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Choose which classrooms are billed under this fee plan.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const matching = classrooms
                        .filter((c) => plan.gradeIds.includes(c.grade_level_id))
                        .map((c) => c.id);
                      void onUpdatePlan(
                        {
                          ...plan,
                          linkedClassroomIds: matching,
                          updated_at: new Date().toISOString(),
                        },
                        `Linked all ${matching.length} matching classes to ${plan.name}`
                      );
                    }}
                  >
                    Link matching grades
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {classrooms.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No classrooms registered yet. Create classrooms in Academics first.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {classrooms.map((cls) => {
                      const linked = plan.linkedClassroomIds.includes(cls.id);
                      const grade = gradeMap.get(cls.grade_level_id);
                      return (
                        <label
                          key={cls.id}
                          className={cn(
                            'flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-colors',
                            linked
                              ? 'border-forest bg-mint-soft/70'
                              : 'border-border bg-card hover:bg-soft/40'
                          )}
                        >
                          <div className="flex items-center gap-2.5">
                            <Checkbox
                              checked={linked}
                              onCheckedChange={() => void handleToggleClassroomLink(cls.id)}
                            />
                            <div>
                              <p className="font-semibold text-foreground">{cls.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {grade?.name ?? 'Unassigned grade'}
                              </p>
                            </div>
                          </div>
                          {linked ? (
                            <span className="text-[11px] font-semibold text-forest">Linked</span>
                          ) : null}
                        </label>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold">
                    Parent fee structure letter
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Grade
                      </p>
                      <Select
                        value={plan.letterConfig.defaultGradeId || selectedGradeId}
                        onValueChange={(val) => void handleLetterConfigChange({ defaultGradeId: val })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select grade" />
                        </SelectTrigger>
                        <SelectContent>
                          {planGrades.map((g) => (
                            <SelectItem key={g.id} value={g.id}>
                              {g.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Terms
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handleLetterConfigChange({
                              includedTermIds: allTermsIncluded
                                ? [planTerms[0].id]
                                : planTerms.map((t) => t.id),
                            })
                          }
                          className={cn(
                            'rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                            allTermsIncluded
                              ? 'border-forest bg-forest text-on-forest'
                              : 'border-border bg-card text-foreground'
                          )}
                        >
                          All terms
                        </button>
                        {planTerms.map((term) => {
                          const included = plan.letterConfig.includedTermIds.includes(term.id);
                          return (
                            <button
                              key={term.id}
                              type="button"
                              onClick={() => {
                                const prev = plan.letterConfig.includedTermIds;
                                const next = included
                                  ? prev.length > 1
                                    ? prev.filter((id) => id !== term.id)
                                    : prev
                                  : [...prev, term.id];
                                void handleLetterConfigChange({ includedTermIds: next });
                              }}
                              className={cn(
                                'rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                                included
                                  ? 'border-forest bg-forest text-on-forest'
                                  : 'border-border bg-card text-foreground'
                              )}
                            >
                              {term.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Letter layout
                    </p>
                    <FeeLetterLayoutSelector
                      value={plan.letterConfig.layout}
                      onChange={(layout: FeeLetterLayoutId) =>
                        void handleLetterConfigChange({ layout })
                      }
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openPreviewModal({ composeEmail: false })}
                      className="bg-foreground text-background hover:bg-foreground/90"
                    >
                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                      Preview letter
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openPreviewModal({ composeEmail: true })}
                    >
                      <Mail className="mr-1.5 h-3.5 w-3.5" />
                      Send via email
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        openPreviewModal({ composeEmail: false });
                        setTimeout(() => window.print(), 50);
                      }}
                    >
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                      Print
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>

        {/* Right Sidebar (Linked classes + Parent letter quick panel) */}
        {innerTab !== 'letter' ? (
          <div className="space-y-4 lg:col-span-4">
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm font-semibold">Linked classes</CardTitle>
                    <p className="text-xs text-muted-foreground">{linkedClassrooms.length}</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setInnerTab('classes')}
                  >
                    <Link2 className="mr-1.5 h-3.5 w-3.5" />
                    Manage grades
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {linkedClassrooms.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No classes linked yet. Click Manage grades to link classrooms.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {linkedClassrooms.map((cls) => (
                      <Link
                        key={cls.id}
                        to={`/invoices?search=${encodeURIComponent(cls.name)}`}
                        title={`View invoices for ${cls.name}`}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-page/60 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-forest hover:bg-mint-soft hover:text-forest"
                      >
                        {cls.name}
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Parent letter</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Grade, terms, layout — Preview, Email, or Print
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-xl border border-border bg-page/50 p-3">
                  <button
                    type="button"
                    onClick={() => setShowLetterheadDetails((v) => !v)}
                    className="flex w-full items-center justify-between text-left text-xs"
                  >
                    <span>
                      <strong className="font-semibold text-foreground">School letterhead</strong>{' '}
                      <span className="uppercase text-muted-foreground">
                        {letterhead.schoolName}
                      </span>
                    </span>
                    {showLetterheadDetails ? (
                      <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                  </button>
                  {showLetterheadDetails ? (
                    <div className="mt-2 space-y-1 border-t border-border pt-2 text-[11px] text-muted-foreground">
                      <p>{letterhead.postalAddress}</p>
                      <p>{letterhead.mpesaPaybill}</p>
                      <p>{letterhead.bankDetails}</p>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Grade
                  </p>
                  <Select
                    value={plan.letterConfig.defaultGradeId || selectedGradeId}
                    onValueChange={(val) => void handleLetterConfigChange({ defaultGradeId: val })}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Select grade" />
                    </SelectTrigger>
                    <SelectContent>
                      {planGrades.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Terms
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void handleLetterConfigChange({
                          includedTermIds: allTermsIncluded
                            ? [planTerms[0].id]
                            : planTerms.map((t) => t.id),
                        })
                      }
                      className={cn(
                        'rounded-md border px-2 py-1 text-xs font-semibold',
                        allTermsIncluded
                          ? 'border-forest bg-forest text-on-forest'
                          : 'border-border bg-card text-foreground'
                      )}
                    >
                      All terms
                    </button>
                    {planTerms.map((term) => {
                      const active = plan.letterConfig.includedTermIds.includes(term.id);
                      return (
                        <button
                          key={term.id}
                          type="button"
                          onClick={() => {
                            const prev = plan.letterConfig.includedTermIds;
                            const next = active
                              ? prev.length > 1
                                ? prev.filter((id) => id !== term.id)
                                : prev
                              : [...prev, term.id];
                            void handleLetterConfigChange({ includedTermIds: next });
                          }}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold',
                            active
                              ? 'border-forest bg-forest text-on-forest'
                              : 'border-border bg-card text-foreground'
                          )}
                        >
                          {term.name} {active ? <Check className="h-3 w-3" /> : null}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Letter layout
                  </p>
                  <FeeLetterLayoutSelector
                    compact
                    value={plan.letterConfig.layout}
                    onChange={(layout) => void handleLetterConfigChange({ layout })}
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => openPreviewModal({ composeEmail: false })}
                    className="flex-1 bg-foreground text-background hover:bg-foreground/90"
                  >
                    <Eye className="mr-1.5 h-3.5 w-3.5" />
                    Preview
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openPreviewModal({ composeEmail: true })}
                    className="flex-1"
                  >
                    <Mail className="mr-1.5 h-3.5 w-3.5" />
                    Send via email
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      openPreviewModal({ composeEmail: false });
                      setTimeout(() => window.print(), 50);
                    }}
                  >
                    <Printer className="mr-1.5 h-3.5 w-3.5" />
                    Print
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}
      </div>

      <FeeLetterPreviewDialog
        open={previewModalOpen}
        onOpenChange={setPreviewModalOpen}
        plan={plan}
        grade={modalGradeObj}
        terms={planTerms}
        letterhead={letterhead}
        logoDataUrl={logoDataUrl}
        currency={currency}
        tenant={tenant}
        branchId={branchId}
        initialShowEmailComposer={previewModalEmailOpen}
      />
    </div>
  );
}
