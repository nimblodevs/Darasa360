import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import SchoolPositionAssignmentsPanel from '@/pages/SchoolPositionAssignmentsPanel';
import type {
  Branch,
  Classroom,
  Enrollment,
  Profile,
  SchoolPositionAssignment,
  Student,
  Tenant,
  UserBranchRole,
} from '@/types/types';

const mocks = vi.hoisted(() => ({
  createSchoolPositionAssignment: vi.fn(),
  deleteSchoolPositionAssignment: vi.fn(),
  fetchClassrooms: vi.fn(),
  fetchEnrollments: vi.fn(),
  fetchSchoolPositionAssignments: vi.fn(),
  fetchStudents: vi.fn(),
  logAudit: vi.fn(),
  updateSchoolPositionAssignment: vi.fn(),
  workspace: {
    tenant: null as Tenant | null,
    branches: [] as Branch[],
    profiles: [] as Profile[],
    assignments: [] as UserBranchRole[],
    currentBranchId: 'all',
    isAdmin: true,
    branchName: (id: string | null | undefined) =>
      id === 'branch-1' ? 'Main Campus' : id === 'branch-2' ? 'West Campus' : 'All branches',
  },
}));

vi.mock('@/lib/api', () => ({
  createSchoolPositionAssignment: mocks.createSchoolPositionAssignment,
  deleteSchoolPositionAssignment: mocks.deleteSchoolPositionAssignment,
  fetchClassrooms: mocks.fetchClassrooms,
  fetchEnrollments: mocks.fetchEnrollments,
  fetchSchoolPositionAssignments: mocks.fetchSchoolPositionAssignments,
  fetchStudents: mocks.fetchStudents,
  logAudit: mocks.logAudit,
  updateSchoolPositionAssignment: mocks.updateSchoolPositionAssignment,
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  useWorkspace: () => mocks.workspace,
}));

