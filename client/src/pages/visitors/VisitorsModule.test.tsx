import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checkInFromPreregistration,
  createStudentPassout,
  createVisitorSignIn,
  createWatchlistEntry,
  listVisitorLogs,
  listVisitorPreregistrations,
  signOutVisitor,
  updateStudentPassoutStatus,
} from '@/lib/visitorsApi';
import VisitorsExpectedPage from './VisitorsExpectedPage';
import VisitorsGateLogPage from './VisitorsGateLogPage';
import VisitorsPassoutsPage from './VisitorsPassoutsPage';
import VisitorsReportsPage from './VisitorsReportsPage';
import VisitorsSecurityPage from './VisitorsSecurityPage';
import VisitorsSettingsPage from './VisitorsSettingsPage';

const TENANT_ID = '10000001-0000-4000-8000-000000000001';

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  useWorkspace: () => ({
    tenant: { id: TENANT_ID, name: 'Savannah Academy', settings: { visitorsEnabled: true } },
    isAdmin: true,
    isPlatformAdmin: false,
    can: () => true,
    canAction: () => true,
    canManageTenantModule: () => true,
    scopedBranches: [
      { id: '20000001-0000-4000-8000-000000000001', name: 'Main Campus' },
    ],
    currentBranchId: 'all',
    setCurrentBranchId: vi.fn(),
    branchName: () => 'Main Campus',
  }),
}));

vi.mock('@/lib/api', () => ({
  fetchStudents: vi.fn().mockResolvedValue([
    {
      id: '70000001-0000-4000-8000-000000000001',
      first_name: 'Zuri',
      last_name: 'Kamau',
      admission_number: 'ADM-001',
      status: 'ACTIVE',
    },
  ]),
}));

