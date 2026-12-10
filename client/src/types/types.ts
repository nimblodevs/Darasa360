export type TenantStatus = 'ACTIVE' | 'SUSPENDED' | 'TRIAL' | 'ARCHIVED';
export type ScopeLevel = 'TENANT' | 'BRANCH';
export type GradingType = 'PERCENTAGE' | 'GPA' | 'RUBRIC';
export type StudentStatus = 'APPLICANT' | 'ACTIVE' | 'TRANSFERRED' | 'GRADUATED' | 'WITHDRAWN';
export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'VOID';
export type FeePaymentMethod = 'CASH' | 'BANK' | 'MPESA' | 'STRIPE' | 'WALLET' | 'UNSPECIFIED';
export type UserRole = 'user' | 'admin';
export type SchoolType = 'STANDALONE' | 'MULTI_BRANCH';

export type ModuleKey =
  | 'dashboard'
  | 'organization'
  | 'users'
  | 'roles'
  | 'curricula'
  | 'grade_levels'
  | 'calendar'
  | 'classrooms'
  | 'students'
  | 'enrollments'
  | 'cocurricular'
  | 'library'
  | 'timetable'
  | 'invoices'
  | 'finance'
  | 'communications'
  | 'boarding'
  | 'transport'
  | 'visitors'
  | 'audit';

