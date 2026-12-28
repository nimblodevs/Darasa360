// Dynamic table names keep this demo adapter compatible with the domain API wrappers.
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  isApprovedOrActiveStatus,
  listRegistrationInvites,
  listSchoolApprovals,
  normalizeApprovalStatus,
} from '@/lib/school-approvals';

type Row = Record<string, unknown>;

const STORAGE_SESSION_KEY = 'darasa360.session';
const STORAGE_DB_KEY = 'darasa360.data';
const STORAGE_FILES_KEY = 'darasa360.files';

export interface LocalUser {
  id: string;
  app_metadata: Record<string, unknown>;
  user_metadata: Record<string, unknown>;
  aud: string;
  created_at: string;
  email: string;
}

export interface LocalSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
  user: LocalUser;
}

type AuthListener = (event: string, session: LocalSession | null) => void;
type LocalError = { message: string; code?: string; context?: unknown };
type DataResult = { data: any; error: LocalError | null };
type LocalListResult = { data: Array<Record<string, any>>; error: LocalError | null };
type LocalSingleResult = { data: any; error: LocalError | null };

interface LocalQueryBuilder extends PromiseLike<LocalListResult> {
  select(columns?: string): LocalQueryBuilder;
  insert(payload: any): LocalQueryBuilder;
  update(payload: any): LocalQueryBuilder;
  upsert(payload: any, options?: { onConflict?: string }): LocalQueryBuilder;
  delete(): LocalQueryBuilder;
  eq(column: string, value: unknown): LocalQueryBuilder;
  neq(column: string, value: unknown): LocalQueryBuilder;
  in(column: string, values: unknown[]): LocalQueryBuilder;
  order(column: string, options?: { ascending?: boolean }): LocalQueryBuilder;
  limit(count: number): LocalQueryBuilder;
  single(): Promise<LocalSingleResult>;
  maybeSingle(): Promise<LocalSingleResult>;
}

export interface LocalDataClient {
  auth: {
    getSession(): Promise<{ data: { session: LocalSession | null }; error: null }>;
    onAuthStateChange(cb: AuthListener): {
      data: { subscription: { unsubscribe(): void } };
    };
    signInWithPassword(input: { email: string; password: string }): Promise<{
      data: { user: LocalUser; session: LocalSession };
      error: LocalError | null;
    }>;
    signUp(input: {
      email: string;
      password: string;
      options?: { data?: { first_name?: string; last_name?: string } };
    }): Promise<{ data: { user: LocalUser; session: LocalSession }; error: LocalError | null }>;
    signOut(): Promise<{ error: LocalError | null }>;
    resetPasswordForEmail(email: string, options?: { redirectTo?: string }): Promise<{
      data: Record<string, never>;
      error: LocalError | null;
    }>;
    updateUser(input: { password?: string }): Promise<{
      data: { user: LocalUser | null };
      error: LocalError | null;
    }>;
  };
  from(table: string): LocalQueryBuilder;
  rpc(fn: string, params?: Row): Promise<DataResult>;
  functions: {
    invoke(fnName: string, options?: { body?: object }): Promise<DataResult>;
  };
  storage: {
    from(bucketName: string): {
      upload(path: string, file: File, options?: { upsert?: boolean }): Promise<DataResult>;
      getPublicUrl(path: string): { data: { publicUrl: string } };
    };
  };
}

function uid(prefix: string, n: number): string {
  const hex = n.toString(16).padStart(12, '0');
  return `${prefix.padEnd(8, '0').slice(0, 8)}-0000-4000-8000-${hex}`;
}

let seq = 100;
function nextId(prefix = '00000000'): string {
  seq += 1;
  return uid(prefix, seq);
}

const NOW = new Date().toISOString();

const DEMO_TENANT_ID = uid('10000001', 1);
const DEMO_BRANCH_1_ID = uid('20000001', 1);
const DEMO_BRANCH_2_ID = uid('20000001', 2);
const DEMO_ADMIN_ID = uid('30000001', 1);
const DEMO_STAFF_ID = uid('30000001', 2);
const DEMO_GUARDIAN_USER_ID = uid('30000001', 3);
const DEMO_TEACHER_1_ID = uid('30000001', 4);
const DEMO_TEACHER_2_ID = uid('30000001', 5);
const DEMO_ROLE_ADMIN_ID = uid('40000001', 1);
const DEMO_ROLE_BURSAR_ID = uid('40000001', 2);
const DEMO_ROLE_TEACHER_ID = uid('40000001', 3);
const DEMO_GUARDIAN_1_ID = uid('45000001', 1);
const DEMO_GUARDIAN_2_ID = uid('45000001', 2);
const DEMO_GUARDIAN_3_ID = uid('45000001', 3);
const DEMO_WALLET_1_ID = uid('46000001', 1);
const DEMO_WALLET_2_ID = uid('46000001', 2);
const DEMO_WALLET_3_ID = uid('46000001', 3);
const DEMO_CURR_1_ID = uid('50000001', 1);
const DEMO_CURR_2_ID = uid('50000001', 2);
const DEMO_SCALE_1_ID = uid('51000001', 1);
const DEMO_YEAR_ID = uid('60000001', 1);
const DEMO_TERM_1_ID = uid('61000001', 1);
const DEMO_TERM_2_ID = uid('61000001', 2);
const DEMO_GRADE_1_ID = uid('62000001', 1);
const DEMO_GRADE_2_ID = uid('62000001', 2);
const DEMO_CLASS_1_ID = uid('63000001', 1);
const DEMO_CLASS_2_ID = uid('63000001', 2);
const DEMO_STUDENT_1_ID = uid('70000001', 1);
const DEMO_STUDENT_2_ID = uid('70000001', 2);
const DEMO_STUDENT_3_ID = uid('70000001', 3);
const DEMO_ACTIVITY_1_ID = uid('80000001', 1);
const DEMO_ACTIVITY_2_ID = uid('80000001', 2);
const DEMO_HOSTEL_1_ID = uid('90000001', 1);
const DEMO_ROOM_1_ID = uid('91000001', 1);
const DEMO_BED_1_ID = uid('92000001', 1);
const DEMO_BED_2_ID = uid('92000001', 2);

function createInitialSchoolPositionAssignments(): Row[] {
  const record = (
    id: number,
    position_key: string,
    assignee_type: 'STAFF' | 'STUDENT',
    profile_id: string | null,
    student_id: string | null,
    branch_id: string | null,
    classroom_id: string | null,
    academic_year_id: string | null
  ) => ({
    id: uid('73000001', id),
    tenant_id: DEMO_TENANT_ID,
    position_key,
    assignee_type,
    profile_id,
    student_id,
    branch_id,
    classroom_id,
    academic_year_id,
    start_date: '2026-09-01',
    end_date: null,
    is_active: true,
    notes: null,
    created_at: NOW,
    updated_at: NOW,
  });

  return [
    record(1, 'principal', 'STAFF', DEMO_ADMIN_ID, null, null, null, null),
    record(2, 'bursar_accounts_clerk', 'STAFF', DEMO_STAFF_ID, null, DEMO_BRANCH_1_ID, null, null),
    record(
      3,
      'classroom_teacher',
      'STAFF',
      DEMO_TEACHER_1_ID,
      null,
      DEMO_BRANCH_1_ID,
      DEMO_CLASS_1_ID,
      DEMO_YEAR_ID
    ),
    record(
      4,
      'school_president_head_boy',
      'STUDENT',
      null,
      DEMO_STUDENT_2_ID,
      DEMO_BRANCH_1_ID,
      null,
      DEMO_YEAR_ID
    ),
    record(
      5,
      'school_president_head_girl',
      'STUDENT',
      null,
      DEMO_STUDENT_1_ID,
      DEMO_BRANCH_1_ID,
      null,
      DEMO_YEAR_ID
    ),
    record(
      6,
      'class_prefect',
      'STUDENT',
      null,
      DEMO_STUDENT_3_ID,
      DEMO_BRANCH_2_ID,
      DEMO_CLASS_2_ID,
      DEMO_YEAR_ID
    ),
  ];
}