describe('Visitors Management API & Safeguarding Workflows', () => {
  beforeEach(() => {
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('issues badge on visitor sign-in and auto-flags ESCORT_REQUIRED watchlist matches', async () => {
    const cleanSignIn = await createVisitorSignIn(TENANT_ID, {
      fullName: 'Peter Omondi',
      idNumber: '33445566',
      phone: '+254712000999',
      category: 'PARENT',
      hostName: 'Bursar Office',
      purpose: 'Uniform pickup',
      gateName: 'Main Gate',
    });

    expect(cleanSignIn.matchedWatchlist).toBeNull();
    expect(cleanSignIn.log.badgeNumber).toMatch(/^VIS-/);
    expect(cleanSignIn.log.status).toBe('CHECKED_IN');

    // Seeded watchlist entry: Geoffrey Kiprono (ID 24901822, ESCORT_REQUIRED)
    const flaggedSignIn = await createVisitorSignIn(TENANT_ID, {
      fullName: 'Geoffrey Kiprono',
      idNumber: '24901822',
      phone: '+254722901822',
      category: 'PARENT',
      hostName: 'Principal',
      purpose: 'Student visit request',
      gateName: 'Main Gate',
    });

    expect(flaggedSignIn.matchedWatchlist?.alertLevel).toBe('ESCORT_REQUIRED');
    expect(flaggedSignIn.log.status).toBe('FLAGGED');
    expect(flaggedSignIn.log.watchlistFlagged).toBe(true);
  });

  it('blocks sign-in for BANNED watchlist entries unless overridden', async () => {
    await createWatchlistEntry(TENANT_ID, {
      branch_id: null,
      fullName: 'Victor Barasa',
      idNumber: '99887766',
      phone: '+254700998877',
      alertLevel: 'BANNED',
      reason: 'Trespass notice issued by school board',
      instructions: 'Deny entry and call campus security lead.',
      isActive: true,
    });

    await expect(
      createVisitorSignIn(TENANT_ID, {
        fullName: 'Victor Barasa',
        idNumber: '99887766',
        phone: '+254700998877',
        category: 'GUEST',
        hostName: 'Reception',
        purpose: 'Unscheduled visit',
        gateName: 'Main Gate',
      })
    ).rejects.toThrow(/Entry blocked by safeguarding watchlist/i);
  });

  it('signs out visitors and promotes pre-registrations via 1-click check-in', async () => {
    const preregs = await listVisitorPreregistrations(TENANT_ID);
    const scheduled = preregs.find((p) => p.status === 'SCHEDULED')!;

    const checkedIn = await checkInFromPreregistration(TENANT_ID, scheduled);
    expect(checkedIn.log.preregistrationId).toBe(scheduled.id);

    const updatedPreregs = await listVisitorPreregistrations(TENANT_ID);
    expect(updatedPreregs.find((p) => p.id === scheduled.id)?.status).toBe('CHECKED_IN');

    const out = await signOutVisitor(TENANT_ID, checkedIn.log.id);
    expect(out.status).toBe('CHECKED_OUT');
    expect(out.checkOutAt).not.toBeNull();

    const allLogs = await listVisitorLogs(TENANT_ID);
    expect(allLogs.some((l) => l.id === out.id && l.status === 'CHECKED_OUT')).toBe(true);
  });

  it('issues student passouts, blocks banned collectors, and tracks gate release/return', async () => {
    await createWatchlistEntry(TENANT_ID, {
      branch_id: null,
      fullName: 'Victor Barasa',
      idNumber: '99887766',
      phone: '+254700998877',
      alertLevel: 'BANNED',
      reason: 'Court custody restriction',
      instructions: 'Do not release learner.',
      isActive: true,
    });

    await expect(
      createStudentPassout(TENANT_ID, {
        studentName: 'Zuri Kamau',
        passoutType: 'EARLY_PICKUP',
        reason: 'Early pickup request',
        collectorName: 'Victor Barasa',
        collectorIdNumber: '99887766',
        collectorPhone: '+254700998877',
        relationship: 'Relative',
        approvedByName: 'Deputy Principal',
        gateName: 'Main Gate',
      })
    ).rejects.toThrow(/Student release blocked by safeguarding watchlist/i);

    const created = await createStudentPassout(TENANT_ID, {
      studentName: 'Zuri Kamau',
      admissionNumber: 'ADM-001',
      passoutType: 'MEDICAL',
      reason: 'Clinic visit',
      collectorName: 'David Kamau',
      collectorIdNumber: '25678901',
      collectorPhone: '+254720112233',
      relationship: 'Father',
      approvedByName: 'Deputy Principal',
      gateName: 'Main Gate',
    });

    expect(created.passout.status).toBe('PENDING_PICKUP');
    const released = await updateStudentPassoutStatus(TENANT_ID, created.passout.id, 'RELEASED');
    expect(released.status).toBe('RELEASED');
    expect(released.releasedAt).not.toBeNull();

    const returned = await updateStudentPassoutStatus(TENANT_ID, created.passout.id, 'RETURNED');
    expect(returned.status).toBe('RETURNED');
    expect(returned.returnedAt).not.toBeNull();
  });
});

describe('Visitors UI Pages', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders VisitorsGateLogPage in default list table view, supports card toggle, sign-in, and sign-out', async () => {
    render(
      <MemoryRouter initialEntries={['/visitors']}>
        <VisitorsGateLogPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('David Kamau')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();

    // Toggle to Card view and back to List view
    fireEvent.click(screen.getByRole('button', { name: 'Card view' }));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('David Kamau')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'List view' }));
    expect(screen.getByRole('table')).toBeInTheDocument();

    // Open Sign In Visitor sheet — defaults to Parent / Guardian inputs
    fireEvent.click(screen.getByRole('button', { name: /Sign In Visitor/i }));
    expect(screen.getByLabelText(/Student Visited/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Relationship to Student/i)).toBeInTheDocument();

    // Switch category to Delivery / Dispatch and verify tailored inputs render
    fireEvent.click(screen.getByLabelText('Visitor Category'));
    fireEvent.click(await screen.findByRole('option', { name: 'Delivery / Dispatch' }));

    expect(screen.getByLabelText(/Courier \/ Supplier Company/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Waybill \/ Delivery Note No\./i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Packages \/ Items Delivered/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Student Visited/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: 'Grace Achieng' },
    });
    fireEvent.change(screen.getByLabelText(/National ID/i), {
      target: { value: '30112233' },
    });
    fireEvent.change(screen.getByLabelText(/Courier \/ Supplier Company/i), {
      target: { value: 'Wells Fargo Courier' },
    });
    fireEvent.change(screen.getByLabelText(/Waybill \/ Delivery Note No\./i), {
      target: { value: 'WF-8812' },
    });
    fireEvent.change(screen.getByLabelText(/Packages \/ Items Delivered/i), {
      target: { value: 'Lab microscope parcel' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Issue Badge & Sign In/i }));

    expect(await screen.findByText('Grace Achieng')).toBeInTheDocument();
    expect(screen.getByText(/Waybill: WF-8812/i)).toBeInTheDocument();

    // Sign out first active visitor
    const signOutButtons = screen.getAllByRole('button', { name: /Sign Out/i });
    const countBefore = signOutButtons.length;
    fireEvent.click(signOutButtons[0]);

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Sign Out/i }).length).toBeLessThan(countBefore);
    });
  });

  it('renders VisitorsExpectedPage in default table list view and supports 1-click Check In Now', async () => {
    render(
      <MemoryRouter initialEntries={['/visitors/expected']}>
        <VisitorsExpectedPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr.Beatrice Muthoni')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();

    const checkInButtons = screen.getAllByRole('button', { name: /Check In Now/i });
    const initialCount = checkInButtons.length;
    fireEvent.click(checkInButtons[0]);

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Check In Now/i }).length).toBe(
        initialCount - 1
      );
    });
  });

  it('renders VisitorsPassoutsPage in default list view, toggles cards, and issues passout', async () => {
    render(
      <MemoryRouter initialEntries={['/visitors/passouts']}>
        <VisitorsPassoutsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('PAS-101')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Card view' }));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'List view' }));
    expect(screen.getByRole('table')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Issue Passout/i }));
    fireEvent.change(screen.getByLabelText(/Reason \/ Authorization Note/i), {
      target: { value: 'Optician review' },
    });
    fireEvent.change(screen.getByLabelText(/Authorized Collector Name/i), {
      target: { value: 'Anne Kamau' },
    });
    fireEvent.change(screen.getByLabelText(/Collector ID \/ Passport/i), {
      target: { value: '27771122' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Issue Gate Passout/i }));

    expect(await screen.findByText(/Anne Kamau/i)).toBeInTheDocument();
  });

  it('renders VisitorsReportsPage with emergency muster roll and analytics tables', async () => {
    render(
      <MemoryRouter initialEntries={['/visitors/reports']}>
        <VisitorsReportsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Emergency Campus Muster Roll/i)).toBeInTheDocument();
    expect(screen.getByText('David Kamau')).toBeInTheDocument();
    expect(screen.getByText('Visits by Category')).toBeInTheDocument();
    expect(screen.getByText('Gate Checkpoint Activity')).toBeInTheDocument();
    expect(screen.getAllByRole('table').length).toBeGreaterThanOrEqual(3);
  });

  it('renders VisitorsSecurityPage with safeguarding watchlist list view', async () => {
    render(
      <MemoryRouter initialEntries={['/visitors/security']}>
        <VisitorsSecurityPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Geoffrey Kiprono')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Add Watchlist Alert/i }));
    fireEvent.change(screen.getByLabelText(/Person Full Name/i), {
      target: { value: 'Samuel Otieno' },
    });
    fireEvent.change(screen.getByLabelText(/Safeguarding Reason/i), {
      target: { value: 'Unauthorized campus solicitation' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Watchlist Alert/i }));

    expect(await screen.findByText('Samuel Otieno')).toBeInTheDocument();
  });

  it('renders VisitorsSettingsPage separately and saves gate settings', async () => {
    render(
      <MemoryRouter initialEntries={['/visitors/settings']}>
        <VisitorsSettingsPage />
      </MemoryRouter>
    );

    expect(await screen.findByDisplayValue('VIS-')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Save Gate Settings/i }));
    await waitFor(() => {
      expect(screen.getByDisplayValue('VIS-')).toBeInTheDocument();
    });
  });
});
