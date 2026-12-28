import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Pencil,
  Plus,
  Printer,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { FeeLetterLayoutSelector } from '@/components/finance/fees/FeeLetterLayoutThumb';
import {
  FeeLetterPreviewDocument,
  LetterheadEditorPanel,
} from '@/components/finance/fees/FeeLetterPreviewDialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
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
import {
  buildEvenPercentages,
  buildKenyaDefaultPercentages,
  buildSuggestedFeePlanName,
  EXTRA_FEE_CHARGE_TYPES,
  LINE_COLORS,
  orderedTermsForYear,
  PRIMARY_FEE_CHARGE_TYPES,
  QUICK_TERM_TOTALS,
  slugifyFeeKey,
  splitTermTotalByPercentages,
} from '@/lib/fee-plans';
import { formatCurrency } from '@/lib/format';
import { schoolInitials } from '@/lib/school-profile';
import { cn } from '@/lib/utils';
import type {
  AcademicTerm,
  AcademicYear,
  Classroom,
  FeeLetterLayoutId,
  FeeLetterheadSettings,
  FeePlan,
  FeePlanLineItem,
  FeePlanPricingMode,
  GradeLevel,
} from '@/types/types';

export interface FeeSetupWorkspaceProps {
  tenantId: string;
  currency: string;
  academicYears: AcademicYear[];
  academicTerms: AcademicTerm[];
  gradeLevels: GradeLevel[];
  classrooms: Classroom[];
  letterhead: FeeLetterheadSettings;
  logoDataUrl?: string;
  initialPlan?: FeePlan | null;
  initialStep?: 1 | 2 | 3;
  onSaveLetterhead: (next: FeeLetterheadSettings) => Promise<void>;
  onSavePlan: (plan: FeePlan) => Promise<void>;
  onCancel?: () => void;
}

const STEP_META = [
  { step: 1 as const, label: 'Amount', subtitle: 'Who pays, and how much each term' },
  { step: 2 as const, label: 'Fee lines', subtitle: 'Split the term total into fee lines' },
  { step: 3 as const, label: 'Letter', subtitle: 'Preview the letter, then save' },
];