const TENANT: Tenant = {
  id: 'tenant-1',
  name: 'Cedar Grove School',
  slug: 'cedar-grove',
  domain: null,
  status: 'ACTIVE',
  school_type: 'MULTI_BRANCH',
  settings: {},
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const BRANCHES: Branch[] = [
  {
    id: 'branch-1',
    tenant_id: TENANT.id,
    name: 'Main Campus',
    code: 'MAIN',
    timezone: 'Africa/Nairobi',
    currency: 'KES',
    address: null,
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'branch-2',
    tenant_id: TENANT.id,
    name: 'West Campus',
    code: 'WEST',
    timezone: 'Africa/Nairobi',
    currency: 'KES',
    address: null,
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

const PROFILES: Profile[] = [
  {
    id: 'admin-1',
    tenant_id: TENANT.id,
    email: 'admin@cedar.edu',
    first_name: 'Amara',
    last_name: 'Wanjiku',
    role: 'admin',
    is_platform_admin: false,
    is_active: true,
    last_login_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'staff-1',
    tenant_id: TENANT.id,
    email: 'samuel@cedar.edu',
    first_name: 'Samuel',
    last_name: 'Kiprop',
    role: 'user',
    is_platform_admin: false,
    is_active: true,
    last_login_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

const STUDENTS: Student[] = [
  {
    id: 'student-1',
    tenant_id: TENANT.id,
    branch_id: 'branch-1',
    admission_number: 'CG-001',
    first_name: 'Liam',
    last_name: 'Mwangi',
    date_of_birth: '2011-04-12',
    gender: 'MALE',
    status: 'ACTIVE',
    sensitive_data: {},
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

const CLASSROOMS: Classroom[] = [
  {
    id: 'class-1',
    tenant_id: TENANT.id,
    branch_id: 'branch-1',
    grade_level_id: 'grade-1',
    name: 'Year 10 Acacia',
    capacity: 30,
  },
];

const ENROLLMENTS: Enrollment[] = [
  {
    id: 'enrollment-1',
    tenant_id: TENANT.id,
    branch_id: 'branch-1',
    student_id: 'student-1',
    academic_year_id: 'year-1',
    grade_level_id: 'grade-1',
    classroom_id: 'class-1',
    enrolled_at: '2026-09-01',
    is_active: true,
  },
];

const INITIAL_ASSIGNMENTS: SchoolPositionAssignment[] = [
  {
    id: 'position-1',
    tenant_id: TENANT.id,
    position_key: 'bursar_accounts_clerk',
    assignee_type: 'STAFF',
    profile_id: 'staff-1',
    student_id: null,
    branch_id: 'branch-1',
    classroom_id: null,
    academic_year_id: null,
    start_date: '2026-09-01',
    end_date: null,
    is_active: true,
    notes: null,
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-09-01T00:00:00Z',
  },
];

describe('SchoolPositionAssignmentsPanel', () => {
  beforeAll(() => {
    Object.defineProperty(Element.prototype, 'hasPointerCapture', {
      configurable: true,
      value: () => false,
    });
    Object.defineProperty(Element.prototype, 'releasePointerCapture', {
      configurable: true,
      value: () => undefined,
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: () => undefined,
    });
  });

  beforeEach(() => {
    mocks.createSchoolPositionAssignment.mockReset().mockResolvedValue({
      ...INITIAL_ASSIGNMENTS[0],
      id: 'created-position',
    });
    mocks.deleteSchoolPositionAssignment.mockReset().mockResolvedValue(undefined);
    mocks.fetchClassrooms.mockReset().mockResolvedValue(CLASSROOMS);
    mocks.fetchEnrollments.mockReset().mockResolvedValue(ENROLLMENTS);
    mocks.fetchSchoolPositionAssignments.mockReset().mockResolvedValue(INITIAL_ASSIGNMENTS);
    mocks.fetchStudents.mockReset().mockResolvedValue(STUDENTS);
    mocks.logAudit.mockReset().mockResolvedValue(undefined);
    mocks.updateSchoolPositionAssignment.mockReset().mockResolvedValue(undefined);
    mocks.workspace.tenant = TENANT;
    mocks.workspace.branches = BRANCHES;
    mocks.workspace.profiles = PROFILES;
    mocks.workspace.assignments = [
      {
        id: 'access-1',
        tenant_id: TENANT.id,
        user_id: 'staff-1',
        role_id: 'teacher-role',
        branch_id: 'branch-1',
        created_at: '2026-01-01T00:00:00Z',
      },
    ];
    mocks.workspace.currentBranchId = 'all';
    mocks.workspace.isAdmin = true;
  });

  it('creates a staff position assignment without changing its access role', async () => {
    const user = userEvent.setup();
    render(<SchoolPositionAssignmentsPanel assigneeType="STAFF" />);

    expect(await screen.findByText('Bursar / Accounts Clerk')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'New assignment' })[0]);

    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByLabelText('Position'));
    await user.click(await screen.findByRole('option', { name: 'Librarian' }));
    await user.click(within(dialog).getByLabelText('Staff member'));
    await user.click(await screen.findByRole('option', { name: /Samuel Kiprop/ }));
    expect(within(dialog).queryByLabelText('Branch')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Assign position' }));

    await waitFor(() => {
      expect(mocks.createSchoolPositionAssignment).toHaveBeenCalledWith(
        expect.objectContaining({
          position_key: 'librarian',
          assignee_type: 'STAFF',
          profile_id: 'staff-1',
          student_id: null,
          branch_id: 'branch-1',
          academic_year_id: null,
        })
      );
      expect(mocks.logAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entity_type: 'SchoolPositionAssignment',
          entity_id: 'created-position',
        })
      );
    });
  });

  it('assigns student leadership without an academic-year link', async () => {
    const user = userEvent.setup();
    render(<SchoolPositionAssignmentsPanel assigneeType="STUDENT" />);

    await screen.findByText('No student leaders assigned');
    await user.click(screen.getAllByRole('button', { name: 'New assignment' })[0]);

    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByLabelText('Position'));
    await user.click(await screen.findByRole('option', { name: 'Academic Prefect' }));
    await user.click(within(dialog).getByLabelText('Student'));
    await user.click(await screen.findByRole('option', { name: /Liam Mwangi/ }));
    expect(within(dialog).queryByLabelText('Academic year')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Assign position' }));

    await waitFor(() => {
      expect(mocks.createSchoolPositionAssignment).toHaveBeenCalledWith(
        expect.objectContaining({
          position_key: 'academic_prefect',
          assignee_type: 'STUDENT',
          profile_id: null,
          student_id: 'student-1',
          branch_id: 'branch-1',
          academic_year_id: null,
        })
      );
    });
  });

  it('deletes an assignment permanently', async () => {
    const user = userEvent.setup();
    render(<SchoolPositionAssignmentsPanel assigneeType="STAFF" />);

    expect(await screen.findByText('Bursar / Accounts Clerk')).toBeInTheDocument();
    const row = screen.getByText('Bursar / Accounts Clerk').closest('tr');
    if (!row) throw new Error('The bursar assignment is not inside a table row.');
    await user.click(
      within(row).getByRole('button', { name: 'Delete Bursar / Accounts Clerk assignment' })
    );
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Delete assignment',
      })
    );

    await waitFor(() => {
      expect(mocks.deleteSchoolPositionAssignment).toHaveBeenCalledWith('position-1');
      expect(mocks.logAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'DELETE',
          entity_type: 'SchoolPositionAssignment',
          entity_id: 'position-1',
        })
      );
    });
  });
});
