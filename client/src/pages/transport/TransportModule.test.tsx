import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  approveChangeRequest,
  completeTrip,
  createTransportChangeRequest,
  createTransportEnrolment,
  createTransportTrip,
  createVehicleDocument,
  generateTransportTrips,
  getTransportTrip,
  getTripPickupList,
  listTransportEnrolments,
  listTransportRoutes,
  listTransportVehicles,
  markAllBoardedAlightedAtSchool,
  startTrip,
  updateTransportSettings,
  updateTripPassenger,
} from '@/lib/transportApi';
import TransportVehiclesPage from './TransportVehiclesPage';
import TransportRoutesPage from './TransportRoutesPage';
import TransportEnrolmentsPage from './TransportEnrolmentsPage';
import TransportTripsPage from './TransportTripsPage';
import TransportReportsPage from './TransportReportsPage';
import TripManifestRunnerPage from './TripManifestRunnerPage';

const TENANT_ID = '10000001-0000-4000-8000-000000000001';

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  useWorkspace: () => ({
    tenant: { id: TENANT_ID, name: 'Savannah Academy' },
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

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: { id: 'crew-1', first_name: 'Peter', last_name: 'Omondi', email: 'peter@school.test' },
  }),
}));

describe('Transport Module API & Workflows', () => {
  beforeEach(() => {
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('places excess student enrolments onto WAITING_LIST once capacity + buffer is filled', async () => {
    await updateTransportSettings(TENANT_ID, { defaultSeatBuffer: 0 });
    const vehicles = await listTransportVehicles(TENANT_ID);
    const routes = await listTransportRoutes(TENANT_ID);
    const route = routes[0];
    const bus = vehicles.find((v) => v.id === route.defaultVehicleId)!;

    // Fill remaining seats up to bus capacity
    const existing = await listTransportEnrolments(TENANT_ID);
    const activeOnRoute = existing.filter((e) => e.routeId === route.id && e.status === 'ACTIVE').length;
    const toFill = Math.max(0, bus.capacity - activeOnRoute);

    for (let i = 0; i < toFill; i += 1) {
      await createTransportEnrolment(TENANT_ID, {
        studentId: `fill-stu-${i}`,
        studentName: `Student ${i}`,
        routeId: route.id,
        routeName: route.name,
        stopId: 'stop-1',
        stopName: 'Sarit Centre Main Gate',
        status: 'ACTIVE',
        enrolmentDate: '2026-12-08',
        endDate: null,
        notes: null,
      });
    }

    const overflow = await createTransportEnrolment(TENANT_ID, {
      studentId: 'overflow-stu',
      studentName: 'Overflow Learner',
      routeId: route.id,
      routeName: route.name,
      stopId: 'stop-1',
      stopName: 'Sarit Centre Main Gate',
      status: 'ACTIVE',
      enrolmentDate: '2026-12-08',
      endDate: null,
      notes: null,
    });

    expect(overflow.status).toBe('WAITING_LIST');
  });

  it('blocks trip dispatch when compliance policy is BLOCK_TRIP and vehicle has expired document', async () => {
    await updateTransportSettings(TENANT_ID, { complianceEnforcementPolicy: 'BLOCK_TRIP' });
    const routes = await listTransportRoutes(TENANT_ID);
    const route = routes[0];

    await createVehicleDocument(
      route.defaultVehicleId!,
      {
        type: 'INSPECTION',
        documentNumber: 'NTSA-EXPIRED-001',
        issuer: 'NTSA',
        expiryDate: '2020-01-01',
        notes: null,
        fileUrl: null,
      },
      TENANT_ID
    );

    const trip = await createTransportTrip(TENANT_ID, {
      branch_id: route.branch_id ?? null,
      routeId: route.id,
      routeName: route.name,
      tripDate: '2026-12-09',
      tripType: 'MORNING',
      vehicleId: route.defaultVehicleId!,
      driverId: route.defaultDriverId!,
      attendantId: route.defaultAttendantId,
      status: 'SCHEDULED',
      odometerStart: null,
      odometerEnd: null,
    });

    await expect(startTrip(trip.id, 50000, TENANT_ID)).rejects.toThrow(/Dispatch blocked/i);
  });

  it('enforces safeguarding reconciliation before completing a trip', async () => {
    const today = new Date().toISOString().slice(0, 10);
    await generateTransportTrips(TENANT_ID, today);
    const trip = await getTransportTrip('trip-1', TENANT_ID);
    expect(trip).not.toBeNull();

    const paxList = await getTripPickupList('trip-1', TENANT_ID);
    expect(paxList.length).toBeGreaterThan(0);

    await updateTripPassenger('trip-1', paxList[0].studentId, { status: 'BOARDED' }, TENANT_ID);

    // Must fail while student is still BOARDED
    const blocked = await completeTrip('trip-1', 50100, TENANT_ID);
    expect(blocked.success).toBe(false);
    expect(blocked.message).toMatch(/Reconciliation check failed/i);

    await markAllBoardedAlightedAtSchool('trip-1', TENANT_ID);
    const completed = await completeTrip('trip-1', 50100, TENANT_ID);
    expect(completed.success).toBe(true);
    expect(completed.trip.status).toBe('COMPLETED');
  });

  it('updates student enrolment stop when a change request is approved', async () => {
    const req = await createTransportChangeRequest(TENANT_ID, {
      studentId: '70000001-0000-4000-8000-000000000001',
      studentName: 'Zuri Kamau',
      requestedById: 'parent-1',
      requestedByName: 'David Kamau',
      type: 'STOP_CHANGE',
      currentDetails: 'Sarit Centre Main Gate',
      requestedDetails: 'Junction Mall Stage',
      targetRouteId: 'rte-1',
      targetStopId: 'stop-3',
      reason: 'Updated pickup stop',
    });

    const approved = await approveChangeRequest(TENANT_ID, req.id, 'admin-1');
    expect(approved.status).toBe('APPROVED');

    const enrolments = await listTransportEnrolments(TENANT_ID);
    const zuri = enrolments.find((e) => e.studentId === '70000001-0000-4000-8000-000000000001');
    expect(zuri?.stopId).toBe('stop-3');
    expect(zuri?.stopName).toBe('Junction Mall Stage');
  });
});

describe('Transport UI Pages', () => {
  beforeEach(() => {
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('renders TransportVehiclesPage with fleet register, compliance filter, and staff crew roster', async () => {
    render(
      <MemoryRouter initialEntries={['/transport/vehicles']}>
        <TransportVehiclesPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('KCY 402B')).toBeInTheDocument();
    const initialTables = screen.getAllByRole('table');
    expect(initialTables.length).toBeGreaterThan(0);
    expect(screen.getByText('KDD 118R')).toBeInTheDocument();
    expect(screen.getByText(/Assigned Staff Drivers & Attendants/i)).toBeInTheDocument();
    expect(screen.getByText('Peter Omondi')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'EXPIRED' }));
    await waitFor(() => {
      expect(screen.getByText('KBC 881P')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Card view' }));
    expect(screen.getAllByRole('table').length).toBeLessThan(initialTables.length);
    expect(screen.getByText('KBC 881P')).toBeInTheDocument();
  });

  it('renders TransportRoutesPage and allows adding a new stop', async () => {
    render(
      <MemoryRouter initialEntries={['/transport/routes']}>
        <TransportRoutesPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Westlands & Lavington Express')).toBeInTheDocument();
    expect(await screen.findByText('Sarit Centre Main Gate')).toBeInTheDocument();
    expect(screen.getAllByRole('table').length).toBeGreaterThan(0);

    const stopInput = screen.getByPlaceholderText('Stop Name');
    fireEvent.change(stopInput, { target: { value: 'Yaya Centre Stage' } });
    fireEvent.submit(stopInput.closest('form')!);

    expect(await screen.findByText('Yaya Centre Stage')).toBeInTheDocument();
  });

  it('renders TransportEnrolmentsPage with integrated Change Requests tab and approval action', async () => {
    render(
      <MemoryRouter initialEntries={['/transport/enrolments']}>
        <TransportEnrolmentsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Zuri Kamau')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();

    const requestsTab = screen.getByRole('button', { name: /Change Requests/i });
    fireEvent.click(requestsTab);

    expect(await screen.findByText(/Relocated residence closer to Lavington Mall/i)).toBeInTheDocument();
    const approveBtn = screen.getByRole('button', { name: 'Approve' });
    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(screen.getByText(/No change requests found/i)).toBeInTheDocument();
    });
  });

  it('renders TransportTripsPage with My Assigned Trips driver toggle', async () => {
    render(
      <MemoryRouter initialEntries={['/transport/trips']}>
        <TransportTripsPage />
      </MemoryRouter>
    );

    expect((await screen.findAllByText('Westlands & Lavington Express')).length).toBeGreaterThan(0);
    expect(screen.getByRole('table')).toBeInTheDocument();

    const myTripsBtn = screen.getByRole('button', { name: /My Assigned Trips/i });
    fireEvent.click(myTripsBtn);
    expect(myTripsBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders TransportReportsPage with occupancy analytics and safety incident logs', async () => {
    render(
      <MemoryRouter initialEntries={['/reports/transport']}>
        <TransportReportsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Route Seat Occupancy vs Capacity/i)).toBeInTheDocument();
    expect(screen.getByText(/Safety & Incident Logs/i)).toBeInTheDocument();
    expect(screen.getByText(/Heavy traffic congestion along Waiyaki Way/i)).toBeInTheDocument();
  });

  it('renders TripManifestRunnerPage and supports marking all boarded students arrived at school', async () => {
    render(
      <MemoryRouter initialEntries={['/transport/trips/trip-1']}>
        <Routes>
          <Route path="/transport/trips/:id" element={<TripManifestRunnerPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Zuri Kamau')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    const boardedButtons = screen.getAllByRole('button', { name: /Boarded/i });
    fireEvent.click(boardedButtons[0]);

    const arriveBtn = await screen.findByRole('button', {
      name: /Arrive at School — Alight All Boarded/i,
    });
    fireEvent.click(arriveBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/All students safely alighted or returned to school/i)
      ).toBeInTheDocument();
    });
  });
});
