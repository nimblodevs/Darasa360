import type { Session, SupabaseClient, User } from '@supabase/supabase-js';

type Row = Record<string, unknown>;

const STORAGE_SESSION_KEY = 'darasa360.mock_session';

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
        settings: { academic_currency: 'KES' },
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
    activity_events: [],
    activity_event_participants: [],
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
    library_categories: [
      {
        id: uid('94000001', 1),
        tenant_id: DEMO_TENANT_ID,
        name: 'Mathematics & Sciences',
        code: 'SCI',
        description: 'Core STEM textbooks, workbooks, and laboratory manuals.',
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('94000001', 2),
        tenant_id: DEMO_TENANT_ID,
        name: 'Languages & Literature',
        code: 'LIT',
        description: 'Set books, grammar references, and English/Kiswahili readers.',
        is_active: true,
        created_at: NOW,
      },
      {
        id: uid('94000001', 3),
        tenant_id: DEMO_TENANT_ID,
        name: 'General Reference',
        code: 'REF',
        description: 'Atlases, dictionaries, and encyclopedia sets.',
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
        subject_area: 'Mathematics',
        grade_level: 'Year 10',
        shelf_location: 'Shelf A-04',
        daily_fine_amount: 25,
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
        subject_area: 'English Language',
        grade_level: 'Year 10',
        shelf_location: 'Shelf B-11',
        daily_fine_amount: 20,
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
        subject_area: 'Science',
        grade_level: 'Grade 6',
        shelf_location: 'Shelf C-02',
        daily_fine_amount: 15,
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
        status: 'OVERDUE',
        return_condition: null,
        fine_amount: 0,
        fine_paid: false,
        notes: 'Literature essay reading',
        issued_by: DEMO_ADMIN_ID,
        created_at: NOW,
        updated_at: NOW,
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

export function createMockSupabaseClient(): SupabaseClient {
  const db = createInitialDb();
  let activeTenantId: string | null = DEMO_TENANT_ID;
  let invoiceCounter = 4;

  type AuthListener = (event: string, session: Session | null) => void;
  const listeners = new Set<AuthListener>();

  function buildSession(userId: string, email: string): Session {
    const user: User = {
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

  function loadStoredSession(): Session | null {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_SESSION_KEY) : null;
      if (!raw) return null;
      return JSON.parse(raw) as Session;
    } catch {
      return null;
    }
  }

  let currentSession: Session | null = loadStoredSession();

  function persistSession(next: Session | null, event: string) {
    currentSession = next;
    try {
      if (typeof window !== 'undefined') {
        if (next) {
          window.localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(next));
        } else {
          window.localStorage.removeItem(STORAGE_SESSION_KEY);
        }
      }
    } catch {
      // ignore storage errors
    }
    listeners.forEach((cb) => cb(event, next));
  }

  function tableRows(name: string): Row[] {
    if (!db[name]) db[name] = [];
    return db[name];
  }

  function makeQueryBuilder(tableName: string) {
    type Op = 'select' | 'insert' | 'update' | 'upsert' | 'delete';
    let op: Op = 'select';
    let writePayload: Row | Row[] | null = null;
    let onConflictCols: string[] = [];
    const filters: Array<(r: Row) => boolean> = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let maxRows: number | null = null;
    let expectSingle = false;
    let expectMaybeSingle = false;
    let returnSelected = false;

    function execute(): { data: unknown; error: { message: string; code?: string } | null } {
      const rows = tableRows(tableName);

      if (op === 'insert' && writePayload) {
        const items = (Array.isArray(writePayload) ? writePayload : [writePayload]).map((item) => ({
          id: nextId(tableName.slice(0, 4)),
          created_at: NOW,
          updated_at: NOW,
          ...item,
        }));
        rows.push(...items);
        if (returnSelected) {
          return { data: expectSingle ? items[0] : items, error: null };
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
        return { data: expectSingle ? results[0] : results, error: null };
      }

      if (op === 'update' && writePayload) {
        const patch = writePayload as Row;
        const updated: Row[] = [];
        for (let i = 0; i < rows.length; i += 1) {
          if (filters.every((fn) => fn(rows[i]))) {
            rows[i] = { ...rows[i], ...patch, updated_at: NOW };
            updated.push(rows[i]);
          }
        }
        return { data: expectSingle ? (updated[0] ?? null) : updated, error: null };
      }

      if (op === 'delete') {
        const remaining = rows.filter((r) => !filters.every((fn) => fn(r)));
        db[tableName] = remaining;
        return { data: null, error: null };
      }

      // select
      let result = rows.filter((r) => filters.every((fn) => fn(r)));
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

    const builder = {
      select() {
        if (op !== 'select') {
          returnSelected = true;
        }
        return builder;
      },
      insert(payload: Row | Row[]) {
        op = 'insert';
        writePayload = payload;
        return builder;
      },
      update(payload: Row) {
        op = 'update';
        writePayload = payload;
        return builder;
      },
      upsert(payload: Row | Row[], opts?: { onConflict?: string }) {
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
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq(col: string, val: unknown) {
        filters.push((r) => r[col] !== val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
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
      then<TResult1 = unknown, TResult2 = never>(
        onfulfilled?: ((value: { data: unknown; error: { message: string; code?: string } | null }) => TResult1 | PromiseLike<TResult1>) | null,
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
      switch (fn) {
        case 'switch_school': {
          activeTenantId = (params.p_tenant_id as string | null) ?? DEMO_TENANT_ID;
          return { data: activeTenantId, error: null };
        }
        case 'list_school_directory': {
          const entries = tableRows('tenants').map((t) => ({
            school_id: t.id,
            school_name: t.name,
            school_slug: t.slug,
            school_domain: t.domain,
            school_status: t.status,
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
          }));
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
          }
          return { data: inv ?? null, error: null };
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
        default:
          return { data: null, error: null };
      }
    },
    functions: {
      async invoke(fnName: string, options?: { body?: Row }) {
        const body = options?.body ?? {};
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
        return { data: null, error: null };
      },
    },
    storage: {
      from: () => ({
        upload: async () => ({ data: null, error: null }),
        getPublicUrl: (path: string) => ({ data: { publicUrl: path } }),
      }),
    },
  };

  return mockClient as unknown as SupabaseClient;
}
