import type { InvoiceOriginMeta } from '@/lib/fee-cycle';
import { formatDate } from '@/lib/format';
import type { Invoice, LibraryFine, LibraryFineType } from '@/types/types';

export type InvoiceBreakdownKind = 'FEE_PLAN' | 'LIBRARY_FINE' | 'BASE_CHARGE' | 'ADJUSTMENT';

export interface InvoiceBreakdownLine {
  id: string;
  label: string;
  category: string;
  detail: string;
  amount: number;
  kind: InvoiceBreakdownKind;
  fineStatus?: LibraryFine['status'];
}

const FINE_TYPE_LABEL: Record<LibraryFineType, string> = {
  OVERDUE: 'Overdue return fine',
  DAMAGED: 'Damaged book fine',
  LOST: 'Lost book replacement fee',
  OTHER: 'Library fine / charge',
};

export function buildInvoiceBreakdown(params: {
  invoice: Invoice;
  origin?: InvoiceOriginMeta;
  studentGradeId?: string;
  linkedFines?: LibraryFine[];
  branchLabel: string;
}): {
  lines: InvoiceBreakdownLine[];
  itemizedTotal: number;
} {
  const { invoice, origin, studentGradeId, linkedFines = [], branchLabel } = params;
  const lines: InvoiceBreakdownLine[] = [];

  if (origin?.plan) {
    const { plan, batch } = origin;
    const source =
      plan.pricingMode === 'PER_GRADE' &&
      studentGradeId &&
      plan.gradeTermAmounts?.[studentGradeId]
        ? plan.gradeTermAmounts[studentGradeId]
        : plan.termAmounts;

    for (const key of batch.line_keys) {
      const amount = Number(source[key]?.[batch.academic_term_id] ?? 0);
      if (amount <= 0) continue;
      const lineMeta = plan.lineItems.find((item) => item.key === key);
      lines.push({
        id: `plan-${key}`,
        label: lineMeta?.label ?? key,
        category: 'Fee plan line',
        detail: `${batch.academic_term_name} · ${plan.name}`,
        amount,
        kind: 'FEE_PLAN',
      });
    }
  }

  const activeLinkedFines = linkedFines.filter((fine) => fine.status !== 'WAIVED');
  for (const fine of activeLinkedFines) {
    const amount = Number(fine.amount ?? 0);
    if (amount <= 0) continue;
    const detailParts = [
      fine.bookTitle ? fine.bookTitle : 'Library circulation item',
      fine.accessionNumber ? `Copy ${fine.accessionNumber}` : null,
      fine.accruedDays > 0 ? `${fine.accruedDays} overdue ${fine.accruedDays === 1 ? 'day' : 'days'}` : null,
    ].filter(Boolean);

    lines.push({
      id: `fine-${fine.id}`,
      label: FINE_TYPE_LABEL[fine.type] ?? 'Library fine',
      category: 'Library fine',
      detail: detailParts.join(' · '),
      amount,
      kind: 'LIBRARY_FINE',
      fineStatus: fine.status,
    });
  }

  const totalAmount = Number(invoice.total_amount ?? 0);
  const currentSubtotal = lines.reduce((sum, line) => sum + line.amount, 0);
  const remainder = Math.round((totalAmount - currentSubtotal) * 100) / 100;

  if (lines.length === 0) {
    lines.push({
      id: 'base-charge',
      label: 'Tuition & fee charges',
      category: 'Invoice charge',
      detail: `${branchLabel} · Due ${formatDate(invoice.due_date)}`,
      amount: totalAmount,
      kind: 'BASE_CHARGE',
    });
  } else if (remainder > 0.005) {
    const hasFeePlanLines = lines.some((line) => line.kind === 'FEE_PLAN');
    lines.unshift({
      id: 'base-charge-remainder',
      label: hasFeePlanLines ? 'Additional tuition & fee charges' : 'Tuition & fee charges',
      category: 'Invoice charge',
      detail: `${branchLabel} · Included in ${invoice.invoice_number}`,
      amount: remainder,
      kind: 'BASE_CHARGE',
    });
  } else if (remainder < -0.005) {
    lines.push({
      id: 'invoice-adjustment',
      label: 'Fee waiver / credit adjustment',
      category: 'Adjustment',
      detail: `Reconciled against ${invoice.invoice_number} total`,
      amount: remainder,
      kind: 'ADJUSTMENT',
    });
  }

  return {
    lines,
    itemizedTotal: lines.reduce((sum, line) => sum + line.amount, 0),
  };
}
