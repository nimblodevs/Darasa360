import type {
  Account,
  AccountType,
  Activity,
  ActivityAchievement,
  ActivityEvent,
  ActivityEventParticipant,
  ActivityMembership,
  ActivitySession,
  ActivitySessionAttendance,
  ActivityStaff,
  ActivityTerm,
  AcademicTerm,
  AcademicYear,
  ApprovalAction,
  DarajaB2CCommandId,
  DarajaB2CPayout,
  DarajaB2CPurposeCategory,
  DarajaC2BResponseType,
  DarajaC2BTransaction,
  DarajaConfigResponse,
  DarajaMobileValidationResult,
  DarajaPaymentPurpose,
  DarajaShortcodeType,
  DarajaStkPushResponse,
  DarajaStkQueryResponse,
  DarajaStkRequest,
  DarajaTransactionOp,
  DarajaTreasuryState,
  BoardingBed,
  BoardingBedAllocation,
  BoardingBedRecordStatus,
  BoardingHostel,
  BoardingHostelGender,
  BoardingProfile,
  BoardingProfileStatus,
  BoardingRoom,
  BoardingRoomType,
  BoardingSettings,
  BoardingStaffAssignment,
  BoardingStaffOption,
  BoardingStaffRole,
  BoardingStudent,
  BoardingType,
  AuditEntryInput,
  AuditLog,
  BillingInterval,
  Branch,
  BranchCurriculum,
  BrilioAudienceResolutionResponse,
  BrilioAudienceSource,
  BrilioContactGroup,
  BrilioSendBulkResponse,
  BrilioSendPath,
  BrilioSmsConfigResponse,
  BrilioSmsStateResponse,
  BrilioSmsType,
  Budget,
  BudgetLine,
  SmsProviderName,
  Classroom,
  CostCentre,
  Curriculum,
  Enrollment,
  Expense,
  ExpensePaymentMethod,
  AdminWalletAdjustmentResult,
  AdminWalletDetailResponse,
  AdminWalletListResponse,
  AdminParentDetailResponse,
  AdminParentListResponse,
  FeeBillingBatch,
  FeeLetterheadSettings,
  FeePayment,
  FeePaymentMethod,
  FeePlan,
  FinanceAccountMapping,
  FinanceMappingKey,
  FinanceSettings,
  FiscalPeriod,
  FiscalYear,
  GradeBoundary,
  GradeLevel,
  GradingScale,
  Guardian,
  GuardianChildDetailResponse,
  GuardianChildTile,
  GuardianReconcileReport,
  GuardianVisibilityFlags,
  Invoice,
  InvoiceStatus,
  JengaConfigResponse,
  JengaPaymentPurpose,
  JengaPaymentRequest,
  JengaPesaLinkPurposeCategory,
  JengaPesaLinkTransfer,
  JengaPushType,
  JengaReconciliationItem,
  JengaReconciliationRun,
  JengaReconciliationRunDetail,
  JengaStkPushResponse,
  JengaTelco,
  JengaTransactionQueryResult,
  JournalEntry,
  JournalLine,
  ManagedUserInput,
  NormalBalance,
  OnboardSchoolInput,
  OnboardSchoolResult,
  PeriodCloseCheckResult,
  PettyCashFloat,
  PettyCashTransaction,
  PrimaryGuardianRole,
  Profile,
  RelationshipType,
  Role,
  RoleAssignmentInput,
  SchoolDirectoryEntry,
  SettleAllocationInput,
  SettleInvoicesResult,
  SettleableInvoice,
  SmsCreditBalanceSummary,
  SmsCreditTopupResponse,
  StripeCheckoutSessionResponse,
  StripeConnectAccountSessionResponse,
  StripeConnectedAccount,
  StripePaymentOrder,
  StripePaymentPurpose,
  Student,
  StudentGuardianLink,
  StudentGuardiansResponse,
  Subject,
  SubscriptionTier,
  Tenant,
  TenantSubscription,
  UserBranchRole,
  WalletOverview,
  WalletReasonCode,
  WalletReconcileResult,
  WalletTransaction,
  WalletTransactionType,
} from '@/types/types';
import { isSupabaseMock, supabase } from '@/lib/supabase';
import { functionErrorMessage } from '@/lib/function-error';
import { extractParErrorCode, PAR_ERROR_COPY, ParApiError } from '@/lib/par-errors';
import {
  extractWalletErrorCode,
  retryIdempotentWalletMutation,
  WALLET_ERROR_COPY,
  WalletApiError,
} from '@/lib/wallet-errors';

const LIST_LIMIT = 500;

function rows<T>(data: T[] | null): T[] {
  return Array.isArray(data) ? data : [];
}

function fail(message: string): never {
  throw new Error(message);
}

function describeError(error: { message: string; code?: string } | null): string {
  if (!error) return 'Unknown error';
  if (error.code === '23505') return 'A record with the same unique value already exists.';
  if (error.code === '23503') return 'This record is referenced by other data and cannot be changed.';
  return error.message;
}

/* ------------------------------------------------------------------ */
/* Bootstrap                                                           */
/* ------------------------------------------------------------------ */

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, tenant_id, email, first_name, last_name, role, is_platform_admin, is_active, last_login_at, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();
  if (error) fail(describeError(error));
  return (data as Profile | null) ?? null;
}

export async function touchLastLogin(userId: string): Promise<void> {
  await supabase.from('profiles').update({ last_login_at: new Date().toISOString() }).eq('id', userId);
}

export async function fetchTenant(): Promise<Tenant | null> {
  const { data, error } = await supabase
    .from('tenants')
    .select('id, name, slug, domain, status, school_type, settings, created_at, updated_at')
    .limit(1)
    .maybeSingle();
  if (error) fail(describeError(error));
  return (data as Tenant | null) ?? null;
}

