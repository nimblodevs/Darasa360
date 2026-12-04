import { getFeePlanTermTotal, orderedTermsForYear } from '@/lib/fee-plans';
import type {
  AcademicTerm,
  Classroom,
  Enrollment,
  FeeBillingBatch,
  FeePayment,
  FeePlan,
  GradeLevel,
} from '@/types/types';

export interface InvoiceOriginMeta {
  batch: FeeBillingBatch;
  plan?: FeePlan;
}

export interface StudentClassContext {
  classroom?: Classroom;
  gradeLevel?: GradeLevel;
}

export function buildInvoiceOriginMap(
  feePlans: FeePlan[],
  batches: FeeBillingBatch[]
): Map<string, InvoiceOriginMeta> {
  const planMap = new Map(feePlans.map((p) => [p.id, p]));
  const map = new Map<string, InvoiceOriginMeta>();
  for (const batch of batches) {
    const plan = planMap.get(batch.fee_plan_id);
    for (const invoiceId of batch.invoice_ids) {
      if (!map.has(invoiceId)) {
        map.set(invoiceId, { batch, plan });
      }
    }
  }
  return map;
}

export function buildStudentClassMap(
  enrollments: Enrollment[],
  classrooms: Classroom[],
  gradeLevels: GradeLevel[]
): Map<string, StudentClassContext> {
  const classMap = new Map(classrooms.map((c) => [c.id, c]));
  const gradeMap = new Map(gradeLevels.map((g) => [g.id, g]));
  const result = new Map<string, StudentClassContext>();

  for (const enr of enrollments) {
    if (!enr.is_active || result.has(enr.student_id)) continue;
    const classroom = enr.classroom_id ? classMap.get(enr.classroom_id) : undefined;
    const gradeLevel = enr.grade_level_id
      ? gradeMap.get(enr.grade_level_id)
      : classroom?.grade_level_id
        ? gradeMap.get(classroom.grade_level_id)
        : undefined;
    result.set(enr.student_id, { classroom, gradeLevel });
  }

  return result;
}

export function resolvePlanForStudent(
  studentId: string,
  feePlans: FeePlan[],
  studentClassMap: Map<string, StudentClassContext>
): FeePlan | undefined {
  const activePlans = feePlans.filter((p) => p.status !== 'ARCHIVED');
  if (activePlans.length === 0) return undefined;

  const ctx = studentClassMap.get(studentId);
  if (ctx?.classroom) {
    const byClass = activePlans.find((p) => p.linkedClassroomIds.includes(ctx.classroom!.id));
    if (byClass) return byClass;
  }
  if (ctx?.gradeLevel) {
    const byGrade = activePlans.find((p) => p.gradeIds.includes(ctx.gradeLevel!.id));
    if (byGrade) return byGrade;
  }
  return activePlans[0];
}

export function buildPaymentsByInvoiceMap(payments: FeePayment[]): Map<string, FeePayment[]> {
  const map = new Map<string, FeePayment[]>();
  const sorted = [...payments].sort((a, b) => b.paid_at.localeCompare(a.paid_at));
  for (const payment of sorted) {
    const list = map.get(payment.invoice_id);
    if (list) {
      list.push(payment);
    } else {
      map.set(payment.invoice_id, [payment]);
    }
  }
  return map;
}

export function getSuggestedTermAmountForStudent(
  plan: FeePlan,
  termId: string,
  gradeId?: string,
  selectedLineKeys?: string[]
): number {
  if (!selectedLineKeys) {
    return getFeePlanTermTotal(plan, termId, gradeId);
  }
  const source =
    plan.pricingMode === 'PER_GRADE' && gradeId && plan.gradeTermAmounts?.[gradeId]
      ? plan.gradeTermAmounts[gradeId]
      : plan.termAmounts;
  return selectedLineKeys.reduce((sum, key) => sum + Number(source[key]?.[termId] ?? 0), 0);
}

export function resolvePlanTerms(plan: FeePlan, academicTerms: AcademicTerm[]): AcademicTerm[] {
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
}
