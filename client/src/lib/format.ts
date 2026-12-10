import type {
  AccountType,
  ExpensePaymentMethod,
  ExpenseStatus,
  FeePaymentMethod,
  FinanceMappingKey,
  InvoiceStatus,
  JournalSourceType,
  RelationshipType,
  SchoolOwnershipType,
  StripePaymentOrderStatus,
  StudentStatus,
  SubscriptionStatus,
  SubscriptionTier,
  TenantStatus,
} from '@/types/types';

export function formatCurrency(
  amount: number | string | null | undefined,
  currency = 'KES',
  decimals = 2
): string {
  const value = Number(amount ?? 0);
  return new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatNumber(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat('en-KE').format(Number.isFinite(n) ? n : 0);
}

const dateOnlyPattern = /^(\d{4})-(\d{2})-(\d{2})$/;
const utcDatePattern = /^(\d{4})-(\d{2})-(\d{2})T00:00:00(?:\.000)?Z$/;

function isDateOnly(value: string | Date | null | undefined): boolean {
  return dateOnlyPattern.test(String(value)) || utcDatePattern.test(String(value));
}

function parseDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

  const match = dateOnlyPattern.exec(String(value)) || utcDatePattern.exec(String(value));
  if (match) {
    const [, year, month, day] = match;
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    return date.getUTCFullYear() === Number(year) &&
      date.getUTCMonth() === Number(month) - 1 &&
      date.getUTCDate() === Number(day)
      ? date
      : null;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function calendarParts(date: Date, useUtc: boolean) {
  return useUtc
    ? { year: date.getUTCFullYear(), month: date.getUTCMonth(), day: date.getUTCDate() }
    : { year: date.getFullYear(), month: date.getMonth(), day: date.getDate() };
}

export function formatDate(value: string | Date | null | undefined): string {
  const date = parseDate(value);
  if (!date) return '—';

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(isDateOnly(value) ? { timeZone: 'UTC' } : {}),
  })
    .formatToParts(date)
    .filter(({ type }) => ['day', 'month', 'year'].includes(type))
    .map(({ value: part }) => part)
    .join('-');
}

export function formatDateTime(value: string | Date | null | undefined): string {
  const date = parseDate(value);
  if (!date) return '—';

  const dateText = formatDate(value);
  const timeText = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
  return `${dateText} ${timeText}`;
}

export function ageInYears(value: string | Date | null | undefined): number | null {
  const birthDate = parseDate(value);
  if (!birthDate) return null;

  // Date-only values are parsed as UTC, so compare them in UTC to avoid
  // shifting the birthday by a day in non-UTC time zones.
  const useUtc = isDateOnly(value);
  const birth = calendarParts(birthDate, useUtc);
  const today = calendarParts(new Date(), useUtc);

  let age = today.year - birth.year;
  const beforeBirthdayThisYear =
    today.month < birth.month ||
    (today.month === birth.month && today.day < birth.day);
  if (beforeBirthdayThisYear) age -= 1;
  return age >= 0 ? age : null;
}

export function formatAge(value: string | Date | null | undefined): string {
  const age = ageInYears(value);
  if (age === null) return '—';
  return `${age} ${age === 1 ? 'year' : 'years'}`;
}

export function initials(first: string, last: string): string {
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

export const STUDENT_STATUS_LABEL: Record<StudentStatus, string> = {
  APPLICANT: 'Applicant',
  ACTIVE: 'Active',
  TRANSFERRED: 'Transferred',
  GRADUATED: 'Graduated',
  WITHDRAWN: 'Withdrawn',
};

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  DRAFT: 'Draft',
  ISSUED: 'Issued',
  PARTIALLY_PAID: 'Partially Paid',
  PAID: 'Paid',
  OVERDUE: 'Overdue',
  VOID: 'Void',
};

export const FEE_PAYMENT_METHOD_LABEL: Record<FeePaymentMethod, string> = {
  CASH: 'Cash',
  BANK: 'Bank Transfer',
  MPESA: 'M-Pesa',
  STRIPE: 'Stripe & Link',
  WALLET: 'Guardian Wallet',
  UNSPECIFIED: 'Unspecified',
};

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  ASSET: 'Asset',
  LIABILITY: 'Liability',
  EQUITY: 'Equity',
  INCOME: 'Income',
  EXPENSE: 'Expense',
};

export const FINANCE_MAPPING_LABEL: Record<FinanceMappingKey, string> = {
  FEE_RECEIVABLE: 'Fee receivable control',
  FEE_INCOME: 'Fee income revenue',
  FEE_CASH: 'Cash receipts & disbursements',
  FEE_BANK: 'Bank clearing & disbursements',
  FEE_MPESA: 'M-Pesa clearing',
  FEE_STRIPE: 'Stripe clearing',
  FEE_UNSPECIFIED: 'Unclassified receipts',
  FEES_ADVANCE: 'Fees received in advance (Wallets)',
  GRNI: 'Goods received not invoiced (GRNI)',
  ACCOUNTS_PAYABLE: 'Accounts payable',
  VAT_INPUT: 'VAT input recoverable',
  WHT_PAYABLE: 'Withholding tax payable',
  PURCHASE_PRICE_VARIANCE: 'Purchase price variance',
  COGS: 'Cost of goods sold (Stores)',
  STOCK_SALES_INCOME: 'Uniform & bookshop sales',
  INVENTORY_LOSS: 'Inventory loss & write-offs',
  PETTY_CASH: 'Petty cash float control',
  SUSPENSE: 'Suspense / clearing control',
  ACCUMULATED_SURPLUS: 'Accumulated surplus / deficit',
  LIBRARY_FINE_INCOME: 'Library fines income',
  ACTIVITY_INCOME: 'Co-curricular & trips income',
  BURSARY_EXPENSE: 'Bursaries & fee waivers',
};

