import type { ReactNode } from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCsv, sanitizeSpreadsheetCell } from '@/lib/export';
import { supabase } from '@/lib/supabase';
import {
  getStoredTeacherLocale,
  setStoredTeacherLocale,
  translateTeacher,
} from '@/lib/teacherI18n';
import { fetchChildAcademicSnapshot } from '@/lib/portalsApi';
import {
  addDaysIso,
  createExamSessionWithPapers,
  createSchemeOfWork,
  createTeachingNote,
  generateLessonPlansFromScheme,
  getHodSupervisionDashboard,
  getMondayIso,
  getPortalSettings,
  getWeeklyLessonSlots,
  listExamSessionSetupOptions,
  listSchemesWithTopics,
  previewAssessmentImportGrid,
  previewLessonPlansFromScheme,
  previewLeaveImpact,
  recordLessonDelivery,
  renderRemarkSnippet,
  reviewLessonPlan,
  saveSchemeTopic,
  sendParentMessage,
  submitLessonPlanForReview,
  suggestRemarkCategory,
  updatePortalSettings,
  upsertGuidedLessonPlan,
} from '@/lib/teacherPortalApi';
import StudentDashboardPage from '@/pages/student/StudentDashboardPage';
import TeacherDashboardPage from '@/pages/teacher/TeacherDashboardPage';
import TeacherGradebookPage from '@/pages/teacher/TeacherGradebookPage';
import TeacherPlanningPage from '@/pages/teacher/TeacherPlanningPage';
import TeacherRemarksPage from '@/pages/teacher/TeacherRemarksPage';
import TeacherSelfServicePage from '@/pages/teacher/TeacherSelfServicePage';
import { GuidedLessonPlanBuilder } from '@/pages/teacher/planning/GuidedLessonPlanBuilder';
import { RecordLessonModal } from '@/pages/teacher/planning/RecordLessonModal';
import type { Assessment, AssessmentScore, Student, TeacherClassRoster } from '@/types/types';

const DEMO_TENANT_ID = '10000001-0000-4000-8000-000000000001';
const DEMO_TEACHER_1_ID = '30000001-0000-4000-8000-000000000004';
const DEMO_TEACHER_2_ID = '30000001-0000-4000-8000-000000000005';
const DEMO_STUDENT_1_ID = '70000001-0000-4000-8000-000000000001';
const DEMO_STUDENT_2_ID = '70000001-0000-4000-8000-000000000002';
const OPEN_ASSESSMENT_ID = 'a2000001-0000-4000-8000-000000000001';
const LOCKED_ASSESSMENT_ID = 'a2000001-0000-4000-8000-000000000003';

const mocks = vi.hoisted(() => ({
  auth: {
    profile: {
      id: '30000001-0000-4000-8000-000000000004',
      tenant_id: '10000001-0000-4000-8000-000000000001',
      first_name: 'Samuel',
      last_name: 'Kiprop',
      email: 'teacher@darasa360.edu',
      role: 'user',
      is_platform_admin: false,
      is_active: true,
    },
  },
  workspace: {
    tenant: { id: '10000001-0000-4000-8000-000000000001', name: 'Acacia Ridge Academy' },
    branches: [
      {
        id: '20000001-0000-4000-8000-000000000001',
        tenant_id: '10000001-0000-4000-8000-000000000001',
        name: 'Main Campus',
        currency: 'KES',
      },
    ],
    profiles: [
      {
        id: '30000001-0000-4000-8000-000000000004',
        first_name: 'Samuel',
        last_name: 'Kiprop',
        email: 'teacher@darasa360.edu',
      },
      {
        id: '30000001-0000-4000-8000-000000000005',
        first_name: 'Faith',
        last_name: 'Mutua',
        email: 'faith.mutua@darasa360.edu',
      },
    ],
    activeTeacherId: '30000001-0000-4000-8000-000000000004',
    student: null as Student | null,
    isAdmin: false,
    isPlatformAdmin: false,
    can: vi.fn(() => true),
    canPar: vi.fn(() => true),
    branchName: vi.fn(() => 'Main Campus'),
  },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  useWorkspace: () => mocks.workspace,
}));

vi.mock('@/hooks/use-school-settings', () => ({
  useSchoolSettings: () => ({ currency: 'KES' }),
}));

function renderWithRouter(ui: ReactNode, initialEntry = '/teacher') {
  return render(<MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>);
}

async function signInAsTeacher1() {
  await supabase.auth.signInWithPassword({
    email: 'teacher@darasa360.edu',
    password: 'demo-password',
  });
}

async function signInAsTeacher2() {
  await supabase.auth.signInWithPassword({
    email: 'faith.mutua@darasa360.edu',
    password: 'demo-password',
  });
}

