import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  workspace: {
    tenant: { id: 'ten-1', name: 'Riverside International School' },
    scopedBranches: [
      { id: 'br-1', name: 'Main Campus' },
      { id: 'br-2', name: 'West Campus' },
    ],
    currentBranchId: 'ALL_BRANCHES',
    branchName: (id: string) =>
      id === 'br-1' ? 'Main Campus' : id === 'br-2' ? 'West Campus' : 'Unknown',
  },
  fetchGradeLevels: vi.fn(),
  fetchCurricula: vi.fn(),
  fetchClassrooms: vi.fn(),
  fetchBranchCurricula: vi.fn(),
  fetchEnrollments: vi.fn(),
  createGradeLevel: vi.fn(),
  updateGradeLevel: vi.fn(),
  deleteGradeLevel: vi.fn(),
  createClassroom: vi.fn(),
  updateClassroom: vi.fn(),
  deleteClassroom: vi.fn(),
  logAudit: vi.fn(),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'ALL_BRANCHES',
  useWorkspace: () => mocks.workspace,
}));

vi.mock('@/lib/api', () => ({
  fetchGradeLevels: mocks.fetchGradeLevels,
  fetchCurricula: mocks.fetchCurricula,
  fetchClassrooms: mocks.fetchClassrooms,
  fetchBranchCurricula: mocks.fetchBranchCurricula,
  fetchEnrollments: mocks.fetchEnrollments,
  createGradeLevel: mocks.createGradeLevel,
  updateGradeLevel: mocks.updateGradeLevel,
  deleteGradeLevel: mocks.deleteGradeLevel,
  createClassroom: mocks.createClassroom,
  updateClassroom: mocks.updateClassroom,
  deleteClassroom: mocks.deleteClassroom,
  logAudit: mocks.logAudit,
}));

