export type TenantStatus = 'ACTIVE' | 'SUSPENDED' | 'TRIAL' | 'ARCHIVED';
export type ScopeLevel = 'TENANT' | 'BRANCH';
export type GradingType = 'PERCENTAGE' | 'GPA' | 'RUBRIC';
export type StudentStatus = 'APPLICANT' | 'ACTIVE' | 'TRANSFERRED' | 'GRADUATED' | 'WITHDRAWN';
export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'VOID';
export type FeePaymentMethod = 'CASH' | 'BANK' | 'MPESA' | 'UNSPECIFIED';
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
  | 'boarding'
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
  | 'FEE_UNSPECIFIED';
export type JournalSourceType =
  | 'MANUAL'
  | 'FEE_INVOICE'
  | 'FEE_PAYMENT'
  | 'EXPENSE'
  | 'SUPPLIER_INVOICE'
  | 'SUPPLIER_PAYMENT'
  | 'STOCK_ISSUE'
  | 'ADJUSTMENT';
export type JournalEntryStatus = 'POSTED' | 'REVERSED';

export interface FinanceSettings {
  tenant_id: string;
  base_currency: string;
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


export interface SchoolDirectoryEntry {
  school_id: string;
  school_name: string;
  school_slug: string;
  school_domain: string | null;
  school_status: TenantStatus;
  structure: SchoolType;
  onboarded_at: string;
  branch_count: number;
  active_branch_count: number;
  admin_count: number;
  student_count: number;
}

export type WalletTransactionType = 'CREDIT' | 'DEBIT';
export type WalletCreditReason = 'CASH_TOPUP' | 'BURSARY' | 'CORRECTION' | 'OTHER';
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

export type DemoRequestStatus = 'PENDING' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';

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
  rejection_reason: string | null;
  scheduled_for: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type SchoolApprovalStatus =
  | 'PENDING_APPROVAL'
  | 'UNDER_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'APPROVED'
  | 'REJECTED';

export interface SchoolApprovalRecord {
  id: string;
  tenant_id: string;
  school_name: string;
  school_slug: string;
  school_code: string;
  school_type: SchoolType;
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

export type LibraryCopyStatus = 'AVAILABLE' | 'ISSUED' | 'RESERVED' | 'MAINTENANCE' | 'DAMAGED' | 'LOST';
export type LibraryBorrowerType = 'STUDENT' | 'TEACHER' | 'STAFF';
export type LibraryLoanStatus = 'ISSUED' | 'OVERDUE' | 'RETURNED' | 'LOST';
export type LibraryReturnCondition = 'GOOD' | 'DAMAGED' | 'LOST';

export interface LibraryCategory {
  id: string;
  tenant_id: string;
  name: string;
  code: string | null;
  description: string | null;
  isActive: boolean;
  bookCount?: number;
  created_at?: string;
}

export interface LibraryCopy {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  bookId: string;
  accessionNumber: string;
  status: LibraryCopyStatus;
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
  subjectArea: string | null;
  gradeLevel: string | null;
  shelfLocation: string | null;
  dailyFineAmount: number;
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
  status: LibraryLoanStatus;
  returnCondition: LibraryReturnCondition | null;
  daysOverdue: number;
  estimatedFine: number;
  fineAmount: number;
  finePaid: boolean;
  notes: string | null;
  issuedByName?: string | null;
  createdAt?: string;
}

export interface LibraryBorrowerOption {
  id: string;
  type: LibraryBorrowerType;
  fullName: string;
  identifier: string;
  branchId: string | null;
}

export interface LibrarySummary {
  totalTitles: number;
  totalCopies: number;
  availableCopies: number;
  categoriesCount: number;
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