export type PermissionAction = 'view' | 'add' | 'edit' | 'delete';
export const PERMISSION_ACTIONS: PermissionAction[] = ['view', 'add', 'edit', 'delete'];
export const PERMISSION_ACTION_LABEL: Record<PermissionAction, string> = {
  view: 'View / Read',
  add: 'Add / Create',
  edit: 'Edit / Update',
  delete: 'Delete',
};
export type ActivityType = 'CLUB' | 'SPORT' | 'ARTS' | 'OTHER';
export type ActivityStatus = 'ACTIVE' | 'INACTIVE';
export type ActivityStaffRole = 'PATRON' | 'COACH' | 'ASSISTANT';
export type ActivityMembershipRole = 'MEMBER' | 'CAPTAIN' | 'OFFICIAL';
export type ActivityMembershipStatus = 'ACTIVE' | 'WITHDRAWN';
export type ActivityAttendanceStatus = 'PRESENT' | 'ABSENT' | 'EXCUSED';
export type ActivityEventType = 'MATCH' | 'COMPETITION' | 'TRIP' | 'PERFORMANCE';
export type ActivityEventLevel = 'INTRA_SCHOOL' | 'INTER_SCHOOL' | 'COUNTY' | 'NATIONAL';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  domain: string | null;
  status: TenantStatus;
  school_type: SchoolType;
  settings: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Branch {
  id: string;
  tenant_id: string;
  name: string;
  code: string;
  timezone: string;
  currency: string;
  address: Record<string, string> | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  tenant_id: string | null;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  is_platform_admin: boolean;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Role {
  id: string;
  tenant_id: string;
  name: string;
  scope_level: ScopeLevel;
  permissions: (ModuleKey | string)[];
  is_system: boolean;
  created_at: string;
}

export interface UserBranchRole {
  id: string;
  tenant_id: string;
  user_id: string;
  role_id: string;
  branch_id: string | null;
  created_at: string;
}

export interface Curriculum {
  id: string;
  tenant_id: string;
  name: string;
  code: string;
  grading_type: GradingType;
  config: Record<string, unknown>;
  created_at: string;
}

export interface BranchCurriculum {
  id: string;
  tenant_id: string;
  branch_id: string;
  curriculum_id: string;
  is_active: boolean;
  created_at: string;
}

export interface GradingScale {
  id: string;
  tenant_id: string;
  curriculum_id: string;
  name: string;
  is_default: boolean;
}

export interface GradeBoundary {
  id: string;
  tenant_id: string;
  grading_scale_id: string;
  symbol: string;
  label: string;
  min_score: number | null;
  max_score: number | null;
  gpa_points: number | null;
  sort_order: number;
}

export interface GradeLevel {
  id: string;
  tenant_id: string;
  branch_id: string;
  curriculum_id: string;
  name: string;
  sequence_order: number;
}

export interface Subject {
  id: string;
  tenant_id: string;
  curriculum_id: string;
  code: string;
  name: string;
  is_core: boolean;
  metadata: Record<string, unknown>;
}

export interface AcademicYear {
  id: string;
  tenant_id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
}

export interface AcademicTerm {
  id: string;
  tenant_id: string;
  academic_year_id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
}

export interface Classroom {
  id: string;
  tenant_id: string;
  branch_id: string;
  grade_level_id: string;
  name: string;
  capacity: number;
}

export interface Student {
  id: string;
  tenant_id: string;
  branch_id: string;
  user_id?: string | null;
  admission_number: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: string;
  status: StudentStatus;
  sensitive_data: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Enrollment {
  id: string;
  tenant_id: string;
  branch_id: string;
  student_id: string;
  academic_year_id: string;
  grade_level_id: string;
  classroom_id: string | null;
  enrolled_at: string;
  is_active: boolean;
}

export interface Activity {
  id: string;
  tenant_id: string;
  branch_id: string;
  name: string;
  type: ActivityType;
  description: string;
  status: ActivityStatus;
  max_members: number | null;
  min_grade_level_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ActivityTerm {
  id: string;
  tenant_id: string;
  branch_id: string;
  activity_id: string;
  academic_year_id: string;
  term_id: string;
}

export interface ActivityStaff {
  id: string;
  tenant_id: string;
  branch_id: string;
  activity_id: string;
  staff_id: string;
  role: ActivityStaffRole;
}

export interface ActivityMembership {
  id: string;
  tenant_id: string;
  branch_id: string;
  activity_id: string;
  student_id: string;
  term_id: string;
  role: ActivityMembershipRole;
  status: ActivityMembershipStatus;
  joined_at: string;
}

export interface ActivitySession {
  id: string;
  tenant_id: string;
  branch_id: string;
  activity_id: string;
  session_date: string;
  start_time: string;
  end_time: string;
  venue: string;
  notes: string;
}

export interface ActivitySessionAttendance {
  id: string;
  tenant_id: string;
  branch_id: string;
  activity_id: string;
  session_id: string;
  student_id: string;
  status: ActivityAttendanceStatus;
  recorded_at: string;
}

export interface ActivityEvent {
  id: string;
  tenant_id: string;
  branch_id: string;
  activity_id: string;
  title: string;
  type: ActivityEventType;
  event_date: string;
  venue: string;
  opponent_host: string;
  level: ActivityEventLevel;
  result: string;
  notes: string;
  fee_amount?: number;
  currency?: string | null;
}

export interface ActivityEventParticipant {
  id: string;
  tenant_id: string;
  branch_id: string;
  activity_id: string;
  event_id: string;
  student_id: string;
  role: string;
  guardian_consent: boolean | null;
  fee_paid?: boolean;
  payment_order_id?: string | null;
}

export interface ActivityAchievement {
  id: string;
  tenant_id: string;
  branch_id: string;
  activity_id: string;
  student_id: string | null;
  event_id: string | null;
  title: string;
  level: string;
  position: string;
  achievement_date: string;
}

export type BoardingHostelGender = 'MALE' | 'FEMALE';
export type BoardingRoomType = 'DORM' | 'CUBICLE' | 'SICK_ROOM' | 'STAFF';
export type BoardingBedStatus = 'AVAILABLE' | 'OCCUPIED' | 'MAINTENANCE' | 'RESERVED';
export type BoardingBedRecordStatus = Exclude<BoardingBedStatus, 'OCCUPIED'>;
export type BoardingType = 'FULL' | 'DAY';
export type BoardingProfileStatus = 'ACTIVE' | 'SUSPENDED' | 'ENDED';
export type BoardingAllocationReason = 'NEW' | 'TRANSFER' | 'SWAP';
export type BoardingStaffRole =
  | 'HOUSE_MASTER'
  | 'MATRON'
  | 'ASSISTANT'
  | 'WARDEN'
  | 'SECURITY';

export interface BoardingSettings {
  tenant_id: string;
  is_enabled: boolean;
  roll_call_times: string[];
  late_return_grace_minutes: number;
  exeat_requires_approval: boolean;
  max_exeats_per_term: number | null;
  visiting_days: unknown[];
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface BoardingHostel {
  id: string;
  tenant_id: string;
  branch_id: string;
  name: string;
  gender: BoardingHostelGender;
  head_staff_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BoardingRoom {
  id: string;
  tenant_id: string;
  branch_id: string;
  hostel_id: string;
  name: string;
  floor: string;
  type: BoardingRoomType;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BoardingBed {
  id: string;
  tenant_id: string;
  branch_id: string;
  hostel_id: string;
  room_id: string;
  label: string;
  status: BoardingBedRecordStatus;
  created_at: string;
  updated_at: string;
}

export interface BoardingProfile {
  id: string;
  tenant_id: string;
  branch_id: string;
  student_id: string;
  boarding_type: BoardingType;
  status: BoardingProfileStatus;
  start_date: string;
  end_date: string | null;
  notes: string;
  created_by: string | null;
  created_at: string;
}

export interface BoardingStudent {
  id: string;
  tenant_id: string;
  branch_id: string;
  admission_number: string;
  first_name: string;
  last_name: string;
  gender: string;
  status: StudentStatus;
}

export interface BoardingBedAllocation {
  id: string;
  tenant_id: string;
  branch_id: string;
  student_id: string;
  hostel_id: string;
  bed_id: string;
  academic_year_id: string;
  term_id: string;
  start_date: string;
  end_date: string | null;
  allocated_by: string | null;
  reason: BoardingAllocationReason;
  created_at: string;
}

export interface BoardingStaffAssignment {
  id: string;
  tenant_id: string;
  branch_id: string;
  hostel_id: string;
  staff_id: string;
  role: BoardingStaffRole;
  academic_year_id: string;
  start_date: string;
  end_date: string | null;
  created_by: string | null;
  created_at: string;
}

export interface BoardingStaffOption {
  id: string;
  first_name: string;
  last_name: string;
}

export interface Invoice {
  id: string;
  tenant_id: string;
  branch_id: string;
  student_id: string;
  invoice_number: string;
  currency: string;
  total_amount: number;
  paid_amount: number;
  status: InvoiceStatus;
  due_date: string;
  issued_at?: string | null;
  created_at: string;
}

export type FiscalYearStatus = 'OPEN' | 'CLOSED';
export type FiscalPeriodStatus = 'OPEN' | 'LOCKED';
export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
export type NormalBalance = 'DEBIT' | 'CREDIT';
export type FinanceMappingKey =
  | 'FEE_RECEIVABLE'
  | 'FEE_INCOME'
  | 'FEE_CASH'
  | 'FEE_BANK'
  | 'FEE_MPESA'
  | 'FEE_STRIPE'
  | 'FEE_UNSPECIFIED'
  | 'FEES_ADVANCE'
  | 'GRNI'
  | 'ACCOUNTS_PAYABLE'
  | 'VAT_INPUT'
  | 'WHT_PAYABLE'
  | 'PURCHASE_PRICE_VARIANCE'
  | 'COGS'
  | 'STOCK_SALES_INCOME'
  | 'INVENTORY_LOSS'
  | 'PETTY_CASH'
  | 'SUSPENSE'
  | 'ACCUMULATED_SURPLUS'
  | 'LIBRARY_FINE_INCOME'
  | 'ACTIVITY_INCOME'
  | 'BURSARY_EXPENSE';

export type JournalSourceType =
  | 'MANUAL'
  | 'FEE_INVOICE'
  | 'FEE_PAYMENT'
  | 'EXPENSE'
  | 'SUPPLIER_INVOICE'
  | 'SUPPLIER_PAYMENT'
  | 'STOCK_ISSUE'
  | 'STOCK_SALE'
  | 'STOCK_ADJUSTMENT'
  | 'GOODS_RECEIPT'
  | 'PETTY_CASH'
  | 'OPENING_BALANCE'
  | 'REVERSAL'
  | 'WALLET_TOPUP'
  | 'WALLET_SETTLEMENT'
  | 'ADJUSTMENT';

export type JournalEntryStatus = 'POSTED' | 'REVERSED';

export interface FinanceSettings {
  tenant_id: string;
  base_currency: string;
  allow_negative_stock?: boolean;
  strict_budget?: boolean;
  vat_recoverable?: boolean;
  match_tolerance_pct?: number;
  default_payment_terms_days?: number;
  receipt_required_above?: number;
  created_at: string;
  updated_at: string;
}

export interface FiscalYear {
  id: string;
  tenant_id: string;
  academic_year_id: string | null;
  name: string;
  start_date: string;
  end_date: string;
  status: FiscalYearStatus;
  created_at: string;
}

export interface FiscalPeriod {
  id: string;
  tenant_id: string;
  fiscal_year_id: string;
  academic_term_id: string | null;
  name: string;
  start_date: string;
  end_date: string;
  status: FiscalPeriodStatus;
  locked_by?: string | null;
  locked_at?: string | null;
  created_at: string;
}

export interface Account {
  id: string;
  tenant_id: string;
  code: string;
  name: string;
  account_type: AccountType;
  parent_id: string | null;
  is_postable: boolean;
  normal_balance: NormalBalance;
  is_active: boolean;
  is_system?: boolean;
  created_at: string;
}

export interface CostCentre {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  name: string;
  head_staff_id: string | null;
  is_active: boolean;
  created_at: string;
}

export interface FinanceAccountMapping {
  tenant_id: string;
  mapping_key: FinanceMappingKey;
  account_id: string;
  created_at: string;
}

export interface JournalEntry {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  entry_no: string;
  entry_date: string;
  period_id: string;
  source_type: JournalSourceType;
  source_id: string | null;
  description: string;
  reference?: string | null;
  idempotency_key?: string | null;
  status: JournalEntryStatus;
  reversed_by_entry_id: string | null;
  created_by: string | null;
  approved_by: string | null;
  posted_at: string;
}

export interface JournalLine {
  id: string;
  tenant_id: string;
  entry_id: string;
  account_id: string;
  cost_centre_id: string | null;
  debit: number;
  credit: number;
  memo: string | null;
  created_at: string;
}

export interface PeriodCloseCheckResult {
  period_id: string;
  period_name: string;
  trial_balance_diff: number;
  trial_balance_ok: boolean;
  gl_fees_receivable: number;
  subledger_fees_receivable: number;
  ar_variance: number;
  unapproved_expenses_count: number;
  draft_invoices_count: number;
  checked_at: string;
}

export type BudgetStatus = 'DRAFT' | 'APPROVED' | 'LOCKED';
export interface Budget {
  id: string;
  tenant_id: string;
  fiscal_year_id: string;
  cost_centre_id: string | null;
  name: string;
  status: BudgetStatus;
  created_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BudgetLine {
  id: string;
  tenant_id: string;
  budget_id: string;
  account_id: string;
  period_id: string | null;
  allocated_amount: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export type ExpenseStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'PAID' | 'REJECTED' | 'VOID';
export type ExpensePaymentMethod = 'CASH' | 'BANK' | 'MPESA' | 'PETTY_CASH';

export interface Expense {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  expense_no: string;
  expense_date: string;
  cost_centre_id: string | null;
  account_id: string;
  payee_name: string;
  description: string;
  amount: number;
  vat_amount: number;
  total_amount: number;
  payment_method: ExpensePaymentMethod;
  payment_reference: string | null;
  receipt_url: string | null;
  status: ExpenseStatus;
  rejection_reason: string | null;
  created_by: string | null;
  approved_by: string | null;
  paid_by: string | null;
  approved_at: string | null;
  paid_at: string | null;
  journal_entry_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PettyCashFloat {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  name: string;
  custodian_id: string | null;
  gl_account_id: string;
  float_limit: number;
  current_balance: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type PettyCashTxType = 'OPENING' | 'DISBURSEMENT' | 'REPLENISHMENT' | 'RETURN';

export interface PettyCashTransaction {
  id: string;
  tenant_id: string;
  float_id: string;
  tx_no: string;
  tx_date: string;
  tx_type: PettyCashTxType;
  account_id: string | null;
  cost_centre_id: string | null;
  payee_name: string | null;
  description: string;
  amount: number;
  receipt_ref: string | null;
  created_by: string | null;
  approved_by: string | null;
  journal_entry_id: string | null;
  created_at: string;
}

export interface ApprovalAction {
  id: string;
  tenant_id: string;
  entity_type: string;
  entity_id: string;
  actor_id: string | null;
  action: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'RETURNED' | 'PAID';
  comment: string | null;
  created_at: string;
}

export interface FeePayment {
  id: string;
  tenant_id: string;
  branch_id: string;
  invoice_id: string;
  amount: number;
  method: FeePaymentMethod;
  reference: string | null;
  paid_at: string;
  received_by: string | null;
  journal_entry_id: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}

export interface AuditEntryInput {
  branch_id?: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
}

export interface RoleAssignmentInput {
  role_id: string;
  branch_id: string | null;
}

export interface ManagedUserInput {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  is_active: boolean;
  assignments: RoleAssignmentInput[];
}


export interface OnboardBranchInput {
  name: string;
  code: string;
  timezone: string;
  currency: string;
  address: Record<string, string>;
}

export interface OnboardSchoolInput {
  school: {
    name: string;
    slug: string;
    domain: string | null;
    status: TenantStatus;
    school_type: SchoolType;
    settings?: Record<string, unknown>;
  };
  branches: OnboardBranchInput[];
  admin: {
    first_name: string;
    last_name: string;
    email: string;
    password: string;
  };
}

export interface OnboardSchoolResult {
  tenant_id: string;
  tenant_name: string;
  slug: string;
  school_type: SchoolType;
  branch_count: number;
  admin_email: string;
}


export type SchoolOwnershipType = 'public' | 'private';

export interface SchoolDirectoryEntry {
  school_id: string;
  school_name: string;
  school_code?: string | null;
  school_slug: string;
  school_domain: string | null;
  school_status: TenantStatus;
  ownership_type?: SchoolOwnershipType | null;
  subscription_status?: SubscriptionStatus | null;
  subscription_tier?: SubscriptionTier | null;
  trial_ends_at?: string | null;
  structure: SchoolType;
  onboarded_at: string;
  branch_count: number;
  active_branch_count: number;
  admin_count: number;
  student_count: number;
}

export type WalletTransactionType = 'CREDIT' | 'DEBIT';
export type WalletCreditReason = 'CASH_TOPUP' | 'STRIPE_TOPUP' | 'MPESA_TOPUP' | 'BURSARY' | 'CORRECTION' | 'OTHER';
export type WalletDebitReason = 'INVOICE_SETTLEMENT' | 'CORRECTION' | 'OTHER';
export type WalletReasonCode = WalletCreditReason | WalletDebitReason;

export type WalletPermission =
  | 'WALLET_READ_OWN'
  | 'WALLET_SETTLE_OWN'
  | 'WALLET_READ_ALL'
  | 'WALLET_CREDIT'
  | 'WALLET_DEBIT'
  | 'WALLET_RECONCILE';

export interface Guardian {
  id: string;
  tenant_id: string;
  user_id: string | null;
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  occupation?: string | null;
  employer?: string | null;
  address?: string | null;
  created_at: string;
  updated_at: string;
}

export interface GuardianChildSummary {
  id: string;
  admission_number: string;
  first_name: string;
  last_name: string;
  status: StudentStatus;
  relationship: string;
}

export interface Wallet {
  id: string;
  tenant_id: string;
  guardian_id: string;
  currency: string;
  balance_cents: number;
  low_balance_threshold_cents: number;
  last_transaction_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WalletTransaction {
  id: string;
  tenant_id: string;
  wallet_id: string;
  guardian_id: string;
  type: WalletTransactionType;
  amount_cents: number;
  balance_after_cents: number;
  description: string;
  reason_code: WalletReasonCode;
  related_payment_id?: string | null;
  related_invoice_id?: string | null;
  actor_id?: string | null;
  created_at: string;
}

export interface WalletOverview {
  wallet: Wallet;
  guardian: Guardian;
  recent_transactions: WalletTransaction[];
}

export interface SettleableInvoice {
  id: string;
  invoice_number: string;
  student_id: string;
  student_name: string;
  admission_number: string;
  currency: string;
  total_cents: number;
  paid_cents: number;
  outstanding_cents: number;
  due_date: string;
  status: InvoiceStatus;
}

export interface SettleAllocationInput {
  invoice_id: string;
  amount_cents: number;
}

export interface SettleInvoicesResult {
  wallet: Wallet;
  transactions: WalletTransaction[];
}

export interface AdminWalletListItem {
  wallet_id: string;
  guardian_id: string;
  guardian_name: string;
  phone: string;
  email: string;
  children_count: number;
  balance_cents: number;
  currency: string;
  low_balance_threshold_cents: number;
  is_low_balance: boolean;
  last_transaction_at: string | null;
  updated_at: string;
}

export interface AdminWalletListResponse {
  items: AdminWalletListItem[];
  total_count: number;
}

export interface AdminWalletDetailResponse {
  guardian: Guardian;
  wallet: Wallet;
  children: GuardianChildSummary[];
  transactions: WalletTransaction[];
}

export interface AdminWalletAdjustmentResult {
  wallet: Wallet;
  transaction: WalletTransaction;
}

export interface WalletDriftRow {
  wallet_id: string;
  guardian_id: string;
  guardian_name: string;
  currency: string;
  balance_cents: number;
  ledger_balance_cents: number;
  delta_cents: number;
}

export interface WalletReconcileResult {
  checked_at: string;
  drifts: WalletDriftRow[];
}

export type RelationshipType =
  | 'FATHER'
  | 'MOTHER'
  | 'GUARDIAN'
  | 'OTHER'
  | 'SIBLING'
  | 'SPONSOR'
  | 'GRANDPARENT';

export type PrimaryGuardianRole = 'FEE_PAYER' | 'COMMUNICATION';

export type GuardianPermission =
  | 'PAR_READ_OWN'
  | 'PAR_READ_ALL'
  | 'PAR_LINK'
  | 'PAR_UPDATE_FLAGS'
  | 'PAR_TRANSFER_PRIMARY'
  | 'PAR_REVOKE'
  | 'PAR_HARD_UNLINK';

export interface GuardianVisibilityFlags {
  can_view_grades: boolean;
  can_view_attendance: boolean;
  can_view_finance: boolean;
  can_view_behavior: boolean;
  is_financial_guardian: boolean;
}

export interface StudentGuardianLink extends GuardianVisibilityFlags {
  id: string;
  tenant_id: string;
  student_id: string;
  guardian_id: string;
  relationship: RelationshipType;
  is_primary_communication: boolean;
  is_primary_fee_payer: boolean;
  access_revoked_at: string | null;
  revoked_reason?: string | null;
  created_at: string;
  guardian: Guardian;
}

export interface StudentGuardiansResponse {
  student: Pick<Student, 'id' | 'tenant_id' | 'branch_id' | 'admission_number' | 'first_name' | 'last_name' | 'status'>;
  links: StudentGuardianLink[];
  has_primary_fee_payer: boolean;
  has_primary_communication: boolean;
}

export interface AdminParentListItem extends Guardian {
  active_children_count: number;
  fee_payer_count: number;
  wallet_balance_cents: number;
  wallet_currency: string;
}

export interface AdminParentListResponse {
  items: AdminParentListItem[];
  total_count: number;
}

export interface ParentLinkedStudentRow extends GuardianVisibilityFlags {
  id: string;
  tenant_id: string;
  student_id: string;
  guardian_id: string;
  relationship: RelationshipType;
  is_primary_communication: boolean;
  is_primary_fee_payer: boolean;
  access_revoked_at: string | null;
  revoked_reason?: string | null;
  created_at: string;
  student: Pick<Student, 'id' | 'tenant_id' | 'branch_id' | 'admission_number' | 'first_name' | 'last_name' | 'status'>;
}

export interface AdminParentDetailResponse {
  guardian: Guardian;
  wallet: Wallet | null;
  children: ParentLinkedStudentRow[];
}

export interface GuardianChildTile extends GuardianVisibilityFlags {
  student_id: string;
  admission_number: string;
  first_name: string;
  last_name: string;
  status: StudentStatus;
  branch_id: string;
  branch_name: string;
  relationship: RelationshipType;
  is_primary_communication: boolean;
  is_primary_fee_payer: boolean;
  outstanding_balance: number | null;
  currency: string | null;
}

export interface GuardianChildDetailResponse {
  student: {
    id: string;
    admission_number: string;
    first_name: string;
    last_name: string;
    date_of_birth: string;
    gender: string;
    status: StudentStatus;
    branch_name: string;
    currency: string;
  };
  link: GuardianVisibilityFlags & {
    relationship: RelationshipType;
    is_primary_communication: boolean;
    is_primary_fee_payer: boolean;
  };
  enrollments: Array<{
    id: string;
    academic_year: string;
    grade_level: string;
    classroom: string | null;
    enrolled_at: string;
    is_active: boolean;
  }>;
  invoices: Array<Pick<Invoice, 'id' | 'invoice_number' | 'currency' | 'total_amount' | 'paid_amount' | 'status' | 'due_date' | 'created_at'>>;
}

export interface GuardianReconcileReport {
  checked_at: string;
  missing_primary_fee_payer: Array<{ student_id: string; admission_number: string; student_name: string }>;
  missing_primary_communication: Array<{ student_id: string; admission_number: string; student_name: string }>;
}

export type DemoRequestStatus =
  | 'PENDING'
  | 'DEMO_SCHEDULED'
  | 'CONTACTED'
  | 'APPROVED'
  | 'REJECTED';

export interface DemoRequest {
  id: string;
  reference_code: string;
  first_name: string;
  last_name: string;
  email: string;
  school_name: string;
  role_title: string;
  status: DemoRequestStatus;
  assigned_specialist: string | null;
  review_notes: string | null;
  contacted_notes?: string | null;
  rejection_reason: string | null;
  scheduled_for: string | null;
  contacted_at?: string | null;
  resubmission_requested?: boolean;
  return_reason?: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  invite_id?: string | null;
  sales_owner?: string | null;
  converted_at?: string | null;
  converted_school_id?: string | null;
  created_at: string;
  updated_at: string;
}

export type CanonicalSchoolApprovalStatus =
  | 'INVITED'
  | 'REGISTERED'
  | 'UNDER_REVIEW'
  | 'INFO_REQUESTED'
  | 'RESUBMITTED'
  | 'RETURNED'
  | 'APPROVED'
  | 'PROVISIONED'
  | 'ACTIVE'
  | 'REJECTED'
  | 'EXPIRED'
  | 'SUSPENDED';

export type SchoolApprovalStatus =
  | CanonicalSchoolApprovalStatus
  | 'PENDING_APPROVAL'
  | 'CHANGES_REQUESTED';

export type ReviewerRole = 'PLATFORM_REVIEWER' | 'PLATFORM_ADMIN';

export type SchoolDocumentType =
  | 'SCHOOL_REGISTRATION_CERT'
  | 'REGISTRANT_AUTHORIZATION'
  | 'FIRE_SAFETY_CERT'
  | 'MINISTRY_LICENCE'
  | 'OTHER';

export type SchoolDocumentStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface SchoolDocumentVerification {
  id: string;
  approvalId: string;
  type: SchoolDocumentType;
  label: string;
  fileName: string;
  fileUrl: string;
  mimeType?: string;
  size?: number;
  status: SchoolDocumentStatus;
  verifiedBy: string | null;
  verifiedAt: string | null;
  rejectionNote?: string | null;
}

export type ApprovalEventAction =
  | 'INVITED'
  | 'REGISTERED'
  | 'STATUS_CHANGE'
  | 'DOC_VERIFIED'
  | 'DOC_REJECTED'
  | 'DOC_VIEWED'
  | 'CHECKLIST_UPDATED'
  | 'INFO_REQUESTED'
  | 'RESUBMITTED'
  | 'RETURNED'
  | 'APPROVED'
  | 'PROVISIONED'
  | 'PROVISIONING_RETRY'
  | 'REJECTED'
  | 'EXPIRED'
  | 'SUSPENDED'
  | 'ADMIN_OVERRIDE'
  | 'REMINDER_SENT';

export interface ApprovalEvent {
  id: string;
  approvalId: string;
  fromStatus: SchoolApprovalStatus | null;
  toStatus: SchoolApprovalStatus | null;
  actor: string;
  actorRole: ReviewerRole | 'SCHOOL_APPLICANT' | 'SYSTEM';
  action: ApprovalEventAction;
  note: string;
  at: string;
}

export interface TermsAcceptance {
  id: string;
  schoolId: string;
  userId: string;
  acceptedByName: string;
  termsVersion: string;
  dpaVersion: string;
  acceptedAt: string;
  ip: string;
}

export interface RegistrationInviteReminder {
  dayMilestone: 3 | 7;
  channel: ApprovalCommunicationChannel;
  sentAt: string;
}

export interface RegistrationInvite {
  id: string;
  token: string;
  tokenHash: string;
  demoRequestId: string;
  schoolName: string;
  recipientName: string;
  recipientEmail: string;
  recipientPhone?: string | null;
  salesOwner: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  expiredAt?: string | null;
  remindersSent: RegistrationInviteReminder[];
}

export interface ReviewerChecklistState {
  identityVerified: boolean;
  moeNumber: string;
  schoolLevel: string;
  physicalAddress: string;
  documentsVerified: boolean;
  duplicatesChecked: boolean;
  emailOtpVerified: boolean;
  phoneOtpVerified: boolean;
  highRiskPhoneCallCompleted: boolean;
  consistencyVerified: boolean;
  termsDpaVerified: boolean;
}

export type ProvisioningStepKey =
  | 'MARK_TRIAL_ACTIVE'
  | 'CREATE_PRIMARY_ADMIN'
  | 'SEED_DEFAULTS'
  | 'ENABLE_PLAN_MODULES'
  | 'LIFT_RESTRICTIONS'
  | 'SEND_WELCOME_CHECKLIST'
  | 'CONVERT_DEMO_REQUEST';

export type ProvisioningStepStatus = 'PENDING' | 'COMPLETED' | 'FAILED';

export interface ProvisioningStep {
  key: ProvisioningStepKey;
  label: string;
  description: string;
  status: ProvisioningStepStatus;
  updatedAt: string | null;
  error: string | null;
}

export interface ProvisioningJob {
  id: string;
  approvalId: string;
  schoolId: string;
  status: 'NOT_STARTED' | 'RUNNING' | 'COMPLETED' | 'PARTIAL_FAILURE';
  attempts: number;
  lastRunAt: string | null;
  steps: ProvisioningStep[];
}

export type ApprovalCommunicationChannel = 'EMAIL' | 'SMS' | 'WHATSAPP';

export interface ApprovalCommunicationEntry {
  id: string;
  approvalId: string;
  channel: ApprovalCommunicationChannel;
  template: string;
  recipient: string;
  summary: string;
  sentAt: string;
}

export type SchoolPlanModuleKey =
  | 'CORE_ACADEMICS'
  | 'FINANCE_WALLETS'
  | 'BOARDING'
  | 'TRANSPORT'
  | 'LIBRARY';

export interface DuplicateMatch {
  matchId: string;
  schoolName: string;
  county: string;
  reasons: string[];
}

export type RestrictedOperationalAction =
  | 'SEND_PARENT_MESSAGES'
  | 'COLLECT_PAYMENTS'
  | 'ISSUE_REAL_INVOICES'
  | 'IMPORT_REAL_STUDENTS'
  | 'CREATE_PARENT_LOGINS';

export interface SchoolApprovalRecord {
  id: string;
  tenant_id: string;
  school_name: string;
  school_slug: string;
  school_code: string;
  school_type: SchoolType;
  ownership_type?: SchoolOwnershipType | null;
  requested_status: TenantStatus;
  branch_count: number;
  admin_name: string;
  admin_email: string;
  official_phone: string;
  school_email: string;
  county: string;
  documents_count: number;
  document_names: string[];
  status: SchoolApprovalStatus;
  reviewer_name: string | null;
  review_notes: string | null;
  rejection_reason: string | null;
  submitted_by: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  updated_at: string;
  demo_request_id?: string | null;
  invite_id?: string | null;
  sales_owner?: string | null;
  reviewer_id?: string | null;
  reviewer_role?: ReviewerRole | null;
  decision?: 'APPROVE' | 'REQUEST_INFO' | 'REJECT' | 'RETURN' | 'SUSPEND' | 'EXPIRE' | null;
  reason?: string | null;
  decided_at?: string | null;
  invited_at?: string | null;
  registered_at?: string | null;
  under_review_at?: string | null;
  info_requested_at?: string | null;
  resubmitted_at?: string | null;
  provisioned_at?: string | null;
  activated_at?: string | null;
  first_activity_at?: string | null;
  sla_paused_at?: string | null;
  sla_paused_ms?: number;
  info_reply_due_at?: string | null;
  trial_starts_at?: string | null;
  trial_ends_at?: string | null;
  can_reapply?: boolean;
  moe_registration_no?: string | null;
  school_level?: string | null;
  physical_address?: string | null;
  selected_modules?: SchoolPlanModuleKey[];
  email_verified?: boolean;
  phone_verified?: boolean;
  documents?: SchoolDocumentVerification[];
  terms_acceptance?: TermsAcceptance | null;
  checklist?: ReviewerChecklistState;
  provisioning_job?: ProvisioningJob | null;
  onboarding_checklist_completed?: string[];
}

/* ------------------------------------------------------------------ */
/* School Calendar Events                                              */
/* ------------------------------------------------------------------ */

export type SchoolCalendarEventType = 'EVENT' | 'HOLIDAY' | 'MID_TERM_BREAK' | 'EXAM';

export interface SchoolCalendarEvent {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  academic_year_id: string | null;
  academic_term_id: string | null;
  title: string;
  event_type: SchoolCalendarEventType;
  start_date: string;
  end_date: string;
  is_all_day: boolean;
  location: string | null;
  description: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/* ------------------------------------------------------------------ */
/* Library Management                                                  */
/* ------------------------------------------------------------------ */

export type LibraryCopyStatus =
  | 'AVAILABLE'
  | 'ISSUED'
  | 'RESERVED'
  | 'MAINTENANCE'
  | 'IN_REPAIR'
  | 'DAMAGED'
  | 'LOST'
  | 'WITHDRAWN';
export type LibraryCopyCondition = 'NEW' | 'GOOD' | 'FAIR' | 'POOR';
export type LibraryCopySource = 'PURCHASE' | 'DONATION' | 'GOVERNMENT_ISSUE';
export type LibraryBorrowerType = 'STUDENT' | 'TEACHER' | 'STAFF';
export type LibraryLoanStatus = 'ISSUED' | 'OVERDUE' | 'RETURNED' | 'LOST';
export type LibraryReturnCondition = 'GOOD' | 'DAMAGED' | 'LOST';
export type LibraryLostItemFeeMode = 'REPLACEMENT_COST' | 'FIXED' | 'CUSTOM';
export type LibraryMemberStatus = 'ACTIVE' | 'SUSPENDED' | 'EXPIRED';
export type LibraryReservationStatus = 'WAITING' | 'READY' | 'FULFILLED' | 'CANCELLED' | 'EXPIRED';
export type LibraryFineType = 'OVERDUE' | 'LOST' | 'DAMAGED' | 'OTHER';
export type LibraryFineStatus = 'PENDING' | 'INVOICED' | 'PAID' | 'WAIVED';
export type LibraryStocktakeStatus = 'OPEN' | 'COUNTED' | 'POSTED';
export type LibraryStocktakeFoundStatus = 'PENDING' | 'FOUND' | 'MISSING' | 'MISPLACED';
export type LibraryClassSetStatus = 'ACTIVE' | 'RECONCILED';

export interface LibrarySettings {
  tenant_id: string;
  isEnabled: boolean;
  loanDaysStudent: number;
  loanDaysStaff: number;
  maxLoansStudent: number;
  maxLoansStaff: number;
  maxRenewals: number;
  finePerDay: number;
  fineCap: number | null;
  graceDays: number;
  blockBorrowingAtFineAmount: number;
  lostItemFeeMode: LibraryLostItemFeeMode;
  fixedLostItemFee: number;
  fineCountsWeekendsAndHolidays: boolean;
  skipClosedCalendarDays: boolean;
  postFinesToFees: boolean;
  allowSelfReservation: boolean;
  updatedAt?: string;
}

export interface LibraryCategory {
  id: string;
  tenant_id: string;
  name: string;
  code: string | null;
  description: string | null;
  defaultLoanDays?: number | null;
  isActive: boolean;
  bookCount?: number;
  created_at?: string;
}

export interface LibraryShelfLocation {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  name: string;
  code: string | null;
  notes: string | null;
  isActive: boolean;
  bookCount?: number;
  copyCount?: number;
  created_at?: string;
}

export interface LibraryCopy {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  bookId: string;
  accessionNumber: string;
  status: LibraryCopyStatus;
  shelfLocationId?: string | null;
  shelfLocationName?: string | null;
  condition?: LibraryCopyCondition;
  price?: number | null;
  source?: LibraryCopySource;
  acquisitionRef?: string | null;
  acquiredDate: string | null;
  conditionNote: string | null;
  activeLoan?: {
    loanId: string;
    borrowerName: string;
    borrowerType: LibraryBorrowerType;
    dueDate: string;
  } | null;
  created_at?: string;
}

export interface LibraryBook {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  branchName?: string | null;
  title: string;
  subtitle: string | null;
  author: string;
  isbn: string | null;
  categoryId: string | null;
  categoryName?: string | null;
  publisher: string | null;
  publicationYear: number | null;
  edition: string | null;
  language?: string | null;
  classification?: string | null;
  subjectArea: string | null;
  gradeLevel: string | null;
  shelfLocation: string | null;
  shelfLocationId?: string | null;
  dailyFineAmount: number;
  replacementCost?: number | null;
  isReferenceOnly?: boolean;
  tags?: string[];
  description: string | null;
  isActive: boolean;
  totalCopies: number;
  availableCopies: number;
  copies?: LibraryCopy[];
  createdAt?: string;
}

export interface LibraryLoan {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  copyId: string;
  accessionNumber: string;
  borrowerType: LibraryBorrowerType;
  borrowerId: string;
  borrowerName: string;
  borrowerIdentifier: string;
  issuedDate: string;
  dueDate: string;
  returnedDate: string | null;
  renewalCount?: number;
  status: LibraryLoanStatus;
  returnCondition: LibraryReturnCondition | null;
  daysOverdue: number;
  estimatedFine: number;
  fineAmount: number;
  finePaid: boolean;
  finePaymentOrderId?: string | null;
  notes: string | null;
  issuedByName?: string | null;
  createdAt?: string;
}

export interface LibraryMember {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  memberType: LibraryBorrowerType;
  studentId: string | null;
  staffId: string | null;
  fullName: string;
  identifier: string;
  cardNo: string;
  status: LibraryMemberStatus;
  joinedAt: string;
  activeLoansCount: number;
  overdueLoansCount: number;
  unpaidFineAmount: number;
  gradeOrDepartment?: string | null;
}

export interface LibraryReservation {
  id: string;
  tenant_id: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  memberId: string;
  memberName: string;
  memberIdentifier: string;
  memberType: LibraryBorrowerType;
  requestedAt: string;
  status: LibraryReservationStatus;
  readyAt: string | null;
  holdExpiresAt: string | null;
  copyId: string | null;
  accessionNumber?: string | null;
  notes?: string | null;
}

export interface LibraryFine {
  id: string;
  tenant_id: string;
  memberId: string;
  memberName: string;
  memberIdentifier: string;
  loanId: string | null;
  bookTitle?: string | null;
  accessionNumber?: string | null;
  type: LibraryFineType;
  amount: number;
  accruedDays: number;
  status: LibraryFineStatus;
  waivedBy: string | null;
  waiverReason: string | null;
  feeInvoiceLineId: string | null;
  feeInvoiceNumber?: string | null;
  feeInvoiceStatus?: InvoiceStatus | null;
  studentId?: string | null;
  createdAt: string;
}

export interface LibraryStocktakeLine {
  id: string;
  stocktakeId: string;
  copyId: string;
  bookId: string;
  bookTitle: string;
  accessionNumber: string;
  shelfLocation: string | null;
  expectedStatus: LibraryCopyStatus;
  foundStatus: LibraryStocktakeFoundStatus;
  notes: string | null;
}

export interface LibraryStocktake {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  title: string;
  date: string;
  status: LibraryStocktakeStatus;
  shelfLocationId: string | null;
  shelfLocationName?: string | null;
  countedBy: string | null;
  approvedBy: string | null;
  lines: LibraryStocktakeLine[];
  createdAt: string;
}

export interface LibraryClassSet {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  bookId: string;
  bookTitle: string;
  gradeLevelId: string | null;
  gradeLevelName: string;
  classroomId: string | null;
  classroomName: string | null;
  termId: string | null;
  termName: string;
  issuedToStaffId: string;
  issuedToStaffName: string;
  quantityIssued: number;
  quantityReturned: number;
  quantityLost: number;
  issuedAt: string;
  returnedAt: string | null;
  status: LibraryClassSetStatus;
  notes: string | null;
}

export interface LibraryClearanceStatus {
  memberId: string;
  memberName: string;
  memberType: LibraryBorrowerType;
  identifier: string;
  cardNo: string;
  memberStatus: LibraryMemberStatus;
  activeLoansCount: number;
  overdueLoansCount: number;
  unpaidFinesAmount: number;
  cleared: boolean;
  blockingReasons: string[];
}

export interface LibraryReportSnapshot {
  collectionSize: {
    totalTitles: number;
    totalCopies: number;
    availableCopies: number;
    issuedCopies: number;
    lostOrDamagedCopies: number;
    byCategory: Array<{ name: string; titles: number; copies: number }>;
    bySource: Array<{ source: string; copies: number }>;
  };
  overdueLoans: LibraryLoan[];
  popularTitles: Array<{
    bookId: string;
    title: string;
    author: string;
    loanCount: number;
    totalCopies: number;
  }>;
  borrowingByType: Array<{ type: LibraryBorrowerType; active: number; total: number }>;
  lostAndDamagedCopies: Array<{
    copyId: string;
    accessionNumber: string;
    bookTitle: string;
    status: LibraryCopyStatus;
    conditionNote: string | null;
  }>;
  finesSummary: {
    totalAssessed: number;
    collected: number;
    waived: number;
    pending: number;
  };
}

export interface LibraryBorrowerOption {
  id: string;
  type: LibraryBorrowerType;
  fullName: string;
  identifier: string;
  branchId: string | null;
  cardNo?: string;
  memberStatus?: LibraryMemberStatus;
  activeLoansCount?: number;
  unpaidFineAmount?: number;
}

export interface LibrarySummary {
  totalTitles: number;
  totalCopies: number;
  availableCopies: number;
  categoriesCount: number;
  shelfLocationsCount?: number;
  membersCount?: number;
  activeReservationsCount?: number;
  activeLoans: number;
  overdueLoans: number;
  outstandingFines: number;
  scopedToBorrower: boolean;
}

/* ------------------------------------------------------------------ */
/* Timetable & Scheduling                                              */
/* ------------------------------------------------------------------ */

export type WeekdayKey = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY';
export type TimetablePeriodType = 'LESSON' | 'BREAK' | 'LUNCH' | 'ASSEMBLY' | 'GAMES';
export type TimetableRoomType = 'CLASSROOM' | 'LAB' | 'ICT' | 'HALL' | 'LIBRARY' | 'FIELD';
export type TimetableVersionStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type TeacherAvailabilityType = 'AVAILABLE' | 'PREFERRED_OFF' | 'UNAVAILABLE';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type SubstitutionStatus = 'PENDING' | 'ASSIGNED' | 'NO_COVER_NEEDED';

export interface TimetableSettings {
  id?: string;
  tenant_id: string;
  daysOfWeek: WeekdayKey[];
  defaultPeriodsPerDay: number;
  allowDoublePeriods: boolean;
  maxConsecutiveLessonsPerTeacher: number;
  maxLessonsPerTeacherPerDay: number;
  requireLabForPractical: boolean;
}

export interface TimetablePeriod {
  id: string;
  tenant_id: string;
  name: string;
  startTime: string;
  endTime: string;
  type: TimetablePeriodType;
  sortOrder: number;
  dayOfWeek: WeekdayKey | null;
  isActive: boolean;
}

export interface TimetableRoom {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  name: string;
  code: string | null;
  type: TimetableRoomType;
  capacity: number | null;
  isActive: boolean;
}

export interface TimetableVersion {
  id: string;
  tenant_id: string;
  termId: string;
  termName?: string;
  name: string;
  status: TimetableVersionStatus;
  publishedAt: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface SubjectAllocation {
  id: string;
  tenant_id: string;
  termId: string;
  streamId: string;
  streamLabel: string;
  subjectId: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  lessonsPerWeek: number;
  requiresDouble: boolean;
  preferredRoomType: TimetableRoomType | null;
  placedLessons: number;
  remainingLessons: number;
}

export interface TimetableEntry {
  id: string;
  tenant_id: string;
  versionId: string;
  dayOfWeek: WeekdayKey;
  periodId: string;
  periodName: string;
  startTime: string;
  endTime: string;
  streamId: string;
  streamLabel: string;
  subjectId: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  roomId: string | null;
  roomName: string | null;
  roomType: TimetableRoomType | null;
  isDouble: boolean;
  doubleGroupId: string | null;
  lockedByAdmin: boolean;
  notes: string | null;
}

export interface TeacherAvailability {
  id: string;
  tenant_id: string;
  teacherId: string;
  teacherName: string;
  termId: string;
  dayOfWeek: WeekdayKey;
  periodId: string;
  periodName: string;
  availability: TeacherAvailabilityType;
  reason: string | null;
  approvalStatus: ApprovalStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface TimetableSubstitution {
  id: string;
  tenant_id: string;
  date: string;
  timetableEntryId: string;
  absentTeacherId: string;
  absentTeacherName: string;
  coverTeacherId: string | null;
  coverTeacherName: string | null;
  status: SubstitutionStatus;
  reason: string | null;
  subjectName: string;
  streamLabel: string;
  periodName: string;
  startTime: string;
  endTime: string;
  roomName: string | null;
}

export interface TimetableChangeLog {
  id: string;
  tenant_id: string;
  versionId: string;
  versionName: string;
  action: string;
  reason: string | null;
  changedBy: string | null;
  changedByName: string | null;
  changedAt: string;
}

export interface TimetableConflictItem {
  code: string;
  message: string;
  entryId?: string;
}

export interface TimetableValidationReport {
  totalEntries: number;
  hardConflictCount: number;
  softWarningCount: number;
  unplacedAllocationCount: number;
  hardConflicts: TimetableConflictItem[];
  softWarnings: TimetableConflictItem[];
}

export interface TimetableStreamOption {
  id: string;
  label: string;
  branchId: string;
  gradeLevelId: string;
}

export interface TimetableTeacherOption {
  id: string;
  fullName: string;
  email: string;
  employeeNumber: string;
}

export interface TimetableMeta {
  terms: Array<{ id: string; name: string; startDate: string; endDate: string; isCurrent: boolean }>;
  streams: TimetableStreamOption[];
  subjects: Array<{ id: string; name: string; code: string; isCore: boolean }>;
  teachers: TimetableTeacherOption[];
  rooms: TimetableRoom[];
  periods: TimetablePeriod[];
  settings: TimetableSettings;
  teacherProfile: TimetableTeacherOption | null;
}

export interface TimetableReportData {
  version: TimetableVersion | null;
  summary: {
    totalScheduledLessons: number;
    hardConflictCount: number;
    softWarningCount: number;
    unplacedAllocationCount: number;
    assignedSubstitutions: number;
    pendingSubstitutions: number;
  };
  teacherLoads: Array<{
    teacherId: string;
    teacherName: string;
    employeeNumber: string;
    weeklyLessons: number;
    byDay: Record<string, number>;
    assignedCovers: number;
    exceedsMaxDaily: boolean;
  }>;
  roomUtilization: Array<{
    roomId: string;
    name: string;
    type: TimetableRoomType;
    capacity: number | null;
    bookedSlots: number;
    totalAvailableSlots: number;
    utilizationPercent: number;
  }>;
  unplacedAllocations: Array<{
    allocationId: string;
    streamLabel: string;
    subjectName: string;
    teacherName: string;
    placedLessons: number;
    requiredLessons: number;
    remainingLessons: number;
  }>;
}

export interface MyTimetableResponse {
  version: TimetableVersion | null;
  settings: TimetableSettings;
  periods: TimetablePeriod[];
  entries: TimetableEntry[];
  substitutions: TimetableSubstitution[];
  teacher?: TimetableTeacherOption | null;
  student?: { id: string; fullName: string; admissionNumber: string } | null;
  stream?: TimetableStreamOption | null;
}

export interface ParentChildTimetableResponse {
  version: TimetableVersion | null;
  settings: TimetableSettings;
  periods: TimetablePeriod[];
  entries: TimetableEntry[];
  stream: TimetableStreamOption | null;
  child: { id: string; fullName: string; admissionNumber: string } | null;
}

/* ------------------------------------------------------------------ */
/* Stripe Payments, Connect v2 Payouts & Tenant SaaS Subscriptions     */
/* ------------------------------------------------------------------ */

export type StripeOnboardingStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'ACTION_REQUIRED' | 'ACTIVE';
export type SubscriptionTier = 'CAMPUS_CORE' | 'MULTI_BRANCH_GROWTH' | 'INSTITUTIONAL_ENTERPRISE';
export type BillingInterval = 'month' | 'year';
export type SubscriptionStatus =
  | 'TRIALING'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'CANCELED'
  | 'UNPAID'
  | 'INCOMPLETE';
export type StripePaymentPurpose =
  | 'INVOICE'
  | 'WALLET_TOPUP'
  | 'ACTIVITY_EVENT'
  | 'LIBRARY_FINE'
  | 'TENANT_SUBSCRIPTION';
export type StripePaymentOrderStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'REFUNDED'
  | 'DISPUTED'
  | 'CANCELED';

export interface StripeConnectedAccount {
  tenant_id: string;
  stripe_account_id: string;
  onboarding_status: StripeOnboardingStatus;
  transfers_capability_status: string;
  requirements_status: string;
  payouts_enabled: boolean;
  details_submitted: boolean;
  platform_fee_bps: number;
  default_currency: string;
  country: string;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenantSubscription {
  id: string;
  tenant_id: string;
  tier: SubscriptionTier;
  billing_interval: BillingInterval;
  status: SubscriptionStatus;
  stripe_customer_account_id: string | null;
  stripe_subscription_id: string | null;
  stripe_price_id: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  created_at: string;
  updated_at: string;
}

export interface StripePaymentOrder {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  actor_user_id: string | null;
  guardian_id: string | null;
  student_id: string | null;
  purpose: StripePaymentPurpose;
  target_entity_id: string;
  currency: string;
  gross_amount_cents: number;
  application_fee_cents: number;
  status: StripePaymentOrderStatus;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  stripe_charge_id: string | null;
  stripe_transfer_id: string | null;
  payment_method_type: string | null;
  receipt_url: string | null;
  failure_reason: string | null;
  idempotency_key: string;
  metadata: Record<string, unknown>;
  fulfilled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StripeCheckoutSessionResponse {
  clientSecret: string;
  checkoutSessionId: string;
  paymentOrder: StripePaymentOrder;
  mockMode?: boolean;
}

export interface StripeConnectAccountSessionResponse {
  clientSecret: string;
  account: StripeConnectedAccount;
  mockMode?: boolean;
}

/* ------------------------------------------------------------------ */
/* Jenga API v3 M-Pesa STK / USSD Push                                */
/* ------------------------------------------------------------------ */

export type JengaTelco = 'Safaricom' | 'Airtel' | 'Equitel';
export type JengaPushType = 'STK' | 'USSD';
export type JengaPaymentStatus = 'PENDING' | 'ACKNOWLEDGED' | 'SUCCEEDED' | 'FAILED' | 'CANCELED';
export type JengaPaymentPurpose = 'INVOICE' | 'WALLET_TOPUP' | 'ACTIVITY_EVENT' | 'LIBRARY_FINE';

export interface JengaMerchantConfig {
  tenant_id: string;
  account_number: string;
  account_name: string;
  country_code: string;
  default_telco: JengaTelco;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface JengaConfigResponse {
  config: JengaMerchantConfig | null;
  liveGatewayConfigured: boolean;
  mockMode?: boolean;
}

export interface JengaPaymentRequest {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  actor_user_id: string | null;
  guardian_id: string | null;
  student_id: string | null;
  purpose: JengaPaymentPurpose;
  target_entity_id: string;
  payment_ref: string;
  mobile_number: string;
  telco: JengaTelco;
  push_type: JengaPushType;
  currency: string;
  amount_cents: number;
  merchant_account_number: string;
  status: JengaPaymentStatus;
  jenga_transaction_id: string | null;
  telco_reference: string | null;
  debited_amount: number | null;
  charge_amount: number | null;
  failure_reason: string | null;
  idempotency_key: string;
  metadata: Record<string, unknown>;
  fulfilled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface JengaStkPushResponse {
  paymentRequest: JengaPaymentRequest;
  gatewayMessage?: string;
  mockMode?: boolean;
}

/* ------------------------------------------------------------------ */
/* Jenga API v3 PesaLink Transfers, EOD Statement & Tx Details Query  */
/* ------------------------------------------------------------------ */

export type JengaPesaLinkDestinationType = 'BANK' | 'MOBILE';
export type JengaPesaLinkPurposeCategory =
  | 'SUPPLIER_PAYOUT'
  | 'REFUND'
  | 'STAFF_REIMBURSEMENT'
  | 'INTERNAL_SWEEP'
  | 'OTHER';
export type JengaPesaLinkStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED';

export interface JengaPesaLinkTransfer {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  actor_user_id: string | null;
  destination_type: JengaPesaLinkDestinationType;
  source_account_number: string;
  source_country_code: string;
  source_name: string;
  destination_name: string;
  destination_bank_code: string;
  destination_account_number: string | null;
  destination_mobile_number: string | null;
  destination_country_code: string;
  currency: string;
  amount_cents: number;
  transfer_reference: string;
  transfer_date: string;
  description: string;
  purpose_category: JengaPesaLinkPurposeCategory;
  status: JengaPesaLinkStatus;
  jenga_transaction_id: string | null;
  gateway_message: string | null;
  failure_reason: string | null;
  journal_entry_id: string | null;
  idempotency_key: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type JengaReconciliationRunStatus = 'OPEN' | 'RECONCILED' | 'VARIANCE_FLAGGED';
export type JengaReconciliationMatchStatus =
  | 'MATCHED'
  | 'UNMATCHED_STATEMENT'
  | 'MISSING_IN_STATEMENT'
  | 'AMOUNT_MISMATCH'
  | 'MANUALLY_RESOLVED';

export interface JengaReconciliationRun {
  id: string;
  tenant_id: string;
  actor_user_id: string | null;
  account_number: string;
  country_code: string;
  from_date: string;
  to_date: string;
  currency: string;
  closing_balance: number | null;
  statement_credits_total: number;
  statement_debits_total: number;
  total_statement_lines: number;
  matched_count: number;
  unmatched_statement_count: number;
  missing_from_statement_count: number;
  variance_amount: number;
  status: JengaReconciliationRunStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface JengaReconciliationItem {
  id: string;
  run_id: string;
  tenant_id: string;
  source: 'STATEMENT' | 'LEDGER_ONLY';
  statement_reference: string | null;
  serial: string | null;
  posted_at: string | null;
  transaction_date: string | null;
  description: string;
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  match_status: JengaReconciliationMatchStatus;
  matched_entity_type: string | null;
  matched_entity_id: string | null;
  matched_reference: string | null;
  ledger_amount: number | null;
  resolution_note: string | null;
  created_at: string;
}

export interface JengaReconciliationRunDetail {
  run: JengaReconciliationRun;
  items: JengaReconciliationItem[];
}

export interface JengaTransactionGatewayDetails {
  state?: string;
  stateCode?: number;
  dateCreated?: string;
  code?: number;
  message?: string;
  amount?: number | string;
  charge?: number | string;
  transactionReference?: string;
  serviceName?: string;
  biller?: string;
}

export interface JengaTransactionQueryResult {
  reference: string;
  gateway: JengaTransactionGatewayDetails;
  matchedStkRequest: JengaPaymentRequest | null;
  matchedPesaLinkTransfer: JengaPesaLinkTransfer | null;
  matchedFeePayment: Pick<
    FeePayment,
    'id' | 'invoice_id' | 'amount' | 'method' | 'reference' | 'paid_at' | 'journal_entry_id'
  > | null;
  autoReconciled: boolean;
  mockMode?: boolean;
}

/* ------------------------------------------------------------------ */
/* Safaricom M-Pesa Daraja APIs (STK, C2B, B2C, Hakikisha, Query/Rev) */
/* ------------------------------------------------------------------ */

export type DarajaShortcodeType = 'PAYBILL' | 'TILL';
export type DarajaC2BResponseType = 'Completed' | 'Cancelled';
export type DarajaStkStatus = 'PENDING' | 'ACKNOWLEDGED' | 'SUCCEEDED' | 'FAILED' | 'CANCELED';
export type DarajaPaymentPurpose = 'INVOICE' | 'WALLET_TOPUP' | 'ACTIVITY_EVENT' | 'LIBRARY_FINE';
export type DarajaC2BStatus = 'VALIDATED' | 'REJECTED' | 'CONFIRMED' | 'REVERSED';
export type DarajaC2BValidationStatus = 'ACCEPTED' | 'REJECTED' | 'NOT_APPLICABLE';
export type DarajaB2CCommandId = 'BusinessPayment' | 'SalaryPayment' | 'PromotionPayment';
export type DarajaB2CPurposeCategory =
  | 'SUPPLIER_PAYOUT'
  | 'REFUND'
  | 'STAFF_REIMBURSEMENT'
  | 'BURSARY'
  | 'OTHER';
export type DarajaB2CStatus = 'PENDING' | 'ACKNOWLEDGED' | 'SUCCEEDED' | 'FAILED' | 'TIMEOUT';
export type DarajaOperationType =
  | 'TX_STATUS'
  | 'REVERSAL'
  | 'B2C_HAKIKISHA'
  | 'MOBILE_VALIDATION';
export type DarajaOperationStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'TIMEOUT';

export interface DarajaMerchantConfig {
  tenant_id: string;
  shortcode: string;
  shortcode_type: DarajaShortcodeType;
  account_name: string;
  c2b_hakikisha_enabled: boolean;
  b2c_hakikisha_enabled: boolean;
  c2b_response_type: DarajaC2BResponseType;
  c2b_registered_at: string | null;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface DarajaConfigResponse {
  config: DarajaMerchantConfig | null;
  liveGatewayConfigured: boolean;
  initiatorConfigured?: boolean;
  mockMode?: boolean;
}

export interface DarajaStkRequest {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  actor_user_id: string | null;
  guardian_id: string | null;
  student_id: string | null;
  purpose: DarajaPaymentPurpose;
  target_entity_id: string;
  shortcode: string;
  phone_number: string;
  account_reference: string;
  transaction_desc: string;
  currency: string;
  amount_cents: number;
  merchant_request_id: string | null;
  checkout_request_id: string | null;
  mpesa_receipt_number: string | null;
  result_code: string | null;
  result_desc: string | null;
  status: DarajaStkStatus;
  idempotency_key: string;
  metadata: Record<string, unknown>;
  fulfilled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DarajaStkPushResponse {
  stkRequest: DarajaStkRequest;
  gatewayMessage?: string;
  mockMode?: boolean;
}

export interface DarajaStkQueryResponse {
  stkRequest: DarajaStkRequest;
  gateway?: Record<string, unknown>;
  recovered: boolean;
  mockMode?: boolean;
}

export interface DarajaC2BTransaction {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  trans_id: string;
  transaction_type: string;
  trans_time: string;
  trans_amount: number;
  shortcode: string;
  bill_ref_number: string;
  msisdn: string;
  payer_first_name: string | null;
  payer_middle_name: string | null;
  payer_last_name: string | null;
  validation_status: DarajaC2BValidationStatus;
  validation_code: string | null;
  validation_reason: string | null;
  matched_student_id: string | null;
  matched_invoice_id: string | null;
  fee_payment_id: string | null;
  journal_entry_id: string | null;
  status: DarajaC2BStatus;
  created_at: string;
  updated_at: string;
}

export interface DarajaB2CPayout {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  actor_user_id: string | null;
  command_id: DarajaB2CCommandId;
  party_a: string;
  party_b: string;
  recipient_name: string;
  hakikisha_verified: boolean;
  hakikisha_customer_name: string | null;
  amount_cents: number;
  currency: string;
  originator_conversation_id: string;
  conversation_id: string | null;
  transaction_id: string | null;
  remarks: string;
  occasion: string | null;
  purpose_category: DarajaB2CPurposeCategory;
  status: DarajaB2CStatus;
  result_code: string | null;
  result_desc: string | null;
  journal_entry_id: string | null;
  idempotency_key: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DarajaTransactionOp {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  actor_user_id: string | null;
  operation_type: DarajaOperationType;
  target_transaction_id: string | null;
  target_msisdn: string | null;
  amount: number | null;
  originator_conversation_id: string | null;
  conversation_id: string | null;
  status: DarajaOperationStatus;
  verified_customer_name: string | null;
  carrier_name: string | null;
  is_valid_msisdn: boolean | null;
  result_code: string | null;
  result_desc: string | null;
  remarks: string | null;
  response_payload: Record<string, unknown>;
  journal_entry_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DarajaTreasuryState {
  c2bTransactions: DarajaC2BTransaction[];
  b2cPayouts: DarajaB2CPayout[];
  transactionOps: DarajaTransactionOp[];
  stkRequests: DarajaStkRequest[];
}

export interface DarajaMobileValidationResult {
  operation: DarajaTransactionOp;
  validation: {
    isValid: boolean;
    normalizedMsisdn: string;
    carrierName: string;
    kycSupported: boolean;
    kycMatched: boolean | null;
    message: string;
  };
}

export type BrilioSendPath = 'direct' | 'file_upload' | 'group';
export type BrilioSmsType = 'transactional' | 'promotional';
export type BrilioAudienceSource =
  | 'ALL_GUARDIANS'
  | 'CLASSROOM'
  | 'GRADE_LEVEL'
  | 'OVERDUE_FEES'
  | 'CUSTOM_NUMBERS'
  | 'CSV_UPLOAD'
  | 'CONTACT_GROUP';
export type BrilioCampaignStatus =
  | 'QUEUED'
  | 'SENT'
  | 'SCHEDULED'
  | 'PARTIAL'
  | 'FAILED'
  | 'SIMULATED';
export type BrilioRecipientStatus = 'SENT' | 'SCHEDULED' | 'FAILED' | 'SIMULATED';

export type SmsProviderName = 'brilio' | 'africastalking';

export interface BrilioContactGroup {
  id: string;
  name: string;
  description?: string;
}

export interface BrilioSmsConfig {
  id: string;
  tenant_id: string;
  provider?: SmsProviderName;
  sender_id: string;
  default_sms_type: BrilioSmsType;
  saved_contact_groups: BrilioContactGroup[];
  africastalking_username?: string;
  africastalking_sender_id?: string;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface BrilioSmsConfigResponse {
  config: BrilioSmsConfig | null;
  liveGatewayConfigured: boolean;
  defaultSenderId: string;
  brilioDocsUrl?: string;
  africasTalkingConfigured?: boolean;
  africasTalkingUsername?: string;
}

export interface BrilioResolvedRecipient {
  phoneNumber: string;
  recipientName: string | null;
  guardianId: string | null;
  studentId: string | null;
}

export interface BrilioSmsCampaign {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  actor_user_id: string | null;
  campaign_name: string | null;
  audience_source: BrilioAudienceSource;
  send_path: BrilioSendPath;
  sms_type: BrilioSmsType;
  provider?: SmsProviderName;
  sender_id: string;
  message: string;
  contact_group_id: string | null;
  scheduled: boolean;
  scheduled_date: string | null;
  scheduled_time: string | null;
  total_recipients: number;
  batch_count: number;
  batch_ids: number[];
  transaction_ids: string[];
  cost_kes: number;
  status: BrilioCampaignStatus;
  provider_mode: 'LIVE' | 'SIMULATION';
  error_message: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface BrilioSmsRecipientLog {
  id: string;
  tenant_id: string;
  campaign_id: string;
  guardian_id: string | null;
  student_id: string | null;
  recipient_name: string | null;
  phone_number: string;
  batch_index: number;
  brilio_batch_id: number | null;
  brilio_transaction_id: string | null;
  status: BrilioRecipientStatus;
  error_message: string | null;
  created_at: string;
}

export interface BrilioSmsStateResponse {
  config: BrilioSmsConfig | null;
  campaigns: BrilioSmsCampaign[];
  recipients: BrilioSmsRecipientLog[];
  liveGatewayConfigured: boolean;
  defaultSenderId: string;
  brilioDocsUrl?: string;
  africasTalkingConfigured?: boolean;
  africasTalkingUsername?: string;
}

export interface BrilioAudienceResolutionResponse {
  totalRecipients: number;
  skippedInvalidCount: number;
  recipients: BrilioResolvedRecipient[];
}

export interface BrilioSendBulkResponse {
  campaign: BrilioSmsCampaign;
  batchIds: number[];
  transactionIds: string[];
  totalRecipients: number;
  costKes: string;
  provider?: SmsProviderName;
}

export type SmsCreditMovementType = 'GRANT' | 'TOPUP' | 'DISPATCH' | 'ADJUSTMENT';

export interface SmsCreditMovement {
  id: string;
  tenant_id: string;
  type: SmsCreditMovementType;
  title: string;
  reason: string;
  delta: number;
  balance_after: number;
  amount_kes?: number | null;
  phone_number?: string | null;
  reference?: string | null;
  created_at: string;
}

export interface SmsCreditBalanceSummary {
  totalAvailable: number;
  freeTotal: number;
  freeUsed: number;
  freeRemaining: number;
  boughtRemaining: number;
  pricePerSmsKes: number;
  hasActivePlan: boolean;
  planName?: string | null;
  movements: SmsCreditMovement[];
}

export interface SmsCreditTopupResponse {
  summary: SmsCreditBalanceSummary;
  movement: SmsCreditMovement;
  messagesAdded: number;
  amountKes: number;
  phoneNumber: string;
  reference: string;
  mode: 'LIVE' | 'SIMULATION';
}

export type FeePlanStatus = 'ACTIVE' | 'DRAFT' | 'ARCHIVED';

export type FeePlanPricingMode = 'UNIFORM' | 'PER_GRADE';

export type FeeLetterLayoutId =
  | 'classic_official'
  | 'modern_clean'
  | 'formal_ministry'
  | 'compact'
  | 'brand_banner'
  | 'kenya_circular';

export interface FeePlanLineItem {
  key: string;
  label: string;
  required: boolean;
  isCustom?: boolean;
  color?: string;
}

export interface FeeLetterheadSettings {
  schoolName: string;
  postalAddress: string;
  websiteOrEmail: string;
  phone: string;
  circularRefPrefix: string;
  bankDetails: string;
  mpesaPaybill: string;
  signatoryName: string;
  signatoryTitle: string;
  footerNote: string;
}

export interface FeePlanLetterConfig {
  defaultGradeId: string;
  includedTermIds: string[];
  layout: FeeLetterLayoutId;
}

export interface FeePlan {
  id: string;
  tenant_id: string;
  academic_year_id: string;
  academic_year_name: string;
  name: string;
  status: FeePlanStatus;
  pricingMode: FeePlanPricingMode;
  gradeIds: string[];
  linkedClassroomIds: string[];
  termIds: string[];
  lineItems: FeePlanLineItem[];
  termAmounts: Record<string, Record<string, number>>;
  gradeTermAmounts?: Record<string, Record<string, Record<string, number>>>;
  letterConfig: FeePlanLetterConfig;
  billedBatchCount: number;
  lastBilledAt: string | null;
  created_at: string;
  updated_at: string;
}

export interface FeeBillingBatch {
  id: string;
  fee_plan_id: string;
  academic_term_id: string;
  academic_term_name: string;
  classroom_ids: string[];
  line_keys: string[];
  per_student_amount: number;
  invoice_count: number;
  skipped_existing_count: number;
  total_amount: number;
  due_date: string;
  status: 'DRAFT' | 'ISSUED';
  note: string;
  invoice_ids: string[];
  created_at: string;
}

export interface TransportSettings {
  tenant_id: string;
  isEnabled: boolean;
  defaultSeatBuffer: number;
  lateTripThresholdMinutes: number;
  complianceEnforcementPolicy: 'BLOCK_TRIP' | 'WARN_ONLY';
  notifyParentsOnBoarding: boolean;
  notifyParentsOnAlighting: boolean;
  requireAlightingConfirmation: boolean;
  updated_at: string;
}

export type VehicleType = 'BUS' | 'MINIBUS' | 'VAN' | 'OTHER';
export type VehicleStatus = 'ACTIVE' | 'UNDER_MAINTENANCE' | 'RETIRED';
export type VehicleComplianceStatus = 'COMPLIANT' | 'EXPIRING_SOON' | 'EXPIRED';

export interface Vehicle {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  registrationNumber: string;
  type: VehicleType;
  capacity: number;
  status: VehicleStatus;
  gpsDeviceId: string | null;
  complianceStatus: VehicleComplianceStatus;
  created_at: string;
}

export type VehicleDocType = 'INSURANCE' | 'INSPECTION' | 'LICENCE' | 'SPEED_GOVERNOR';

export interface VehicleDocument {
  id: string;
  tenant_id: string;
  vehicleId: string;
  type: VehicleDocType;
  documentNumber: string;
  expiryDate: string;
  issuer: string;
  notes: string | null;
  fileUrl: string | null;
}

export type VehicleMaintType = 'SERVICE' | 'REPAIR' | 'TYRES' | 'INSPECTION' | 'OTHER';

export interface VehicleMaintenance {
  id: string;
  tenant_id: string;
  vehicleId: string;
  type: VehicleMaintType;
  title: string;
  description: string;
  cost: number;
  odometer: number;
  serviceDate: string;
  nextDueDate: string | null;
  nextDueOdometer: number | null;
  serviceProvider: string;
}

export interface VehicleFuel {
  id: string;
  tenant_id: string;
  vehicleId: string;
  date: string;
  litres: number;
  amount: number;
  odometer: number;
  filledBy: string;
  station: string;
}

export type CrewRole = 'DRIVER' | 'CONDUCTOR' | 'ATTENDANT';
export type CrewStatus = 'ACTIVE' | 'SUSPENDED' | 'EXPIRED';

export interface TransportCrew {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  staffId: string | null;
  name: string;
  phone: string;
  role: CrewRole;
  licenceNo: string | null;
  licenceClass: string | null;
  licenceExpiry: string | null;
  psvBadgeNo: string | null;
  psvExpiry: string | null;
  goodConductExpiry: string | null;
  status: CrewStatus;
}

export interface Route {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  name: string;
  code: string;
  description: string;
  defaultVehicleId: string | null;
  defaultDriverId: string | null;
  defaultAttendantId: string | null;
  is_active: boolean;
}

export interface RouteStop {
  id: string;
  tenant_id: string;
  routeId: string;
  name: string;
  landmark: string;
  sequenceOrder: number;
  pickupTime: string;
  dropoffTime: string;
  lat: number | null;
  lng: number | null;
}

export type TripType = 'MORNING' | 'AFTERNOON' | 'BOTH';

export interface RouteSchedule {
  id: string;
  tenant_id: string;
  routeId: string;
  tripType: TripType;
  departureTime: string;
  days: string[];
}

export type EnrolmentStatus = 'ACTIVE' | 'WAITING_LIST' | 'SUSPENDED' | 'ENDED';

export interface TransportEnrolment {
  id: string;
  tenant_id: string;
  branch_id?: string | null;
  studentId: string;
  studentName?: string;
  admissionNumber?: string;
  routeId: string;
  routeName?: string;
  stopId: string;
  stopName?: string;
  status: EnrolmentStatus;
  enrolmentDate: string;
  endDate: string | null;
  notes: string | null;
}

export type TripStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface TransportTrip {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  routeId: string;
  routeName?: string;
  vehicleId: string;
  vehicleReg?: string;
  driverId: string;
  driverName?: string;
  attendantId: string | null;
  attendantName?: string | null;
  tripDate: string;
  tripType: 'MORNING' | 'AFTERNOON';
  status: TripStatus;
  odometerStart: number | null;
  odometerEnd: number | null;
  passengerCount: number;
}

export type PassengerStatus =
  | 'PENDING'
  | 'BOARDED'
  | 'ABSENT'
  | 'ALIGHTED'
  | 'NOT_COLLECTED'
  | 'RETURNED_TO_SCHOOL';

export interface TripPassenger {
  id: string;
  tenant_id: string;
  tripId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  gradeName?: string;
  photoUrl?: string | null;
  stopId: string;
  stopName: string;
  stopSequence: number;
  status: PassengerStatus;
  absentInClass: boolean;
  authorizedPersonId: string | null;
  receivedByName: string | null;
  receivedByRelationship: string | null;
  timeBoarded: string | null;
  timeAlighted: string | null;
}

export interface TransportAuthorizedPerson {
  id: string;
  tenant_id: string;
  studentId: string;
  fullName: string;
  relationship: string;
  idNumber: string;
  phone: string;
  isPrimary: boolean;
}

export type ChangeRequestType = 'ROUTE_CHANGE' | 'STOP_CHANGE' | 'CANCELLATION' | 'NEW_ENROLMENT';
export type ChangeRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface TransportChangeRequest {
  id: string;
  tenant_id: string;
  studentId: string;
  studentName?: string;
  requestedById: string;
  requestedByName?: string;
  type: ChangeRequestType;
  currentDetails: string;
  requestedDetails: string;
  targetRouteId?: string | null;
  targetStopId?: string | null;
  reason: string;
  status: ChangeRequestStatus;
  reviewedById: string | null;
  reviewedAt: string | null;
  created_at: string;
}

export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type IncidentType = 'BREAKDOWN' | 'ACCIDENT' | 'DELAY' | 'BEHAVIOUR' | 'LOST_CHILD' | 'OTHER';
export type IncidentStatus = 'OPEN' | 'INVESTIGATING' | 'RESOLVED';

export interface TransportIncident {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  tripId: string | null;
  vehicleId: string | null;
  reportedById: string;
  reportedByName?: string;
  severity: IncidentSeverity;
  type: IncidentType;
  description: string;
  status: IncidentStatus;
  resolutionNotes: string | null;
  created_at: string;
}

export interface TransportReportData {
  tenant_id: string;
  activeEnrolmentsCount: number;
  waitingListCount: number;
  totalVehicles: number;
  compliantVehicles: number;
  totalTripsToday: number;
  completedTripsToday: number;
  routeOccupancy: Array<{ routeName: string; assignedCount: number; capacity: number; percentage: number }>;
  punctualityAudit: Array<{ tripId: string; routeName: string; date: string; status: string; punctuality: string }>;
  expiringDocuments: Array<{ vehicleReg: string; docType: string; expiryDate: string }>;
  totalFuelCostKes: number;
  totalMaintenanceCostKes: number;
  openIncidentsCount: number;
}

// Visitors Management & Gate Safeguarding Module
export type VisitorCategory =
  | 'PARENT'
  | 'CONTRACTOR'
  | 'OFFICIAL'
  | 'PROSPECTIVE'
  | 'DELIVERY'
  | 'GUEST';

export type VisitorLogStatus = 'CHECKED_IN' | 'CHECKED_OUT' | 'FLAGGED';
export type VisitorPreregStatus = 'SCHEDULED' | 'CHECKED_IN' | 'CANCELLED' | 'NO_SHOW';
export type WatchlistAlertLevel = 'ESCORT_REQUIRED' | 'RESTRICTED' | 'BANNED';

export interface VisitorSettings {
  tenant_id: string;
  isEnabled: boolean;
  requireIdVerification: boolean;
  requireHostApproval: boolean;
  overstayThresholdMinutes: number;
  badgePrefix: string;
  gateNames: string[];
  updated_at: string;
}

export interface VisitorLog {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  preregistrationId: string | null;
  badgeNumber: string;
  fullName: string;
  phone: string;
  idNumber: string;
  category: VisitorCategory;
  company: string | null;
  vehicleReg: string | null;
  hostStaffId: string | null;
  hostName: string;
  studentId: string | null;
  studentName: string | null;
  purpose: string;
  gateName: string;
  checkInAt: string;
  checkOutAt: string | null;
  expectedDurationMinutes: number;
  status: VisitorLogStatus;
  watchlistFlagged: boolean;
  categoryDetails?: Record<string, string> | null;
  notes: string | null;
  recordedByName: string | null;
}

export interface VisitorPreregistration {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  fullName: string;
  phone: string;
  idNumber: string | null;
  category: VisitorCategory;
  company: string | null;
  hostStaffId: string | null;
  hostName: string;
  studentId: string | null;
  studentName: string | null;
  purpose: string;
  expectedDate: string;
  expectedTime: string;
  gateName: string;
  status: VisitorPreregStatus;
  notes: string | null;
  created_at: string;
}

export interface VisitorWatchlistEntry {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  fullName: string;
  idNumber: string | null;
  phone: string | null;
  alertLevel: WatchlistAlertLevel;
  reason: string;
  instructions: string | null;
  isActive: boolean;
  created_at: string;
}

export type PassoutType = 'EARLY_PICKUP' | 'MEDICAL' | 'WEEKEND_EXEAT' | 'OFFICIAL_TRIP' | 'OTHER';
export type PassoutStatus = 'PENDING_PICKUP' | 'RELEASED' | 'RETURNED' | 'CANCELLED';

export interface StudentPassout {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  passoutCode: string;
  studentId: string | null;
  studentName: string;
  admissionNumber: string;
  passoutType: PassoutType;
  reason: string;
  collectorName: string;
  collectorIdNumber: string;
  collectorPhone: string;
  relationship: string;
  approvedByName: string;
  gateName: string;
  status: PassoutStatus;
  releasedAt: string | null;
  expectedReturnAt: string | null;
  returnedAt: string | null;
  watchlistFlagged: boolean;
  notes: string | null;
  created_at: string;
}

// Teacher, Parent & Student Portals
export type PortalPersona = 'ADMIN' | 'TEACHER' | 'PARENT' | 'STUDENT' | 'STAFF';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' | 'SUSPENDED';

export type AttendanceSessionType = 'DAILY' | 'LESSON';
export type AttendanceSessionStatus = 'OPEN' | 'SUBMITTED' | 'LOCKED';

export interface AttendanceSession {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  classroom_id: string;
  session_date: string;
  type: AttendanceSessionType;
  timetable_entry_id: string | null;
  status: AttendanceSessionStatus;
  version: number;
  opened_by: string | null;
  submitted_by: string | null;
  submitted_at: string | null;
  locked_at: string | null;
  edited_after_submit: boolean;
  created_at: string;
  updated_at: string;
}

export interface StudentAttendanceRecord {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  academic_term_id: string | null;
  exam_session_id?: string | null;
  classroom_id: string;
  classroom_name?: string;
  session_id?: string | null;
  student_id: string;
  student_name?: string;
  admission_number?: string;
  attendance_date: string;
  status: AttendanceStatus;
  arrival_time?: string | null;
  prefill_source?: string | null;
  version?: number;
  remarks: string | null;
  recorded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceCorrectionItem {
  student_id: string;
  student_name?: string;
  from_status?: AttendanceStatus;
  to_status: AttendanceStatus;
  arrival_time?: string | null;
  remarks?: string | null;
}

export interface AttendanceCorrectionRequest {
  id: string;
  tenant_id: string;
  session_id: string;
  classroom_id?: string;
  classroom_name?: string;
  session_date?: string;
  requested_by: string;
  requested_by_name?: string;
  reason: string;
  changes: AttendanceCorrectionItem[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
}

export type AssessmentType =
  | 'CAT'
  | 'EXAM'
  | 'QUIZ'
  | 'PRACTICAL'
  | 'ASSIGNMENT'
  | 'PROJECT'
  | 'OTHER';

export type AssessmentMode = 'NUMERIC' | 'RUBRIC';
export type AssessmentWorkflowStatus = 'DRAFT' | 'OPEN' | 'SUBMITTED' | 'LOCKED';
export type AssessmentScoreStatus = 'SCORED' | 'ABSENT' | 'EXCUSED' | 'NOT_SAT';

export interface RubricLevel {
  id: string;
  tenant_id: string;
  scale_id: string;
  code: string;
  label: string;
  points: number;
  sort_order: number;
}

export interface RubricScale {
  id: string;
  tenant_id: string;
  name: string;
  created_at: string;
  levels: RubricLevel[];
}

export interface Assessment {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  academic_term_id: string | null;
  classroom_id: string;
  classroom_name?: string;
  subject_id: string;
  subject_name?: string;
  subject_code?: string;
  title: string;
  type: AssessmentType;
  mode?: AssessmentMode;
  rubric_scale_id?: string | null;
  status?: AssessmentWorkflowStatus;
  lock_at?: string | null;
  submitted_at?: string | null;
  locked_at?: string | null;
  version?: number;
  max_score: number;
  weight_percent: number;
  due_date: string | null;
  exam_session_id?: string | null;
  exam_time?: string | null;
  published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssessmentScore {
  id: string;
  tenant_id: string;
  assessment_id: string;
  student_id: string;
  student_name?: string;
  admission_number?: string;
  score: number | null;
  status?: AssessmentScoreStatus;
  rubric_level_id?: string | null;
  version?: number;
  grade_symbol: string | null;
  remarks: string | null;
  graded_by: string | null;
  graded_at: string;
  updated_at?: string;
}

export interface ScoreRowInput {
  student_id: string;
  score?: number | null;
  status?: AssessmentScoreStatus;
  rubric_level_id?: string | null;
  comment?: string | null;
  base_version?: number | null;
}

export interface ScoreRowResult {
  student_id: string;
  result: 'SAVED' | 'UNCHANGED' | 'CONFLICT' | 'INVALID';
  version?: number;
  error?: string;
  server?: {
    score: number | null;
    status: AssessmentScoreStatus;
    rubric_level_id: string | null;
    version: number;
  };
}

export interface AssessmentScoreHistoryItem {
  id: string;
  tenant_id: string;
  score_id: string;
  assessment_id: string;
  student_id: string;
  student_name?: string;
  old_score: number | null;
  new_score: number | null;
  old_status: string | null;
  new_status: string;
  old_rubric_level_id: string | null;
  new_rubric_level_id: string | null;
  changed_by: string | null;
  changed_by_name?: string | null;
  reason: string | null;
  change_request_id: string | null;
  changed_at: string;
}

export interface MarkChangeItem {
  student_id: string;
  student_name?: string;
  old_score?: number | null;
  score?: number | null;
  old_status?: AssessmentScoreStatus;
  status?: AssessmentScoreStatus;
  rubric_level_id?: string | null;
  comment?: string | null;
  base_version?: number | null;
}

export interface MarkChangeRequest {
  id: string;
  tenant_id: string;
  assessment_id: string;
  assessment_title?: string;
  requested_by: string;
  requested_by_name?: string | null;
  reason: string;
  changes: MarkChangeItem[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reviewed_by: string | null;
  reviewed_by_name?: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssessmentAnalysis {
  assessment_id: string;
  enrolled_count: number;
  scored_count: number;
  missing_count: number;
  absent_count: number;
  excused_count: number;
  not_sat_count: number;
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  std_dev: number | null;
  pass_rate_percent: number | null;
  grade_buckets: Array<{ label: string; count: number }>;
  top_students: Array<{ student_id: string; student_name: string; admission_number: string; score: number }>;
  bottom_students: Array<{ student_id: string; student_name: string; admission_number: string; score: number }>;
  missing_students: Array<{ student_id: string; student_name: string; admission_number: string }>;
}

export interface ImportPreviewRow {
  row_number: number;
  identifier: string;
  student_id: string | null;
  student_name: string | null;
  raw_value: string;
  parsed_score: number | null;
  parsed_status: AssessmentScoreStatus | null;
  parsed_rubric_level_id: string | null;
  comment: string | null;
  status: 'VALID' | 'ERROR' | 'CONFLICT' | 'DUPLICATE' | 'UNMATCHED';
  error_message: string | null;
}

export interface ImportPreviewResult {
  assessment_id: string;
  valid_count: number;
  error_count: number;
  conflict_count: number;
  rows: ImportPreviewRow[];
}

export type AssignmentStatus = 'ACTIVE' | 'CLOSED';
export type SubmissionStatus = 'PENDING' | 'SUBMITTED' | 'REVIEWED';

export interface ClassAssignment {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  academic_term_id: string | null;
  classroom_id: string;
  classroom_name?: string;
  subject_id: string;
  subject_name?: string;
  title: string;
  instructions: string;
  due_date: string;
  status: AssignmentStatus;
  created_by: string | null;
  teacher_name?: string;
  created_at: string;
  updated_at: string;
}

export interface AssignmentSubmission {
  id: string;
  tenant_id: string;
  assignment_id: string;
  student_id: string;
  student_name?: string;
  status: SubmissionStatus;
  submission_note: string | null;
  submitted_at: string | null;
  teacher_feedback: string | null;
  updated_at: string;
}

export type StudentBehaviorCategory = 'COMMENDATION' | 'CONDUCT' | 'PASTORAL';

export interface StudentBehaviorNote {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  student_id: string;
  student_name?: string;
  recorded_by: string | null;
  recorded_by_name: string | null;
  category: StudentBehaviorCategory;
  title: string;
  notes: string;
  incident_date: string;
  created_at: string;
}

export type PortalAnnouncementAudience =
  | 'ALL'
  | 'TEACHERS'
  | 'PARENTS'
  | 'STUDENTS'
  | 'CLASSROOM';

export interface PortalAnnouncement {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  target_audience: PortalAnnouncementAudience;
  classroom_id: string | null;
  classroom_name?: string | null;
  title: string;
  body: string;
  priority: 'NORMAL' | 'IMPORTANT';
  published_by: string | null;
  published_by_name: string | null;
  created_at: string;
}

export interface TeacherClassStudent {
  student_id: string;
  admission_number: string;
  first_name: string;
  last_name: string;
  gender: string;
  status: StudentStatus;
  primary_guardian_name: string | null;
  primary_guardian_phone: string | null;
  masked_guardian_phone?: string | null;
  flags?: string[];
  has_allergy_alert?: boolean;
  has_welfare_flag?: boolean;
}

export interface TeacherClassRoster {
  classroom_id: string;
  classroom_name: string;
  grade_level_name: string;
  branch_id: string;
  branch_name: string;
  capacity: number;
  is_class_teacher?: boolean;
  subjects: Array<{
    subject_id: string;
    subject_name: string;
    subject_code: string;
    lessons_per_week: number;
  }>;
  students: TeacherClassStudent[];
}

export type StaffScopedRole =
  | 'CLASS_TEACHER'
  | 'HOD'
  | 'EXAMS_OFFICER'
  | 'PATRON'
  | 'COACH'
  | 'BOARDING_MASTER'
  | 'MATRON'
  | 'DUTY_TEACHER'
  | 'ATTENDANCE_CLERK';

export interface StaffRoleAssignment {
  id: string;
  tenant_id: string;
  staff_id: string;
  role: StaffScopedRole;
  stream_id: string | null;
  department_name: string | null;
  activity_id: string | null;
  hostel_id: string | null;
  duty_date: string | null;
  duty_label: string | null;
  start_date: string;
  end_date: string | null;
  created_at: string;
}

export interface TeacherScope {
  staff_id: string;
  is_admin: boolean;
  roles: StaffScopedRole[];
  assignments: StaffRoleAssignment[];
  class_teacher_stream_ids: string[];
  teaching_stream_ids: string[];
  hod_departments: string[];
  cover_stream_ids_today: string[];
  activity_ids: string[];
  hostel_ids: string[];
}

export interface PortalSettings {
  tenant_id: string;
  parent_messaging: 'OFF' | 'TEMPLATES_ONLY' | 'FREE_TEXT';
  quiet_hours_start: string;
  quiet_hours_end: string;
  messages_per_teacher_per_hour: number;
  marks_lock_grace_hours: number;
  remarks_open_at: string | null;
  remarks_close_at: string | null;
  register_open_time: string;
  register_due_time: string;
  lesson_attendance_enabled: boolean;
  cbc_rubrics_enabled: boolean;
  updated_at: string;
}

export interface TeacherTodayTask {
  id: string;
  type: 'REGISTER_DUE' | 'MARKS_DUE' | 'REMARKS_DUE' | 'APPROVAL' | 'COVER';
  title: string;
  subtitle: string;
  href: string;
  priority: 'HIGH' | 'NORMAL';
}

export interface TeacherTodayDashboard {
  date: string;
  nextLesson: {
    timetable_entry_id: string;
    subject_name: string;
    classroom_id: string;
    classroom_name: string;
    period_name: string;
    start_time: string;
    end_time: string;
    room_name: string | null;
    register_status: AttendanceSessionStatus | 'UNOPENED';
  } | null;
  todayLessons: Array<{
    timetable_entry_id: string;
    subject_id: string;
    subject_name: string;
    classroom_id: string;
    classroom_name: string;
    period_name: string;
    start_time: string;
    end_time: string;
    room_name: string | null;
    is_cover?: boolean;
  }>;
  coverToday: Array<{
    id: string;
    timetable_entry_id: string;
    classroom_name: string;
    subject_name: string;
    period_name: string;
    start_time: string;
    end_time: string;
    original_teacher_name: string;
    note: string | null;
  }>;
  tasks: TeacherTodayTask[];
  alerts: Array<{
    student_id: string;
    student_name: string;
    classroom_id: string;
    classroom_name: string;
    consecutive_absences: number;
    last_absent_date: string;
  }>;
  duties: StaffRoleAssignment[];
  recentNotices: PortalAnnouncement[];
  unreadNoticesCount: number;
  widgetErrors: Partial<Record<'timetable' | 'tasks' | 'alerts' | 'duties' | 'notices', string>>;
}

export type RemarkAuthorType = 'CLASS_TEACHER' | 'SUBJECT_TEACHER' | 'PRINCIPAL';
export type RemarkStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'RETURNED';
export type RemarkSnippetCategory =
  | 'EXCELLENT'
  | 'GOOD'
  | 'IMPROVING'
  | 'DECLINING'
  | 'NEEDS_SUPPORT'
  | 'BEHAVIOUR'
  | 'ATTENDANCE';

export interface ReportRemark {
  id: string;
  tenant_id: string;
  classroom_id: string;
  student_id: string;
  student_name?: string;
  admission_number?: string;
  academic_term_id: string | null;
  author_type: RemarkAuthorType;
  subject_id: string | null;
  author_staff_id: string;
  text: string;
  status: RemarkStatus;
  review_note: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface RemarkSnippet {
  id: string;
  tenant_id: string;
  owner_staff_id: string | null;
  category: RemarkSnippetCategory;
  body: string;
  created_at: string;
}

export type SchemeStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'ARCHIVED' | 'RETURNED';
export type TopicDeliveryStatus = 'PLANNED' | 'IN_PROGRESS' | 'COVERED' | 'MOVED' | 'SKIPPED';
export type LessonPlanStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'RETURNED';
export type LessonDeliveryOutcome = 'TAUGHT' | 'PARTLY_TAUGHT' | 'NOT_TAUGHT';

export interface SchemeOfWork {
  id: string;
  tenant_id: string;
  teacher_id: string;
  teacher_name?: string;
  subject_id: string;
  subject_name?: string;
  grade_level_id: string;
  grade_level_name?: string;
  academic_term_id: string | null;
  title: string;
  status: SchemeStatus;
  reviewed_by: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface SchemeWeek {
  id: string;
  tenant_id: string;
  scheme_id: string;
  week_no: number;
  topic: string;
  subtopic: string | null;
  objectives: string | null;
  activities: string | null;
  resources: string | null;
  assessment_note: string | null;
}

export interface SchemeTopic {
  id: string;
  tenant_id: string;
  scheme_id: string;
  week_no: number;
  order_in_week: number;
  lessons_allocated: number;
  strand: string | null;
  sub_strand: string | null;
  topic: string;
  specific_learning_outcomes: string | null;
  suggested_activities: string | null;
  resources: string | null;
  assessment_method: string | null;
  delivery_status: TopicDeliveryStatus;
  status_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface LessonFlowStage {
  id: string;
  label: string;
  minutes: number;
  notes: string;
  color: 'sky' | 'violet' | 'emerald' | 'amber' | 'slate';
}

export interface LessonPlanContent {
  strand?: string;
  sub_strand?: string;
  topic?: string;
  specific_focus?: string;
  objectives?: string;
  key_inquiry_question?: string;
  starter?: string;
  activities?: string;
  flow_stages?: LessonFlowStage[];
  resources?: string;
  assessment?: string;
  differentiation?: string;
  homework?: string;
}

export interface LessonPlan {
  id: string;
  tenant_id: string;
  teacher_id: string;
  teacher_name?: string;
  scheme_week_id: string | null;
  scheme_topic_id?: string | null;
  timetable_entry_id: string | null;
  classroom_id: string | null;
  classroom_name?: string;
  subject_id: string | null;
  subject_name?: string;
  plan_date: string;
  duration_minutes?: number;
  status?: LessonPlanStatus;
  submitted_at?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  title: string;
  content: LessonPlanContent;
  created_at: string;
  updated_at: string;
}

export interface LessonPlanReview {
  id: string;
  tenant_id: string;
  lesson_plan_id: string;
  actor_id: string;
  actor_name?: string;
  action: 'CREATED' | 'UPDATED' | 'SUBMITTED' | 'APPROVED' | 'RETURNED';
  comment: string | null;
  created_at: string;
}

export interface WorkCoveredEntry {
  id: string;
  tenant_id: string;
  teacher_id: string;
  timetable_entry_id: string | null;
  classroom_id: string;
  classroom_name?: string;
  subject_id: string;
  subject_name?: string;
  scheme_week_id: string | null;
  scheme_topic_id?: string | null;
  lesson_plan_id?: string | null;
  covered_date: string;
  topic_covered: string;
  outcome_status?: LessonDeliveryOutcome;
  learners_present?: number | null;
  learners_achieved?: number | null;
  challenges?: string | null;
  follow_up?: string | null;
  carry_forward?: boolean;
  carried_from_id?: string | null;
  notes: string | null;
  created_at: string;
}

export interface TeachingNote {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  teacher_id: string;
  teacher_name?: string;
  classroom_id: string | null;
  classroom_name?: string | null;
  subject_id: string | null;
  subject_name?: string | null;
  title: string;
  body: string;
  resource_url: string | null;
  published: boolean;
  created_at: string;
  updated_at: string;
}

export interface ExamSession {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  academic_term_id: string | null;
  title: string;
  template_key: string;
  total_marks: number;
  pass_mark: number;
  grading_scale_id: string | null;
  start_date: string;
  end_date: string;
  daily_start_time: string;
  daily_end_time: string;
  exam_days: string[];
  classroom_ids: string[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface WeeklyLessonSlot {
  slot_key: string;
  timetable_entry_id: string;
  date: string;
  day_of_week: string;
  period_name: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  classroom_id: string;
  classroom_name: string;
  grade_level_id: string;
  subject_id: string;
  subject_name: string;
  room_name: string | null;
  is_cover: boolean;
  plan: LessonPlan | null;
  delivery: WorkCoveredEntry | null;
  carried_forward_prompt: {
    from_date: string;
    topic_covered: string;
    follow_up: string | null;
    work_covered_id: string;
  } | null;
  is_past_unrecorded: boolean;
}

export interface HodTeacherSupervisionRow {
  teacher_id: string;
  teacher_name: string;
  teacher_email: string;
  scheduled: number;
  plans: number;
  prepared_percent: number;
  recorded: number;
  not_recorded: number;
  awaiting_review: number;
  behind_plan: number;
}

export interface HodCoverageGapRow {
  classroom_id: string;
  classroom_name: string;
  subject_id: string;
  subject_name: string;
  teacher_id: string;
  teacher_name: string;
  planned_lessons: number;
  delivered_lessons: number;
  behind_by: number;
}

export interface HodSupervisionDashboard {
  week_start: string;
  week_end: string;
  total_scheduled: number;
  total_prepared: number;
  prepared_percent: number;
  awaiting_review_count: number;
  not_recorded_count: number;
  coverage_behind_count: number;
  teachers: HodTeacherSupervisionRow[];
  review_queue: LessonPlan[];
  coverage_gaps: HodCoverageGapRow[];
  latest_plans: LessonPlan[];
}

export type MessageTemplateKey =
  | 'ABSENCE_CHECK_IN'
  | 'ACADEMIC_PROGRESS_UPDATE'
  | 'HOMEWORK_REMINDER'
  | 'MEETING_INVITE';

export interface ParentMessageLog {
  id: string;
  tenant_id: string;
  sender_staff_id: string;
  student_id: string;
  student_name?: string;
  guardian_id: string;
  guardian_name?: string;
  channel: 'SMS' | 'EMAIL' | 'IN_APP';
  template_key: MessageTemplateKey | null;
  body: string;
  status: 'QUEUED' | 'SENT' | 'FAILED' | 'BLOCKED';
  blocked_reason: string | null;
  not_before: string | null;
  sent_at: string | null;
  created_at: string;
}

export interface TimetableSwapRequest {
  id: string;
  tenant_id: string;
  requester_staff_id: string;
  requester_name?: string;
  requester_entry_id: string;
  requester_slot_label?: string;
  partner_staff_id: string;
  partner_name?: string;
  partner_entry_id: string | null;
  partner_slot_label?: string | null;
  swap_date: string;
  reason: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  partner_accepted: 'YES' | 'NO' | null;
  approved_by: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface StaffLeaveBalance {
  id: string;
  tenant_id: string;
  staff_id: string;
  leave_type: string;
  allocated_days: number;
  used_days: number;
  year: number;
}

export interface StaffLeaveRequest {
  id: string;
  tenant_id: string;
  staff_id: string;
  leave_type: string;
  from_date: string;
  to_date: string;
  days_requested: number;
  affected_lessons_count: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reviewed_by: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface StaffPayslip {
  id: string;
  tenant_id: string;
  staff_id: string;
  period_label: string;
  pay_date: string;
  gross_pay: number;
  deductions: number;
  net_pay: number;
  currency: string;
  masked_account: string;
  created_at: string;
}

export interface StaffDocument {
  id: string;
  tenant_id: string;
  staff_id: string;
  title: string;
  category: string;
  reference_masked: string | null;
  issued_date: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface TeacherSelfProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  residential_address: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  avatar_url: string | null;
  staff_number: string | null;
  job_title: string | null;
  department_name: string | null;
}

export interface ChildGradeSummaryItem {
  assessment_id: string;
  title: string;
  type: AssessmentType;
  subject_id: string;
  subject_name: string;
  max_score: number;
  score: number | null;
  percent: number | null;
  grade_symbol: string | null;
  remarks: string | null;
  due_date: string | null;
}

export interface ChildAssignmentItem {
  assignment_id: string;
  title: string;
  subject_name: string;
  instructions: string;
  due_date: string;
  status: AssignmentStatus;
  submission_status: SubmissionStatus;
  submission_note: string | null;
  submitted_at: string | null;
  teacher_feedback: string | null;
}

export interface ParentChildAcademicSnapshot {
  studentId: string;
  attendanceSummary: {
    totalDays: number;
    presentDays: number;
    lateDays: number;
    absentDays: number;
    excusedDays: number;
    attendanceRatePercent: number | null;
  };
  attendanceRecords: StudentAttendanceRecord[];
  grades: ChildGradeSummaryItem[];
  averageScorePercent: number | null;
  assignments: ChildAssignmentItem[];
  behaviorNotes: StudentBehaviorNote[];
  boarding: {
    hostelName: string | null;
    roomNumber: string | null;
    bedLabel: string | null;
    boardingStatus: string | null;
  } | null;
  librarySummary: {
    activeLoansCount: number;
    overdueLoansCount: number;
    outstandingFineAmount: number;
    loans: LibraryLoan[];
  };
  announcements: PortalAnnouncement[];
  teachingNotes?: TeachingNote[];
}

export interface StudentPortalSnapshot {
  student: Student;
  branchName: string;
  currency: string;
  currentEnrollment: {
    academicYear: string;
    gradeLevel: string;
    classroomId: string | null;
    classroomName: string | null;
  } | null;
  academics: ParentChildAcademicSnapshot;
  activities: Array<{
    activityId: string;
    name: string;
    type: string;
    role: string;
    status: string;
  }>;
  upcomingEvents: Array<{
    id: string;
    title: string;
    type: string;
    event_date: string;
    venue: string;
    activityName: string;
  }>;
}