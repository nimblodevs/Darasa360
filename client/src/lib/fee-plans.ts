import { extractSchoolProfile } from '@/lib/school-profile';
import type {
  AcademicTerm,
  AcademicYear,
  Classroom,
  FeeBillingBatch,
  FeeLetterLayoutId,
  FeeLetterheadSettings,
  FeePlan,
  FeePlanLineItem,
  GradeLevel,
  Tenant,
} from '@/types/types';

export const QUICK_TERM_TOTALS = [10000, 15000, 20000, 30000, 50000] as const;

export const LINE_COLORS = [
  '#146343',
  '#f59e0b',
  '#0284c7',
  '#8b5cf6',
  '#ec4899',
  '#0f766e',
  '#c24b34',
  '#4f46e5',
] as const;

export const PRIMARY_FEE_CHARGE_TYPES: Array<{ key: string; label: string; required?: boolean }> = [
  { key: 'tuition', label: 'Tuition', required: true },
  { key: 'lunch', label: 'Lunch' },
  { key: 'transport', label: 'Transport' },
  { key: 'boarding', label: 'Boarding' },
];

export const EXTRA_FEE_CHARGE_TYPES: Array<{ key: string; label: string }> = [
  { key: 'uniform', label: 'Uniform' },
  { key: 'books', label: 'Books & Stationery' },
  { key: 'activity', label: 'Activity & Sports' },
  { key: 'examination', label: 'Examination Fee' },
  { key: 'medical', label: 'Medical & Insurance' },
  { key: 'ict', label: 'Computer & ICT' },
  { key: 'lab', label: 'Science & Lab' },
  { key: 'excursion', label: 'Field Trips' },
  { key: 'library', label: 'Library' },
  { key: 'development', label: 'Development / PTA' },
  { key: 'caution', label: 'Caution Money' },
  { key: 'admission', label: 'Admission / Registration' },
  { key: 'remedial', label: 'Remedial Support' },
  { key: 'graduation', label: 'Graduation & Assessment' },
];

export interface FeeLetterLayoutOption {
  id: FeeLetterLayoutId;
  name: string;
  description: string;
}

export const FEE_LETTER_LAYOUTS: FeeLetterLayoutOption[] = [
  {
    id: 'classic_official',
    name: 'Classic official',
    description: 'Traditional circular with bordered tables',
  },
  {
    id: 'modern_clean',
    name: 'Modern clean',
    description: 'Sans-serif, soft borders, blue accent',
  },
  {
    id: 'formal_ministry',
    name: 'Formal ministry',
    description: 'Parchment manuscript, official crest',
  },
  {
    id: 'compact',
    name: 'Compact',
    description: 'One-page docket: matrix, payment details',
  },
  {
    id: 'brand_banner',
    name: 'Brand banner',
    description: 'Diagonal hero, term spotlight',
  },
  {
    id: 'kenya_circular',
    name: 'Kenya circular',
    description: 'Flag tricolor, crest seal, circular ref',
  },
];

export function slugifyFeeKey(label: string): string {
  const cleaned = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || `fee_${Date.now()}`;
}

export function buildKenyaDefaultPercentages(lines: FeePlanLineItem[]): Record<string, number> {
  if (lines.length === 0) return {};
  const weights: Record<string, number> = {
    tuition: 73,
    lunch: 9,
    transport: 11,
    boarding: 7,
  };
  const raw = lines.map((line) => weights[line.key] ?? 8);
  const sumRaw = raw.reduce((a, b) => a + b, 0) || 1;
  const rounded = raw.map((w) => Math.floor((w / sumRaw) * 100));
  const diff = 100 - rounded.reduce((a, b) => a + b, 0);
  rounded[0] += diff;
  return Object.fromEntries(lines.map((line, i) => [line.key, rounded[i]]));
}

export function buildEvenPercentages(lines: FeePlanLineItem[]): Record<string, number> {
  if (lines.length === 0) return {};
  const base = Math.floor(100 / lines.length);
  const rem = 100 - base * lines.length;
  return Object.fromEntries(lines.map((line, idx) => [line.key, idx === 0 ? base + rem : base]));
}

export function splitTermTotalByPercentages(
  termTotal: number,
  lines: FeePlanLineItem[],
  percentages: Record<string, number>
): Record<string, number> {
  if (lines.length === 0 || termTotal <= 0) {
    return Object.fromEntries(lines.map((line) => [line.key, 0]));
  }
  const result: Record<string, number> = {};
  let running = 0;
  lines.forEach((line, idx) => {
    if (idx === lines.length - 1) {
      result[line.key] = Math.max(0, Math.round(termTotal - running));
    } else {
      const pct = Number(percentages[line.key] ?? 0);
      const val = Math.round((termTotal * pct) / 100);
      result[line.key] = Math.max(0, val);
      running += result[line.key];
    }
  });
  return result;
}

export function getFeePlanTermTotal(
  plan: FeePlan,
  termId: string,
  gradeId?: string
): number {
  const source =
    plan.pricingMode === 'PER_GRADE' && gradeId && plan.gradeTermAmounts?.[gradeId]
      ? plan.gradeTermAmounts[gradeId]
      : plan.termAmounts;
  return plan.lineItems.reduce((sum, line) => sum + Number(source[line.key]?.[termId] ?? 0), 0);
}