describe('Teacher Portal Enterprise Upgrade', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    setStoredTeacherLocale('en');
    await signInAsTeacher1();
  });

  afterEach(() => {
    cleanup();
  });

  it('rejects out-of-range marks without clamping, rejects stale versions, guards locked assessments, and logs history', async () => {
    // 1. Non-clamping validation: > max_score (50) and < 0 must return INVALID / OUT_OF_RANGE
    const invalidRes = await supabase.rpc('upsert_assessment_scores', {
      p_tenant_id: DEMO_TENANT_ID,
      p_assessment_id: OPEN_ASSESSMENT_ID,
      p_rows: [
        { student_id: DEMO_STUDENT_1_ID, status: 'SCORED', score: 99, base_version: 1 },
        { student_id: DEMO_STUDENT_2_ID, status: 'SCORED', score: -4, base_version: 1 },
      ],
    });
    expect(invalidRes.error).toBeNull();
    const invalidRows = (invalidRes.data as { results: Array<{ student_id: string; result: string; error?: string }> }).results;
    expect(invalidRows).toEqual([
      { student_id: DEMO_STUDENT_1_ID, result: 'INVALID', error: 'OUT_OF_RANGE' },
      { student_id: DEMO_STUDENT_2_ID, result: 'INVALID', error: 'OUT_OF_RANGE' },
    ]);

    // 2. Valid update increments version and records append-only history
    const { data: beforeRow } = await supabase
      .from('assessment_scores')
      .select('score, version')
      .eq('assessment_id', OPEN_ASSESSMENT_ID)
      .eq('student_id', DEMO_STUDENT_1_ID)
      .single();
    const baseVer = Number((beforeRow as { version: number }).version);

    const saveRes = await supabase.rpc('upsert_assessment_scores', {
      p_tenant_id: DEMO_TENANT_ID,
      p_assessment_id: OPEN_ASSESSMENT_ID,
      p_rows: [
        {
          student_id: DEMO_STUDENT_1_ID,
          status: 'SCORED',
          score: 47,
          base_version: baseVer,
          comment: 'Verified working out',
        },
      ],
      p_reason: 'Term mid-check update',
    });
    expect(saveRes.error).toBeNull();
    const savedResults = (saveRes.data as { results: Array<{ result: string; version: number }> }).results;
    expect(savedResults[0].result).toBe('SAVED');
    expect(savedResults[0].version).toBe(baseVer + 1);

    const { data: historyRows } = await supabase
      .from('assessment_score_history')
      .select('*')
      .eq('assessment_id', OPEN_ASSESSMENT_ID)
      .eq('student_id', DEMO_STUDENT_1_ID);
    expect((historyRows ?? []).length).toBeGreaterThanOrEqual(1);
    const latestHistory = (historyRows as Array<{ new_score: number; reason: string }>)[0];
    expect(latestHistory.new_score).toBe(47);
    expect(latestHistory.reason).toBe('Term mid-check update');

    // 3. Stale base_version yields CONFLICT with authoritative server snapshot
    const conflictRes = await supabase.rpc('upsert_assessment_scores', {
      p_tenant_id: DEMO_TENANT_ID,
      p_assessment_id: OPEN_ASSESSMENT_ID,
      p_rows: [
        { student_id: DEMO_STUDENT_1_ID, status: 'SCORED', score: 42, base_version: baseVer },
      ],
    });
    const conflictItem = (
      conflictRes.data as { results: Array<{ result: string; server?: { score: number; version: number } }> }
    ).results[0];
    expect(conflictItem.result).toBe('CONFLICT');
    expect(conflictItem.server?.score).toBe(47);
    expect(conflictItem.server?.version).toBe(baseVer + 1);

    // 4. Locked assessment blocks direct GRID saves unless p_via === 'CHANGE_REQUEST'
    const lockedDirect = await supabase.rpc('upsert_assessment_scores', {
      p_tenant_id: DEMO_TENANT_ID,
      p_assessment_id: LOCKED_ASSESSMENT_ID,
      p_rows: [{ student_id: DEMO_STUDENT_1_ID, status: 'SCORED', score: 91 }],
      p_via: 'GRID',
    });
    expect(lockedDirect.error?.message).toContain('MARKS_LOCKED');

    const lockedViaChangeReq = await supabase.rpc('upsert_assessment_scores', {
      p_tenant_id: DEMO_TENANT_ID,
      p_assessment_id: LOCKED_ASSESSMENT_ID,
      p_rows: [{ student_id: DEMO_STUDENT_1_ID, status: 'SCORED', score: 91 }],
      p_via: 'CHANGE_REQUEST',
      p_reason: 'Approved moderation adjustment',
    });
    expect(lockedViaChangeReq.error).toBeNull();
    expect(
      (lockedViaChangeReq.data as { results: Array<{ result: string }> }).results[0].result
    ).toBe('SAVED');
  });

  it('enforces Segregation of Duties (SoD) on mark change request review and applies approved changes by a peer', async () => {
    const reqInsert = await supabase
      .from('mark_change_requests')
      .insert({
        tenant_id: DEMO_TENANT_ID,
        assessment_id: LOCKED_ASSESSMENT_ID,
        requested_by: DEMO_TEACHER_1_ID,
        reason: 'Re-totalled page 2 essay points (+2)',
        changes: [
          {
            student_id: DEMO_STUDENT_2_ID,
            old_score: 74,
            score: 76,
            old_status: 'SCORED',
            status: 'SCORED',
            base_version: 1,
          },
        ],
        status: 'PENDING',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    expect(reqInsert.error).toBeNull();
    const requestId = (reqInsert.data as { id: string }).id;

    // Requester tries to approve their own request -> must fail with SOD_VIOLATION
    await signInAsTeacher1();
    const selfReview = await supabase.rpc('review_mark_change_request', {
      p_tenant_id: DEMO_TENANT_ID,
      p_request_id: requestId,
      p_decision: 'APPROVED',
      p_review_note: 'Self approval attempt',
    });
    expect(selfReview.error?.message).toContain('SOD_VIOLATION');

    // Peer reviewer (Faith Mutua) approves -> succeeds and updates score
    await signInAsTeacher2();
    const peerReview = await supabase.rpc('review_mark_change_request', {
      p_tenant_id: DEMO_TENANT_ID,
      p_request_id: requestId,
      p_decision: 'APPROVED',
      p_review_note: 'Verified script page 2 addition',
    });
    expect(peerReview.error).toBeNull();
    expect((peerReview.data as { status: string }).status).toBe('APPROVED');

    const { data: updatedScore } = await supabase
      .from('assessment_scores')
      .select('score')
      .eq('assessment_id', LOCKED_ASSESSMENT_ID)
      .eq('student_id', DEMO_STUDENT_2_ID)
      .single();
    expect((updatedScore as { score: number }).score).toBe(76);
  });

  it('enforces parent messaging guardrails: TEMPLATES_ONLY, 320-char SMS limit, quiet-hours queueing, and hourly rate limits', async () => {
    // 1. TEMPLATES_ONLY rejects free-text message without templateKey
    await expect(
      sendParentMessage({
        schoolId: DEMO_TENANT_ID,
        senderStaffId: DEMO_TEACHER_1_ID,
        studentId: DEMO_STUDENT_1_ID,
        channel: 'SMS',
        freeTextBody: 'Unapproved custom message',
        now: new Date(2026, 6, 15, 10, 0, 0),
      })
    ).rejects.toThrow(/TEMPLATE_REQUIRED/);

    // 2. Quiet hours (21:00 local time) queues the message instead of immediate send
    const queuedMsg = await sendParentMessage({
      schoolId: DEMO_TENANT_ID,
      senderStaffId: DEMO_TEACHER_1_ID,
      studentId: DEMO_STUDENT_1_ID,
      channel: 'SMS',
      templateKey: 'ABSENCE_CHECK_IN',
      now: new Date(2026, 6, 15, 21, 15, 0),
    });
    expect(queuedMsg.status).toBe('QUEUED');
    expect(queuedMsg.not_before).toBeTruthy();

    // 3. Switch temporarily to FREE_TEXT_WITH_AUDIT with hourly limit 2 to test SMS length limit & rate limiting
    const original = await getPortalSettings(DEMO_TENANT_ID);
    try {
      await updatePortalSettings(DEMO_TENANT_ID, DEMO_TEACHER_1_ID, {
        parent_messaging: 'FREE_TEXT',
        messages_per_teacher_per_hour: 2,
      });

      // > 320 char SMS fails
      await expect(
        sendParentMessage({
          schoolId: DEMO_TENANT_ID,
          senderStaffId: DEMO_TEACHER_1_ID,
          studentId: DEMO_STUDENT_1_ID,
          channel: 'SMS',
          freeTextBody: 'A'.repeat(321),
          now: new Date(2026, 6, 15, 10, 0, 0),
        })
      ).rejects.toThrow(/320/);

      // Use a fresh sender ID with no prior logs in the hour to verify rate limit deterministically
      const daytime = new Date(2026, 6, 16, 10, 0, 0);
      const sent1 = await sendParentMessage({
        schoolId: DEMO_TENANT_ID,
        senderStaffId: DEMO_TEACHER_2_ID,
        studentId: DEMO_STUDENT_1_ID,
        channel: 'SMS',
        freeTextBody: 'Reminder: Mathematics remedial begins at 4 PM.',
        now: daytime,
      });
      expect(sent1.status).toBe('SENT');

      const sent2 = await sendParentMessage({
        schoolId: DEMO_TENANT_ID,
        senderStaffId: DEMO_TEACHER_2_ID,
        studentId: DEMO_STUDENT_1_ID,
        channel: 'IN_APP',
        freeTextBody: 'Please sign the science practical slip.',
        now: new Date(2026, 6, 16, 10, 10, 0),
      });
      expect(sent2.status).toBe('SENT');

      await expect(
        sendParentMessage({
          schoolId: DEMO_TENANT_ID,
          senderStaffId: DEMO_TEACHER_2_ID,
          studentId: DEMO_STUDENT_1_ID,
          channel: 'SMS',
          freeTextBody: 'Third message in the same hour',
          now: new Date(2026, 6, 16, 10, 20, 0),
        })
      ).rejects.toThrow(/RATE_LIMITED/);
    } finally {
      await updatePortalSettings(DEMO_TENANT_ID, DEMO_TEACHER_1_ID, {
        parent_messaging: original.parent_messaging,
        messages_per_teacher_per_hour: original.messages_per_teacher_per_hour,
      });
    }
  });

  it('neutralizes spreadsheet formula injection in CSV export cells and headers', () => {
    expect(sanitizeSpreadsheetCell('=CMD("calc")')).toBe('\'=CMD("calc")');
    expect(sanitizeSpreadsheetCell('+1+2')).toBe('\'+1+2');
    expect(sanitizeSpreadsheetCell('-2+3')).toBe('\'-2+3');
    expect(sanitizeSpreadsheetCell('@SUM(A1:A5)')).toBe('\'@SUM(A1:A5)');
    expect(sanitizeSpreadsheetCell('  =HYPERLINK("https://x")')).toBe('\'  =HYPERLINK("https://x")');
    expect(sanitizeSpreadsheetCell('Normal comment')).toBe('Normal comment');

    const csv = buildCsv(
      [
        { header: '=EvilHeader', value: (r: { adm: string; note: string }) => r.adm },
        { header: 'Remarks', value: (r: { adm: string; note: string }) => r.note },
      ],
      [
        { adm: 'ADM-01', note: '=SUM(1,2)' },
        { adm: 'ADM-02', note: '@evil()' },
      ]
    );
    expect(csv).toContain('\'=EvilHeader');
    expect(csv).toContain('\'=SUM(1,2)');
    expect(csv).toContain('\'@evil()');
  });

  it('classifies Excel/CSV mark import rows accurately (VALID, CONFLICT, UNMATCHED, DUPLICATE, ERROR, and A/E/N codes)', () => {
    const assessment: Assessment = {
      id: 'assm-import-1',
      tenant_id: DEMO_TENANT_ID,
      branch_id: null,
      academic_term_id: null,
      classroom_id: 'class-1',
      subject_id: 'subj-1',
      title: 'Term Test',
      type: 'CAT',
      mode: 'NUMERIC',
      status: 'OPEN',
      max_score: 50,
      weight_percent: 25,
      due_date: null,
      published: true,
      created_by: DEMO_TEACHER_1_ID,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const students: TeacherClassRoster['students'] = [
      {
        student_id: 'st-1',
        admission_number: 'ADM-101',
        first_name: 'Zuri',
        last_name: 'Kamau',
        gender: 'FEMALE',
        status: 'ACTIVE',
        primary_guardian_name: 'Grace Kamau',
        primary_guardian_phone: '+254712••••01',
        flags: [],
      },
      {
        student_id: 'st-2',
        admission_number: 'ADM-102',
        first_name: 'Liam',
        last_name: 'Mwangi',
        gender: 'MALE',
        status: 'ACTIVE',
        primary_guardian_name: 'Peter Mwangi',
        primary_guardian_phone: '+254712••••02',
        flags: [],
      },
      {
        student_id: 'st-3',
        admission_number: 'ADM-103',
        first_name: 'Nadia',
        last_name: 'Hassan',
        gender: 'FEMALE',
        status: 'ACTIVE',
        primary_guardian_name: 'Amina Hassan',
        primary_guardian_phone: '+254712••••03',
        flags: [],
      },
      {
        student_id: 'st-4',
        admission_number: 'ADM-104',
        first_name: 'Kofi',
        last_name: 'Otieno',
        gender: 'MALE',
        status: 'ACTIVE',
        primary_guardian_name: 'Mary Otieno',
        primary_guardian_phone: '+254712••••04',
        flags: [],
      },
    ];

    const existingScores: AssessmentScore[] = [
      {
        id: 'sc-2',
        tenant_id: DEMO_TENANT_ID,
        assessment_id: 'assm-import-1',
        student_id: 'st-2',
        score: 30,
        status: 'SCORED',
        rubric_level_id: null,
        version: 1,
        grade_symbol: 'C',
        remarks: null,
        graded_by: DEMO_TEACHER_1_ID,
        graded_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    const preview = previewAssessmentImportGrid({
      assessment,
      students,
      existingScores,
      grid: [
        ['Admission No', 'Student', 'Score', 'Comment'],
        ['ADM-101', 'Zuri Kamau', '44', 'Strong work'],
        ['ADM-102', 'Liam Mwangi', '41', 'Overwrites 30'],
        ['ADM-102', 'Liam Mwangi', '42', 'Duplicate'],
        ['ADM-103', 'Nadia Hassan', 'A', 'Medical absence'],
        ['ADM-104', 'Kofi Otieno', '75', 'Above max 50'],
        ['UNKNOWN-99', 'Ghost', '20', 'Not enrolled'],
      ],
    });

    expect(preview.valid_count).toBe(2);
    expect(preview.conflict_count).toBe(1);
    expect(preview.error_count).toBe(3);

    expect(preview.rows.find((r) => r.identifier === 'ADM-101')?.status).toBe('VALID');
    expect(preview.rows.find((r) => r.identifier === 'ADM-103')?.parsed_status).toBe('ABSENT');
    expect(preview.rows.filter((r) => r.identifier === 'ADM-102').map((r) => r.status)).toEqual([
      'CONFLICT',
      'DUPLICATE',
    ]);
    expect(preview.rows.find((r) => r.identifier === 'ADM-104')?.status).toBe('ERROR');
    expect(preview.rows.find((r) => r.identifier === 'UNKNOWN-99')?.status).toBe('UNMATCHED');
  });

  it('supports EN/SW localization, leave impact preview against weekly timetable, and remark snippet rendering', async () => {
    expect(getStoredTeacherLocale()).toBe('en');
    expect(translateTeacher('en', 'nav.gradebook')).toBe('Grading & Marks');
    expect(translateTeacher('sw', 'nav.gradebook')).toBe('Alama na Tathmini');

    setStoredTeacherLocale('sw');
    expect(getStoredTeacherLocale()).toBe('sw');

    // Preview leave impact across a full Mon-Fri school week
    const impact = await previewLeaveImpact({
      schoolId: DEMO_TENANT_ID,
      staffId: DEMO_TEACHER_1_ID,
      fromDate: '2026-07-06',
      toDate: '2026-07-10',
    });
    expect(impact.days).toBe(5);
    expect(impact.affectedLessonsCount).toBeGreaterThan(0);

    // Remark snippet interpolation and suggestion classification
    expect(
      renderRemarkSnippet('{firstName} excels in {subject}.', 'Zuri', 'Mathematics')
    ).toBe('Zuri excels in Mathematics.');
    expect(suggestRemarkCategory({ averagePercent: 85, attendanceRatePercent: 95 })).toBe(
      'EXCELLENT'
    );
    expect(suggestRemarkCategory({ averagePercent: 90, attendanceRatePercent: 72 })).toBe(
      'ATTENDANCE'
    );
    expect(suggestRemarkCategory({ averagePercent: 45, attendanceRatePercent: 92 })).toBe(
      'NEEDS_SUPPORT'
    );
  });

  it('renders TeacherDashboardPage Today Workspace and switches language between EN and SW', async () => {
    const user = userEvent.setup();
    renderWithRouter(<TeacherDashboardPage />, '/teacher');

    await waitFor(() => {
      expect(screen.getByText('Teaching, Classes & Assessment')).toBeInTheDocument();
    });
    expect(screen.getByText(/Next \/ Current Lesson/i)).toBeInTheDocument();
    expect(screen.getByText(/Due Tasks & Approvals/i)).toBeInTheDocument();
    expect(screen.getByText(/Early-Warning Attendance Alerts/i)).toBeInTheDocument();

    // Switch language toggle to SW
    await user.click(screen.getByRole('button', { name: 'SW' }));
    await waitFor(() => {
      expect(screen.getByText('Ufundishaji, Madarasa na Tathmini')).toBeInTheDocument();
    });

    // Switch back to EN cleanly
    act(() => {
      setStoredTeacherLocale('en');
    });
  });

  it('renders TeacherPlanningPage, TeacherRemarksPage, and TeacherSelfServicePage with live mock data', async () => {
    const user = userEvent.setup();

    // 1. Planning page: Schemes of Work, Lesson Plans, Work Covered tabs
    const planningRender = renderWithRouter(<TeacherPlanningPage />, '/teacher/planning');
    await waitFor(() => {
      expect(
        screen.getByText('Planning: Schemes, Lesson Plans & Work Covered')
      ).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Lesson Plans/i }));
    expect(screen.getByText(/Create Lesson Plan/i)).toBeInTheDocument();
    planningRender.unmount();

    // 2. Remarks page
    const remarksRender = renderWithRouter(<TeacherRemarksPage />, '/teacher/remarks');
    await waitFor(() => {
      expect(screen.getByText('Term Report Remarks & Comment Bank')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Submit completed remarks/i })).toBeInTheDocument();
    remarksRender.unmount();

    // 3. Self-service page: contact profile, leave impact preview, payslips, documents
    renderWithRouter(<TeacherSelfServicePage />, '/teacher/me');
    await waitFor(() => {
      expect(screen.getByText('Staff Profile, Leave & Payslips')).toBeInTheDocument();
    });
    expect(screen.getByText(/Impact Preview:/i)).toBeInTheDocument();
    expect(screen.getByText(/My Payslips \(/i)).toBeInTheDocument();
  });

  it('supports CBC scheme topics, deterministic timetable plan generation, carry-forward delivery rollup, and HOD peer-review SoD', async () => {
    const scheme = await createSchemeOfWork({
      schoolId: DEMO_TENANT_ID,
      teacherId: DEMO_TEACHER_1_ID,
      subjectId: '54000001-0000-4000-8000-000000000001',
      gradeLevelId: '62000001-0000-4000-8000-000000000001',
      title: 'Grade 4 Mathematics Term 2 Parity Scheme',
    });

    const topic1 = await saveSchemeTopic({
      schoolId: DEMO_TENANT_ID,
      schemeId: scheme.id,
      weekNo: 1,
      orderInWeek: 1,
      lessonsAllocated: 2,
      strand: 'Numbers',
      subStrand: 'Fractions',
      topic: 'Equivalent Fractions',
      specificLearningOutcomes: 'Learners identify equivalent fractions using fraction strips.',
      suggestedActivities: 'Group paper folding and fraction wall comparison.',
      resources: 'Manila strips and scissors',
      assessmentMethod: 'Observation and 4-item exit ticket',
    });

    const enriched = (await listSchemesWithTopics(DEMO_TENANT_ID)).find((s) => s.id === scheme.id)!;
    expect(enriched.topics.length).toBe(1);

    const week1Monday = getMondayIso('2026-08-03');
    const genRes = await generateLessonPlansFromScheme({
      schoolId: DEMO_TENANT_ID,
      teacherId: DEMO_TEACHER_1_ID,
      scheme: enriched,
      termStartMondayIso: week1Monday,
    });
    expect(genRes.createdCount).toBe(2);

    // Re-running generation skips already-planned slots deterministically
    const genAgain = await generateLessonPlansFromScheme({
      schoolId: DEMO_TENANT_ID,
      teacherId: DEMO_TEACHER_1_ID,
      scheme: enriched,
      termStartMondayIso: week1Monday,
    });
    expect(genAgain.createdCount).toBe(0);
    expect(genAgain.skippedCount).toBe(2);

    // Weekly slots show generated plans + guided plan submission + SoD review
    const weekSlots = await getWeeklyLessonSlots({
      schoolId: DEMO_TENANT_ID,
      teacherId: DEMO_TEACHER_1_ID,
      weekStartIso: week1Monday,
    });
    expect(weekSlots.slots.length).toBeGreaterThan(0);

    const guided = await upsertGuidedLessonPlan({
      schoolId: DEMO_TENANT_ID,
      teacherId: DEMO_TEACHER_1_ID,
      classroomId: '63000001-0000-4000-8000-000000000001',
      subjectId: '54000001-0000-4000-8000-000000000001',
      schemeTopicId: topic1.id,
      planDate: addDaysIso(week1Monday, 1),
      durationMinutes: 40,
      title: 'Equivalent Fractions Guided Lesson',
      content: {
        strand: 'Numbers',
        sub_strand: 'Fractions',
        topic: 'Equivalent Fractions',
        objectives: 'Compare fractions accurately.',
      },
    });
    await submitLessonPlanForReview({
      schoolId: DEMO_TENANT_ID,
      lessonPlanId: guided.id,
      actorId: DEMO_TEACHER_1_ID,
    });

    // Author cannot approve their own lesson plan (SoD)
    await expect(
      reviewLessonPlan({
        schoolId: DEMO_TENANT_ID,
        lessonPlanId: guided.id,
        reviewerId: DEMO_TEACHER_1_ID,
        decision: 'APPROVED',
      })
    ).rejects.toThrow(/SOD_VIOLATION/);

    // Peer HOD approves
    const approved = await reviewLessonPlan({
      schoolId: DEMO_TENANT_ID,
      lessonPlanId: guided.id,
      reviewerId: DEMO_TEACHER_2_ID,
      decision: 'APPROVED',
      comment: 'Clear inquiry question and pacing.',
    });
    expect(approved.status).toBe('APPROVED');

    // Recording partly taught + carry-forward keeps topic IN_PROGRESS and surfaces carry-forward prompt
    await recordLessonDelivery({
      schoolId: DEMO_TENANT_ID,
      teacherId: DEMO_TEACHER_1_ID,
      classroomId: '63000001-0000-4000-8000-000000000001',
      subjectId: '54000001-0000-4000-8000-000000000001',
      lessonPlanId: guided.id,
      schemeTopicId: topic1.id,
      coveredDate: week1Monday,
      outcomeStatus: 'PARTLY_TAUGHT',
      topicCovered: 'Covered fraction wall folding',
      followUp: 'Complete word problems on equivalent fractions',
      carryForward: true,
    });

    const afterCarry = (await listSchemesWithTopics(DEMO_TENANT_ID)).find((s) => s.id === scheme.id)!;
    expect(afterCarry.topics[0].delivery_status).toBe('IN_PROGRESS');

    const hodDash = await getHodSupervisionDashboard({
      schoolId: DEMO_TENANT_ID,
      weekStartIso: week1Monday,
    });
    expect(hodDash.teachers.length).toBeGreaterThan(0);
  });

  it('validates teaching note URLs and creates multi-class exam sessions with linked assessments', async () => {
    await expect(
      createTeachingNote({
        schoolId: DEMO_TENANT_ID,
        teacherId: DEMO_TEACHER_1_ID,
        title: 'Unsafe note',
        body: 'Test body',
        resourceUrl: 'javascript:alert(1)',
      })
    ).rejects.toThrow(/http/i);

    const note = await createTeachingNote({
      schoolId: DEMO_TENANT_ID,
      teacherId: DEMO_TEACHER_1_ID,
      classroomId: '63000001-0000-4000-8000-000000000001',
      subjectId: '54000001-0000-4000-8000-000000000001',
      title: 'Fraction Strip Practice Sheet',
      body: 'Complete questions 1–8 before Friday.',
      resourceUrl: 'https://example.edu/fractions',
    });
    expect(note.title).toBe('Fraction Strip Practice Sheet');

    const examResult = await createExamSessionWithPapers({
      schoolId: DEMO_TENANT_ID,
      createdBy: DEMO_TEACHER_1_ID,
      title: 'Term 2 Unified CAT Session',
      templateKey: 'CAT',
      totalMarks: 30,
      passMark: 12,
      gradingScaleId: 'KCSE',
      startDate: '2026-08-10',
      endDate: '2026-08-12',
      dailyStartTime: '08:00',
      dailyEndTime: '16:00',
      examDays: ['Mon', 'Tue', 'Wed'],
      classroomIds: ['63000001-0000-4000-8000-000000000001'],
      papers: [
        {
          classroomId: '63000001-0000-4000-8000-000000000001',
          subjectId: '54000001-0000-4000-8000-000000000001',
          paperTitle: 'Mathematics Paper 1',
          maxScore: 30,
          weightPercent: 50,
          examDate: '2026-08-10',
        },
      ],
    });
    expect(examResult.createdAssessmentCount).toBe(1);
    expect(examResult.session.title).toBe('Term 2 Unified CAT Session');
  });

  it('renders Start Here tiles, 6-step Guided Lesson Builder, HOD Supervision tab, and 3-step Exam Session Wizard in UI', async () => {
    const user = userEvent.setup();

    // 1. Dashboard Start Here + Teaching Notes
    const dashRender = renderWithRouter(<TeacherDashboardPage />, '/teacher');
    await waitFor(() => {
      expect(screen.getByText('Start here')).toBeInTheDocument();
    });
    expect(screen.getByText('New test / exam')).toBeInTheDocument();
    expect(screen.getByText('Share teaching notes')).toBeInTheDocument();
    expect(screen.getByText(/Teaching Notes \(/i)).toBeInTheDocument();
    dashRender.unmount();

    // 2. Planning: This Week, Guided Builder, and Admin/HOD Supervision tab
    mocks.workspace.isAdmin = true;
    const planRender = renderWithRouter(<TeacherPlanningPage />, '/teacher/planning');
    await waitFor(() => {
      expect(screen.getByText(/Weekly timetable hub/i)).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Supervision/i }));
    await waitFor(() => {
      expect(screen.getByText(/Preparation and delivery by teacher/i)).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /^This Week$/ }));
    await user.click(screen.getByRole('button', { name: /Guided lesson builder/i }));
    expect(screen.getByText(/Lesson journey/i)).toBeInTheDocument();
    expect(screen.getByText(/Plan readiness/i)).toBeInTheDocument();
    planRender.unmount();
    mocks.workspace.isAdmin = false;

    // 3. Gradebook: 3-step Multi-Class Exam Session Wizard
    renderWithRouter(<TeacherGradebookPage />, '/teacher/gradebook');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /New exam session/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /New exam session/i }));
    expect(screen.getByText(/Quick start template/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Academic term/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));
    expect(screen.getByText(/Select all/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));
    expect(screen.getByText(/ready to publish/i)).toBeInTheDocument();
  });

  it('exposes published teaching notes to Student Portal snapshot and StudentDashboardPage', async () => {
    const snap = await fetchChildAcademicSnapshot({
      schoolId: DEMO_TENANT_ID,
      studentId: DEMO_STUDENT_1_ID,
    });
    expect(snap.teachingNotes && snap.teachingNotes.length > 0).toBe(true);

    mocks.workspace.student = {
      id: DEMO_STUDENT_1_ID,
      tenant_id: DEMO_TENANT_ID,
      branch_id: '20000001-0000-4000-8000-000000000001',
      admission_number: 'DEMO-2026-001',
      first_name: 'Zuri',
      last_name: 'Kamau',
      date_of_birth: '2011-04-12',
      gender: 'FEMALE',
      status: 'ACTIVE',
      sensitive_data: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    try {
      const studentRender = renderWithRouter(<StudentDashboardPage />, '/student');
      await waitFor(() => {
        expect(screen.getByText(/Teaching & Study Notes/i)).toBeInTheDocument();
      });
      expect(screen.getByText(/Quadratic Formula & Discriminant Worked Guide/i)).toBeInTheDocument();
      studentRender.unmount();
    } finally {
      mocks.workspace.student = null;
    }
  });

  it('supports exam setup options, CBC rubric assessments, academic_term_id, and exam_time', async () => {
    const setupOpts = await listExamSessionSetupOptions(DEMO_TENANT_ID);
    expect(setupOpts.terms.length).toBeGreaterThan(0);
    expect(setupOpts.gradingScales.length).toBeGreaterThan(0);
    expect(setupOpts.rubricScales.length).toBeGreaterThan(0);

    const rubricSession = await createExamSessionWithPapers({
      schoolId: DEMO_TENANT_ID,
      academicTermId: setupOpts.terms[0].id,
      createdBy: DEMO_TEACHER_1_ID,
      title: 'CBC Formative Rubric Check',
      templateKey: 'CAT',
      totalMarks: 4,
      passMark: 2,
      gradingScaleId: `RUBRIC::${setupOpts.rubricScales[0].id}`,
      assessmentMode: 'RUBRIC',
      rubricScaleId: setupOpts.rubricScales[0].id,
      startDate: '2026-09-14',
      endDate: '2026-09-15',
      dailyStartTime: '09:00',
      dailyEndTime: '15:00',
      examDays: ['Mon', 'Tue'],
      classroomIds: ['63000001-0000-4000-8000-000000000001'],
      papers: [
        {
          classroomId: '63000001-0000-4000-8000-000000000001',
          subjectId: '54000001-0000-4000-8000-000000000001',
          paperTitle: 'Mathematics Oral & Rubric',
          maxScore: 4,
          weightPercent: 100,
          examDate: '2026-09-14',
          examTime: '09:30',
        },
      ],
    });
    expect(rubricSession.session.academic_term_id).toBe(setupOpts.terms[0].id);
    const { data: linkedAssessments } = await supabase
      .from('assessments')
      .select('*')
      .eq('exam_session_id', rubricSession.session.id);
    expect(linkedAssessments?.[0]?.mode).toBe('RUBRIC');
    expect(linkedAssessments?.[0]?.rubric_scale_id).toBe(setupOpts.rubricScales[0].id);
    expect(linkedAssessments?.[0]?.academic_term_id).toBe(setupOpts.terms[0].id);
    expect(linkedAssessments?.[0]?.exam_time).toBe('09:30');
  });

  it('supports dry-run scheme preview, HOD branch scoping, and active enrollment warning in RecordLessonModal', async () => {
    const schemes = await listSchemesWithTopics(DEMO_TENANT_ID);
    const previewRes = await previewLessonPlansFromScheme({
      schoolId: DEMO_TENANT_ID,
      teacherId: DEMO_TEACHER_1_ID,
      scheme: schemes[0],
      termStartMondayIso: getMondayIso('2026-10-05'),
    });
    expect(previewRes.toCreateCount).toBeGreaterThan(0);

    const branch1Dash = await getHodSupervisionDashboard({
      schoolId: DEMO_TENANT_ID,
      weekStartIso: getMondayIso('2026-08-03'),
      branchId: '20000001-0000-4000-8000-000000000001',
    });
    const branch2Dash = await getHodSupervisionDashboard({
      schoolId: DEMO_TENANT_ID,
      weekStartIso: getMondayIso('2026-08-03'),
      branchId: '20000001-0000-4000-8000-000000000002',
    });
    expect(branch1Dash.total_scheduled).toBeGreaterThan(0);
    expect(branch2Dash.total_scheduled).toBe(0);

    const user = userEvent.setup();
    const recRender = render(
      <RecordLessonModal
        open={true}
        onOpenChange={vi.fn()}
        schoolId={DEMO_TENANT_ID}
        teacherId={DEMO_TEACHER_1_ID}
        target={{
          classroomId: '63000001-0000-4000-8000-000000000001',
          classroomName: 'Year 10 Acacia',
          subjectId: '54000001-0000-4000-8000-000000000001',
          subjectName: 'Mathematics',
          date: '2026-08-03',
        }}
        onSaved={vi.fn()}
      />
    );
    await waitFor(() => {
      expect(screen.getByText(/Enrolled: 2/i)).toBeInTheDocument();
    });
    const presentInput = screen.getByLabelText(/Learners present/i);
    await user.clear(presentInput);
    await user.type(presentInput, '5');
    expect(screen.getByRole('alert')).toHaveTextContent(/exceeds active class enrollment/i);
    recRender.unmount();
  });

  it('auto-saves GuidedLessonPlanBuilder drafts after debounce', async () => {
    const user = userEvent.setup();
    const onSavedSpy = vi.fn();
    render(
      <GuidedLessonPlanBuilder
        schoolId={DEMO_TENANT_ID}
        teacherId={DEMO_TEACHER_1_ID}
        rosters={[
          {
            classroom_id: '63000001-0000-4000-8000-000000000001',
            classroom_name: 'Year 10 Acacia',
            grade_level_name: 'Year 10',
            branch_id: '20000001-0000-4000-8000-000000000001',
            branch_name: 'Main Campus',
            capacity: 40,
            is_class_teacher: true,
            subjects: [
              {
                subject_id: '54000001-0000-4000-8000-000000000001',
                subject_name: 'Mathematics',
                subject_code: 'MATH-0580',
                lessons_per_week: 5,
              },
            ],
            students: [],
          },
        ]}
        schemes={[]}
        initialPlan={null}
        initialSlot={null}
        deliveryRecord={null}
        onBack={vi.fn()}
        onSaved={onSavedSpy}
        onOpenRecordModal={vi.fn()}
      />
    );
    const titleInput = screen.getByLabelText(/Lesson topic \/ title/i);
    await user.type(titleInput, 'Quadratics Lesson Draft');
    await waitFor(
      () => {
        expect(onSavedSpy).toHaveBeenCalled();
        expect(screen.getByText(/^Auto-saved /i)).toBeInTheDocument();
      },
      { timeout: 5000 }
    );
  }, 10000);
});