export function FeeSetupWorkspace({
  tenantId,
  currency,
  academicYears,
  academicTerms,
  gradeLevels,
  classrooms,
  letterhead,
  logoDataUrl,
  initialPlan,
  initialStep = 1,
  onSaveLetterhead,
  onSavePlan,
  onCancel,
}: FeeSetupWorkspaceProps) {
  const defaultYear =
    academicYears.find((y) => y.is_current) ?? academicYears[0];

  const [step, setStep] = useState<1 | 2 | 3>(initialStep);
  const [selectedYearId, setSelectedYearId] = useState<string>(
    initialPlan?.academic_year_id ?? defaultYear?.id ?? 'default-year'
  );
  const [selectedGradeIds, setSelectedGradeIds] = useState<string[]>(
    initialPlan?.gradeIds ?? gradeLevels.map((g) => g.id)
  );
  const [editingGrades, setEditingGrades] = useState(false);

  const [pricingMode, setPricingMode] = useState<FeePlanPricingMode>(
    initialPlan?.pricingMode ?? 'UNIFORM'
  );
  const [uniformTermTotalInput, setUniformTermTotalInput] = useState<string>(() => {
    if (!initialPlan) return '';
    const firstTermId = initialPlan.termIds[0];
    const sum = firstTermId
      ? initialPlan.lineItems.reduce(
          (acc, l) => acc + Number(initialPlan.termAmounts[l.key]?.[firstTermId] ?? 0),
          0
        )
      : 0;
    return sum > 0 ? String(sum) : '';
  });
  const [perGradeTotals, setPerGradeTotals] = useState<Record<string, string>>({});

  const [lineItems, setLineItems] = useState<FeePlanLineItem[]>(
    initialPlan?.lineItems ?? [{ key: 'tuition', label: 'Tuition', required: true, color: LINE_COLORS[0] }]
  );
  const [showMoreCharges, setShowMoreCharges] = useState(false);
  const [customChargeName, setCustomChargeName] = useState('');

  const [termAmounts, setTermAmounts] = useState<Record<string, Record<string, number>>>(
    initialPlan?.termAmounts ?? {}
  );
  const [gradeTermAmounts, setGradeTermAmounts] = useState<
    Record<string, Record<string, Record<string, number>>>
  >(initialPlan?.gradeTermAmounts ?? {});
  const [activeGradeTab, setActiveGradeTab] = useState<string>(
    initialPlan?.gradeIds[0] ?? gradeLevels[0]?.id ?? ''
  );

  const [showPercentages, setShowPercentages] = useState(true);
  const [percentages, setPercentages] = useState<Record<string, number>>(() =>
    buildKenyaDefaultPercentages(
      initialPlan?.lineItems ?? [{ key: 'tuition', label: 'Tuition', required: true }]
    )
  );

  const [planName, setPlanName] = useState<string>(initialPlan?.name ?? '');
  const [nameEditedManually, setNameEditedManually] = useState(Boolean(initialPlan));
  const [letterGradeId, setLetterGradeId] = useState<string>(
    initialPlan?.letterConfig.defaultGradeId ?? gradeLevels[0]?.id ?? ''
  );
  const [includedTermIds, setIncludedTermIds] = useState<string[]>(
    initialPlan?.letterConfig.includedTermIds ?? []
  );
  const [letterLayout, setLetterLayout] = useState<FeeLetterLayoutId>(
    initialPlan?.letterConfig.layout ?? 'classic_official'
  );

  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [editingLetterhead, setEditingLetterhead] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setStep(initialStep);
    const yr =
      academicYears.find((y) => y.id === initialPlan?.academic_year_id) ??
      academicYears.find((y) => y.is_current) ??
      academicYears[0];
    const yrId = initialPlan?.academic_year_id ?? yr?.id ?? 'default-year';
    setSelectedYearId(yrId);

    const gIds = initialPlan?.gradeIds ?? gradeLevels.map((g) => g.id);
    setSelectedGradeIds(gIds);
    setActiveGradeTab(gIds[0] ?? '');
    setLetterGradeId(initialPlan?.letterConfig.defaultGradeId || gIds[0] || '');

    const mode = initialPlan?.pricingMode ?? 'UNIFORM';
    setPricingMode(mode);

    const items =
      initialPlan?.lineItems ?? [{ key: 'tuition', label: 'Tuition', required: true, color: LINE_COLORS[0] }];
    setLineItems(items);

    const termsForYr = orderedTermsForYear(academicTerms, yrId);
    const fallbackTerms =
      termsForYr.length > 0
        ? termsForYr
        : [
            { id: 'term-1', tenant_id: tenantId, academic_year_id: yrId, name: 'Term 1', start_date: '', end_date: '', is_current: true },
            { id: 'term-2', tenant_id: tenantId, academic_year_id: yrId, name: 'Term 2', start_date: '', end_date: '', is_current: false },
            { id: 'term-3', tenant_id: tenantId, academic_year_id: yrId, name: 'Term 3', start_date: '', end_date: '', is_current: false },
          ];

    if (initialPlan) {
      const firstTermId = initialPlan.termIds[0] ?? fallbackTerms[0].id;
      const sum = items.reduce(
        (acc, l) => acc + Number(initialPlan.termAmounts[l.key]?.[firstTermId] ?? 0),
        0
      );
      setUniformTermTotalInput(sum > 0 ? String(sum) : '');
      const gradeTotals: Record<string, string> = {};
      for (const gid of gIds) {
        const gSum = items.reduce(
          (acc, l) =>
            acc +
            Number(
              (initialPlan.gradeTermAmounts?.[gid]?.[l.key]?.[firstTermId] ??
                initialPlan.termAmounts[l.key]?.[firstTermId]) ??
                0
            ),
          0
        );
        gradeTotals[gid] = String(gSum || sum);
      }
      setPerGradeTotals(gradeTotals);
      setTermAmounts(initialPlan.termAmounts);
      setGradeTermAmounts(initialPlan.gradeTermAmounts ?? {});
      setPlanName(initialPlan.name);
      setNameEditedManually(true);
      setIncludedTermIds(
        initialPlan.letterConfig.includedTermIds.length > 0
          ? initialPlan.letterConfig.includedTermIds
          : fallbackTerms.map((t) => t.id)
      );
      setLetterLayout(initialPlan.letterConfig.layout);
      if (sum > 0) {
        const derivedPct: Record<string, number> = {};
        let pctAcc = 0;
        items.forEach((line, idx) => {
          if (idx === items.length - 1) {
            derivedPct[line.key] = Math.max(0, 100 - pctAcc);
          } else {
            const val = Number(initialPlan.termAmounts[line.key]?.[firstTermId] ?? 0);
            const p = Math.round((val / sum) * 100);
            derivedPct[line.key] = p;
            pctAcc += p;
          }
        });
        setPercentages(derivedPct);
      } else {
        setPercentages(buildKenyaDefaultPercentages(items));
      }
    } else {
      setUniformTermTotalInput('');
      setPerGradeTotals({});
      setTermAmounts({});
      setGradeTermAmounts({});
      setPlanName('');
      setNameEditedManually(false);
      setIncludedTermIds(fallbackTerms.map((t) => t.id));
      setLetterLayout('classic_official');
      setPercentages(buildKenyaDefaultPercentages(items));
    }
    setEditingGrades(false);
    setShowMoreCharges(false);
    setCustomChargeName('');
    setPreviewExpanded(false);
    setEditingLetterhead(false);
  }, [initialPlan, initialStep, academicYears, academicTerms, gradeLevels, tenantId]);

  const currentYear = useMemo(
    () =>
      academicYears.find((y) => y.id === selectedYearId) ?? {
        id: selectedYearId,
        tenant_id: tenantId,
        name: String(new Date().getFullYear()),
        start_date: '',
        end_date: '',
        is_current: true,
      },
    [academicYears, selectedYearId, tenantId]
  );

  const yearTerms = useMemo<AcademicTerm[]>(() => {
    const matched = orderedTermsForYear(academicTerms, selectedYearId);
    if (matched.length > 0) return matched;
    return [
      {
        id: 'term-1',
        tenant_id: tenantId,
        academic_year_id: selectedYearId,
        name: 'Term 1',
        start_date: '',
        end_date: '',
        is_current: true,
      },
      {
        id: 'term-2',
        tenant_id: tenantId,
        academic_year_id: selectedYearId,
        name: 'Term 2',
        start_date: '',
        end_date: '',
        is_current: false,
      },
      {
        id: 'term-3',
        tenant_id: tenantId,
        academic_year_id: selectedYearId,
        name: 'Term 3',
        start_date: '',
        end_date: '',
        is_current: false,
      },
    ];
  }, [academicTerms, selectedYearId, tenantId]);

  const selectedGrades = useMemo(
    () => gradeLevels.filter((g) => selectedGradeIds.includes(g.id)),
    [gradeLevels, selectedGradeIds]
  );

  const uniformTermTotal = Math.max(0, Number(uniformTermTotalInput) || 0);

  const targetTermTotalForGrade = (gradeId?: string): number => {
    if (pricingMode === 'PER_GRADE' && gradeId) {
      return Math.max(0, Number(perGradeTotals[gradeId] ?? uniformTermTotal) || 0);
    }
    return uniformTermTotal;
  };

  const toggleGrade = (gradeId: string) => {
    setSelectedGradeIds((prev) =>
      prev.includes(gradeId) ? prev.filter((id) => id !== gradeId) : [...prev, gradeId]
    );
  };

  const toggleLineItem = (item: { key: string; label: string; required?: boolean }) => {
    if (item.required) return;
    setLineItems((prev) => {
      const exists = prev.some((l) => l.key === item.key);
      const next = exists
        ? prev.filter((l) => l.key !== item.key)
        : [
            ...prev,
            {
              key: item.key,
              label: item.label,
              required: false,
              color: LINE_COLORS[prev.length % LINE_COLORS.length],
            },
          ];
      setPercentages(buildKenyaDefaultPercentages(next));
      return next;
    });
  };

  const handleAddCustomCharge = () => {
    const label = customChargeName.trim();
    if (!label) return;
    const key = slugifyFeeKey(label);
    if (lineItems.some((l) => l.key === key || l.label.toLowerCase() === label.toLowerCase())) {
      toast.error(`"${label}" is already in this fee plan.`);
      return;
    }
    setLineItems((prev) => {
      const next = [
        ...prev,
        {
          key,
          label,
          required: false,
          isCustom: true,
          color: LINE_COLORS[prev.length % LINE_COLORS.length],
        },
      ];
      setPercentages(buildKenyaDefaultPercentages(next));
      return next;
    });
    setCustomChargeName('');
  };

  const prepareStep2Matrix = () => {
    const nextPct = buildKenyaDefaultPercentages(lineItems);

    if (pricingMode === 'UNIFORM') {
      const nextAmounts: Record<string, Record<string, number>> = { ...termAmounts };
      const t0 = yearTerms[0]?.id;
      const currentSumT0 = t0
        ? lineItems.reduce((sum, l) => sum + Number(nextAmounts[l.key]?.[t0] ?? 0), 0)
        : 0;
      const needsAutoSplit = currentSumT0 !== uniformTermTotal || currentSumT0 === 0;
      if (needsAutoSplit) {
        const split = splitTermTotalByPercentages(uniformTermTotal, lineItems, percentages);
        for (const line of lineItems) {
          nextAmounts[line.key] = Object.fromEntries(
            yearTerms.map((t) => [t.id, split[line.key] ?? 0])
          );
        }
        setTermAmounts(nextAmounts);
      }
    } else {
      const nextGradeAmounts: Record<string, Record<string, Record<string, number>>> = {
        ...gradeTermAmounts,
      };
      for (const gid of selectedGradeIds) {
        const gTotal = targetTermTotalForGrade(gid);
        const existingG = nextGradeAmounts[gid] ?? {};
        const t0 = yearTerms[0]?.id;
        const currentSumT0 = t0
          ? lineItems.reduce((sum, l) => sum + Number(existingG[l.key]?.[t0] ?? 0), 0)
          : 0;
        if (currentSumT0 !== gTotal || currentSumT0 === 0) {
          const split = splitTermTotalByPercentages(gTotal, lineItems, percentages);
          const matrix: Record<string, Record<string, number>> = {};
          for (const line of lineItems) {
            matrix[line.key] = Object.fromEntries(
              yearTerms.map((t) => [t.id, split[line.key] ?? 0])
            );
          }
          nextGradeAmounts[gid] = matrix;
        }
      }
      setGradeTermAmounts(nextGradeAmounts);
      const firstGid = selectedGradeIds[0];
      if (firstGid) {
        setActiveGradeTab(firstGid);
        setTermAmounts(nextGradeAmounts[firstGid] ?? {});
      }
    }

    const totalPct = lineItems.reduce((sum, l) => sum + Number(percentages[l.key] ?? 0), 0);
    if (totalPct !== 100) {
      setPercentages(nextPct);
    }
  };

  const activeMatrix = useMemo(() => {
    if (pricingMode === 'PER_GRADE' && activeGradeTab && gradeTermAmounts[activeGradeTab]) {
      return gradeTermAmounts[activeGradeTab];
    }
    return termAmounts;
  }, [pricingMode, activeGradeTab, gradeTermAmounts, termAmounts]);

  const activeTargetTotal = targetTermTotalForGrade(
    pricingMode === 'PER_GRADE' ? activeGradeTab : undefined
  );

  const updateCellAmount = (lineKey: string, termId: string, rawVal: string) => {
    const val = Math.max(0, Math.round(Number(rawVal) || 0));
    if (pricingMode === 'PER_GRADE' && activeGradeTab) {
      setGradeTermAmounts((prev) => {
        const gradeMat = { ...(prev[activeGradeTab] ?? {}) };
        gradeMat[lineKey] = { ...(gradeMat[lineKey] ?? {}), [termId]: val };
        if (activeGradeTab === selectedGradeIds[0]) {
          setTermAmounts(gradeMat);
        }
        return { ...prev, [activeGradeTab]: gradeMat };
      });
    } else {
      setTermAmounts((prev) => ({
        ...prev,
        [lineKey]: { ...(prev[lineKey] ?? {}), [termId]: val },
      }));
    }
  };

  const handleCopyTerm1ToAll = () => {
    const firstTermId = yearTerms[0]?.id;
    if (!firstTermId) return;
    if (pricingMode === 'PER_GRADE' && activeGradeTab) {
      setGradeTermAmounts((prev) => {
        const gradeMat = { ...(prev[activeGradeTab] ?? {}) };
        for (const line of lineItems) {
          const val = Number(gradeMat[line.key]?.[firstTermId] ?? 0);
          gradeMat[line.key] = Object.fromEntries(yearTerms.map((t) => [t.id, val]));
        }
        if (activeGradeTab === selectedGradeIds[0]) {
          setTermAmounts(gradeMat);
        }
        return { ...prev, [activeGradeTab]: gradeMat };
      });
    } else {
      setTermAmounts((prev) => {
        const next: Record<string, Record<string, number>> = { ...prev };
        for (const line of lineItems) {
          const val = Number(next[line.key]?.[firstTermId] ?? 0);
          next[line.key] = Object.fromEntries(yearTerms.map((t) => [t.id, val]));
        }
        return next;
      });
    }
    toast.success(`Copied ${yearTerms[0].name} fee amounts across all terms.`);
  };

  const totalPercentage = lineItems.reduce((sum, l) => sum + Number(percentages[l.key] ?? 0), 0);

  const handleApplyPercentageSplit = () => {
    if (totalPercentage !== 100) {
      toast.error(`Percentages must add up to 100% (currently ${totalPercentage}%).`);
      return;
    }
    if (pricingMode === 'PER_GRADE') {
      const nextGrades: Record<string, Record<string, Record<string, number>>> = {};
      for (const gid of selectedGradeIds) {
        const split = splitTermTotalByPercentages(
          targetTermTotalForGrade(gid),
          lineItems,
          percentages
        );
        const mat: Record<string, Record<string, number>> = {};
        for (const line of lineItems) {
          mat[line.key] = Object.fromEntries(yearTerms.map((t) => [t.id, split[line.key] ?? 0]));
        }
        nextGrades[gid] = mat;
      }
      setGradeTermAmounts(nextGrades);
      if (selectedGradeIds[0]) {
        setTermAmounts(nextGrades[selectedGradeIds[0]] ?? {});
      }
    } else {
      const split = splitTermTotalByPercentages(uniformTermTotal, lineItems, percentages);
      const next: Record<string, Record<string, number>> = {};
      for (const line of lineItems) {
        next[line.key] = Object.fromEntries(yearTerms.map((t) => [t.id, split[line.key] ?? 0]));
      }
      setTermAmounts(next);
    }
    toast.success('Applied percentage split across all terms.');
  };

  const termRemaining = (termId: string): number => {
    const sum = lineItems.reduce((acc, l) => acc + Number(activeMatrix[l.key]?.[termId] ?? 0), 0);
    return activeTargetTotal - sum;
  };

  const canProceedStep1 =
    selectedGradeIds.length > 0 &&
    (pricingMode === 'UNIFORM'
      ? uniformTermTotal > 0
      : selectedGradeIds.every((gid) => targetTermTotalForGrade(gid) > 0));

  const step2Balanced = yearTerms.every((t) => termRemaining(t.id) === 0);

  const handleGoToStep2 = () => {
    if (!canProceedStep1) {
      toast.error('Select at least one grade and enter a term fee total greater than zero.');
      return;
    }
    prepareStep2Matrix();
    setStep(2);
  };

  const handleGoToStep3 = () => {
    if (!step2Balanced) {
      toast.error('Adjust the fee lines so Remaining equals 0 for every term before continuing.');
      return;
    }
    if (!nameEditedManually && !planName.trim()) {
      setPlanName(
        buildSuggestedFeePlanName(currentYear, selectedGrades, gradeLevels.length, lineItems)
      );
    }
    if (!letterGradeId && selectedGradeIds[0]) {
      setLetterGradeId(selectedGradeIds[0]);
    }
    if (includedTermIds.length === 0) {
      setIncludedTermIds(yearTerms.map((t) => t.id));
    }
    setStep(3);
  };

  const draftPlanForPreview = useMemo<FeePlan>(() => {
    const firstTermAmounts =
      pricingMode === 'PER_GRADE' && selectedGradeIds[0] && gradeTermAmounts[selectedGradeIds[0]]
        ? gradeTermAmounts[selectedGradeIds[0]]
        : termAmounts;
    const autoLinked = initialPlan
      ? initialPlan.linkedClassroomIds
      : classrooms
          .filter((c) => selectedGradeIds.includes(c.grade_level_id))
          .map((c) => c.id);

    const nowIso = new Date().toISOString();
    return {
      id: initialPlan?.id ?? crypto.randomUUID(),
      tenant_id: tenantId,
      academic_year_id: selectedYearId,
      academic_year_name: currentYear.name,
      name:
        planName.trim() ||
        buildSuggestedFeePlanName(currentYear, selectedGrades, gradeLevels.length, lineItems),
      status: initialPlan?.status ?? 'ACTIVE',
      pricingMode,
      gradeIds: selectedGradeIds,
      linkedClassroomIds: autoLinked,
      termIds: yearTerms.map((t) => t.id),
      lineItems,
      termAmounts: firstTermAmounts,
      gradeTermAmounts: pricingMode === 'PER_GRADE' ? gradeTermAmounts : undefined,
      letterConfig: {
        defaultGradeId: letterGradeId || selectedGradeIds[0] || '',
        includedTermIds:
          includedTermIds.length > 0 ? includedTermIds : yearTerms.map((t) => t.id),
        layout: letterLayout,
      },
      billedBatchCount: initialPlan?.billedBatchCount ?? 0,
      lastBilledAt: initialPlan?.lastBilledAt ?? null,
      created_at: initialPlan?.created_at ?? nowIso,
      updated_at: nowIso,
    };
  }, [
    initialPlan,
    tenantId,
    selectedYearId,
    currentYear,
    planName,
    selectedGrades,
    gradeLevels.length,
    lineItems,
    pricingMode,
    selectedGradeIds,
    gradeTermAmounts,
    termAmounts,
    classrooms,
    yearTerms,
    letterGradeId,
    includedTermIds,
    letterLayout,
  ]);

  const handleSave = async () => {
    if (!draftPlanForPreview.name.trim()) {
      toast.error('Please name this fee plan before saving.');
      return;
    }
    setSaving(true);
    try {
      await onSavePlan(draftPlanForPreview);
      onCancel?.();
    } finally {
      setSaving(false);
    }
  };

  const toggleTermIncluded = (termId: string) => {
    setIncludedTermIds((prev) => {
      if (prev.includes(termId)) {
        return prev.length > 1 ? prev.filter((id) => id !== termId) : prev;
      }
      return [...prev, termId];
    });
  };

  const allTermsSelected =
    yearTerms.length > 0 && yearTerms.every((t) => includedTermIds.includes(t.id));

  const handleToggleAllTerms = () => {
    if (allTermsSelected) {
      setIncludedTermIds([yearTerms[0].id]);
    } else {
      setIncludedTermIds(yearTerms.map((t) => t.id));
    }
  };

  const currentMeta = STEP_META.find((s) => s.step === step) ?? STEP_META[0];
  const letterGradeObj = gradeLevels.find((g) => g.id === (letterGradeId || selectedGradeIds[0]));

  return (
    <Card role="region" aria-label="Fee plan setup workspace" className="overflow-hidden">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-6 py-4">
        <div>
          <h3 className="text-lg font-bold tracking-tight text-foreground">
            {initialPlan ? `Edit ${initialPlan.name}` : "Set this year's fees"}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Step {step} of 3 · {currentMeta.subtitle}
          </p>
        </div>
        {onCancel ? (
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Back to plans
          </Button>
        ) : null}
      </div>

      {/* 3-Step Indicator Bar */}
      <div className="border-b border-border bg-page/50 px-6 py-3">
        <div className="grid grid-cols-3 gap-2">
          {STEP_META.map((item) => {
            const isActive = step === item.step;
            const isComplete = step > item.step;
            return (
              <button
                key={item.step}
                type="button"
                disabled={item.step > step && !canProceedStep1}
                onClick={() => {
                  if (item.step === 1) setStep(1);
                  else if (item.step === 2 && canProceedStep1) {
                    prepareStep2Matrix();
                    setStep(2);
                  } else if (item.step === 3 && canProceedStep1 && step2Balanced) {
                    handleGoToStep3();
                  }
                }}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors',
                  isActive
                    ? 'bg-mint font-semibold text-forest'
                    : isComplete
                      ? 'text-foreground hover:bg-soft'
                      : 'text-muted-foreground'
                )}
              >
                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                    isActive || isComplete
                      ? 'bg-forest text-on-forest'
                      : 'border border-border bg-card text-muted-foreground'
                  )}
                >
                  {isComplete ? <Check className="h-3 w-3" /> : item.step}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div className="space-y-4 bg-page/30 px-6 py-5">
        {step === 1 ? (
          <>
            <p className="text-sm text-muted-foreground">
              Set one term total for the selected grades, then choose what it covers. You&apos;ll
              split that total into fee lines on the next step.
            </p>

            {/* Which year? */}
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-foreground">Which year?</h4>
                  <p className="text-xs text-muted-foreground">
                    These fees apply to the terms in this academic year.
                  </p>
                </div>
                {academicYears.length > 1 ? (
                  <Select value={selectedYearId} onValueChange={setSelectedYearId}>
                    <SelectTrigger className="h-9 w-48" aria-label="Academic year">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {academicYears.map((y) => (
                        <SelectItem key={y.id} value={y.id}>
                          {y.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
              </div>
              <p className="mt-3 text-sm font-medium text-foreground">
                {currentYear.name} · {yearTerms.map((t) => t.name).join(' · ')}
              </p>
            </div>

            {/* Which grades? */}
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-foreground">Which grades?</h4>
                  <p className="text-xs text-muted-foreground">
                    Every selected grade pays the amount below.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs font-semibold text-forest"
                  onClick={() => setEditingGrades((v) => !v)}
                >
                  {editingGrades ? 'Done' : 'Change'}
                </Button>
              </div>
              <p className="mt-2.5 text-sm font-medium text-foreground">
                {selectedGrades.length === gradeLevels.length && gradeLevels.length > 0
                  ? `All ${gradeLevels.length} grades`
                  : selectedGrades.length === 0
                    ? 'No grades selected'
                    : selectedGrades.map((g) => g.name).join(', ')}
              </p>

              {editingGrades ? (
                <div className="mt-3 space-y-2.5 border-t border-border pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">
                      Select grades covered by this fee plan
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="text-xs font-medium text-forest hover:underline"
                        onClick={() => setSelectedGradeIds(gradeLevels.map((g) => g.id))}
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        className="text-xs font-medium text-muted-foreground hover:underline"
                        onClick={() => setSelectedGradeIds([])}
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {gradeLevels.map((grade) => {
                      const checked = selectedGradeIds.includes(grade.id);
                      return (
                        <label
                          key={grade.id}
                          className={cn(
                            'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors',
                            checked
                              ? 'border-forest bg-mint-soft text-forest'
                              : 'border-border bg-card text-foreground hover:bg-soft/40'
                          )}
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleGrade(grade.id)}
                          />
                          <span className="truncate">{grade.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>

            {/* How much per student? */}
            <div className="space-y-3 rounded-xl border border-border bg-card p-4">
              <div>
                <h4 className="text-sm font-semibold text-foreground">How much per student?</h4>
                <p className="text-xs text-muted-foreground">
                  This is the total for one term, per student — you&apos;ll split it into fee lines
                  next.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPricingMode('UNIFORM')}
                  className={cn(
                    'flex items-start gap-2.5 rounded-xl border p-3.5 text-left transition-colors',
                    pricingMode === 'UNIFORM'
                      ? 'border-forest bg-mint-soft/70'
                      : 'border-border bg-card hover:bg-soft/40'
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                      pricingMode === 'UNIFORM'
                        ? 'border-forest bg-forest text-on-forest'
                        : 'border-input bg-card'
                    )}
                  >
                    {pricingMode === 'UNIFORM' ? <Check className="h-2.5 w-2.5" /> : null}
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-foreground">Same for every grade</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      One term total for all the grades you picked.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPricingMode('PER_GRADE')}
                  className={cn(
                    'flex items-start gap-2.5 rounded-xl border p-3.5 text-left transition-colors',
                    pricingMode === 'PER_GRADE'
                      ? 'border-forest bg-mint-soft/70'
                      : 'border-border bg-card hover:bg-soft/40'
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                      pricingMode === 'PER_GRADE'
                        ? 'border-forest bg-forest text-on-forest'
                        : 'border-input bg-card'
                    )}
                  >
                    {pricingMode === 'PER_GRADE' ? <Check className="h-2.5 w-2.5" /> : null}
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-foreground">Different for each grade</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Set a separate term total for each grade.
                    </p>
                  </div>
                </button>
              </div>

              {pricingMode === 'UNIFORM' ? (
                <div className="space-y-3 rounded-xl border border-border bg-page/40 p-3.5">
                  <Label
                    htmlFor="uniform-term-total"
                    className="text-xs font-semibold text-foreground"
                  >
                    Fee per student, each term
                  </Label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="flex h-10 items-center overflow-hidden rounded-lg border border-input bg-card focus-within:ring-2 focus-within:ring-forest">
                      <span className="border-r border-border bg-page px-3 text-xs font-semibold text-muted-foreground">
                        {currency}
                      </span>
                      <Input
                        id="uniform-term-total"
                        type="number"
                        min={0}
                        step="100"
                        placeholder="e.g. 18,000"
                        value={uniformTermTotalInput}
                        onChange={(e) => setUniformTermTotalInput(e.target.value)}
                        className="h-full w-44 border-0 bg-transparent text-sm font-semibold tabular-nums shadow-none focus-visible:ring-0"
                      />
                    </div>
                    <span className="text-xs text-muted-foreground">per term</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-xs text-muted-foreground">Common totals:</span>
                    {QUICK_TERM_TOTALS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setUniformTermTotalInput(String(amt))}
                        className={cn(
                          'rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors',
                          uniformTermTotal === amt
                            ? 'border-forest bg-mint font-semibold text-forest'
                            : 'border-border bg-card text-foreground hover:bg-soft'
                        )}
                      >
                        {amt.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-border bg-page/40 p-3.5">
                  <p className="text-xs font-semibold text-foreground">
                    Term total per selected grade
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {selectedGrades.map((grade) => (
                      <div
                        key={grade.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2"
                      >
                        <span className="text-xs font-medium text-foreground">{grade.name}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {currency}
                          </span>
                          <Input
                            aria-label={`Term total for ${grade.name}`}
                            type="number"
                            min={0}
                            step="100"
                            placeholder="e.g. 18000"
                            value={perGradeTotals[grade.id] ?? uniformTermTotalInput}
                            onChange={(e) =>
                              setPerGradeTotals((prev) => ({
                                ...prev,
                                [grade.id]: e.target.value,
                              }))
                            }
                            className="h-8 w-28 text-right text-xs font-semibold tabular-nums"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* What does the fee cover? */}
            <div className="space-y-3 rounded-xl border border-border bg-card p-4">
              <div>
                <h4 className="text-sm font-semibold text-foreground">What does the fee cover?</h4>
                <p className="text-xs text-muted-foreground">
                  Tick everything included in the term total above. Tuition is always included.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {PRIMARY_FEE_CHARGE_TYPES.map((item) => {
                  const active = lineItems.some((l) => l.key === item.key);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={item.required}
                      onClick={() => toggleLineItem(item)}
                      className={cn(
                        'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors',
                        active
                          ? 'border-forest bg-mint-soft font-semibold text-forest'
                          : 'border-border bg-card text-foreground hover:bg-soft/50'
                      )}
                    >
                      {active ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      <span>{item.label}</span>
                      {item.required ? (
                        <span className="ml-1 text-[10px] font-bold uppercase tracking-wider text-forest">
                          ALWAYS
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowMoreCharges((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-forest hover:underline"
                >
                  <span>Show 14 more charge types</span>
                  {showMoreCharges ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>

                {showMoreCharges ? (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                    {EXTRA_FEE_CHARGE_TYPES.map((item) => {
                      const active = lineItems.some((l) => l.key === item.key);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => toggleLineItem(item)}
                          className={cn(
                            'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors',
                            active
                              ? 'border-forest bg-mint-soft font-semibold text-forest'
                              : 'border-border bg-card text-foreground hover:bg-soft/50'
                          )}
                        >
                          {active ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Plus className="h-3 w-3" />
                          )}
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              <div className="border-t border-border pt-3">
                <Label
                  htmlFor="custom-charge-input"
                  className="text-xs font-semibold text-foreground"
                >
                  Add your own charge
                </Label>
                <p className="mb-2 text-xs text-muted-foreground">
                  For anything not listed, like swimming or music lessons.
                </p>
                <div className="flex gap-2">
                  <Input
                    id="custom-charge-input"
                    placeholder="e.g. Swimming, Music lessons"
                    value={customChargeName}
                    onChange={(e) => setCustomChargeName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomCharge();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAddCustomCharge}
                    disabled={!customChargeName.trim()}
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Add
                  </Button>
                </div>
              </div>
            </div>
          </>
        ) : step === 2 ? (
          <>
            <p className="text-sm text-muted-foreground">
              Now share out the term total across your fee lines. Each term&apos;s lines should add
              up to the total, so the <strong>Remaining</strong> row reaches 0.
            </p>

            {/* Included chips bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Included in this plan
                </span>
                {lineItems.map((line) => (
                  <span
                    key={line.key}
                    className="rounded-md border border-mint-strong bg-mint px-2.5 py-0.5 text-xs font-medium text-forest"
                  >
                    {line.label}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-xs font-semibold text-forest hover:underline"
              >
                Add or remove lines
              </button>
            </div>

            {pricingMode === 'PER_GRADE' && selectedGrades.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2.5">
                <span className="mr-1 text-xs font-medium text-muted-foreground">
                  Editing grade:
                </span>
                {selectedGrades.map((grade) => (
                  <button
                    key={grade.id}
                    type="button"
                    onClick={() => setActiveGradeTab(grade.id)}
                    className={cn(
                      'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                      activeGradeTab === grade.id
                        ? 'bg-forest font-semibold text-on-forest'
                        : 'bg-page text-foreground hover:bg-soft'
                    )}
                  >
                    {grade.name}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Split table */}
              <div className="space-y-3 rounded-xl border border-border bg-card p-4 lg:col-span-7">
                <div>
                  <h4 className="text-sm font-semibold text-foreground">
                    Split the total across fee lines
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Type what each line costs for every term below.
                  </p>
                </div>

                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full min-w-[440px] text-sm">
                    <thead>
                      <tr className="border-b border-border bg-page/70 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <th className="px-3.5 py-2.5">Line</th>
                        {yearTerms.map((term) => (
                          <th key={term.id} className="px-3.5 py-2.5 text-right">
                            {term.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      <tr className="bg-mint-soft/60">
                        <td className="px-3.5 py-2.5 font-semibold text-foreground">Term total</td>
                        {yearTerms.map((term) => (
                          <td
                            key={term.id}
                            className="px-3.5 py-2.5 text-right font-semibold tabular-nums text-foreground"
                          >
                            <span className="mr-1 text-xs font-normal text-muted-foreground">
                              {currency}
                            </span>
                            {activeTargetTotal.toLocaleString()}
                          </td>
                        ))}
                      </tr>

                      {lineItems.map((line) => (
                        <tr key={line.key}>
                          <td className="px-3.5 py-2 font-medium text-foreground">{line.label}</td>
                          {yearTerms.map((term) => (
                            <td key={term.id} className="px-3.5 py-2 text-right">
                              <Input
                                aria-label={`${line.label} ${term.name} amount`}
                                type="number"
                                min={0}
                                value={activeMatrix[line.key]?.[term.id] ?? 0}
                                onChange={(e) =>
                                  updateCellAmount(line.key, term.id, e.target.value)
                                }
                                className="ml-auto h-8 w-24 text-right text-xs font-medium tabular-nums"
                              />
                            </td>
                          ))}
                        </tr>
                      ))}

                      <tr className="bg-page/40 font-semibold">
                        <td className="px-3.5 py-2.5 text-foreground">Remaining</td>
                        {yearTerms.map((term) => {
                          const rem = termRemaining(term.id);
                          return (
                            <td
                              key={term.id}
                              className={cn(
                                'px-3.5 py-2.5 text-right tabular-nums',
                                rem === 0 ? 'text-forest' : 'text-cinnabar'
                              )}
                            >
                              {rem.toLocaleString()}
                            </td>
                          );
                        })}
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyTerm1ToAll}
                  >
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                    Copy {yearTerms[0]?.name ?? 'Term 1'} to all terms
                  </Button>
                  {!step2Balanced ? (
                    <p className="text-xs font-medium text-cinnabar">
                      Every term must reach Remaining = 0 before continuing.
                    </p>
                  ) : null}
                </div>
              </div>

              {/* Percentage splitter */}
              <div className="rounded-xl border border-border bg-card p-4 lg:col-span-5">
                <button
                  type="button"
                  onClick={() => setShowPercentages((v) => !v)}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="text-sm font-semibold text-foreground">
                    {showPercentages ? '▾' : '▸'} Prefer percentages? Split by share
                  </span>
                </button>

                {showPercentages ? (
                  <div className="mt-3 space-y-3">
                    <p className="text-xs text-muted-foreground">
                      Set how much of the term total each line should get, then apply it to every
                      term.
                    </p>

                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      {lineItems.map((line, idx) => {
                        const pct = Math.max(0, Number(percentages[line.key] ?? 0));
                        if (pct <= 0) return null;
                        return (
                          <div
                            key={line.key}
                            style={{
                              width: `${Math.min(100, pct)}%`,
                              backgroundColor: line.color ?? LINE_COLORS[idx % LINE_COLORS.length],
                            }}
                            title={`${line.label}: ${pct}%`}
                          />
                        );
                      })}
                    </div>

                    <div className="space-y-2">
                      {lineItems.map((line, idx) => {
                        const pct = Number(percentages[line.key] ?? 0);
                        const previewKes = Math.round((activeTargetTotal * pct) / 100);
                        return (
                          <div
                            key={line.key}
                            className="flex items-center justify-between gap-3 rounded-lg border border-border bg-page/40 px-3 py-2"
                          >
                            <div className="flex items-center gap-2.5">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{
                                  backgroundColor:
                                    line.color ?? LINE_COLORS[idx % LINE_COLORS.length],
                                }}
                              />
                              <div>
                                <p className="text-xs font-semibold text-foreground">
                                  {line.label}
                                </p>
                                <p className="text-[11px] tabular-nums text-muted-foreground">
                                  {formatCurrency(previewKes, currency)}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Input
                                aria-label={`${line.label} percentage`}
                                type="number"
                                min={0}
                                max={100}
                                value={pct}
                                onChange={(e) =>
                                  setPercentages((prev) => ({
                                    ...prev,
                                    [line.key]: Math.max(
                                      0,
                                      Math.min(100, Math.round(Number(e.target.value) || 0))
                                    ),
                                  }))
                                }
                                className="h-8 w-16 text-right text-xs font-semibold tabular-nums"
                              />
                              <span className="text-xs text-muted-foreground">%</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <span
                        className={cn(
                          'text-xs font-semibold tabular-nums',
                          totalPercentage === 100 ? 'text-forest' : 'text-cinnabar'
                        )}
                      >
                        Total: {totalPercentage}%
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setPercentages(buildKenyaDefaultPercentages(lineItems))}
                        >
                          Kenya defaults
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setPercentages(buildEvenPercentages(lineItems))}
                        >
                          Split evenly
                        </Button>
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      disabled={totalPercentage !== 100}
                      onClick={handleApplyPercentageSplit}
                      className="w-full bg-forest text-on-forest hover:bg-forest-dark"
                    >
                      Apply this split
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Step 3: Letter & Save */}
            <div className="space-y-1.5 rounded-xl border border-border bg-card p-4">
              <Label htmlFor="fee-plan-name" className="text-xs font-semibold text-foreground">
                Name this fee plan
              </Label>
              <p className="text-xs text-muted-foreground">
                A label you&apos;ll recognise later, like the year or grade group.
              </p>
              <Input
                id="fee-plan-name"
                value={planName}
                onChange={(e) => {
                  setPlanName(e.target.value);
                  setNameEditedManually(true);
                }}
                placeholder={buildSuggestedFeePlanName(
                  currentYear,
                  selectedGrades,
                  gradeLevels.length,
                  lineItems
                )}
                className="mt-1.5"
              />
            </div>

            <div className="space-y-3">
              <div>
                <h4 className="text-sm font-semibold text-foreground">What parents see</h4>
                <p className="text-xs text-muted-foreground">
                  Choose the grade and terms, then preview the fee letter inline before saving.
                </p>
              </div>

              <div className="space-y-4 rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest text-on-forest">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Parent communications
                      </p>
                      <h4 className="text-base font-bold text-foreground">Fee letter</h4>
                      <p className="text-xs text-muted-foreground">
                        Configure what parents see, then choose a layout and print or share.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-md border border-mint-strong bg-mint-soft px-2.5 py-1 text-[11px] font-medium text-forest">
                    <Sparkles className="h-3 w-3" />
                    Saved to your school profile
                  </span>
                </div>

                {/* Section 1 & 2: Grade & Terms */}
                <div className="space-y-3 rounded-xl border border-border bg-page/40 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Letter content
                  </p>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-foreground">
                        1 · Grade on the letter
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        Shown in the title parents read on the printout.
                      </p>
                      <Select
                        value={letterGradeId || selectedGradeIds[0] || ''}
                        onValueChange={setLetterGradeId}
                      >
                        <SelectTrigger aria-label="Grade on the letter" className="bg-card">
                          <SelectValue placeholder="Select grade" />
                        </SelectTrigger>
                        <SelectContent>
                          {selectedGrades.map((grade) => (
                            <SelectItem key={grade.id} value={grade.id}>
                              {grade.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-foreground">
                        2 · Terms to include
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        Full year or pick specific terms — tap to toggle.
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={handleToggleAllTerms}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                            allTermsSelected
                              ? 'border-forest bg-forest text-on-forest'
                              : 'border-border bg-card text-foreground hover:bg-soft'
                          )}
                        >
                          All terms {allTermsSelected ? <Check className="h-3 w-3" /> : null}
                        </button>
                        {yearTerms.map((term) => {
                          const active = includedTermIds.includes(term.id);
                          return (
                            <button
                              key={term.id}
                              type="button"
                              onClick={() => toggleTermIncluded(term.id)}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                                active
                                  ? 'border-forest bg-forest text-on-forest'
                                  : 'border-border bg-card text-foreground hover:bg-soft'
                              )}
                            >
                              {term.name} {active ? <Check className="h-3 w-3" /> : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
                    <span>
                      Fee tabs above are for editing amounts only — not printed on the letter.
                    </span>
                    <span className="rounded-md border border-border bg-card px-2 py-0.5 font-medium text-foreground">
                      Preview scope → Grade: {letterGradeObj?.name ?? 'All'}
                    </span>
                  </div>
                </div>

                {/* School Letterhead (Inline editor toggle) */}
                <div className="space-y-3 rounded-xl border border-border bg-page/40 p-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      School letterhead
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Logo, banks, and signatory for all plans.
                    </p>
                  </div>

                  <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-forest/20 bg-mint text-sm font-bold text-forest">
                        {logoDataUrl ? (
                          <img
                            src={logoDataUrl}
                            alt={letterhead.schoolName}
                            className="h-full w-full bg-white object-contain p-1"
                          />
                        ) : (
                          schoolInitials(letterhead.schoolName)
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-bold uppercase text-foreground">
                          {letterhead.schoolName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {letterhead.postalAddress}
                          {letterhead.websiteOrEmail ? ` · ${letterhead.websiteOrEmail}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setEditingLetterhead((v) => !v)}
                        className="bg-forest text-on-forest hover:bg-forest-dark"
                      >
                        <Pencil className="mr-1.5 h-3.5 w-3.5" />
                        {editingLetterhead ? 'Hide editor' : 'Edit details'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void navigator.clipboard?.writeText(
                            `${letterhead.schoolName}\n${letterhead.postalAddress}\n${letterhead.mpesaPaybill}\n${letterhead.bankDetails}`
                          );
                          toast.success('School letterhead details copied.');
                        }}
                      >
                        <Copy className="mr-1.5 h-3.5 w-3.5" />
                        Copy
                      </Button>
                      <Button type="button" variant="outline" size="icon" asChild className="h-8 w-8">
                        <Link to="/school-profile" title="Open School Profile">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </div>

                  {editingLetterhead ? (
                    <LetterheadEditorPanel
                      initialValue={letterhead}
                      onSave={onSaveLetterhead}
                      onCancel={() => setEditingLetterhead(false)}
                    />
                  ) : null}
                </div>

                {/* Letter Style */}
                <div className="space-y-3 rounded-xl border border-border bg-page/40 p-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      3 · Letter style
                    </p>
                    <p className="text-xs text-muted-foreground">Layout for print and PDF.</p>
                  </div>

                  <FeeLetterLayoutSelector value={letterLayout} onChange={setLetterLayout} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    {letterGradeObj?.name ?? 'All grades'}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      onClick={() => setPreviewExpanded((v) => !v)}
                      className="bg-foreground text-background hover:bg-foreground/90"
                    >
                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                      {previewExpanded ? 'Hide preview' : 'Preview'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setPreviewExpanded(true);
                        setTimeout(() => window.print(), 50);
                      }}
                    >
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                      Print
                    </Button>
                  </div>
                </div>

                {previewExpanded ? (
                  <FeeLetterPreviewDocument
                    plan={draftPlanForPreview}
                    grade={letterGradeObj}
                    terms={yearTerms}
                    letterhead={letterhead}
                    logoDataUrl={logoDataUrl}
                    currency={currency}
                    onClose={() => setPreviewExpanded(false)}
                  />
                ) : null}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-6 py-3.5">
        <div className="flex items-center gap-2">
          {step > 1 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setStep(step === 3 ? 2 : 1)}
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">
              {uniformTermTotal > 0 || pricingMode === 'PER_GRADE'
                ? `${formatCurrency(
                    pricingMode === 'UNIFORM' ? uniformTermTotal : activeTargetTotal,
                    currency
                  )} / term`
                : 'Enter a term total'}{' '}
              · {selectedGrades.length} {selectedGrades.length === 1 ? 'grade' : 'grades'} ·{' '}
              {lineItems.length} {lineItems.length === 1 ? 'fee line' : 'fee lines'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onCancel ? (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}

          {step === 1 ? (
            <Button
              type="button"
              size="sm"
              disabled={!canProceedStep1}
              onClick={handleGoToStep2}
              className="bg-forest text-on-forest hover:bg-forest-dark"
            >
              Continue to fee lines
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          ) : step === 2 ? (
            <Button
              type="button"
              size="sm"
              disabled={!step2Balanced}
              onClick={handleGoToStep3}
              className="bg-forest text-on-forest hover:bg-forest-dark"
            >
              Continue to letter
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={() => void handleSave()}
              className="bg-forest text-on-forest hover:bg-forest-dark"
            >
              {saving ? 'Saving…' : 'Save fee plan'}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

export interface FeeSetupWizardDialogProps extends Omit<FeeSetupWorkspaceProps, 'onCancel'> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function FeeSetupWizardDialog({
  open,
  onOpenChange,
  ...rest
}: FeeSetupWizardDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-y-auto p-0 md:max-w-3xl">
        <DialogTitle className="sr-only">Set this year&apos;s fees</DialogTitle>
        <FeeSetupWorkspace
          {...rest}
          onCancel={() => onOpenChange(false)}
          onSavePlan={async (plan) => {
            await rest.onSavePlan(plan);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
