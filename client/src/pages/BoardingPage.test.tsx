import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  workspace: {
    can: vi.fn(),
    canManageTenantModule: vi.fn(),
    currentBranchId: 'all',
    isAdmin: false,
    refresh: vi.fn().mockResolvedValue(undefined),
    scopedBranches: [],
    setCurrentBranchId: vi.fn(),
    tenant: { name: 'Test School' },
  },
  fetchBoardingSettings: vi.fn(),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  useWorkspace: () => mocks.workspace,
}));

vi.mock('@/lib/api', () => ({
  assignBoardingBed: vi.fn(),
  assignBoardingStaff: vi.fn(),
  createBoardingHostel: vi.fn(),
  endBoardingAllocation: vi.fn(),
  endBoardingStaffAssignment: vi.fn(),
  fetchAcademicTerms: vi.fn(),
  fetchAcademicYears: vi.fn(),
  fetchBoardingAllocations: vi.fn(),
  fetchBoardingBeds: vi.fn(),
  fetchBoardingHostels: vi.fn(),
  fetchBoardingProfiles: vi.fn(),
  fetchBoardingRooms: vi.fn(),
  fetchBoardingSettings: mocks.fetchBoardingSettings,
  fetchBoardingStaffAssignments: vi.fn(),
  fetchBoardingStaffOptions: vi.fn(),
  fetchBoardingStudents: vi.fn(),
  generateBoardingRoomsAndBeds: vi.fn(),
  setBoardingEnabled: vi.fn(),
  setBoardingProfile: vi.fn(),
  swapBoardingBeds: vi.fn(),
  updateBoardingBedStatus: vi.fn(),
  updateBoardingHostel: vi.fn(),
}));

import BoardingPage from './BoardingPage';

function renderBoardingPage() {
  return render(
    <MemoryRouter>
      <BoardingPage />
    </MemoryRouter>
  );
}

describe('BoardingPage access gating', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.workspace.can.mockReturnValue(true);
    mocks.workspace.canManageTenantModule.mockReturnValue(false);
  });

  it('does not request boarding records without the module permission', () => {
    mocks.workspace.can.mockReturnValue(false);

    renderBoardingPage();

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Ask a tenant administrator to grant the Boarding permission'
    );
    expect(mocks.fetchBoardingSettings).not.toHaveBeenCalled();
  });

  it('keeps setup controls disabled while the optional module is off', async () => {
    mocks.fetchBoardingSettings.mockResolvedValue({
      tenant_id: 'tenant-1',
      is_enabled: false,
      roll_call_times: ['EVENING', 'LIGHTS_OUT'],
      late_return_grace_minutes: 15,
      exeat_requires_approval: true,
      max_exeats_per_term: null,
      visiting_days: [],
      updated_by: null,
      created_at: '',
      updated_at: '',
    });

    renderBoardingPage();

    expect(await screen.findByText('Boarding is disabled')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Enable Boarding for this school' })).toBeDisabled();
  });
});
