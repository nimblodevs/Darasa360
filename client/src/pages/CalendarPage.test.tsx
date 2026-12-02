import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  workspace: {
    tenant: { id: 'ten-1', name: 'Riverside International School' },
  },
  fetchAcademicYears: vi.fn(),
  fetchAcademicTerms: vi.fn(),
  fetchEnrollments: vi.fn(),
  createAcademicYear: vi.fn(),
  updateAcademicYear: vi.fn(),
  deleteAcademicYear: vi.fn(),
  setCurrentAcademicYear: vi.fn(),
  createAcademicTerm: vi.fn(),
  updateAcademicTerm: vi.fn(),
  deleteAcademicTerm: vi.fn(),
  setCurrentTerm: vi.fn(),
  logAudit: vi.fn(),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  useWorkspace: () => mocks.workspace,
}));

vi.mock('@/lib/api', () => ({
  fetchAcademicYears: mocks.fetchAcademicYears,
  fetchAcademicTerms: mocks.fetchAcademicTerms,
  fetchEnrollments: mocks.fetchEnrollments,
  createAcademicYear: mocks.createAcademicYear,
  updateAcademicYear: mocks.updateAcademicYear,
  deleteAcademicYear: mocks.deleteAcademicYear,
  setCurrentAcademicYear: mocks.setCurrentAcademicYear,
  createAcademicTerm: mocks.createAcademicTerm,
  updateAcademicTerm: mocks.updateAcademicTerm,
  deleteAcademicTerm: mocks.deleteAcademicTerm,
  setCurrentTerm: mocks.setCurrentTerm,
  logAudit: mocks.logAudit,
}));

import { formatDate } from '@/lib/format';
import CalendarPage from './CalendarPage';

function renderPage() {
  return render(
    <MemoryRouter>
      <CalendarPage />
    </MemoryRouter>
  );
}

describe('CalendarPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchAcademicYears.mockResolvedValue([
      {
        id: 'yr-2025',
        tenant_id: 'ten-1',
        name: '2025/2026',
        start_date: '2025-09-01',
        end_date: '2026-07-15',
        is_current: false,
      },
      {
        id: 'yr-2026',
        tenant_id: 'ten-1',
        name: '2026/2027',
        start_date: '2026-09-01',
        end_date: '2027-07-15',
        is_current: true,
      },
    ]);
    mocks.fetchAcademicTerms.mockResolvedValue([
      {
        id: 'term-1',
        tenant_id: 'ten-1',
        academic_year_id: 'yr-2026',
        name: 'Term 1',
        start_date: '2026-09-01',
        end_date: '2026-11-30',
        is_current: true,
      },
      {
        id: 'term-2',
        tenant_id: 'ten-1',
        academic_year_id: 'yr-2026',
        name: 'Term 2',
        start_date: '2027-01-05',
        end_date: '2027-04-02',
        is_current: false,
      },
    ]);
    mocks.fetchEnrollments.mockResolvedValue([
      {
        id: 'enr-1',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        student_id: 'stu-1',
        classroom_id: 'cls-1',
        academic_year_id: 'yr-2026',
        term_id: 'term-1',
        status: 'ACTIVE',
      },
    ]);
    mocks.setCurrentAcademicYear.mockResolvedValue(undefined);
    mocks.setCurrentTerm.mockResolvedValue(undefined);
    mocks.createAcademicTerm.mockResolvedValue(undefined);
    mocks.deleteAcademicYear.mockResolvedValue(undefined);
    mocks.logAudit.mockResolvedValue(undefined);
  });

  it('renders summary strip, sorted academic years, and grouped terms with durations', async () => {
    renderPage();

    expect(await screen.findByText('Calendar & terms')).toBeInTheDocument();

    const tables = screen.getAllByRole('table');
    expect(tables).toHaveLength(2);

    const yearsRows = within(tables[0]).getAllByRole('row').slice(1);
    expect(yearsRows.map((row) => within(row).getAllByRole('cell')[0].textContent)).toEqual([
      '2026/2027',
      '2025/2026',
    ]);

    expect(within(tables[1]).getByText('Term 1')).toBeInTheDocument();
    expect(within(tables[1]).getByText('Term 2')).toBeInTheDocument();
    expect(within(tables[1]).getAllByText('13 wks').length).toBeGreaterThanOrEqual(1);
  });

  it('filters terms by search query and resets cleanly from the empty state', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Calendar & terms')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Search terms');
    await user.type(searchInput, 'Term 2');

    expect(screen.getByText('1 of 2 terms')).toBeInTheDocument();
    const termsTable = screen.getAllByRole('table')[1];
    expect(within(termsTable).queryByText('Term 1')).not.toBeInTheDocument();
    expect(within(termsTable).getByText('Term 2')).toBeInTheDocument();

    await user.clear(searchInput);
    await user.type(searchInput, 'Term 99');
    expect(screen.getByText('No matching terms')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByText('2 of 2 terms')).toBeInTheDocument();
    expect(within(screen.getAllByRole('table')[1]).getByText('Term 1')).toBeInTheDocument();
  });

  it('allows setting an inactive academic year and term as current', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Calendar & terms')).toBeInTheDocument();
    const setCurrentButtons = screen.getAllByRole('button', { name: 'Set current' });
    expect(setCurrentButtons).toHaveLength(2);

    await user.click(setCurrentButtons[0]);
    expect(mocks.setCurrentAcademicYear).toHaveBeenCalledWith('yr-2025');

    await user.click(setCurrentButtons[1]);
    expect(mocks.setCurrentTerm).toHaveBeenCalledWith('term-2');
  });

  it('pre-selects the academic year when adding a term from a year row', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Calendar & terms')).toBeInTheDocument();

    const tables = screen.getAllByRole('table');
    const year2025Row = within(tables[0]).getAllByRole('row')[2];
    await user.click(within(year2025Row).getByRole('button', { name: 'Add term' }));

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText(new RegExp(`Year window: ${formatDate('2025-09-01')}`))
    ).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Name'), 'Spring Term');

    await user.click(within(dialog).getByRole('button', { name: /Start date/i }));
    const startCal = screen.getByRole('dialog', { name: 'Start date calendar' });
    await user.click(within(startCal).getByRole('button', { name: /\b10,/ }));

    await user.click(within(dialog).getByRole('button', { name: /End date/i }));
    const endCal = screen.getByRole('dialog', { name: 'End date calendar' });
    await user.click(within(endCal).getByRole('button', { name: /\b20,/ }));

    await user.click(within(dialog).getByRole('button', { name: 'Create term' }));

    expect(mocks.createAcademicTerm).toHaveBeenCalledWith(
      expect.objectContaining({
        tenant_id: 'ten-1',
        academic_year_id: 'yr-2025',
        name: 'Spring Term',
      })
    );
  });

  it('shows inline error in confirmation dialog when deleting a year with terms', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Calendar & terms')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete 2026/2027' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(
      await screen.findByText(/still holds 2 terms\. Delete those terms before removing the academic year\./)
    ).toBeInTheDocument();
    expect(mocks.deleteAcademicYear).not.toHaveBeenCalled();
  });
});