import GradeLevelsPage from './GradeLevelsPage';

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/grade-levels']}>
      <Routes>
        <Route path="/grade-levels" element={<GradeLevelsPage />} />
        <Route path="/curricula/:id" element={<div>Curriculum detail</div>} />
        <Route path="/classrooms" element={<div>Classrooms page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('GradeLevelsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchCurricula.mockResolvedValue([
      {
        id: 'cur-1',
        tenant_id: 'ten-1',
        name: 'CBC Curriculum',
        code: 'CBC',
        grading_type: 'PERCENTAGE',
        config: {},
        created_at: '2026-01-10T08:00:00Z',
      },
    ]);
    // Intentionally return Grade 7 before Grade 6 to verify sequence sorting
    mocks.fetchGradeLevels.mockResolvedValue([
      {
        id: 'gl-2',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        curriculum_id: 'cur-1',
        name: 'Grade 7',
        sequence_order: 2,
      },
      {
        id: 'gl-1',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        curriculum_id: 'cur-1',
        name: 'Grade 6',
        sequence_order: 1,
      },
      {
        id: 'gl-3',
        tenant_id: 'ten-1',
        branch_id: 'br-2',
        curriculum_id: 'cur-1',
        name: 'Grade 1',
        sequence_order: 1,
      },
    ]);
    mocks.fetchClassrooms.mockResolvedValue([
      {
        id: 'cls-1',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        grade_level_id: 'gl-1',
        name: '6 North',
        capacity: 30,
      },
      {
        id: 'cls-2',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        grade_level_id: 'gl-1',
        name: '6 South',
        capacity: 28,
      },
    ]);
    mocks.fetchBranchCurricula.mockResolvedValue([
      {
        id: 'bc-1',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        curriculum_id: 'cur-1',
        is_active: true,
        created_at: '2026-01-10T08:00:00Z',
      },
      {
        id: 'bc-2',
        tenant_id: 'ten-1',
        branch_id: 'br-2',
        curriculum_id: 'cur-1',
        is_active: true,
        created_at: '2026-01-10T08:00:00Z',
      },
    ]);
    mocks.fetchEnrollments.mockResolvedValue([]);
    mocks.createGradeLevel.mockResolvedValue(undefined);
    mocks.updateGradeLevel.mockResolvedValue(undefined);
    mocks.deleteGradeLevel.mockResolvedValue(undefined);
    mocks.createClassroom.mockResolvedValue(undefined);
    mocks.updateClassroom.mockResolvedValue(undefined);
    mocks.deleteClassroom.mockResolvedValue(undefined);
    mocks.logAudit.mockResolvedValue(undefined);
  });

  it('renders summary metrics, sorts grade levels by branch and sequence, and links curricula', async () => {
    renderPage();

    expect(await screen.findByText('6 North, 6 South (58 seats)')).toBeInTheDocument();
    expect(screen.getAllByText('58').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage classrooms' })).toHaveAttribute(
      'href',
      '/classrooms'
    );

    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getAllByRole('cell')[0].textContent)).toEqual([
      'Grade 6',
      'Grade 7',
      'Grade 1',
    ]);

    const curriculumLinks = within(table).getAllByRole('link', { name: 'CBC Curriculum' });
    expect(curriculumLinks[0]).toHaveAttribute('href', '/curricula/cur-1');
  });

  it('filters by search query and stream setup and resets filters cleanly', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByRole('table')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Search grade levels');
    await user.type(searchInput, '6 North');

    const table = screen.getByRole('table');
    expect(within(table).getByText('Grade 6')).toBeInTheDocument();
    expect(within(table).queryByText('Grade 7')).not.toBeInTheDocument();
    expect(screen.getByText('1 of 3 grade levels')).toBeInTheDocument();

    await user.clear(searchInput);
    await user.click(screen.getByRole('button', { name: 'Multi-stream' }));
    expect(within(table).getByText('Grade 6')).toBeInTheDocument();
    expect(within(table).queryByText('Grade 7')).not.toBeInTheDocument();

    await user.type(searchInput, 'Nonexistent Room');
    expect(screen.getByText('No matching grade levels')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByText('3 of 3 grade levels')).toBeInTheDocument();
  });

  it('swaps sequence_order when moving an adjacent grade level down', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByRole('table')).toBeInTheDocument();

    const moveUpFirst = screen.getByRole('button', { name: 'Move Grade 6 up' });
    expect(moveUpFirst).toBeDisabled();

    const moveDownFirst = screen.getByRole('button', { name: 'Move Grade 6 down' });
    expect(moveDownFirst).toBeEnabled();
    await user.click(moveDownFirst);

    expect(mocks.updateGradeLevel).toHaveBeenCalledWith('gl-1', { sequence_order: 2 });
    expect(mocks.updateGradeLevel).toHaveBeenCalledWith('gl-2', { sequence_order: 1 });
    expect(mocks.logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'UPDATE',
        entity_type: 'GradeLevel',
        entity_id: 'gl-1',
      })
    );
  });

  it('creates a single-classroom grade level with the suggested sequence order', async () => {
    const user = userEvent.setup();
    mocks.fetchGradeLevels
      .mockResolvedValueOnce([
        {
          id: 'gl-1',
          tenant_id: 'ten-1',
          branch_id: 'br-1',
          curriculum_id: 'cur-1',
          name: 'Grade 6',
          sequence_order: 1,
        },
        {
          id: 'gl-2',
          tenant_id: 'ten-1',
          branch_id: 'br-1',
          curriculum_id: 'cur-1',
          name: 'Grade 7',
          sequence_order: 2,
        },
      ])
      .mockResolvedValue([
        {
          id: 'gl-1',
          tenant_id: 'ten-1',
          branch_id: 'br-1',
          curriculum_id: 'cur-1',
          name: 'Grade 6',
          sequence_order: 1,
        },
        {
          id: 'gl-2',
          tenant_id: 'ten-1',
          branch_id: 'br-1',
          curriculum_id: 'cur-1',
          name: 'Grade 7',
          sequence_order: 2,
        },
        {
          id: 'gl-8',
          tenant_id: 'ten-1',
          branch_id: 'br-1',
          curriculum_id: 'cur-1',
          name: 'Grade 8',
          sequence_order: 3,
        },
      ]);

    renderPage();

    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'New grade level' }));

    expect(screen.getByText(/Next suggested order for this branch and curriculum: #3/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Name'), 'Grade 8');
    expect(screen.getByLabelText('Classroom name')).toHaveValue('Grade 8');
    await user.click(screen.getByRole('button', { name: 'Create grade level' }));

    expect(mocks.createGradeLevel).toHaveBeenCalledWith({
      tenant_id: 'ten-1',
      branch_id: 'br-1',
      curriculum_id: 'cur-1',
      name: 'Grade 8',
      sequence_order: 3,
    });
    expect(mocks.createClassroom).toHaveBeenCalledWith({
      tenant_id: 'ten-1',
      branch_id: 'br-1',
      grade_level_id: 'gl-8',
      name: 'Grade 8',
      capacity: 30,
    });
  });

  it('creates a multi-stream grade level with custom streams and capacities', async () => {
    const user = userEvent.setup();
    mocks.fetchGradeLevels
      .mockResolvedValueOnce([
        {
          id: 'gl-1',
          tenant_id: 'ten-1',
          branch_id: 'br-1',
          curriculum_id: 'cur-1',
          name: 'Grade 6',
          sequence_order: 1,
        },
      ])
      .mockResolvedValue([
        {
          id: 'gl-1',
          tenant_id: 'ten-1',
          branch_id: 'br-1',
          curriculum_id: 'cur-1',
          name: 'Grade 6',
          sequence_order: 1,
        },
        {
          id: 'gl-9',
          tenant_id: 'ten-1',
          branch_id: 'br-1',
          curriculum_id: 'cur-1',
          name: 'Grade 9',
          sequence_order: 2,
        },
      ]);

    renderPage();
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: 'New grade level' }));
    await user.type(screen.getByLabelText('Name'), 'Grade 9');

    await user.click(screen.getByRole('button', { name: 'Multiple streams' }));
    await user.click(screen.getByRole('button', { name: 'A / B / C' }));

    expect(screen.getByText('Grade 9 A, Grade 9 B, Grade 9 C')).toBeInTheDocument();
    expect(screen.getByText('3 streams · 90 total seats')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create grade level' }));

    expect(mocks.createClassroom).toHaveBeenCalledTimes(3);
    expect(mocks.createClassroom).toHaveBeenNthCalledWith(1, {
      tenant_id: 'ten-1',
      branch_id: 'br-1',
      grade_level_id: 'gl-9',
      name: 'Grade 9 A',
      capacity: 30,
    });
    expect(mocks.createClassroom).toHaveBeenNthCalledWith(2, {
      tenant_id: 'ten-1',
      branch_id: 'br-1',
      grade_level_id: 'gl-9',
      name: 'Grade 9 B',
      capacity: 30,
    });
    expect(mocks.createClassroom).toHaveBeenNthCalledWith(3, {
      tenant_id: 'ten-1',
      branch_id: 'br-1',
      grade_level_id: 'gl-9',
      name: 'Grade 9 C',
      capacity: 30,
    });
  });

  it('allows adding a stream to an existing grade level and blocks duplicate stream names', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Edit Grade 6' }));

    expect(screen.getByLabelText('Stream 1 name')).toHaveValue('6 North');
    expect(screen.getByLabelText('Stream 2 name')).toHaveValue('6 South');

    await user.click(screen.getByRole('button', { name: 'Add stream' }));
    await user.type(screen.getByLabelText('Stream 3 name'), '6 North');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByRole('alert')).toHaveTextContent(/Duplicate stream name/i);
    expect(mocks.createClassroom).not.toHaveBeenCalled();

    const thirdStreamInput = screen.getByLabelText('Stream 3 name');
    await user.clear(thirdStreamInput);
    await user.type(thirdStreamInput, '6 East');
    const thirdCapInput = screen.getByLabelText('Stream 3 capacity');
    await user.clear(thirdCapInput);
    await user.type(thirdCapInput, '32');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(mocks.createClassroom).toHaveBeenCalledWith({
      tenant_id: 'ten-1',
      branch_id: 'br-1',
      grade_level_id: 'gl-1',
      name: '6 East',
      capacity: 32,
    });
  });

  it('shows assigned classroom context when deletion fails', async () => {
    const user = userEvent.setup();
    mocks.deleteGradeLevel.mockRejectedValueOnce(new Error('foreign key violation'));
    renderPage();

    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Delete Grade 6' }));
    await user.click(screen.getByRole('button', { name: 'Delete grade level' }));

    expect(
      await screen.findByText(/This grade level still has 2 classrooms assigned\./)
    ).toBeInTheDocument();
  });
});
