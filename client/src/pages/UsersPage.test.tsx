import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import UsersPage from './UsersPage';
import type { Branch, Profile, Role, Tenant, UserBranchRole } from '@/types/types';

const mocks = vi.hoisted(() => ({
  createManagedUser: vi.fn(),
  createSchoolPositionAssignment: vi.fn(),
  deleteSchoolPositionAssignment: vi.fn(),
  fetchClassrooms: vi.fn(),
  fetchEnrollments: vi.fn(),
  fetchSchoolPositionAssignments: vi.fn(),
  fetchStudents: vi.fn(),
  logAudit: vi.fn(),
  replaceUserAssignments: vi.fn(),
  updateProfile: vi.fn(),
  updateSchoolPositionAssignment: vi.fn(),
  workspace: {
    profiles: [] as Profile[],
    roles: [] as Role[],
    assignments: [] as UserBranchRole[],
    branches: [] as Branch[],
    tenant: {
      id: 'tenant-1',
      name: 'Cedar Grove School',
      slug: 'cedar-grove',
      domain: null,
      status: 'ACTIVE',
      school_type: 'STANDALONE',
      settings: {},
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    } as Tenant,
    schools: [],
    currentBranchId: 'all',
    loading: false,
    isAdmin: true,
    isPlatformAdmin: false,
    switchSchool: vi.fn(),
    branchName: (id: string | null | undefined) => id ?? 'All branches',
    refresh: vi.fn(),
  },
}));

vi.mock('@/lib/api', () => ({
  createManagedUser: mocks.createManagedUser,
  createSchoolPositionAssignment: mocks.createSchoolPositionAssignment,
  deleteSchoolPositionAssignment: mocks.deleteSchoolPositionAssignment,
  fetchClassrooms: mocks.fetchClassrooms,
  fetchEnrollments: mocks.fetchEnrollments,
  fetchSchoolPositionAssignments: mocks.fetchSchoolPositionAssignments,
  fetchStudents: mocks.fetchStudents,
  logAudit: mocks.logAudit,
  replaceUserAssignments: mocks.replaceUserAssignments,
  updateProfile: mocks.updateProfile,
  updateSchoolPositionAssignment: mocks.updateSchoolPositionAssignment,
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  useWorkspace: () => mocks.workspace,
}));

describe('UsersPage', () => {
  it('shows staff position assignments in a separate tab', async () => {
    const user = userEvent.setup();
    mocks.fetchSchoolPositionAssignments.mockResolvedValue([]);
    mocks.fetchClassrooms.mockResolvedValue([]);
    mocks.fetchEnrollments.mockResolvedValue([]);
    mocks.fetchStudents.mockResolvedValue([]);

    render(<UsersPage />);

    expect(await screen.findByRole('tab', { name: 'Staff accounts' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('heading', { name: 'Staff positions' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Staff positions' }));

    expect(await screen.findByRole('heading', { name: 'Staff positions' })).toBeInTheDocument();
  });
});
