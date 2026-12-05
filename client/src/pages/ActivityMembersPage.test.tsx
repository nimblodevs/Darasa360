import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ActivityMembersPage from './ActivityMembersPage';
import type { Activity, ActivityMembership, ActivityTerm, AcademicTerm } from '@/types/types';

const mockApi = vi.hoisted(() => ({
  fetchActivity: vi.fn(),
  fetchActivityMemberships: vi.fn(),
  fetchActivityStudents: vi.fn(),
  fetchActivityTerms: vi.fn(),
  fetchAvailableActivityTerms: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  createActivityEvent: vi.fn(),
  createActivityEventParticipant: vi.fn(),
  createActivityMembership: vi.fn(),
  createActivityTerm: vi.fn(),
  deleteActivityEventParticipant: vi.fn(),
  deleteActivityTerm: vi.fn(),
  fetchActivities: vi.fn().mockResolvedValue([]),
  fetchActivity: mockApi.fetchActivity,
  fetchActivityEventParticipants: vi.fn().mockResolvedValue([]),
  fetchActivityEvents: vi.fn().mockResolvedValue([]),
  fetchActivityMemberships: mockApi.fetchActivityMemberships,
  fetchActivityStudents: mockApi.fetchActivityStudents,
  fetchActivityTerms: mockApi.fetchActivityTerms,
  fetchAvailableActivityTerms: mockApi.fetchAvailableActivityTerms,
  logAudit: vi.fn(),
  updateActivityMembership: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: { id: 'profile-1', email: 'staff@cedargrove.edu' },
  }),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    tenant: { id: 'tenant-1', name: 'Cedar Grove Schools' },
    branchName: () => 'Main Campus',
  }),
}));

const activity: Activity = {
  id: 'activity-1',
  tenant_id: 'tenant-1',
  branch_id: 'branch-1',
  name: 'Chess Club',
  type: 'CLUB',
  description: 'Strategy games and tournaments.',
  status: 'ACTIVE',
  max_members: 20,
  min_grade_level_id: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const linkedTerms: ActivityTerm[] = [
  {
    id: 'activity-term-prior',
    tenant_id: 'tenant-1',
    branch_id: 'branch-1',
    activity_id: 'activity-1',
    academic_year_id: 'year-1',
    term_id: 'term-prior',
  },
  {
    id: 'activity-term-current',
    tenant_id: 'tenant-1',
    branch_id: 'branch-1',
    activity_id: 'activity-1',
    academic_year_id: 'year-1',
    term_id: 'term-current',
  },
];

const availableTerms: AcademicTerm[] = [
  {
    id: 'term-prior',
    tenant_id: 'tenant-1',
    academic_year_id: 'year-1',
    name: 'Demo Term 2',
    start_date: '2026-05-04',
    end_date: '2026-08-14',
    is_current: false,
  },
  {
    id: 'term-current',
    tenant_id: 'tenant-1',
    academic_year_id: 'year-1',
    name: 'Demo Term 3',
    start_date: '2026-09-01',
    end_date: '2026-12-04',
    is_current: true,
  },
];

const membership: ActivityMembership = {
  id: 'membership-1',
  tenant_id: 'tenant-1',
  branch_id: 'branch-1',
  activity_id: 'activity-1',
  student_id: 'student-1',
  term_id: 'term-current',
  role: 'CAPTAIN',
  status: 'ACTIVE',
  joined_at: '2026-09-01T00:00:00Z',
};

function renderMembersPage() {
  return render(
    <MemoryRouter initialEntries={['/activities/activity-1/members']}>
      <Routes>
        <Route path="/activities/:id/members" element={<ActivityMembersPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ActivityMembersPage', () => {
  beforeEach(() => {
    mockApi.fetchActivity.mockReset().mockResolvedValue(activity);
    mockApi.fetchActivityMemberships.mockReset().mockResolvedValue([membership]);
    mockApi.fetchActivityStudents.mockReset().mockResolvedValue([
      {
        id: 'student-1',
        first_name: 'Amani',
        last_name: 'Demo',
        admission_number: 'DEMO-01',
      },
      {
        id: 'student-2',
        first_name: 'Baraka',
        last_name: 'Demo',
        admission_number: 'DEMO-02',
      },
    ]);
    mockApi.fetchActivityTerms.mockReset().mockResolvedValue(linkedTerms);
    mockApi.fetchAvailableActivityTerms.mockReset().mockResolvedValue(availableTerms);
  });

  it('shows the roster on a dedicated page and selects the current linked term', async () => {
    renderMembersPage();

    expect(await screen.findByRole('heading', { name: 'Chess Club members' })).toBeInTheDocument();
    expect(await screen.findByRole('row', { name: /Amani Demo DEMO-01/ })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to activities' })).toHaveAttribute(
      'href',
      '/activities'
    );
    await waitFor(() => {
      expect(mockApi.fetchActivityMemberships).toHaveBeenCalledWith(
        'activity-1',
        'term-current'
      );
    });
  });

  it('paginates large rosters and lets staff search across all members', async () => {
    mockApi.fetchActivityMemberships.mockResolvedValue(
      Array.from({ length: 105 }, (_, index) => ({
        ...membership,
        id: `membership-${index + 1}`,
        student_id: `student-${index + 1}`,
      }))
    );
    mockApi.fetchActivityStudents.mockResolvedValue(
      Array.from({ length: 105 }, (_, index) => ({
        id: `student-${index + 1}`,
        first_name: 'Student',
        last_name: String(index + 1),
        admission_number: `DEMO-${index + 1}`,
      }))
    );
    renderMembersPage();

    expect(await screen.findByText('Showing 1–25 of 105 members')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(26);

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Showing 26–50 of 105 members')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search members'), {
      target: { value: 'Student 105' },
    });
    expect(await screen.findByText('Showing 1–1 of 1 members')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Student 105 DEMO-105/ })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search members'), {
      target: { value: 'no matching member' },
    });
    expect(await screen.findByText('No members match these filters.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Showing 1–25 of 105 members')).toBeInTheDocument();
  });

  it('shows a clear empty state when the selected term has no members', async () => {
    mockApi.fetchActivityMemberships.mockResolvedValue([]);
    renderMembersPage();

    expect(await screen.findByText('No members in this term yet.')).toBeInTheDocument();
  });
});
