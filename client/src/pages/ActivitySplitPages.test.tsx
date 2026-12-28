import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ActivityEventsPage from './ActivityEventsPage';
import ActivitySessionsPage from './ActivitySessionsPage';
import BoardingHostelsPage from './boarding/BoardingHostelsPage';

const mocks = vi.hoisted(() => ({
  fetchActivities: vi.fn(),
  fetchActivity: vi.fn(),
  fetchActivitySessions: vi.fn(),
  fetchActivityStaff: vi.fn(),
  fetchActivityAttendance: vi.fn(),
  fetchActivityStudents: vi.fn(),
  fetchActivityTerms: vi.fn(),
  fetchAvailableActivityTerms: vi.fn(),
  fetchActivityMemberships: vi.fn(),
  fetchProfiles: vi.fn(),
  fetchActivityEvents: vi.fn(),
  fetchActivityEventParticipants: vi.fn(),
  fetchActivityAchievements: vi.fn(),
  fetchBoardingSettings: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  createActivityAchievement: vi.fn(),
  createActivityEvent: vi.fn(),
  createActivityEventParticipant: vi.fn(),
  createActivitySession: vi.fn(),
  createActivityStaff: vi.fn(),
  createBoardingHostel: vi.fn(),
  deleteActivityAchievement: vi.fn(),
  deleteActivityEventParticipant: vi.fn(),
  deleteActivitySession: vi.fn(),
  deleteActivityStaff: vi.fn(),
  fetchAcademicTerms: vi.fn().mockResolvedValue([]),
  fetchAcademicYears: vi.fn().mockResolvedValue([]),
  fetchActivities: mocks.fetchActivities,
  fetchActivity: mocks.fetchActivity,
  fetchActivityAchievements: mocks.fetchActivityAchievements,
  fetchActivityAttendance: mocks.fetchActivityAttendance,
  fetchActivityEventParticipants: mocks.fetchActivityEventParticipants,
  fetchActivityEvents: mocks.fetchActivityEvents,
  fetchActivityMemberships: mocks.fetchActivityMemberships,
  fetchActivitySessions: mocks.fetchActivitySessions,
  fetchActivityStaff: mocks.fetchActivityStaff,
  fetchActivityStudents: mocks.fetchActivityStudents,
  fetchActivityTerms: mocks.fetchActivityTerms,
  fetchAvailableActivityTerms: mocks.fetchAvailableActivityTerms,
  fetchBoardingAllocations: vi.fn().mockResolvedValue([]),
  fetchBoardingBeds: vi.fn().mockResolvedValue([]),
  fetchBoardingHostels: vi.fn().mockResolvedValue([]),
  fetchBoardingProfiles: vi.fn().mockResolvedValue([]),
  fetchBoardingRooms: vi.fn().mockResolvedValue([]),
  fetchBoardingSettings: mocks.fetchBoardingSettings,
  fetchBoardingStaffAssignments: vi.fn().mockResolvedValue([]),
  fetchBoardingStaffOptions: vi.fn().mockResolvedValue([]),
  fetchBoardingStudents: vi.fn().mockResolvedValue([]),
  fetchProfiles: mocks.fetchProfiles,
  logAudit: vi.fn(),
  saveActivityAttendance: vi.fn(),
  updateBoardingHostel: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: { id: 'user-1', email: 'staff@demo.school' },
  }),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  inScope: () => true,
  useWorkspace: () => ({
    tenant: { id: 'tenant-1', name: 'Acacia Ridge Academy', settings: {} },
    branches: [{ id: 'branch-1', name: 'Main Campus', currency: 'KES' }],
    scopedBranches: [{ id: 'branch-1', name: 'Main Campus', currency: 'KES' }],
    currentBranchId: 'all',
    setCurrentBranchId: vi.fn(),
    isAdmin: true,
    refresh: vi.fn(),
    can: () => true,
    canManageTenantModule: () => true,
    branchName: () => 'Main Campus',
  }),
}));

const activity = {
  id: 'act-1',
  tenant_id: 'tenant-1',
  branch_id: 'branch-1',
  name: 'Robotics Club',
  type: 'CLUB' as const,
  description: 'STEM builds.',
  status: 'ACTIVE' as const,
  max_members: 25,
  min_grade_level_id: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

describe('Split Student life & Boarding pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchActivities.mockResolvedValue([activity]);
    mocks.fetchActivity.mockResolvedValue(activity);
    mocks.fetchActivitySessions.mockResolvedValue([
      {
        id: 'sess-1',
        tenant_id: 'tenant-1',
        branch_id: 'branch-1',
        activity_id: 'act-1',
        session_date: '2026-06-10',
        start_time: '15:30',
        end_time: '17:00',
        venue: 'Robotics Lab',
        notes: 'Sensor calibration',
      },
    ]);
    mocks.fetchActivityStaff.mockResolvedValue([]);
    mocks.fetchActivityAttendance.mockResolvedValue([]);
    mocks.fetchActivityStudents.mockResolvedValue([
      { id: 'stu-1', first_name: 'Zuri', last_name: 'Kamau', admission_number: 'ADM-001' },
    ]);
    mocks.fetchActivityTerms.mockResolvedValue([]);
    mocks.fetchAvailableActivityTerms.mockResolvedValue([]);
    mocks.fetchActivityMemberships.mockResolvedValue([]);
    mocks.fetchProfiles.mockResolvedValue([]);
    mocks.fetchActivityEvents.mockResolvedValue([
      {
        id: 'evt-1',
        tenant_id: 'tenant-1',
        branch_id: 'branch-1',
        activity_id: 'act-1',
        title: 'National STEM Expo',
        type: 'COMPETITION',
        event_date: '2026-07-14',
        venue: 'KICC Nairobi',
        opponent_host: '',
        level: 'NATIONAL',
        result: '',
        notes: '',
        fee_amount: 1500,
        currency: 'KES',
      },
    ]);
    mocks.fetchActivityEventParticipants.mockResolvedValue([]);
    mocks.fetchActivityAchievements.mockResolvedValue([]);
    mocks.fetchBoardingSettings.mockResolvedValue({
      tenant_id: 'tenant-1',
      is_enabled: false,
    });
  });

  it('renders ActivitySessionsPage via /activities/sessions directory route', async () => {
    render(
      <MemoryRouter initialEntries={['/activities/sessions']}>
        <Routes>
          <Route path="/activities/sessions" element={<ActivitySessionsPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', { name: /Robotics Club · Sessions & Attendance/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Robotics Lab/i)).toBeInTheDocument();
    expect(await screen.findByText('Zuri Kamau')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Save attendance/i })).toBeInTheDocument();
  });

  it('renders ActivityEventsPage via /activities/events directory route', async () => {
    render(
      <MemoryRouter initialEntries={['/activities/events']}>
        <Routes>
          <Route path="/activities/events" element={<ActivityEventsPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', { name: /Robotics Club · Trips, Events & Awards/i })
    ).toBeInTheDocument();
    expect(screen.getAllByText(/National STEM Expo/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: /Achievements & awards/i })).toBeInTheDocument();
  });

  it('renders BoardingHostelsPage and links back to Boarding setup when disabled', async () => {
    render(
      <MemoryRouter initialEntries={['/boarding/hostels']}>
        <Routes>
          <Route path="/boarding/hostels" element={<BoardingHostelsPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Enable Boarding first' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Boarding setup' })).toHaveAttribute(
      'href',
      '/boarding'
    );
  });
});
