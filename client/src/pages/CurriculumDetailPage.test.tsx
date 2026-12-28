import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  workspace: {
    tenant: { id: 'ten-1', name: 'Riverside International School' },
  },
  fetchCurricula: vi.fn(),
  fetchGradingScales: vi.fn(),
  fetchGradeBoundaries: vi.fn(),
  fetchSubjects: vi.fn(),
  fetchBranches: vi.fn(),
  fetchBranchCurricula: vi.fn(),
  fetchGradeLevels: vi.fn(),
  updateGradingScale: vi.fn(),
  setBranchCurriculum: vi.fn(),
  logAudit: vi.fn(),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  useWorkspace: () => mocks.workspace,
}));

vi.mock('@/lib/api', () => ({
  fetchCurricula: mocks.fetchCurricula,
  fetchGradingScales: mocks.fetchGradingScales,
  fetchGradeBoundaries: mocks.fetchGradeBoundaries,
  fetchSubjects: mocks.fetchSubjects,
  fetchBranches: mocks.fetchBranches,
  fetchBranchCurricula: mocks.fetchBranchCurricula,
  fetchGradeLevels: mocks.fetchGradeLevels,
  createGradingScale: vi.fn(),
  updateGradingScale: mocks.updateGradingScale,
  deleteGradingScale: vi.fn(),
  createGradeBoundary: vi.fn(),
  updateGradeBoundary: vi.fn(),
  deleteGradeBoundary: vi.fn(),
  createSubject: vi.fn(),
  updateSubject: vi.fn(),
  deleteSubject: vi.fn(),
  setBranchCurriculum: mocks.setBranchCurriculum,
  logAudit: mocks.logAudit,
}));

import CurriculumDetailPage from './CurriculumDetailPage';

const CURRICULUM_ID = '9b670eb0-b95b-4d67-b8b5-3b568e1bd022';

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/curricula/${CURRICULUM_ID}`]}>
      <Routes>
        <Route path="/curricula/:id" element={<CurriculumDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('CurriculumDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchCurricula.mockResolvedValue([
      {
        id: CURRICULUM_ID,
        tenant_id: 'ten-1',
        name: 'CBC Demo Curriculum',
        code: 'DEMO-CBC',
        grading_type: 'PERCENTAGE',
        config: {},
        created_at: '2026-01-10T08:00:00Z',
      },
    ]);
    mocks.fetchGradingScales.mockResolvedValue([
      {
        id: 'scale-1',
        tenant_id: 'ten-1',
        curriculum_id: CURRICULUM_ID,
        name: 'Standard Percentage Scale',
        is_default: true,
      },
      {
        id: 'scale-2',
        tenant_id: 'ten-1',
        curriculum_id: CURRICULUM_ID,
        name: 'Senior Honors Scale',
        is_default: false,
      },
    ]);
    mocks.fetchGradeBoundaries.mockResolvedValue([
      {
        id: 'gb-a',
        tenant_id: 'ten-1',
        grading_scale_id: 'scale-1',
        symbol: 'A',
        label: 'Exceeding',
        min_score: 80,
        max_score: 100,
        gpa_points: 4,
        sort_order: 1,
      },
      {
        id: 'gb-d',
        tenant_id: 'ten-1',
        grading_scale_id: 'scale-1',
        symbol: 'D',
        label: 'Below',
        min_score: 0,
        max_score: 79.99,
        gpa_points: 1,
        sort_order: 2,
      },
    ]);
    mocks.fetchSubjects.mockResolvedValue([
      {
        id: 'sub-1',
        tenant_id: 'ten-1',
        curriculum_id: CURRICULUM_ID,
        code: 'MATH',
        name: 'Mathematics',
        is_core: true,
        metadata: {},
      },
      {
        id: 'sub-2',
        tenant_id: 'ten-1',
        curriculum_id: CURRICULUM_ID,
        code: 'ART',
        name: 'Fine Art',
        is_core: false,
        metadata: {},
      },
    ]);
    mocks.fetchBranches.mockResolvedValue([
      {
        id: 'br-1',
        tenant_id: 'ten-1',
        name: 'Main Campus',
        code: 'BR-01',
        timezone: 'Africa/Nairobi',
        currency: 'KES',
        address: {},
        is_active: true,
        created_at: '2026-01-10T08:00:00Z',
        updated_at: '2026-01-10T08:00:00Z',
      },
    ]);
    mocks.fetchBranchCurricula.mockResolvedValue([
      {
        id: 'bc-1',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        curriculum_id: CURRICULUM_ID,
        is_active: true,
        created_at: '2026-01-10T08:00:00Z',
      },
    ]);
    mocks.fetchGradeLevels.mockResolvedValue([
      {
        id: 'gl-1',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        curriculum_id: CURRICULUM_ID,
        name: 'Grade 6',
        sequence_order: 1,
      },
    ]);
    mocks.updateGradingScale.mockResolvedValue(undefined);
    mocks.setBranchCurriculum.mockResolvedValue(undefined);
    mocks.logAudit.mockResolvedValue(undefined);
  });

  it('renders curriculum summary strip and orders the score ladder ascending from lowest to highest', async () => {
    renderPage();

    expect(await screen.findByText('CBC Demo Curriculum')).toBeInTheDocument();
    expect(screen.getByText(/DEMO-CBC/)).toBeInTheDocument();
    expect(screen.getByText(/2 subjects · 1 grade levels/)).toBeInTheDocument();

    const segments = screen.getAllByTitle(/·/);
    expect(segments.map((el) => el.textContent?.trim())).toEqual(['D', 'A']);
  });

  it('switches to Subjects tab and filters by search query and Core/Elective toggle', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('CBC Demo Curriculum')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Subjects/i }));
    const table = screen.getByRole('table');
    expect(within(table).getByText('Mathematics')).toBeInTheDocument();
    expect(within(table).getByText('Fine Art')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Elective' }));
    expect(within(table).queryByText('Mathematics')).not.toBeInTheDocument();
    expect(within(table).getByText('Fine Art')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'All' }));
    await user.type(screen.getByLabelText('Search subjects'), 'MATH');
    expect(within(table).getByText('Mathematics')).toBeInTheDocument();
    expect(within(table).queryByText('Fine Art')).not.toBeInTheDocument();
  });

  it('allows setting a non-default grading scale as default', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Senior Honors Scale')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Set default' }));

    expect(mocks.updateGradingScale).toHaveBeenCalledWith('scale-1', { is_default: false });
    expect(mocks.updateGradingScale).toHaveBeenCalledWith('scale-2', { is_default: true });
  });
});
