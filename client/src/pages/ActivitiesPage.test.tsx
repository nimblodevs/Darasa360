import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ActivitiesPage from './ActivitiesPage';
import type { Activity } from '@/types/types';

const mockApi = vi.hoisted(() => ({
  fetchActivities: vi.fn(),
  fetchActivityTerms: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  createActivity: vi.fn(),
  fetchActivities: mockApi.fetchActivities,
  fetchActivityTerms: mockApi.fetchActivityTerms,
  logAudit: vi.fn(),
  updateActivity: vi.fn(),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  useWorkspace: () => ({
    tenant: { id: 'tenant-1', name: 'Cedar Grove Schools' },
    currentBranchId: 'all',
    scopedBranches: [{ id: 'branch-1', name: 'Main Campus' }],
    branchName: (id: string | null | undefined) => (id ? 'Main Campus' : 'All branches'),
  }),
}));

const activities: Activity[] = [
  {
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
  },
  {
    id: 'activity-2',
    tenant_id: 'tenant-1',
    branch_id: 'branch-1',
    name: 'Football Team',
    type: 'SPORT',
    description: 'Weekly field training.',
    status: 'INACTIVE',
    max_members: null,
    min_grade_level_id: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

function renderActivitiesPage() {
  return render(
    <MemoryRouter>
      <ActivitiesPage />
    </MemoryRouter>
  );
}

describe('ActivitiesPage', () => {
  beforeEach(() => {
    mockApi.fetchActivities.mockReset().mockResolvedValue(activities);
    mockApi.fetchActivityTerms.mockReset().mockResolvedValue([]);
  });

  it('searches activity descriptions and shows the filtered result count', async () => {
    const user = userEvent.setup();
    renderActivitiesPage();

    expect(await screen.findByText('Chess Club')).toBeInTheDocument();
    expect(screen.getByText('Football Team')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search activities'), 'field training');

    expect(screen.getByText('Football Team')).toBeInTheDocument();
    expect(screen.queryByText('Chess Club')).not.toBeInTheDocument();
    expect(screen.getByText('Showing 1 of 2 activities')).toBeInTheDocument();
  });

  it('distinguishes no matching results and lets users reset filters', async () => {
    const user = userEvent.setup();
    renderActivitiesPage();
    await screen.findByText('Chess Club');

    await user.type(screen.getByLabelText('Search activities'), 'robotics');

    expect(await screen.findByText('No matching activities')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear search and filters' }));

    expect(await screen.findByText('Chess Club')).toBeInTheDocument();
    expect(screen.getByText('Football Team')).toBeInTheDocument();
  });

  it('shows first-activity guidance when there are no records', async () => {
    mockApi.fetchActivities.mockResolvedValueOnce([]);
    renderActivitiesPage();

    expect(await screen.findByText('No activities yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create your first activity' })).toBeInTheDocument();
  });

  it('links each activity to its members page', async () => {
    renderActivitiesPage();

    const memberLinks = await screen.findAllByRole('link', {
      name: /Manage .* members at Main Campus/,
    });
    expect(memberLinks[0]).toHaveAttribute('href', '/activities/activity-1/members');
  });
});