export const SUBSCRIPTION_TIER_LABEL: Record<SubscriptionTier, string> = {
  CAMPUS_CORE: 'Campus Core',
  MULTI_BRANCH_GROWTH: 'Multi-Branch Growth',
  INSTITUTIONAL_ENTERPRISE: 'Institutional Enterprise',
};

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  TRIALING: 'Trial',
  ACTIVE: 'Active',
  PAST_DUE: 'Past Due',
  CANCELED: 'Canceled',
  UNPAID: 'Unpaid',
  INCOMPLETE: 'Incomplete',
};

export const STRIPE_ORDER_STATUS_LABEL: Record<StripePaymentOrderStatus, string> = {
  PENDING: 'Pending',
  PROCESSING: 'Processing',
  SUCCEEDED: 'Paid',
  FAILED: 'Failed',
  REFUNDED: 'Refunded',
  DISPUTED: 'Disputed',
  CANCELED: 'Canceled',
};

export const JOURNAL_SOURCE_LABEL: Record<JournalSourceType, string> = {
  MANUAL: 'Manual Entry',
  FEE_INVOICE: 'Fee Invoice',
  FEE_PAYMENT: 'Fee Payment',
  EXPENSE: 'Expense',
  SUPPLIER_INVOICE: 'Supplier Invoice',
  SUPPLIER_PAYMENT: 'Supplier Payment',
  STOCK_ISSUE: 'Stock Issue',
  STOCK_SALE: 'Stock Sale',
  STOCK_ADJUSTMENT: 'Stock Adjustment',
  GOODS_RECEIPT: 'Goods Receipt',
  PETTY_CASH: 'Petty Cash',
  OPENING_BALANCE: 'Opening Balance',
  REVERSAL: 'Reversal',
  WALLET_TOPUP: 'Wallet Top-up',
  WALLET_SETTLEMENT: 'Wallet Settlement',
  ADJUSTMENT: 'Adjustment',
};

export const EXPENSE_STATUS_LABEL: Record<ExpenseStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Pending Approval',
  APPROVED: 'Approved',
  PAID: 'Paid',
  REJECTED: 'Rejected',
  VOID: 'Void',
};

export const EXPENSE_PAYMENT_METHOD_LABEL: Record<ExpensePaymentMethod, string> = {
  CASH: 'Cash',
  BANK: 'Bank Transfer',
  MPESA: 'M-Pesa',
  PETTY_CASH: 'Petty Cash',
};

export const TENANT_STATUS_LABEL: Record<TenantStatus, string> = {
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  TRIAL: 'Trial',
  ARCHIVED: 'Archived',
};

export const SCHOOL_OWNERSHIP_LABEL: Record<SchoolOwnershipType, string> = {
  public: 'Public',
  private: 'Private',
};

export const GRADING_TYPE_LABEL: Record<string, string> = {
  PERCENTAGE: 'Percentage',
  GPA: 'GPA',
  RUBRIC: 'Rubric',
};

export const SCOPE_LEVEL_LABEL: Record<string, string> = {
  TENANT: 'Tenant-wide',
  BRANCH: 'Branch-level',
};

export const MODULE_LABEL: Record<string, string> = {
  dashboard: 'Dashboard',
  organization: 'Organization',
  users: 'Users',
  roles: 'Roles',
  curricula: 'Curricula',
  grade_levels: 'Grade Levels',
  calendar: 'Academic Calendar',
  classrooms: 'Classrooms',
  students: 'Students',
  enrollments: 'Enrollments',
  cocurricular: 'Co-curricular Activities',
  library: 'Library',
  timetable: 'Timetable',
  invoices: 'Invoices',
  finance: 'Finance',
  communications: 'Bulk SMS',
  boarding: 'Boarding',
  transport: 'Transport',
  visitors: 'Visitors & Gate',
  audit: 'Audit Logs',
};

export function outstanding(total: number | string, paid: number | string): number {
  return Math.max(0, Number(total ?? 0) - Number(paid ?? 0));
}

export function isPastDue(dueDate: string): boolean {
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < Date.now();
}

export const RELATIONSHIP_LABEL: Record<RelationshipType, string> = {
  FATHER: 'Father',
  MOTHER: 'Mother',
  GUARDIAN: 'Guardian',
  OTHER: 'Other',
  SIBLING: 'Sibling',
  SPONSOR: 'Sponsor',
  GRANDPARENT: 'Grandparent',
};