export function getFeePlanAnnualTotal(plan: FeePlan, gradeId?: string): number {
  return plan.termIds.reduce((sum, termId) => sum + getFeePlanTermTotal(plan, termId, gradeId), 0);
}

export function defaultLetterheadFromTenant(tenant: Tenant | null): FeeLetterheadSettings {
  const snapshot = extractSchoolProfile(tenant);
  const stored = (tenant?.settings?.feeLetterhead as Partial<FeeLetterheadSettings> | undefined) ?? {};
  const websiteRaw = snapshot.website
    ? snapshot.website.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
    : '';
  return {
    schoolName: stored.schoolName || tenant?.name || 'School Bursar Office',
    postalAddress: stored.postalAddress || snapshot.headOfficeAddress || 'P.O. Box — Kenya',
    websiteOrEmail: stored.websiteOrEmail || websiteRaw || snapshot.schoolEmail || '',
    phone: stored.phone || snapshot.officialPhone || '',
    circularRefPrefix: stored.circularRefPrefix || (snapshot.schoolCode ? `${snapshot.schoolCode}/FIN` : 'FIN/FEE'),
    bankDetails: stored.bankDetails || 'Fee Bank Account · Branch & Account Number',
    mpesaPaybill: stored.mpesaPaybill || 'M-Pesa Paybill · Account: Admission Number',
    signatoryName: stored.signatoryName || snapshot.ownerships[0]?.schoolAdminName || 'School Principal / Bursar',
    signatoryTitle: stored.signatoryTitle || 'Principal / Finance Office',
    footerNote:
      stored.footerNote ||
      'All fees are payable on or before the opening day of each term. Quote student admission number on all deposits.',
  };
}

export function extractFeePlansState(tenant: Tenant | null): {
  feePlans: FeePlan[];
  feeLetterhead: FeeLetterheadSettings;
  feeBillingBatches: FeeBillingBatch[];
} {
  const settings = (tenant?.settings ?? {}) as Record<string, unknown>;
  const rawPlans = Array.isArray(settings.feePlans) ? (settings.feePlans as FeePlan[]) : [];
  const rawBatches = Array.isArray(settings.feeBillingBatches)
    ? (settings.feeBillingBatches as FeeBillingBatch[])
    : [];

  return {
    feePlans: rawPlans,
    feeLetterhead: defaultLetterheadFromTenant(tenant),
    feeBillingBatches: rawBatches,
  };
}

export function analyzeFeePlanClassLinks(
  feePlans: FeePlan[],
  classrooms: Classroom[]
): {
  conflictClassroomIds: Set<string>;
  linkedClassroomIds: Set<string>;
  unlinkedClassrooms: Classroom[];
} {
  const activePlans = feePlans.filter((p) => p.status !== 'ARCHIVED');
  const seenByYear = new Map<string, Map<string, number>>();
  const linked = new Set<string>();

  for (const plan of activePlans) {
    let yearCounts = seenByYear.get(plan.academic_year_id);
    if (!yearCounts) {
      yearCounts = new Map<string, number>();
      seenByYear.set(plan.academic_year_id, yearCounts);
    }
    for (const classId of plan.linkedClassroomIds) {
      linked.add(classId);
      yearCounts.set(classId, (yearCounts.get(classId) ?? 0) + 1);
    }
  }

  const conflictClassroomIds = new Set<string>();
  for (const counts of seenByYear.values()) {
    for (const [classId, count] of counts.entries()) {
      if (count > 1) conflictClassroomIds.add(classId);
    }
  }

  const unlinkedClassrooms = classrooms.filter((c) => !linked.has(c.id));
  return {
    conflictClassroomIds,
    linkedClassroomIds: linked,
    unlinkedClassrooms,
  };
}

export function findSimilarFeeLineAmounts(plan: FeePlan): string[] {
  if (plan.lineItems.length < 2 || plan.termIds.length === 0) return [];
  const signatures = new Map<string, string[]>();
  for (const line of plan.lineItems) {
    const vals = plan.termIds.map((tId) => Number(plan.termAmounts[line.key]?.[tId] ?? 0));
    if (vals.every((v) => v === 0)) continue;
    const sig = vals.join('|');
    const prev = signatures.get(sig) ?? [];
    prev.push(line.label);
    signatures.set(sig, prev);
  }
  const duplicates: string[] = [];
  for (const labels of signatures.values()) {
    if (labels.length > 1) {
      duplicates.push(labels.join(', '));
    }
  }
  return duplicates;
}

export function buildSuggestedFeePlanName(
  year: AcademicYear | undefined,
  selectedGrades: GradeLevel[],
  allGradesCount: number,
  lines: FeePlanLineItem[]
): string {
  const yearLabel = year?.name || String(new Date().getFullYear());
  const gradeLabel =
    selectedGrades.length === 0
      ? 'Selected grades'
      : selectedGrades.length >= allGradesCount && allGradesCount > 0
        ? 'All grades'
        : selectedGrades.length <= 2
          ? selectedGrades.map((g) => g.name).join(' & ')
          : `${selectedGrades.length} grades`;
  const hasBoarding = lines.some((l) => l.key === 'boarding');
  const scopeLabel = hasBoarding ? 'Day & boarding' : 'Day';
  return `${yearLabel} · ${gradeLabel} · ${scopeLabel}`;
}

export function orderedTermsForYear(
  terms: AcademicTerm[],
  academicYearId: string
): AcademicTerm[] {
  return terms
    .filter((t) => t.academic_year_id === academicYearId)
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
}
