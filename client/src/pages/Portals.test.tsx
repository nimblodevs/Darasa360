import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RouteGuard, isTeacherAllowedPath } from '@/components/common/RouteGuard';
import GuardianChildDetailPage from '@/pages/profile/GuardianChildDetailPage';
import GuardianChildrenPage from '@/pages/profile/GuardianChildrenPage';
import StudentAssignmentsPage from '@/pages/student/StudentAssignmentsPage';
import StudentDashboardPage from '@/pages/student/StudentDashboardPage';
import TeacherAssignmentsPage from '@/pages/teacher/TeacherAssignmentsPage';
import TeacherAttendancePage from '@/pages/teacher/TeacherAttendancePage';
import TeacherGradebookPage from '@/pages/teacher/TeacherGradebookPage';
import TeacherNoticesPage from '@/pages/teacher/TeacherNoticesPage';
import TeacherReportsPage from '@/pages/teacher/TeacherReportsPage';
import TeacherTimetablePage from '@/pages/teacher/TeacherTimetablePage';

const mocks = vi.hoisted(() => ({
  auth: {
    profile: {
      id: 'teacher-1',
      tenant_id: 'tenant-1',
      first_name: 'Samuel',
      last_name: 'Kiprop',
      email: 'teacher@darasa360.edu',
      role: 'user',
      is_platform_admin: false,
      is_active: true,
    },
  },
  workspace: {
    tenant: { id: 'tenant-1', name: 'Acacia Ridge Academy' },
    branches: [{ id: 'branch-1', tenant_id: 'tenant-1', name: 'Main Campus', currency: 'KES' }],
    profiles: [
      { id: 'teacher-1', first_name: 'Samuel', last_name: 'Kiprop', email: 'teacher@darasa360.edu' },
    ],
    guardian: { id: 'guard-1', first_name: 'Grace', last_name: 'Mwangi' },
    student: {
      id: 'student-1',
      tenant_id: 'tenant-1',
      branch_id: 'branch-1',
      admission_number: 'DEMO-2026-001',
      first_name: 'Zuri',
      last_name: 'Kamau',
      status: 'ACTIVE',
      gender: 'FEMALE',
      date_of_birth: '2011-04-12',
    },
    activeTeacherId: 'teacher-1',
    isAdmin: false,
    isPlatformAdmin: false,
    can: vi.fn(() => true),
    canPar: vi.fn(() => true),
    branchName: vi.fn(() => 'Main Campus'),
  },
  fetchMyChildren: vi.fn(),
  fetchMyChildDetail: vi.fn(),
  fetchTeacherClassRosters: vi.fn(),
  fetchClassroomAttendance: vi.fn(),
  saveClassroomAttendanceBatch: vi.fn(),
  listAssessments: vi.fn(),
  listAssessmentScores: vi.fn(),
  saveAssessmentScoresBatch: vi.fn(),
  listClassAssignments: vi.fn(),
  createAssessment: vi.fn(),
  createClassAssignment: vi.fn(),
  listAssignmentSubmissions: vi.fn(),
  reviewAssignmentSubmission: vi.fn(),
  updateClassAssignmentStatus: vi.fn(),
  fetchChildAcademicSnapshot: vi.fn(),
  fetchStudentPortalSnapshot: vi.fn(),
  submitStudentAssignment: vi.fn(),
  listPortalAnnouncements: vi.fn(),
  createPortalAnnouncement: vi.fn(),
  listStudentBehaviorNotes: vi.fn(),
  createStudentBehaviorNote: vi.fn(),
  getMyTimetable: vi.fn(),
  getParentChildTimetable: vi.fn(),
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

vi.mock('@/lib/api', () => ({
  fetchMyChildren: mocks.fetchMyChildren,
  fetchMyChildDetail: mocks.fetchMyChildDetail,
}));

vi.mock('@/lib/portalsApi', () => ({
  fetchTeacherClassRosters: mocks.fetchTeacherClassRosters,
  fetchClassroomAttendance: mocks.fetchClassroomAttendance,
  saveClassroomAttendanceBatch: mocks.saveClassroomAttendanceBatch,
  listAssessments: mocks.listAssessments,
  listAssessmentScores: mocks.listAssessmentScores,
  saveAssessmentScoresBatch: mocks.saveAssessmentScoresBatch,
  listClassAssignments: mocks.listClassAssignments,
  createAssessment: mocks.createAssessment,
  createClassAssignment: mocks.createClassAssignment,
  listAssignmentSubmissions: mocks.listAssignmentSubmissions,
  reviewAssignmentSubmission: mocks.reviewAssignmentSubmission,
  updateClassAssignmentStatus: mocks.updateClassAssignmentStatus,
  fetchChildAcademicSnapshot: mocks.fetchChildAcademicSnapshot,
  fetchStudentPortalSnapshot: mocks.fetchStudentPortalSnapshot,
  submitStudentAssignment: mocks.submitStudentAssignment,
  listPortalAnnouncements: mocks.listPortalAnnouncements,
  createPortalAnnouncement: mocks.createPortalAnnouncement,
  listStudentBehaviorNotes: mocks.listStudentBehaviorNotes,
  createStudentBehaviorNote: mocks.createStudentBehaviorNote,
}));

vi.mock('@/lib/timetableApi', () => ({
  getMyTimetable: mocks.getMyTimetable,
  getParentChildTimetable: mocks.getParentChildTimetable,
}));

vi.mock('@/components/transport/GuardianChildTransportCard', () => ({
  GuardianChildTransportCard: () => <div data-testid="transport-card" />,
}));

vi.mock('@/components/payments/StripeCheckoutDialog', () => ({
  StripeCheckoutDialog: () => null,
}));

function renderWithQuery(ui: ReactNode, route = '/') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Teacher, Parent, and Student Portals', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.fetchTeacherClassRosters.mockResolvedValue([
      {
        classroom_id: 'class-1',
        classroom_name: 'Year 10 Acacia',
        grade_level_name: 'Year 10',
        branch_id: 'branch-1',
        branch_name: 'Main Campus',
        capacity: 30,
        subjects: [
          {
            subject_id: 'subj-1',
            subject_name: 'Mathematics',
            subject_code: 'MATH10',
            lessons_per_week: 5,
          },
        ],
        students: [
          {
            student_id: 'student-1',
            admission_number: 'DEMO-2026-001',
            first_name: 'Zuri',
            last_name: 'Kamau',
            gender: 'FEMALE',
            status: 'ACTIVE',
            primary_guardian_name: 'Grace Mwangi',
            primary_guardian_phone: '+254712345678',
          },
        ],
      },
    ]);

    mocks.fetchClassroomAttendance.mockResolvedValue([]);
    mocks.saveClassroomAttendanceBatch.mockResolvedValue(undefined);

    mocks.listAssessments.mockResolvedValue([
      {
        id: 'assess-1',
        tenant_id: 'tenant-1',
        branch_id: 'branch-1',
        academic_term_id: null,
        classroom_id: 'class-1',
        classroom_name: 'Year 10 Acacia',
        subject_id: 'subj-1',
        subject_name: 'Mathematics',
        subject_code: 'MATH10',
        title: 'Mid-Term Algebra Exam',
        type: 'EXAM',
        max_score: 100,
        weight_percent: 40,
        due_date: '2026-10-15',
        published: true,
        created_by: 'teacher-1',
        created_at: '2026-10-01T08:00:00Z',
        updated_at: '2026-10-01T08:00:00Z',
      },
    ]);
    mocks.listAssessmentScores.mockResolvedValue([
      {
        id: 'score-1',
        tenant_id: 'tenant-1',
        assessment_id: 'assess-1',
        student_id: 'student-1',
        score: 88,
        grade_symbol: 'A',
        remarks: 'Strong reasoning',
        graded_by: 'teacher-1',
        graded_at: '2026-10-16T08:00:00Z',
      },
    ]);
    mocks.saveAssessmentScoresBatch.mockResolvedValue(undefined);
    mocks.listClassAssignments.mockResolvedValue([
      {
        id: 'assign-1',
        tenant_id: 'tenant-1',
        branch_id: 'branch-1',
        academic_term_id: null,
        classroom_id: 'class-1',
        classroom_name: 'Year 10 Acacia',
        subject_id: 'subj-1',
        subject_name: 'Mathematics',
        title: 'Quadratic Equations Set',
        instructions: 'Complete exercises 1 through 10.',
        due_date: '2026-10-20',
        status: 'ACTIVE',
        created_by: 'teacher-1',
        teacher_name: 'Samuel Kiprop',
        created_at: '2026-10-10T08:00:00Z',
        updated_at: '2026-10-10T08:00:00Z',
      },
    ]);
    mocks.createClassAssignment.mockResolvedValue({
      id: 'assign-2',
      tenant_id: 'tenant-1',
      branch_id: 'branch-1',
      academic_term_id: null,
      classroom_id: 'class-1',
      classroom_name: 'Year 10 Acacia',
      subject_id: 'subj-1',
      subject_name: 'Mathematics',
      title: 'Trigonometry Practice Worksheet',
      instructions: 'Solve problems 1-8.',
      due_date: '2026-10-25',
      status: 'ACTIVE',
      created_by: 'teacher-1',
      teacher_name: 'Samuel Kiprop',
      created_at: '2026-10-15T08:00:00Z',
      updated_at: '2026-10-15T08:00:00Z',
    });
    mocks.listAssignmentSubmissions.mockResolvedValue([
      {
        id: 'sub-1',
        tenant_id: 'tenant-1',
        assignment_id: 'assign-1',
        student_id: 'student-1',
        student_name: 'Zuri Kamau',
        status: 'SUBMITTED',
        submission_note: 'Completed exercises 1-10 in notebook.',
        submitted_at: '2026-10-16T12:00:00Z',
        teacher_feedback: null,
        updated_at: '2026-10-16T12:00:00Z',
      },
    ]);
    mocks.reviewAssignmentSubmission.mockResolvedValue({
      id: 'sub-1',
      tenant_id: 'tenant-1',
      assignment_id: 'assign-1',
      student_id: 'student-1',
      status: 'REVIEWED',
      submission_note: 'Completed exercises 1-10 in notebook.',
      submitted_at: '2026-10-16T12:00:00Z',
      teacher_feedback: 'Clear method on factoring.',
      updated_at: '2026-10-16T14:00:00Z',
    });
    mocks.updateClassAssignmentStatus.mockResolvedValue(undefined);

    mocks.fetchMyChildren.mockResolvedValue([
      {
        student_id: 'student-1',
        admission_number: 'DEMO-2026-001',
        first_name: 'Zuri',
        last_name: 'Kamau',
        status: 'ACTIVE',
        branch_id: 'branch-1',
        branch_name: 'Main Campus',
        relationship: 'MOTHER',
        is_primary_communication: true,
        is_primary_fee_payer: true,
        can_view_grades: true,
        can_view_attendance: true,
        can_view_finance: true,
        can_view_behavior: true,
        is_financial_guardian: true,
        outstanding_balance: 12000,
        currency: 'KES',
      },
    ]);

    mocks.fetchChildAcademicSnapshot.mockResolvedValue({
      studentId: 'student-1',
      attendanceSummary: {
        totalDays: 10,
        presentDays: 9,
        lateDays: 1,
        absentDays: 0,
        excusedDays: 0,
        attendanceRatePercent: 100,
      },
      attendanceRecords: [
        {
          id: 'att-1',
          tenant_id: 'tenant-1',
          branch_id: 'branch-1',
          academic_term_id: null,
          classroom_id: 'class-1',
          classroom_name: 'Year 10 Acacia',
          student_id: 'student-1',
          attendance_date: '2026-10-15',
          status: 'PRESENT',
          remarks: null,
          recorded_by: 'teacher-1',
          created_at: '2026-10-15T08:00:00Z',
          updated_at: '2026-10-15T08:00:00Z',
        },
      ],
      grades: [
        {
          assessment_id: 'assess-1',
          title: 'Mid-Term Algebra Exam',
          type: 'EXAM',
          subject_id: 'subj-1',
          subject_name: 'Mathematics',
          max_score: 100,
          score: 88,
          percent: 88,
          grade_symbol: 'A',
          remarks: 'Strong reasoning',
          due_date: '2026-10-15',
        },
      ],
      averageScorePercent: 88,
      assignments: [
        {
          assignment_id: 'assign-1',
          title: 'Quadratic Equations Set',
          subject_name: 'Mathematics',
          instructions: 'Complete exercises 1 through 10.',
          due_date: '2026-10-20',
          status: 'ACTIVE',
          submission_status: 'PENDING',
          submission_note: null,
          submitted_at: null,
          teacher_feedback: null,
        },
      ],
      behaviorNotes: [
        {
          id: 'beh-1',
          tenant_id: 'tenant-1',
          branch_id: 'branch-1',
          student_id: 'student-1',
          recorded_by: 'teacher-1',
          recorded_by_name: 'Samuel Kiprop',
          category: 'COMMENDATION',
          title: 'Peer Maths Mentor',
          notes: 'Helped classmates prepare for quiz.',
          incident_date: '2026-10-14',
          created_at: '2026-10-14T10:00:00Z',
        },
      ],
      boarding: null,
      librarySummary: {
        activeLoansCount: 1,
        overdueLoansCount: 0,
        outstandingFineAmount: 0,
        loans: [],
      },
      announcements: [
        {
          id: 'ann-1',
          tenant_id: 'tenant-1',
          branch_id: 'branch-1',
          target_audience: 'ALL',
          classroom_id: null,
          title: 'Half-Term Academic Clinics',
          body: 'Parent-teacher clinics run Friday afternoon.',
          priority: 'NORMAL',
          published_by: 'teacher-1',
          published_by_name: 'Samuel Kiprop',
          created_at: '2026-10-14T08:00:00Z',
        },
      ],
    });

    mocks.fetchStudentPortalSnapshot.mockImplementation(async () => ({
      student: mocks.workspace.student,
      branchName: 'Main Campus',
      currency: 'KES',
      currentEnrollment: {
        academicYear: '2026',
        gradeLevel: 'Year 10',
        classroomId: 'class-1',
        classroomName: 'Year 10 Acacia',
      },
      academics: await mocks.fetchChildAcademicSnapshot({}),
      activities: [{ activityId: 'act-1', name: 'Robotics Club', type: 'CLUB', role: 'Member', status: 'ACTIVE' }],
      upcomingEvents: [],
    }));

    mocks.listPortalAnnouncements.mockResolvedValue([
      {
        id: 'ann-1',
        tenant_id: 'tenant-1',
        branch_id: 'branch-1',
        target_audience: 'CLASSROOM',
        classroom_id: 'class-1',
        classroom_name: 'Year 10 Acacia',
        title: 'Algebra Homework Reminder',
        body: 'Bring graph paper for Tuesday morning geometry lab.',
        priority: 'NORMAL',
        published_by: 'teacher-1',
        published_by_name: 'Samuel Kiprop',
        created_at: '2026-10-14T08:00:00Z',
      },
    ]);
    mocks.createPortalAnnouncement.mockResolvedValue({
      id: 'ann-2',
      tenant_id: 'tenant-1',
      branch_id: 'branch-1',
      target_audience: 'CLASSROOM',
      classroom_id: 'class-1',
      classroom_name: 'Year 10 Acacia',
      title: 'Friday Maths Quiz',
      body: 'Revise quadratic factorisation before Friday.',
      priority: 'NORMAL',
      published_by: 'teacher-1',
      published_by_name: 'Samuel Kiprop',
      created_at: '2026-10-15T09:00:00Z',
    });
    mocks.listStudentBehaviorNotes.mockResolvedValue([
      {
        id: 'beh-1',
        tenant_id: 'tenant-1',
        branch_id: 'branch-1',
        student_id: 'student-1',
        student_name: 'Zuri Kamau',
        recorded_by: 'teacher-1',
        recorded_by_name: 'Samuel Kiprop',
        category: 'COMMENDATION',
        title: 'Peer Maths Mentor',
        notes: 'Helped classmates prepare for quiz.',
        incident_date: '2026-10-14',
        created_at: '2026-10-14T10:00:00Z',
      },
    ]);
    mocks.createStudentBehaviorNote.mockResolvedValue({
      id: 'beh-2',
      tenant_id: 'tenant-1',
      branch_id: 'branch-1',
      student_id: 'student-1',
      student_name: 'Zuri Kamau',
      recorded_by: 'teacher-1',
      recorded_by_name: 'Samuel Kiprop',
      category: 'COMMENDATION',
      title: 'Lab Safety Leader',
      notes: 'Organized apparatus after practical.',
      incident_date: '2026-10-15',
      created_at: '2026-10-15T11:00:00Z',
    });

    const sampleTimetablePayload = {
      version: { id: 'ver-1', tenant_id: 'tenant-1', termId: 'term-1', name: 'Term 3 Timetable', status: 'PUBLISHED', publishedAt: '2026-10-01', createdBy: null, createdAt: '2026-10-01' },
      settings: {
        tenant_id: 'tenant-1',
        daysOfWeek: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
        defaultPeriodsPerDay: 8,
        allowDoublePeriods: true,
        maxConsecutiveLessonsPerTeacher: 3,
        maxLessonsPerTeacherPerDay: 6,
        requireLabForPractical: true,
      },
      periods: [],
      entries: [
        {
          id: 'tt-1',
          tenant_id: 'tenant-1',
          versionId: 'ver-1',
          dayOfWeek: 'MONDAY',
          periodId: 'p-1',
          periodName: 'Period 1',
          startTime: '08:00',
          endTime: '08:40',
          streamId: 'class-1',
          streamLabel: 'Year 10 Acacia',
          subjectId: 'subj-1',
          subjectName: 'Mathematics',
          teacherId: 'teacher-1',
          teacherName: 'Samuel Kiprop',
          roomId: 'room-1',
          roomName: 'Room 101',
          roomType: 'CLASSROOM',
          isDouble: false,
          doubleGroupId: null,
          lockedByAdmin: false,
          notes: null,
        },
      ],
      stream: { id: 'class-1', label: 'Year 10 Acacia', branchId: 'branch-1', gradeLevelId: 'gl-1' },
      child: null,
    };
    mocks.getMyTimetable.mockResolvedValue({ ...sampleTimetablePayload, role: 'TEACHER' });
    mocks.getParentChildTimetable.mockResolvedValue(sampleTimetablePayload);
  });

  it('allows teacher to load class roster and save daily attendance register', async () => {
    const user = userEvent.setup();
    renderWithQuery(<TeacherAttendancePage />, '/teacher/attendance');

    expect(await screen.findByText('Zuri Kamau')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Save Register/i }));

    await waitFor(() => {
      expect(mocks.saveClassroomAttendanceBatch).toHaveBeenCalledTimes(1);
    });
    expect(mocks.saveClassroomAttendanceBatch.mock.calls[0][0]).toMatchObject({
      schoolId: 'tenant-1',
      classroomId: 'class-1',
      recordedBy: 'teacher-1',
      entries: [{ student_id: 'student-1', status: 'PRESENT', remarks: '' }],
    });
  });

  it('allows teacher to inspect assessment mark sheet and save scores separately from assignments', async () => {
    const user = userEvent.setup();
    renderWithQuery(<TeacherGradebookPage />, '/teacher/gradebook');

    expect(await screen.findByText('Mid-Term Algebra Exam')).toBeInTheDocument();
    expect(await screen.findByText('Zuri Kamau')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /New assignment/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Homework Tasks/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Save Marks/i }));

    await waitFor(() => {
      expect(mocks.saveAssessmentScoresBatch).toHaveBeenCalledTimes(1);
    });
    expect(mocks.saveAssessmentScoresBatch.mock.calls[0][0]).toMatchObject({
      schoolId: 'tenant-1',
      gradedBy: 'teacher-1',
      entries: [{ student_id: 'student-1', score: 88, remarks: 'Strong reasoning' }],
    });
  });

  it('renders dedicated TeacherAssignmentsPage separately from grading and saves submission feedback', async () => {
    const user = userEvent.setup();
    renderWithQuery(<TeacherAssignmentsPage />, '/teacher/assignments');

    expect(await screen.findByText('Quadratic Equations Set')).toBeInTheDocument();
    expect(await screen.findByText('Completed exercises 1-10 in notebook.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /New assessment/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Mark Sheet:/i)).not.toBeInTheDocument();

    const feedbackInput = screen.getByPlaceholderText(/Feedback for learner and parent/i);
    await user.type(feedbackInput, 'Clear method on factoring.');
    await user.click(screen.getByRole('button', { name: /Save feedback/i }));

    await waitFor(() => {
      expect(mocks.reviewAssignmentSubmission).toHaveBeenCalledWith({
        schoolId: 'tenant-1',
        assignmentId: 'assign-1',
        studentId: 'student-1',
        teacherFeedback: 'Clear method on factoring.',
      });
    });

    expect(screen.getAllByRole('table')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Cards' }));
    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Reviewing/i })).toBeInTheDocument();
  });

  it('renders Parent My Children in structured list default with live metrics and cards toggle', async () => {
    const user = userEvent.setup();
    renderWithQuery(<GuardianChildrenPage />, '/profile/children');

    expect(await screen.findByText('Zuri Kamau')).toBeInTheDocument();
    expect((await screen.findAllByText('100%')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('88%')).length).toBeGreaterThan(0);
    expect(screen.getByRole('table')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cards' }));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open/i })).toBeInTheDocument();
  });

  it('respects guardian visibility flags on Child Detail page', async () => {
    mocks.fetchMyChildDetail.mockResolvedValue({
      student: {
        id: 'student-1',
        admission_number: 'DEMO-2026-001',
        first_name: 'Zuri',
        last_name: 'Kamau',
        date_of_birth: '2011-04-12',
        gender: 'FEMALE',
        status: 'ACTIVE',
        branch_name: 'Main Campus',
        currency: 'KES',
      },
      link: {
        relationship: 'MOTHER',
        is_primary_communication: true,
        is_primary_fee_payer: true,
        can_view_grades: false,
        can_view_attendance: true,
        can_view_finance: false,
        can_view_behavior: false,
        is_financial_guardian: false,
      },
      enrollments: [],
      invoices: [],
    });

    renderWithQuery(
      <Routes>
        <Route path="/profile/children/:studentId" element={<GuardianChildDetailPage />} />
      </Routes>,
      '/profile/children/student-1'
    );

    expect(await screen.findByText('Zuri Kamau')).toBeInTheDocument();
    expect(await screen.findByText(/Attendance summary/i)).toBeInTheDocument();
    expect(screen.queryByText(/Academic grades & reports/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Conduct & behaviour/i)).not.toBeInTheDocument();
  });

  it('renders isolated StudentDashboardPage overview with timetable and notices', async () => {
    renderWithQuery(<StudentDashboardPage />, '/student');
    expect(await screen.findByText(/Welcome back, Zuri/i)).toBeInTheDocument();
    expect(await screen.findByText('Half-Term Academic Clinics')).toBeInTheDocument();
    expect(await screen.findByText('Quadratic Equations Set')).toBeInTheDocument();
  });

  it('allows student to submit assignment work in StudentAssignmentsPage', async () => {
    mocks.submitStudentAssignment.mockResolvedValue({
      id: 'sub-1',
      tenant_id: 'tenant-1',
      assignment_id: 'assign-1',
      student_id: 'student-1',
      status: 'SUBMITTED',
      submission_note: 'Completed exercises 1-10 in notebook.',
      submitted_at: '2026-10-16T12:00:00Z',
      teacher_feedback: null,
      updated_at: '2026-10-16T12:00:00Z',
    });

    const user = userEvent.setup();
    renderWithQuery(<StudentAssignmentsPage />, '/student/assignments');
    expect(await screen.findByText('Quadratic Equations Set')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Submit Work/i }));
    const textarea = await screen.findByLabelText(/Your response \/ completion note/i);
    await user.type(textarea, 'Completed exercises 1-10 in notebook.');
    await user.click(screen.getByRole('button', { name: /Confirm Submission/i }));

    await waitFor(() => {
      expect(mocks.submitStudentAssignment).toHaveBeenCalledWith({
        schoolId: 'tenant-1',
        assignmentId: 'assign-1',
        studentId: 'student-1',
        submissionNote: 'Completed exercises 1-10 in notebook.',
      });
    });
  });

  it('renders dedicated TeacherTimetablePage separately from notices with List and Cards toggle', async () => {
    const user = userEvent.setup();
    renderWithQuery(<TeacherTimetablePage />, '/teacher/timetable');

    expect(await screen.findByText('Mathematics')).toBeInTheDocument();
    expect(screen.getByText('Year 10 Acacia')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.queryByText('Publish Class Notice')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cards' }));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('Monday')).toBeInTheDocument();
  });

  it('renders dedicated TeacherNoticesPage separately and publishes a class notice', async () => {
    const user = userEvent.setup();
    renderWithQuery(<TeacherNoticesPage />, '/teacher/notices');

    expect(await screen.findByText('Algebra Homework Reminder')).toBeInTheDocument();
    expect(screen.queryByText('Weekly Teaching Timetable')).not.toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('Notice headline'), 'Friday Maths Quiz');
    await user.type(
      screen.getByPlaceholderText(/Write instructions or reminder/i),
      'Revise quadratic factorisation before Friday.'
    );
    await user.click(screen.getByRole('button', { name: /Publish notice/i }));

    await waitFor(() => {
      expect(mocks.createPortalAnnouncement).toHaveBeenCalledWith({
        schoolId: 'tenant-1',
        branchId: 'branch-1',
        targetAudience: 'CLASSROOM',
        classroomId: 'class-1',
        title: 'Friday Maths Quiz',
        body: 'Revise quadratic factorisation before Friday.',
        priority: 'NORMAL',
        publishedBy: 'teacher-1',
        publishedByName: 'Samuel Kiprop',
      });
    });
  });

  it('renders TeacherReportsPage with attendance and assessment report views', async () => {
    const user = userEvent.setup();
    renderWithQuery(<TeacherReportsPage />, '/teacher/reports');

    expect(await screen.findByText('Zuri Kamau')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Assessment Performance' }));
    expect(await screen.findByText('88 / 100')).toBeInTheDocument();
    expect((await screen.findAllByText('88%')).length).toBeGreaterThan(0);
  });

  it('restricts teacher route access exclusively to dashboard, teacher portal, library borrowing, and reports', () => {
    expect(RouteGuard).toBeDefined();
    expect(isTeacherAllowedPath('/')).toBe(true);
    expect(isTeacherAllowedPath('/overview')).toBe(true);
    expect(isTeacherAllowedPath('/teacher')).toBe(true);
    expect(isTeacherAllowedPath('/teacher/gradebook')).toBe(true);
    expect(isTeacherAllowedPath('/teacher/assignments')).toBe(true);
    expect(isTeacherAllowedPath('/teacher/timetable')).toBe(true);
    expect(isTeacherAllowedPath('/teacher/notices')).toBe(true);
    expect(isTeacherAllowedPath('/teacher/reports')).toBe(true);
    expect(isTeacherAllowedPath('/library')).toBe(true);
    expect(isTeacherAllowedPath('/library/loans')).toBe(true);
    expect(isTeacherAllowedPath('/library/reports')).toBe(true);

    expect(isTeacherAllowedPath('/students')).toBe(false);
    expect(isTeacherAllowedPath('/invoices')).toBe(false);
    expect(isTeacherAllowedPath('/library/issue')).toBe(false);
    expect(isTeacherAllowedPath('/library/setup')).toBe(false);
    expect(isTeacherAllowedPath('/visitors')).toBe(false);
    expect(isTeacherAllowedPath('/transport/trips')).toBe(false);
    expect(isTeacherAllowedPath('/curricula')).toBe(false);
    expect(isTeacherAllowedPath('/student')).toBe(false);
  });
});