export async function updateTenant(id: string, patch: Partial<Tenant>): Promise<void> {
  const { error } = await supabase.from('tenants').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchBranches(): Promise<Branch[]> {
  const { data, error } = await supabase
    .from('branches')
    .select('id, tenant_id, name, code, timezone, currency, address, is_active, created_at, updated_at')
    .order('name', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as Branch[]);
}

export async function createBranch(payload: Partial<Branch>): Promise<void> {
  const { error } = await supabase.from('branches').insert(payload);
  if (error) fail(describeError(error));
}

export async function updateBranch(id: string, patch: Partial<Branch>): Promise<void> {
  const { error } = await supabase.from('branches').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function switchSchool(tenantId: string | null): Promise<string | null> {
  const { data, error } = await supabase.rpc('switch_school', { p_tenant_id: tenantId });
  if (error) fail(describeError(error));
  return data as string | null;
}

export async function fetchSchoolDirectory(): Promise<SchoolDirectoryEntry[]> {
  const { data, error } = await supabase.rpc('list_school_directory');
  if (error) fail(describeError(error));
  return rows(data as SchoolDirectoryEntry[]);
}

/* ------------------------------------------------------------------ */
/* IAM                                                                 */
/* ------------------------------------------------------------------ */

export async function fetchProfiles(tenantId?: string): Promise<Profile[]> {
  const base = supabase
    .from('profiles')
    .select('id, tenant_id, email, first_name, last_name, role, is_platform_admin, is_active, last_login_at, created_at, updated_at');
  const scoped = tenantId ? base.eq('tenant_id', tenantId) : base;
  const { data, error } = await scoped
    .order('created_at', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as Profile[]);
}

export async function updateProfile(id: string, patch: Partial<Profile>): Promise<void> {
  const { error } = await supabase.from('profiles').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchRoles(tenantId?: string): Promise<Role[]> {
  const base = supabase
    .from('roles')
    .select('id, tenant_id, name, scope_level, permissions, is_system, created_at');
  const scoped = tenantId ? base.eq('tenant_id', tenantId) : base;
  const { data, error } = await scoped
    .order('is_system', { ascending: false })
    .order('name', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as Role[]);
}

export async function createRole(payload: Partial<Role>): Promise<void> {
  const { error } = await supabase.from('roles').insert(payload);
  if (error) fail(describeError(error));
}

export async function updateRole(id: string, patch: Partial<Role>): Promise<void> {
  const { error } = await supabase.from('roles').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteRole(id: string): Promise<void> {
  const { error } = await supabase.from('roles').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchUserBranchRoles(): Promise<UserBranchRole[]> {
  const { data, error } = await supabase
    .from('user_branch_roles')
    .select('id, tenant_id, user_id, role_id, branch_id, created_at')
    .order('created_at', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as UserBranchRole[]);
}

export async function replaceUserAssignments(
  userId: string,
  tenantId: string,
  assignments: RoleAssignmentInput[]
): Promise<void> {
  const { error: deleteError } = await supabase.from('user_branch_roles').delete().eq('user_id', userId);
  if (deleteError) fail(describeError(deleteError));
  if (assignments.length === 0) return;
  const payload = assignments.map((a) => ({
    tenant_id: tenantId,
    user_id: userId,
    role_id: a.role_id,
    branch_id: a.branch_id,
  }));
  const { error } = await supabase.from('user_branch_roles').insert(payload);
  if (error) fail(describeError(error));
}

export async function onboardSchool(payload: OnboardSchoolInput): Promise<OnboardSchoolResult> {
  const { data, error } = await supabase.functions.invoke('onboard-school', { body: payload });
  if (error) {
    fail(await functionErrorMessage(error));
  }
  if (data && typeof data === 'object' && 'error' in data) {
    fail(String((data as { error: string }).error));
  }
  return data as OnboardSchoolResult;
}

export async function createManagedUser(payload: ManagedUserInput): Promise<void> {
  const { data, error } = await supabase.functions.invoke('admin-create-user', { body: payload });
  if (error) {
    fail(await functionErrorMessage(error));
  }
  if (data && typeof data === 'object' && 'error' in data) {
    fail(String((data as { error: string }).error));
  }
}

/* ------------------------------------------------------------------ */
/* Curriculum engine                                                   */
/* ------------------------------------------------------------------ */

export async function fetchCurricula(): Promise<Curriculum[]> {
  const { data, error } = await supabase
    .from('curricula')
    .select('id, tenant_id, name, code, grading_type, config, created_at')
    .order('name', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as Curriculum[]);
}

export async function createCurriculum(payload: Partial<Curriculum>): Promise<void> {
  const { error } = await supabase.from('curricula').insert(payload);
  if (error) fail(describeError(error));
}

export async function updateCurriculum(id: string, patch: Partial<Curriculum>): Promise<void> {
  const { error } = await supabase.from('curricula').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteCurriculum(id: string): Promise<void> {
  const { error } = await supabase.from('curricula').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchBranchCurricula(): Promise<BranchCurriculum[]> {
  const { data, error } = await supabase
    .from('branch_curricula')
    .select('id, tenant_id, branch_id, curriculum_id, is_active, created_at')
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as BranchCurriculum[]);
}

export async function setBranchCurriculum(
  tenantId: string,
  branchId: string,
  curriculumId: string,
  isActive: boolean
): Promise<void> {
  const { error } = await supabase
    .from('branch_curricula')
    .upsert(
      { tenant_id: tenantId, branch_id: branchId, curriculum_id: curriculumId, is_active: isActive },
      { onConflict: 'tenant_id,branch_id,curriculum_id' }
    );
  if (error) fail(describeError(error));
}

export async function fetchGradingScales(): Promise<GradingScale[]> {
  const { data, error } = await supabase
    .from('grading_scales')
    .select('id, tenant_id, curriculum_id, name, is_default')
    .order('name', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as GradingScale[]);
}

export async function createGradingScale(payload: Partial<GradingScale>): Promise<void> {
  const { error } = await supabase.from('grading_scales').insert(payload);
  if (error) fail(describeError(error));
}

export async function updateGradingScale(id: string, patch: Partial<GradingScale>): Promise<void> {
  const { error } = await supabase.from('grading_scales').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteGradingScale(id: string): Promise<void> {
  const { error } = await supabase.from('grading_scales').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchGradeBoundaries(): Promise<GradeBoundary[]> {
  const { data, error } = await supabase
    .from('grade_boundaries')
    .select('id, tenant_id, grading_scale_id, symbol, label, min_score, max_score, gpa_points, sort_order')
    .order('sort_order', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as GradeBoundary[]);
}

export async function createGradeBoundary(payload: Partial<GradeBoundary>): Promise<void> {
  const { error } = await supabase.from('grade_boundaries').insert(payload);
  if (error) fail(describeError(error));
}

export async function updateGradeBoundary(id: string, patch: Partial<GradeBoundary>): Promise<void> {
  const { error } = await supabase.from('grade_boundaries').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteGradeBoundary(id: string): Promise<void> {
  const { error } = await supabase.from('grade_boundaries').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchSubjects(): Promise<Subject[]> {
  const { data, error } = await supabase
    .from('subjects')
    .select('id, tenant_id, curriculum_id, code, name, is_core, metadata')
    .order('name', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as Subject[]);
}

export async function createSubject(payload: Partial<Subject>): Promise<void> {
  const { error } = await supabase.from('subjects').insert(payload);
  if (error) fail(describeError(error));
}

export async function updateSubject(id: string, patch: Partial<Subject>): Promise<void> {
  const { error } = await supabase.from('subjects').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteSubject(id: string): Promise<void> {
  const { error } = await supabase.from('subjects').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchGradeLevels(): Promise<GradeLevel[]> {
  const { data, error } = await supabase
    .from('grade_levels')
    .select('id, tenant_id, branch_id, curriculum_id, name, sequence_order')
    .order('sequence_order', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as GradeLevel[]);
}

export async function createGradeLevel(payload: Partial<GradeLevel>): Promise<void> {
  const { error } = await supabase.from('grade_levels').insert(payload);
  if (error) fail(describeError(error));
}

export async function updateGradeLevel(id: string, patch: Partial<GradeLevel>): Promise<void> {
  const { error } = await supabase.from('grade_levels').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteGradeLevel(id: string): Promise<void> {
  const { error } = await supabase.from('grade_levels').delete().eq('id', id);
  if (error) fail(describeError(error));
}

/* ------------------------------------------------------------------ */
/* Academic calendar                                                   */
/* ------------------------------------------------------------------ */

export async function fetchAcademicYears(): Promise<AcademicYear[]> {
  const { data, error } = await supabase
    .from('academic_years')
    .select('id, tenant_id, name, start_date, end_date, is_current')
    .order('start_date', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as AcademicYear[]);
}

export async function createAcademicYear(payload: Partial<AcademicYear>): Promise<void> {
  const { error } = await supabase.from('academic_years').insert(payload);
  if (error) fail(describeError(error));
}

export async function updateAcademicYear(id: string, patch: Partial<AcademicYear>): Promise<void> {
  const { error } = await supabase.from('academic_years').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteAcademicYear(id: string): Promise<void> {
  const { error } = await supabase.from('academic_years').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function setCurrentAcademicYear(id: string): Promise<void> {
  const { error } = await supabase.rpc('set_current_academic_year', { p_id: id });
  if (error) fail(describeError(error));
}

export async function fetchAcademicTerms(): Promise<AcademicTerm[]> {
  const { data, error } = await supabase
    .from('academic_terms')
    .select('id, tenant_id, academic_year_id, name, start_date, end_date, is_current')
    .order('start_date', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as AcademicTerm[]);
}

export async function createAcademicTerm(payload: Partial<AcademicTerm>): Promise<void> {
  const { error } = await supabase.from('academic_terms').insert(payload);
  if (error) fail(describeError(error));
}

export async function updateAcademicTerm(id: string, patch: Partial<AcademicTerm>): Promise<void> {
  const { error } = await supabase.from('academic_terms').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteAcademicTerm(id: string): Promise<void> {
  const { error } = await supabase.from('academic_terms').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function setCurrentTerm(id: string): Promise<void> {
  const { error } = await supabase.rpc('set_current_term', { p_id: id });
  if (error) fail(describeError(error));
}

export async function fetchSchoolCalendarEvents(tenantId?: string): Promise<import('@/types/types').SchoolCalendarEvent[]> {
  let query = supabase
    .from('school_calendar_events')
    .select('id, tenant_id, branch_id, academic_year_id, academic_term_id, title, event_type, start_date, end_date, is_all_day, location, description, created_by, created_at, updated_at')
    .order('start_date', { ascending: true })
    .limit(LIST_LIMIT);
  if (tenantId) {
    query = query.eq('tenant_id', tenantId);
  }
  const { data, error } = await query;
  if (error) fail(describeError(error));
  return rows(data as import('@/types/types').SchoolCalendarEvent[]);
}

export async function createSchoolCalendarEvent(
  payload: Partial<import('@/types/types').SchoolCalendarEvent>
): Promise<import('@/types/types').SchoolCalendarEvent> {
  const { data, error } = await supabase
    .from('school_calendar_events')
    .insert(payload)
    .select()
    .single();
  if (error) fail(describeError(error));
  return data as import('@/types/types').SchoolCalendarEvent;
}

export async function updateSchoolCalendarEvent(
  id: string,
  patch: Partial<import('@/types/types').SchoolCalendarEvent>
): Promise<import('@/types/types').SchoolCalendarEvent> {
  const { data, error } = await supabase
    .from('school_calendar_events')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) fail(describeError(error));
  return data as import('@/types/types').SchoolCalendarEvent;
}

export async function deleteSchoolCalendarEvent(id: string): Promise<void> {
  const { error } = await supabase.from('school_calendar_events').delete().eq('id', id);
  if (error) fail(describeError(error));
}

/* ------------------------------------------------------------------ */
/* Classrooms                                                          */
/* ------------------------------------------------------------------ */

export async function fetchClassrooms(): Promise<Classroom[]> {
  const { data, error } = await supabase
    .from('classrooms')
    .select('id, tenant_id, branch_id, grade_level_id, name, capacity')
    .order('name', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as Classroom[]);
}

export async function createClassroom(payload: Partial<Classroom>): Promise<void> {
  const { error } = await supabase.from('classrooms').insert(payload);
  if (error) fail(describeError(error));
}

export async function updateClassroom(id: string, patch: Partial<Classroom>): Promise<void> {
  const { error } = await supabase.from('classrooms').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteClassroom(id: string): Promise<void> {
  const { error } = await supabase.from('classrooms').delete().eq('id', id);
  if (error) fail(describeError(error));
}

/* ------------------------------------------------------------------ */
/* Students & enrollments                                              */
/* ------------------------------------------------------------------ */

export async function fetchStudents(): Promise<Student[]> {
  const { data, error } = await supabase
    .from('students')
    .select('id, tenant_id, branch_id, admission_number, first_name, last_name, date_of_birth, gender, status, sensitive_data, created_at, updated_at')
    .order('admission_number', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as Student[]);
}

export async function fetchStudent(id: string): Promise<Student | null> {
  const { data, error } = await supabase
    .from('students')
    .select('id, tenant_id, branch_id, admission_number, first_name, last_name, date_of_birth, gender, status, sensitive_data, created_at, updated_at')
    .eq('id', id)
    .maybeSingle();
  if (error) fail(describeError(error));
  return (data as Student | null) ?? null;
}

export async function createStudent(payload: Partial<Student>): Promise<void> {
  const { error } = await supabase.from('students').insert(payload);
  if (error) fail(describeError(error));
}

export async function updateStudent(id: string, patch: Partial<Student>): Promise<void> {
  const { error } = await supabase.from('students').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteStudent(id: string): Promise<void> {
  const { error } = await supabase.from('students').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchEnrollments(): Promise<Enrollment[]> {
  const { data, error } = await supabase
    .from('enrollments')
    .select('id, tenant_id, branch_id, student_id, academic_year_id, grade_level_id, classroom_id, enrolled_at, is_active')
    .order('enrolled_at', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as Enrollment[]);
}

export async function createEnrollment(payload: Partial<Enrollment>): Promise<void> {
  const { error } = await supabase.from('enrollments').insert(payload);
  if (error) fail(describeError(error));
}

export async function updateEnrollment(id: string, patch: Partial<Enrollment>): Promise<void> {
  const { error } = await supabase.from('enrollments').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteEnrollment(id: string): Promise<void> {
  const { error } = await supabase.from('enrollments').delete().eq('id', id);
  if (error) fail(describeError(error));
}

/* ------------------------------------------------------------------ */
/* Co-curricular activities                                            */
/* ------------------------------------------------------------------ */

const ACTIVITY_COLUMNS =
  'id, tenant_id, branch_id, name, type, description, status, max_members, min_grade_level_id, created_at, updated_at';

export async function fetchActivities(): Promise<Activity[]> {
  const { data, error } = await supabase
    .from('activities')
    .select(ACTIVITY_COLUMNS)
    .order('name', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as Activity[]);
}

export async function fetchActivity(id: string): Promise<Activity | null> {
  const { data, error } = await supabase
    .from('activities')
    .select(ACTIVITY_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (error) fail(describeError(error));
  return data as Activity | null;
}

export async function createActivity(
  payload: Omit<Activity, 'id' | 'created_at' | 'updated_at'>
): Promise<Activity> {
  const { data, error } = await supabase
    .from('activities')
    .insert(payload)
    .select('id, tenant_id, branch_id, name, type, description, status, max_members, min_grade_level_id, created_at, updated_at')
    .single();
  if (error) fail(describeError(error));
  return data as Activity;
}

export async function updateActivity(
  id: string,
  patch: Partial<Omit<Activity, 'id' | 'tenant_id' | 'created_at' | 'updated_at'>>
): Promise<void> {
  const { error } = await supabase.from('activities').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteActivity(id: string): Promise<void> {
  const { error } = await supabase.from('activities').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchActivityTerms(activityId?: string): Promise<ActivityTerm[]> {
  let query = supabase
    .from('activity_terms')
    .select('id, tenant_id, branch_id, activity_id, academic_year_id, term_id')
    .order('term_id', { ascending: true })
    .limit(LIST_LIMIT);
  if (activityId) query = query.eq('activity_id', activityId);
  const { data, error } = await query;
  if (error) fail(describeError(error));
  return rows(data as ActivityTerm[]);
}

export async function fetchAvailableActivityTerms(activityId: string): Promise<AcademicTerm[]> {
  const { data, error } = await supabase.rpc('list_activity_term_options', {
    p_activity_id: activityId,
  });
  if (error) fail(describeError(error));
  return rows(data as AcademicTerm[]);
}

export async function fetchActivityStudents(
  activityId: string
): Promise<Array<Pick<Student, 'id' | 'first_name' | 'last_name' | 'admission_number'>>> {
  const { data, error } = await supabase.rpc('list_activity_students', {
    p_activity_id: activityId,
  });
  if (error) fail(describeError(error));
  return rows(data as Array<Pick<Student, 'id' | 'first_name' | 'last_name' | 'admission_number'>>);
}

export async function createActivityTerm(
  payload: Omit<ActivityTerm, 'id'>
): Promise<ActivityTerm> {
  const { data, error } = await supabase
    .from('activity_terms')
    .insert(payload)
    .select('id, tenant_id, branch_id, activity_id, academic_year_id, term_id')
    .single();
  if (error) fail(describeError(error));
  return data as ActivityTerm;
}

export async function deleteActivityTerm(id: string): Promise<void> {
  const { error } = await supabase.from('activity_terms').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchActivityMemberships(
  activityId: string,
  termId: string
): Promise<ActivityMembership[]> {
  const { data, error } = await supabase
    .from('activity_memberships')
    .select('id, tenant_id, branch_id, activity_id, student_id, term_id, role, status, joined_at')
    .eq('activity_id', activityId)
    .eq('term_id', termId)
    .order('joined_at', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as ActivityMembership[]);
}

export async function createActivityMembership(
  payload: Omit<ActivityMembership, 'id' | 'joined_at'>
): Promise<ActivityMembership> {
  const { data, error } = await supabase
    .from('activity_memberships')
    .insert(payload)
    .select('id, tenant_id, branch_id, activity_id, student_id, term_id, role, status, joined_at')
    .single();
  if (error) fail(describeError(error));
  return data as ActivityMembership;
}

export async function updateActivityMembership(
  id: string,
  patch: Pick<ActivityMembership, 'role' | 'status'>
): Promise<void> {
  const { error } = await supabase.from('activity_memberships').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchActivityStaff(activityId: string): Promise<ActivityStaff[]> {
  const { data, error } = await supabase
    .from('activity_staff')
    .select('id, tenant_id, branch_id, activity_id, staff_id, role')
    .eq('activity_id', activityId)
    .order('role', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as ActivityStaff[]);
}

export async function createActivityStaff(
  payload: Omit<ActivityStaff, 'id'>
): Promise<ActivityStaff> {
  const { data, error } = await supabase
    .from('activity_staff')
    .insert(payload)
    .select('id, tenant_id, branch_id, activity_id, staff_id, role')
    .single();
  if (error) fail(describeError(error));
  return data as ActivityStaff;
}

export async function updateActivityStaff(
  id: string,
  patch: Pick<ActivityStaff, 'role'>
): Promise<void> {
  const { error } = await supabase.from('activity_staff').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteActivityStaff(id: string): Promise<void> {
  const { error } = await supabase.from('activity_staff').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchActivitySessions(activityId: string): Promise<ActivitySession[]> {
  const { data, error } = await supabase
    .from('activity_sessions')
    .select('id, tenant_id, branch_id, activity_id, session_date, start_time, end_time, venue, notes')
    .eq('activity_id', activityId)
    .order('session_date', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as ActivitySession[]);
}

export async function createActivitySession(
  payload: Omit<ActivitySession, 'id'>
): Promise<ActivitySession> {
  const { data, error } = await supabase
    .from('activity_sessions')
    .insert(payload)
    .select('id, tenant_id, branch_id, activity_id, session_date, start_time, end_time, venue, notes')
    .single();
  if (error) fail(describeError(error));
  return data as ActivitySession;
}

export async function updateActivitySession(
  id: string,
  patch: Partial<Omit<ActivitySession, 'id' | 'tenant_id' | 'branch_id' | 'activity_id'>>
): Promise<void> {
  const { error } = await supabase.from('activity_sessions').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteActivitySession(id: string): Promise<void> {
  const { error } = await supabase.from('activity_sessions').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function saveActivityAttendance(
  records: Array<Omit<ActivitySessionAttendance, 'id' | 'recorded_at'>>
): Promise<void> {
  if (records.length === 0) return;
  const { error } = await supabase
    .from('activity_session_attendance')
    .upsert(records, { onConflict: 'tenant_id,session_id,student_id' });
  if (error) fail(describeError(error));
}

export async function fetchActivityAttendance(
  sessionId: string
): Promise<ActivitySessionAttendance[]> {
  const { data, error } = await supabase
    .from('activity_session_attendance')
    .select('id, tenant_id, branch_id, activity_id, session_id, student_id, status, recorded_at')
    .eq('session_id', sessionId)
    .order('student_id', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as ActivitySessionAttendance[]);
}

export async function fetchActivityEvents(activityId: string): Promise<ActivityEvent[]> {
  const { data, error } = await supabase
    .from('activity_events')
    .select('id, tenant_id, branch_id, activity_id, title, type, event_date, venue, opponent_host, level, result, notes, fee_amount, currency')
    .eq('activity_id', activityId)
    .order('event_date', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as ActivityEvent[]);
}

export async function createActivityEvent(
  payload: Omit<ActivityEvent, 'id'>
): Promise<ActivityEvent> {
  const { data, error } = await supabase
    .from('activity_events')
    .insert(payload)
    .select('id, tenant_id, branch_id, activity_id, title, type, event_date, venue, opponent_host, level, result, notes, fee_amount, currency')
    .single();
  if (error) fail(describeError(error));
  return data as ActivityEvent;
}

export async function updateActivityEvent(
  id: string,
  patch: Partial<Omit<ActivityEvent, 'id' | 'tenant_id' | 'branch_id' | 'activity_id'>>
): Promise<void> {
  const { error } = await supabase.from('activity_events').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteActivityEvent(id: string): Promise<void> {
  const { error } = await supabase.from('activity_events').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function createActivityEventParticipant(
  payload: Omit<ActivityEventParticipant, 'id'>
): Promise<ActivityEventParticipant> {
  const { data, error } = await supabase
    .from('activity_event_participants')
    .insert(payload)
    .select('id, tenant_id, branch_id, activity_id, event_id, student_id, role, guardian_consent, fee_paid, payment_order_id')
    .single();
  if (error) fail(describeError(error));
  return data as ActivityEventParticipant;
}

export async function fetchActivityEventParticipants(
  eventId: string
): Promise<ActivityEventParticipant[]> {
  const { data, error } = await supabase
    .from('activity_event_participants')
    .select('id, tenant_id, branch_id, activity_id, event_id, student_id, role, guardian_consent, fee_paid, payment_order_id')
    .eq('event_id', eventId)
    .order('student_id', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as ActivityEventParticipant[]);
}

export async function deleteActivityEventParticipant(id: string): Promise<void> {
  const { error } = await supabase.from('activity_event_participants').delete().eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchActivityAchievements(activityId: string): Promise<ActivityAchievement[]> {
  const { data, error } = await supabase
    .from('activity_achievements')
    .select('id, tenant_id, branch_id, activity_id, student_id, event_id, title, level, position, achievement_date')
    .eq('activity_id', activityId)
    .order('achievement_date', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as ActivityAchievement[]);
}

export async function createActivityAchievement(
  payload: Omit<ActivityAchievement, 'id'>
): Promise<ActivityAchievement> {
  const { data, error } = await supabase
    .from('activity_achievements')
    .insert(payload)
    .select('id, tenant_id, branch_id, activity_id, student_id, event_id, title, level, position, achievement_date')
    .single();
  if (error) fail(describeError(error));
  return data as ActivityAchievement;
}

export async function updateActivityAchievement(
  id: string,
  patch: Partial<Pick<ActivityAchievement, 'student_id' | 'event_id' | 'title' | 'level' | 'position' | 'achievement_date'>>
): Promise<void> {
  const { error } = await supabase.from('activity_achievements').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function deleteActivityAchievement(id: string): Promise<void> {
  const { error } = await supabase.from('activity_achievements').delete().eq('id', id);
  if (error) fail(describeError(error));
}

/* ------------------------------------------------------------------ */
/* Boarding                                                            */
/* ------------------------------------------------------------------ */

export async function fetchBoardingSettings(): Promise<BoardingSettings | null> {
  const { data, error } = await supabase
    .from('boarding_settings')
    .select('tenant_id, is_enabled, roll_call_times, late_return_grace_minutes, exeat_requires_approval, max_exeats_per_term, visiting_days, updated_by, created_at, updated_at')
    .maybeSingle();
  if (error) fail(describeError(error));
  return (data as BoardingSettings | null) ?? null;
}

export async function setBoardingEnabled(enabled: boolean): Promise<BoardingSettings> {
  const { data, error } = await supabase.rpc('set_boarding_enabled', { p_enabled: enabled });
  if (error) fail(describeError(error));
  return data as BoardingSettings;
}

export async function fetchBoardingHostels(branchId?: string): Promise<BoardingHostel[]> {
  let query = supabase
    .from('boarding_hostels')
    .select('id, tenant_id, branch_id, name, gender, head_staff_id, is_active, created_at, updated_at')
    .order('name', { ascending: true })
    .limit(LIST_LIMIT);
  if (branchId) query = query.eq('branch_id', branchId);
  const { data, error } = await query;
  if (error) fail(describeError(error));
  return rows(data as BoardingHostel[]);
}

export async function createBoardingHostel(payload: {
  branch_id: string;
  name: string;
  gender: BoardingHostelGender;
  head_staff_id: string | null;
}): Promise<BoardingHostel> {
  const { data, error } = await supabase.rpc('create_boarding_hostel', {
    p_branch_id: payload.branch_id,
    p_name: payload.name,
    p_gender: payload.gender,
    p_head_staff_id: payload.head_staff_id,
  });
  if (error) fail(describeError(error));
  return data as BoardingHostel;
}

export async function updateBoardingHostel(
  hostelId: string,
  patch: Pick<BoardingHostel, 'name' | 'head_staff_id' | 'is_active'>
): Promise<BoardingHostel> {
  const { data, error } = await supabase.rpc('update_boarding_hostel', {
    p_hostel_id: hostelId,
    p_name: patch.name,
    p_head_staff_id: patch.head_staff_id,
    p_is_active: patch.is_active,
  });
  if (error) fail(describeError(error));
  return data as BoardingHostel;
}

export async function fetchBoardingRooms(hostelIds: string[]): Promise<BoardingRoom[]> {
  if (hostelIds.length === 0) return [];
  const { data, error } = await supabase
    .from('boarding_rooms')
    .select('id, tenant_id, branch_id, hostel_id, name, floor, type, is_active, created_at, updated_at')
    .in('hostel_id', hostelIds)
    .order('name', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as BoardingRoom[]);
}

export async function fetchBoardingBeds(hostelIds: string[]): Promise<BoardingBed[]> {
  if (hostelIds.length === 0) return [];
  const { data, error } = await supabase
    .from('boarding_beds')
    .select('id, tenant_id, branch_id, hostel_id, room_id, label, status, created_at, updated_at')
    .in('hostel_id', hostelIds)
    .order('label', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as BoardingBed[]);
}

export async function generateBoardingRoomsAndBeds(payload: {
  hostel_id: string;
  room_prefix: string;
  first_room_number: number;
  room_count: number;
  beds_per_room: number;
  floor: string;
  room_type: BoardingRoomType;
}): Promise<{ hostel_id: string; rooms_created: number; beds_created: number }> {
  const { data, error } = await supabase.rpc('generate_boarding_rooms_and_beds', {
    p_hostel_id: payload.hostel_id,
    p_room_prefix: payload.room_prefix,
    p_first_room_number: payload.first_room_number,
    p_room_count: payload.room_count,
    p_beds_per_room: payload.beds_per_room,
    p_floor: payload.floor,
    p_room_type: payload.room_type,
  });
  if (error) fail(describeError(error));
  return data as { hostel_id: string; rooms_created: number; beds_created: number };
}

export async function updateBoardingBedStatus(
  bedId: string,
  status: BoardingBedRecordStatus
): Promise<BoardingBed> {
  const { data, error } = await supabase.rpc('update_boarding_bed_status', {
    p_bed_id: bedId,
    p_status: status,
  });
  if (error) fail(describeError(error));
  return data as BoardingBed;
}

export async function fetchBoardingStudents(branchId?: string): Promise<BoardingStudent[]> {
  let query = supabase
    .from('students')
    .select('id, tenant_id, branch_id, admission_number, first_name, last_name, gender, status')
    .eq('status', 'ACTIVE')
    .order('last_name', { ascending: true })
    .order('first_name', { ascending: true })
    .limit(LIST_LIMIT);
  if (branchId) query = query.eq('branch_id', branchId);
  const { data, error } = await query;
  if (error) fail(describeError(error));
  return rows(data as BoardingStudent[]);
}

export async function fetchBoardingProfiles(branchId?: string): Promise<BoardingProfile[]> {
  let query = supabase
    .from('boarding_profiles')
    .select('id, tenant_id, branch_id, student_id, boarding_type, status, start_date, end_date, notes, created_by, created_at')
    .order('start_date', { ascending: false })
    .limit(LIST_LIMIT);
  if (branchId) query = query.eq('branch_id', branchId);
  const { data, error } = await query;
  if (error) fail(describeError(error));
  return rows(data as BoardingProfile[]);
}

export async function setBoardingProfile(payload: {
  student_id: string;
  boarding_type: BoardingType;
  status: BoardingProfileStatus;
  start_date: string;
  notes: string;
}): Promise<BoardingProfile> {
  const { data, error } = await supabase.rpc('set_boarding_profile', {
    p_student_id: payload.student_id,
    p_boarding_type: payload.boarding_type,
    p_status: payload.status,
    p_start_date: payload.start_date,
    p_notes: payload.notes,
  });
  if (error) fail(describeError(error));
  return data as BoardingProfile;
}

export async function fetchBoardingAllocations(branchId?: string): Promise<BoardingBedAllocation[]> {
  let query = supabase
    .from('boarding_bed_allocations')
    .select('id, tenant_id, branch_id, student_id, hostel_id, bed_id, academic_year_id, term_id, start_date, end_date, allocated_by, reason, created_at')
    .order('start_date', { ascending: false })
    .limit(LIST_LIMIT);
  if (branchId) query = query.eq('branch_id', branchId);
  const { data, error } = await query;
  if (error) fail(describeError(error));
  return rows(data as BoardingBedAllocation[]);
}

export async function assignBoardingBed(payload: {
  student_id: string;
  bed_id: string;
  academic_year_id: string;
  term_id: string;
  start_date: string;
  reason: 'NEW' | 'TRANSFER';
}): Promise<BoardingBedAllocation> {
  const { data, error } = await supabase.rpc('assign_boarding_bed', {
    p_student_id: payload.student_id,
    p_bed_id: payload.bed_id,
    p_academic_year_id: payload.academic_year_id,
    p_term_id: payload.term_id,
    p_start_date: payload.start_date,
    p_reason: payload.reason,
  });
  if (error) fail(describeError(error));
  return data as BoardingBedAllocation;
}

export async function swapBoardingBeds(payload: {
  student_a_id: string;
  student_b_id: string;
  academic_year_id: string;
  term_id: string;
  start_date: string;
}): Promise<BoardingBedAllocation[]> {
  const { data, error } = await supabase.rpc('swap_boarding_beds', {
    p_student_a_id: payload.student_a_id,
    p_student_b_id: payload.student_b_id,
    p_academic_year_id: payload.academic_year_id,
    p_term_id: payload.term_id,
    p_start_date: payload.start_date,
  });
  if (error) fail(describeError(error));
  return data as BoardingBedAllocation[];
}

export async function endBoardingAllocation(
  allocationId: string,
  endDate: string,
  reason: string
): Promise<BoardingBedAllocation> {
  const { data, error } = await supabase.rpc('end_boarding_allocation', {
    p_allocation_id: allocationId,
    p_end_date: endDate,
    p_reason: reason,
  });
  if (error) fail(describeError(error));
  return data as BoardingBedAllocation;
}

export async function fetchBoardingStaffAssignments(
  hostelIds: string[]
): Promise<BoardingStaffAssignment[]> {
  if (hostelIds.length === 0) return [];
  const { data, error } = await supabase
    .from('boarding_staff_assignments')
    .select('id, tenant_id, branch_id, hostel_id, staff_id, role, academic_year_id, start_date, end_date, created_by, created_at')
    .in('hostel_id', hostelIds)
    .order('start_date', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as BoardingStaffAssignment[]);
}

export async function fetchBoardingStaffOptions(branchId: string): Promise<BoardingStaffOption[]> {
  const { data, error } = await supabase.rpc('list_boarding_staff', { p_branch_id: branchId });
  if (error) fail(describeError(error));
  return rows(data as BoardingStaffOption[]);
}

export async function assignBoardingStaff(payload: {
  hostel_id: string;
  staff_id: string;
  role: BoardingStaffRole;
  academic_year_id: string;
  start_date: string;
}): Promise<BoardingStaffAssignment> {
  const { data, error } = await supabase.rpc('assign_boarding_staff', {
    p_hostel_id: payload.hostel_id,
    p_staff_id: payload.staff_id,
    p_role: payload.role,
    p_academic_year_id: payload.academic_year_id,
    p_start_date: payload.start_date,
  });
  if (error) fail(describeError(error));
  return data as BoardingStaffAssignment;
}

export async function endBoardingStaffAssignment(
  assignmentId: string,
  endDate: string
): Promise<BoardingStaffAssignment> {
  const { data, error } = await supabase.rpc('end_boarding_staff_assignment', {
    p_assignment_id: assignmentId,
    p_end_date: endDate,
  });
  if (error) fail(describeError(error));
  return data as BoardingStaffAssignment;
}

/* ------------------------------------------------------------------ */
/* Finance                                                             */
/* ------------------------------------------------------------------ */

export async function fetchInvoices(): Promise<Invoice[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select('id, tenant_id, branch_id, student_id, invoice_number, currency, total_amount, paid_amount, status, due_date, created_at')
    .order('created_at', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as Invoice[]);
}

export async function nextInvoiceNumber(): Promise<string> {
  const { data, error } = await supabase.rpc('next_invoice_number');
  if (error) fail(describeError(error));
  return String(data ?? '');
}

export async function createInvoice(payload: Partial<Invoice>): Promise<void> {
  const { error } = await supabase.from('invoices').insert(payload);
  if (error) fail(describeError(error));
}

export async function updateInvoice(id: string, patch: Partial<Invoice>): Promise<void> {
  const { error } = await supabase.from('invoices').update(patch).eq('id', id);
  if (error) fail(describeError(error));
}

export async function recordPayment(
  invoiceId: string,
  amount: number,
  method: FeePaymentMethod,
  reference: string | null,
  paymentId: string
): Promise<Invoice> {
  const { data, error } = await supabase.rpc('record_invoice_payment_with_details', {
    p_invoice_id: invoiceId,
    p_amount: amount,
    p_method: method,
    p_reference: reference,
    p_payment_id: paymentId,
  });
  if (error) fail(describeError(error));
  const invoice = data as Invoice;
  if (invoice?.status === 'PAID') {
    try {
      const { data: linkedFines } = await supabase
        .from('library_fines')
        .select('id, loan_id, status')
        .eq('fee_invoice_line_id', invoiceId);
      const rowsToSettle = (linkedFines ?? []) as Array<{
        id: string;
        loan_id: string | null;
        status: string;
      }>;
      if (rowsToSettle.length > 0) {
        const nowIso = new Date().toISOString();
        await supabase
          .from('library_fines')
          .update({ status: 'PAID', updated_at: nowIso })
          .eq('fee_invoice_line_id', invoiceId);
        const loanIds = rowsToSettle.map((f) => f.loan_id).filter(Boolean) as string[];
        if (loanIds.length > 0) {
          await supabase
            .from('library_loans')
            .update({ fine_paid: true, updated_at: nowIso })
            .in('id', loanIds);
        }
      }
    } catch {
      // Library tables are optional when only finance is provisioned.
    }
  }
  return invoice;
}

export async function setInvoiceStatus(id: string, status: InvoiceStatus): Promise<void> {
  const { error } = await supabase.from('invoices').update({ status }).eq('id', id);
  if (error) fail(describeError(error));
}

export async function fetchFinanceSettings(): Promise<FinanceSettings | null> {
  const { data, error } = await supabase
    .from('finance_settings')
    .select(
      'tenant_id, base_currency, allow_negative_stock, strict_budget, vat_recoverable, match_tolerance_pct, default_payment_terms_days, receipt_required_above, created_at, updated_at'
    )
    .maybeSingle();
  if (error) fail(describeError(error));
  return (data as FinanceSettings | null) ?? null;
}

export async function updateFinanceSettings(payload: {
  base_currency?: string;
  allow_negative_stock?: boolean;
  strict_budget?: boolean;
  vat_recoverable?: boolean;
  match_tolerance_pct?: number;
  default_payment_terms_days?: number;
  receipt_required_above?: number;
}): Promise<FinanceSettings> {
  const { data, error } = await supabase.rpc('update_finance_settings', {
    p_base_currency: payload.base_currency ?? null,
    p_allow_negative_stock: payload.allow_negative_stock ?? null,
    p_strict_budget: payload.strict_budget ?? null,
    p_vat_recoverable: payload.vat_recoverable ?? null,
    p_match_tolerance_pct: payload.match_tolerance_pct ?? null,
    p_default_payment_terms_days: payload.default_payment_terms_days ?? null,
    p_receipt_required_above: payload.receipt_required_above ?? null,
  });
  if (error) fail(describeError(error));
  return data as FinanceSettings;
}

export async function fetchFiscalYears(): Promise<FiscalYear[]> {
  const { data, error } = await supabase
    .from('fiscal_years')
    .select('id, tenant_id, academic_year_id, name, start_date, end_date, status, created_at')
    .order('start_date', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as FiscalYear[]);
}

export async function fetchFiscalPeriods(): Promise<FiscalPeriod[]> {
  const { data, error } = await supabase
    .from('fiscal_periods')
    .select(
      'id, tenant_id, fiscal_year_id, academic_term_id, name, start_date, end_date, status, locked_by, locked_at, created_at'
    )
    .order('start_date', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as FiscalPeriod[]);
}

export async function runPeriodCloseChecks(periodId: string): Promise<PeriodCloseCheckResult> {
  const { data, error } = await supabase.rpc('run_period_close_checks', {
    p_period_id: periodId,
  });
  if (error) fail(describeError(error));
  return data as PeriodCloseCheckResult;
}

export async function lockFiscalPeriod(periodId: string): Promise<FiscalPeriod> {
  const { data, error } = await supabase.rpc('lock_fiscal_period', {
    p_period_id: periodId,
  });
  if (error) fail(describeError(error));
  return data as FiscalPeriod;
}

export async function reopenFiscalPeriod(periodId: string): Promise<FiscalPeriod> {
  const { data, error } = await supabase.rpc('reopen_fiscal_period', {
    p_period_id: periodId,
  });
  if (error) fail(describeError(error));
  return data as FiscalPeriod;
}

export async function fetchAccounts(): Promise<Account[]> {
  const { data, error } = await supabase
    .from('accounts')
    .select(
      'id, tenant_id, code, name, account_type, parent_id, is_postable, normal_balance, is_active, is_system, created_at'
    )
    .order('code', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as Account[]);
}

export async function createGlAccount(payload: {
  code: string;
  name: string;
  account_type: AccountType;
  parent_id?: string | null;
  is_postable?: boolean;
  normal_balance?: NormalBalance;
}): Promise<Account> {
  const { data, error } = await supabase.rpc('create_gl_account', {
    p_code: payload.code,
    p_name: payload.name,
    p_account_type: payload.account_type,
    p_parent_id: payload.parent_id ?? null,
    p_is_postable: payload.is_postable ?? true,
    p_normal_balance: payload.normal_balance ?? null,
  });
  if (error) fail(describeError(error));
  return data as Account;
}

export async function updateGlAccount(payload: {
  account_id: string;
  name?: string;
  is_active?: boolean;
  parent_id?: string | null;
  is_postable?: boolean;
}): Promise<Account> {
  const { data, error } = await supabase.rpc('update_gl_account', {
    p_account_id: payload.account_id,
    p_name: payload.name ?? null,
    p_is_active: payload.is_active ?? null,
    p_parent_id: payload.parent_id ?? null,
    p_is_postable: payload.is_postable ?? null,
  });
  if (error) fail(describeError(error));
  return data as Account;
}

export async function fetchCostCentres(): Promise<CostCentre[]> {
  const { data, error } = await supabase
    .from('cost_centres')
    .select('id, tenant_id, branch_id, name, head_staff_id, is_active, created_at')
    .order('name', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as CostCentre[]);
}

export async function upsertCostCentre(payload: {
  id?: string | null;
  name: string;
  branch_id?: string | null;
  head_staff_id?: string | null;
  is_active?: boolean;
}): Promise<CostCentre> {
  const { data, error } = await supabase.rpc('upsert_cost_centre', {
    p_id: payload.id ?? null,
    p_name: payload.name,
    p_branch_id: payload.branch_id ?? null,
    p_head_staff_id: payload.head_staff_id ?? null,
    p_is_active: payload.is_active ?? true,
  });
  if (error) fail(describeError(error));
  return data as CostCentre;
}

export async function fetchFinanceAccountMappings(): Promise<FinanceAccountMapping[]> {
  const { data, error } = await supabase
    .from('finance_account_mappings')
    .select('tenant_id, mapping_key, account_id, created_at')
    .order('mapping_key', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as FinanceAccountMapping[]);
}

export async function updateFinanceAccountMapping(
  mappingKey: FinanceMappingKey,
  accountId: string
): Promise<FinanceAccountMapping> {
  const { data, error } = await supabase.rpc('update_finance_account_mapping', {
    p_mapping_key: mappingKey,
    p_account_id: accountId,
  });
  if (error) fail(describeError(error));
  return data as FinanceAccountMapping;
}

export async function fetchJournalEntries(): Promise<JournalEntry[]> {
  const { data, error } = await supabase
    .from('journal_entries')
    .select(
      'id, tenant_id, branch_id, entry_no, entry_date, period_id, source_type, source_id, description, reference, idempotency_key, status, reversed_by_entry_id, created_by, approved_by, posted_at'
    )
    .order('entry_date', { ascending: false })
    .order('posted_at', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as JournalEntry[]);
}

export async function fetchJournalLines(): Promise<JournalLine[]> {
  const { data, error } = await supabase
    .from('journal_lines')
    .select('id, tenant_id, entry_id, account_id, cost_centre_id, debit, credit, memo, created_at')
    .order('created_at', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as JournalLine[]);
}

export async function postManualJournal(payload: {
  entry_date: string;
  branch_id: string | null;
  description: string;
  reference?: string | null;
  lines: Array<{
    account_id: string;
    cost_centre_id?: string | null;
    debit: number;
    credit: number;
    memo?: string | null;
  }>;
  idempotency_key?: string | null;
}): Promise<JournalEntry> {
  const { data, error } = await supabase.rpc('post_manual_journal', {
    p_entry_date: payload.entry_date,
    p_branch_id: payload.branch_id ?? null,
    p_description: payload.description,
    p_reference: payload.reference ?? null,
    p_lines: payload.lines,
    p_idempotency_key: payload.idempotency_key ?? null,
  });
  if (error) fail(describeError(error));
  return data as JournalEntry;
}

export async function reverseGlJournal(payload: {
  entry_id: string;
  reversal_date?: string;
  reason?: string;
}): Promise<JournalEntry> {
  const { data, error } = await supabase.rpc('reverse_gl_journal', {
    p_entry_id: payload.entry_id,
    p_reversal_date: payload.reversal_date ?? new Date().toISOString().slice(0, 10),
    p_reason: payload.reason ?? 'Manual journal reversal',
  });
  if (error) fail(describeError(error));
  return data as JournalEntry;
}

export async function postOpeningBalances(payload: {
  entry_date: string;
  description: string;
  lines: Array<{
    account_id: string;
    cost_centre_id?: string | null;
    debit: number;
    credit: number;
    memo?: string | null;
  }>;
  idempotency_key?: string | null;
}): Promise<JournalEntry> {
  const { data, error } = await supabase.rpc('post_opening_balances', {
    p_entry_date: payload.entry_date,
    p_description: payload.description,
    p_lines: payload.lines,
    p_idempotency_key: payload.idempotency_key ?? null,
  });
  if (error) fail(describeError(error));
  return data as JournalEntry;
}

export async function fetchFeePayments(): Promise<FeePayment[]> {
  const { data, error } = await supabase
    .from('fee_payments')
    .select('id, tenant_id, branch_id, invoice_id, amount, method, reference, paid_at, received_by, journal_entry_id, created_at')
    .order('paid_at', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as FeePayment[]);
}

export async function fetchBudgets(): Promise<Budget[]> {
  const { data, error } = await supabase
    .from('budgets')
    .select('id, tenant_id, fiscal_year_id, cost_centre_id, name, status, created_by, approved_by, approved_at, created_at, updated_at')
    .order('created_at', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as Budget[]);
}

export async function fetchBudgetLines(): Promise<BudgetLine[]> {
  const { data, error } = await supabase
    .from('budget_lines')
    .select('id, tenant_id, budget_id, account_id, period_id, allocated_amount, notes, created_at, updated_at')
    .order('created_at', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as BudgetLine[]);
}

export async function saveBudgetWithLines(payload: {
  fiscal_year_id: string;
  cost_centre_id: string | null;
  name: string;
  lines: Array<{
    account_id: string;
    period_id?: string | null;
    allocated_amount: number;
    notes?: string | null;
  }>;
}): Promise<Budget> {
  const { data, error } = await supabase.rpc('save_budget_with_lines', {
    p_fiscal_year_id: payload.fiscal_year_id,
    p_cost_centre_id: payload.cost_centre_id ?? null,
    p_name: payload.name,
    p_lines: payload.lines,
  });
  if (error) fail(describeError(error));
  return data as Budget;
}

export async function approveBudget(budgetId: string): Promise<Budget> {
  const { data, error } = await supabase.rpc('approve_budget', {
    p_budget_id: budgetId,
  });
  if (error) fail(describeError(error));
  return data as Budget;
}

export async function fetchExpenses(): Promise<Expense[]> {
  const { data, error } = await supabase
    .from('expenses')
    .select(
      'id, tenant_id, branch_id, expense_no, expense_date, cost_centre_id, account_id, payee_name, description, amount, vat_amount, total_amount, payment_method, payment_reference, receipt_url, status, rejection_reason, created_by, approved_by, paid_by, approved_at, paid_at, journal_entry_id, created_at, updated_at'
    )
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as Expense[]);
}

export async function createOrSubmitExpense(payload: {
  branch_id: string | null;
  expense_date: string;
  cost_centre_id: string | null;
  account_id: string;
  payee_name: string;
  description: string;
  amount: number;
  vat_amount?: number;
  payment_method: ExpensePaymentMethod;
  receipt_url?: string | null;
  submit?: boolean;
}): Promise<Expense> {
  const { data, error } = await supabase.rpc('create_or_submit_expense', {
    p_branch_id: payload.branch_id ?? null,
    p_expense_date: payload.expense_date,
    p_cost_centre_id: payload.cost_centre_id ?? null,
    p_account_id: payload.account_id,
    p_payee_name: payload.payee_name,
    p_description: payload.description,
    p_amount: payload.amount,
    p_vat_amount: payload.vat_amount ?? 0,
    p_payment_method: payload.payment_method,
    p_receipt_url: payload.receipt_url ?? null,
    p_submit: payload.submit ?? true,
  });
  if (error) fail(describeError(error));
  return data as Expense;
}

export async function approveExpense(expenseId: string, comment?: string): Promise<Expense> {
  const { data, error } = await supabase.rpc('approve_expense', {
    p_expense_id: expenseId,
    p_comment: comment ?? null,
  });
  if (error) fail(describeError(error));
  return data as Expense;
}

export async function rejectExpense(expenseId: string, reason: string): Promise<Expense> {
  const { data, error } = await supabase.rpc('reject_expense', {
    p_expense_id: expenseId,
    p_reason: reason,
  });
  if (error) fail(describeError(error));
  return data as Expense;
}

export async function payExpense(expenseId: string, paymentReference?: string): Promise<Expense> {
  const { data, error } = await supabase.rpc('pay_expense', {
    p_expense_id: expenseId,
    p_payment_reference: paymentReference ?? null,
  });
  if (error) fail(describeError(error));
  return data as Expense;
}

export async function fetchPettyCashFloats(): Promise<PettyCashFloat[]> {
  const { data, error } = await supabase
    .from('petty_cash_floats')
    .select(
      'id, tenant_id, branch_id, name, custodian_id, gl_account_id, float_limit, current_balance, is_active, created_at, updated_at'
    )
    .order('name', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as PettyCashFloat[]);
}

export async function fetchPettyCashTransactions(): Promise<PettyCashTransaction[]> {
  const { data, error } = await supabase
    .from('petty_cash_transactions')
    .select(
      'id, tenant_id, float_id, tx_no, tx_date, tx_type, account_id, cost_centre_id, payee_name, description, amount, receipt_ref, created_by, approved_by, journal_entry_id, created_at'
    )
    .order('tx_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(describeError(error));
  return rows(data as PettyCashTransaction[]);
}

export async function openPettyCashFloat(payload: {
  branch_id: string | null;
  name: string;
  custodian_id: string | null;
  float_limit: number;
  initial_funding?: number;
  funding_source?: 'CASH' | 'BANK' | 'MPESA';
}): Promise<PettyCashFloat> {
  const { data, error } = await supabase.rpc('open_petty_cash_float', {
    p_branch_id: payload.branch_id ?? null,
    p_name: payload.name,
    p_custodian_id: payload.custodian_id ?? null,
    p_float_limit: payload.float_limit,
    p_initial_funding: payload.initial_funding ?? 0,
    p_funding_source: payload.funding_source ?? 'BANK',
  });
  if (error) fail(describeError(error));
  return data as PettyCashFloat;
}

export async function recordPettyCashDisbursement(payload: {
  float_id: string;
  tx_date: string;
  account_id: string;
  cost_centre_id: string | null;
  payee_name: string;
  description: string;
  amount: number;
  receipt_ref?: string | null;
}): Promise<PettyCashTransaction> {
  const { data, error } = await supabase.rpc('record_petty_cash_disbursement', {
    p_float_id: payload.float_id,
    p_tx_date: payload.tx_date,
    p_account_id: payload.account_id,
    p_cost_centre_id: payload.cost_centre_id ?? null,
    p_payee_name: payload.payee_name,
    p_description: payload.description,
    p_amount: payload.amount,
    p_receipt_ref: payload.receipt_ref ?? null,
  });
  if (error) fail(describeError(error));
  return data as PettyCashTransaction;
}

export async function replenishPettyCashFloat(payload: {
  float_id: string;
  amount: number;
  funding_source?: 'CASH' | 'BANK' | 'MPESA';
  reference?: string | null;
}): Promise<PettyCashTransaction> {
  const { data, error } = await supabase.rpc('replenish_petty_cash_float', {
    p_float_id: payload.float_id,
    p_amount: payload.amount,
    p_funding_source: payload.funding_source ?? 'BANK',
    p_reference: payload.reference ?? null,
  });
  if (error) fail(describeError(error));
  return data as PettyCashTransaction;
}

export async function fetchApprovalActions(
  entityType?: string,
  entityId?: string
): Promise<ApprovalAction[]> {
  let query = supabase
    .from('approval_actions')
    .select('id, tenant_id, entity_type, entity_id, actor_id, action, comment, created_at')
    .order('created_at', { ascending: false })
    .limit(LIST_LIMIT);
  if (entityType) query = query.eq('entity_type', entityType);
  if (entityId) query = query.eq('entity_id', entityId);
  const { data, error } = await query;
  if (error) fail(describeError(error));
  return rows(data as ApprovalAction[]);
}

/* ------------------------------------------------------------------ */
/* Audit                                                               */
/* ------------------------------------------------------------------ */

export async function fetchAuditLogs(limit = 200): Promise<AuditLog[]> {
  const { data, error } = await supabase
    .from('audit_logs')
    .select('id, tenant_id, branch_id, actor_id, action, entity_type, entity_id, old_values, new_values, ip_address, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) fail(describeError(error));
  return rows(data as AuditLog[]);
}

export async function logAudit(entry: AuditEntryInput): Promise<void> {
  const { error } = await supabase.rpc('log_audit', {
    p_action: entry.action,
    p_entity_type: entry.entity_type,
    p_entity_id: entry.entity_id,
    p_branch_id: entry.branch_id ?? null,
    p_old_values: entry.old_values ?? null,
    p_new_values: entry.new_values ?? null,
  });
  if (error) {
    console.warn('Audit log failed:', error.message);
  }
}

/* ------------------------------------------------------------------ */
/* Wallets (Module 18)                                                 */
/* ------------------------------------------------------------------ */

export interface WalletTransactionCursor {
  createdAt: string;
  id: string;
}

export interface WalletTransactionsPage {
  items: WalletTransaction[];
  nextCursor: WalletTransactionCursor | null;
  hasMore: boolean;
}

export interface AdminWalletDetailPage extends AdminWalletDetailResponse {
  nextCursor: WalletTransactionCursor | null;
  hasMore: boolean;
}

function throwWalletError(error: { message?: string; status?: number } | null): never {
  const code = extractWalletErrorCode(error);
  const message =
    code !== 'UNKNOWN'
      ? WALLET_ERROR_COPY[code]
      : error?.message?.trim() || WALLET_ERROR_COPY.UNKNOWN;
  throw new WalletApiError(code, message, error?.status);
}

export async function fetchMyGuardianProfile(userId: string): Promise<Guardian | null> {
  const { data, error } = await supabase
    .from('guardians')
    .select('id, tenant_id, user_id, first_name, last_name, phone, email, created_at, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return null;
  return (data as Guardian | null) ?? null;
}

export async function fetchMyWalletOverview(): Promise<WalletOverview | null> {
  const { data, error } = await supabase.rpc('get_my_wallet_overview');
  if (error) throwWalletError(error);
  return (data as WalletOverview | null) ?? null;
}

export async function fetchMyWalletTransactions(params?: {
  cursor?: WalletTransactionCursor | null;
  limit?: number;
  type?: WalletTransactionType | 'ALL';
  from?: string | null;
  to?: string | null;
}): Promise<WalletTransactionsPage> {
  const limit = Math.min(Math.max(params?.limit ?? 25, 1), 100);
  const { data, error } = await supabase.rpc('list_my_wallet_transactions', {
    p_cursor_created_at: params?.cursor?.createdAt ?? null,
    p_cursor_id: params?.cursor?.id ?? null,
    p_limit: limit,
    p_type: params?.type && params.type !== 'ALL' ? params.type : null,
    p_from: params?.from || null,
    p_to: params?.to || null,
  });
  if (error) throwWalletError(error);
  const allRows = rows(data as WalletTransaction[]);
  const hasMore = allRows.length > limit;
  const items = hasMore ? allRows.slice(0, limit) : allRows;
  const last = items[items.length - 1];
  return {
    items,
    hasMore,
    nextCursor: hasMore && last ? { createdAt: last.created_at, id: last.id } : null,
  };
}

export async function fetchAllMyWalletTransactionsForCsv(params?: {
  type?: WalletTransactionType | 'ALL';
  from?: string | null;
  to?: string | null;
  maxRows?: number;
}): Promise<WalletTransaction[]> {
  const maxRows = params?.maxRows ?? 1000;
  const collected: WalletTransaction[] = [];
  let cursor: WalletTransactionCursor | null = null;

  for (;;) {
    const page = await fetchMyWalletTransactions({
      cursor,
      limit: 100,
      type: params?.type,
      from: params?.from,
      to: params?.to,
    });
    collected.push(...page.items);
    if (!page.hasMore || !page.nextCursor || collected.length >= maxRows) break;
    cursor = page.nextCursor;
  }

  return collected.slice(0, maxRows);
}

export async function fetchSettleableInvoices(): Promise<SettleableInvoice[]> {
  const { data, error } = await supabase.rpc('get_settleable_invoices_for_wallet');
  if (error) throwWalletError(error);
  return rows(data as SettleableInvoice[]);
}

export async function settleInvoicesFromWallet(params: {
  allocations: SettleAllocationInput[];
  idempotencyKey: string;
}): Promise<SettleInvoicesResult> {
  return retryIdempotentWalletMutation(async () => {
    const { data, error } = await supabase.rpc('settle_invoices_from_wallet', {
      p_allocations: params.allocations,
      p_idempotency_key: params.idempotencyKey,
    });
    if (error) throwWalletError(error);
    return data as SettleInvoicesResult;
  });
}

export async function fetchAdminWallets(params?: {
  search?: string;
  minBalanceCents?: number | null;
  maxBalanceCents?: number | null;
  lowBalanceOnly?: boolean;
  limit?: number;
  offset?: number;
}): Promise<AdminWalletListResponse> {
  const { data, error } = await supabase.rpc('list_admin_wallets', {
    p_search: params?.search?.trim() || null,
    p_min_balance_cents: params?.minBalanceCents ?? null,
    p_max_balance_cents: params?.maxBalanceCents ?? null,
    p_low_balance_only: Boolean(params?.lowBalanceOnly),
    p_limit: params?.limit ?? 25,
    p_offset: params?.offset ?? 0,
  });
  if (error) throwWalletError(error);
  const res = (data as AdminWalletListResponse | null) ?? { items: [], total_count: 0 };
  return {
    items: Array.isArray(res.items) ? res.items : [],
    total_count: Number(res.total_count ?? 0),
  };
}

export async function fetchAdminWalletDetail(params: {
  parentId: string;
  cursor?: WalletTransactionCursor | null;
  limit?: number;
}): Promise<AdminWalletDetailPage> {
  const limit = Math.min(Math.max(params.limit ?? 25, 1), 100);
  const { data, error } = await supabase.rpc('get_admin_wallet_detail', {
    p_parent_id: params.parentId,
    p_cursor_created_at: params.cursor?.createdAt ?? null,
    p_cursor_id: params.cursor?.id ?? null,
    p_limit: limit,
  });
  if (error) throwWalletError(error);
  const detail = data as AdminWalletDetailResponse;
  const rawTxs = Array.isArray(detail?.transactions) ? detail.transactions : [];
  const hasMore = rawTxs.length > limit;
  const transactions = hasMore ? rawTxs.slice(0, limit) : rawTxs;
  const last = transactions[transactions.length - 1];
  return {
    guardian: detail.guardian,
    wallet: detail.wallet,
    children: Array.isArray(detail.children) ? detail.children : [],
    transactions,
    hasMore,
    nextCursor: hasMore && last ? { createdAt: last.created_at, id: last.id } : null,
  };
}

export async function fetchAllAdminWalletTransactionsForCsv(
  parentId: string,
  maxRows = 1000
): Promise<WalletTransaction[]> {
  const collected: WalletTransaction[] = [];
  let cursor: WalletTransactionCursor | null = null;

  for (;;) {
    const page = await fetchAdminWalletDetail({ parentId, cursor, limit: 100 });
    collected.push(...page.transactions);
    if (!page.hasMore || !page.nextCursor || collected.length >= maxRows) break;
    cursor = page.nextCursor;
  }

  return collected.slice(0, maxRows);
}

export async function adminAdjustWallet(params: {
  parentId: string;
  type: WalletTransactionType;
  amountCents: number;
  description: string;
  reasonCode: WalletReasonCode;
  relatedPaymentId?: string | null;
  idempotencyKey: string;
}): Promise<AdminWalletAdjustmentResult> {
  return retryIdempotentWalletMutation(async () => {
    const { data, error } = await supabase.rpc('admin_adjust_wallet', {
      p_parent_id: params.parentId,
      p_type: params.type,
      p_amount_cents: params.amountCents,
      p_description: params.description.trim(),
      p_reason_code: params.reasonCode,
      p_related_payment_id: params.relatedPaymentId || null,
      p_idempotency_key: params.idempotencyKey,
    });
    if (error) throwWalletError(error);
    return data as AdminWalletAdjustmentResult;
  });
}

export async function reconcileWallets(): Promise<WalletReconcileResult> {
  const { data, error } = await supabase.rpc('reconcile_wallets');
  if (error) throwWalletError(error);
  const res = (data as WalletReconcileResult | null) ?? {
    checked_at: new Date().toISOString(),
    drifts: [],
  };
  return {
    checked_at: res.checked_at,
    drifts: Array.isArray(res.drifts) ? res.drifts : [],
  };
}

export async function fetchFeePaymentById(paymentId: string): Promise<FeePayment | null> {
  const { data, error } = await supabase
    .from('fee_payments')
    .select('id, tenant_id, branch_id, invoice_id, amount, method, reference, paid_at, received_by, journal_entry_id, created_at')
    .eq('id', paymentId)
    .maybeSingle();
  if (error) return null;
  return (data as FeePayment | null) ?? null;
}

/* ------------------------------------------------------------------ */
/* Parents & Guardians (Module 5 - PAR)                                */
/* ------------------------------------------------------------------ */

function throwParError(error: { message?: string; status?: number } | null): never {
  const code = extractParErrorCode(error);
  const message =
    code !== 'UNKNOWN'
      ? PAR_ERROR_COPY[code]
      : error?.message?.trim() || PAR_ERROR_COPY.UNKNOWN;
  throw new ParApiError(code, message, error?.status);
}

export async function fetchMyParentProfile(): Promise<Guardian | null> {
  const { data, error } = await supabase.rpc('get_my_parent_profile');
  if (error) throwParError(error);
  return (data as Guardian | null) ?? null;
}

export async function fetchMyChildren(): Promise<GuardianChildTile[]> {
  const { data, error } = await supabase.rpc('list_my_children');
  if (error) throwParError(error);
  return rows(data as GuardianChildTile[]);
}

export async function fetchMyChildDetail(studentId: string): Promise<GuardianChildDetailResponse> {
  const { data, error } = await supabase.rpc('get_my_child_detail', {
    p_student_id: studentId,
  });
  if (error) throwParError(error);
  return data as GuardianChildDetailResponse;
}

export async function fetchGuardiansForStudent(studentId: string): Promise<StudentGuardiansResponse> {
  const { data, error } = await supabase.rpc('list_guardians_for_student', {
    p_student_id: studentId,
  });
  if (error) throwParError(error);
  const res = data as StudentGuardiansResponse;
  return {
    student: res.student,
    links: Array.isArray(res.links) ? res.links : [],
    has_primary_fee_payer: Boolean(res.has_primary_fee_payer),
    has_primary_communication: Boolean(res.has_primary_communication),
  };
}

export async function fetchAdminParents(params?: {
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<AdminParentListResponse> {
  const { data, error } = await supabase.rpc('list_admin_parents', {
    p_search: params?.search?.trim() || null,
    p_limit: params?.limit ?? 25,
    p_offset: params?.offset ?? 0,
  });
  if (error) throwParError(error);
  const res = (data as AdminParentListResponse | null) ?? { items: [], total_count: 0 };
  return {
    items: Array.isArray(res.items) ? res.items : [],
    total_count: Number(res.total_count ?? 0),
  };
}

export async function fetchAdminParentDetail(parentId: string): Promise<AdminParentDetailResponse> {
  const { data, error } = await supabase.rpc('get_admin_parent_detail', {
    p_parent_id: parentId,
  });
  if (error) throwParError(error);
  const res = data as AdminParentDetailResponse;
  return {
    guardian: res.guardian,
    wallet: res.wallet ?? null,
    children: Array.isArray(res.children) ? res.children : [],
  };
}

export async function createGuardianProfile(params: {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  occupation?: string | null;
  employer?: string | null;
  address?: string | null;
  userId?: string | null;
}): Promise<Guardian> {
  const { data, error } = await supabase.rpc('create_guardian_profile', {
    p_first_name: params.firstName.trim(),
    p_last_name: params.lastName.trim(),
    p_phone: params.phone.trim(),
    p_email: params.email.trim(),
    p_occupation: params.occupation?.trim() || null,
    p_employer: params.employer?.trim() || null,
    p_address: params.address?.trim() || null,
    p_user_id: params.userId ?? null,
  });
  if (error) throwParError(error);
  return data as Guardian;
}

export async function updateGuardianProfile(params: {
  parentId: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  occupation?: string | null;
  employer?: string | null;
  address?: string | null;
}): Promise<Guardian> {
  const { data, error } = await supabase.rpc('update_guardian_profile', {
    p_parent_id: params.parentId,
    p_first_name: params.firstName?.trim() ?? null,
    p_last_name: params.lastName?.trim() ?? null,
    p_phone: params.phone?.trim() ?? null,
    p_email: params.email?.trim() ?? null,
    p_occupation: params.occupation ?? null,
    p_employer: params.employer ?? null,
    p_address: params.address ?? null,
  });
  if (error) throwParError(error);
  return data as Guardian;
}

export async function linkGuardianToStudent(params: {
  studentId: string;
  parentId: string;
  relationship: RelationshipType;
  isPrimaryFeePayer?: boolean;
  isPrimaryCommunication?: boolean;
  flags?: Partial<GuardianVisibilityFlags>;
}): Promise<StudentGuardianLink> {
  const { data, error } = await supabase.rpc('link_guardian', {
    p_student_id: params.studentId,
    p_parent_id: params.parentId,
    p_relationship: params.relationship,
    p_is_primary_fee_payer: Boolean(params.isPrimaryFeePayer),
    p_is_primary_communication: Boolean(params.isPrimaryCommunication),
    p_can_view_grades: params.flags?.can_view_grades ?? true,
    p_can_view_attendance: params.flags?.can_view_attendance ?? true,
    p_can_view_finance: params.flags?.can_view_finance ?? true,
    p_can_view_behavior: params.flags?.can_view_behavior ?? true,
    p_is_financial_guardian: params.flags?.is_financial_guardian ?? false,
  });
  if (error) throwParError(error);
  return data as StudentGuardianLink;
}

export async function updateGuardianLinkFlags(params: {
  studentId: string;
  parentId: string;
  flags: Partial<GuardianVisibilityFlags>;
}): Promise<StudentGuardianLink> {
  const { data, error } = await supabase.rpc('update_guardian_flags', {
    p_student_id: params.studentId,
    p_parent_id: params.parentId,
    p_can_view_grades: params.flags.can_view_grades ?? null,
    p_can_view_attendance: params.flags.can_view_attendance ?? null,
    p_can_view_finance: params.flags.can_view_finance ?? null,
    p_can_view_behavior: params.flags.can_view_behavior ?? null,
    p_is_financial_guardian: params.flags.is_financial_guardian ?? null,
  });
  if (error) throwParError(error);
  return data as StudentGuardianLink;
}

export async function transferPrimaryGuardianRole(params: {
  studentId: string;
  role: PrimaryGuardianRole;
  toParentId: string;
}): Promise<void> {
  const { error } = await supabase.rpc('transfer_primary_role', {
    p_student_id: params.studentId,
    p_role: params.role,
    p_to_parent_id: params.toParentId,
  });
  if (error) throwParError(error);
}

export async function revokeGuardianLinkAccess(params: {
  studentId: string;
  parentId: string;
  reason: string;
}): Promise<void> {
  const { error } = await supabase.rpc('revoke_guardian_access', {
    p_student_id: params.studentId,
    p_parent_id: params.parentId,
    p_reason: params.reason.trim(),
  });
  if (error) throwParError(error);
}

export async function unlinkGuardianLink(params: {
  studentId: string;
  parentId: string;
}): Promise<void> {
  const { error } = await supabase.rpc('unlink_guardian', {
    p_student_id: params.studentId,
    p_parent_id: params.parentId,
  });
  if (error) throwParError(error);
}

export async function reconcileGuardians(): Promise<GuardianReconcileReport> {
  const { data, error } = await supabase.rpc('reconcile_guardians');
  if (error) throwParError(error);
  return data as GuardianReconcileReport;
}

/* ------------------------------------------------------------------ */
/* Stripe Payments, Connect v2 & Tenant SaaS Subscriptions             */
/* ------------------------------------------------------------------ */

async function invokeEdge<T>(fnName: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fnName, { body });
  if (error) {
    const detail = await functionErrorMessage(error);
    throw new Error(detail || `Request to ${fnName} failed.`);
  }
  const maybeError = (data as { error?: string } | null)?.error;
  if (maybeError) {
    throw new Error(maybeError);
  }
  return data as T;
}

export async function fetchStripeConnectedAccount(
  tenantId: string
): Promise<StripeConnectedAccount | null> {
  const { data, error } = await supabase
    .from('stripe_connected_accounts')
    .select('*')
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (error) fail(describeError(error));
  return (data as StripeConnectedAccount | null) ?? null;
}

export async function provisionStripeConnectedAccount(
  tenantId: string,
  country = 'US'
): Promise<StripeConnectedAccount> {
  const res = await invokeEdge<{ account: StripeConnectedAccount }>('stripe-connect', {
    action: 'provision',
    tenantId,
    country,
  });
  return res.account;
}

export async function syncStripeConnectedAccount(
  tenantId: string
): Promise<StripeConnectedAccount> {
  const res = await invokeEdge<{ account: StripeConnectedAccount }>('stripe-connect', {
    action: 'sync',
    tenantId,
  });
  return res.account;
}

export async function createStripeConnectAccountSession(
  tenantId: string
): Promise<StripeConnectAccountSessionResponse> {
  return invokeEdge<StripeConnectAccountSessionResponse>('stripe-connect', {
    action: 'account_session',
    tenantId,
  });
}

export async function fetchTenantSubscription(
  tenantId: string
): Promise<TenantSubscription | null> {
  const { data, error } = await supabase
    .from('tenant_subscriptions')
    .select('*')
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (error) fail(describeError(error));
  return (data as TenantSubscription | null) ?? null;
}

export async function fetchStripePaymentOrders(
  tenantId: string
): Promise<StripePaymentOrder[]> {
  const { data, error } = await supabase
    .from('stripe_payment_orders')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) fail(describeError(error));
  return rows(data as StripePaymentOrder[]);
}

export async function createStripeCheckoutSession(payload: {
  purpose: StripePaymentPurpose;
  tenantId: string;
  invoiceId?: string;
  amountCents?: number;
  guardianId?: string;
  participantId?: string;
  loanId?: string;
  tier?: SubscriptionTier;
  billingInterval?: BillingInterval;
  returnUrl?: string;
  idempotencyKey?: string;
}): Promise<StripeCheckoutSessionResponse> {
  return invokeEdge<StripeCheckoutSessionResponse>('stripe-checkout', {
    action: 'create',
    ...payload,
  });
}

export async function fetchStripePaymentOrderStatus(
  paymentOrderId: string
): Promise<StripePaymentOrder> {
  const res = await invokeEdge<{ order: StripePaymentOrder }>('stripe-checkout', {
    action: 'status',
    paymentOrderId,
  });
  return res.order;
}

export async function confirmMockStripePaymentOrder(
  paymentOrderId: string,
  paymentMethodType: 'link' | 'card' = 'link'
): Promise<StripePaymentOrder> {
  if (!isSupabaseMock) {
    throw new Error('Mock confirmation is only available in local demo mode.');
  }
  const { data, error } = await supabase.rpc('mock_fulfill_stripe_payment_order', {
    p_payment_order_id: paymentOrderId,
    p_payment_method_type: paymentMethodType,
  });
  if (error) fail(describeError(error));
  return data as StripePaymentOrder;
}

export async function createStripePortalSession(
  tenantId: string,
  returnUrl?: string
): Promise<{ url: string; mockMode?: boolean }> {
  return invokeEdge<{ url: string; mockMode?: boolean }>('stripe-portal', {
    tenantId,
    returnUrl,
  });
}

export async function refundStripePaymentOrder(
  tenantId: string,
  paymentOrderId: string,
  amountCents?: number
): Promise<void> {
  await invokeEdge('stripe-connect', {
    action: 'refund',
    tenantId,
    paymentOrderId,
    amountCents,
  });
}

/* ------------------------------------------------------------------ */
/* Jenga API v3 M-Pesa STK / USSD Push                                */
/* ------------------------------------------------------------------ */

export async function fetchJengaMerchantConfig(tenantId: string): Promise<JengaConfigResponse> {
  return invokeEdge<JengaConfigResponse>('jenga-stk-push', {
    action: 'config_get',
    tenantId,
  });
}

export async function saveJengaMerchantConfig(payload: {
  tenantId: string;
  accountNumber: string;
  accountName: string;
  countryCode?: string;
  defaultTelco: JengaTelco;
  isEnabled: boolean;
}): Promise<JengaConfigResponse> {
  return invokeEdge<JengaConfigResponse>('jenga-stk-push', {
    action: 'config_save',
    ...payload,
  });
}

export async function fetchJengaPaymentRequests(
  tenantId: string
): Promise<JengaPaymentRequest[]> {
  const { data, error } = await supabase
    .from('jenga_payment_requests')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) fail(describeError(error));
  return rows(data as JengaPaymentRequest[]);
}

export async function initiateJengaStkPush(payload: {
  purpose: JengaPaymentPurpose;
  tenantId: string;
  mobileNumber: string;
  telco?: JengaTelco;
  pushType?: JengaPushType;
  invoiceId?: string;
  amountCents?: number;
  guardianId?: string;
  participantId?: string;
  loanId?: string;
  idempotencyKey?: string;
}): Promise<JengaStkPushResponse> {
  return invokeEdge<JengaStkPushResponse>('jenga-stk-push', {
    action: 'initiate',
    ...payload,
  });
}

export async function fetchJengaPaymentStatus(
  paymentRequestId: string
): Promise<JengaPaymentRequest> {
  const res = await invokeEdge<{ paymentRequest: JengaPaymentRequest }>('jenga-stk-push', {
    action: 'status',
    paymentRequestId,
  });
  return res.paymentRequest;
}

export async function confirmMockJengaPayment(
  paymentRequestId: string,
  outcome: 'SUCCEEDED' | 'CANCELED' | 'FAILED' = 'SUCCEEDED'
): Promise<JengaPaymentRequest> {
  if (!isSupabaseMock) {
    throw new Error('Mock Jenga confirmation is only available in local demo mode.');
  }
  const { data, error } = await supabase.rpc('mock_fulfill_jenga_payment_request', {
    p_payment_request_id: paymentRequestId,
    p_outcome: outcome,
  });
  if (error) fail(describeError(error));
  return data as JengaPaymentRequest;
}

/* ------------------------------------------------------------------ */
/* Jenga API v3 PesaLink, EOD Statement Reconciliation & Tx Query     */
/* ------------------------------------------------------------------ */

export async function fetchJengaPesaLinkTransfers(
  tenantId: string
): Promise<JengaPesaLinkTransfer[]> {
  const res = await invokeEdge<{ transfers: JengaPesaLinkTransfer[] }>('jenga-pesalink', {
    action: 'list',
    tenantId,
  });
  return res.transfers ?? [];
}

export async function sendJengaPesaLinkToBank(payload: {
  tenantId: string;
  branchId?: string | null;
  destinationName: string;
  destinationBankCode: string;
  destinationAccountNumber: string;
  destinationCountryCode?: string;
  amountCents: number;
  currencyCode?: string;
  description: string;
  purposeCategory?: JengaPesaLinkPurposeCategory;
  idempotencyKey?: string;
}): Promise<JengaPesaLinkTransfer> {
  const res = await invokeEdge<{ transfer: JengaPesaLinkTransfer }>('jenga-pesalink', {
    action: 'send_bank',
    ...payload,
  });
  return res.transfer;
}

export async function sendJengaPesaLinkToMobile(payload: {
  tenantId: string;
  branchId?: string | null;
  destinationName: string;
  destinationBankCode: string;
  destinationMobileNumber: string;
  destinationCountryCode?: string;
  amountCents: number;
  currencyCode?: string;
  description: string;
  purposeCategory?: JengaPesaLinkPurposeCategory;
  idempotencyKey?: string;
}): Promise<JengaPesaLinkTransfer> {
  const res = await invokeEdge<{ transfer: JengaPesaLinkTransfer }>('jenga-pesalink', {
    action: 'send_mobile',
    ...payload,
  });
  return res.transfer;
}

export async function fetchJengaReconciliationRuns(
  tenantId: string
): Promise<JengaReconciliationRun[]> {
  const res = await invokeEdge<{ runs: JengaReconciliationRun[] }>('jenga-reconciliation', {
    action: 'list_runs',
    tenantId,
  });
  return res.runs ?? [];
}

export async function fetchJengaReconciliationRunDetail(
  tenantId: string,
  runId: string
): Promise<JengaReconciliationRunDetail> {
  return invokeEdge<JengaReconciliationRunDetail>('jenga-reconciliation', {
    action: 'get_run',
    tenantId,
    runId,
  });
}

export async function runJengaEndOfDayReconciliation(payload: {
  tenantId: string;
  fromDate: string;
  toDate: string;
  limit?: number;
}): Promise<JengaReconciliationRunDetail> {
  return invokeEdge<JengaReconciliationRunDetail>('jenga-reconciliation', {
    action: 'run_eod',
    ...payload,
  });
}

export async function resolveJengaReconciliationItem(payload: {
  tenantId: string;
  itemId: string;
  note: string;
}): Promise<{ item: JengaReconciliationItem; run: JengaReconciliationRun | null }> {
  return invokeEdge<{ item: JengaReconciliationItem; run: JengaReconciliationRun | null }>(
    'jenga-reconciliation',
    {
      action: 'resolve_item',
      ...payload,
    }
  );
}

export async function queryJengaTransactionDetails(
  tenantId: string,
  reference: string
): Promise<JengaTransactionQueryResult> {
  return invokeEdge<JengaTransactionQueryResult>('jenga-transaction-query', {
    tenantId,
    reference,
  });
}

/* ------------------------------------------------------------------ */
/* Safaricom M-Pesa Daraja APIs                                       */
/* ------------------------------------------------------------------ */

export async function fetchDarajaMerchantConfig(
  tenantId: string
): Promise<DarajaConfigResponse> {
  return invokeEdge<DarajaConfigResponse>('daraja-stk', {
    action: 'config_get',
    tenantId,
  });
}

export async function saveDarajaMerchantConfig(payload: {
  tenantId: string;
  shortcode: string;
  shortcodeType: DarajaShortcodeType;
  accountName: string;
  c2bHakikishaEnabled: boolean;
  b2cHakikishaEnabled: boolean;
  c2bResponseType: DarajaC2BResponseType;
  isEnabled: boolean;
}): Promise<DarajaConfigResponse> {
  return invokeEdge<DarajaConfigResponse>('daraja-stk', {
    action: 'config_save',
    ...payload,
  });
}

export async function initiateDarajaStkPush(payload: {
  purpose: DarajaPaymentPurpose;
  tenantId: string;
  phoneNumber: string;
  accountReference?: string;
  invoiceId?: string;
  amountCents?: number;
  guardianId?: string;
  participantId?: string;
  loanId?: string;
  idempotencyKey?: string;
}): Promise<DarajaStkPushResponse> {
  return invokeEdge<DarajaStkPushResponse>('daraja-stk', {
    action: 'initiate',
    ...payload,
  });
}

export async function fetchDarajaStkStatus(
  stkRequestId: string
): Promise<DarajaStkRequest> {
  const res = await invokeEdge<{ stkRequest: DarajaStkRequest }>('daraja-stk', {
    action: 'status',
    stkRequestId,
  });
  return res.stkRequest;
}

export async function queryDarajaStkStatus(payload: {
  stkRequestId?: string;
  checkoutRequestId?: string;
}): Promise<DarajaStkQueryResponse> {
  return invokeEdge<DarajaStkQueryResponse>('daraja-stk', {
    action: 'stk_query',
    ...payload,
  });
}

export async function confirmMockDarajaStk(
  stkRequestId: string,
  outcome: 'SUCCEEDED' | 'CANCELED' | 'FAILED' = 'SUCCEEDED'
): Promise<DarajaStkRequest> {
  const { data, error } = await supabase.rpc('mock_fulfill_daraja_stk_request', {
    p_stk_request_id: stkRequestId,
    p_outcome: outcome,
  });
  if (error) {
    throw new Error(error.message);
  }
  return data as DarajaStkRequest;
}

export async function fetchDarajaTreasuryState(
  tenantId: string
): Promise<DarajaTreasuryState> {
  return invokeEdge<DarajaTreasuryState>('daraja-treasury', {
    action: 'list_state',
    tenantId,
  });
}

export async function registerDarajaC2BUrls(
  tenantId: string
): Promise<DarajaConfigResponse> {
  return invokeEdge<DarajaConfigResponse>('daraja-treasury', {
    action: 'register_c2b_urls',
    tenantId,
  });
}

export async function simulateDarajaC2BPayment(payload: {
  tenantId: string;
  phoneNumber: string;
  billRefNumber: string;
  amount: number;
  payerName?: string;
}): Promise<{
  validationResultCode: string;
  validationResultDesc: string;
  c2bTransaction: DarajaC2BTransaction;
}> {
  const { data, error } = await supabase.rpc('mock_simulate_daraja_c2b', {
    p_tenant_id: payload.tenantId,
    p_phone_number: payload.phoneNumber,
    p_bill_ref_number: payload.billRefNumber,
    p_amount: payload.amount,
    p_payer_name: payload.payerName ?? 'Grace Wanjiku',
  });
  if (error) {
    throw new Error(error.message);
  }
  return data as {
    validationResultCode: string;
    validationResultDesc: string;
    c2bTransaction: DarajaC2BTransaction;
  };
}

export async function runDarajaB2CHakikisha(payload: {
  tenantId: string;
  phoneNumber: string;
  remarks?: string;
}): Promise<{ operation: DarajaTransactionOp }> {
  return invokeEdge<{ operation: DarajaTransactionOp }>('daraja-treasury', {
    action: 'b2c_hakikisha',
    ...payload,
  });
}

export async function sendDarajaB2CPayout(payload: {
  tenantId: string;
  phoneNumber: string;
  recipientName: string;
  commandId: DarajaB2CCommandId;
  amountCents: number;
  remarks: string;
  occasion?: string;
  purposeCategory?: DarajaB2CPurposeCategory;
  branchId?: string | null;
  hakikishaVerified?: boolean;
  hakikishaCustomerName?: string | null;
  idempotencyKey?: string;
}): Promise<{ payout: DarajaB2CPayout }> {
  return invokeEdge<{ payout: DarajaB2CPayout }>('daraja-treasury', {
    action: 'send_b2c',
    ...payload,
  });
}

export async function queryDarajaTransactionStatus(payload: {
  tenantId: string;
  transactionId: string;
  remarks?: string;
  occasion?: string;
}): Promise<{ operation: DarajaTransactionOp }> {
  return invokeEdge<{ operation: DarajaTransactionOp }>('daraja-treasury', {
    action: 'tx_status',
    ...payload,
  });
}

export async function requestDarajaReversal(payload: {
  tenantId: string;
  transactionId: string;
  amount: number;
  remarks?: string;
  occasion?: string;
}): Promise<{ operation: DarajaTransactionOp }> {
  return invokeEdge<{ operation: DarajaTransactionOp }>('daraja-treasury', {
    action: 'reverse_tx',
    ...payload,
  });
}

export async function validateDarajaMobileNumber(payload: {
  tenantId: string;
  phoneNumber: string;
  nationalId?: string;
}): Promise<DarajaMobileValidationResult> {
  return invokeEdge<DarajaMobileValidationResult>('daraja-treasury', {
    action: 'validate_mobile',
    ...payload,
  });
}

export async function fetchBrilioSmsConfig(tenantId: string): Promise<BrilioSmsConfigResponse> {
  return invokeEdge<BrilioSmsConfigResponse>('brilio-sms', {
    action: 'config_get',
    tenantId,
  });
}

export async function saveBrilioSmsConfig(payload: {
  tenantId: string;
  provider?: SmsProviderName;
  senderId: string;
  defaultSmsType: BrilioSmsType;
  savedContactGroups: BrilioContactGroup[];
  africastalkingUsername?: string;
  africastalkingSenderId?: string;
  isEnabled: boolean;
}): Promise<BrilioSmsConfigResponse> {
  return invokeEdge<BrilioSmsConfigResponse>('brilio-sms', {
    action: 'config_save',
    ...payload,
  });
}

export async function fetchBrilioSmsState(tenantId: string): Promise<BrilioSmsStateResponse> {
  return invokeEdge<BrilioSmsStateResponse>('brilio-sms', {
    action: 'list_state',
    tenantId,
  });
}

export async function resolveBrilioSmsAudience(payload: {
  tenantId: string;
  audienceSource: BrilioAudienceSource;
  branchId?: string | null;
  classroomId?: string | null;
  gradeLevelId?: string | null;
}): Promise<BrilioAudienceResolutionResponse> {
  return invokeEdge<BrilioAudienceResolutionResponse>('brilio-sms', {
    action: 'resolve_audience',
    ...payload,
  });
}

export async function sendBrilioBulkSms(payload: {
  tenantId: string;
  branchId?: string | null;
  provider?: SmsProviderName;
  africastalkingUsername?: string;
  campaignName?: string;
  audienceSource: BrilioAudienceSource;
  sendPath: BrilioSendPath;
  smsType: BrilioSmsType;
  senderId?: string;
  message: string;
  recipients?: Array<
    | string
    | {
        phoneNumber: string;
        recipientName?: string | null;
        guardianId?: string | null;
        studentId?: string | null;
      }
  >;
  classroomId?: string | null;
  gradeLevelId?: string | null;
  contactGroupId?: string;
  csvContent?: string;
  csvFileName?: string;
  schedule?: boolean;
  date?: string;
  sendTime?: string;
}): Promise<BrilioSendBulkResponse> {
  return invokeEdge<BrilioSendBulkResponse>('brilio-sms', {
    action: 'send_bulk',
    ...payload,
  });
}

export async function fetchSmsCreditSummary(
  tenantId: string
): Promise<SmsCreditBalanceSummary> {
  return invokeEdge<SmsCreditBalanceSummary>('brilio-sms', {
    action: 'credits_get',
    tenantId,
  });
}

export async function topUpSmsCreditsWithMpesa(payload: {
  tenantId: string;
  messagesCount: number;
  phoneNumber: string;
}): Promise<SmsCreditTopupResponse> {
  return invokeEdge<SmsCreditTopupResponse>('brilio-sms', {
    action: 'credits_topup',
    ...payload,
  });
}

/* ------------------------------------------------------------------ */
/* Fee plans & bulk term invoice generation                            */
/* ------------------------------------------------------------------ */

export async function saveTenantFeePlansState(input: {
  tenant: import('@/types/types').Tenant;
  feePlans: FeePlan[];
  feeLetterhead?: FeeLetterheadSettings;
  feeBillingBatches?: FeeBillingBatch[];
  auditSummary?: string;
}): Promise<void> {
  const currentSettings = (input.tenant.settings ?? {}) as Record<string, unknown>;
  const nextSettings: Record<string, unknown> = {
    ...currentSettings,
    feePlans: input.feePlans,
    ...(input.feeLetterhead ? { feeLetterhead: input.feeLetterhead } : {}),
    ...(input.feeBillingBatches ? { feeBillingBatches: input.feeBillingBatches } : {}),
  };
  await updateTenant(input.tenant.id, { settings: nextSettings });
  await logAudit({
    action: 'UPDATE',
    entity_type: 'FeePlanConfig',
    entity_id: input.tenant.id,
    new_values: {
      summary: input.auditSummary ?? 'Updated fee plans configuration',
      planCount: input.feePlans.length,
    },
  });
}

export async function bulkGenerateTermInvoices(input: {
  tenant: import('@/types/types').Tenant;
  plan: FeePlan;
  term: AcademicTerm;
  classrooms: Classroom[];
  enrollments: Enrollment[];
  students: import('@/types/types').Student[];
  selectedClassroomIds: string[];
  selectedLineKeys: string[];
  dueDate: string;
  status: 'DRAFT' | 'ISSUED';
  note: string;
  currency: string;
  existingPlans: FeePlan[];
  existingBatches: FeeBillingBatch[];
}): Promise<{
  createdCount: number;
  skippedExistingCount: number;
  totalAmount: number;
  batch: FeeBillingBatch;
  updatedPlans: FeePlan[];
  updatedBatches: FeeBillingBatch[];
}> {
  const existingInvoices = await fetchInvoices();
  const alreadyBilledStudentIds = new Set<string>();

  const existingMatchingBatches = input.existingBatches.filter(
    (b) => b.fee_plan_id === input.plan.id && b.academic_term_id === input.term.id
  );
  const matchingBatchInvoiceIds = new Set(
    existingMatchingBatches.flatMap((b) => b.invoice_ids)
  );
  for (const inv of existingInvoices) {
    if (inv.status !== 'VOID' && matchingBatchInvoiceIds.has(inv.id)) {
      alreadyBilledStudentIds.add(inv.student_id);
    }
  }

  const classMap = new Map(input.classrooms.map((c) => [c.id, c]));
  const studentMap = new Map(input.students.map((s) => [s.id, s]));
  const selectedClassSet = new Set(input.selectedClassroomIds);

  const activeEnrollments = input.enrollments.filter(
    (enr) =>
      enr.is_active &&
      enr.classroom_id &&
      selectedClassSet.has(enr.classroom_id) &&
      (!enr.academic_year_id || enr.academic_year_id === input.plan.academic_year_id)
  );

  // Fallback: if no year-matched enrollments, check active enrollments in selected classes
  const scopedEnrollments =
    activeEnrollments.length > 0
      ? activeEnrollments
      : input.enrollments.filter(
          (enr) => enr.is_active && enr.classroom_id && selectedClassSet.has(enr.classroom_id)
        );

  const seenStudent = new Set<string>();
  const targets: Array<{ studentId: string; branchId: string; gradeLevelId: string }> = [];
  let skippedExistingCount = 0;

  for (const enr of scopedEnrollments) {
    if (seenStudent.has(enr.student_id)) continue;
    seenStudent.add(enr.student_id);
    const stu = studentMap.get(enr.student_id);
    if (!stu || (stu.status !== 'ACTIVE' && stu.status !== 'APPLICANT')) continue;
    if (alreadyBilledStudentIds.has(enr.student_id)) {
      skippedExistingCount += 1;
      continue;
    }
    const cls = enr.classroom_id ? classMap.get(enr.classroom_id) : undefined;
    targets.push({
      studentId: enr.student_id,
      branchId: stu.branch_id || cls?.branch_id || enr.branch_id,
      gradeLevelId: enr.grade_level_id || cls?.grade_level_id || '',
    });
  }

  const lineAmountForGrade = (gradeLevelId: string): number => {
    const source =
      input.plan.pricingMode === 'PER_GRADE' &&
      gradeLevelId &&
      input.plan.gradeTermAmounts?.[gradeLevelId]
        ? input.plan.gradeTermAmounts[gradeLevelId]
        : input.plan.termAmounts;
    return input.selectedLineKeys.reduce(
      (sum, key) => sum + Number(source[key]?.[input.term.id] ?? 0),
      0
    );
  };

  const payloadRows: Array<{
    branch_id: string;
    student_id: string;
    currency: string;
    total_amount: number;
    status: 'DRAFT' | 'ISSUED';
    due_date: string;
  }> = [];
  let totalAmount = 0;
  let perStudentSample = 0;

  for (const target of targets) {
    const amount = lineAmountForGrade(target.gradeLevelId);
    if (amount <= 0) continue;
    if (perStudentSample === 0) perStudentSample = amount;
    payloadRows.push({
      branch_id: target.branchId,
      student_id: target.studentId,
      currency: input.currency,
      total_amount: amount,
      status: input.status,
      due_date: input.dueDate,
    });
    totalAmount += amount;
  }

  const createdInvoiceIds: string[] = [];
  if (payloadRows.length > 0) {
    const { data: createdRows, error: bulkError } = await supabase.rpc(
      'bulk_generate_term_invoices',
      { p_invoices: payloadRows }
    );
    if (bulkError) fail(describeError(bulkError));
    const list = rows(createdRows as Invoice[]);
    for (const inv of list) {
      createdInvoiceIds.push(inv.id);
    }
  }

  const nowIso = new Date().toISOString();
  const batch: FeeBillingBatch = {
    id: crypto.randomUUID(),
    fee_plan_id: input.plan.id,
    academic_term_id: input.term.id,
    academic_term_name: input.term.name,
    classroom_ids: input.selectedClassroomIds,
    line_keys: input.selectedLineKeys,
    per_student_amount: perStudentSample || lineAmountForGrade(input.plan.gradeIds[0] ?? ''),
    invoice_count: createdInvoiceIds.length,
    skipped_existing_count: skippedExistingCount,
    total_amount: totalAmount,
    due_date: input.dueDate,
    status: input.status,
    note: input.note.trim(),
    invoice_ids: createdInvoiceIds,
    created_at: nowIso,
  };

  const updatedPlans = input.existingPlans.map((p) =>
    p.id === input.plan.id
      ? {
          ...p,
          billedBatchCount: p.billedBatchCount + (createdInvoiceIds.length > 0 ? 1 : 0),
          lastBilledAt: createdInvoiceIds.length > 0 ? nowIso : p.lastBilledAt,
          updated_at: nowIso,
        }
      : p
  );
  const updatedBatches =
    createdInvoiceIds.length > 0 ? [batch, ...input.existingBatches] : input.existingBatches;

  await saveTenantFeePlansState({
    tenant: input.tenant,
    feePlans: updatedPlans,
    feeBillingBatches: updatedBatches,
    auditSummary: `Generated ${createdInvoiceIds.length} term invoices for ${input.plan.name} (${input.term.name})`,
  });

  return {
    createdCount: createdInvoiceIds.length,
    skippedExistingCount,
    totalAmount,
    batch,
    updatedPlans,
    updatedBatches,
  };
}