function createInitialDb(): Record<string, Row[]> {
  return {
    tenants: [
      {
        id: DEMO_TENANT_ID,
        name: 'Acacia Ridge Academy',
        slug: 'acacia-ridge',
        domain: 'acaciaridge.edu',
        status: 'ACTIVE',
        school_type: 'MULTI_BRANCH',
        settings: {
          academic_currency: 'KES',
          ownershipType: 'private',
          ownerships: [
            {
              id: 'own-1',
              isPrimary: true,
              ownershipType: 'private',
              schoolAdminName: 'Amara Wanjiku',
              schoolAdminEmail: 'admin@darasa360.edu',
              schoolAdminMobile: '+254711000111',
              alternativeMobile: '',
            },
          ],
        },
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    branches: [
      {
        id: DEMO_BRANCH_1_ID,
        tenant_id: DEMO_TENANT_ID,
        name: 'Karen Main Campus',
        code: 'BR-KRN-01',
        timezone: 'Africa/Nairobi',
        currency: 'KES',
        address: { city: 'Nairobi', line1: '14 Bogani Road' },
        is_active: true,
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: DEMO_BRANCH_2_ID,
        tenant_id: DEMO_TENANT_ID,
        name: 'Westlands Prep',
        code: 'BR-WST-02',
        timezone: 'Africa/Nairobi',
        currency: 'KES',
        address: { city: 'Nairobi', line1: '88 Riverside Drive' },
        is_active: true,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    profiles: [
      {
        id: DEMO_ADMIN_ID,
        tenant_id: DEMO_TENANT_ID,
        email: 'admin@darasa360.edu',
        first_name: 'Amara',
        last_name: 'Wanjiku',
        role: 'admin',
        is_platform_admin: true,
        is_active: true,
        last_login_at: NOW,
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: DEMO_STAFF_ID,
        tenant_id: DEMO_TENANT_ID,
        email: 'bursar@darasa360.edu',
        first_name: 'David',
        last_name: 'Omondi',
        role: 'user',
        is_platform_admin: false,
        is_active: true,
        last_login_at: NOW,
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: DEMO_GUARDIAN_USER_ID,
        tenant_id: DEMO_TENANT_ID,
        email: 'guardian@darasa360.edu',
        first_name: 'Grace',
        last_name: 'Mwangi',
        role: 'user',
        is_platform_admin: false,
        is_active: true,
        last_login_at: NOW,
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: DEMO_TEACHER_1_ID,
        tenant_id: DEMO_TENANT_ID,
        email: 'teacher@darasa360.edu',
        first_name: 'Samuel',
        last_name: 'Kiprop',
        role: 'user',
        is_platform_admin: false,
        is_active: true,
        last_login_at: NOW,
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: DEMO_TEACHER_2_ID,
        tenant_id: DEMO_TENANT_ID,
        email: 'faith.mutua@darasa360.edu',
        first_name: 'Faith',
        last_name: 'Mutua',
        role: 'user',
        is_platform_admin: false,
        is_active: true,
        last_login_at: NOW,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    roles: [
      {
        id: DEMO_ROLE_ADMIN_ID,
        tenant_id: DEMO_TENANT_ID,
        name: 'School Administrator',
        scope_level: 'TENANT',
        permissions: [
          'dashboard',
          'organization',
          'users',
          'roles',
          'curricula',
          'grade_levels',
          'calendar',
          'classrooms',
          'students',
          'enrollments',
          'cocurricular',
          'library',
          'timetable',
          'invoices',
          'finance',
          'communications',
          'boarding',
          'audit',
        ],
        is_system: true,
        created_at: NOW,
      },
      {
        id: DEMO_ROLE_BURSAR_ID,
        tenant_id: DEMO_TENANT_ID,
        name: 'Campus Bursar',
        scope_level: 'BRANCH',
        permissions: ['dashboard', 'students', 'invoices', 'finance'],
        is_system: false,
        created_at: NOW,
      },
      {
        id: DEMO_ROLE_TEACHER_ID,
        tenant_id: DEMO_TENANT_ID,
        name: 'Subject Teacher',
        scope_level: 'BRANCH',
        permissions: ['dashboard', 'calendar', 'classrooms', 'students', 'timetable', 'library'],
        is_system: false,
        created_at: NOW,
      },
    ],
    user_branch_roles: [
      {
        id: uid('41000001', 1),
        tenant_id: DEMO_TENANT_ID,
        user_id: DEMO_ADMIN_ID,
        role_id: DEMO_ROLE_ADMIN_ID,
        branch_id: null,
        created_at: NOW,
      },
      {
        id: uid('41000001', 2),
        tenant_id: DEMO_TENANT_ID,
        user_id: DEMO_STAFF_ID,
        role_id: DEMO_ROLE_BURSAR_ID,
        branch_id: DEMO_BRANCH_1_ID,
        created_at: NOW,
      },
      {
        id: uid('41000001', 3),
        tenant_id: DEMO_TENANT_ID,
        user_id: DEMO_TEACHER_1_ID,
        role_id: DEMO_ROLE_TEACHER_ID,
        branch_id: DEMO_BRANCH_1_ID,
        created_at: NOW,
      },
      {
        id: uid('41000001', 4),
        tenant_id: DEMO_TENANT_ID,
        user_id: DEMO_TEACHER_2_ID,
        role_id: DEMO_ROLE_TEACHER_ID,
        branch_id: DEMO_BRANCH_2_ID,
        created_at: NOW,
      },
    ],
    school_position_assignments: createInitialSchoolPositionAssignments(),
    curricula: [
      {
        id: DEMO_CURR_1_ID,
        tenant_id: DEMO_TENANT_ID,
        name: 'Cambridge IGCSE',
        code: 'IGCSE',
        grading_type: 'PERCENTAGE',
        config: {},
        created_at: NOW,
      },
      {
        id: DEMO_CURR_2_ID,
        tenant_id: DEMO_TENANT_ID,
        name: 'Competency Based Curriculum',
        code: 'CBC',
        grading_type: 'RUBRIC',
        config: {},
        created_at: NOW,
      },
    ],
    branch_curricula: [
      {
        id: uid('52000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        curriculum_id: DEMO_CURR_1_ID,
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('52000001', 2),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_2_ID,
        curriculum_id: DEMO_CURR_2_ID,
        is_active: true,
        created_at: NOW,
      },
    ],
    grading_scales: [
      {
        id: DEMO_SCALE_1_ID,
        tenant_id: DEMO_TENANT_ID,
        curriculum_id: DEMO_CURR_1_ID,
        name: 'Standard Percentage Scale',
        is_default: true,
      },
    ],
    grade_boundaries: [
      {
        id: uid('53000001', 1),
        tenant_id: DEMO_TENANT_ID,
        grading_scale_id: DEMO_SCALE_1_ID,
        symbol: 'A*',
        label: 'Distinction',
        min_score: 90,
        max_score: 100,
        gpa_points: 4.0,
        sort_order: 1,
      },
      {
        id: uid('53000001', 2),
        tenant_id: DEMO_TENANT_ID,
        grading_scale_id: DEMO_SCALE_1_ID,
        symbol: 'A',
        label: 'Merit',
        min_score: 80,
        max_score: 89,
        gpa_points: 3.7,
        sort_order: 2,
      },
    ],
    subjects: [
      {
        id: uid('54000001', 1),
        tenant_id: DEMO_TENANT_ID,
        curriculum_id: DEMO_CURR_1_ID,
        code: 'MATH-0580',
        name: 'Mathematics',
        is_core: true,
        metadata: {},
      },
      {
        id: uid('54000001', 2),
        tenant_id: DEMO_TENANT_ID,
        curriculum_id: DEMO_CURR_1_ID,
        code: 'ENG-0500',
        name: 'English Language',
        is_core: true,
        metadata: {},
      },
      {
        id: uid('54000001', 3),
        tenant_id: DEMO_TENANT_ID,
        curriculum_id: DEMO_CURR_1_ID,
        code: 'BIO-0610',
        name: 'Biology Practical',
        is_core: false,
        metadata: {},
      },
      {
        id: uid('54000001', 4),
        tenant_id: DEMO_TENANT_ID,
        curriculum_id: DEMO_CURR_2_ID,
        code: 'ICT-0417',
        name: 'Computer Studies',
        is_core: false,
        metadata: {},
      },
    ],
    grade_levels: [
      {
        id: DEMO_GRADE_1_ID,
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        curriculum_id: DEMO_CURR_1_ID,
        name: 'Year 10',
        sequence_order: 10,
      },
      {
        id: DEMO_GRADE_2_ID,
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_2_ID,
        curriculum_id: DEMO_CURR_2_ID,
        name: 'Grade 6',
        sequence_order: 6,
      },
    ],
    academic_years: [
      {
        id: DEMO_YEAR_ID,
        tenant_id: DEMO_TENANT_ID,
        name: '2026/2027',
        start_date: '2026-09-01',
        end_date: '2027-07-15',
        is_current: true,
      },
    ],
    academic_terms: [
      {
        id: DEMO_TERM_1_ID,
        tenant_id: DEMO_TENANT_ID,
        academic_year_id: DEMO_YEAR_ID,
        name: 'Term 1',
        start_date: '2026-09-01',
        end_date: '2026-12-12',
        is_current: true,
      },
      {
        id: DEMO_TERM_2_ID,
        tenant_id: DEMO_TENANT_ID,
        academic_year_id: DEMO_YEAR_ID,
        name: 'Term 2',
        start_date: '2027-01-11',
        end_date: '2027-04-02',
        is_current: false,
      },
    ],
    classrooms: [
      {
        id: DEMO_CLASS_1_ID,
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        grade_level_id: DEMO_GRADE_1_ID,
        name: 'Year 10 Acacia',
        capacity: 28,
      },
      {
        id: DEMO_CLASS_2_ID,
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_2_ID,
        grade_level_id: DEMO_GRADE_2_ID,
        name: 'Grade 6 Cedar',
        capacity: 25,
      },
    ],
    students: [
      {
        id: DEMO_STUDENT_1_ID,
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        admission_number: 'DEMO-2026-001',
        first_name: 'Zuri',
        last_name: 'Kamau',
        date_of_birth: '2011-04-12',
        gender: 'FEMALE',
        status: 'ACTIVE',
        sensitive_data: {},
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: DEMO_STUDENT_2_ID,
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        admission_number: 'DEMO-2026-002',
        first_name: 'Liam',
        last_name: 'Mwangi',
        date_of_birth: '2011-08-23',
        gender: 'MALE',
        status: 'ACTIVE',
        sensitive_data: {},
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: DEMO_STUDENT_3_ID,
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_2_ID,
        admission_number: 'DEMO-2026-003',
        first_name: 'Nadia',
        last_name: 'Hassan',
        date_of_birth: '2015-02-05',
        gender: 'FEMALE',
        status: 'ACTIVE',
        sensitive_data: {},
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    enrollments: [
      {
        id: uid('71000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        student_id: DEMO_STUDENT_1_ID,
        academic_year_id: DEMO_YEAR_ID,
        grade_level_id: DEMO_GRADE_1_ID,
        classroom_id: DEMO_CLASS_1_ID,
        enrolled_at: NOW,
        is_active: true,
      },
      {
        id: uid('71000001', 2),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        student_id: DEMO_STUDENT_2_ID,
        academic_year_id: DEMO_YEAR_ID,
        grade_level_id: DEMO_GRADE_1_ID,
        classroom_id: DEMO_CLASS_1_ID,
        enrolled_at: NOW,
        is_active: true,
      },
      {
        id: uid('71000001', 3),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_2_ID,
        student_id: DEMO_STUDENT_3_ID,
        academic_year_id: DEMO_YEAR_ID,
        grade_level_id: DEMO_GRADE_2_ID,
        classroom_id: DEMO_CLASS_2_ID,
        enrolled_at: NOW,
        is_active: true,
      },
    ],
    activities: [
      {
        id: DEMO_ACTIVITY_1_ID,
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        name: 'Robotics & Coding Club',
        type: 'CLUB',
        description: 'Weekly engineering challenges and robotics builds.',
        status: 'ACTIVE',
        max_members: 24,
        min_grade_level_id: DEMO_GRADE_1_ID,
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: DEMO_ACTIVITY_2_ID,
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        name: 'Varsity Swimming Squad',
        type: 'SPORT',
        description: 'Inter-school competitive swim training.',
        status: 'ACTIVE',
        max_members: 20,
        min_grade_level_id: null,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    activity_terms: [
      {
        id: uid('81000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        activity_id: DEMO_ACTIVITY_1_ID,
        academic_year_id: DEMO_YEAR_ID,
        term_id: DEMO_TERM_1_ID,
      },
    ],
    activity_memberships: [
      {
        id: uid('82000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        activity_id: DEMO_ACTIVITY_1_ID,
        student_id: DEMO_STUDENT_1_ID,
        term_id: DEMO_TERM_1_ID,
        role: 'CAPTAIN',
        status: 'ACTIVE',
        joined_at: NOW,
      },
    ],
    activity_staff: [
      {
        id: uid('83000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        activity_id: DEMO_ACTIVITY_1_ID,
        staff_id: DEMO_ADMIN_ID,
        role: 'PATRON',
      },
    ],
    activity_sessions: [],
    activity_session_attendance: [],
    activity_events: [
      {
        id: uid('84000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        activity_id: DEMO_ACTIVITY_1_ID,
        title: 'Nairobi Regional Robotics & STEM Expo Trip',
        type: 'TRIP',
        event_date: '2026-12-18',
        venue: 'Strathmore Innovation Centre',
        opponent_host: 'Nairobi Schools STEM League',
        level: 'COUNTY',
        result: 'Upcoming',
        notes: 'Includes charter bus transport and showcase entry pass.',
        fee_amount: 2500,
        currency: 'KES',
      },
    ],
    activity_event_participants: [
      {
        id: uid('85000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        activity_id: DEMO_ACTIVITY_1_ID,
        event_id: uid('84000001', 1),
        student_id: DEMO_STUDENT_1_ID,
        role: 'Team Lead',
        guardian_consent: true,
        fee_paid: false,
        payment_order_id: null,
      },
    ],
    activity_achievements: [],
    boarding_settings: [
      {
        tenant_id: DEMO_TENANT_ID,
        is_enabled: true,
        roll_call_times: ['06:30', '20:30'],
        late_return_grace_minutes: 15,
        exeat_requires_approval: true,
        max_exeats_per_term: 3,
        visiting_days: ['Saturday'],
        updated_by: DEMO_ADMIN_ID,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    boarding_hostels: [
      {
        id: DEMO_HOSTEL_1_ID,
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        name: 'Kilimanjaro House',
        gender: 'FEMALE',
        head_staff_id: DEMO_ADMIN_ID,
        is_active: true,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    boarding_rooms: [
      {
        id: DEMO_ROOM_1_ID,
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        hostel_id: DEMO_HOSTEL_1_ID,
        name: 'Room 101',
        floor: 'Ground floor',
        type: 'DORM',
        is_active: true,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    boarding_beds: [
      {
        id: DEMO_BED_1_ID,
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        hostel_id: DEMO_HOSTEL_1_ID,
        room_id: DEMO_ROOM_1_ID,
        label: 'Bed A',
        status: 'AVAILABLE',
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: DEMO_BED_2_ID,
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        hostel_id: DEMO_HOSTEL_1_ID,
        room_id: DEMO_ROOM_1_ID,
        label: 'Bed B',
        status: 'AVAILABLE',
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    boarding_profiles: [
      {
        id: uid('93000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        student_id: DEMO_STUDENT_1_ID,
        boarding_type: 'FULL',
        status: 'ACTIVE',
        start_date: '2026-09-01',
        end_date: null,
        notes: 'Full boarder for Term 1',
        created_by: DEMO_ADMIN_ID,
        created_at: NOW,
      },
    ],
    boarding_bed_allocations: [
      {
        id: uid('94000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        student_id: DEMO_STUDENT_1_ID,
        hostel_id: DEMO_HOSTEL_1_ID,
        bed_id: DEMO_BED_1_ID,
        academic_year_id: DEMO_YEAR_ID,
        term_id: DEMO_TERM_1_ID,
        start_date: '2026-09-01',
        end_date: null,
        allocated_by: DEMO_ADMIN_ID,
        reason: 'NEW',
        created_at: NOW,
      },
    ],
    boarding_staff_assignments: [
      {
        id: uid('95000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        hostel_id: DEMO_HOSTEL_1_ID,
        staff_id: DEMO_ADMIN_ID,
        role: 'MATRON',
        academic_year_id: DEMO_YEAR_ID,
        start_date: '2026-09-01',
        end_date: null,
        created_by: DEMO_ADMIN_ID,
        created_at: NOW,
      },
    ],
    invoices: [
      {
        id: uid('a0000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        student_id: DEMO_STUDENT_1_ID,
        invoice_number: 'INV-2026-0001',
        currency: 'KES',
        total_amount: 145000,
        paid_amount: 145000,
        status: 'PAID',
        due_date: '2026-09-15',
        created_at: NOW,
      },
      {
        id: uid('a0000001', 2),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        student_id: DEMO_STUDENT_2_ID,
        invoice_number: 'INV-2026-0002',
        currency: 'KES',
        total_amount: 145000,
        paid_amount: 80000,
        status: 'PARTIALLY_PAID',
        due_date: '2026-09-15',
        created_at: NOW,
      },
      {
        id: uid('a0000001', 3),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_2_ID,
        student_id: DEMO_STUDENT_3_ID,
        invoice_number: 'INV-2026-0003',
        currency: 'KES',
        total_amount: 112000,
        paid_amount: 0,
        status: 'ISSUED',
        due_date: '2026-09-20',
        created_at: NOW,
      },
      {
        id: uid('a0000001', 4),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        student_id: DEMO_STUDENT_1_ID,
        invoice_number: 'INV-2026-0004',
        currency: 'KES',
        total_amount: 8500,
        paid_amount: 0,
        status: 'ISSUED',
        due_date: '2026-10-15',
        created_at: NOW,
      },
    ],
    finance_settings: [
      {
        tenant_id: DEMO_TENANT_ID,
        base_currency: 'KES',
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    fiscal_years: [
      {
        id: uid('f0000001', 1),
        tenant_id: DEMO_TENANT_ID,
        academic_year_id: DEMO_YEAR_ID,
        name: '2026/2027',
        start_date: '2026-09-01',
        end_date: '2027-07-15',
        status: 'OPEN',
        created_at: NOW,
      },
    ],
    fiscal_periods: [
      {
        id: uid('f1000001', 1),
        tenant_id: DEMO_TENANT_ID,
        fiscal_year_id: uid('f0000001', 1),
        academic_term_id: DEMO_TERM_1_ID,
        name: 'Term 1',
        start_date: '2026-09-01',
        end_date: '2026-12-12',
        status: 'OPEN',
        created_at: NOW,
      },
      {
        id: uid('f1000001', 2),
        tenant_id: DEMO_TENANT_ID,
        fiscal_year_id: uid('f0000001', 1),
        academic_term_id: DEMO_TERM_2_ID,
        name: 'Term 2',
        start_date: '2027-01-11',
        end_date: '2027-04-02',
        status: 'OPEN',
        created_at: NOW,
      },
    ],
    accounts: [
      {
        id: uid('f2000001', 1),
        tenant_id: DEMO_TENANT_ID,
        code: '1000',
        name: 'Cash on Hand',
        account_type: 'ASSET',
        parent_id: null,
        is_postable: true,
        normal_balance: 'DEBIT',
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('f2000001', 2),
        tenant_id: DEMO_TENANT_ID,
        code: '1010',
        name: 'Bank Clearing',
        account_type: 'ASSET',
        parent_id: null,
        is_postable: true,
        normal_balance: 'DEBIT',
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('f2000001', 3),
        tenant_id: DEMO_TENANT_ID,
        code: '1020',
        name: 'M-Pesa Clearing',
        account_type: 'ASSET',
        parent_id: null,
        is_postable: true,
        normal_balance: 'DEBIT',
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('f2000001', 4),
        tenant_id: DEMO_TENANT_ID,
        code: '1030',
        name: 'Unclassified Receipts Clearing',
        account_type: 'ASSET',
        parent_id: null,
        is_postable: true,
        normal_balance: 'DEBIT',
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('f2000001', 5),
        tenant_id: DEMO_TENANT_ID,
        code: '1100',
        name: 'Fees Receivable',
        account_type: 'ASSET',
        parent_id: null,
        is_postable: true,
        normal_balance: 'DEBIT',
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('f2000001', 6),
        tenant_id: DEMO_TENANT_ID,
        code: '3000',
        name: 'Retained Earnings',
        account_type: 'EQUITY',
        parent_id: null,
        is_postable: true,
        normal_balance: 'CREDIT',
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('f2000001', 7),
        tenant_id: DEMO_TENANT_ID,
        code: '4000',
        name: 'Fees Income',
        account_type: 'INCOME',
        parent_id: null,
        is_postable: true,
        normal_balance: 'CREDIT',
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('f2000001', 8),
        tenant_id: DEMO_TENANT_ID,
        code: '5000',
        name: 'General Expenses',
        account_type: 'EXPENSE',
        parent_id: null,
        is_postable: true,
        normal_balance: 'DEBIT',
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('f2000001', 9),
        tenant_id: DEMO_TENANT_ID,
        code: '1025',
        name: 'Stripe Clearing',
        account_type: 'ASSET',
        parent_id: null,
        is_postable: true,
        normal_balance: 'DEBIT',
        is_active: true,
        created_at: NOW,
      },
    ],
    cost_centres: [
      {
        id: uid('f3000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: null,
        name: 'Academics',
        head_staff_id: DEMO_ADMIN_ID,
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('f3000001', 2),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        name: 'Boarding',
        head_staff_id: DEMO_STAFF_ID,
        is_active: true,
        created_at: NOW,
      },
    ],
    finance_account_mappings: [
      { tenant_id: DEMO_TENANT_ID, mapping_key: 'FEE_CASH', account_id: uid('f2000001', 1), created_at: NOW },
      { tenant_id: DEMO_TENANT_ID, mapping_key: 'FEE_BANK', account_id: uid('f2000001', 2), created_at: NOW },
      { tenant_id: DEMO_TENANT_ID, mapping_key: 'FEE_MPESA', account_id: uid('f2000001', 3), created_at: NOW },
      { tenant_id: DEMO_TENANT_ID, mapping_key: 'FEE_STRIPE', account_id: uid('f2000001', 9), created_at: NOW },
      { tenant_id: DEMO_TENANT_ID, mapping_key: 'FEE_UNSPECIFIED', account_id: uid('f2000001', 4), created_at: NOW },
      { tenant_id: DEMO_TENANT_ID, mapping_key: 'FEE_RECEIVABLE', account_id: uid('f2000001', 5), created_at: NOW },
      { tenant_id: DEMO_TENANT_ID, mapping_key: 'FEE_INCOME', account_id: uid('f2000001', 7), created_at: NOW },
    ],
    journal_entries: [
      {
        id: uid('f4000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        entry_no: 'JRN-00000001',
        entry_date: '2026-09-01',
        period_id: uid('f1000001', 1),
        source_type: 'FEE_INVOICE',
        source_id: uid('a0000001', 1),
        description: 'Fee invoice INV-2026-0001 issued',
        status: 'POSTED',
        reversed_by_entry_id: null,
        created_by: DEMO_ADMIN_ID,
        approved_by: null,
        posted_at: NOW,
      },
      {
        id: uid('f4000001', 2),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        entry_no: 'JRN-00000002',
        entry_date: '2026-09-05',
        period_id: uid('f1000001', 1),
        source_type: 'FEE_PAYMENT',
        source_id: uid('f6000001', 1),
        description: 'Payment received for invoice INV-2026-0001',
        status: 'POSTED',
        reversed_by_entry_id: null,
        created_by: DEMO_STAFF_ID,
        approved_by: null,
        posted_at: NOW,
      },
    ],
    journal_lines: [
      {
        id: uid('f5000001', 1),
        tenant_id: DEMO_TENANT_ID,
        entry_id: uid('f4000001', 1),
        account_id: uid('f2000001', 5),
        cost_centre_id: uid('f3000001', 1),
        debit: 145000,
        credit: 0,
        memo: 'Student fees receivable',
        created_at: NOW,
      },
      {
        id: uid('f5000001', 2),
        tenant_id: DEMO_TENANT_ID,
        entry_id: uid('f4000001', 1),
        account_id: uid('f2000001', 7),
        cost_centre_id: uid('f3000001', 1),
        debit: 0,
        credit: 145000,
        memo: 'Fees income',
        created_at: NOW,
      },
      {
        id: uid('f5000001', 3),
        tenant_id: DEMO_TENANT_ID,
        entry_id: uid('f4000001', 2),
        account_id: uid('f2000001', 3),
        cost_centre_id: null,
        debit: 145000,
        credit: 0,
        memo: 'Fee payment received',
        created_at: NOW,
      },
      {
        id: uid('f5000001', 4),
        tenant_id: DEMO_TENANT_ID,
        entry_id: uid('f4000001', 2),
        account_id: uid('f2000001', 5),
        cost_centre_id: null,
        debit: 0,
        credit: 145000,
        memo: 'Reduce fees receivable',
        created_at: NOW,
      },
    ],
    fee_payments: [
      {
        id: uid('f6000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        invoice_id: uid('a0000001', 1),
        amount: 145000,
        method: 'MPESA',
        reference: 'MPESA-9041K',
        paid_at: NOW,
        received_by: DEMO_STAFF_ID,
        journal_entry_id: uid('f4000001', 2),
        created_at: NOW,
      },
      {
        id: uid('f6000001', 2),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        invoice_id: uid('a0000001', 2),
        amount: 80000,
        method: 'BANK',
        reference: 'EFT-44108',
        paid_at: NOW,
        received_by: DEMO_STAFF_ID,
        journal_entry_id: uid('f4000001', 2),
        created_at: NOW,
      },
    ],
    audit_logs: [
      {
        id: uid('b0000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        actor_id: DEMO_ADMIN_ID,
        action: 'INVOICE_PAYMENT_RECORDED',
        entity_type: 'invoice',
        entity_id: uid('a0000001', 1),
        old_values: { status: 'ISSUED', paid_amount: 0 },
        new_values: { status: 'PAID', paid_amount: 145000 },
        ip_address: '127.0.0.1',
        created_at: NOW,
      },
    ],
    guardians: [
      {
        id: DEMO_GUARDIAN_1_ID,
        tenant_id: DEMO_TENANT_ID,
        user_id: DEMO_GUARDIAN_USER_ID,
        first_name: 'Grace',
        last_name: 'Mwangi',
        phone: '+254712340118',
        email: 'guardian@darasa360.edu',
        occupation: 'Civil Engineer',
        employer: 'Nairobi Infrastructure Works',
        address: 'P.O. Box 1420-00100, Kilimani, Nairobi',
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: DEMO_GUARDIAN_2_ID,
        tenant_id: DEMO_TENANT_ID,
        user_id: null,
        first_name: 'Samuel',
        last_name: 'Njoroge',
        phone: '+254722819402',
        email: 'samuel.njoroge@darasa360.edu',
        occupation: 'Pharmacist',
        employer: 'Rift Care Pharmacy',
        address: 'P.O. Box 884-20100, Milimani, Nakuru',
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: DEMO_GUARDIAN_3_ID,
        tenant_id: DEMO_TENANT_ID,
        user_id: null,
        first_name: 'Fatuma',
        last_name: 'Hassan',
        phone: '+254733502910',
        email: 'fatuma.hassan@darasa360.edu',
        occupation: 'Logistics Manager',
        employer: 'Coastline Freight Ltd',
        address: 'P.O. Box 4129-80100, Nyali, Mombasa',
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    guardian_students: [
      {
        id: uid('47000001', 1),
        tenant_id: DEMO_TENANT_ID,
        guardian_id: DEMO_GUARDIAN_1_ID,
        student_id: DEMO_STUDENT_1_ID,
        relationship: 'MOTHER',
        is_primary: true,
        is_primary_communication: true,
        is_primary_fee_payer: true,
        can_view_grades: true,
        can_view_attendance: true,
        can_view_finance: true,
        can_view_behavior: true,
        is_financial_guardian: true,
        access_revoked_at: null,
        revoked_reason: null,
        created_at: NOW,
      },
      {
        id: uid('47000001', 2),
        tenant_id: DEMO_TENANT_ID,
        guardian_id: DEMO_GUARDIAN_1_ID,
        student_id: DEMO_STUDENT_2_ID,
        relationship: 'MOTHER',
        is_primary: true,
        is_primary_communication: true,
        is_primary_fee_payer: true,
        can_view_grades: true,
        can_view_attendance: true,
        can_view_finance: true,
        can_view_behavior: true,
        is_financial_guardian: true,
        access_revoked_at: null,
        revoked_reason: null,
        created_at: NOW,
      },
      {
        id: uid('47000001', 3),
        tenant_id: DEMO_TENANT_ID,
        guardian_id: DEMO_GUARDIAN_2_ID,
        student_id: DEMO_STUDENT_3_ID,
        relationship: 'FATHER',
        is_primary: true,
        is_primary_communication: true,
        is_primary_fee_payer: true,
        can_view_grades: true,
        can_view_attendance: true,
        can_view_finance: true,
        can_view_behavior: true,
        is_financial_guardian: true,
        access_revoked_at: null,
        revoked_reason: null,
        created_at: NOW,
      },
      {
        id: uid('47000001', 4),
        tenant_id: DEMO_TENANT_ID,
        guardian_id: DEMO_GUARDIAN_3_ID,
        student_id: DEMO_STUDENT_3_ID,
        relationship: 'MOTHER',
        is_primary: false,
        is_primary_communication: false,
        is_primary_fee_payer: false,
        can_view_grades: true,
        can_view_attendance: true,
        can_view_finance: true,
        can_view_behavior: true,
        is_financial_guardian: false,
        access_revoked_at: null,
        revoked_reason: null,
        created_at: NOW,
      },
    ],
    wallets: [
      {
        id: DEMO_WALLET_1_ID,
        tenant_id: DEMO_TENANT_ID,
        guardian_id: DEMO_GUARDIAN_1_ID,
        currency: 'KES',
        balance_cents: 1250000,
        low_balance_threshold_cents: 500000,
        last_transaction_at: new Date(Date.now() - 30_000).toISOString(),
        created_at: NOW,
        updated_at: new Date(Date.now() - 30_000).toISOString(),
      },
      {
        id: DEMO_WALLET_2_ID,
        tenant_id: DEMO_TENANT_ID,
        guardian_id: DEMO_GUARDIAN_2_ID,
        currency: 'KES',
        balance_cents: 350000,
        low_balance_threshold_cents: 500000,
        last_transaction_at: new Date(Date.now() - 120_000).toISOString(),
        created_at: NOW,
        updated_at: new Date(Date.now() - 120_000).toISOString(),
      },
      {
        id: DEMO_WALLET_3_ID,
        tenant_id: DEMO_TENANT_ID,
        guardian_id: DEMO_GUARDIAN_3_ID,
        currency: 'KES',
        balance_cents: 0,
        low_balance_threshold_cents: 500000,
        last_transaction_at: null,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    wallet_transactions: [
      {
        id: uid('48000001', 2),
        tenant_id: DEMO_TENANT_ID,
        wallet_id: DEMO_WALLET_1_ID,
        guardian_id: DEMO_GUARDIAN_1_ID,
        type: 'CREDIT',
        amount_cents: 250000,
        balance_after_cents: 1250000,
        description: 'Bursary credit applied by campus bursar office',
        reason_code: 'BURSARY',
        related_payment_id: uid('f6000001', 1),
        related_invoice_id: null,
        actor_id: DEMO_STAFF_ID,
        idempotency_key: null,
        created_at: new Date(Date.now() - 30_000).toISOString(),
      },
      {
        id: uid('48000001', 1),
        tenant_id: DEMO_TENANT_ID,
        wallet_id: DEMO_WALLET_1_ID,
        guardian_id: DEMO_GUARDIAN_1_ID,
        type: 'CREDIT',
        amount_cents: 1000000,
        balance_after_cents: 1000000,
        description: 'Opening cash prepayment deposit at Karen Main Campus',
        reason_code: 'CASH_TOPUP',
        related_payment_id: null,
        related_invoice_id: null,
        actor_id: DEMO_STAFF_ID,
        idempotency_key: null,
        created_at: new Date(Date.now() - 86_400_000).toISOString(),
      },
      {
        id: uid('48000001', 3),
        tenant_id: DEMO_TENANT_ID,
        wallet_id: DEMO_WALLET_2_ID,
        guardian_id: DEMO_GUARDIAN_2_ID,
        type: 'CREDIT',
        amount_cents: 350000,
        balance_after_cents: 350000,
        description: 'M-Pesa top-up receipt for tuition reserve',
        reason_code: 'CASH_TOPUP',
        related_payment_id: null,
        related_invoice_id: null,
        actor_id: DEMO_STAFF_ID,
        idempotency_key: null,
        created_at: new Date(Date.now() - 120_000).toISOString(),
      },
    ],
    wallet_idempotency_keys: [],
    school_calendar_events: [
      {
        id: uid('93000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: null,
        academic_year_id: DEMO_YEAR_ID,
        academic_term_id: DEMO_TERM_1_ID,
        title: 'End-of-Term 1 Examinations',
        event_type: 'EXAM',
        start_date: '2026-12-02',
        end_date: '2026-12-06',
        is_all_day: true,
        location: 'Main Examination Hall',
        description: 'Summative end-of-term assessments across all streams.',
        created_by: DEMO_ADMIN_ID,
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: uid('93000001', 2),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        academic_year_id: DEMO_YEAR_ID,
        academic_term_id: DEMO_TERM_1_ID,
        title: 'Annual Prize Giving & Cultural Day',
        event_type: 'EVENT',
        start_date: '2026-12-10',
        end_date: '2026-12-10',
        is_all_day: true,
        location: 'Karen Main Auditorium',
        description: 'Academic awards ceremony and parent showcase.',
        created_by: DEMO_ADMIN_ID,
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: uid('93000001', 3),
        tenant_id: DEMO_TENANT_ID,
        branch_id: null,
        academic_year_id: DEMO_YEAR_ID,
        academic_term_id: DEMO_TERM_1_ID,
        title: 'Jamhuri Day Public Holiday',
        event_type: 'HOLIDAY',
        start_date: '2026-12-12',
        end_date: '2026-12-12',
        is_all_day: true,
        location: null,
        description: 'National public holiday — campuses closed.',
        created_by: DEMO_ADMIN_ID,
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: uid('93000001', 4),
        tenant_id: DEMO_TENANT_ID,
        branch_id: null,
        academic_year_id: DEMO_YEAR_ID,
        academic_term_id: DEMO_TERM_1_ID,
        title: 'Term 1 Mid-Term Break',
        event_type: 'MID_TERM_BREAK',
        start_date: '2026-10-16',
        end_date: '2026-10-20',
        is_all_day: true,
        location: null,
        description: 'Five-day mid-term recess for all learners.',
        created_by: DEMO_ADMIN_ID,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    library_settings: [
      {
        tenant_id: DEMO_TENANT_ID,
        is_enabled: false,
        loan_days_student: 14,
        loan_days_staff: 30,
        max_loans_student: 3,
        max_loans_staff: 6,
        max_renewals: 2,
        fine_per_day: 20,
        fine_cap: 500,
        grace_days: 1,
        block_borrowing_at_fine_amount: 200,
        lost_item_fee_mode: 'REPLACEMENT_COST',
        fixed_lost_item_fee: 1000,
        fine_counts_weekends_and_holidays: false,
        skip_closed_calendar_days: true,
        post_fines_to_fees: true,
        allow_self_reservation: true,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    library_shelf_locations: [
      {
        id: uid('94500001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        name: 'Section A, Shelf 04',
        code: 'A-04',
        notes: 'STEM & Secondary Mathematics Wing',
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('94500001', 2),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        name: 'Section B, Shelf 11',
        code: 'B-11',
        notes: 'Literature, Set Books & Readers',
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('94500001', 3),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_2_ID,
        name: 'Section C, Shelf 02',
        code: 'C-02',
        notes: 'Upper Primary Science & Discovery',
        is_active: true,
        created_at: NOW,
      },
    ],
    library_categories: [
      {
        id: uid('94000001', 1),
        tenant_id: DEMO_TENANT_ID,
        name: 'Mathematics & Sciences',
        code: 'SCI',
        description: 'Core STEM textbooks, workbooks, and laboratory manuals.',
        default_loan_days: 14,
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('94000001', 2),
        tenant_id: DEMO_TENANT_ID,
        name: 'Languages & Literature',
        code: 'LIT',
        description: 'Set books, grammar references, and English/Kiswahili readers.',
        default_loan_days: 14,
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('94000001', 3),
        tenant_id: DEMO_TENANT_ID,
        name: 'General Reference',
        code: 'REF',
        description: 'Atlases, dictionaries, and encyclopedia sets.',
        default_loan_days: 7,
        is_active: true,
        created_at: NOW,
      },
    ],
    library_books: [
      {
        id: uid('95000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        title: 'Cambridge IGCSE Mathematics Core & Extended',
        subtitle: '4th Edition Coursebook',
        author: 'Karen Morrison & Nick Hamshaw',
        isbn: '978-1-108-43718-9',
        category_id: uid('94000001', 1),
        publisher: 'Cambridge University Press',
        publication_year: 2023,
        edition: '4th Ed.',
        language: 'English',
        classification: '510 MOR',
        subject_area: 'Mathematics',
        grade_level: 'Year 10',
        shelf_location: 'Section A, Shelf 04',
        shelf_location_id: uid('94500001', 1),
        daily_fine_amount: 25,
        replacement_cost: 2400,
        is_reference_only: false,
        description: 'Comprehensive syllabus coverage with worked examples and exam-style questions.',
        is_active: true,
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: uid('95000001', 2),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        title: 'Things Fall Apart',
        subtitle: 'African Writers Series',
        author: 'Chinua Achebe',
        isbn: '978-0-385-47454-2',
        category_id: uid('94000001', 2),
        publisher: 'Penguin Classics',
        publication_year: 2017,
        edition: 'Anniversary Ed.',
        language: 'English',
        classification: '823.914 ACH',
        subject_area: 'English Language',
        grade_level: 'Year 10',
        shelf_location: 'Section B, Shelf 11',
        shelf_location_id: uid('94500001', 2),
        daily_fine_amount: 20,
        replacement_cost: 950,
        is_reference_only: false,
        description: 'Prescribed literature set text for upper secondary English.',
        is_active: true,
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: uid('95000001', 3),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_2_ID,
        title: 'Longhorn Primary Science Grade 6',
        subtitle: 'CBC Learner Activity Book',
        author: 'M. Kinyanjui & J. Ochieng',
        isbn: '978-9966-64-102-1',
        category_id: uid('94000001', 1),
        publisher: 'Longhorn Publishers',
        publication_year: 2024,
        edition: '2nd Ed.',
        language: 'English',
        classification: '507 KIN',
        subject_area: 'Science',
        grade_level: 'Grade 6',
        shelf_location: 'Section C, Shelf 02',
        shelf_location_id: uid('94500001', 3),
        daily_fine_amount: 15,
        replacement_cost: 850,
        is_reference_only: false,
        description: 'Competency-based investigative activities for upper primary.',
        is_active: true,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    library_copies: [
      {
        id: uid('96000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        book_id: uid('95000001', 1),
        accession_number: 'LIB-MATH-01',
        status: 'AVAILABLE',
        shelf_location_id: uid('94500001', 1),
        condition: 'GOOD',
        price: 2400,
        source: 'PURCHASE',
        acquisition_ref: 'PO-2026-014',
        acquired_date: '2026-01-15',
        condition_note: 'Good',
        created_at: NOW,
      },
      {
        id: uid('96000001', 2),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        book_id: uid('95000001', 1),
        accession_number: 'LIB-MATH-02',
        status: 'ISSUED',
        shelf_location_id: uid('94500001', 1),
        condition: 'GOOD',
        price: 2400,
        source: 'PURCHASE',
        acquisition_ref: 'PO-2026-014',
        acquired_date: '2026-01-15',
        condition_note: 'Good',
        created_at: NOW,
      },
      {
        id: uid('96000001', 3),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        book_id: uid('95000001', 2),
        accession_number: 'LIB-LIT-01',
        status: 'ISSUED',
        shelf_location_id: uid('94500001', 2),
        condition: 'FAIR',
        price: 950,
        source: 'DONATION',
        acquisition_ref: 'DON-ALUMNI-08',
        acquired_date: '2026-02-02',
        condition_note: 'Minor cover wear',
        created_at: NOW,
      },
      {
        id: uid('96000001', 4),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        book_id: uid('95000001', 2),
        accession_number: 'LIB-LIT-02',
        status: 'AVAILABLE',
        shelf_location_id: uid('94500001', 2),
        condition: 'GOOD',
        price: 950,
        source: 'PURCHASE',
        acquisition_ref: 'PO-2026-021',
        acquired_date: '2026-02-02',
        condition_note: 'Good',
        created_at: NOW,
      },
      {
        id: uid('96000001', 5),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_2_ID,
        book_id: uid('95000001', 3),
        accession_number: 'LIB-SCI-01',
        status: 'AVAILABLE',
        shelf_location_id: uid('94500001', 3),
        condition: 'NEW',
        price: 850,
        source: 'GOVERNMENT_ISSUE',
        acquisition_ref: 'MOE-2026-441',
        acquired_date: '2026-03-10',
        condition_note: 'New',
        created_at: NOW,
      },
    ],
    library_loans: [
      {
        id: uid('97000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        book_id: uid('95000001', 1),
        copy_id: uid('96000001', 2),
        borrower_type: 'STUDENT',
        borrower_id: DEMO_STUDENT_1_ID,
        borrower_name: 'Zuri Kamau',
        borrower_identifier: 'DEMO-2026-001',
        issued_date: '2026-11-28',
        due_date: '2026-12-12',
        returned_date: null,
        renewal_count: 0,
        status: 'ISSUED',
        return_condition: null,
        fine_amount: 0,
        fine_paid: true,
        notes: 'Term 1 exam revision copy',
        issued_by: DEMO_ADMIN_ID,
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: uid('97000001', 2),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        book_id: uid('95000001', 2),
        copy_id: uid('96000001', 3),
        borrower_type: 'STUDENT',
        borrower_id: DEMO_STUDENT_2_ID,
        borrower_name: 'Liam Mwangi',
        borrower_identifier: 'DEMO-2026-002',
        issued_date: '2026-11-10',
        due_date: '2026-11-24',
        returned_date: null,
        renewal_count: 0,
        status: 'OVERDUE',
        return_condition: null,
        fine_amount: 0,
        fine_paid: false,
        fine_payment_order_id: null,
        notes: 'Literature essay reading',
        issued_by: DEMO_ADMIN_ID,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    library_members: [
      {
        id: uid('97500001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        member_type: 'STUDENT',
        student_id: DEMO_STUDENT_1_ID,
        staff_id: null,
        full_name: 'Zuri Kamau',
        identifier: 'DEMO-2026-001',
        card_no: 'LIB-CARD-0001',
        status: 'ACTIVE',
        joined_at: '2026-01-10',
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: uid('97500001', 2),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        member_type: 'STUDENT',
        student_id: DEMO_STUDENT_2_ID,
        staff_id: null,
        full_name: 'Liam Mwangi',
        identifier: 'DEMO-2026-002',
        card_no: 'LIB-CARD-0002',
        status: 'ACTIVE',
        joined_at: '2026-01-10',
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: uid('97500001', 3),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_2_ID,
        member_type: 'STUDENT',
        student_id: DEMO_STUDENT_3_ID,
        staff_id: null,
        full_name: 'Amani Ochieng',
        identifier: 'DEMO-2026-003',
        card_no: 'LIB-CARD-0003',
        status: 'ACTIVE',
        joined_at: '2026-01-10',
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: uid('97500001', 4),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        member_type: 'TEACHER',
        student_id: null,
        staff_id: DEMO_TEACHER_1_ID,
        full_name: 'Samuel Kariuki',
        identifier: 'samuel.kariuki@darasa360.edu',
        card_no: 'LIB-STAFF-0001',
        status: 'ACTIVE',
        joined_at: '2026-01-05',
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    library_reservations: [
      {
        id: uid('98000001', 1),
        tenant_id: DEMO_TENANT_ID,
        book_id: uid('95000001', 2),
        member_id: DEMO_STUDENT_3_ID,
        member_name: 'Amani Ochieng',
        member_identifier: 'DEMO-2026-003',
        member_type: 'STUDENT',
        requested_at: '2026-12-01',
        status: 'WAITING',
        ready_at: null,
        hold_expires_at: null,
        copy_id: null,
        notes: 'Needed for Term 1 literature seminar',
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    library_fines: [
      {
        id: uid('98500001', 1),
        tenant_id: DEMO_TENANT_ID,
        member_id: DEMO_STUDENT_2_ID,
        member_name: 'Liam Mwangi',
        member_identifier: 'DEMO-2026-002',
        loan_id: uid('97000001', 2),
        type: 'OVERDUE',
        amount: 200,
        accrued_days: 10,
        status: 'PENDING',
        waived_by: null,
        waiver_reason: null,
        fee_invoice_line_id: null,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    library_stocktakes: [
      {
        id: uid('99000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        title: 'Term 1 Opening Shelf Audit — Section A',
        date: '2026-11-02',
        status: 'COUNTED',
        shelf_location_id: uid('94500001', 1),
        counted_by: 'Amara Wanjiku',
        approved_by: null,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    library_stocktake_lines: [
      {
        id: uid('99100001', 1),
        stocktake_id: uid('99000001', 1),
        copy_id: uid('96000001', 1),
        expected_status: 'AVAILABLE',
        found_status: 'FOUND',
        notes: 'Verified on Shelf A-04',
      },
      {
        id: uid('99100001', 2),
        stocktake_id: uid('99000001', 1),
        copy_id: uid('96000001', 2),
        expected_status: 'ISSUED',
        found_status: 'FOUND',
        notes: 'On active loan to Zuri Kamau',
      },
    ],
    library_class_sets: [
      {
        id: uid('99500001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        book_id: uid('95000001', 1),
        grade_level_id: DEMO_GRADE_1_ID,
        grade_level_name: 'Year 10',
        classroom_id: DEMO_CLASS_1_ID,
        classroom_name: 'Year 10 East',
        term_id: DEMO_TERM_1_ID,
        term_name: 'Term 1 2026',
        issued_to_staff_id: DEMO_TEACHER_1_ID,
        issued_to_staff_name: 'Samuel Kariuki',
        quantity_issued: 35,
        quantity_returned: 0,
        quantity_lost: 0,
        issued_at: '2026-11-05',
        returned_at: null,
        status: 'ACTIVE',
        notes: 'Core textbook allocation for Year 10 East',
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    stripe_connected_accounts: [
      {
        tenant_id: DEMO_TENANT_ID,
        stripe_account_id: 'acct_mock_acacia_01',
        onboarding_status: 'ACTIVE',
        transfers_capability_status: 'active',
        requirements_status: 'none',
        payouts_enabled: true,
        details_submitted: true,
        platform_fee_bps: 150,
        default_currency: 'KES',
        country: 'US',
        last_synced_at: NOW,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    tenant_subscriptions: [
      {
        id: uid('f9000001', 1),
        tenant_id: DEMO_TENANT_ID,
        tier: 'MULTI_BRANCH_GROWTH',
        billing_interval: 'month',
        status: 'ACTIVE',
        stripe_customer_account_id: 'acct_mock_acacia_01',
        stripe_subscription_id: 'sub_mock_acacia_01',
        stripe_price_id: 'price_mock_growth_month',
        current_period_start: NOW,
        current_period_end: new Date(Date.now() + 26 * 86_400_000).toISOString(),
        cancel_at_period_end: false,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    stripe_payment_orders: [],
    jenga_merchant_configs: [
      {
        tenant_id: DEMO_TENANT_ID,
        account_number: '0170194290581',
        account_name: 'Acacia Ridge Academy',
        country_code: 'KE',
        default_telco: 'Safaricom',
        is_enabled: true,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    jenga_payment_requests: [],
    jenga_pesalink_transfers: [],
    jenga_reconciliation_runs: [],
    jenga_reconciliation_items: [],
    daraja_merchant_configs: [
      {
        tenant_id: DEMO_TENANT_ID,
        shortcode: '174379',
        shortcode_type: 'PAYBILL',
        account_name: 'Acacia Ridge Academy',
        c2b_hakikisha_enabled: true,
        b2c_hakikisha_enabled: true,
        c2b_response_type: 'Completed',
        c2b_registered_at: NOW,
        is_enabled: true,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    daraja_stk_requests: [],
    daraja_c2b_transactions: [],
    daraja_b2c_payouts: [],
    daraja_transaction_ops: [],
    brilio_sms_configs: [
      {
        id: uid('97000001', 1),
        tenant_id: DEMO_TENANT_ID,
        sender_id: 'ACACIA',
        default_sms_type: 'transactional',
        saved_contact_groups: [
          {
            id: 'grp_parents_all',
            name: 'Acacia All Parents',
            description: 'Synced Brilio dashboard group for general school notices',
          },
          {
            id: 'grp_pta_board',
            name: 'PTA Committee',
            description: 'Executive PTA representatives across campuses',
          },
        ],
        is_enabled: true,
        created_at: NOW,
        updated_at: NOW,
      },
    ],
    brilio_sms_campaigns: [],
    brilio_sms_recipients: [],
    sms_credit_accounts: [
      {
        tenant_id: DEMO_TENANT_ID,
        free_total: 0,
        free_used: 0,
        bought_remaining: 150,
        price_per_sms_kes: 1,
        updated_at: '2026-12-03T22:18:00.000Z',
      },
    ],
    sms_credit_movements: [
      {
        id: uid('97300001', 1),
        tenant_id: DEMO_TENANT_ID,
        type: 'GRANT',
        title: 'Grant',
        reason: 'signup_bonus',
        delta: 150,
        balance_after: 150,
        amount_kes: null,
        phone_number: null,
        reference: null,
        created_at: '2026-12-03T22:18:00.000Z',
      },
    ],
    timetable_settings: [
      {
        tenant_id: DEMO_TENANT_ID,
        days_of_week: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
        default_periods_per_day: 6,
        allow_double_periods: true,
        max_consecutive_lessons_per_teacher: 3,
        max_lessons_per_teacher_per_day: 6,
        require_lab_for_practical: true,
        updated_at: NOW,
      },
    ],
    timetable_periods: [
      {
        id: uid('98000001', 1),
        tenant_id: DEMO_TENANT_ID,
        name: 'Period 1',
        start_time: '08:00',
        end_time: '08:40',
        type: 'LESSON',
        sort_order: 1,
        day_of_week: null,
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('98000001', 2),
        tenant_id: DEMO_TENANT_ID,
        name: 'Period 2',
        start_time: '08:40',
        end_time: '09:20',
        type: 'LESSON',
        sort_order: 2,
        day_of_week: null,
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('98000001', 3),
        tenant_id: DEMO_TENANT_ID,
        name: 'Morning Break',
        start_time: '09:20',
        end_time: '09:50',
        type: 'BREAK',
        sort_order: 3,
        day_of_week: null,
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('98000001', 4),
        tenant_id: DEMO_TENANT_ID,
        name: 'Period 3',
        start_time: '09:50',
        end_time: '10:30',
        type: 'LESSON',
        sort_order: 4,
        day_of_week: null,
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('98000001', 5),
        tenant_id: DEMO_TENANT_ID,
        name: 'Period 4',
        start_time: '10:30',
        end_time: '11:10',
        type: 'LESSON',
        sort_order: 5,
        day_of_week: null,
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('98000001', 6),
        tenant_id: DEMO_TENANT_ID,
        name: 'Lunch Break',
        start_time: '12:30',
        end_time: '13:30',
        type: 'LUNCH',
        sort_order: 6,
        day_of_week: null,
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('98000001', 7),
        tenant_id: DEMO_TENANT_ID,
        name: 'Period 5',
        start_time: '13:30',
        end_time: '14:10',
        type: 'LESSON',
        sort_order: 7,
        day_of_week: null,
        is_active: true,
        created_at: NOW,
      },
    ],
    timetable_rooms: [
      {
        id: uid('99000001', 1),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        name: 'Room A1 (Acacia)',
        code: 'RM-A1',
        type: 'CLASSROOM',
        capacity: 32,
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('99000001', 2),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_1_ID,
        name: 'Biology & Chemistry Lab',
        code: 'LAB-1',
        type: 'LAB',
        capacity: 28,
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('99000001', 3),
        tenant_id: DEMO_TENANT_ID,
        branch_id: DEMO_BRANCH_2_ID,
        name: 'ICT Innovation Suite',
        code: 'ICT-1',
        type: 'ICT',
        capacity: 30,
        is_active: true,
        created_at: NOW,
      },
    ],
    timetable_versions: [
      {
        id: uid('9a000001', 1),
        tenant_id: DEMO_TENANT_ID,
        term_id: DEMO_TERM_1_ID,
        name: 'Term 1 Master v1',
        status: 'PUBLISHED',
        published_at: NOW,
        created_by: DEMO_ADMIN_ID,
        created_at: NOW,
      },
      {
        id: uid('9a000001', 2),
        tenant_id: DEMO_TENANT_ID,
        term_id: DEMO_TERM_1_ID,
        name: 'Term 1 Revision Draft',
        status: 'DRAFT',
        published_at: null,
        created_by: DEMO_ADMIN_ID,
        created_at: NOW,
      },
    ],
    subject_allocations: [
      {
        id: uid('9b000001', 1),
        tenant_id: DEMO_TENANT_ID,
        term_id: DEMO_TERM_1_ID,
        stream_id: DEMO_CLASS_1_ID,
        subject_id: uid('54000001', 1),
        teacher_id: DEMO_TEACHER_1_ID,
        lessons_per_week: 5,
        requires_double: false,
        preferred_room_type: 'CLASSROOM',
        created_at: NOW,
      },
      {
        id: uid('9b000001', 2),
        tenant_id: DEMO_TENANT_ID,
        term_id: DEMO_TERM_1_ID,
        stream_id: DEMO_CLASS_1_ID,
        subject_id: uid('54000001', 2),
        teacher_id: DEMO_TEACHER_2_ID,
        lessons_per_week: 4,
        requires_double: false,
        preferred_room_type: 'CLASSROOM',
        created_at: NOW,
      },
      {
        id: uid('9b000001', 3),
        tenant_id: DEMO_TENANT_ID,
        term_id: DEMO_TERM_1_ID,
        stream_id: DEMO_CLASS_1_ID,
        subject_id: uid('54000001', 3),
        teacher_id: DEMO_TEACHER_1_ID,
        lessons_per_week: 2,
        requires_double: true,
        preferred_room_type: 'LAB',
        created_at: NOW,
      },
    ],
    timetable_entries: [
      {
        id: uid('9c000001', 1),
        tenant_id: DEMO_TENANT_ID,
        version_id: uid('9a000001', 1),
        day_of_week: 'MONDAY',
        period_id: uid('98000001', 1),
        stream_id: DEMO_CLASS_1_ID,
        subject_id: uid('54000001', 1),
        teacher_id: DEMO_TEACHER_1_ID,
        room_id: uid('99000001', 1),
        is_double: false,
        double_group_id: null,
        locked_by_admin: true,
        notes: null,
        created_at: NOW,
      },
      {
        id: uid('9c000001', 2),
        tenant_id: DEMO_TENANT_ID,
        version_id: uid('9a000001', 1),
        day_of_week: 'MONDAY',
        period_id: uid('98000001', 2),
        stream_id: DEMO_CLASS_1_ID,
        subject_id: uid('54000001', 2),
        teacher_id: DEMO_TEACHER_2_ID,
        room_id: uid('99000001', 1),
        is_double: false,
        double_group_id: null,
        locked_by_admin: false,
        notes: null,
        created_at: NOW,
      },
      {
        id: uid('9c000001', 3),
        tenant_id: DEMO_TENANT_ID,
        version_id: uid('9a000001', 1),
        day_of_week: 'TUESDAY',
        period_id: uid('98000001', 4),
        stream_id: DEMO_CLASS_1_ID,
        subject_id: uid('54000001', 3),
        teacher_id: DEMO_TEACHER_1_ID,
        room_id: uid('99000001', 2),
        is_double: true,
        double_group_id: uid('9d000001', 1),
        locked_by_admin: false,
        notes: 'Lab coat required',
        created_at: NOW,
      },
      {
        id: uid('9c000001', 4),
        tenant_id: DEMO_TENANT_ID,
        version_id: uid('9a000001', 1),
        day_of_week: 'TUESDAY',
        period_id: uid('98000001', 5),
        stream_id: DEMO_CLASS_1_ID,
        subject_id: uid('54000001', 3),
        teacher_id: DEMO_TEACHER_1_ID,
        room_id: uid('99000001', 2),
        is_double: true,
        double_group_id: uid('9d000001', 1),
        locked_by_admin: false,
        notes: 'Lab coat required',
        created_at: NOW,
      },
      {
        id: uid('9c000001', 5),
        tenant_id: DEMO_TENANT_ID,
        version_id: uid('9a000001', 2),
        day_of_week: 'MONDAY',
        period_id: uid('98000001', 1),
        stream_id: DEMO_CLASS_1_ID,
        subject_id: uid('54000001', 1),
        teacher_id: DEMO_TEACHER_1_ID,
        room_id: uid('99000001', 1),
        is_double: false,
        double_group_id: null,
        locked_by_admin: true,
        notes: null,
        created_at: NOW,
      },
    ],
    teacher_availabilities: [
      {
        id: uid('9e000001', 1),
        tenant_id: DEMO_TENANT_ID,
        teacher_id: DEMO_TEACHER_1_ID,
        term_id: DEMO_TERM_1_ID,
        day_of_week: 'FRIDAY',
        period_id: uid('98000001', 7),
        availability: 'PREFERRED_OFF',
        reason: 'STEM Club coordination',
        approval_status: 'PENDING',
        reviewed_by: null,
        reviewed_at: null,
        created_at: NOW,
      },
    ],
    timetable_substitutions: [],
    timetable_change_logs: [
      {
        id: uid('9f000001', 1),
        tenant_id: DEMO_TENANT_ID,
        version_id: uid('9a000001', 1),
        action: 'VERSION_PUBLISHED',
        reason: 'Term 1 timetable approved by Academic Office',
        changed_by: DEMO_ADMIN_ID,
        changed_at: NOW,
      },
    ],
  };
}

export function createLocalDataClient(): LocalDataClient {
  const storedState = loadStoredState();
  const db = storedState?.db ?? createInitialDb();
  if (!Array.isArray(db.school_position_assignments)) {
    db.school_position_assignments = createInitialSchoolPositionAssignments();
  }
  let activeTenantId: string | null = storedState?.activeTenantId ?? DEMO_TENANT_ID;
  if (storedState?.sequence) seq = Math.max(seq, storedState.sequence);
  let invoiceCounter = 4;

  const listeners = new Set<AuthListener>();

  function buildSession(userId: string, email: string): LocalSession {
    const user: LocalUser = {
      id: userId,
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: NOW,
      email,
    };
    return {
      access_token: 'mock-access-token',
      refresh_token: 'mock-refresh-token',
      expires_in: 3600,
      token_type: 'bearer',
      user,
    };
  }

  function loadStoredState(): {
    db: Record<string, Row[]>;
    activeTenantId: string | null;
    sequence: number;
  } | null {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(STORAGE_DB_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !('db' in parsed) ||
      !('sequence' in parsed) ||
      typeof parsed.sequence !== 'number' ||
      !parsed.db ||
      typeof parsed.db !== 'object'
    ) {
      throw new Error('Saved demo data is invalid. Clear Darasa360 local data to reset the demo.');
    }
    return parsed as {
      db: Record<string, Row[]>;
      activeTenantId: string | null;
      sequence: number;
    };
  }

  function persistDb() {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      STORAGE_DB_KEY,
      JSON.stringify({ db, activeTenantId, sequence: seq })
    );
  }

  function loadStoredSession(): LocalSession | null {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(STORAGE_SESSION_KEY);
    return raw ? (JSON.parse(raw) as LocalSession) : null;
  }

  let currentSession: LocalSession | null = loadStoredSession();

  function persistSession(next: LocalSession | null, event: string) {
    currentSession = next;
    if (typeof window !== 'undefined') {
      if (next) {
        window.localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(next));
      } else {
        window.localStorage.removeItem(STORAGE_SESSION_KEY);
      }
    }
    listeners.forEach((cb) => cb(event, next));
  }

  function tableRows(name: string): Row[] {
    if (!db[name]) db[name] = [];
    return db[name];
  }

  function inferInstitutionalDomain(email: string | null | undefined): string | null {
    const clean = (email ?? '').trim().toLowerCase();
    const parts = clean.split('@');
    if (parts.length !== 2 || !parts[1]) return null;
    const generic = new Set(['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com']);
    return generic.has(parts[1]) ? null : parts[1];
  }

  function syncApprovedApprovalsToMockDb(): void {
    const approvals = listSchoolApprovals();
    const invites = listRegistrationInvites();
    const inviteById = new Map(invites.map((inv) => [inv.id, inv]));

    const tenants = tableRows('tenants');
    const branches = tableRows('branches');
    const roles = tableRows('roles');
    const profiles = tableRows('profiles');
    const subscriptions = tableRows('tenant_subscriptions');

    for (const approval of approvals) {
      const linkedInvite = approval.invite_id ? inviteById.get(approval.invite_id) : undefined;
      const inviteAccepted = !linkedInvite || Boolean(linkedInvite.usedAt);
      const normStatus = normalizeApprovalStatus(approval.status);
      const isApproved = isApprovedOrActiveStatus(approval.status) && inviteAccepted;

      const existingIdx = tenants.findIndex(
        (t) => t.id === approval.tenant_id || (approval.school_slug && t.slug === approval.school_slug)
      );

      if (!isApproved) {
        if (existingIdx >= 0 && normStatus === 'SUSPENDED') {
          const existingTenant = tenants[existingIdx];
          const existingSettings = ((existingTenant.settings ?? {}) as Row);
          if (existingSettings.lastSyncedApprovalStatus !== normStatus) {
            existingTenant.status = 'SUSPENDED';
            existingSettings.approvalStatus = approval.status;
            existingSettings.lastSyncedApprovalStatus = normStatus;
            existingTenant.settings = existingSettings;
            existingTenant.updated_at = NOW;
          }
        }
        continue;
      }

      const tenantId = existingIdx >= 0 ? String(tenants[existingIdx].id) : approval.tenant_id;
      const domain =
        inferInstitutionalDomain(approval.school_email) ??
        inferInstitutionalDomain(approval.admin_email);
      const trialStart =
        approval.trial_starts_at ?? approval.provisioned_at ?? approval.decided_at ?? NOW;
      const trialEnd =
        approval.trial_ends_at ??
        new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

      if (existingIdx < 0) {
        const onboardedAt =
          approval.provisioned_at ?? approval.decided_at ?? approval.submitted_at ?? NOW;
        const ownershipType = approval.ownership_type ?? 'private';
        tenants.push({
          id: tenantId,
          name: approval.school_name,
          slug: approval.school_slug,
          domain,
          status: 'ACTIVE',
          school_type: approval.school_type,
          settings: {
            academic_currency: 'KES',
            ownershipType,
            ownerships: [
              {
                id: 'own-1',
                isPrimary: true,
                ownershipType,
                schoolAdminName: approval.admin_name,
                schoolAdminEmail: approval.admin_email,
                schoolAdminMobile: approval.official_phone,
                alternativeMobile: '',
              },
            ],
            approvalId: approval.id,
            approvalStatus: approval.status,
            lastSyncedApprovalStatus: normStatus,
            schoolCode: approval.school_code,
            moeNumber: approval.moe_registration_no ?? '',
            county: approval.county,
            physicalAddress: approval.physical_address ?? '',
            onboarded_at: onboardedAt,
            trial_starts_at: trialStart,
            trial_ends_at: trialEnd,
          },
          created_at: onboardedAt,
          updated_at: approval.updated_at ?? NOW,
        });
      } else {
        const existingTenant = tenants[existingIdx];
        const existingSettings = ((existingTenant.settings ?? {}) as Row);
        if (
          existingSettings.approvalId &&
          existingSettings.lastSyncedApprovalStatus !== normStatus
        ) {
          existingTenant.status = 'ACTIVE';
          existingSettings.approvalStatus = approval.status;
          existingSettings.lastSyncedApprovalStatus = normStatus;
          existingSettings.trial_starts_at = trialStart;
          existingSettings.trial_ends_at = trialEnd;
          if (!existingSettings.ownershipType && approval.ownership_type) {
            existingSettings.ownershipType = approval.ownership_type;
          }
          existingTenant.settings = existingSettings;
          existingTenant.updated_at = NOW;
        }
      }

      if (!roles.some((r) => r.tenant_id === tenantId)) {
        roles.push({
          id: nextId('40000001'),
          tenant_id: tenantId,
          name: 'School Administrator',
          scope_level: 'TENANT',
          permissions: [
            'dashboard',
            'organization',
            'users',
            'roles',
            'curricula',
            'grade_levels',
            'calendar',
            'classrooms',
            'students',
            'enrollments',
            'cocurricular',
            'library',
            'timetable',
            'invoices',
            'finance',
            'communications',
            'boarding',
            'audit',
          ],
          is_system: true,
          created_at: NOW,
        });
      }

      if (!branches.some((b) => b.tenant_id === tenantId)) {
        const totalBranches = Math.max(1, approval.branch_count || 1);
        const codeBase = (approval.school_code || 'SCH').replace(/[^A-Z0-9]/gi, '').slice(0, 6).toUpperCase();
        for (let idx = 0; idx < totalBranches; idx += 1) {
          branches.push({
            id: nextId('20000001'),
            tenant_id: tenantId,
            name: idx === 0 ? `${approval.school_name} Main Campus` : `${approval.school_name} Campus ${idx + 1}`,
            code: `BR-${codeBase}-${String(idx + 1).padStart(2, '0')}`,
            timezone: 'Africa/Nairobi',
            currency: 'KES',
            address: {
              county: approval.county,
              city: approval.county,
              line1: approval.physical_address || approval.county,
            },
            is_active: true,
            created_at: NOW,
            updated_at: NOW,
          });
        }
      }

      if (!profiles.some((p) => p.tenant_id === tenantId && p.role === 'admin')) {
        const nameParts = approval.admin_name.trim().split(/\s+/);
        const firstName = nameParts[0] || 'School';
        const lastName = nameParts.slice(1).join(' ') || 'Administrator';
        profiles.push({
          id: nextId('30000001'),
          tenant_id: tenantId,
          email: approval.admin_email,
          first_name: firstName,
          last_name: lastName,
          role: 'admin',
          is_platform_admin: false,
          is_active: true,
          last_login_at: null,
          created_at: NOW,
          updated_at: NOW,
        });
      }

      const subIdx = subscriptions.findIndex((s) => s.tenant_id === tenantId);
      const desiredSubStatus =
        normStatus === 'ACTIVE' && approval.requested_status === 'ACTIVE' ? 'ACTIVE' : 'TRIALING';
      const tier =
        approval.school_type === 'MULTI_BRANCH' ? 'MULTI_BRANCH_GROWTH' : 'CAMPUS_CORE';

      if (subIdx < 0) {
        subscriptions.push({
          id: nextId('f9000001'),
          tenant_id: tenantId,
          tier,
          billing_interval: 'month',
          status: desiredSubStatus,
          stripe_customer_account_id: null,
          stripe_subscription_id: null,
          stripe_price_id: null,
          current_period_start: trialStart,
          current_period_end: trialEnd,
          cancel_at_period_end: false,
          created_at: NOW,
          updated_at: NOW,
        });
      } else if (
        desiredSubStatus === 'ACTIVE' &&
        subscriptions[subIdx].status === 'TRIALING' &&
        approval.requested_status === 'ACTIVE'
      ) {
        subscriptions[subIdx].status = 'ACTIVE';
        subscriptions[subIdx].updated_at = NOW;
      }
    }
  }

  syncApprovedApprovalsToMockDb();

  function postMockFeeInvoiceJournal(inv: Row) {
    if (inv.status !== 'ISSUED') return;
    const totalAmount = Number(inv.total_amount ?? 0);
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) return;

    const tenantId = String(inv.tenant_id ?? activeTenantId ?? DEMO_TENANT_ID);
    const existing = tableRows('journal_entries').find(
      (entry) =>
        entry.tenant_id === tenantId &&
        entry.source_type === 'FEE_INVOICE' &&
        entry.source_id === inv.id
    );
    if (existing) return;

    const mappings = tableRows('finance_account_mappings').filter((m) => m.tenant_id === tenantId);
    const receivableAccId = String(
      mappings.find((m) => m.mapping_key === 'FEE_RECEIVABLE')?.account_id ?? uid('f2000001', 5)
    );
    const incomeAccId = String(
      mappings.find((m) => m.mapping_key === 'FEE_INCOME')?.account_id ?? uid('f2000001', 7)
    );
    const todayIso = new Date().toISOString().slice(0, 10);
    const openPeriods = tableRows('fiscal_periods').filter(
      (p) => p.tenant_id === tenantId && p.status === 'OPEN'
    );
    const targetPeriod =
      openPeriods.find(
        (p) => todayIso >= String(p.start_date ?? '') && todayIso <= String(p.end_date ?? '')
      ) ?? openPeriods[0];

    const journalId = nextId('f4000001');
    const entryCount = tableRows('journal_entries').length + 1;
    const nowIso = new Date().toISOString();

    tableRows('journal_entries').unshift({
      id: journalId,
      tenant_id: tenantId,
      branch_id: inv.branch_id ?? DEMO_BRANCH_1_ID,
      entry_no: `JRN-${String(entryCount).padStart(8, '0')}`,
      entry_date: todayIso,
      period_id: targetPeriod?.id ?? uid('f1000001', 1),
      source_type: 'FEE_INVOICE',
      source_id: inv.id,
      description: `Fee invoice ${String(inv.invoice_number ?? '')} issued`,
      status: 'POSTED',
      reversed_by_entry_id: null,
      created_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
      approved_by: null,
      posted_at: nowIso,
    });

    tableRows('journal_lines').push(
      {
        id: nextId('f5000001'),
        tenant_id: tenantId,
        entry_id: journalId,
        account_id: receivableAccId,
        cost_centre_id: null,
        debit: totalAmount,
        credit: 0,
        memo: 'Student fees receivable',
        created_at: nowIso,
      },
      {
        id: nextId('f5000001'),
        tenant_id: tenantId,
        entry_id: journalId,
        account_id: incomeAccId,
        cost_centre_id: null,
        debit: 0,
        credit: totalAmount,
        memo: 'Fees income',
        created_at: nowIso,
      }
    );
  }

  function postMockLibraryFineAdjustmentJournal(inv: Row, fine: Row) {
    if (inv.status === 'DRAFT' || inv.status === 'VOID') return;
    const fineAmount = Math.round(Number(fine.amount ?? 0) * 100) / 100;
    if (!Number.isFinite(fineAmount) || fineAmount <= 0) return;

    const tenantId = String(inv.tenant_id ?? activeTenantId ?? DEMO_TENANT_ID);
    const existing = tableRows('journal_entries').find(
      (entry) =>
        entry.tenant_id === tenantId &&
        entry.source_type === 'ADJUSTMENT' &&
        entry.source_id === fine.id &&
        entry.status === 'POSTED'
    );
    if (existing) return;

    const mappings = tableRows('finance_account_mappings').filter((m) => m.tenant_id === tenantId);
    const receivableAccId = String(
      mappings.find((m) => m.mapping_key === 'FEE_RECEIVABLE')?.account_id ?? uid('f2000001', 5)
    );
    const incomeAccId = String(
      mappings.find((m) => m.mapping_key === 'FEE_INCOME')?.account_id ?? uid('f2000001', 7)
    );
    const todayIso = new Date().toISOString().slice(0, 10);
    const openPeriods = tableRows('fiscal_periods').filter(
      (p) => p.tenant_id === tenantId && p.status === 'OPEN'
    );
    const targetPeriod =
      openPeriods.find(
        (p) => todayIso >= String(p.start_date ?? '') && todayIso <= String(p.end_date ?? '')
      ) ?? openPeriods[0];

    const journalId = nextId('f4000001');
    const entryCount = tableRows('journal_entries').length + 1;
    const nowIso = new Date().toISOString();

    tableRows('journal_entries').unshift({
      id: journalId,
      tenant_id: tenantId,
      branch_id: inv.branch_id ?? DEMO_BRANCH_1_ID,
      entry_no: `JRN-${String(entryCount).padStart(8, '0')}`,
      entry_date: todayIso,
      period_id: targetPeriod?.id ?? uid('f1000001', 1),
      source_type: 'ADJUSTMENT',
      source_id: fine.id,
      description: `Library fine (${String(fine.type ?? 'OVERDUE')}) added to invoice ${String(inv.invoice_number ?? '')}`,
      status: 'POSTED',
      reversed_by_entry_id: null,
      created_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
      approved_by: null,
      posted_at: nowIso,
    });

    tableRows('journal_lines').push(
      {
        id: nextId('f5000001'),
        tenant_id: tenantId,
        entry_id: journalId,
        account_id: receivableAccId,
        cost_centre_id: null,
        debit: fineAmount,
        credit: 0,
        memo: 'Student fees receivable (library fine)',
        created_at: nowIso,
      },
      {
        id: nextId('f5000001'),
        tenant_id: tenantId,
        entry_id: journalId,
        account_id: incomeAccId,
        cost_centre_id: null,
        debit: 0,
        credit: fineAmount,
        memo: 'Fees income (library fine)',
        created_at: nowIso,
      }
    );
  }

  function reverseMockJournalEntry(original: Row, description: string, nowIso: string) {
    if (original.status === 'REVERSED' || original.reversed_by_entry_id) return;
    const origLines = tableRows('journal_lines').filter((l) => l.entry_id === original.id);
    if (origLines.length === 0) return;

    const tenantId = String(original.tenant_id ?? activeTenantId ?? DEMO_TENANT_ID);
    const revId = nextId('f4000001');
    const entryCount = tableRows('journal_entries').length + 1;
    tableRows('journal_entries').unshift({
      id: revId,
      tenant_id: tenantId,
      branch_id: original.branch_id ?? DEMO_BRANCH_1_ID,
      entry_no: `JRN-${String(entryCount).padStart(8, '0')}`,
      entry_date: nowIso.slice(0, 10),
      period_id: original.period_id,
      source_type: 'ADJUSTMENT',
      source_id: original.id,
      description,
      status: 'POSTED',
      reversed_by_entry_id: null,
      created_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
      approved_by: null,
      posted_at: nowIso,
    });
    original.status = 'REVERSED';
    original.reversed_by_entry_id = revId;
    for (const line of origLines) {
      tableRows('journal_lines').push({
        id: nextId('f5000001'),
        tenant_id: tenantId,
        entry_id: revId,
        account_id: line.account_id,
        cost_centre_id: line.cost_centre_id ?? null,
        debit: Number(line.credit ?? 0),
        credit: Number(line.debit ?? 0),
        memo: `Reversal: ${String(line.memo ?? '')}`,
        created_at: nowIso,
      });
    }
  }

  function reverseMockFeeInvoiceJournal(inv: Row) {
    const tenantId = String(inv.tenant_id ?? activeTenantId ?? DEMO_TENANT_ID);
    const nowIso = new Date().toISOString();
    const original = tableRows('journal_entries').find(
      (entry) =>
        entry.tenant_id === tenantId &&
        entry.source_type === 'FEE_INVOICE' &&
        entry.source_id === inv.id &&
        !entry.reversed_by_entry_id
    );
    if (original) {
      reverseMockJournalEntry(
        original,
        `Void reversal for invoice ${String(inv.invoice_number ?? '')}`,
        nowIso
      );
    }

    const linkedFineIds = new Set(
      tableRows('library_fines')
        .filter((f) => f.tenant_id === tenantId && f.fee_invoice_line_id === inv.id)
        .map((f) => String(f.id))
    );
    if (linkedFineIds.size > 0) {
      for (const entry of tableRows('journal_entries')) {
        if (
          entry.tenant_id === tenantId &&
          entry.source_type === 'ADJUSTMENT' &&
          linkedFineIds.has(String(entry.source_id ?? '')) &&
          entry.status === 'POSTED' &&
          !entry.reversed_by_entry_id
        ) {
          reverseMockJournalEntry(
            entry,
            `Void library fine adjustment on invoice ${String(inv.invoice_number ?? '')}`,
            nowIso
          );
        }
      }
      for (const fine of tableRows('library_fines')) {
        if (
          fine.tenant_id === tenantId &&
          fine.fee_invoice_line_id === inv.id &&
          fine.status === 'INVOICED'
        ) {
          fine.status = 'PENDING';
          fine.fee_invoice_line_id = null;
          fine.updated_at = nowIso;
        }
      }
    }
  }

  function syncLibraryFinesForInvoice(inv: Row, nowIso: string) {
    if (inv.status !== 'PAID') return;
    for (const fine of tableRows('library_fines')) {
      if (fine.fee_invoice_line_id === inv.id && fine.status !== 'PAID') {
        fine.status = 'PAID';
        fine.updated_at = nowIso;
        if (fine.loan_id) {
          const loan = tableRows('library_loans').find((l) => l.id === fine.loan_id);
          if (loan) {
            loan.fine_paid = true;
            loan.updated_at = nowIso;
          }
        }
      }
    }
  }

  function settleInvoiceLinkedToFine(
    fine: Row,
    method: 'STRIPE' | 'MPESA',
    settlementAccId: string,
    reference: string,
    paymentId: string,
    nowIso: string
  ) {
    if (!fine.fee_invoice_line_id) return;
    const inv = tableRows('invoices').find((i) => i.id === fine.fee_invoice_line_id);
    if (!inv || inv.status === 'PAID' || inv.status === 'VOID') return;
    const remaining = Math.max(0, Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0));
    if (remaining <= 0) {
      inv.status = 'PAID';
      return;
    }
    inv.paid_amount = Number(inv.total_amount ?? 0);
    inv.status = 'PAID';
    const tenantId = String(inv.tenant_id ?? activeTenantId ?? DEMO_TENANT_ID);
    const journalId = nextId('f4000001');
    const entryCount = tableRows('journal_entries').length + 1;
    tableRows('journal_entries').unshift({
      id: journalId,
      tenant_id: tenantId,
      branch_id: inv.branch_id ?? DEMO_BRANCH_1_ID,
      entry_no: `JRN-${String(entryCount).padStart(8, '0')}`,
      entry_date: nowIso.slice(0, 10),
      period_id: uid('f1000001', 1),
      source_type: 'FEE_PAYMENT',
      source_id: paymentId,
      description: `Library fine settlement for invoice ${String(inv.invoice_number ?? '')}`,
      status: 'POSTED',
      reversed_by_entry_id: null,
      created_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
      approved_by: null,
      posted_at: nowIso,
    });
    tableRows('journal_lines').push(
      {
        id: nextId('f5000001'),
        tenant_id: tenantId,
        entry_id: journalId,
        account_id: settlementAccId,
        cost_centre_id: null,
        debit: remaining,
        credit: 0,
        memo: 'Library fine fee payment received',
        created_at: nowIso,
      },
      {
        id: nextId('f5000001'),
        tenant_id: tenantId,
        entry_id: journalId,
        account_id: uid('f2000001', 5),
        cost_centre_id: null,
        debit: 0,
        credit: remaining,
        memo: 'Reduce fees receivable',
        created_at: nowIso,
      }
    );
    tableRows('fee_payments').unshift({
      id: paymentId,
      tenant_id: tenantId,
      branch_id: inv.branch_id ?? DEMO_BRANCH_1_ID,
      invoice_id: inv.id,
      amount: remaining,
      method,
      reference,
      paid_at: nowIso,
      received_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
      journal_entry_id: journalId,
      created_at: nowIso,
    });
  }

  function makeQueryBuilder(tableName: string) {
    type Op = 'select' | 'insert' | 'update' | 'upsert' | 'delete';
    let op: Op = 'select';
    let writePayload: Row | Row[] | null = null;
    let onConflictCols: string[] = [];
    const filters: Array<(r: Row) => boolean> = [];
    const filterCols = new Set<string>();
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let maxRows: number | null = null;
    let expectSingle = false;
    let expectMaybeSingle = false;
    let returnSelected = false;

    function execute(): { data: any; error: LocalError | null } {
      if (tableName === 'tenants' || tableName === 'branches' || tableName === 'tenant_subscriptions') {
        syncApprovedApprovalsToMockDb();
      }
      const rows = tableRows(tableName);

      if (op === 'insert' && writePayload) {
        const items = (Array.isArray(writePayload) ? writePayload : [writePayload]).map((item) => ({
          id: nextId(tableName.slice(0, 4)),
          created_at: NOW,
          updated_at: NOW,
          ...item,
        }));
        rows.push(...items);
        if (tableName === 'invoices') {
          items.forEach(postMockFeeInvoiceJournal);
        }
        persistDb();
        if (returnSelected) {
          return { data: expectSingle || expectMaybeSingle ? (items[0] ?? null) : items, error: null };
        }
        return { data: items, error: null };
      }

      if (op === 'upsert' && writePayload) {
        const items = Array.isArray(writePayload) ? writePayload : [writePayload];
        const results: Row[] = [];
        for (const item of items) {
          const existingIdx =
            onConflictCols.length > 0
              ? rows.findIndex((r) => onConflictCols.every((c) => r[c] === item[c]))
              : -1;
          if (existingIdx >= 0) {
            rows[existingIdx] = { ...rows[existingIdx], ...item, updated_at: NOW };
            results.push(rows[existingIdx]);
          } else {
            const created = { id: nextId(tableName.slice(0, 4)), created_at: NOW, updated_at: NOW, ...item };
            rows.push(created);
            results.push(created);
          }
        }
        persistDb();
        return { data: expectSingle || expectMaybeSingle ? (results[0] ?? null) : results, error: null };
      }

      if (op === 'update' && writePayload) {
        const patch = writePayload as Row;
        const updated: Row[] = [];
        for (let i = 0; i < rows.length; i += 1) {
          if (filters.every((fn) => fn(rows[i]))) {
            const prevStatus = rows[i].status;
            rows[i] = { ...rows[i], ...patch, updated_at: NOW };
            if (tableName === 'invoices') {
              if (prevStatus === 'DRAFT' && rows[i].status === 'ISSUED') {
                postMockFeeInvoiceJournal(rows[i]);
              } else if (prevStatus !== 'VOID' && rows[i].status === 'VOID') {
                reverseMockFeeInvoiceJournal(rows[i]);
              }
            }
            updated.push(rows[i]);
          }
        }
        persistDb();
        return { data: expectSingle || expectMaybeSingle ? (updated[0] ?? null) : updated, error: null };
      }

      if (op === 'delete') {
        const remaining = rows.filter((r) => !filters.every((fn) => fn(r)));
        db[tableName] = remaining;
        persistDb();
        return { data: null, error: null };
      }

      // select
      const effectiveFilters = [...filters];
      if (tableName === 'tenants' && !filterCols.has('id') && activeTenantId) {
        effectiveFilters.push((r) => r.id === activeTenantId);
      } else if (
        tableName === 'branches' &&
        !filterCols.has('tenant_id') &&
        !filterCols.has('id') &&
        activeTenantId
      ) {
        effectiveFilters.push((r) => r.tenant_id === activeTenantId);
      }
      let result = rows.filter((r) => effectiveFilters.every((fn) => fn(r)));
      if (orders.length > 0) {
        result = [...result].sort((a, b) => {
          for (const { col, ascending } of orders) {
            const av = a[col];
            const bv = b[col];
            if (av === bv) continue;
            const cmp = String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true });
            return ascending ? cmp : -cmp;
          }
          return 0;
        });
      }
      if (maxRows !== null) {
        result = result.slice(0, maxRows);
      }

      if (expectSingle) {
        if (result.length === 0) {
          return { data: null, error: { message: `No row found in ${tableName}` } };
        }
        return { data: result[0], error: null };
      }
      if (expectMaybeSingle) {
        return { data: result[0] ?? null, error: null };
      }
      return { data: result, error: null };
    }

    const builder: LocalQueryBuilder = {
      select() {
        if (op !== 'select') {
          returnSelected = true;
        }
        return builder;
      },
      insert(payload: any) {
        op = 'insert';
        writePayload = payload;
        return builder;
      },
      update(payload: any) {
        op = 'update';
        writePayload = payload;
        return builder;
      },
      upsert(payload: any, opts?: { onConflict?: string }) {
        op = 'upsert';
        writePayload = payload;
        onConflictCols = opts?.onConflict ? opts.onConflict.split(',').map((s) => s.trim()) : [];
        return builder;
      },
      delete() {
        op = 'delete';
        return builder;
      },
      eq(col: string, val: unknown) {
        filterCols.add(col);
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq(col: string, val: unknown) {
        filterCols.add(col);
        filters.push((r) => r[col] !== val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        filterCols.add(col);
        filters.push((r) => vals.includes(r[col]));
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orders.push({ col, ascending: opts?.ascending ?? true });
        return builder;
      },
      limit(n: number) {
        maxRows = n;
        return builder;
      },
      single() {
        expectSingle = true;
        return Promise.resolve(execute());
      },
      maybeSingle() {
        expectMaybeSingle = true;
        return Promise.resolve(execute());
      },
      then<TResult1 = LocalListResult, TResult2 = never>(
        onfulfilled?: ((value: LocalListResult) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
      ) {
        return Promise.resolve(execute()).then(onfulfilled, onrejected);
      },
    };

    return builder;
  }

  const mockClient = {
    auth: {
      async getSession() {
        return { data: { session: currentSession }, error: null };
      },
      onAuthStateChange(cb: AuthListener) {
        listeners.add(cb);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                listeners.delete(cb);
              },
            },
          },
        };
      },
      async signInWithPassword({ email }: { email: string; password: string }) {
        const normalized = email.trim().toLowerCase();
        let profile = tableRows('profiles').find(
          (p) => String(p.email).toLowerCase() === normalized
        );
        if (!profile) {
          profile = {
            id: DEMO_ADMIN_ID,
            tenant_id: activeTenantId ?? DEMO_TENANT_ID,
            email: normalized,
            first_name: 'Amara',
            last_name: 'Wanjiku',
            role: 'admin',
            is_platform_admin: true,
            is_active: true,
            last_login_at: NOW,
            created_at: NOW,
            updated_at: NOW,
          };
          // Keep DEMO_ADMIN_ID profile updated for convenience
          const adminIdx = tableRows('profiles').findIndex((p) => p.id === DEMO_ADMIN_ID);
          if (adminIdx >= 0) {
            profile = tableRows('profiles')[adminIdx];
          }
        }
        const session = buildSession(String(profile.id), String(profile.email));
        persistSession(session, 'SIGNED_IN');
        return { data: { user: session.user, session }, error: null };
      },
      async signUp({
        email,
        options,
      }: {
        email: string;
        password: string;
        options?: { data?: { first_name?: string; last_name?: string } };
      }) {
        const normalized = email.trim().toLowerCase();
        const id = nextId('30000001');
        const profile: Row = {
          id,
          tenant_id: DEMO_TENANT_ID,
          email: normalized,
          first_name: options?.data?.first_name ?? 'New',
          last_name: options?.data?.last_name ?? 'User',
          role: 'admin',
          is_platform_admin: false,
          is_active: true,
          last_login_at: NOW,
          created_at: NOW,
          updated_at: NOW,
        };
        tableRows('profiles').push(profile);
        tableRows('user_branch_roles').push({
          id: nextId('41000001'),
          tenant_id: DEMO_TENANT_ID,
          user_id: id,
          role_id: DEMO_ROLE_ADMIN_ID,
          branch_id: null,
          created_at: NOW,
        });
        persistDb();
        const session = buildSession(id, normalized);
        persistSession(session, 'SIGNED_IN');
        return { data: { user: session.user, session }, error: null };
      },
      async signOut() {
        persistSession(null, 'SIGNED_OUT');
        return { error: null };
      },
      async resetPasswordForEmail() {
        return { data: {}, error: null };
      },
      async updateUser() {
        return { data: { user: currentSession?.user ?? null }, error: null };
      },
    },
    from(table: string) {
      return makeQueryBuilder(table);
    },
    async rpc(fn: string, params: Row = {}) {
      try {
        switch (fn) {
        case 'switch_school': {
          syncApprovedApprovalsToMockDb();
          activeTenantId = (params.p_tenant_id as string | null) ?? DEMO_TENANT_ID;
          return { data: activeTenantId, error: null };
        }
        case 'list_school_directory': {
          syncApprovedApprovalsToMockDb();
          const entries = tableRows('tenants').map((t) => {
            const sub = tableRows('tenant_subscriptions').find((s) => s.tenant_id === t.id);
            const settings = (t.settings ?? {}) as Row;
            const rawOwnerships = Array.isArray(settings.ownerships) ? settings.ownerships : [];
            const firstOwnership =
              rawOwnerships.length > 0 && rawOwnerships[0] && typeof rawOwnerships[0] === 'object'
                ? ((rawOwnerships[0] as Row).ownershipType as string | undefined)
                : undefined;
            const rawOwnership =
              (settings.ownershipType as string | undefined) || firstOwnership || '';
            const ownershipType =
              rawOwnership === 'public' || rawOwnership === 'private' ? rawOwnership : null;
            const subscriptionStatus =
              (sub?.status as string | undefined) ??
              (t.status === 'TRIAL' ? 'TRIALING' : t.status === 'ACTIVE' ? 'ACTIVE' : 'INCOMPLETE');
            const subscriptionTier =
              (sub?.tier as string | undefined) ??
              (t.school_type === 'MULTI_BRANCH' ? 'MULTI_BRANCH_GROWTH' : 'CAMPUS_CORE');
            const trialEndsAt =
              subscriptionStatus === 'TRIALING'
                ? ((settings.trial_ends_at as string | undefined) ??
                  (sub?.current_period_end as string | undefined) ??
                  null)
                : null;
            return {
              school_id: t.id,
              school_name: t.name,
              school_code: (settings.schoolCode as string | undefined) ?? null,
              school_slug: t.slug,
              school_domain: t.domain,
              school_status: t.status,
              ownership_type: ownershipType,
              structure: t.school_type,
              onboarded_at: t.created_at,
              branch_count: tableRows('branches').filter((b) => b.tenant_id === t.id).length,
              active_branch_count: tableRows('branches').filter(
                (b) => b.tenant_id === t.id && b.is_active
              ).length,
              admin_count: tableRows('profiles').filter(
                (p) => p.tenant_id === t.id && p.role === 'admin'
              ).length,
              student_count: tableRows('students').filter((s) => s.tenant_id === t.id).length,
              subscription_status: subscriptionStatus,
              subscription_tier: subscriptionTier,
              trial_ends_at: trialEndsAt,
            };
          });
          return { data: entries, error: null };
        }
        case 'set_current_academic_year': {
          tableRows('academic_years').forEach((y) => {
            y.is_current = y.id === params.p_id;
          });
          return { data: null, error: null };
        }
        case 'set_current_term': {
          tableRows('academic_terms').forEach((t) => {
            t.is_current = t.id === params.p_id;
          });
          return { data: null, error: null };
        }
        case 'list_activity_term_options': {
          return { data: tableRows('academic_terms'), error: null };
        }
        case 'list_activity_students': {
          return {
            data: tableRows('students').map((s) => ({
              id: s.id,
              first_name: s.first_name,
              last_name: s.last_name,
              admission_number: s.admission_number,
            })),
            error: null,
          };
        }
        case 'set_boarding_enabled': {
          const settings = tableRows('boarding_settings')[0];
          if (settings) settings.is_enabled = Boolean(params.p_enabled);
          return { data: settings ?? null, error: null };
        }
        case 'create_boarding_hostel': {
          const hostel: Row = {
            id: nextId('90000001'),
            tenant_id: DEMO_TENANT_ID,
            branch_id: params.p_branch_id,
            name: params.p_name,
            gender: params.p_gender,
            head_staff_id: params.p_head_staff_id ?? null,
            is_active: true,
            created_at: NOW,
            updated_at: NOW,
          };
          tableRows('boarding_hostels').push(hostel);
          return { data: hostel, error: null };
        }
        case 'update_boarding_hostel': {
          const hostel = tableRows('boarding_hostels').find((h) => h.id === params.p_hostel_id);
          if (hostel) {
            hostel.name = params.p_name;
            hostel.head_staff_id = params.p_head_staff_id ?? null;
            hostel.is_active = Boolean(params.p_is_active);
          }
          return { data: hostel ?? null, error: null };
        }
        case 'generate_boarding_rooms_and_beds': {
          const hostel = tableRows('boarding_hostels').find((h) => h.id === params.p_hostel_id);
          const count = Number(params.p_room_count ?? 1);
          const first = Number(params.p_first_room_number ?? 1);
          const bedsPerRoom = Number(params.p_beds_per_room ?? 2);
          for (let i = 0; i < count; i += 1) {
            const roomId = nextId('91000001');
            tableRows('boarding_rooms').push({
              id: roomId,
              tenant_id: DEMO_TENANT_ID,
              branch_id: hostel?.branch_id ?? DEMO_BRANCH_1_ID,
              hostel_id: params.p_hostel_id,
              name: `${params.p_room_prefix} ${first + i}`,
              floor: params.p_floor,
              type: params.p_room_type,
              is_active: true,
              created_at: NOW,
              updated_at: NOW,
            });
            for (let b = 1; b <= bedsPerRoom; b += 1) {
              tableRows('boarding_beds').push({
                id: nextId('92000001'),
                tenant_id: DEMO_TENANT_ID,
                branch_id: hostel?.branch_id ?? DEMO_BRANCH_1_ID,
                hostel_id: params.p_hostel_id,
                room_id: roomId,
                label: `Bed ${b}`,
                status: 'AVAILABLE',
                created_at: NOW,
                updated_at: NOW,
              });
            }
          }
          return {
            data: {
              hostel_id: params.p_hostel_id,
              rooms_created: count,
              beds_created: count * bedsPerRoom,
            },
            error: null,
          };
        }
        case 'update_boarding_bed_status': {
          const bed = tableRows('boarding_beds').find((b) => b.id === params.p_bed_id);
          if (bed) bed.status = params.p_status;
          return { data: bed ?? null, error: null };
        }
        case 'set_boarding_profile': {
          const student = tableRows('students').find((s) => s.id === params.p_student_id);
          const profile: Row = {
            id: nextId('93000001'),
            tenant_id: DEMO_TENANT_ID,
            branch_id: student?.branch_id ?? DEMO_BRANCH_1_ID,
            student_id: params.p_student_id,
            boarding_type: params.p_boarding_type,
            status: params.p_status,
            start_date: params.p_start_date,
            end_date: null,
            notes: params.p_notes ?? '',
            created_by: DEMO_ADMIN_ID,
            created_at: NOW,
          };
          tableRows('boarding_profiles').push(profile);
          return { data: profile, error: null };
        }
        case 'assign_boarding_bed': {
          const bed = tableRows('boarding_beds').find((b) => b.id === params.p_bed_id);
          const alloc: Row = {
            id: nextId('94000001'),
            tenant_id: DEMO_TENANT_ID,
            branch_id: bed?.branch_id ?? DEMO_BRANCH_1_ID,
            student_id: params.p_student_id,
            hostel_id: bed?.hostel_id ?? DEMO_HOSTEL_1_ID,
            bed_id: params.p_bed_id,
            academic_year_id: params.p_academic_year_id,
            term_id: params.p_term_id,
            start_date: params.p_start_date,
            end_date: null,
            allocated_by: DEMO_ADMIN_ID,
            reason: params.p_reason,
            created_at: NOW,
          };
          tableRows('boarding_bed_allocations').push(alloc);
          return { data: alloc, error: null };
        }
        case 'swap_boarding_beds': {
          return { data: [], error: null };
        }
        case 'end_boarding_allocation': {
          const alloc = tableRows('boarding_bed_allocations').find(
            (a) => a.id === params.p_allocation_id
          );
          if (alloc) alloc.end_date = params.p_end_date;
          return { data: alloc ?? null, error: null };
        }
        case 'list_boarding_staff': {
          return {
            data: tableRows('profiles').map((p) => ({
              id: p.id,
              first_name: p.first_name,
              last_name: p.last_name,
            })),
            error: null,
          };
        }
        case 'assign_boarding_staff': {
          const hostel = tableRows('boarding_hostels').find((h) => h.id === params.p_hostel_id);
          const assignment: Row = {
            id: nextId('95000001'),
            tenant_id: DEMO_TENANT_ID,
            branch_id: hostel?.branch_id ?? DEMO_BRANCH_1_ID,
            hostel_id: params.p_hostel_id,
            staff_id: params.p_staff_id,
            role: params.p_role,
            academic_year_id: params.p_academic_year_id,
            start_date: params.p_start_date,
            end_date: null,
            created_by: DEMO_ADMIN_ID,
            created_at: NOW,
          };
          tableRows('boarding_staff_assignments').push(assignment);
          return { data: assignment, error: null };
        }
        case 'end_boarding_staff_assignment': {
          const assignment = tableRows('boarding_staff_assignments').find(
            (a) => a.id === params.p_assignment_id
          );
          if (assignment) assignment.end_date = params.p_end_date;
          return { data: assignment ?? null, error: null };
        }
        case 'next_invoice_number': {
          const num = `INV-2026-${String(invoiceCounter).padStart(4, '0')}`;
          invoiceCounter += 1;
          return { data: num, error: null };
        }
        case 'record_invoice_payment_with_details': {
          const inv = tableRows('invoices').find((i) => i.id === params.p_invoice_id);
          if (inv) {
            const amount = Number(params.p_amount ?? 0);
            const nextPaid = Number(inv.paid_amount ?? 0) + amount;
            inv.paid_amount = nextPaid;
            inv.status = nextPaid >= Number(inv.total_amount ?? 0) ? 'PAID' : 'PARTIALLY_PAID';
            const paymentId = String(params.p_payment_id ?? nextId('f6000001'));
            const journalId = nextId('f4000001');
            const entryCount = tableRows('journal_entries').length + 1;
            const method = String(params.p_method ?? 'CASH');
            const settlementAccId =
              method === 'BANK'
                ? uid('f2000001', 2)
                : method === 'MPESA'
                  ? uid('f2000001', 3)
                  : method === 'STRIPE'
                    ? uid('f2000001', 9)
                    : method === 'UNSPECIFIED'
                      ? uid('f2000001', 4)
                      : uid('f2000001', 1);
            tableRows('journal_entries').unshift({
              id: journalId,
              tenant_id: DEMO_TENANT_ID,
              branch_id: inv.branch_id ?? DEMO_BRANCH_1_ID,
              entry_no: `JRN-${String(entryCount).padStart(8, '0')}`,
              entry_date: new Date().toISOString().slice(0, 10),
              period_id: uid('f1000001', 1),
              source_type: 'FEE_PAYMENT',
              source_id: paymentId,
              description: `Payment received for invoice ${String(inv.invoice_number ?? '')}`,
              status: 'POSTED',
              reversed_by_entry_id: null,
              created_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
              approved_by: null,
              posted_at: new Date().toISOString(),
            });
            tableRows('journal_lines').push(
              {
                id: nextId('f5000001'),
                tenant_id: DEMO_TENANT_ID,
                entry_id: journalId,
                account_id: settlementAccId,
                cost_centre_id: null,
                debit: amount,
                credit: 0,
                memo: 'Fee payment received',
                created_at: new Date().toISOString(),
              },
              {
                id: nextId('f5000001'),
                tenant_id: DEMO_TENANT_ID,
                entry_id: journalId,
                account_id: uid('f2000001', 5),
                cost_centre_id: null,
                debit: 0,
                credit: amount,
                memo: 'Reduce fees receivable',
                created_at: new Date().toISOString(),
              }
            );
            tableRows('fee_payments').unshift({
              id: paymentId,
              tenant_id: DEMO_TENANT_ID,
              branch_id: inv.branch_id ?? DEMO_BRANCH_1_ID,
              invoice_id: inv.id,
              amount,
              method,
              reference: params.p_reference ?? null,
              paid_at: new Date().toISOString(),
              received_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
              journal_entry_id: journalId,
              created_at: new Date().toISOString(),
            });
            syncLibraryFinesForInvoice(inv, new Date().toISOString());
          }
          return { data: inv ?? null, error: null };
        }
        case 'post_library_fine_to_student_invoice': {
          const fineId = String(params.p_fine_id ?? '');
          const fine = tableRows('library_fines').find((f) => f.id === fineId);
          if (!fine) {
            return { data: null, error: { message: 'Library fine record not found.' } };
          }
          if (fine.status === 'PAID') {
            return { data: null, error: { message: 'This fine has already been paid.' } };
          }
          if (fine.status === 'WAIVED') {
            return { data: null, error: { message: 'Waived fines cannot be posted to the Fees ledger.' } };
          }
          const fineAmount = Math.round(Number(fine.amount ?? 0) * 100) / 100;
          if (!Number.isFinite(fineAmount) || fineAmount <= 0) {
            return {
              data: null,
              error: { message: 'Fine amount must be greater than zero before posting to Fees.' },
            };
          }

          const tenantId = String(fine.tenant_id ?? activeTenantId ?? DEMO_TENANT_ID);
          const nowIso = new Date().toISOString();

          if (fine.fee_invoice_line_id) {
            const linked = tableRows('invoices').find(
              (inv) => inv.tenant_id === tenantId && inv.id === fine.fee_invoice_line_id
            );
            if (linked && linked.status !== 'VOID') {
              if (fine.status !== 'INVOICED') {
                fine.status = 'INVOICED';
                fine.updated_at = nowIso;
              }
              return { data: { fine: { ...fine }, invoice: { ...linked }, mode: 'ADDED' }, error: null };
            }
          }

          const loan = fine.loan_id
            ? tableRows('library_loans').find((l) => l.tenant_id === tenantId && l.id === fine.loan_id)
            : undefined;
          if (loan && loan.borrower_type !== 'STUDENT') {
            return {
              data: null,
              error: { message: 'Only student library fines can be posted to student fee invoices.' },
            };
          }

          const member = tableRows('library_members').find(
            (m) =>
              m.tenant_id === tenantId &&
              (m.id === fine.member_id ||
                m.student_id === fine.member_id ||
                m.staff_id === fine.member_id)
          );
          if (member && member.member_type !== 'STUDENT') {
            return {
              data: null,
              error: { message: 'Only student library fines can be posted to student fee invoices.' },
            };
          }

          const adm = String(fine.member_identifier ?? '').trim();
          const student =
            tableRows('students').find((s) => s.tenant_id === tenantId && s.id === fine.member_id) ??
            (member?.student_id
              ? tableRows('students').find(
                  (s) => s.tenant_id === tenantId && s.id === member.student_id
                )
              : undefined) ??
            (loan?.borrower_type === 'STUDENT'
              ? tableRows('students').find(
                  (s) => s.tenant_id === tenantId && s.id === loan.borrower_id
                )
              : undefined) ??
            (adm
              ? tableRows('students').find(
                  (s) => s.tenant_id === tenantId && s.admission_number === adm
                )
              : undefined);

          if (!student) {
            return {
              data: null,
              error: { message: 'Only student library fines can be posted to student fee invoices.' },
            };
          }

          const branchId = String(
            student.branch_id ?? loan?.branch_id ?? member?.branch_id ?? DEMO_BRANCH_1_ID
          );

          const openStatuses = new Set(['ISSUED', 'DRAFT', 'PARTIALLY_PAID', 'OVERDUE']);
          let existingOpenInv: Row | undefined;
          const allInvoices = tableRows('invoices');
          for (let idx = allInvoices.length - 1; idx >= 0; idx -= 1) {
            const inv = allInvoices[idx];
            if (
              inv.tenant_id === tenantId &&
              inv.student_id === student.id &&
              openStatuses.has(String(inv.status ?? ''))
            ) {
              if (
                !existingOpenInv ||
                String(inv.created_at ?? '') > String(existingOpenInv.created_at ?? '')
              ) {
                existingOpenInv = inv;
              }
            }
          }

          if (existingOpenInv) {
            const prevTotal = Number(existingOpenInv.total_amount ?? 0);
            existingOpenInv.total_amount = Math.round((prevTotal + fineAmount) * 100) / 100;
            existingOpenInv.updated_at = nowIso;

            if (existingOpenInv.status !== 'DRAFT') {
              postMockLibraryFineAdjustmentJournal(existingOpenInv, fine);
            }

            fine.status = 'INVOICED';
            fine.fee_invoice_line_id = existingOpenInv.id;
            fine.updated_at = nowIso;

            tableRows('audit_logs').unshift({
              id: nextId('b0000001'),
              tenant_id: tenantId,
              branch_id: existingOpenInv.branch_id ?? branchId,
              actor_id: currentSession?.user.id ?? DEMO_ADMIN_ID,
              action: 'UPDATE',
              entity_type: 'Invoice',
              entity_id: existingOpenInv.id,
              old_values: { total_amount: prevTotal, status: existingOpenInv.status },
              new_values: {
                invoice_number: existingOpenInv.invoice_number,
                source: 'LIBRARY_FINE_ADDITION',
                library_fine_id: fine.id,
                added_amount: fineAmount,
                total_amount: existingOpenInv.total_amount,
                status: existingOpenInv.status,
              },
              ip_address: '127.0.0.1',
              created_at: nowIso,
            });

            return {
              data: { fine: { ...fine }, invoice: { ...existingOpenInv }, mode: 'ADDED' },
              error: null,
            };
          }

          const financeSettings = tableRows('finance_settings').find(
            (fs) => fs.tenant_id === tenantId
          );
          const branch = tableRows('branches').find((b) => b.id === branchId);
          const currency = String(
            financeSettings?.base_currency ?? branch?.currency ?? 'KES'
          )
            .trim()
            .toUpperCase() || 'KES';

          const invoiceNumber = `INV-2026-${String(invoiceCounter).padStart(4, '0')}`;
          invoiceCounter += 1;
          const invoiceId = nextId('a0000001');
          const dueDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

          const createdInv: Row = {
            id: invoiceId,
            tenant_id: tenantId,
            branch_id: branchId,
            student_id: student.id,
            invoice_number: invoiceNumber,
            currency,
            total_amount: fineAmount,
            paid_amount: 0,
            status: 'ISSUED',
            due_date: dueDate,
            created_at: nowIso,
          };
          allInvoices.push(createdInv);
          postMockFeeInvoiceJournal(createdInv);

          fine.status = 'INVOICED';
          fine.fee_invoice_line_id = invoiceId;
          fine.updated_at = nowIso;

          tableRows('audit_logs').unshift({
            id: nextId('b0000001'),
            tenant_id: tenantId,
            branch_id: branchId,
            actor_id: currentSession?.user.id ?? DEMO_ADMIN_ID,
            action: 'CREATE',
            entity_type: 'Invoice',
            entity_id: invoiceId,
            old_values: null,
            new_values: {
              invoice_number: invoiceNumber,
              source: 'LIBRARY_FINE',
              library_fine_id: fine.id,
              student_id: student.id,
              total_amount: fineAmount,
              currency,
              status: 'ISSUED',
            },
            ip_address: '127.0.0.1',
            created_at: nowIso,
          });

          return {
            data: { fine: { ...fine }, invoice: { ...createdInv }, mode: 'CREATED' },
            error: null,
          };
        }
        case 'waive_library_fine': {
          const fineId = String(params.p_fine_id ?? '');
          const reason = String(params.p_reason ?? '').trim();
          const waivedBy = String(params.p_waived_by ?? '').trim() || 'Library Admin';
          if (!reason) {
            return { data: null, error: { message: 'A waiver reason is required.' } };
          }
          const fine = tableRows('library_fines').find((f) => f.id === fineId);
          if (!fine) {
            return { data: null, error: { message: 'Library fine record not found.' } };
          }
          const tenantId = String(fine.tenant_id ?? activeTenantId ?? DEMO_TENANT_ID);
          const nowIso = new Date().toISOString();
          const fineAmount = Math.round(Number(fine.amount ?? 0) * 100) / 100;

          if (fine.fee_invoice_line_id) {
            const inv = tableRows('invoices').find(
              (i) => i.tenant_id === tenantId && i.id === fine.fee_invoice_line_id
            );
            if (inv && inv.status !== 'VOID') {
              const invTotal = Number(inv.total_amount ?? 0);
              const invPaid = Number(inv.paid_amount ?? 0);
              if (invTotal > fineAmount) {
                const nextTotal = Math.round((invTotal - fineAmount) * 100) / 100;
                if (nextTotal < invPaid) {
                  return {
                    data: null,
                    error: {
                      message:
                        'Cannot waive a library fine after payments have covered its balance.',
                    },
                  };
                }
                fine.status = 'WAIVED';
                fine.waiver_reason = reason;
                fine.waived_by = waivedBy;
                fine.fee_invoice_line_id = null;
                fine.updated_at = nowIso;

                inv.total_amount = nextTotal;
                if (invPaid > 0 && nextTotal === invPaid) {
                  inv.status = 'PAID';
                }
                inv.updated_at = nowIso;

                if (inv.status !== 'DRAFT') {
                  const adjEntry = tableRows('journal_entries').find(
                    (e) =>
                      e.tenant_id === tenantId &&
                      e.source_type === 'ADJUSTMENT' &&
                      e.source_id === fine.id &&
                      e.status === 'POSTED' &&
                      !e.reversed_by_entry_id
                  );
                  if (adjEntry) {
                    reverseMockJournalEntry(
                      adjEntry,
                      `Waive library fine on invoice ${String(inv.invoice_number ?? '')}`,
                      nowIso
                    );
                  }
                }
                return { data: { ...fine }, error: null };
              } else {
                if (invPaid > 0) {
                  return {
                    data: null,
                    error: {
                      message:
                        'Cannot waive a library fine after payment has been recorded on its Fees invoice.',
                    },
                  };
                }
                fine.status = 'WAIVED';
                fine.waiver_reason = reason;
                fine.waived_by = waivedBy;
                fine.fee_invoice_line_id = null;
                fine.updated_at = nowIso;

                inv.status = 'VOID';
                inv.updated_at = nowIso;
                reverseMockFeeInvoiceJournal(inv);
                return { data: { ...fine }, error: null };
              }
            }
          }

          fine.status = 'WAIVED';
          fine.waiver_reason = reason;
          fine.waived_by = waivedBy;
          fine.updated_at = nowIso;
          return { data: { ...fine }, error: null };
        }
        case 'log_audit': {
          tableRows('audit_logs').unshift({
            id: nextId('b0000001'),
            tenant_id: DEMO_TENANT_ID,
            branch_id: params.p_branch_id ?? null,
            actor_id: currentSession?.user.id ?? DEMO_ADMIN_ID,
            action: params.p_action,
            entity_type: params.p_entity_type,
            entity_id: params.p_entity_id,
            old_values: params.p_old_values ?? null,
            new_values: params.p_new_values ?? null,
            ip_address: '127.0.0.1',
            created_at: NOW,
          });
          return { data: null, error: null };
        }
        case 'get_my_wallet_overview': {
          const userId = currentSession?.user.id;
          if (!userId) {
            return { data: null, error: { message: 'WAL_FORBIDDEN: Authentication required' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const guardian = tableRows('guardians').find(
            (g) => g.tenant_id === tenantId && g.user_id === userId
          );
          if (!guardian) {
            return { data: null, error: null };
          }
          const wallet = tableRows('wallets').find(
            (w) => w.tenant_id === tenantId && w.guardian_id === guardian.id
          );
          if (!wallet) {
            return { data: null, error: { message: 'WAL_NOT_FOUND: Wallet not found' } };
          }
          const recentTransactions = tableRows('wallet_transactions')
            .filter((tx) => tx.tenant_id === tenantId && tx.wallet_id === wallet.id)
            .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
            .slice(0, 10);
          return {
            data: {
              wallet,
              guardian,
              recent_transactions: recentTransactions,
            },
            error: null,
          };
        }
        case 'list_my_wallet_transactions': {
          const userId = currentSession?.user.id;
          if (!userId) {
            return { data: null, error: { message: 'WAL_FORBIDDEN: Authentication required' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const guardian = tableRows('guardians').find(
            (g) => g.tenant_id === tenantId && g.user_id === userId
          );
          if (!guardian) {
            return { data: [], error: null };
          }
          const wallet = tableRows('wallets').find(
            (w) => w.tenant_id === tenantId && w.guardian_id === guardian.id
          );
          if (!wallet) {
            return { data: null, error: { message: 'WAL_NOT_FOUND: Wallet not found' } };
          }
          const limit = Math.min(Math.max(Number(params.p_limit ?? 25), 1), 100);
          const cursorAt = params.p_cursor_created_at ? String(params.p_cursor_created_at) : null;
          const cursorId = params.p_cursor_id ? String(params.p_cursor_id) : null;
          const typeFilter = params.p_type ? String(params.p_type) : null;
          const fromDate = params.p_from ? String(params.p_from) : null;
          const toDate = params.p_to ? String(params.p_to) : null;

          const txs = tableRows('wallet_transactions')
            .filter((tx) => {
              if (tx.tenant_id !== tenantId || tx.wallet_id !== wallet.id) return false;
              if (typeFilter && tx.type !== typeFilter) return false;
              const created = String(tx.created_at);
              if (fromDate && created < fromDate) return false;
              if (toDate && created > toDate) return false;
              if (cursorAt) {
                if (created > cursorAt) return false;
                if (created === cursorAt && cursorId && String(tx.id) >= cursorId) return false;
              }
              return true;
            })
            .sort((a, b) => {
              const cmp = String(b.created_at).localeCompare(String(a.created_at));
              return cmp !== 0 ? cmp : String(b.id).localeCompare(String(a.id));
            })
            .slice(0, limit + 1);
          return { data: txs, error: null };
        }
        case 'get_settleable_invoices_for_wallet': {
          const userId = currentSession?.user.id;
          if (!userId) {
            return { data: null, error: { message: 'WAL_FORBIDDEN: Authentication required' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const guardian = tableRows('guardians').find(
            (g) => g.tenant_id === tenantId && g.user_id === userId
          );
          if (!guardian) return { data: [], error: null };
          const studentIds = new Set(
            tableRows('guardian_students')
              .filter(
                (gs) =>
                  gs.tenant_id === tenantId &&
                  gs.guardian_id === guardian.id &&
                  !gs.access_revoked_at &&
                  gs.can_view_finance !== false &&
                  gs.is_financial_guardian !== false
              )
              .map((gs) => String(gs.student_id))
          );
          const studentsById = new Map(
            tableRows('students').map((s) => [String(s.id), s])
          );
          const openInvoices = tableRows('invoices')
            .filter((inv) => {
              if (inv.tenant_id !== tenantId) return false;
              if (!studentIds.has(String(inv.student_id))) return false;
              const status = String(inv.status);
              if (!['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(status)) return false;
              return Number(inv.total_amount ?? 0) > Number(inv.paid_amount ?? 0);
            })
            .map((inv) => {
              const student = studentsById.get(String(inv.student_id));
              const totalCents = Math.round(Number(inv.total_amount ?? 0) * 100);
              const paidCents = Math.round(Number(inv.paid_amount ?? 0) * 100);
              return {
                id: inv.id,
                invoice_number: inv.invoice_number,
                student_id: inv.student_id,
                student_name: student
                  ? `${String(student.first_name)} ${String(student.last_name)}`
                  : 'Student',
                admission_number: String(student?.admission_number ?? ''),
                currency: inv.currency,
                total_cents: totalCents,
                paid_cents: paidCents,
                outstanding_cents: Math.max(0, totalCents - paidCents),
                due_date: inv.due_date,
                status: inv.status,
              };
            });
          return { data: openInvoices, error: null };
        }
        case 'settle_invoices_from_wallet': {
          const userId = currentSession?.user.id;
          if (!userId) {
            return { data: null, error: { message: 'WAL_FORBIDDEN: Authentication required' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const key = String(params.p_idempotency_key ?? '').trim();
          if (!key) {
            return { data: null, error: { message: 'WAL_CONCURRENT_MUTATION: Idempotency key is required' } };
          }
          const allocations = Array.isArray(params.p_allocations)
            ? (params.p_allocations as Array<{ invoice_id: string; amount_cents: number }>)
            : [];
          if (allocations.length === 0) {
            return { data: null, error: { message: 'WAL_INVALID_AMOUNT: Select at least one invoice allocation' } };
          }
          const reqHash = JSON.stringify(allocations);
          const existingIdem = tableRows('wallet_idempotency_keys').find(
            (k) =>
              k.tenant_id === tenantId &&
              k.actor_id === userId &&
              k.operation === 'SETTLE' &&
              k.idempotency_key === key
          );
          if (existingIdem) {
            if (existingIdem.request_hash !== reqHash) {
              return { data: null, error: { message: 'WAL_CONCURRENT_MUTATION: Idempotency key reused with different payload' } };
            }
            return { data: existingIdem.response, error: null };
          }

          const guardian = tableRows('guardians').find(
            (g) => g.tenant_id === tenantId && g.user_id === userId
          );
          if (!guardian) {
            return { data: null, error: { message: 'WAL_NOT_FOUND: Guardian wallet not found' } };
          }
          const wallet = tableRows('wallets').find(
            (w) => w.tenant_id === tenantId && w.guardian_id === guardian.id
          );
          if (!wallet) {
            return { data: null, error: { message: 'WAL_NOT_FOUND: Wallet not found' } };
          }
          const totalCents = allocations.reduce((sum, item) => sum + Number(item.amount_cents ?? 0), 0);
          if (allocations.some((item) => !Number.isInteger(item.amount_cents) || item.amount_cents <= 0)) {
            return { data: null, error: { message: 'WAL_INVALID_AMOUNT: Allocation must be a positive integer in cents' } };
          }
          if (totalCents > Number(wallet.balance_cents ?? 0)) {
            return { data: null, error: { message: 'WAL_INSUFFICIENT_BALANCE: Not enough balance in your wallet for this operation.' } };
          }

          const childIds = new Set(
            tableRows('guardian_students')
              .filter(
                (gs) =>
                  gs.tenant_id === tenantId &&
                  gs.guardian_id === guardian.id &&
                  !gs.access_revoked_at &&
                  gs.is_financial_guardian !== false
              )
              .map((gs) => String(gs.student_id))
          );

          for (const alloc of allocations) {
            const inv = tableRows('invoices').find((i) => i.tenant_id === tenantId && i.id === alloc.invoice_id);
            if (!inv) {
              return { data: null, error: { message: 'WAL_NOT_FOUND: Invoice not found' } };
            }
            if (!childIds.has(String(inv.student_id))) {
              return { data: null, error: { message: 'WAL_FORBIDDEN: Invoice does not belong to linked student' } };
            }
            const outCents = Math.round((Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0)) * 100);
            if (alloc.amount_cents > outCents) {
              return { data: null, error: { message: 'WAL_INVALID_AMOUNT: Allocation exceeds outstanding invoice balance' } };
            }
          }

          let nextBalance = Number(wallet.balance_cents);
          const createdTxs: Row[] = [];
          const txNow = new Date().toISOString();

          for (const alloc of allocations) {
            const inv = tableRows('invoices').find((i) => i.tenant_id === tenantId && i.id === alloc.invoice_id)!;
            const amountMajor = alloc.amount_cents / 100;
            const nextPaid = Number(inv.paid_amount ?? 0) + amountMajor;
            inv.paid_amount = nextPaid;
            inv.status = nextPaid >= Number(inv.total_amount ?? 0) ? 'PAID' : 'PARTIALLY_PAID';
            nextBalance -= alloc.amount_cents;

            const tx: Row = {
              id: nextId('48000001'),
              tenant_id: tenantId,
              wallet_id: wallet.id,
              guardian_id: guardian.id,
              type: 'DEBIT',
              amount_cents: alloc.amount_cents,
              balance_after_cents: nextBalance,
              description: `Invoice settlement ${String(inv.invoice_number)}`,
              reason_code: 'INVOICE_SETTLEMENT',
              related_payment_id: null,
              related_invoice_id: inv.id,
              actor_id: userId,
              created_at: txNow,
            };
            tableRows('wallet_transactions').unshift(tx);
            createdTxs.push(tx);
          }

          wallet.balance_cents = nextBalance;
          wallet.last_transaction_at = txNow;
          wallet.updated_at = txNow;

          const response = { wallet: { ...wallet }, transactions: createdTxs };
          tableRows('wallet_idempotency_keys').push({
            id: nextId('49000001'),
            tenant_id: tenantId,
            actor_id: userId,
            operation: 'SETTLE',
            idempotency_key: key,
            request_hash: reqHash,
            response,
            created_at: txNow,
          });
          tableRows('audit_logs').unshift({
            id: nextId('b0000001'),
            tenant_id: tenantId,
            branch_id: null,
            actor_id: userId,
            action: 'WALLET_SETTLE',
            entity_type: 'Wallet',
            entity_id: wallet.id,
            old_values: null,
            new_values: { total_cents: totalCents, balance_after_cents: nextBalance },
            ip_address: '127.0.0.1',
            created_at: txNow,
          });
          return { data: response, error: null };
        }
        case 'list_admin_wallets': {
          const userId = currentSession?.user.id;
          const profile = tableRows('profiles').find((p) => p.id === userId);
          const isAdminOrFinance = Boolean(
            profile &&
              (profile.is_platform_admin ||
                profile.role === 'admin' ||
                tableRows('user_branch_roles').some((ubr) => {
                  if (ubr.user_id !== profile.id) return false;
                  const role = tableRows('roles').find((r) => r.id === ubr.role_id);
                  return Array.isArray(role?.permissions) && role.permissions.includes('finance');
                }))
          );
          if (!isAdminOrFinance) {
            return { data: null, error: { message: 'WAL_FORBIDDEN: Wallet administration requires Finance permission' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const search = String(params.p_search ?? '').trim().toLowerCase();
          const minBalance = params.p_min_balance_cents != null ? Number(params.p_min_balance_cents) : null;
          const maxBalance = params.p_max_balance_cents != null ? Number(params.p_max_balance_cents) : null;
          const lowOnly = Boolean(params.p_low_balance_only);
          const limit = Math.min(Math.max(Number(params.p_limit ?? 25), 1), 100);
          const offset = Math.max(Number(params.p_offset ?? 0), 0);

          const guardiansById = new Map(tableRows('guardians').map((g) => [String(g.id), g]));
          const allItems = tableRows('wallets')
            .filter((w) => w.tenant_id === tenantId)
            .map((w) => {
              const g = guardiansById.get(String(w.guardian_id));
              const guardianName = g ? `${String(g.first_name)} ${String(g.last_name)}` : 'Unknown Guardian';
              const balanceCents = Number(w.balance_cents ?? 0);
              const thresholdCents = Number(w.low_balance_threshold_cents ?? 500000);
              const childrenCount = tableRows('guardian_students').filter(
                (gs) => gs.tenant_id === tenantId && gs.guardian_id === w.guardian_id
              ).length;
              return {
                wallet_id: w.id,
                guardian_id: w.guardian_id,
                guardian_name: guardianName,
                phone: String(g?.phone ?? ''),
                email: String(g?.email ?? ''),
                children_count: childrenCount,
                balance_cents: balanceCents,
                currency: w.currency,
                low_balance_threshold_cents: thresholdCents,
                is_low_balance: balanceCents > 0 && balanceCents < thresholdCents,
                last_transaction_at: w.last_transaction_at ?? null,
                updated_at: w.updated_at,
              };
            })
            .filter((item) => {
              if (search) {
                const hay = `${item.guardian_name} ${item.phone} ${item.email}`.toLowerCase();
                if (!hay.includes(search)) return false;
              }
              if (minBalance !== null && item.balance_cents < minBalance) return false;
              if (maxBalance !== null && item.balance_cents > maxBalance) return false;
              if (lowOnly && !item.is_low_balance) return false;
              return true;
            })
            .sort((a, b) => b.balance_cents - a.balance_cents || a.guardian_name.localeCompare(b.guardian_name));

          return {
            data: {
              items: allItems.slice(offset, offset + limit),
              total_count: allItems.length,
            },
            error: null,
          };
        }
        case 'get_admin_wallet_detail': {
          const userId = currentSession?.user.id;
          const profile = tableRows('profiles').find((p) => p.id === userId);
          const isAdminOrFinance = Boolean(
            profile &&
              (profile.is_platform_admin ||
                profile.role === 'admin' ||
                tableRows('user_branch_roles').some((ubr) => {
                  if (ubr.user_id !== profile.id) return false;
                  const role = tableRows('roles').find((r) => r.id === ubr.role_id);
                  return Array.isArray(role?.permissions) && role.permissions.includes('finance');
                }))
          );
          if (!isAdminOrFinance) {
            return { data: null, error: { message: 'WAL_FORBIDDEN: Wallet detail requires Finance permission' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const parentId = String(params.p_parent_id ?? '');
          const guardian = tableRows('guardians').find(
            (g) => g.tenant_id === tenantId && g.id === parentId
          );
          if (!guardian) {
            return { data: null, error: { message: 'WAL_NOT_FOUND: Guardian wallet not found' } };
          }
          const wallet = tableRows('wallets').find(
            (w) => w.tenant_id === tenantId && w.guardian_id === guardian.id
          );
          if (!wallet) {
            return { data: null, error: { message: 'WAL_NOT_FOUND: Wallet not found' } };
          }
          const studentsById = new Map(tableRows('students').map((s) => [String(s.id), s]));
          const children = tableRows('guardian_students')
            .filter((gs) => gs.tenant_id === tenantId && gs.guardian_id === guardian.id)
            .map((gs) => {
              const s = studentsById.get(String(gs.student_id));
              return {
                id: s?.id ?? gs.student_id,
                admission_number: s?.admission_number ?? '',
                first_name: s?.first_name ?? '',
                last_name: s?.last_name ?? '',
                status: s?.status ?? 'ACTIVE',
                relationship: gs.relationship,
              };
            });
          const limit = Math.min(Math.max(Number(params.p_limit ?? 25), 1), 100);
          const cursorAt = params.p_cursor_created_at ? String(params.p_cursor_created_at) : null;
          const cursorId = params.p_cursor_id ? String(params.p_cursor_id) : null;
          const transactions = tableRows('wallet_transactions')
            .filter((tx) => {
              if (tx.tenant_id !== tenantId || tx.wallet_id !== wallet.id) return false;
              const created = String(tx.created_at);
              if (cursorAt) {
                if (created > cursorAt) return false;
                if (created === cursorAt && cursorId && String(tx.id) >= cursorId) return false;
              }
              return true;
            })
            .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
            .slice(0, limit + 1);

          return {
            data: { guardian, wallet, children, transactions },
            error: null,
          };
        }
        case 'admin_adjust_wallet': {
          const userId = currentSession?.user.id;
          const profile = tableRows('profiles').find((p) => p.id === userId);
          const isAdminOrFinance = Boolean(
            profile &&
              (profile.is_platform_admin ||
                profile.role === 'admin' ||
                tableRows('user_branch_roles').some((ubr) => {
                  if (ubr.user_id !== profile.id) return false;
                  const role = tableRows('roles').find((r) => r.id === ubr.role_id);
                  return Array.isArray(role?.permissions) && role.permissions.includes('finance');
                }))
          );
          if (!isAdminOrFinance || !userId) {
            return { data: null, error: { message: 'WAL_FORBIDDEN: Manual wallet adjustment requires Finance permission' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const parentId = String(params.p_parent_id ?? '');
          const type = String(params.p_type ?? '');
          const amountCents = Number(params.p_amount_cents ?? 0);
          const description = String(params.p_description ?? '').trim();
          const reasonCode = String(params.p_reason_code ?? '');
          const relatedPaymentId = params.p_related_payment_id ? String(params.p_related_payment_id) : null;
          const idempotencyKey = String(params.p_idempotency_key ?? '').trim();

          if (!['CREDIT', 'DEBIT'].includes(type)) {
            return { data: null, error: { message: 'WAL_INVALID_AMOUNT: Adjustment type must be CREDIT or DEBIT' } };
          }
          if (!Number.isInteger(amountCents) || amountCents <= 0) {
            return { data: null, error: { message: 'WAL_INVALID_AMOUNT: Amount must be a positive integer in cents' } };
          }
          if (description.length < 1 || description.length > 200) {
            return { data: null, error: { message: 'WAL_INVALID_AMOUNT: Description must be 1 to 200 characters' } };
          }
          if (!idempotencyKey) {
            return { data: null, error: { message: 'WAL_CONCURRENT_MUTATION: Idempotency key is required' } };
          }

          const reqHash = `${parentId}:${type}:${amountCents}:${description}:${reasonCode}:${relatedPaymentId ?? ''}`;
          const existingIdem = tableRows('wallet_idempotency_keys').find(
            (k) =>
              k.tenant_id === tenantId &&
              k.actor_id === userId &&
              k.operation === type &&
              k.idempotency_key === idempotencyKey
          );
          if (existingIdem) {
            if (existingIdem.request_hash !== reqHash) {
              return { data: null, error: { message: 'WAL_CONCURRENT_MUTATION: Idempotency key reused with different payload' } };
            }
            return { data: existingIdem.response, error: null };
          }

          const wallet = tableRows('wallets').find(
            (w) => w.tenant_id === tenantId && w.guardian_id === parentId
          );
          if (!wallet) {
            return { data: null, error: { message: 'WAL_NOT_FOUND: Wallet not found' } };
          }
          const currentBalance = Number(wallet.balance_cents ?? 0);
          if (type === 'DEBIT' && amountCents > currentBalance) {
            return { data: null, error: { message: 'WAL_INSUFFICIENT_BALANCE: Debit exceeds available wallet balance' } };
          }

          const newBalance = type === 'CREDIT' ? currentBalance + amountCents : currentBalance - amountCents;
          const txNow = new Date().toISOString();
          const tx: Row = {
            id: nextId('48000001'),
            tenant_id: tenantId,
            wallet_id: wallet.id,
            guardian_id: wallet.guardian_id,
            type,
            amount_cents: amountCents,
            balance_after_cents: newBalance,
            description,
            reason_code: reasonCode,
            related_payment_id: relatedPaymentId,
            related_invoice_id: null,
            actor_id: userId,
            created_at: txNow,
          };
          tableRows('wallet_transactions').unshift(tx);
          wallet.balance_cents = newBalance;
          wallet.last_transaction_at = txNow;
          wallet.updated_at = txNow;

          const response = { wallet: { ...wallet }, transaction: tx };
          tableRows('wallet_idempotency_keys').push({
            id: nextId('49000001'),
            tenant_id: tenantId,
            actor_id: userId,
            operation: type,
            idempotency_key: idempotencyKey,
            request_hash: reqHash,
            response,
            created_at: txNow,
          });
          tableRows('audit_logs').unshift({
            id: nextId('b0000001'),
            tenant_id: tenantId,
            branch_id: null,
            actor_id: userId,
            action: type === 'CREDIT' ? 'WALLET_CREDIT' : 'WALLET_DEBIT',
            entity_type: 'Wallet',
            entity_id: wallet.id,
            old_values: { balance_cents: currentBalance },
            new_values: { balance_cents: newBalance, amount_cents: amountCents, reason_code: reasonCode, description },
            ip_address: '127.0.0.1',
            created_at: txNow,
          });
          return { data: response, error: null };
        }
        case 'reconcile_wallets': {
          const userId = currentSession?.user.id;
          const profile = tableRows('profiles').find((p) => p.id === userId);
          if (!profile?.is_platform_admin) {
            return { data: null, error: { message: 'WAL_FORBIDDEN: Reconciliation is restricted to platform administrators' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const guardiansById = new Map(tableRows('guardians').map((g) => [String(g.id), g]));
          const drifts = tableRows('wallets')
            .filter((w) => w.tenant_id === tenantId)
            .map((w) => {
              const ledger = tableRows('wallet_transactions')
                .filter((tx) => tx.tenant_id === tenantId && tx.wallet_id === w.id)
                .reduce(
                  (sum, tx) =>
                    sum + (tx.type === 'CREDIT' ? Number(tx.amount_cents) : -Number(tx.amount_cents)),
                  0
                );
              const balance = Number(w.balance_cents ?? 0);
              const g = guardiansById.get(String(w.guardian_id));
              return {
                wallet_id: w.id,
                guardian_id: w.guardian_id,
                guardian_name: g ? `${String(g.first_name)} ${String(g.last_name)}` : 'Unknown Guardian',
                currency: w.currency,
                balance_cents: balance,
                ledger_balance_cents: ledger,
                delta_cents: balance - ledger,
              };
            })
            .filter((row) => row.delta_cents !== 0);

          return {
            data: {
              checked_at: new Date().toISOString(),
              drifts,
            },
            error: null,
          };
        }
        case 'get_my_parent_profile': {
          const userId = currentSession?.user.id;
          if (!userId) {
            return { data: null, error: { message: 'PAR_FORBIDDEN: Authentication required' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const guardian = tableRows('guardians').find(
            (g) => g.tenant_id === tenantId && g.user_id === userId
          );
          return { data: guardian ?? null, error: null };
        }
        case 'list_my_children': {
          const userId = currentSession?.user.id;
          if (!userId) {
            return { data: null, error: { message: 'PAR_FORBIDDEN: Authentication required' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const guardian = tableRows('guardians').find(
            (g) => g.tenant_id === tenantId && g.user_id === userId
          );
          if (!guardian) return { data: [], error: null };
          const studentsById = new Map(tableRows('students').map((s) => [String(s.id), s]));
          const branchesById = new Map(tableRows('branches').map((b) => [String(b.id), b]));
          const items = tableRows('guardian_students')
            .filter(
              (gs) =>
                gs.tenant_id === tenantId &&
                gs.guardian_id === guardian.id &&
                !gs.access_revoked_at
            )
            .map((gs) => {
              const s = studentsById.get(String(gs.student_id));
              const b = s ? branchesById.get(String(s.branch_id)) : undefined;
              const canFinance = gs.can_view_finance !== false;
              const outstandingBalance = canFinance
                ? tableRows('invoices')
                    .filter(
                      (i) =>
                        i.tenant_id === tenantId &&
                        i.student_id === gs.student_id &&
                        i.status !== 'VOID'
                    )
                    .reduce(
                      (sum, i) =>
                        sum + Math.max(0, Number(i.total_amount ?? 0) - Number(i.paid_amount ?? 0)),
                      0
                    )
                : null;
              return {
                student_id: gs.student_id,
                admission_number: String(s?.admission_number ?? ''),
                first_name: String(s?.first_name ?? ''),
                last_name: String(s?.last_name ?? ''),
                status: s?.status ?? 'ACTIVE',
                branch_id: String(s?.branch_id ?? ''),
                branch_name: String(b?.name ?? 'Main Branch'),
                relationship: gs.relationship,
                is_primary_communication: Boolean(gs.is_primary_communication),
                is_primary_fee_payer: Boolean(gs.is_primary_fee_payer),
                can_view_grades: gs.can_view_grades !== false,
                can_view_attendance: gs.can_view_attendance !== false,
                can_view_finance: canFinance,
                can_view_behavior: gs.can_view_behavior !== false,
                is_financial_guardian: Boolean(gs.is_financial_guardian),
                outstanding_balance: outstandingBalance,
                currency: canFinance ? String(b?.currency ?? 'KES') : null,
              };
            })
            .sort((a, b) => a.first_name.localeCompare(b.first_name));
          return { data: items, error: null };
        }
        case 'get_my_child_detail': {
          const userId = currentSession?.user.id;
          if (!userId) {
            return { data: null, error: { message: 'PAR_FORBIDDEN: Authentication required' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const studentId = String(params.p_student_id ?? '');
          const guardian = tableRows('guardians').find(
            (g) => g.tenant_id === tenantId && g.user_id === userId
          );
          if (!guardian) {
            return { data: null, error: { message: 'PAR_FORBIDDEN: Guardian profile not found' } };
          }
          const link = tableRows('guardian_students').find(
            (gs) =>
              gs.tenant_id === tenantId &&
              gs.guardian_id === guardian.id &&
              gs.student_id === studentId &&
              !gs.access_revoked_at
          );
          if (!link) {
            return { data: null, error: { message: 'PAR_FORBIDDEN: You do not have active access to this student' } };
          }
          const student = tableRows('students').find(
            (s) => s.tenant_id === tenantId && s.id === studentId
          );
          if (!student) {
            return { data: null, error: { message: 'PAR_FORBIDDEN: Student not found' } };
          }
          const branch = tableRows('branches').find((b) => b.id === student.branch_id);
          const yearsById = new Map(tableRows('academic_years').map((y) => [String(y.id), y]));
          const gradesById = new Map(tableRows('grade_levels').map((g) => [String(g.id), g]));
          const roomsById = new Map(tableRows('classrooms').map((c) => [String(c.id), c]));
          const enrollments = tableRows('enrollments')
            .filter((e) => e.tenant_id === tenantId && e.student_id === studentId)
            .map((e) => ({
              id: e.id,
              academic_year: String(yearsById.get(String(e.academic_year_id))?.name ?? 'Current Year'),
              grade_level: String(gradesById.get(String(e.grade_level_id))?.name ?? 'Grade'),
              classroom: roomsById.get(String(e.classroom_id))?.name
                ? String(roomsById.get(String(e.classroom_id))?.name)
                : null,
              enrolled_at: e.enrolled_at,
              is_active: Boolean(e.is_active),
            }));
          const canFinance = link.can_view_finance !== false;
          const invoices = canFinance
            ? tableRows('invoices')
                .filter((i) => i.tenant_id === tenantId && i.student_id === studentId)
                .map((i) => ({
                  id: i.id,
                  invoice_number: i.invoice_number,
                  currency: i.currency,
                  total_amount: i.total_amount,
                  paid_amount: i.paid_amount,
                  status: i.status,
                  due_date: i.due_date,
                  created_at: i.created_at,
                }))
            : [];
          return {
            data: {
              student: {
                id: student.id,
                admission_number: student.admission_number,
                first_name: student.first_name,
                last_name: student.last_name,
                date_of_birth: student.date_of_birth,
                gender: student.gender,
                status: student.status,
                branch_name: String(branch?.name ?? 'Main Branch'),
                currency: String(branch?.currency ?? 'KES'),
              },
              link: {
                relationship: link.relationship,
                is_primary_communication: Boolean(link.is_primary_communication),
                is_primary_fee_payer: Boolean(link.is_primary_fee_payer),
                can_view_grades: link.can_view_grades !== false,
                can_view_attendance: link.can_view_attendance !== false,
                can_view_finance: canFinance,
                can_view_behavior: link.can_view_behavior !== false,
                is_financial_guardian: Boolean(link.is_financial_guardian),
              },
              enrollments,
              invoices,
            },
            error: null,
          };
        }
        case 'get_primary_fee_payer': {
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const studentId = String(params.p_student_id ?? '');
          const link = tableRows('guardian_students').find(
            (gs) =>
              gs.tenant_id === tenantId &&
              gs.student_id === studentId &&
              Boolean(gs.is_primary_fee_payer) &&
              !gs.access_revoked_at
          );
          if (!link) {
            return { data: null, error: { message: 'PAR_NO_PRIMARY_FEE_PAYER: This student has no primary fee payer' } };
          }
          const g = tableRows('guardians').find(
            (item) => item.tenant_id === tenantId && item.id === link.guardian_id
          );
          return {
            data: {
              parent_id: link.guardian_id,
              user_id: g?.user_id ?? null,
              first_name: g?.first_name ?? '',
              last_name: g?.last_name ?? '',
            },
            error: null,
          };
        }
        case 'list_guardians_for_student': {
          const userId = currentSession?.user.id;
          const profile = tableRows('profiles').find((p) => p.id === userId);
          const canRead = Boolean(
            profile &&
              (profile.is_platform_admin ||
                profile.role === 'admin' ||
                tableRows('user_branch_roles').some((ubr) => {
                  if (ubr.user_id !== profile.id) return false;
                  const role = tableRows('roles').find((r) => r.id === ubr.role_id);
                  return (
                    Array.isArray(role?.permissions) &&
                    (role.permissions.includes('students') ||
                      role.permissions.includes('finance') ||
                      role.permissions.includes('invoices'))
                  );
                }))
          );
          if (!canRead) {
            return { data: null, error: { message: 'PAR_FORBIDDEN: You do not have permission to manage guardians' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const studentId = String(params.p_student_id ?? '');
          const student = tableRows('students').find(
            (s) => s.tenant_id === tenantId && s.id === studentId
          );
          if (!student) {
            return { data: null, error: { message: 'PAR_FORBIDDEN: Student not found in current school' } };
          }
          const guardiansById = new Map(tableRows('guardians').map((g) => [String(g.id), g]));
          const links = tableRows('guardian_students')
            .filter((gs) => gs.tenant_id === tenantId && gs.student_id === studentId)
            .map((gs): Row => ({
              ...gs,
              guardian: guardiansById.get(String(gs.guardian_id)) ?? null,
            }))
            .filter((gs) => Boolean(gs.guardian))
            .sort((a, b) => {
              const ar = a.access_revoked_at ? 1 : 0;
              const br = b.access_revoked_at ? 1 : 0;
              if (ar !== br) return ar - br;
              if (Boolean(b.is_primary_fee_payer) !== Boolean(a.is_primary_fee_payer)) {
                return Number(Boolean(b.is_primary_fee_payer)) - Number(Boolean(a.is_primary_fee_payer));
              }
              return Number(Boolean(b.is_primary_communication)) - Number(Boolean(a.is_primary_communication));
            });

          const hasFeePayer = links.some((l) => Boolean(l.is_primary_fee_payer) && !l.access_revoked_at);
          const hasPrimaryComm = links.some((l) => Boolean(l.is_primary_communication) && !l.access_revoked_at);

          return {
            data: {
              student: {
                id: student.id,
                tenant_id: student.tenant_id,
                branch_id: student.branch_id,
                admission_number: student.admission_number,
                first_name: student.first_name,
                last_name: student.last_name,
                status: student.status,
              },
              links,
              has_primary_fee_payer: hasFeePayer,
              has_primary_communication: hasPrimaryComm,
            },
            error: null,
          };
        }
        case 'list_admin_parents': {
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const search = String(params.p_search ?? '').trim().toLowerCase();
          const limit = Math.min(Math.max(Number(params.p_limit ?? 25), 1), 100);
          const offset = Math.max(Number(params.p_offset ?? 0), 0);
          const walletsByGuardian = new Map(
            tableRows('wallets')
              .filter((w) => w.tenant_id === tenantId)
              .map((w) => [String(w.guardian_id), w])
          );
          const links = tableRows('guardian_students').filter(
            (gs) => gs.tenant_id === tenantId && !gs.access_revoked_at
          );
          const filtered = tableRows('guardians')
            .filter((g) => g.tenant_id === tenantId)
            .filter((g) => {
              if (!search) return true;
              const hay = `${String(g.first_name)} ${String(g.last_name)} ${String(g.phone ?? '')} ${String(g.email ?? '')}`.toLowerCase();
              return hay.includes(search);
            })
            .map((g): Row => {
              const gLinks = links.filter((gs) => gs.guardian_id === g.id);
              const wallet = walletsByGuardian.get(String(g.id));
              return {
                ...g,
                active_children_count: gLinks.length,
                fee_payer_count: gLinks.filter((gs) => Boolean(gs.is_primary_fee_payer)).length,
                wallet_balance_cents: Number(wallet?.balance_cents ?? 0),
                wallet_currency: String(wallet?.currency ?? 'KES'),
              };
            })
            .sort((a, b) =>
              String(a.last_name).localeCompare(String(b.last_name)) ||
              String(a.first_name).localeCompare(String(b.first_name))
            );
          return {
            data: {
              items: filtered.slice(offset, offset + limit),
              total_count: filtered.length,
            },
            error: null,
          };
        }
        case 'get_admin_parent_detail': {
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const parentId = String(params.p_parent_id ?? '');
          const guardian = tableRows('guardians').find(
            (g) => g.tenant_id === tenantId && g.id === parentId
          );
          if (!guardian) {
            return { data: null, error: { message: 'PAR_FORBIDDEN: Guardian not found' } };
          }
          const wallet =
            tableRows('wallets').find(
              (w) => w.tenant_id === tenantId && w.guardian_id === parentId
            ) ?? null;
          const studentsById = new Map(tableRows('students').map((s) => [String(s.id), s]));
          const children = tableRows('guardian_students')
            .filter((gs) => gs.tenant_id === tenantId && gs.guardian_id === parentId)
            .map((gs): Row => {
              const st = studentsById.get(String(gs.student_id));
              return {
                ...gs,
                student: {
                  id: st?.id ?? gs.student_id,
                  tenant_id: st?.tenant_id ?? tenantId,
                  branch_id: st?.branch_id ?? '',
                  admission_number: st?.admission_number ?? '',
                  first_name: st?.first_name ?? 'Student',
                  last_name: st?.last_name ?? '',
                  status: st?.status ?? 'ACTIVE',
                },
              };
            })
            .sort((a, b) => Number(Boolean(a.access_revoked_at)) - Number(Boolean(b.access_revoked_at)));
          return {
            data: { guardian, wallet, children },
            error: null,
          };
        }
        case 'create_guardian_profile': {
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const userId = currentSession?.user.id ?? null;
          const nowIso = new Date().toISOString();
          const newGuardian: Row = {
            id: nextId('46000001'),
            tenant_id: tenantId,
            user_id: params.p_user_id ?? null,
            first_name: String(params.p_first_name ?? '').trim(),
            last_name: String(params.p_last_name ?? '').trim(),
            phone: String(params.p_phone ?? '').trim(),
            email: String(params.p_email ?? '').trim(),
            occupation: params.p_occupation ? String(params.p_occupation).trim() : null,
            employer: params.p_employer ? String(params.p_employer).trim() : null,
            address: params.p_address ? String(params.p_address).trim() : null,
            created_at: nowIso,
            updated_at: nowIso,
          };
          tableRows('guardians').push(newGuardian);
          const branch = tableRows('branches').find((b) => b.tenant_id === tenantId);
          tableRows('wallets').push({
            id: nextId('45000001'),
            tenant_id: tenantId,
            guardian_id: newGuardian.id,
            currency: String(branch?.currency ?? 'KES'),
            balance_cents: 0,
            low_balance_threshold_cents: 500000,
            last_transaction_at: null,
            created_at: nowIso,
            updated_at: nowIso,
          });
          tableRows('audit_logs').unshift({
            id: nextId('b0000001'),
            tenant_id: tenantId,
            branch_id: null,
            actor_id: userId,
            action: 'PARENT_CREATED',
            entity_type: 'ParentProfile',
            entity_id: newGuardian.id,
            old_values: null,
            new_values: {
              first_name: newGuardian.first_name,
              last_name: newGuardian.last_name,
              email: newGuardian.email,
            },
            ip_address: '127.0.0.1',
            created_at: nowIso,
          });
          return { data: newGuardian, error: null };
        }
        case 'update_guardian_profile': {
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const parentId = String(params.p_parent_id ?? '');
          const guardian = tableRows('guardians').find(
            (g) => g.tenant_id === tenantId && g.id === parentId
          );
          if (!guardian) {
            return { data: null, error: { message: 'PAR_FORBIDDEN: Guardian profile not found' } };
          }
          if (params.p_first_name) guardian.first_name = String(params.p_first_name).trim();
          if (params.p_last_name) guardian.last_name = String(params.p_last_name).trim();
          if (params.p_phone !== undefined && params.p_phone !== null) {
            guardian.phone = String(params.p_phone).trim();
          }
          if (params.p_email !== undefined && params.p_email !== null) {
            guardian.email = String(params.p_email).trim();
          }
          if (params.p_occupation !== undefined) {
            guardian.occupation = params.p_occupation ? String(params.p_occupation).trim() : null;
          }
          if (params.p_employer !== undefined) {
            guardian.employer = params.p_employer ? String(params.p_employer).trim() : null;
          }
          if (params.p_address !== undefined) {
            guardian.address = params.p_address ? String(params.p_address).trim() : null;
          }
          guardian.updated_at = new Date().toISOString();
          return { data: { ...guardian }, error: null };
        }
        case 'link_guardian': {
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const userId = currentSession?.user.id ?? null;
          const studentId = String(params.p_student_id ?? '');
          const parentId = String(params.p_parent_id ?? '');
          const existing = tableRows('guardian_students').find(
            (gs) =>
              gs.tenant_id === tenantId &&
              gs.student_id === studentId &&
              gs.guardian_id === parentId &&
              !gs.access_revoked_at
          );
          if (existing) {
            const ageMs = Date.now() - new Date(String(existing.created_at)).getTime();
            if (ageMs <= 5000) {
              return { data: existing, error: null };
            }
            return { data: null, error: { message: 'PAR_LINK_EXISTS: This guardian is already linked to this student' } };
          }
          const isFeePayer = Boolean(params.p_is_primary_fee_payer);
          const isPrimaryComm = Boolean(params.p_is_primary_communication);
          if (isFeePayer) {
            for (const row of tableRows('guardian_students')) {
              if (row.tenant_id === tenantId && row.student_id === studentId && !row.access_revoked_at) {
                row.is_primary_fee_payer = false;
                row.is_primary = Boolean(row.is_primary_communication);
              }
            }
          }
          if (isPrimaryComm) {
            for (const row of tableRows('guardian_students')) {
              if (row.tenant_id === tenantId && row.student_id === studentId && !row.access_revoked_at) {
                row.is_primary_communication = false;
                row.is_primary = Boolean(row.is_primary_fee_payer);
              }
            }
          }
          const nowIso = new Date().toISOString();
          const created: Row = {
            id: nextId('47000001'),
            tenant_id: tenantId,
            guardian_id: parentId,
            student_id: studentId,
            relationship: String(params.p_relationship ?? 'GUARDIAN').toUpperCase(),
            is_primary: isFeePayer || isPrimaryComm,
            is_primary_communication: isPrimaryComm,
            is_primary_fee_payer: isFeePayer,
            can_view_grades: params.p_can_view_grades !== false,
            can_view_attendance: params.p_can_view_attendance !== false,
            can_view_finance: params.p_can_view_finance !== false,
            can_view_behavior: params.p_can_view_behavior !== false,
            is_financial_guardian: Boolean(params.p_is_financial_guardian) || isFeePayer,
            access_revoked_at: null,
            revoked_reason: null,
            created_at: nowIso,
          };
          tableRows('guardian_students').push(created);
          tableRows('audit_logs').unshift({
            id: nextId('b0000001'),
            tenant_id: tenantId,
            branch_id: null,
            actor_id: userId,
            action: 'PARENT_LINKED',
            entity_type: 'StudentParent',
            entity_id: created.id,
            old_values: null,
            new_values: { student_id: studentId, guardian_id: parentId, relationship: created.relationship },
            ip_address: '127.0.0.1',
            created_at: nowIso,
          });
          return { data: created, error: null };
        }
        case 'update_guardian_flags': {
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const studentId = String(params.p_student_id ?? '');
          const parentId = String(params.p_parent_id ?? '');
          const link = tableRows('guardian_students').find(
            (gs) =>
              gs.tenant_id === tenantId &&
              gs.student_id === studentId &&
              gs.guardian_id === parentId &&
              !gs.access_revoked_at
          );
          if (!link) {
            const revoked = tableRows('guardian_students').find(
              (gs) =>
                gs.tenant_id === tenantId &&
                gs.student_id === studentId &&
                gs.guardian_id === parentId &&
                Boolean(gs.access_revoked_at)
            );
            if (revoked) {
              return { data: null, error: { message: 'PAR_LINK_REVOKED: Revoked links cannot be modified' } };
            }
            return { data: null, error: { message: 'PAR_FORBIDDEN: Guardian link not found' } };
          }
          if (params.p_can_view_grades !== null && params.p_can_view_grades !== undefined) {
            link.can_view_grades = Boolean(params.p_can_view_grades);
          }
          if (params.p_can_view_attendance !== null && params.p_can_view_attendance !== undefined) {
            link.can_view_attendance = Boolean(params.p_can_view_attendance);
          }
          if (params.p_can_view_finance !== null && params.p_can_view_finance !== undefined) {
            link.can_view_finance = Boolean(params.p_can_view_finance);
          }
          if (params.p_can_view_behavior !== null && params.p_can_view_behavior !== undefined) {
            link.can_view_behavior = Boolean(params.p_can_view_behavior);
          }
          if (params.p_is_financial_guardian !== null && params.p_is_financial_guardian !== undefined) {
            link.is_financial_guardian = Boolean(params.p_is_financial_guardian);
          }
          return { data: { ...link }, error: null };
        }
        case 'transfer_primary_role': {
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const studentId = String(params.p_student_id ?? '');
          const role = String(params.p_role ?? '');
          const toParentId = String(params.p_to_parent_id ?? '');
          const target = tableRows('guardian_students').find(
            (gs) =>
              gs.tenant_id === tenantId &&
              gs.student_id === studentId &&
              gs.guardian_id === toParentId &&
              !gs.access_revoked_at
          );
          if (!target) {
            return { data: null, error: { message: 'PAR_LINK_REVOKED: Target guardian must have an active link' } };
          }
          for (const row of tableRows('guardian_students')) {
            if (row.tenant_id === tenantId && row.student_id === studentId && !row.access_revoked_at) {
              if (role === 'FEE_PAYER') {
                row.is_primary_fee_payer = false;
              } else {
                row.is_primary_communication = false;
              }
              row.is_primary = Boolean(row.is_primary_fee_payer) || Boolean(row.is_primary_communication);
            }
          }
          if (role === 'FEE_PAYER') {
            target.is_primary_fee_payer = true;
            target.is_financial_guardian = true;
          } else {
            target.is_primary_communication = true;
          }
          target.is_primary = true;
          return { data: null, error: null };
        }
        case 'revoke_guardian_access': {
          const userId = currentSession?.user.id;
          const profile = tableRows('profiles').find((p) => p.id === userId);
          if (!profile || (!profile.is_platform_admin && profile.role !== 'admin')) {
            return { data: null, error: { message: 'PAR_FORBIDDEN: Only school administrators can revoke guardian access' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const studentId = String(params.p_student_id ?? '');
          const parentId = String(params.p_parent_id ?? '');
          const reason = String(params.p_reason ?? '').trim();
          const link = tableRows('guardian_students').find(
            (gs) =>
              gs.tenant_id === tenantId &&
              gs.student_id === studentId &&
              gs.guardian_id === parentId &&
              !gs.access_revoked_at
          );
          if (!link) {
            return { data: null, error: { message: 'PAR_LINK_REVOKED: Active guardian link not found' } };
          }
          if (link.is_primary_fee_payer) {
            return { data: null, error: { message: 'PAR_PRIMARY_FEE_PAYER_MUST_TRANSFER: Transfer the fee payer role first' } };
          }
          if (link.is_primary_communication) {
            return { data: null, error: { message: 'PAR_PRIMARY_COMM_MUST_TRANSFER: Transfer the primary contact role first' } };
          }
          const nowIso = new Date().toISOString();
          link.access_revoked_at = nowIso;
          link.revoked_reason = reason;
          link.is_primary = false;
          tableRows('audit_logs').unshift({
            id: nextId('b0000001'),
            tenant_id: tenantId,
            branch_id: null,
            actor_id: userId,
            action: 'UPDATE',
            entity_type: 'StudentParent',
            entity_id: link.id,
            old_values: { access_revoked_at: null },
            new_values: { access_revoked_at: nowIso, reason, student_id: studentId, guardian_id: parentId },
            ip_address: '127.0.0.1',
            created_at: nowIso,
          });
          return { data: null, error: null };
        }
        case 'unlink_guardian': {
          const userId = currentSession?.user.id;
          const profile = tableRows('profiles').find((p) => p.id === userId);
          if (!profile?.is_platform_admin) {
            return { data: null, error: { message: 'PAR_FORBIDDEN: Only platform administrators can hard-unlink guardians' } };
          }
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const studentId = String(params.p_student_id ?? '');
          const parentId = String(params.p_parent_id ?? '');
          const hasRecords =
            tableRows('invoices').some(
              (i) => i.tenant_id === tenantId && i.student_id === studentId && i.status !== 'VOID'
            ) ||
            tableRows('wallet_transactions').some(
              (wt) => wt.tenant_id === tenantId && wt.guardian_id === parentId
            );
          if (hasRecords) {
            return { data: null, error: { message: 'PAR_HARD_UNLINK_FORBIDDEN: Records exist — revoke access instead' } };
          }
          db.guardian_students = tableRows('guardian_students').filter(
            (gs) => !(gs.tenant_id === tenantId && gs.student_id === studentId && gs.guardian_id === parentId)
          );
          return { data: null, error: null };
        }
        case 'reconcile_guardians': {
          const tenantId = activeTenantId ?? DEMO_TENANT_ID;
          const activeStudents = tableRows('students').filter(
            (s) => s.tenant_id === tenantId && s.status === 'ACTIVE'
          );
          const links = tableRows('guardian_students').filter(
            (gs) => gs.tenant_id === tenantId && !gs.access_revoked_at
          );
          const missingFeePayer = activeStudents
            .filter((st) => !links.some((gs) => gs.student_id === st.id && Boolean(gs.is_primary_fee_payer)))
            .map((st) => ({
              student_id: st.id,
              admission_number: st.admission_number,
              student_name: `${String(st.first_name)} ${String(st.last_name)}`,
            }));
          const missingComm = activeStudents
            .filter((st) => !links.some((gs) => gs.student_id === st.id && Boolean(gs.is_primary_communication)))
            .map((st) => ({
              student_id: st.id,
              admission_number: st.admission_number,
              student_name: `${String(st.first_name)} ${String(st.last_name)}`,
            }));
          return {
            data: {
              checked_at: new Date().toISOString(),
              missing_primary_fee_payer: missingFeePayer,
              missing_primary_communication: missingComm,
            },
            error: null,
          };
        }
        case 'mock_fulfill_stripe_payment_order': {
          const orderId = String(params.p_payment_order_id ?? '');
          const paymentMethodType = String(params.p_payment_method_type ?? 'link');
          const order = tableRows('stripe_payment_orders').find((o) => o.id === orderId);
          if (!order) {
            return { data: null, error: { message: 'Stripe payment order not found' } };
          }
          if (order.status === 'SUCCEEDED') {
            return { data: order, error: null };
          }
          const nowIso = new Date().toISOString();
          order.status = 'SUCCEEDED';
          order.fulfilled_at = nowIso;
          order.updated_at = nowIso;
          order.payment_method_type = paymentMethodType;
          order.stripe_payment_intent_id = order.stripe_payment_intent_id ?? `pi_mock_${orderId.slice(0, 8)}`;
          order.stripe_charge_id = order.stripe_charge_id ?? `ch_mock_${orderId.slice(0, 8)}`;

          const purpose = String(order.purpose);
          const tenantId = String(order.tenant_id);
          const amountCents = Number(order.gross_amount_cents ?? 0);

          if (purpose === 'INVOICE') {
            const inv = tableRows('invoices').find((i) => i.id === order.target_entity_id);
            if (inv) {
              const amountMajor = Math.round(amountCents) / 100;
              const nextPaid = Math.min(
                Number(inv.total_amount ?? 0),
                Math.round((Number(inv.paid_amount ?? 0) + amountMajor) * 100) / 100
              );
              inv.paid_amount = nextPaid;
              inv.status = nextPaid >= Number(inv.total_amount ?? 0) ? 'PAID' : 'PARTIALLY_PAID';
              const journalId = nextId('f4000001');
              const entryCount = tableRows('journal_entries').length + 1;
              tableRows('journal_entries').unshift({
                id: journalId,
                tenant_id: tenantId,
                branch_id: inv.branch_id ?? DEMO_BRANCH_1_ID,
                entry_no: `JRN-${String(entryCount).padStart(8, '0')}`,
                entry_date: nowIso.slice(0, 10),
                period_id: uid('f1000001', 1),
                source_type: 'FEE_PAYMENT',
                source_id: order.id,
                description: `Stripe online payment for invoice ${String(inv.invoice_number ?? '')}`,
                status: 'POSTED',
                reversed_by_entry_id: null,
                created_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
                approved_by: null,
                posted_at: nowIso,
              });
              tableRows('journal_lines').push(
                {
                  id: nextId('f5000001'),
                  tenant_id: tenantId,
                  entry_id: journalId,
                  account_id: uid('f2000001', 9),
                  cost_centre_id: null,
                  debit: amountMajor,
                  credit: 0,
                  memo: 'Stripe clearing receipt',
                  created_at: nowIso,
                },
                {
                  id: nextId('f5000001'),
                  tenant_id: tenantId,
                  entry_id: journalId,
                  account_id: uid('f2000001', 5),
                  cost_centre_id: null,
                  debit: 0,
                  credit: amountMajor,
                  memo: 'Reduce fees receivable',
                  created_at: nowIso,
                }
              );
              tableRows('fee_payments').unshift({
                id: order.id,
                tenant_id: tenantId,
                branch_id: inv.branch_id ?? DEMO_BRANCH_1_ID,
                invoice_id: inv.id,
                amount: amountMajor,
                method: 'STRIPE',
                reference: String(order.stripe_payment_intent_id),
                paid_at: nowIso,
                received_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
                journal_entry_id: journalId,
                created_at: nowIso,
              });
              syncLibraryFinesForInvoice(inv, nowIso);
            }
          } else if (purpose === 'WALLET_TOPUP') {
            const guardianId = String(order.target_entity_id);
            let wallet = tableRows('wallets').find(
              (w) => w.tenant_id === tenantId && w.guardian_id === guardianId
            );
            if (!wallet) {
              wallet = {
                id: nextId('46000001'),
                tenant_id: tenantId,
                guardian_id: guardianId,
                currency: String(order.currency ?? 'KES'),
                balance_cents: 0,
                low_balance_threshold_cents: 500000,
                last_transaction_at: nowIso,
                created_at: nowIso,
                updated_at: nowIso,
              };
              tableRows('wallets').push(wallet);
            }
            const nextBal = Number(wallet.balance_cents ?? 0) + amountCents;
            wallet.balance_cents = nextBal;
            wallet.last_transaction_at = nowIso;
            wallet.updated_at = nowIso;
            tableRows('wallet_transactions').unshift({
              id: nextId('48000001'),
              tenant_id: tenantId,
              wallet_id: wallet.id,
              guardian_id: guardianId,
              type: 'CREDIT',
              amount_cents: amountCents,
              balance_after_cents: nextBal,
              description: `Online wallet top-up (${paymentMethodType})`,
              reason_code: 'STRIPE_TOPUP',
              related_payment_id: null,
              related_invoice_id: null,
              actor_id: currentSession?.user.id ?? DEMO_GUARDIAN_USER_ID,
              idempotency_key: `stripe_order:${String(order.id)}`,
              created_at: nowIso,
            });
          } else if (purpose === 'LIBRARY_FINE') {
            const loan = tableRows('library_loans').find((l) => l.id === order.target_entity_id);
            if (loan) {
              loan.fine_paid = true;
              loan.fine_payment_order_id = order.id;
              if (Number(loan.fine_amount ?? 0) <= 0) {
                loan.fine_amount = Math.round(amountCents) / 100;
              }
              loan.updated_at = nowIso;
            }
            for (const fine of tableRows('library_fines')) {
              if (fine.id === order.target_entity_id || fine.loan_id === order.target_entity_id) {
                fine.status = 'PAID';
                fine.updated_at = nowIso;
                settleInvoiceLinkedToFine(
                  fine,
                  'STRIPE',
                  uid('f2000001', 9),
                  String(order.stripe_payment_intent_id ?? order.id),
                  String(order.id),
                  nowIso
                );
              }
            }
          } else if (purpose === 'ACTIVITY_EVENT') {
            const part = tableRows('activity_event_participants').find(
              (p) => p.id === order.target_entity_id
            );
            if (part) {
              part.fee_paid = true;
              part.payment_order_id = order.id;
            }
          } else if (purpose === 'TENANT_SUBSCRIPTION') {
            const meta = (order.metadata ?? {}) as Row;
            const tier = String(meta.tier ?? 'CAMPUS_CORE');
            const interval = String(meta.billing_interval ?? 'month');
            const sub = tableRows('tenant_subscriptions').find((s) => s.tenant_id === tenantId);
            const periodEnd = new Date(
              Date.now() + (interval === 'year' ? 365 : 30) * 86_400_000
            ).toISOString();
            if (sub) {
              sub.tier = tier;
              sub.billing_interval = interval;
              sub.status = 'ACTIVE';
              sub.current_period_start = nowIso;
              sub.current_period_end = periodEnd;
              sub.updated_at = nowIso;
            } else {
              tableRows('tenant_subscriptions').push({
                id: nextId('f9000001'),
                tenant_id: tenantId,
                tier,
                billing_interval: interval,
                status: 'ACTIVE',
                stripe_customer_account_id: 'acct_mock_acacia_01',
                stripe_subscription_id: `sub_mock_${orderId.slice(0, 8)}`,
                stripe_price_id: `price_mock_${tier.toLowerCase()}_${interval}`,
                current_period_start: nowIso,
                current_period_end: periodEnd,
                cancel_at_period_end: false,
                created_at: nowIso,
                updated_at: nowIso,
              });
            }
          }

          return { data: { ...order }, error: null };
        }
        case 'mock_fulfill_jenga_payment_request': {
          const requestId = String(params.p_payment_request_id ?? '');
          const outcome = String(params.p_outcome ?? 'SUCCEEDED');
          const reqRow = tableRows('jenga_payment_requests').find((r) => r.id === requestId);
          if (!reqRow) {
            return { data: null, error: { message: 'Jenga payment request not found' } };
          }
          if (reqRow.status === 'SUCCEEDED') {
            return { data: { ...reqRow }, error: null };
          }
          const nowIso = new Date().toISOString();
          if (outcome === 'CANCELED' || outcome === 'FAILED') {
            reqRow.status = outcome;
            reqRow.failure_reason =
              outcome === 'CANCELED'
                ? 'M-Pesa prompt was cancelled on the customer handset.'
                : 'M-Pesa STK transaction failed.';
            reqRow.updated_at = nowIso;
            return { data: { ...reqRow }, error: null };
          }

          reqRow.status = 'SUCCEEDED';
          reqRow.telco_reference = reqRow.telco_reference ?? `SH${requestId.slice(0, 8).toUpperCase()}`;
          reqRow.debited_amount = Math.round(Number(reqRow.amount_cents ?? 0)) / 100;
          reqRow.charge_amount = 0;
          reqRow.fulfilled_at = nowIso;
          reqRow.updated_at = nowIso;

          const purpose = String(reqRow.purpose);
          const tenantId = String(reqRow.tenant_id);
          const amountCents = Number(reqRow.amount_cents ?? 0);

          if (purpose === 'INVOICE') {
            const inv = tableRows('invoices').find((i) => i.id === reqRow.target_entity_id);
            if (inv) {
              const amountMajor = Math.round(amountCents) / 100;
              const nextPaid = Math.min(
                Number(inv.total_amount ?? 0),
                Math.round((Number(inv.paid_amount ?? 0) + amountMajor) * 100) / 100
              );
              inv.paid_amount = nextPaid;
              inv.status = nextPaid >= Number(inv.total_amount ?? 0) ? 'PAID' : 'PARTIALLY_PAID';
              const journalId = nextId('f4000001');
              const entryCount = tableRows('journal_entries').length + 1;
              tableRows('journal_entries').unshift({
                id: journalId,
                tenant_id: tenantId,
                branch_id: inv.branch_id ?? DEMO_BRANCH_1_ID,
                entry_no: `JRN-${String(entryCount).padStart(8, '0')}`,
                entry_date: nowIso.slice(0, 10),
                period_id: uid('f1000001', 1),
                source_type: 'FEE_PAYMENT',
                source_id: reqRow.id,
                description: `Jenga M-Pesa STK payment for invoice ${String(inv.invoice_number ?? '')}`,
                status: 'POSTED',
                reversed_by_entry_id: null,
                created_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
                approved_by: null,
                posted_at: nowIso,
              });
              tableRows('journal_lines').push(
                {
                  id: nextId('f5000001'),
                  tenant_id: tenantId,
                  entry_id: journalId,
                  account_id: uid('f2000001', 3),
                  cost_centre_id: null,
                  debit: amountMajor,
                  credit: 0,
                  memo: 'M-Pesa clearing receipt (Jenga)',
                  created_at: nowIso,
                },
                {
                  id: nextId('f5000001'),
                  tenant_id: tenantId,
                  entry_id: journalId,
                  account_id: uid('f2000001', 5),
                  cost_centre_id: null,
                  debit: 0,
                  credit: amountMajor,
                  memo: 'Reduce fees receivable',
                  created_at: nowIso,
                }
              );
              tableRows('fee_payments').unshift({
                id: reqRow.id,
                tenant_id: tenantId,
                branch_id: inv.branch_id ?? DEMO_BRANCH_1_ID,
                invoice_id: inv.id,
                amount: amountMajor,
                method: 'MPESA',
                reference: String(reqRow.telco_reference),
                paid_at: nowIso,
                received_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
                journal_entry_id: journalId,
                created_at: nowIso,
              });
              syncLibraryFinesForInvoice(inv, nowIso);
            }
          } else if (purpose === 'WALLET_TOPUP') {
            const guardianId = String(reqRow.target_entity_id);
            let wallet = tableRows('wallets').find(
              (w) => w.tenant_id === tenantId && w.guardian_id === guardianId
            );
            if (!wallet) {
              wallet = {
                id: nextId('46000001'),
                tenant_id: tenantId,
                guardian_id: guardianId,
                currency: String(reqRow.currency ?? 'KES'),
                balance_cents: 0,
                low_balance_threshold_cents: 500000,
                last_transaction_at: nowIso,
                created_at: nowIso,
                updated_at: nowIso,
              };
              tableRows('wallets').push(wallet);
            }
            const nextBal = Number(wallet.balance_cents ?? 0) + amountCents;
            wallet.balance_cents = nextBal;
            wallet.last_transaction_at = nowIso;
            wallet.updated_at = nowIso;
            tableRows('wallet_transactions').unshift({
              id: nextId('48000001'),
              tenant_id: tenantId,
              wallet_id: wallet.id,
              guardian_id: guardianId,
              type: 'CREDIT',
              amount_cents: amountCents,
              balance_after_cents: nextBal,
              description: `M-Pesa ${String(reqRow.telco ?? 'Safaricom')} wallet top-up (${String(reqRow.telco_reference)})`,
              reason_code: 'MPESA_TOPUP',
              related_payment_id: null,
              related_invoice_id: null,
              actor_id: currentSession?.user.id ?? DEMO_GUARDIAN_USER_ID,
              idempotency_key: `jenga_request:${String(reqRow.id)}`,
              created_at: nowIso,
            });
          } else if (purpose === 'LIBRARY_FINE') {
            const loan = tableRows('library_loans').find((l) => l.id === reqRow.target_entity_id);
            if (loan) {
              loan.fine_paid = true;
              loan.fine_payment_order_id = reqRow.id;
              if (Number(loan.fine_amount ?? 0) <= 0) {
                loan.fine_amount = Math.round(amountCents) / 100;
              }
              loan.updated_at = nowIso;
            }
            for (const fine of tableRows('library_fines')) {
              if (fine.id === reqRow.target_entity_id || fine.loan_id === reqRow.target_entity_id) {
                fine.status = 'PAID';
                fine.updated_at = nowIso;
                settleInvoiceLinkedToFine(
                  fine,
                  'MPESA',
                  uid('f2000001', 3),
                  String(reqRow.telco_reference ?? reqRow.id),
                  String(reqRow.id),
                  nowIso
                );
              }
            }
          } else if (purpose === 'ACTIVITY_EVENT') {
            const part = tableRows('activity_event_participants').find(
              (p) => p.id === reqRow.target_entity_id
            );
            if (part) {
              part.fee_paid = true;
              part.payment_order_id = reqRow.id;
            }
          }

          return { data: { ...reqRow }, error: null };
        }
        case 'mock_fulfill_daraja_stk_request': {
          const stkRequestId = String(params.p_stk_request_id ?? '');
          const outcome = String(params.p_outcome ?? 'SUCCEEDED');
          const reqRow = tableRows('daraja_stk_requests').find((r) => r.id === stkRequestId);
          if (!reqRow) {
            return { data: null, error: { message: 'Daraja STK request not found' } };
          }
          if (reqRow.status === 'SUCCEEDED') {
            return { data: { ...reqRow }, error: null };
          }
          const nowIso = new Date().toISOString();
          if (outcome === 'CANCELED' || outcome === 'FAILED') {
            reqRow.status = outcome;
            reqRow.result_code = outcome === 'CANCELED' ? '1032' : '1';
            reqRow.result_desc =
              outcome === 'CANCELED'
                ? 'Request cancelled by user on M-Pesa PIN prompt.'
                : 'Insufficient balance on subscriber M-Pesa account.';
            reqRow.updated_at = nowIso;
            return { data: { ...reqRow }, error: null };
          }

          reqRow.status = 'SUCCEEDED';
          reqRow.result_code = '0';
          reqRow.result_desc = 'The service request is processed successfully.';
          reqRow.mpesa_receipt_number =
            reqRow.mpesa_receipt_number ?? `SJ${stkRequestId.slice(0, 8).toUpperCase()}`;
          reqRow.fulfilled_at = nowIso;
          reqRow.updated_at = nowIso;

          const purpose = String(reqRow.purpose);
          const tenantId = String(reqRow.tenant_id);
          const amountCents = Number(reqRow.amount_cents ?? 0);

          if (purpose === 'INVOICE') {
            const inv = tableRows('invoices').find((i) => i.id === reqRow.target_entity_id);
            if (inv) {
              const amountMajor = Math.round(amountCents) / 100;
              const nextPaid = Math.min(
                Number(inv.total_amount ?? 0),
                Math.round((Number(inv.paid_amount ?? 0) + amountMajor) * 100) / 100
              );
              inv.paid_amount = nextPaid;
              inv.status = nextPaid >= Number(inv.total_amount ?? 0) ? 'PAID' : 'PARTIALLY_PAID';
              const journalId = nextId('f4000001');
              const entryCount = tableRows('journal_entries').length + 1;
              tableRows('journal_entries').unshift({
                id: journalId,
                tenant_id: tenantId,
                branch_id: inv.branch_id ?? DEMO_BRANCH_1_ID,
                entry_no: `JRN-${String(entryCount).padStart(8, '0')}`,
                entry_date: nowIso.slice(0, 10),
                period_id: uid('f1000001', 1),
                source_type: 'FEE_PAYMENT',
                source_id: reqRow.id,
                description: `Safaricom Daraja M-Pesa STK payment for invoice ${String(inv.invoice_number ?? '')}`,
                status: 'POSTED',
                reversed_by_entry_id: null,
                created_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
                approved_by: null,
                posted_at: nowIso,
              });
              tableRows('journal_lines').push(
                {
                  id: nextId('f5000001'),
                  tenant_id: tenantId,
                  entry_id: journalId,
                  account_id: uid('f2000001', 3),
                  cost_centre_id: null,
                  debit: amountMajor,
                  credit: 0,
                  memo: 'M-Pesa Daraja STK receipt',
                  created_at: nowIso,
                },
                {
                  id: nextId('f5000001'),
                  tenant_id: tenantId,
                  entry_id: journalId,
                  account_id: uid('f2000001', 5),
                  cost_centre_id: null,
                  debit: 0,
                  credit: amountMajor,
                  memo: 'Reduce fees receivable',
                  created_at: nowIso,
                }
              );
              tableRows('fee_payments').unshift({
                id: reqRow.id,
                tenant_id: tenantId,
                branch_id: inv.branch_id ?? DEMO_BRANCH_1_ID,
                invoice_id: inv.id,
                amount: amountMajor,
                method: 'MPESA',
                reference: String(reqRow.mpesa_receipt_number),
                paid_at: nowIso,
                received_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
                journal_entry_id: journalId,
                created_at: nowIso,
              });
              syncLibraryFinesForInvoice(inv, nowIso);
            }
          } else if (purpose === 'WALLET_TOPUP') {
            const guardianId = String(reqRow.target_entity_id);
            let wallet = tableRows('wallets').find(
              (w) => w.tenant_id === tenantId && w.guardian_id === guardianId
            );
            if (!wallet) {
              wallet = {
                id: nextId('46000001'),
                tenant_id: tenantId,
                guardian_id: guardianId,
                currency: String(reqRow.currency ?? 'KES'),
                balance_cents: 0,
                low_balance_threshold_cents: 500000,
                last_transaction_at: nowIso,
                created_at: nowIso,
                updated_at: nowIso,
              };
              tableRows('wallets').push(wallet);
            }
            const nextBal = Number(wallet.balance_cents ?? 0) + amountCents;
            wallet.balance_cents = nextBal;
            wallet.last_transaction_at = nowIso;
            wallet.updated_at = nowIso;
            tableRows('wallet_transactions').unshift({
              id: nextId('48000001'),
              tenant_id: tenantId,
              wallet_id: wallet.id,
              guardian_id: guardianId,
              type: 'CREDIT',
              amount_cents: amountCents,
              balance_after_cents: nextBal,
              description: `Safaricom M-Pesa wallet top-up (${String(reqRow.mpesa_receipt_number)})`,
              reason_code: 'MPESA_TOPUP',
              related_payment_id: null,
              related_invoice_id: null,
              actor_id: currentSession?.user.id ?? DEMO_GUARDIAN_USER_ID,
              idempotency_key: `daraja_stk:${String(reqRow.id)}`,
              created_at: nowIso,
            });
          } else if (purpose === 'LIBRARY_FINE') {
            const loan = tableRows('library_loans').find((l) => l.id === reqRow.target_entity_id);
            if (loan) {
              loan.fine_paid = true;
              loan.fine_payment_order_id = reqRow.id;
              if (Number(loan.fine_amount ?? 0) <= 0) {
                loan.fine_amount = Math.round(amountCents) / 100;
              }
              loan.updated_at = nowIso;
            }
            for (const fine of tableRows('library_fines')) {
              if (fine.id === reqRow.target_entity_id || fine.loan_id === reqRow.target_entity_id) {
                fine.status = 'PAID';
                fine.updated_at = nowIso;
                settleInvoiceLinkedToFine(
                  fine,
                  'MPESA',
                  uid('f2000001', 3),
                  String(reqRow.mpesa_receipt_number ?? reqRow.id),
                  String(reqRow.id),
                  nowIso
                );
              }
            }
          } else if (purpose === 'ACTIVITY_EVENT') {
            const part = tableRows('activity_event_participants').find(
              (p) => p.id === reqRow.target_entity_id
            );
            if (part) {
              part.fee_paid = true;
              part.payment_order_id = reqRow.id;
            }
          }

          return { data: { ...reqRow }, error: null };
        }
        case 'mock_simulate_daraja_c2b': {
          const tenantId = String(params.p_tenant_id ?? activeTenantId ?? DEMO_TENANT_ID);
          const config = tableRows('daraja_merchant_configs').find(
            (c) => c.tenant_id === tenantId
          );
          if (!config || !config.is_enabled) {
            return {
              data: null,
              error: { message: 'Safaricom Daraja merchant config is missing or disabled.' },
            };
          }
          const rawPhone = String(params.p_phone_number ?? '').replace(/[\s\-()+]/g, '');
          const msisdn = /^254[17]\d{8}$/.test(rawPhone)
            ? rawPhone
            : /^0[17]\d{8}$/.test(rawPhone)
              ? `254${rawPhone.slice(1)}`
              : /^[17]\d{8}$/.test(rawPhone)
                ? `254${rawPhone}`
                : '';
          if (!msisdn) {
            return {
              data: null,
              error: { message: 'C2B00011: Invalid MSISDN phone number.' },
            };
          }
          const amount = Number(params.p_amount ?? 0);
          if (!Number.isFinite(amount) || amount <= 0) {
            return {
              data: null,
              error: { message: 'C2B00013: Invalid Amount (must be > 0).' },
            };
          }
          const billRef = String(params.p_bill_ref_number ?? '').trim();
          const nameParts = String(params.p_payer_name ?? 'Grace Wanjiku').trim().split(/\s+/);
          const nowIso = new Date().toISOString();
          const transId = `C2B${String(seq).padStart(7, '0')}`;

          let matchedInv = billRef
            ? tableRows('invoices').find(
                (i) =>
                  i.tenant_id === tenantId &&
                  String(i.invoice_number).toLowerCase() === billRef.toLowerCase() &&
                  ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(String(i.status))
              ) ?? null
            : null;

          const matchedStudent = matchedInv
            ? tableRows('students').find((s) => s.id === matchedInv!.student_id) ?? null
            : billRef
              ? tableRows('students').find(
                  (s) =>
                    s.tenant_id === tenantId &&
                    String(s.admission_number).toLowerCase() === billRef.toLowerCase() &&
                    s.status === 'ACTIVE'
                ) ?? null
              : null;

          if (!matchedInv && matchedStudent) {
            matchedInv =
              tableRows('invoices').find(
                (i) =>
                  i.tenant_id === tenantId &&
                  i.student_id === matchedStudent!.id &&
                  ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(String(i.status))
              ) ?? null;
          }

          if (config.c2b_hakikisha_enabled && !matchedInv && !matchedStudent) {
            const rejectedTx: Row = {
              id: nextId('d2b00001'),
              tenant_id: tenantId,
              branch_id: DEMO_BRANCH_1_ID,
              trans_id: transId,
              transaction_type: 'Pay Bill',
              trans_time: nowIso.replace(/\D/g, '').slice(0, 14),
              trans_amount: amount,
              shortcode: config.shortcode,
              bill_ref_number: billRef,
              msisdn,
              payer_first_name: nameParts[0] ?? 'Parent',
              payer_middle_name: null,
              payer_last_name: nameParts[1] ?? null,
              validation_status: 'REJECTED',
              validation_code: 'C2B00012',
              validation_reason: `Account reference "${billRef || 'blank'}" did not match an active admission number or open invoice.`,
              matched_student_id: null,
              matched_invoice_id: null,
              fee_payment_id: null,
              journal_entry_id: null,
              status: 'REJECTED',
              created_at: nowIso,
              updated_at: nowIso,
            };
            tableRows('daraja_c2b_transactions').unshift(rejectedTx);
            return {
              data: {
                validationResultCode: 'C2B00012',
                validationResultDesc: 'Invalid Account Number',
                c2bTransaction: rejectedTx,
              },
              error: null,
            };
          }

          const c2bId = nextId('d2b00001');
          const journalId = nextId('f4000001');
          const entryCount = tableRows('journal_entries').length + 1;
          let feePaymentId: string | null = null;

          if (matchedInv) {
            const outstanding = Math.max(
              0,
              Number(matchedInv.total_amount ?? 0) - Number(matchedInv.paid_amount ?? 0)
            );
            const applyAmt = Math.min(amount, outstanding);
            if (applyAmt > 0) {
              feePaymentId = nextId('f6000001');
              tableRows('journal_entries').unshift({
                id: journalId,
                tenant_id: tenantId,
                branch_id: matchedInv.branch_id ?? DEMO_BRANCH_1_ID,
                entry_no: `JRN-${String(entryCount).padStart(8, '0')}`,
                entry_date: nowIso.slice(0, 10),
                period_id: uid('f1000001', 1),
                source_type: 'FEE_PAYMENT',
                source_id: feePaymentId,
                description: `M-Pesa C2B Paybill receipt ${transId} for ${String(matchedInv.invoice_number)}`,
                status: 'POSTED',
                reversed_by_entry_id: null,
                created_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
                approved_by: null,
                posted_at: nowIso,
              });
              tableRows('journal_lines').push(
                {
                  id: nextId('f5000001'),
                  tenant_id: tenantId,
                  entry_id: journalId,
                  account_id: uid('f2000001', 3),
                  cost_centre_id: null,
                  debit: applyAmt,
                  credit: 0,
                  memo: 'M-Pesa C2B receipt',
                  created_at: nowIso,
                },
                {
                  id: nextId('f5000001'),
                  tenant_id: tenantId,
                  entry_id: journalId,
                  account_id: uid('f2000001', 5),
                  cost_centre_id: null,
                  debit: 0,
                  credit: applyAmt,
                  memo: 'Reduce fees receivable',
                  created_at: nowIso,
                }
              );
              tableRows('fee_payments').unshift({
                id: feePaymentId,
                tenant_id: tenantId,
                branch_id: matchedInv.branch_id ?? DEMO_BRANCH_1_ID,
                invoice_id: matchedInv.id,
                amount: applyAmt,
                method: 'MPESA',
                reference: transId,
                paid_at: nowIso,
                received_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
                journal_entry_id: journalId,
                created_at: nowIso,
              });
              const nextPaid = Number(matchedInv.paid_amount ?? 0) + applyAmt;
              matchedInv.paid_amount = nextPaid;
              matchedInv.status =
                nextPaid >= Number(matchedInv.total_amount ?? 0) ? 'PAID' : 'PARTIALLY_PAID';
            }
          }

          if (!feePaymentId) {
            tableRows('journal_entries').unshift({
              id: journalId,
              tenant_id: tenantId,
              branch_id: DEMO_BRANCH_1_ID,
              entry_no: `JRN-${String(entryCount).padStart(8, '0')}`,
              entry_date: nowIso.slice(0, 10),
              period_id: uid('f1000001', 1),
              source_type: 'FEE_PAYMENT',
              source_id: c2bId,
              description: `M-Pesa C2B Paybill receipt ${transId} (${billRef || 'Unreferenced'})`,
              status: 'POSTED',
              reversed_by_entry_id: null,
              created_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
              approved_by: null,
              posted_at: nowIso,
            });
            tableRows('journal_lines').push(
              {
                id: nextId('f5000001'),
                tenant_id: tenantId,
                entry_id: journalId,
                account_id: uid('f2000001', 3),
                cost_centre_id: null,
                debit: amount,
                credit: 0,
                memo: 'M-Pesa C2B Paybill collection',
                created_at: nowIso,
              },
              {
                id: nextId('f5000001'),
                tenant_id: tenantId,
                entry_id: journalId,
                account_id: uid('f2000001', 4),
                cost_centre_id: null,
                debit: 0,
                credit: amount,
                memo: 'Unallocated M-Pesa receipt suspense',
                created_at: nowIso,
              }
            );
          }

          const confirmedTx: Row = {
            id: c2bId,
            tenant_id: tenantId,
            branch_id: (matchedInv?.branch_id as string | undefined) ?? DEMO_BRANCH_1_ID,
            trans_id: transId,
            transaction_type: 'Pay Bill',
            trans_time: nowIso.replace(/\D/g, '').slice(0, 14),
            trans_amount: amount,
            shortcode: config.shortcode,
            bill_ref_number: billRef,
            msisdn,
            payer_first_name: nameParts[0] ?? 'Parent',
            payer_middle_name: null,
            payer_last_name: nameParts[1] ?? null,
            validation_status: config.c2b_hakikisha_enabled ? 'ACCEPTED' : 'NOT_APPLICABLE',
            validation_code: '0',
            validation_reason: matchedInv
              ? `Matched open invoice ${String(matchedInv.invoice_number)}`
              : matchedStudent
                ? `Matched student ${String(matchedStudent.admission_number)}`
                : 'Accepted without Hakikisha validation',
            matched_student_id: matchedStudent?.id ?? null,
            matched_invoice_id: matchedInv?.id ?? null,
            fee_payment_id: feePaymentId,
            journal_entry_id: journalId,
            status: 'CONFIRMED',
            created_at: nowIso,
            updated_at: nowIso,
          };
          tableRows('daraja_c2b_transactions').unshift(confirmedTx);
          return {
            data: {
              validationResultCode: '0',
              validationResultDesc: 'Accepted',
              c2bTransaction: confirmedTx,
            },
            error: null,
          };
        }
          default:
            return { data: null, error: null };
        }
      } finally {
        persistDb();
      }
    },
    functions: {
      async invoke(fnName: string, options?: { body?: Row }) {
        try {
          const body = (options?.body ?? {}) as Row;
        if (fnName === 'stripe-checkout') {
          const action = String(body.action ?? 'create');
          if (action === 'status') {
            const order = tableRows('stripe_payment_orders').find(
              (o) => o.id === body.paymentOrderId
            );
            return order
              ? { data: { order }, error: null }
              : { data: null, error: { message: 'Payment order not found.' } };
          }
          const tenantId = String(body.tenantId ?? activeTenantId ?? DEMO_TENANT_ID);
          const purpose = String(body.purpose ?? 'INVOICE');
          const userId = currentSession?.user.id ?? DEMO_ADMIN_ID;
          let targetEntityId = '';
          let currency = 'KES';
          let grossAmountCents = 0;
          let branchId: string | null = DEMO_BRANCH_1_ID;
          let guardianId: string | null = null;
          let studentId: string | null = null;
          const metadata: Row = {};

          if (purpose === 'INVOICE') {
            const inv = tableRows('invoices').find((i) => i.id === body.invoiceId);
            if (!inv) return { data: null, error: { message: 'Invoice not found.' } };
            targetEntityId = String(inv.id);
            currency = String(inv.currency ?? 'KES');
            branchId = String(inv.branch_id ?? DEMO_BRANCH_1_ID);
            studentId = String(inv.student_id ?? '');
            const outstandingCents = Math.max(
              0,
              Math.round((Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0)) * 100)
            );
            const requestedCents =
              typeof body.amountCents === 'number' && Number.isFinite(body.amountCents)
                ? Math.round(body.amountCents)
                : outstandingCents;
            if (requestedCents <= 0 || requestedCents > outstandingCents) {
              return {
                data: null,
                error: {
                  message:
                    'Payment amount must be positive and cannot exceed the outstanding balance.',
                },
              };
            }
            grossAmountCents = requestedCents;
            metadata.invoice_number = inv.invoice_number;
          } else if (purpose === 'WALLET_TOPUP') {
            const guardian =
              tableRows('guardians').find((g) => g.id === body.guardianId) ??
              tableRows('guardians').find((g) => g.user_id === userId);
            if (!guardian) return { data: null, error: { message: 'Guardian wallet not found.' } };
            guardianId = String(guardian.id);
            targetEntityId = String(guardian.id);
            grossAmountCents = Number(body.amountCents ?? 100000);
          } else if (purpose === 'LIBRARY_FINE') {
            const loan = tableRows('library_loans').find((l) => l.id === body.loanId);
            const fineRecord = tableRows('library_fines').find(
              (f) => f.id === body.loanId || f.loan_id === body.loanId
            );
            if (!loan && !fineRecord) return { data: null, error: { message: 'Library loan not found.' } };
            const book = loan ? tableRows('library_books').find((b) => b.id === loan.book_id) : undefined;
            let fineMajor = Number(body.amountCents ?? 0) > 0
              ? Number(body.amountCents) / 100
              : Number(fineRecord?.amount ?? loan?.fine_amount ?? 0);
            if (fineMajor <= 0 && loan && book) {
              const dueMs = Date.parse(`${String(loan.due_date).slice(0, 10)}T00:00:00.000Z`);
              const todayMs = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
              const days = dueMs < todayMs ? Math.round((todayMs - dueMs) / 86_400_000) : 0;
              fineMajor = days * Number(book.daily_fine_amount ?? 0);
            }
            targetEntityId = String(loan?.id ?? fineRecord?.id ?? body.loanId);
            grossAmountCents = Math.max(100, Math.round(fineMajor * 100));
            branchId = ((loan?.branch_id as string | null) ?? null);
          } else if (purpose === 'ACTIVITY_EVENT') {
            const part = tableRows('activity_event_participants').find(
              (p) => p.id === body.participantId
            );
            if (!part) return { data: null, error: { message: 'Activity participant not found.' } };
            const evt = tableRows('activity_events').find((e) => e.id === part.event_id);
            targetEntityId = String(part.id);
            grossAmountCents = Math.round(Number(evt?.fee_amount ?? 0) * 100);
            currency = String(evt?.currency ?? 'KES');
            branchId = String(part.branch_id ?? DEMO_BRANCH_1_ID);
            studentId = String(part.student_id ?? '');
          } else if (purpose === 'TENANT_SUBSCRIPTION') {
            const tier = String(body.tier ?? 'CAMPUS_CORE');
            const interval = String(body.billingInterval ?? 'month');
            const unitPrices: Record<string, number> = {
              CAMPUS_CORE_month: 14900,
              CAMPUS_CORE_year: 149000,
              MULTI_BRANCH_GROWTH_month: 34900,
              MULTI_BRANCH_GROWTH_year: 349000,
              INSTITUTIONAL_ENTERPRISE_month: 79900,
              INSTITUTIONAL_ENTERPRISE_year: 799000,
            };
            targetEntityId = `${tenantId}:${tier}:${interval}`;
            currency = 'USD';
            branchId = null;
            grossAmountCents = unitPrices[`${tier}_${interval}`] ?? 14900;
            metadata.tier = tier;
            metadata.billing_interval = interval;
          }

          const orderId = nextId('f8000001');
          const order: Row = {
            id: orderId,
            tenant_id: tenantId,
            branch_id: branchId,
            actor_user_id: userId,
            guardian_id: guardianId,
            student_id: studentId,
            purpose,
            target_entity_id: targetEntityId,
            currency,
            gross_amount_cents: grossAmountCents,
            application_fee_cents:
              purpose === 'TENANT_SUBSCRIPTION' ? 0 : Math.round(grossAmountCents * 0.015),
            status: 'PENDING',
            stripe_checkout_session_id: `cs_mock_${orderId.slice(0, 8)}`,
            stripe_payment_intent_id: null,
            stripe_charge_id: null,
            stripe_transfer_id: null,
            payment_method_type: null,
            receipt_url: null,
            failure_reason: null,
            idempotency_key: String(body.idempotencyKey ?? orderId),
            metadata,
            fulfilled_at: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          tableRows('stripe_payment_orders').unshift(order);
          return {
            data: {
              clientSecret: `cs_mock_secret_${orderId.slice(0, 8)}`,
              checkoutSessionId: order.stripe_checkout_session_id,
              paymentOrder: order,
              mockMode: true,
            },
            error: null,
          };
        }
        if (fnName === 'jenga-stk-push') {
          const action = String(body.action ?? 'initiate');
          const tenantId = String(body.tenantId ?? activeTenantId ?? DEMO_TENANT_ID);

          if (action === 'config_get') {
            const config =
              tableRows('jenga_merchant_configs').find((c) => c.tenant_id === tenantId) ?? null;
            return {
              data: {
                config,
                liveGatewayConfigured: false,
                mockMode: true,
              },
              error: null,
            };
          }

          if (action === 'config_save') {
            const accountNumber = String(body.accountNumber ?? '').trim();
            const accountName = String(body.accountName ?? '').trim();
            const countryCode = String(body.countryCode ?? 'KE').trim().toUpperCase();
            const defaultTelco = String(body.defaultTelco ?? 'Safaricom');
            const isEnabled = Boolean(body.isEnabled);

            if (!/^[A-Za-z0-9]{6,32}$/.test(accountNumber)) {
              return {
                data: null,
                error: {
                  message: 'Equity settlement account number must be 6–32 alphanumeric characters.',
                },
              };
            }
            if (accountName.length < 2) {
              return {
                data: null,
                error: { message: 'Merchant account display name is required.' },
              };
            }

            const nowIso = new Date().toISOString();
            let config = tableRows('jenga_merchant_configs').find(
              (c) => c.tenant_id === tenantId
            );
            if (config) {
              config.account_number = accountNumber;
              config.account_name = accountName;
              config.country_code = countryCode;
              config.default_telco = defaultTelco;
              config.is_enabled = isEnabled;
              config.updated_at = nowIso;
            } else {
              config = {
                tenant_id: tenantId,
                account_number: accountNumber,
                account_name: accountName,
                country_code: countryCode,
                default_telco: defaultTelco,
                is_enabled: isEnabled,
                created_at: nowIso,
                updated_at: nowIso,
              };
              tableRows('jenga_merchant_configs').push(config);
            }
            return {
              data: {
                config: { ...config },
                liveGatewayConfigured: false,
                mockMode: true,
              },
              error: null,
            };
          }

          if (action === 'status') {
            const reqRow = tableRows('jenga_payment_requests').find(
              (r) => r.id === body.paymentRequestId
            );
            return reqRow
              ? { data: { paymentRequest: reqRow }, error: null }
              : { data: null, error: { message: 'Jenga payment request not found.' } };
          }

          const rawPhone = String(body.mobileNumber ?? '').replace(/[\s\-()+]/g, '');
          const normalizedPhone = /^254[17]\d{8}$/.test(rawPhone)
            ? rawPhone
            : /^0[17]\d{8}$/.test(rawPhone)
              ? `254${rawPhone.slice(1)}`
              : /^[17]\d{8}$/.test(rawPhone)
                ? `254${rawPhone}`
                : '';
          if (!normalizedPhone) {
            return {
              data: null,
              error: {
                message:
                  'INVALID_MSISDN: Enter a valid Kenyan mobile number (for example 0712345678 or 254712345678).',
              },
            };
          }

          const config = tableRows('jenga_merchant_configs').find(
            (c) => c.tenant_id === tenantId
          );
          if (!config || !config.is_enabled) {
            return {
              data: null,
              error: {
                message:
                  'M-Pesa STK Push (Jenga) is not enabled for this school. Enable it under Finance Setup.',
              },
            };
          }

          const purpose = String(body.purpose ?? 'INVOICE');
          const userId = currentSession?.user.id ?? DEMO_ADMIN_ID;
          let targetEntityId = '';
          let currency = 'KES';
          let amountCents = 0;
          let branchId: string | null = DEMO_BRANCH_1_ID;
          let guardianId: string | null = null;
          let studentId: string | null = null;
          const metadata: Row = {};

          if (purpose === 'INVOICE') {
            const inv = tableRows('invoices').find((i) => i.id === body.invoiceId);
            if (!inv) return { data: null, error: { message: 'Invoice not found.' } };
            targetEntityId = String(inv.id);
            currency = String(inv.currency ?? 'KES');
            branchId = String(inv.branch_id ?? DEMO_BRANCH_1_ID);
            studentId = String(inv.student_id ?? '');
            const outstandingCents = Math.max(
              0,
              Math.round((Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0)) * 100)
            );
            const requestedCents =
              typeof body.amountCents === 'number' && Number.isFinite(body.amountCents)
                ? Math.round(body.amountCents)
                : outstandingCents;
            if (requestedCents <= 0 || requestedCents > outstandingCents) {
              return {
                data: null,
                error: {
                  message:
                    'Payment amount must be positive and cannot exceed the outstanding balance.',
                },
              };
            }
            amountCents = requestedCents;
            metadata.invoice_number = inv.invoice_number;
          } else if (purpose === 'WALLET_TOPUP') {
            const guardian =
              tableRows('guardians').find((g) => g.id === body.guardianId) ??
              tableRows('guardians').find((g) => g.user_id === userId);
            if (!guardian) return { data: null, error: { message: 'Guardian wallet not found.' } };
            guardianId = String(guardian.id);
            targetEntityId = String(guardian.id);
            amountCents = Number(body.amountCents ?? 100000);
          } else if (purpose === 'LIBRARY_FINE') {
            const loan = tableRows('library_loans').find((l) => l.id === body.loanId);
            const fineRecord = tableRows('library_fines').find(
              (f) => f.id === body.loanId || f.loan_id === body.loanId
            );
            if (!loan && !fineRecord) return { data: null, error: { message: 'Library loan not found.' } };
            const book = loan ? tableRows('library_books').find((b) => b.id === loan.book_id) : undefined;
            let fineMajor = Number(body.amountCents ?? 0) > 0
              ? Number(body.amountCents) / 100
              : Number(fineRecord?.amount ?? loan?.fine_amount ?? 0);
            if (fineMajor <= 0 && loan && book) {
              const dueMs = Date.parse(`${String(loan.due_date).slice(0, 10)}T00:00:00.000Z`);
              const todayMs = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
              const days = dueMs < todayMs ? Math.round((todayMs - dueMs) / 86_400_000) : 0;
              fineMajor = days * Number(book.daily_fine_amount ?? 0);
            }
            targetEntityId = String(loan?.id ?? fineRecord?.id ?? body.loanId);
            amountCents = Math.max(100, Math.round(fineMajor * 100));
            branchId = ((loan?.branch_id as string | null) ?? null);
          } else if (purpose === 'ACTIVITY_EVENT') {
            const part = tableRows('activity_event_participants').find(
              (p) => p.id === body.participantId
            );
            if (!part) return { data: null, error: { message: 'Activity participant not found.' } };
            const evt = tableRows('activity_events').find((e) => e.id === part.event_id);
            targetEntityId = String(part.id);
            amountCents = Math.round(Number(evt?.fee_amount ?? 0) * 100);
            currency = String(evt?.currency ?? 'KES');
            branchId = String(part.branch_id ?? DEMO_BRANCH_1_ID);
            studentId = String(part.student_id ?? '');
          }

          if (currency !== 'KES') {
            return {
              data: null,
              error: { message: 'Jenga M-Pesa STK/USSD Push only supports KES payments.' },
            };
          }

          const requestId = nextId('f9100001');
          const paymentRef = `J${String(seq).padStart(5, '0')}`.slice(0, 6);
          const nowIso = new Date().toISOString();
          const paymentRequest: Row = {
            id: requestId,
            tenant_id: tenantId,
            branch_id: branchId,
            actor_user_id: userId,
            guardian_id: guardianId,
            student_id: studentId,
            purpose,
            target_entity_id: targetEntityId,
            payment_ref: paymentRef,
            mobile_number: normalizedPhone,
            telco: String(body.telco ?? config.default_telco ?? 'Safaricom'),
            push_type: String(body.pushType ?? 'STK'),
            currency,
            amount_cents: amountCents,
            merchant_account_number: config.account_number,
            status: 'ACKNOWLEDGED',
            jenga_transaction_id: `jenga_mock_${requestId.slice(0, 8)}`,
            telco_reference: null,
            debited_amount: null,
            charge_amount: null,
            failure_reason: null,
            idempotency_key: String(body.idempotencyKey ?? requestId),
            metadata,
            fulfilled_at: null,
            created_at: nowIso,
            updated_at: nowIso,
          };
          tableRows('jenga_payment_requests').unshift(paymentRequest);
          return {
            data: {
              paymentRequest,
              gatewayMessage:
                'Check your phone prompt and enter your M-Pesa PIN to complete the payment.',
              mockMode: true,
            },
            error: null,
          };
        }
        if (fnName === 'jenga-pesalink') {
          const action = String(body.action ?? 'list');
          const tenantId = String(body.tenantId ?? activeTenantId ?? DEMO_TENANT_ID);

          if (action === 'list') {
            const transfers = tableRows('jenga_pesalink_transfers').filter(
              (t) => t.tenant_id === tenantId
            );
            return { data: { transfers }, error: null };
          }

          if (action !== 'send_bank' && action !== 'send_mobile') {
            return { data: null, error: { message: 'Unsupported PesaLink action.' } };
          }

          const config = tableRows('jenga_merchant_configs').find(
            (c) => c.tenant_id === tenantId
          );
          if (!config || !config.is_enabled) {
            return {
              data: null,
              error: {
                message:
                  'Jenga settlement account is disabled or missing. Configure it under Finance Setup.',
              },
            };
          }

          const destinationType = action === 'send_bank' ? 'BANK' : 'MOBILE';
          const destinationName = String(body.destinationName ?? '').trim();
          const destinationBankCode = String(body.destinationBankCode ?? '').trim();
          const description = String(body.description ?? '').trim();
          const purposeCategory = String(body.purposeCategory ?? 'SUPPLIER_PAYOUT');
          const amountCents = Math.round(Number(body.amountCents ?? 0));

          if (destinationName.length < 2) {
            return { data: null, error: { message: 'Recipient name is required.' } };
          }
          if (!/^[A-Za-z0-9]{2,16}$/.test(destinationBankCode)) {
            return {
              data: null,
              error: { message: 'Destination bank code must be 2–16 alphanumeric characters.' },
            };
          }
          if (!Number.isFinite(amountCents) || amountCents < 100) {
            return {
              data: null,
              error: { message: 'Transfer amount must be at least KES 1.00.' },
            };
          }
          if (description.length < 2) {
            return { data: null, error: { message: 'Transfer description is required.' } };
          }

          let destinationAccountNumber: string | null = null;
          let destinationMobileNumber: string | null = null;
          if (destinationType === 'BANK') {
            const acct = String(body.destinationAccountNumber ?? '').trim();
            if (!/^[A-Za-z0-9]{4,32}$/.test(acct)) {
              return {
                data: null,
                error: {
                  message: 'Recipient bank account number must be 4–32 alphanumeric characters.',
                },
              };
            }
            destinationAccountNumber = acct;
          } else {
            const rawMob = String(body.destinationMobileNumber ?? '').replace(/[\s\-()+]/g, '');
            const normMob = /^0[17]\d{8}$/.test(rawMob)
              ? rawMob
              : /^254[17]\d{8}$/.test(rawMob)
                ? `0${rawMob.slice(3)}`
                : /^[17]\d{8}$/.test(rawMob)
                  ? `0${rawMob}`
                  : '';
            if (!normMob) {
              return {
                data: null,
                error: {
                  message:
                    'INVALID_MOBILE: Enter a valid Kenyan mobile number for PesaLink (for example 0722000000).',
                },
              };
            }
            destinationMobileNumber = normMob;
          }

          const nowIso = new Date().toISOString();
          const transferId = nextId('f9200001');
          const transferRef = `7077${String(seq).padStart(8, '0')}`.slice(0, 12);
          const amountMajor = Math.round(amountCents) / 100;
          const journalId = nextId('f4000001');
          const entryCount = tableRows('journal_entries').length + 1;
          const branchId = (body.branchId as string | null) ?? DEMO_BRANCH_1_ID;

          const counterAccountId =
            purposeCategory === 'INTERNAL_SWEEP'
              ? uid('f2000001', 2)
              : purposeCategory === 'REFUND'
                ? uid('f2000001', 7)
                : uid('f2000001', 8);

          tableRows('journal_entries').unshift({
            id: journalId,
            tenant_id: tenantId,
            branch_id: branchId,
            entry_no: `JRN-${String(entryCount).padStart(8, '0')}`,
            entry_date: nowIso.slice(0, 10),
            period_id: uid('f1000001', 1),
            source_type: purposeCategory === 'INTERNAL_SWEEP' || purposeCategory === 'REFUND' ? 'ADJUSTMENT' : 'EXPENSE',
            source_id: transferId,
            description: `Jenga PesaLink ${destinationType} payout (${transferRef}) to ${destinationName}`,
            status: 'POSTED',
            reversed_by_entry_id: null,
            created_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
            approved_by: null,
            posted_at: nowIso,
          });
          tableRows('journal_lines').push(
            {
              id: nextId('f5000001'),
              tenant_id: tenantId,
              entry_id: journalId,
              account_id: counterAccountId,
              cost_centre_id: null,
              debit: amountMajor,
              credit: 0,
              memo:
                purposeCategory === 'INTERNAL_SWEEP'
                  ? 'PesaLink bank sweep to clearing account'
                  : `PesaLink disbursement: ${destinationName}`,
              created_at: nowIso,
            },
            {
              id: nextId('f5000001'),
              tenant_id: tenantId,
              entry_id: journalId,
              account_id: uid('f2000001', 3),
              cost_centre_id: null,
              debit: 0,
              credit: amountMajor,
              memo: 'Jenga Equity settlement outflow',
              created_at: nowIso,
            }
          );

          const targetDisplay =
            destinationType === 'BANK' ? destinationAccountNumber : destinationMobileNumber;
          const transfer: Row = {
            id: transferId,
            tenant_id: tenantId,
            branch_id: branchId,
            actor_user_id: currentSession?.user.id ?? DEMO_ADMIN_ID,
            destination_type: destinationType,
            source_account_number: config.account_number,
            source_country_code: config.country_code ?? 'KE',
            source_name: config.account_name,
            destination_name: destinationName,
            destination_bank_code: destinationBankCode,
            destination_account_number: destinationAccountNumber,
            destination_mobile_number: destinationMobileNumber,
            destination_country_code: String(body.destinationCountryCode ?? 'KE'),
            currency: 'KES',
            amount_cents: amountCents,
            transfer_reference: transferRef,
            transfer_date: nowIso.slice(0, 10),
            description,
            purpose_category: purposeCategory,
            status: 'SUCCEEDED',
            jenga_transaction_id: `1121${String(seq).padStart(8, '0')}`.slice(0, 12),
            gateway_message: `Confirmed. Ksh ${amountMajor.toFixed(2)} Sent to ${String(targetDisplay)} - ${destinationName} Ref. ${transferRef}`,
            failure_reason: null,
            journal_entry_id: journalId,
            idempotency_key: String(body.idempotencyKey ?? transferId),
            completed_at: nowIso,
            created_at: nowIso,
            updated_at: nowIso,
          };
          tableRows('jenga_pesalink_transfers').unshift(transfer);
          return { data: { transfer }, error: null };
        }
        if (fnName === 'jenga-reconciliation') {
          const action = String(body.action ?? 'list_runs');
          const tenantId = String(body.tenantId ?? activeTenantId ?? DEMO_TENANT_ID);

          if (action === 'list_runs') {
            const runs = tableRows('jenga_reconciliation_runs').filter(
              (r) => r.tenant_id === tenantId
            );
            return { data: { runs }, error: null };
          }

          if (action === 'get_run') {
            const run = tableRows('jenga_reconciliation_runs').find(
              (r) => r.id === body.runId && r.tenant_id === tenantId
            );
            if (!run) return { data: null, error: { message: 'Reconciliation run not found.' } };
            const items = tableRows('jenga_reconciliation_items').filter(
              (i) => i.run_id === run.id
            );
            return { data: { run, items }, error: null };
          }

          if (action === 'resolve_item') {
            const note = String(body.note ?? '').trim();
            if (note.length < 3) {
              return {
                data: null,
                error: { message: 'Provide a short resolution note (at least 3 characters).' },
              };
            }
            const item = tableRows('jenga_reconciliation_items').find(
              (i) => i.id === body.itemId && i.tenant_id === tenantId
            );
            if (!item) return { data: null, error: { message: 'Reconciliation item not found.' } };
            item.match_status = 'MANUALLY_RESOLVED';
            item.resolution_note = note;

            const run = tableRows('jenga_reconciliation_runs').find((r) => r.id === item.run_id);
            if (run) {
              const siblings = tableRows('jenga_reconciliation_items').filter(
                (i) => i.run_id === run.id
              );
              const remaining = siblings.filter((i) =>
                ['UNMATCHED_STATEMENT', 'MISSING_IN_STATEMENT', 'AMOUNT_MISMATCH'].includes(
                  String(i.match_status)
                )
              ).length;
              run.status = remaining === 0 ? 'RECONCILED' : 'VARIANCE_FLAGGED';
              run.updated_at = new Date().toISOString();
            }
            return { data: { item: { ...item }, run: run ? { ...run } : null }, error: null };
          }

          if (action === 'run_eod') {
            const fromDate = String(body.fromDate ?? '').trim();
            const toDate = String(body.toDate ?? fromDate).trim();
            if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
              return {
                data: null,
                error: { message: 'fromDate and toDate must use YYYY-MM-DD format.' },
              };
            }
            const config = tableRows('jenga_merchant_configs').find(
              (c) => c.tenant_id === tenantId
            );
            if (!config) {
              return {
                data: null,
                error: {
                  message: 'Configure your Equity settlement account under Finance Setup first.',
                },
              };
            }

            const rangeStart = `${fromDate}T00:00:00.000Z`;
            const rangeEnd = `${toDate}T23:59:59.999Z`;
            const nowIso = new Date().toISOString();
            const runId = nextId('f9300001');

            const stkRows = tableRows('jenga_payment_requests').filter(
              (r) =>
                r.tenant_id === tenantId &&
                r.status === 'SUCCEEDED' &&
                String(r.created_at) >= rangeStart &&
                String(r.created_at) <= rangeEnd
            );
            const feeRows = tableRows('fee_payments').filter(
              (fp) =>
                fp.tenant_id === tenantId &&
                ['MPESA', 'BANK'].includes(String(fp.method)) &&
                String(fp.paid_at) >= rangeStart &&
                String(fp.paid_at) <= rangeEnd
            );
            const plRows = tableRows('jenga_pesalink_transfers').filter(
              (t) =>
                t.tenant_id === tenantId &&
                t.status === 'SUCCEEDED' &&
                String(t.created_at) >= rangeStart &&
                String(t.created_at) <= rangeEnd
            );

            const items: Row[] = [];
            const seenFeeIds = new Set<string>();
            let creditsTotal = 0;
            let debitsTotal = 0;
            let matchedCount = 0;

            for (const r of stkRows) {
              seenFeeIds.add(String(r.id));
              const amt = Math.round(Number(r.amount_cents)) / 100;
              creditsTotal += amt;
              matchedCount += 1;
              items.push({
                id: nextId('f9400001'),
                run_id: runId,
                tenant_id: tenantId,
                source: 'STATEMENT',
                statement_reference: r.telco_reference ?? r.payment_ref,
                serial: String(seq),
                posted_at: r.fulfilled_at ?? r.created_at,
                transaction_date: String(r.created_at).slice(0, 10),
                description: `MOBILE MONEY DEPOSIT - ${String(r.telco_reference ?? r.payment_ref)}`,
                direction: 'CREDIT',
                amount: amt,
                match_status: 'MATCHED',
                matched_entity_type: 'JENGA_STK',
                matched_entity_id: r.id,
                matched_reference: r.telco_reference ?? r.payment_ref,
                ledger_amount: amt,
                resolution_note: null,
                created_at: nowIso,
              });
            }

            for (const fp of feeRows) {
              if (seenFeeIds.has(String(fp.id))) continue;
              const amt = Number(fp.amount ?? 0);
              creditsTotal += amt;
              matchedCount += 1;
              items.push({
                id: nextId('f9400001'),
                run_id: runId,
                tenant_id: tenantId,
                source: 'STATEMENT',
                statement_reference: fp.reference ?? fp.id,
                serial: String(seq),
                posted_at: fp.paid_at,
                transaction_date: String(fp.paid_at).slice(0, 10),
                description: `${String(fp.method)} FEE COLLECTION - ${String(fp.reference ?? '')}`,
                direction: 'CREDIT',
                amount: amt,
                match_status: 'MATCHED',
                matched_entity_type: 'FEE_PAYMENT',
                matched_entity_id: fp.id,
                matched_reference: fp.reference ?? null,
                ledger_amount: amt,
                resolution_note: null,
                created_at: nowIso,
              });
            }

            for (const t of plRows) {
              const amt = Math.round(Number(t.amount_cents)) / 100;
              debitsTotal += amt;
              matchedCount += 1;
              items.push({
                id: nextId('f9400001'),
                run_id: runId,
                tenant_id: tenantId,
                source: 'STATEMENT',
                statement_reference: t.transfer_reference,
                serial: String(seq),
                posted_at: t.completed_at ?? t.created_at,
                transaction_date: String(t.transfer_date),
                description: `PESALINK TO ${String(t.destination_name)} REF ${String(t.transfer_reference)}`,
                direction: 'DEBIT',
                amount: amt,
                match_status: 'MATCHED',
                matched_entity_type: 'PESALINK_TRANSFER',
                matched_entity_id: t.id,
                matched_reference: t.transfer_reference,
                ledger_amount: amt,
                resolution_note: null,
                created_at: nowIso,
              });
            }

            // Include a realistic bank ledger fee line on statement needing review
            const bankCharge = 55;
            debitsTotal += bankCharge;
            items.push({
              id: nextId('f9400001'),
              run_id: runId,
              tenant_id: tenantId,
              source: 'STATEMENT',
              statement_reference: `CHG${toDate.replace(/-/g, '')}`,
              serial: String(seq),
              posted_at: `${toDate}T17:55:00.000Z`,
              transaction_date: toDate,
              description: 'EXCISE DUTY & SETTLEMENT ACCOUNT MAINTENANCE FEE',
              direction: 'DEBIT',
              amount: bankCharge,
              match_status: 'UNMATCHED_STATEMENT',
              matched_entity_type: null,
              matched_entity_id: null,
              matched_reference: null,
              ledger_amount: null,
              resolution_note: null,
              created_at: nowIso,
            });

            const run: Row = {
              id: runId,
              tenant_id: tenantId,
              actor_user_id: currentSession?.user.id ?? DEMO_ADMIN_ID,
              account_number: config.account_number,
              country_code: config.country_code ?? 'KE',
              from_date: fromDate,
              to_date: toDate,
              currency: 'KES',
              closing_balance: Math.max(0, Math.round((creditsTotal - debitsTotal + 125000) * 100) / 100),
              statement_credits_total: Math.round(creditsTotal * 100) / 100,
              statement_debits_total: Math.round(debitsTotal * 100) / 100,
              total_statement_lines: items.length,
              matched_count: matchedCount,
              unmatched_statement_count: 1,
              missing_from_statement_count: 0,
              variance_amount: bankCharge,
              status: 'VARIANCE_FLAGGED',
              notes: null,
              created_at: nowIso,
              updated_at: nowIso,
            };

            tableRows('jenga_reconciliation_runs').unshift(run);
            tableRows('jenga_reconciliation_items').push(...items);
            return { data: { run, items }, error: null };
          }
        }
        if (fnName === 'jenga-transaction-query') {
          const tenantId = String(body.tenantId ?? activeTenantId ?? DEMO_TENANT_ID);
          const reference = String(body.reference ?? '').trim();
          if (!/^[A-Za-z0-9_.-]{3,64}$/.test(reference)) {
            return {
              data: null,
              error: {
                message: 'INVALID_REFERENCE: Transaction reference must be 3–64 alphanumeric characters.',
              },
            };
          }

          const stkMatch =
            tableRows('jenga_payment_requests').find(
              (r) =>
                r.tenant_id === tenantId &&
                (r.payment_ref === reference ||
                  r.telco_reference === reference ||
                  r.jenga_transaction_id === reference)
            ) ?? null;
          const plMatch =
            tableRows('jenga_pesalink_transfers').find(
              (t) =>
                t.tenant_id === tenantId &&
                (t.transfer_reference === reference || t.jenga_transaction_id === reference)
            ) ?? null;
          const feeMatch =
            tableRows('fee_payments').find(
              (fp) => fp.tenant_id === tenantId && fp.reference === reference
            ) ?? null;

          let autoReconciled = false;
          if (stkMatch && ['PENDING', 'ACKNOWLEDGED'].includes(String(stkMatch.status))) {
            await mockClient.rpc('mock_fulfill_jenga_payment_request', {
              p_payment_request_id: stkMatch.id,
              p_outcome: 'SUCCEEDED',
            });
            autoReconciled = true;
          }

          const isFailedTestRef = reference.toUpperCase().startsWith('FAIL');
          const resolvedAmount = stkMatch
            ? Math.round(Number(stkMatch.amount_cents)) / 100
            : plMatch
              ? Math.round(Number(plMatch.amount_cents)) / 100
              : feeMatch
                ? Number(feeMatch.amount ?? 0)
                : 0;

          return {
            data: {
              reference,
              gateway: isFailedTestRef
                ? {
                    state: 'Failed',
                    stateCode: 1,
                    dateCreated: new Date().toISOString(),
                    code: 400105,
                    message: 'Transaction failed with unknown status on partner network.',
                    amount: resolvedAmount || 110,
                    charge: 30,
                    transactionReference: reference,
                    serviceName: 'M-Pesa STK Push',
                    biller: '0170194290581',
                  }
                : {
                    state: 'Success',
                    stateCode: 2,
                    dateCreated: new Date().toISOString(),
                    code: 0,
                    message: 'Success',
                    amount: resolvedAmount || 2500,
                    charge: plMatch ? 30 : 0,
                    transactionReference:
                      (stkMatch?.telco_reference as string | undefined) ??
                      (plMatch?.jenga_transaction_id as string | undefined) ??
                      reference,
                    serviceName: plMatch
                      ? `PesaLink (${String(plMatch.destination_type)})`
                      : stkMatch
                        ? 'M-Pesa STK Push'
                        : 'Account Settlement Receipt',
                    biller: String(stkMatch?.merchant_account_number ?? plMatch?.source_account_number ?? '0170194290581'),
                  },
              matchedStkRequest: stkMatch,
              matchedPesaLinkTransfer: plMatch,
              matchedFeePayment: feeMatch
                ? {
                    id: feeMatch.id,
                    invoice_id: feeMatch.invoice_id,
                    amount: feeMatch.amount,
                    method: feeMatch.method,
                    reference: feeMatch.reference,
                    paid_at: feeMatch.paid_at,
                    journal_entry_id: feeMatch.journal_entry_id,
                  }
                : null,
              autoReconciled,
              mockMode: true,
            },
            error: null,
          };
        }
        if (fnName === 'daraja-stk') {
          const action = String(body.action ?? 'initiate');
          const tenantId = String(body.tenantId ?? activeTenantId ?? DEMO_TENANT_ID);

          if (action === 'config_get') {
            const config =
              tableRows('daraja_merchant_configs').find((c) => c.tenant_id === tenantId) ?? null;
            return {
              data: {
                config,
                liveGatewayConfigured: false,
                initiatorConfigured: false,
                mockMode: true,
              },
              error: null,
            };
          }

          if (action === 'config_save') {
            const shortcode = String(body.shortcode ?? '').trim();
            if (!/^[0-9]{5,12}$/.test(shortcode)) {
              return {
                data: null,
                error: { message: 'Safaricom Paybill / Till shortcode must be 5–12 digits.' },
              };
            }
            const accountName = String(body.accountName ?? '').trim();
            if (accountName.length < 2) {
              return {
                data: null,
                error: { message: 'Merchant account display name is required.' },
              };
            }
            let config = tableRows('daraja_merchant_configs').find(
              (c) => c.tenant_id === tenantId
            );
            const nowIso = new Date().toISOString();
            if (!config) {
              config = {
                tenant_id: tenantId,
                shortcode,
                shortcode_type: String(body.shortcodeType ?? 'PAYBILL'),
                account_name: accountName,
                c2b_hakikisha_enabled: body.c2bHakikishaEnabled !== false,
                b2c_hakikisha_enabled: body.b2cHakikishaEnabled !== false,
                c2b_response_type: String(body.c2bResponseType ?? 'Completed'),
                c2b_registered_at: NOW,
                is_enabled: Boolean(body.isEnabled),
                created_at: nowIso,
                updated_at: nowIso,
              };
              tableRows('daraja_merchant_configs').push(config);
            } else {
              config.shortcode = shortcode;
              config.shortcode_type = String(body.shortcodeType ?? 'PAYBILL');
              config.account_name = accountName;
              config.c2b_hakikisha_enabled = body.c2bHakikishaEnabled !== false;
              config.b2c_hakikisha_enabled = body.b2cHakikishaEnabled !== false;
              config.c2b_response_type = String(body.c2bResponseType ?? 'Completed');
              config.is_enabled = Boolean(body.isEnabled);
              config.updated_at = nowIso;
            }
            return {
              data: {
                config: { ...config },
                liveGatewayConfigured: false,
                initiatorConfigured: false,
                mockMode: true,
              },
              error: null,
            };
          }

          if (action === 'status') {
            const reqRow = tableRows('daraja_stk_requests').find(
              (r) => r.id === body.stkRequestId
            );
            return reqRow
              ? { data: { stkRequest: reqRow }, error: null }
              : { data: null, error: { message: 'Daraja STK request not found.' } };
          }

          if (action === 'stk_query') {
            const reqRow = tableRows('daraja_stk_requests').find(
              (r) =>
                r.id === body.stkRequestId ||
                (body.checkoutRequestId && r.checkout_request_id === body.checkoutRequestId)
            );
            if (!reqRow) {
              return { data: null, error: { message: 'Daraja STK request not found.' } };
            }
            let recovered = false;
            if (reqRow.status !== 'SUCCEEDED') {
              await mockClient.rpc('mock_fulfill_daraja_stk_request', {
                p_stk_request_id: reqRow.id,
                p_outcome: 'SUCCEEDED',
              });
              recovered = true;
            }
            return {
              data: {
                stkRequest: { ...reqRow },
                gateway: {
                  ResponseCode: '0',
                  ResponseDescription: 'The service request has been accepted successfully',
                  MerchantRequestID: reqRow.merchant_request_id,
                  CheckoutRequestID: reqRow.checkout_request_id,
                  ResultCode: '0',
                  ResultDesc: 'The service request is processed successfully.',
                },
                recovered,
                mockMode: true,
              },
              error: null,
            };
          }

          // initiate
          const rawPhone = String(body.phoneNumber ?? '').replace(/[\s\-()+]/g, '');
          const phoneNumber = /^254[17]\d{8}$/.test(rawPhone)
            ? rawPhone
            : /^0[17]\d{8}$/.test(rawPhone)
              ? `254${rawPhone.slice(1)}`
              : /^[17]\d{8}$/.test(rawPhone)
                ? `254${rawPhone}`
                : '';
          if (!phoneNumber) {
            return {
              data: null,
              error: {
                message:
                  'INVALID_MSISDN: Enter a valid Kenyan mobile number (for example 0712345678 or 254712345678).',
              },
            };
          }

          const config = tableRows('daraja_merchant_configs').find(
            (c) => c.tenant_id === tenantId
          );
          if (!config || !config.is_enabled) {
            return {
              data: null,
              error: {
                message:
                  'Safaricom Daraja STK Push is disabled or missing. Enable it under Finance Setup -> Safaricom (Daraja).',
              },
            };
          }

          const purpose = String(body.purpose ?? 'INVOICE');
          const userId = currentSession?.user.id ?? DEMO_ADMIN_ID;
          let targetEntityId = '';
          let currency = 'KES';
          let amountCents = 0;
          let branchId: string | null = DEMO_BRANCH_1_ID;
          let guardianId: string | null = null;
          let studentId: string | null = null;
          let accountReference = 'SCHOOLFEE';
          let transactionDesc = 'School fee';
          const metadata: Row = {};

          if (purpose === 'INVOICE') {
            const inv = tableRows('invoices').find((i) => i.id === body.invoiceId);
            if (!inv) return { data: null, error: { message: 'Invoice not found.' } };
            targetEntityId = String(inv.id);
            currency = String(inv.currency ?? 'KES');
            branchId = String(inv.branch_id ?? DEMO_BRANCH_1_ID);
            studentId = String(inv.student_id ?? '');
            const outstandingCents = Math.max(
              0,
              Math.round((Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0)) * 100)
            );
            const requestedCents =
              typeof body.amountCents === 'number' && Number.isFinite(body.amountCents)
                ? Math.round(body.amountCents)
                : outstandingCents;
            if (requestedCents <= 0 || requestedCents > outstandingCents) {
              return {
                data: null,
                error: {
                  message:
                    'Payment amount must be positive and cannot exceed the outstanding balance.',
                },
              };
            }
            amountCents = requestedCents;
            accountReference = String(inv.invoice_number).slice(0, 12);
            transactionDesc = `Fee ${accountReference}`.slice(0, 13);
            metadata.invoice_number = inv.invoice_number;
          } else if (purpose === 'WALLET_TOPUP') {
            const guardian =
              tableRows('guardians').find((g) => g.id === body.guardianId) ??
              tableRows('guardians').find((g) => g.user_id === userId);
            if (!guardian) return { data: null, error: { message: 'Guardian wallet not found.' } };
            guardianId = String(guardian.id);
            targetEntityId = String(guardian.id);
            amountCents = Number(body.amountCents ?? 100000);
            accountReference = `WAL${guardianId.slice(0, 8)}`.toUpperCase();
            transactionDesc = 'Wallet topup';
          } else if (purpose === 'LIBRARY_FINE') {
            const loan = tableRows('library_loans').find((l) => l.id === body.loanId);
            const fineRecord = tableRows('library_fines').find(
              (f) => f.id === body.loanId || f.loan_id === body.loanId
            );
            if (!loan && !fineRecord) return { data: null, error: { message: 'Library loan not found.' } };
            const book = loan ? tableRows('library_books').find((b) => b.id === loan.book_id) : undefined;
            let fineMajor = Number(body.amountCents ?? 0) > 0
              ? Number(body.amountCents) / 100
              : Number(fineRecord?.amount ?? loan?.fine_amount ?? 0);
            if (fineMajor <= 0 && loan && book) {
              const dueMs = Date.parse(`${String(loan.due_date).slice(0, 10)}T00:00:00.000Z`);
              const todayMs = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
              const days = dueMs < todayMs ? Math.round((todayMs - dueMs) / 86_400_000) : 0;
              fineMajor = days * Number(book.daily_fine_amount ?? 0);
            }
            targetEntityId = String(loan?.id ?? fineRecord?.id ?? body.loanId);
            amountCents = Math.max(100, Math.round(fineMajor * 100));
            branchId = ((loan?.branch_id as string | null) ?? null);
            accountReference = `LIB${targetEntityId.slice(0, 8)}`.toUpperCase();
            transactionDesc = 'Library fine';
          } else if (purpose === 'ACTIVITY_EVENT') {
            const part = tableRows('activity_event_participants').find(
              (p) => p.id === body.participantId
            );
            if (!part) return { data: null, error: { message: 'Activity participant not found.' } };
            const evt = tableRows('activity_events').find((e) => e.id === part.event_id);
            targetEntityId = String(part.id);
            amountCents = Math.round(Number(evt?.fee_amount ?? 0) * 100);
            currency = String(evt?.currency ?? 'KES');
            branchId = String(part.branch_id ?? DEMO_BRANCH_1_ID);
            studentId = String(part.student_id ?? '');
            accountReference = `EVT${String(evt?.id ?? part.id).slice(0, 8)}`.toUpperCase();
            transactionDesc = 'Activity fee';
          }

          if (currency !== 'KES') {
            return {
              data: null,
              error: { message: 'Safaricom Daraja STK Push only supports KES payments.' },
            };
          }

          const requestId = nextId('d9100001');
          const checkoutRequestId = `ws_CO_${String(seq).padStart(10, '0')}`;
          const merchantRequestId = `29115-${String(seq).padStart(6, '0')}-1`;
          const nowIso = new Date().toISOString();
          const stkRequest: Row = {
            id: requestId,
            tenant_id: tenantId,
            branch_id: branchId,
            actor_user_id: userId,
            guardian_id: guardianId,
            student_id: studentId,
            purpose,
            target_entity_id: targetEntityId,
            shortcode: config.shortcode,
            phone_number: phoneNumber,
            account_reference: accountReference,
            transaction_desc: transactionDesc,
            currency: 'KES',
            amount_cents: amountCents,
            merchant_request_id: merchantRequestId,
            checkout_request_id: checkoutRequestId,
            mpesa_receipt_number: null,
            result_code: '0',
            result_desc: 'Success. Request accepted for processing.',
            status: 'ACKNOWLEDGED',
            idempotency_key: String(body.idempotencyKey ?? requestId),
            metadata,
            fulfilled_at: null,
            created_at: nowIso,
            updated_at: nowIso,
          };
          tableRows('daraja_stk_requests').unshift(stkRequest);
          return {
            data: {
              stkRequest,
              gatewayMessage:
                'Check your Safaricom M-Pesa prompt and enter your PIN to confirm.',
              mockMode: true,
            },
            error: null,
          };
        }
        if (fnName === 'daraja-treasury') {
          const action = String(body.action ?? 'list_state');
          const tenantId = String(body.tenantId ?? activeTenantId ?? DEMO_TENANT_ID);

          if (action === 'list_state') {
            return {
              data: {
                c2bTransactions: tableRows('daraja_c2b_transactions').filter(
                  (t) => t.tenant_id === tenantId
                ),
                b2cPayouts: tableRows('daraja_b2c_payouts').filter(
                  (p) => p.tenant_id === tenantId
                ),
                transactionOps: tableRows('daraja_transaction_ops').filter(
                  (o) => o.tenant_id === tenantId
                ),
                stkRequests: tableRows('daraja_stk_requests').filter(
                  (r) => r.tenant_id === tenantId
                ),
              },
              error: null,
            };
          }

          const config = tableRows('daraja_merchant_configs').find(
            (c) => c.tenant_id === tenantId
          );

          if (action === 'register_c2b_urls') {
            if (!config) {
              return {
                data: null,
                error: { message: 'Configure your Safaricom Paybill / Till shortcode first.' },
              };
            }
            const nowIso = new Date().toISOString();
            config.c2b_registered_at = nowIso;
            config.updated_at = nowIso;
            return {
              data: {
                config: { ...config },
                gateway: {
                  ResponseCode: '0',
                  ResponseDescription: 'Success',
                },
                mockMode: true,
              },
              error: null,
            };
          }

          if (action === 'validate_mobile') {
            const cleaned = String(body.phoneNumber ?? '').replace(/[\s\-()+]/g, '');
            const normalizedMsisdn = /^254[17]\d{8}$/.test(cleaned)
              ? cleaned
              : /^0[17]\d{8}$/.test(cleaned)
                ? `254${cleaned.slice(1)}`
                : /^[17]\d{8}$/.test(cleaned)
                  ? `254${cleaned}`
                  : '';
            if (!normalizedMsisdn) {
              return {
                data: null,
                error: {
                  message:
                    'INVALID_MSISDN: Enter a valid Kenyan mobile number (for example 0712345678 or 254712345678).',
                },
              };
            }
            const prefix3 = normalizedMsisdn.slice(3, 6);
            const prefix2 = normalizedMsisdn.slice(3, 5);
            const carrierName =
              /^7(0\d|1\d|2\d|4[0-3568]|5[789]|6[89]|9\d)$/.test(prefix3) || /^11[0-5]$/.test(prefix3)
                ? 'Safaricom'
                : /^7(3\d|5[0-6]|8\d)$/.test(prefix3) || /^10[0-9]$/.test(prefix3)
                  ? 'Airtel'
                  : prefix2 === '76' || prefix2 === '77'
                    ? 'Telkom/Equitel'
                    : 'Unknown';

            const nationalId = String(body.nationalId ?? '').trim();
            const kycSupported = Boolean(nationalId);
            const kycMatched = nationalId ? nationalId !== '00000000' : null;
            const message = nationalId
              ? kycMatched
                ? `Valid ${carrierName} MSISDN and National ID matched Safaricom subscriber KYC.`
                : `Valid ${carrierName} MSISDN, but National ID did not match Safaricom KYC records.`
              : `Valid Kenyan mobile number (${carrierName}).`;

            const nowIso = new Date().toISOString();
            const operation: Row = {
              id: nextId('d9400001'),
              tenant_id: tenantId,
              branch_id: null,
              actor_user_id: currentSession?.user.id ?? DEMO_ADMIN_ID,
              operation_type: 'MOBILE_VALIDATION',
              target_transaction_id: null,
              target_msisdn: normalizedMsisdn,
              amount: null,
              originator_conversation_id: null,
              conversation_id: null,
              status: 'COMPLETED',
              verified_customer_name: null,
              carrier_name: carrierName,
              is_valid_msisdn: true,
              result_code: kycMatched === false ? 'MISMATCH' : '0',
              result_desc: message,
              remarks: nationalId ? `ID ${nationalId}` : null,
              response_payload: { normalizedMsisdn, carrierName, kycSupported, kycMatched },
              journal_entry_id: null,
              created_at: nowIso,
              updated_at: nowIso,
            };
            tableRows('daraja_transaction_ops').unshift(operation);
            return {
              data: {
                operation,
                validation: {
                  isValid: true,
                  normalizedMsisdn,
                  carrierName,
                  kycSupported,
                  kycMatched,
                  message,
                },
              },
              error: null,
            };
          }

          if (action === 'b2c_hakikisha') {
            const cleaned = String(body.phoneNumber ?? '').replace(/[\s\-()+]/g, '');
            const phoneNumber = /^254[17]\d{8}$/.test(cleaned)
              ? cleaned
              : /^0[17]\d{8}$/.test(cleaned)
                ? `254${cleaned.slice(1)}`
                : '';
            if (!phoneNumber) {
              return {
                data: null,
                error: { message: 'INVALID_MSISDN: Enter a valid Safaricom mobile number.' },
              };
            }
            const nowIso = new Date().toISOString();
            const guardian = tableRows('guardians').find(
              (g) => String(g.phone ?? '').replace(/\D/g, '').endsWith(phoneNumber.slice(-9))
            );
            const verifiedName = guardian
              ? `${String(guardian.first_name).toUpperCase()} ${String(guardian.last_name).toUpperCase()}`
              : 'ELIMU SUPPLIES KENYA LTD';
            const operation: Row = {
              id: nextId('d9400001'),
              tenant_id: tenantId,
              branch_id: null,
              actor_user_id: currentSession?.user.id ?? DEMO_ADMIN_ID,
              operation_type: 'B2C_HAKIKISHA',
              target_transaction_id: null,
              target_msisdn: phoneNumber,
              amount: null,
              originator_conversation_id: `HK_${String(seq).padStart(8, '0')}`,
              conversation_id: `AG_${String(seq).padStart(8, '0')}`,
              status: 'COMPLETED',
              verified_customer_name: verifiedName,
              carrier_name: 'Safaricom',
              is_valid_msisdn: true,
              result_code: '0',
              result_desc: `Subscriber verified: ${phoneNumber} - ${verifiedName}`,
              remarks: String(body.remarks ?? 'Pre-payout Hakikisha verification'),
              response_payload: { CustomerName: verifiedName, PartyB: phoneNumber },
              journal_entry_id: null,
              created_at: nowIso,
              updated_at: nowIso,
            };
            tableRows('daraja_transaction_ops').unshift(operation);
            return { data: { operation }, error: null };
          }

          if (action === 'send_b2c') {
            if (!config || !config.is_enabled) {
              return {
                data: null,
                error: { message: 'Safaricom Daraja merchant config is missing or disabled.' },
              };
            }
            const cleaned = String(body.phoneNumber ?? '').replace(/[\s\-()+]/g, '');
            const phoneNumber = /^254[17]\d{8}$/.test(cleaned)
              ? cleaned
              : /^0[17]\d{8}$/.test(cleaned)
                ? `254${cleaned.slice(1)}`
                : '';
            if (!phoneNumber) {
              return {
                data: null,
                error: { message: 'INVALID_MSISDN: Enter a valid recipient mobile number.' },
              };
            }
            const recipientName = String(body.recipientName ?? '').trim();
            const amountCents = Math.round(Number(body.amountCents ?? 0));
            const remarks = String(body.remarks ?? '').trim();
            if (recipientName.length < 2 || amountCents < 1000 || remarks.length < 2) {
              return {
                data: null,
                error: { message: 'Recipient name, amount (>= KES 10), and remarks are required.' },
              };
            }
            const nowIso = new Date().toISOString();
            const payoutId = nextId('d9300001');
            const journalId = nextId('f4000001');
            const entryCount = tableRows('journal_entries').length + 1;
            const amountMajor = Math.round(amountCents) / 100;
            const purposeCategory = String(body.purposeCategory ?? 'SUPPLIER_PAYOUT');
            const commandId = String(body.commandId ?? 'BusinessPayment');
            const debitAccountId =
              purposeCategory === 'REFUND' ? uid('f2000001', 7) : uid('f2000001', 8);

            tableRows('journal_entries').unshift({
              id: journalId,
              tenant_id: tenantId,
              branch_id: DEMO_BRANCH_1_ID,
              entry_no: `JRN-${String(entryCount).padStart(8, '0')}`,
              entry_date: nowIso.slice(0, 10),
              period_id: uid('f1000001', 1),
              source_type: purposeCategory === 'REFUND' ? 'ADJUSTMENT' : 'EXPENSE',
              source_id: payoutId,
              description: `Daraja B2C ${commandId} to ${recipientName} (${phoneNumber})`,
              status: 'POSTED',
              reversed_by_entry_id: null,
              created_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
              approved_by: null,
              posted_at: nowIso,
            });
            tableRows('journal_lines').push(
              {
                id: nextId('f5000001'),
                tenant_id: tenantId,
                entry_id: journalId,
                account_id: debitAccountId,
                cost_centre_id: null,
                debit: amountMajor,
                credit: 0,
                memo: `M-Pesa B2C disbursement: ${recipientName}`,
                created_at: nowIso,
              },
              {
                id: nextId('f5000001'),
                tenant_id: tenantId,
                entry_id: journalId,
                account_id: uid('f2000001', 3),
                cost_centre_id: null,
                debit: 0,
                credit: amountMajor,
                memo: 'M-Pesa B2C utility outflow',
                created_at: nowIso,
              }
            );

            const payout: Row = {
              id: payoutId,
              tenant_id: tenantId,
              branch_id: DEMO_BRANCH_1_ID,
              actor_user_id: currentSession?.user.id ?? DEMO_ADMIN_ID,
              command_id: commandId,
              party_a: config.shortcode,
              party_b: phoneNumber,
              recipient_name: recipientName,
              hakikisha_verified: Boolean(body.hakikishaVerified),
              hakikisha_customer_name: body.hakikishaCustomerName
                ? String(body.hakikishaCustomerName)
                : null,
              amount_cents: amountCents,
              currency: 'KES',
              originator_conversation_id: `B2C_${String(seq).padStart(8, '0')}`,
              conversation_id: `AG_B2C_${String(seq).padStart(8, '0')}`,
              transaction_id: `OB${String(seq).padStart(8, '0')}`,
              remarks,
              occasion: body.occasion ? String(body.occasion) : null,
              purpose_category: purposeCategory,
              status: 'SUCCEEDED',
              result_code: '0',
              result_desc: 'The service request is processed successfully.',
              journal_entry_id: journalId,
              idempotency_key: String(body.idempotencyKey ?? payoutId),
              completed_at: nowIso,
              created_at: nowIso,
              updated_at: nowIso,
            };
            tableRows('daraja_b2c_payouts').unshift(payout);
            return { data: { payout }, error: null };
          }

          if (action === 'tx_status') {
            const txId = String(body.transactionId ?? '').trim().toUpperCase();
            if (!/^[A-Z0-9_-]{6,40}$/.test(txId)) {
              return {
                data: null,
                error: {
                  message:
                    'INVALID_TX_ID: M-Pesa TransactionID / Receipt must be 6–40 alphanumeric characters.',
                },
              };
            }
            const c2bMatch = tableRows('daraja_c2b_transactions').find(
              (c) => c.tenant_id === tenantId && c.trans_id === txId
            );
            const stkMatch = tableRows('daraja_stk_requests').find(
              (s) => s.tenant_id === tenantId && s.mpesa_receipt_number === txId
            );
            const b2cMatch = tableRows('daraja_b2c_payouts').find(
              (p) => p.tenant_id === tenantId && p.transaction_id === txId
            );
            const resolvedAmt = c2bMatch
              ? Number(c2bMatch.trans_amount)
              : stkMatch
                ? Number(stkMatch.amount_cents) / 100
                : b2cMatch
                  ? Number(b2cMatch.amount_cents) / 100
                  : 2500;
            const nowIso = new Date().toISOString();
            const operation: Row = {
              id: nextId('d9400001'),
              tenant_id: tenantId,
              branch_id: null,
              actor_user_id: currentSession?.user.id ?? DEMO_ADMIN_ID,
              operation_type: 'TX_STATUS',
              target_transaction_id: txId,
              target_msisdn: (c2bMatch?.msisdn as string | undefined) ?? null,
              amount: resolvedAmt,
              originator_conversation_id: `TX_${String(seq).padStart(8, '0')}`,
              conversation_id: `AG_TX_${String(seq).padStart(8, '0')}`,
              status: 'COMPLETED',
              verified_customer_name: null,
              carrier_name: 'Safaricom',
              is_valid_msisdn: true,
              result_code: '0',
              result_desc: `Completed (${txId}) · Amount KES ${resolvedAmt.toFixed(2)} confirmed on M-Pesa statement.`,
              remarks: String(body.remarks ?? 'Finance Audit'),
              response_payload: {
                TransactionID: txId,
                TransactionStatus: 'Completed',
                Amount: resolvedAmt,
              },
              journal_entry_id: null,
              created_at: nowIso,
              updated_at: nowIso,
            };
            tableRows('daraja_transaction_ops').unshift(operation);
            return { data: { operation }, error: null };
          }

          if (action === 'reverse_tx') {
            const txId = String(body.transactionId ?? '').trim().toUpperCase();
            const amount = Number(body.amount ?? 0);
            if (!/^[A-Z0-9_-]{6,40}$/.test(txId)) {
              return {
                data: null,
                error: {
                  message:
                    'INVALID_TX_ID: M-Pesa TransactionID / Receipt must be 6–40 alphanumeric characters.',
                },
              };
            }
            if (!Number.isFinite(amount) || amount <= 0) {
              return {
                data: null,
                error: { message: 'Reversal amount must be greater than zero.' },
              };
            }
            const nowIso = new Date().toISOString();
            const opId = nextId('d9400001');
            const journalId = nextId('f4000001');
            const entryCount = tableRows('journal_entries').length + 1;

            tableRows('journal_entries').unshift({
              id: journalId,
              tenant_id: tenantId,
              branch_id: DEMO_BRANCH_1_ID,
              entry_no: `JRN-${String(entryCount).padStart(8, '0')}`,
              entry_date: nowIso.slice(0, 10),
              period_id: uid('f1000001', 1),
              source_type: 'ADJUSTMENT',
              source_id: opId,
              description: `M-Pesa Reversal for receipt ${txId}`,
              status: 'POSTED',
              reversed_by_entry_id: null,
              created_by: currentSession?.user.id ?? DEMO_ADMIN_ID,
              approved_by: null,
              posted_at: nowIso,
            });
            tableRows('journal_lines').push(
              {
                id: nextId('f5000001'),
                tenant_id: tenantId,
                entry_id: journalId,
                account_id: uid('f2000001', 4),
                cost_centre_id: null,
                debit: amount,
                credit: 0,
                memo: 'M-Pesa reversal debit adjustment',
                created_at: nowIso,
              },
              {
                id: nextId('f5000001'),
                tenant_id: tenantId,
                entry_id: journalId,
                account_id: uid('f2000001', 3),
                cost_centre_id: null,
                debit: 0,
                credit: amount,
                memo: 'M-Pesa clearing reduction from reversal',
                created_at: nowIso,
              }
            );

            tableRows('daraja_c2b_transactions').forEach((c) => {
              if (c.tenant_id === tenantId && c.trans_id === txId) {
                c.status = 'REVERSED';
              }
            });

            const operation: Row = {
              id: opId,
              tenant_id: tenantId,
              branch_id: null,
              actor_user_id: currentSession?.user.id ?? DEMO_ADMIN_ID,
              operation_type: 'REVERSAL',
              target_transaction_id: txId,
              target_msisdn: null,
              amount,
              originator_conversation_id: `REV_${String(seq).padStart(8, '0')}`,
              conversation_id: `AG_REV_${String(seq).padStart(8, '0')}`,
              status: 'COMPLETED',
              verified_customer_name: null,
              carrier_name: null,
              is_valid_msisdn: null,
              result_code: '0',
              result_desc: `Reversal of KES ${amount.toFixed(2)} for ${txId} completed and posted to ledger.`,
              remarks: String(body.remarks ?? 'Duplicate fee receipt reversal'),
              response_payload: { TransactionID: txId, ReversedAmount: amount },
              journal_entry_id: journalId,
              created_at: nowIso,
              updated_at: nowIso,
            };
            tableRows('daraja_transaction_ops').unshift(operation);
            return { data: { operation }, error: null };
          }

          return { data: null, error: { message: 'Unsupported Daraja treasury action.' } };
        }
        if (fnName === 'stripe-connect') {
          const action = String(body.action ?? 'status');
          const tenantId = String(body.tenantId ?? activeTenantId ?? DEMO_TENANT_ID);
          let acct = tableRows('stripe_connected_accounts').find((a) => a.tenant_id === tenantId);
          if (action === 'provision' && !acct) {
            acct = {
              tenant_id: tenantId,
              stripe_account_id: `acct_mock_${tenantId.slice(0, 8)}`,
              onboarding_status: 'ACTIVE',
              transfers_capability_status: 'active',
              requirements_status: 'none',
              payouts_enabled: true,
              details_submitted: true,
              platform_fee_bps: 150,
              default_currency: 'KES',
              country: String(body.country ?? 'US'),
              last_synced_at: new Date().toISOString(),
              created_at: NOW,
              updated_at: NOW,
            };
            tableRows('stripe_connected_accounts').push(acct);
          }
          if (action === 'sync' && acct) {
            acct.last_synced_at = new Date().toISOString();
            acct.onboarding_status = 'ACTIVE';
            acct.transfers_capability_status = 'active';
          }
          if (action === 'account_session') {
            return {
              data: {
                clientSecret: 'accs_mock_secret_connect',
                account: acct ?? null,
                mockMode: true,
              },
              error: null,
            };
          }
          if (action === 'refund') {
            const ord = tableRows('stripe_payment_orders').find(
              (o) => o.id === body.paymentOrderId
            );
            if (ord) ord.status = 'REFUNDED';
            return { data: { refund: { id: `re_mock_${Date.now()}` } }, error: null };
          }
          return { data: { account: acct ?? null }, error: null };
        }
        if (fnName === 'stripe-portal') {
          return {
            data: {
              url: `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'}/organization?portal=mock`,
              mockMode: true,
            },
            error: null,
          };
        }
        if (fnName === 'onboard-school') {
          const school = (body.school ?? {}) as Row;
          const branches = (body.branches ?? []) as Row[];
          const admin = (body.admin ?? {}) as Row;
          const tenantId = nextId('10000001');
          const settings =
            school.settings && typeof school.settings === 'object'
              ? { ...(school.settings as Row), onboarded_at: NOW }
              : { onboarded_at: NOW };
          tableRows('tenants').push({
            id: tenantId,
            name: school.name ?? 'New School',
            slug: school.slug ?? `school-${seq}`,
            domain: school.domain ?? null,
            status: school.status ?? 'ACTIVE',
            school_type: school.school_type ?? 'STANDALONE',
            settings,
            created_at: NOW,
            updated_at: NOW,
          });
          tableRows('roles').push({
            id: nextId('40000001'),
            tenant_id: tenantId,
            name: 'School Administrator',
            scope_level: 'TENANT',
            permissions: [
              'dashboard',
              'organization',
              'users',
              'roles',
              'curricula',
              'grade_levels',
              'calendar',
              'classrooms',
              'students',
              'enrollments',
              'cocurricular',
              'library',
              'timetable',
              'invoices',
              'finance',
              'communications',
              'boarding',
              'audit',
            ],
            is_system: true,
            created_at: NOW,
          });
          for (const br of branches) {
            tableRows('branches').push({
              id: nextId('20000001'),
              tenant_id: tenantId,
              name: br.name ?? 'Main Branch',
              code: br.code ?? `BR-${seq}`,
              timezone: br.timezone ?? 'Africa/Nairobi',
              currency: br.currency ?? 'KES',
              address: br.address ?? null,
              is_active: true,
              created_at: NOW,
              updated_at: NOW,
            });
          }
          tableRows('tenant_subscriptions').push({
            id: nextId('f9000001'),
            tenant_id: tenantId,
            tier: school.school_type === 'MULTI_BRANCH' ? 'MULTI_BRANCH_GROWTH' : 'CAMPUS_CORE',
            billing_interval: 'month',
            status: school.status === 'TRIAL' ? 'TRIALING' : 'ACTIVE',
            stripe_customer_account_id: null,
            stripe_subscription_id: null,
            stripe_price_id: null,
            current_period_start: NOW,
            current_period_end: new Date(Date.now() + 30 * 86_400_000).toISOString(),
            cancel_at_period_end: false,
            created_at: NOW,
            updated_at: NOW,
          });
          return {
            data: {
              tenant_id: tenantId,
              tenant_name: String(school.name ?? 'New School'),
              slug: String(school.slug ?? `school-${seq}`),
              school_type: school.school_type ?? 'STANDALONE',
              branch_count: branches.length,
              admin_email: String(admin.email ?? 'admin@school.edu'),
            },
            error: null,
          };
        }
        if (fnName === 'admin-create-user') {
          const id = nextId('30000001');
          tableRows('profiles').push({
            id,
            tenant_id: DEMO_TENANT_ID,
            email: body.email ?? `user${seq}@darasa360.edu`,
            first_name: body.first_name ?? 'Staff',
            last_name: body.last_name ?? 'Member',
            role: 'user',
            is_platform_admin: false,
            is_active: body.is_active ?? true,
            last_login_at: null,
            created_at: NOW,
            updated_at: NOW,
          });
          const assignments = (body.assignments ?? []) as Row[];
          for (const a of assignments) {
            tableRows('user_branch_roles').push({
              id: nextId('41000001'),
              tenant_id: DEMO_TENANT_ID,
              user_id: id,
              role_id: a.role_id,
              branch_id: a.branch_id ?? null,
              created_at: NOW,
            });
          }
          return { data: { id }, error: null };
        }
        if (fnName === 'brilio-sms') {
          const action = String(body.action ?? 'list_state');
          const tenantId = String(body.tenantId ?? activeTenantId ?? DEMO_TENANT_ID);

          const normalizePhone = (raw: string): string | null => {
            const stripped = raw.trim().replace(/[\s\-()]/g, '');
            if (/^0[17]\d{8}$/.test(stripped)) return `+254${stripped.slice(1)}`;
            if (/^[17]\d{8}$/.test(stripped)) return `+254${stripped}`;
            if (/^254[17]\d{8}$/.test(stripped)) return `+${stripped}`;
            if (/^\+[1-9]\d{7,14}$/.test(stripped)) return stripped;
            return null;
          };

          const resolveMockAudience = (
            audienceSource: string,
            branchId: string | null,
            classroomId: string | null,
            gradeLevelId: string | null
          ) => {
            const students = tableRows('students').filter(
              (s) =>
                s.tenant_id === tenantId &&
                (!branchId || s.branch_id === branchId) &&
                ['ACTIVE', 'APPLICANT'].includes(String(s.status ?? 'ACTIVE'))
            );
            const scopedStudentIds = new Set(students.map((s) => String(s.id)));
            let matchedStudentIds = scopedStudentIds;

            if (audienceSource === 'CLASSROOM' || audienceSource === 'GRADE_LEVEL') {
              const matched = new Set<string>();
              for (const enr of tableRows('enrollments')) {
                if (enr.tenant_id !== tenantId) continue;
                const sid = String(enr.student_id ?? '');
                if (!scopedStudentIds.has(sid)) continue;
                if (audienceSource === 'CLASSROOM' && classroomId && enr.classroom_id !== classroomId) {
                  continue;
                }
                if (audienceSource === 'GRADE_LEVEL' && gradeLevelId && enr.grade_level_id !== gradeLevelId) {
                  continue;
                }
                matched.add(sid);
              }
              matchedStudentIds = matched;
            } else if (audienceSource === 'OVERDUE_FEES') {
              const matched = new Set<string>();
              for (const inv of tableRows('invoices')) {
                if (inv.tenant_id !== tenantId) continue;
                if (branchId && inv.branch_id !== branchId) continue;
                if (!['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(String(inv.status ?? ''))) {
                  continue;
                }
                const balance = Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0);
                if (balance > 0 && scopedStudentIds.has(String(inv.student_id ?? ''))) {
                  matched.add(String(inv.student_id));
                }
              }
              matchedStudentIds = matched;
            }

            const links = tableRows('guardian_students').filter(
              (l) =>
                l.tenant_id === tenantId &&
                !l.access_revoked_at &&
                matchedStudentIds.has(String(l.student_id ?? ''))
            );
            const guardianIds = new Set(links.map((l) => String(l.guardian_id)));
            const guardians = tableRows('guardians').filter(
              (g) =>
                g.tenant_id === tenantId &&
                (guardianIds.size > 0
                  ? guardianIds.has(String(g.id))
                  : audienceSource === 'ALL_GUARDIANS' && !branchId)
            );

            const linkByGuardian = new Map<string, string>();
            for (const link of links) {
              if (!linkByGuardian.has(String(link.guardian_id)) || link.is_primary_communication) {
                linkByGuardian.set(String(link.guardian_id), String(link.student_id));
              }
            }

            const dedup = new Map<
              string,
              {
                phoneNumber: string;
                recipientName: string | null;
                guardianId: string | null;
                studentId: string | null;
              }
            >();
            let skippedInvalidCount = 0;

            for (const g of guardians) {
              const phone = normalizePhone(String(g.phone ?? ''));
              if (!phone) {
                if (g.phone) skippedInvalidCount += 1;
                continue;
              }
              if (!dedup.has(phone)) {
                dedup.set(phone, {
                  phoneNumber: phone,
                  recipientName: g.full_name ? String(g.full_name) : null,
                  guardianId: String(g.id),
                  studentId: linkByGuardian.get(String(g.id)) ?? null,
                });
              }
            }

            return { recipients: Array.from(dedup.values()), skippedInvalidCount };
          };

          if (action === 'config_get') {
            const config = tableRows('brilio_sms_configs').find((c) => c.tenant_id === tenantId) ?? null;
            return {
              data: {
                config,
                liveGatewayConfigured: true,
                defaultSenderId: 'DARASA360',
                brilioDocsUrl: 'https://developer.briliotechnologies.com/docs/overview',
                africasTalkingConfigured: true,
                africasTalkingUsername: 'sandbox',
              },
              error: null,
            };
          }

          if (action === 'config_save') {
            const senderId = String(body.senderId ?? '').trim();
            if (!/^[A-Za-z0-9_-]{2,11}$/.test(senderId)) {
              return {
                data: null,
                error: {
                  message:
                    'INVALID_SENDER_ID: Sender ID must be 2–11 alphanumeric characters (letters, numbers, hyphen, or underscore).',
                },
              };
            }
            const provider =
              body.provider === 'africastalking' ? 'africastalking' : 'brilio';
            const defaultSmsType =
              body.defaultSmsType === 'promotional' ? 'promotional' : 'transactional';
            const savedContactGroups = Array.isArray(body.savedContactGroups)
              ? body.savedContactGroups
              : [];
            const atUsername = body.africastalkingUsername ? String(body.africastalkingUsername).trim() : 'sandbox';
            const atSenderId = body.africastalkingSenderId ? String(body.africastalkingSenderId).trim() : 'DARASA360';
            const isEnabled = body.isEnabled !== false;
            const nowIso = new Date().toISOString();
            let config = tableRows('brilio_sms_configs').find((c) => c.tenant_id === tenantId);
            if (config) {
              config.provider = provider;
              config.sender_id = senderId;
              config.default_sms_type = defaultSmsType;
              config.saved_contact_groups = savedContactGroups;
              config.africastalking_username = atUsername;
              config.africastalking_sender_id = atSenderId;
              config.is_enabled = isEnabled;
              config.updated_at = nowIso;
            } else {
              config = {
                id: nextId('97000001'),
                tenant_id: tenantId,
                provider,
                sender_id: senderId,
                default_sms_type: defaultSmsType,
                saved_contact_groups: savedContactGroups,
                africastalking_username: atUsername,
                africastalking_sender_id: atSenderId,
                is_enabled: isEnabled,
                created_at: nowIso,
                updated_at: nowIso,
              };
              tableRows('brilio_sms_configs').push(config);
            }
            return {
              data: {
                config: { ...config },
                liveGatewayConfigured: true,
                defaultSenderId: 'DARASA360',
                brilioDocsUrl: 'https://developer.briliotechnologies.com/docs/overview',
                africasTalkingConfigured: true,
                africasTalkingUsername: atUsername,
              },
              error: null,
            };
          }

          if (action === 'list_state') {
            const config = tableRows('brilio_sms_configs').find((c) => c.tenant_id === tenantId) ?? null;
            const campaigns = tableRows('brilio_sms_campaigns')
              .filter((c) => c.tenant_id === tenantId)
              .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
            const recipients = tableRows('brilio_sms_recipients')
              .filter((r) => r.tenant_id === tenantId)
              .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
            return {
              data: {
                config,
                campaigns,
                recipients,
                liveGatewayConfigured: true,
                defaultSenderId: 'DARASA360',
                brilioDocsUrl: 'https://developer.briliotechnologies.com/docs/overview',
                africasTalkingConfigured: true,
                africasTalkingUsername: config?.africastalking_username || 'sandbox',
              },
              error: null,
            };
          }

          if (action === 'resolve_audience') {
            const resolved = resolveMockAudience(
              String(body.audienceSource ?? 'ALL_GUARDIANS'),
              body.branchId && body.branchId !== 'all' ? String(body.branchId) : null,
              body.classroomId ? String(body.classroomId) : null,
              body.gradeLevelId ? String(body.gradeLevelId) : null
            );
            return {
              data: {
                totalRecipients: resolved.recipients.length,
                skippedInvalidCount: resolved.skippedInvalidCount,
                recipients: resolved.recipients,
              },
              error: null,
            };
          }

          const buildCreditSummary = () => {
            let acc = tableRows('sms_credit_accounts').find((a) => a.tenant_id === tenantId);
            if (!acc) {
              acc = {
                tenant_id: tenantId,
                free_total: 0,
                free_used: 0,
                bought_remaining: 150,
                price_per_sms_kes: 1,
                updated_at: NOW,
              };
              tableRows('sms_credit_accounts').push(acc);
              tableRows('sms_credit_movements').push({
                id: nextId('97300001'),
                tenant_id: tenantId,
                type: 'GRANT',
                title: 'Grant',
                reason: 'signup_bonus',
                delta: 150,
                balance_after: 150,
                amount_kes: null,
                phone_number: null,
                reference: null,
                created_at: '2026-12-03T22:18:00.000Z',
              });
            }
            const freeTotal = Number(acc.free_total ?? 0);
            const freeUsed = Number(acc.free_used ?? 0);
            const freeRemaining = Math.max(0, freeTotal - freeUsed);
            const boughtRemaining = Math.max(0, Number(acc.bought_remaining ?? 0));
            const sub = tableRows('tenant_subscriptions').find(
              (s) => s.tenant_id === tenantId && s.status === 'ACTIVE'
            );
            const movements = tableRows('sms_credit_movements')
              .filter((m) => m.tenant_id === tenantId)
              .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

            return {
              totalAvailable: freeRemaining + boughtRemaining,
              freeTotal,
              freeUsed,
              freeRemaining,
              boughtRemaining,
              pricePerSmsKes: Number(acc.price_per_sms_kes ?? 1),
              hasActivePlan: Boolean(sub),
              planName: sub?.tier ? String(sub.tier) : null,
              movements,
            };
          };

          if (action === 'credits_get') {
            return { data: buildCreditSummary(), error: null };
          }

          if (action === 'credits_topup') {
            const messagesCount = Math.round(Number(body.messagesCount ?? 0));
            if (!Number.isFinite(messagesCount) || messagesCount < 10 || messagesCount > 10000) {
              return {
                data: null,
                error: { message: 'Choose between 10 and 10,000 messages to purchase.' },
              };
            }
            const normalizedPhone = normalizePhone(String(body.phoneNumber ?? ''));
            if (!normalizedPhone) {
              return {
                data: null,
                error: {
                  message: 'Enter a valid M-Pesa phone number (e.g. 254712345678 or 0712345678).',
                },
              };
            }

            const prevSummary = buildCreditSummary();
            const acc = tableRows('sms_credit_accounts').find((a) => a.tenant_id === tenantId)!;
            const amountKes = messagesCount * prevSummary.pricePerSmsKes;
            const newBought = Number(acc.bought_remaining ?? 0) + messagesCount;
            acc.bought_remaining = newBought;
            const nowIso = new Date().toISOString();
            acc.updated_at = nowIso;

            const newTotal = prevSummary.freeRemaining + newBought;
            const reference = `MPESA-SMS-${String(seq).padStart(4, '0')}`;
            const movement = {
              id: nextId('97300001'),
              tenant_id: tenantId,
              type: 'TOPUP',
              title: 'M-Pesa top-up',
              reason: `mpesa_stk · ${normalizedPhone}`,
              delta: messagesCount,
              balance_after: newTotal,
              amount_kes: amountKes,
              phone_number: normalizedPhone,
              reference,
              created_at: nowIso,
            };
            tableRows('sms_credit_movements').unshift(movement);
            tableRows('daraja_stk_requests').unshift({
              id: nextId('d1000001'),
              tenant_id: tenantId,
              purpose: 'WALLET_TOPUP',
              phone_number: normalizedPhone,
              account_reference: reference,
              amount_cents: amountKes * 100,
              currency: 'KES',
              status: 'SUCCEEDED',
              mpesa_receipt_number: reference,
              created_at: nowIso,
              updated_at: nowIso,
            });

            return {
              data: {
                summary: buildCreditSummary(),
                movement,
                messagesAdded: messagesCount,
                amountKes,
                phoneNumber: normalizedPhone,
                reference,
                mode: 'SIMULATION',
              },
              error: null,
            };
          }

          if (action === 'send_bulk') {
            const config = tableRows('brilio_sms_configs').find((c) => c.tenant_id === tenantId);
            if (config && config.is_enabled === false) {
              return {
                data: null,
                error: { message: 'Brilio Bulk SMS is disabled for this school.' },
              };
            }
            const provider =
              body.provider === 'africastalking' ? 'africastalking' : 'brilio';
            const sendPath = String(body.sendPath ?? 'direct');
            if (provider === 'africastalking' && sendPath !== 'direct') {
              return {
                data: null,
                error: {
                  message:
                    "Africa's Talking gateway supports direct recipient sends (including school audiences and custom numbers).",
                },
              };
            }
            const smsType = body.smsType === 'promotional' ? 'promotional' : 'transactional';
            const senderId = String(body.senderId ?? config?.sender_id ?? 'DARASA360').trim();
            const message = String(body.message ?? '').trim();
            const schedule = provider === 'brilio' && Boolean(body.schedule);
            const scheduledDate = String(body.date ?? '').trim();
            const scheduledTime = String(body.sendTime ?? '').trim();

            if (!/^[A-Za-z0-9_-]{2,11}$/.test(senderId)) {
              return {
                data: null,
                error: { message: 'INVALID_SENDER_ID: Sender ID must be 2–11 alphanumeric characters.' },
              };
            }
            if (!message || message.length > 1600) {
              return {
                data: null,
                error: { message: 'INVALID_MESSAGE: Message must be between 1 and 1,600 characters.' },
              };
            }
            if (schedule && (smsType !== 'promotional' || !/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate))) {
              return {
                data: null,
                error: {
                  message: 'Scheduling requires promotional sms_type and a valid date (YYYY-MM-DD).',
                },
              };
            }

            const nowIso = new Date().toISOString();
            const campaignId = nextId('97100001');
            const audienceSource = String(
              body.audienceSource ??
                (sendPath === 'group'
                  ? 'CONTACT_GROUP'
                  : sendPath === 'file_upload'
                    ? 'CSV_UPLOAD'
                    : 'CUSTOM_NUMBERS')
            );
            const branchId = body.branchId && body.branchId !== 'all' ? String(body.branchId) : null;
            const campaignName = body.campaignName ? String(body.campaignName).trim() : null;
            const segments = message.length <= 160 ? 1 : Math.ceil(message.length / 153);

            const resolvedList: Array<{
              phoneNumber: string;
              recipientName: string | null;
              guardianId: string | null;
              studentId: string | null;
            }> = [];

            if (sendPath === 'group') {
              const groupId = String(body.contactGroupId ?? '').trim();
              if (!groupId) {
                return { data: null, error: { message: 'contactGroupId is required for group sends.' } };
              }
              const batchId = 4800 + seq;
              const txId = `brilio_grp_${seq}`;
              const estRecipients = 25;
              const costKes = Number((estRecipients * segments * 0.8).toFixed(2));
              const campaign = {
                id: campaignId,
                tenant_id: tenantId,
                branch_id: branchId,
                actor_user_id: currentSession?.user.id ?? DEMO_ADMIN_ID,
                campaign_name: campaignName,
                audience_source: audienceSource,
                send_path: 'group',
                sms_type: smsType,
                provider: body.provider === 'africastalking' ? 'africastalking' : 'brilio',
                sender_id: senderId,
                message,
                contact_group_id: groupId,
                scheduled: schedule,
                scheduled_date: schedule ? scheduledDate : null,
                scheduled_time: schedule && scheduledTime ? scheduledTime : null,
                total_recipients: estRecipients,
                batch_count: 1,
                batch_ids: [batchId],
                transaction_ids: [txId],
                cost_kes: costKes,
                status: schedule ? 'SCHEDULED' : 'SIMULATED',
                provider_mode: 'SIMULATION',
                error_message: null,
                metadata: {
                  mockMode: true,
                  provider: body.provider === 'africastalking' ? 'africastalking' : 'brilio',
                },
                created_at: nowIso,
                updated_at: nowIso,
              };
              tableRows('brilio_sms_campaigns').push(campaign);
              return {
                data: {
                  campaign,
                  batchIds: [batchId],
                  transactionIds: [txId],
                  totalRecipients: estRecipients,
                  costKes: costKes.toFixed(2),
                  provider: campaign.provider,
                },
                error: null,
              };
            }

            if (sendPath === 'file_upload') {
              const csvContent = String(body.csvContent ?? '').trim();
              if (!csvContent) {
                return { data: null, error: { message: 'CSV file content is required for file_upload.' } };
              }
              const lines = csvContent
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter(Boolean);
              for (const line of lines) {
                const cols = line.split(',').map((c) => c.trim().replace(/^["']|["']$/g, ''));
                for (const col of cols) {
                  const phone = normalizePhone(col);
                  if (phone) {
                    resolvedList.push({
                      phoneNumber: phone,
                      recipientName: cols.length > 1 && cols[0] !== col ? cols[0] : null,
                      guardianId: null,
                      studentId: null,
                    });
                    break;
                  }
                }
              }
              if (resolvedList.length === 0) {
                return {
                  data: null,
                  error: { message: 'No valid phone numbers found in the uploaded CSV.' },
                };
              }
            } else {
              const rawRecs = Array.isArray(body.recipients) ? body.recipients : [];
              const dedup = new Map<string, (typeof resolvedList)[number]>();
              if (rawRecs.length > 0) {
                for (const entry of rawRecs) {
                  if (typeof entry === 'string') {
                    const p = normalizePhone(entry);
                    if (p && !dedup.has(p)) {
                      dedup.set(p, { phoneNumber: p, recipientName: null, guardianId: null, studentId: null });
                    }
                  } else if (entry && typeof entry === 'object') {
                    const row = entry as Record<string, unknown>;
                    const p = normalizePhone(String(row.phoneNumber ?? row.phone ?? ''));
                    if (p && !dedup.has(p)) {
                      dedup.set(p, {
                        phoneNumber: p,
                        recipientName: row.recipientName ? String(row.recipientName) : null,
                        guardianId: row.guardianId ? String(row.guardianId) : null,
                        studentId: row.studentId ? String(row.studentId) : null,
                      });
                    }
                  }
                }
                resolvedList.push(...dedup.values());
              } else {
                const resolved = resolveMockAudience(
                  audienceSource,
                  branchId,
                  body.classroomId ? String(body.classroomId) : null,
                  body.gradeLevelId ? String(body.gradeLevelId) : null
                );
                resolvedList.push(...resolved.recipients);
              }

              if (resolvedList.length === 0) {
                return {
                  data: null,
                  error: { message: 'No valid recipient phone numbers were found for this send.' },
                };
              }
            }

            const chunks: Array<typeof resolvedList> = [];
            for (let i = 0; i < resolvedList.length; i += 50) {
              chunks.push(resolvedList.slice(i, i + 50));
            }

            const batchIds: number[] = [];
            const transactionIds: string[] = [];
            chunks.forEach((chunk, idx) => {
              const batchId = 4800 + seq + idx;
              const txId = `brilio_tx_${seq}_${idx + 1}`;
              batchIds.push(batchId);
              transactionIds.push(txId);
              for (const rec of chunk) {
                tableRows('brilio_sms_recipients').push({
                  id: nextId('97200001'),
                  tenant_id: tenantId,
                  campaign_id: campaignId,
                  guardian_id: rec.guardianId,
                  student_id: rec.studentId,
                  recipient_name: rec.recipientName,
                  phone_number: rec.phoneNumber,
                  batch_index: idx + 1,
                  brilio_batch_id: batchId,
                  brilio_transaction_id: txId,
                  status: schedule ? 'SCHEDULED' : 'SIMULATED',
                  error_message: null,
                  created_at: nowIso,
                });
              }
            });

            const costKes = Number((resolvedList.length * segments * 0.8).toFixed(2));
            const campaign = {
              id: campaignId,
              tenant_id: tenantId,
              branch_id: branchId,
              actor_user_id: currentSession?.user.id ?? DEMO_ADMIN_ID,
              campaign_name: campaignName,
              audience_source: audienceSource,
              send_path: sendPath,
              sms_type: smsType,
              sender_id: senderId,
              message,
              contact_group_id: null,
              scheduled: schedule,
              scheduled_date: schedule ? scheduledDate : null,
              scheduled_time: schedule && scheduledTime ? scheduledTime : null,
              total_recipients: resolvedList.length,
              batch_count: chunks.length,
              batch_ids: batchIds,
              transaction_ids: transactionIds,
              cost_kes: costKes,
              status: schedule ? 'SCHEDULED' : 'SIMULATED',
              provider_mode: 'SIMULATION',
              provider: body.provider === 'africastalking' ? 'africastalking' : 'brilio',
              error_message: null,
              metadata: { mockMode: true, provider: body.provider === 'africastalking' ? 'africastalking' : 'brilio' },
              created_at: nowIso,
              updated_at: nowIso,
            };
            tableRows('brilio_sms_campaigns').push(campaign);

            const creditAcc = tableRows('sms_credit_accounts').find((a) => a.tenant_id === tenantId);
            if (creditAcc && resolvedList.length > 0) {
              const deducted = resolvedList.length * segments;
              const freeAvail = Math.max(0, Number(creditAcc.free_total ?? 0) - Number(creditAcc.free_used ?? 0));
              const usedFromFree = Math.min(freeAvail, deducted);
              const remainder = deducted - usedFromFree;
              creditAcc.free_used = Number(creditAcc.free_used ?? 0) + usedFromFree;
              creditAcc.bought_remaining = Math.max(0, Number(creditAcc.bought_remaining ?? 0) - remainder);
              creditAcc.updated_at = nowIso;
              const nextBal =
                Math.max(0, Number(creditAcc.free_total ?? 0) - Number(creditAcc.free_used ?? 0)) +
                Number(creditAcc.bought_remaining ?? 0);
              tableRows('sms_credit_movements').unshift({
                id: nextId('97300001'),
                tenant_id: tenantId,
                type: 'DISPATCH',
                title: campaignName || 'Bulk SMS dispatch',
                reason: `campaign_${sendPath}`,
                delta: -deducted,
                balance_after: nextBal,
                amount_kes: costKes,
                phone_number: null,
                reference: transactionIds[0] ?? null,
                created_at: nowIso,
              });
            }

            return {
              data: {
                campaign,
                batchIds,
                transactionIds,
                totalRecipients: resolvedList.length,
                costKes: costKes.toFixed(2),
                provider: campaign.provider,
              },
              error: null,
            };
          }
        }
          return { data: null, error: null };
        } finally {
          persistDb();
        }
      },
    },
    storage: {
      from: (bucketName: string) => ({
        upload: async (path: string, file: File, options?: { upsert?: boolean }) => {
          if (typeof window === 'undefined') {
            return { data: null, error: { message: 'File uploads require a browser.' } };
          }
          const key = `${bucketName}/${path}`;
          try {
            const storedFiles = JSON.parse(
              window.localStorage.getItem(STORAGE_FILES_KEY) ?? '{}'
            ) as Record<string, { dataUrl: string; name: string; type: string }>;
            if (storedFiles[key] && !options?.upsert) {
              return { data: null, error: { message: 'A file with this path already exists.' } };
            }
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === 'string') resolve(reader.result);
                else reject(new Error('The selected file could not be read.'));
              };
              reader.onerror = () => reject(reader.error ?? new Error('The selected file could not be read.'));
              reader.readAsDataURL(file);
            });
            storedFiles[key] = { dataUrl, name: file.name, type: file.type };
            window.localStorage.setItem(STORAGE_FILES_KEY, JSON.stringify(storedFiles));
            return { data: { path: key }, error: null };
          } catch (error) {
            return {
              data: null,
              error: {
                message: error instanceof Error ? error.message : 'Unable to save the selected file.',
              },
            };
          }
        },
        getPublicUrl: (path: string) => {
          if (typeof window === 'undefined') return { data: { publicUrl: path } };
          const storedFiles = JSON.parse(
            window.localStorage.getItem(STORAGE_FILES_KEY) ?? '{}'
          ) as Record<string, { dataUrl: string }>;
          return {
            data: { publicUrl: storedFiles[`${bucketName}/${path}`]?.dataUrl ?? path },
          };
        },
      }),
    },
  };

  return mockClient;
}
