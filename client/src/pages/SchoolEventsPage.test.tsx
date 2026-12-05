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

  it('creates an event via the SchoolEventFormModal with live preview', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Schedule & events')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create event' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Create school event')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Event title'), 'Founders Assembly');
    await user.click(within(dialog).getByRole('radio', { name: 'Holiday' }));
    await user.type(
      within(dialog).getByLabelText('Location or venue (optional)'),
      'Main Hall'
    );
    expect(within(dialog).getByText('Live schedule preview')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Create event' }));

    expect(mocks.createSchoolCalendarEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Founders Assembly',
        event_type: 'HOLIDAY',
        location: 'Main Hall',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
      })
    );
    expect(mocks.logAudit).toHaveBeenCalled();
  });

  it('opens SchoolEventDetailModal when clicking an event and DayScheduleModal when expanding a busy day', async () => {
    const user = userEvent.setup();
    mocks.fetchSchoolCalendarEvents.mockResolvedValueOnce([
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
      {
        id: 'evt-3',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        academic_year_id: 'yr-2026',
        academic_term_id: 'term-1',
        title: 'Parent Teacher Evening',
        event_type: 'MID_TERM_BREAK',
        start_date: todayIso,
        end_date: todayIso,
        is_all_day: true,
        location: 'Assembly Hall',
        description: 'Termly progress review.',
        created_by: null,
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
    ]);

    renderPage();

    expect(await screen.findByText('Schedule & events')).toBeInTheDocument();

    // Open DayScheduleModal from the +1 more overflow button
    await user.click(screen.getByRole('button', { name: '+1 more' }));
    const dayDialog = await screen.findByRole('dialog');
    expect(within(dayDialog).getByText('Parent Teacher Evening')).toBeInTheDocument();

    // Click an event inside DayScheduleModal to open SchoolEventDetailModal
    await user.click(
      within(dayDialog).getAllByRole('button', { name: /Parent Teacher Evening/i })[0]
    );
    const detailDialog = await screen.findByRole('dialog');
    expect(within(detailDialog).getByText('Assembly Hall')).toBeInTheDocument();
    expect(within(detailDialog).getByText('Termly progress review.')).toBeInTheDocument();
    expect(within(detailDialog).getByRole('button', { name: 'Edit event' })).toBeInTheDocument();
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

  it('filters the monthly grid and side agenda by type and navigates via the month schedule card', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Schedule & events')).toBeInTheDocument();

    const filterList = screen.getByRole('tablist', { name: 'Filter calendar events by type' });
    await user.click(within(filterList).getByRole('tab', { name: /Exams/i }));

    expect(screen.queryByText('Annual Sports Day')).not.toBeInTheDocument();
    expect(screen.getAllByText('End of Term Exams').length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: 'View all' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
  });
});
