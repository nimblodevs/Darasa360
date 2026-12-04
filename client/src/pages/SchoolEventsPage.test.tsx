import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  workspace: {
    tenant: { id: 'ten-1', name: 'Riverside International School' },
    currentBranchId: 'br-1',
    isAdmin: true,
    isPlatformAdmin: false,
    canAction: () => true,
  },
  fetchAcademicYears: vi.fn(),
  fetchAcademicTerms: vi.fn(),
  fetchSchoolCalendarEvents: vi.fn(),
  createSchoolCalendarEvent: vi.fn(),
  updateSchoolCalendarEvent: vi.fn(),
  deleteSchoolCalendarEvent: vi.fn(),
  logAudit: vi.fn(),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  useWorkspace: () => mocks.workspace,
}));

vi.mock('@/lib/api', () => ({
  fetchAcademicYears: mocks.fetchAcademicYears,
  fetchAcademicTerms: mocks.fetchAcademicTerms,
  fetchSchoolCalendarEvents: mocks.fetchSchoolCalendarEvents,
  createSchoolCalendarEvent: mocks.createSchoolCalendarEvent,
  updateSchoolCalendarEvent: mocks.updateSchoolCalendarEvent,
  deleteSchoolCalendarEvent: mocks.deleteSchoolCalendarEvent,
  logAudit: mocks.logAudit,
}));

import SchoolEventsPage from './SchoolEventsPage';

function renderPage(initialEntry = '/calendar/events') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <SchoolEventsPage />
    </MemoryRouter>
  );
}

describe('SchoolEventsPage', () => {
  const todayIso = new Date().toISOString().slice(0, 10);

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchAcademicYears.mockResolvedValue([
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
        end_date: '2026-12-20',
        is_current: true,
      },
    ]);
    mocks.fetchSchoolCalendarEvents.mockResolvedValue([
      {
        id: 'evt-1',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        academic_year_id: 'yr-2026',
        academic_term_id: 'term-1',
        title: 'Annual Sports Day',
        event_type: 'EVENT',
        start_date: todayIso,
        end_date: todayIso,
        is_all_day: true,
        location: 'Main Field',
        description: 'Inter-house athletics meet.',
        created_by: null,
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
      {
        id: 'evt-2',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        academic_year_id: 'yr-2026',
        academic_term_id: 'term-1',
        title: 'End of Term Exams',
        event_type: 'EXAM',
        start_date: todayIso,
        end_date: todayIso,
        is_all_day: true,
        location: 'Examination Hall',
        description: 'Summative term papers.',
        created_by: null,
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
    ]);
    mocks.createSchoolCalendarEvent.mockImplementation(async (payload) => ({
      id: 'evt-new',
      tenant_id: 'ten-1',
      branch_id: 'br-1',
      academic_year_id: payload.academic_year_id ?? null,
      academic_term_id: payload.academic_term_id ?? null,
      title: payload.title,
      event_type: payload.event_type ?? 'EVENT',
      start_date: payload.start_date,
      end_date: payload.end_date ?? payload.start_date,
      is_all_day: true,
      location: payload.location ?? null,
      description: payload.description ?? null,
      created_by: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    }));
    mocks.updateSchoolCalendarEvent.mockResolvedValue({});
    mocks.deleteSchoolCalendarEvent.mockResolvedValue(undefined);
    mocks.logAudit.mockResolvedValue(undefined);
  });

  it('renders the monthly schedule grid, summary KPIs, and link back to Academic calendar', async () => {
    renderPage();

    expect(await screen.findByText('Schedule & events')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Academic calendar/i })).toHaveAttribute(
      'href',
      '/calendar'
    );
    expect(screen.getByRole('grid')).toBeInTheDocument();
    expect(screen.getAllByText('Annual Sports Day').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('End of Term Exams').length).toBeGreaterThanOrEqual(1);
  });

  it('creates an event via the separated inline Create event workspace without a modal dialog', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Schedule & events')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Create event' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const workspace = screen.getByRole('region', { name: 'Calendar event workspace' });
    await user.type(within(workspace).getByLabelText('Event title'), 'Founders Assembly');
    await user.type(within(workspace).getByLabelText('Location or venue (optional)'), 'Main Hall');
    await user.click(within(workspace).getByRole('button', { name: 'Create event' }));

    expect(mocks.createSchoolCalendarEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Founders Assembly',
        event_type: 'EVENT',
        location: 'Main Hall',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
      })
    );
    expect(mocks.logAudit).toHaveBeenCalled();
  });

  it('lists all events in the All events tab and filters by search query', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Schedule & events')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'All events (2)' }));

    const table = screen.getByRole('table');
    expect(within(table).getByText('Annual Sports Day')).toBeInTheDocument();
    expect(within(table).getByText('End of Term Exams')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search events'), 'Exams');
    expect(within(table).queryByText('Annual Sports Day')).not.toBeInTheDocument();
    expect(within(table).getByText('End of Term Exams')).toBeInTheDocument();
  });
});
