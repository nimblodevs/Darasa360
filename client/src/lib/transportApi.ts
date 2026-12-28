import { localData } from '@/lib/local-data';
import type {
  TransportSettings,
  Vehicle,
  VehicleDocument,
  VehicleMaintenance,
  VehicleFuel,
  TransportCrew,
  Route,
  RouteStop,
  RouteSchedule,
  TransportEnrolment,
  TransportTrip,
  TripPassenger,
  TransportAuthorizedPerson,
  TransportChangeRequest,
  TransportIncident,
  TransportReportData,
} from '@/types/types';

function fail(message: string): never {
  throw new Error(message);
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

const STORAGE_PREFIX = 'darasa_transport_';

function getLocalStore<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    return raw ? JSON.parse(raw) : defaultValue;
  } catch {
    return defaultValue;
  }
}

function setLocalStore<T>(key: string, value: T): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

// 1. Settings
export async function getTransportSettings(tenantId: string): Promise<TransportSettings> {
  const defaultSt: TransportSettings = {
    tenant_id: tenantId,
    isEnabled: true,
    defaultSeatBuffer: 2,
    lateTripThresholdMinutes: 15,
    complianceEnforcementPolicy: 'BLOCK_TRIP',
    notifyParentsOnBoarding: true,
    notifyParentsOnAlighting: true,
    requireAlightingConfirmation: true,
    updated_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await localData
      .from('transport_settings')
      .select('*')
      .eq('tenant_id', tenantId)
      .maybeSingle();

    if (error || !data) {
      return getLocalStore<TransportSettings>(`settings_${tenantId}`, defaultSt);
    }
    return {
      tenant_id: data.tenant_id,
      isEnabled: data.is_enabled ?? data.isEnabled ?? true,
      defaultSeatBuffer: data.default_seat_buffer ?? data.defaultSeatBuffer ?? 2,
      lateTripThresholdMinutes: data.late_trip_threshold_minutes ?? data.lateTripThresholdMinutes ?? 15,
      complianceEnforcementPolicy: data.compliance_enforcement_policy ?? data.complianceEnforcementPolicy ?? 'BLOCK_TRIP',
      notifyParentsOnBoarding: data.notify_parents_on_boarding ?? data.notifyParentsOnBoarding ?? true,
      notifyParentsOnAlighting: data.notify_parents_on_alighting ?? data.notifyParentsOnAlighting ?? true,
      requireAlightingConfirmation: data.require_alighting_confirmation ?? data.requireAlightingConfirmation ?? true,
      updated_at: data.updated_at || new Date().toISOString(),
    };
  } catch {
    return getLocalStore<TransportSettings>(`settings_${tenantId}`, defaultSt);
  }
}

export async function updateTransportSettings(
  tenantId: string,
  patch: Partial<TransportSettings>
): Promise<TransportSettings> {
  const current = await getTransportSettings(tenantId);
  const updated: TransportSettings = {
    ...current,
    ...patch,
    tenant_id: tenantId,
    updated_at: new Date().toISOString(),
  };

  setLocalStore(`settings_${tenantId}`, updated);

  try {
    await localData.from('transport_settings').upsert({
      tenant_id: tenantId,
      is_enabled: updated.isEnabled,
      default_seat_buffer: updated.defaultSeatBuffer,
      late_trip_threshold_minutes: updated.lateTripThresholdMinutes,
      compliance_enforcement_policy: updated.complianceEnforcementPolicy,
      notify_parents_on_boarding: updated.notifyParentsOnBoarding,
      notify_parents_on_alighting: updated.notifyParentsOnAlighting,
      require_alighting_confirmation: updated.requireAlightingConfirmation,
      updated_at: updated.updated_at,
    });
  } catch {}

  return updated;
}

// 2. Vehicles & Fleet
export async function listTransportVehicles(tenantId: string): Promise<Vehicle[]> {
  const mockVehicles: Vehicle[] = [
    {
      id: 'veh-1',
      tenant_id: tenantId,
      branch_id: null,
      registrationNumber: 'KCY 402B',
      type: 'BUS',
      capacity: 52,
      status: 'ACTIVE',
      gpsDeviceId: 'GPS-TRK-901',
      complianceStatus: 'COMPLIANT',
      created_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'veh-2',
      tenant_id: tenantId,
      branch_id: null,
      registrationNumber: 'KDD 118R',
      type: 'MINIBUS',
      capacity: 28,
      status: 'ACTIVE',
      gpsDeviceId: 'GPS-TRK-902',
      complianceStatus: 'EXPIRING_SOON',
      created_at: '2026-01-05T00:00:00Z',
    },
    {
      id: 'veh-3',
      tenant_id: tenantId,
      branch_id: null,
      registrationNumber: 'KBC 881P',
      type: 'VAN',
      capacity: 14,
      status: 'UNDER_MAINTENANCE',
      gpsDeviceId: null,
      complianceStatus: 'EXPIRED',
      created_at: '2026-01-10T00:00:00Z',
    },
  ];

  try {
    const { data, error } = await localData
      .from('transport_vehicles')
      .select('*')
      .eq('tenant_id', tenantId);

    if (error || !data || data.length === 0) {
      return getLocalStore<Vehicle[]>(`vehicles_${tenantId}`, mockVehicles);
    }
    return data.map((d) => ({
      id: d.id,
      tenant_id: d.tenant_id,
      branch_id: d.branch_id,
      registrationNumber: d.registration_number || d.registrationNumber,
      type: d.type || 'BUS',
      capacity: d.capacity || 30,
      status: d.status || 'ACTIVE',
      gpsDeviceId: d.gps_device_id || d.gpsDeviceId || null,
      complianceStatus: d.compliance_status || d.complianceStatus || 'COMPLIANT',
      created_at: d.created_at || new Date().toISOString(),
    }));
  } catch {
    return getLocalStore<Vehicle[]>(`vehicles_${tenantId}`, mockVehicles);
  }
}

export async function createVehicle(tenantId: string, input: Omit<Vehicle, 'id' | 'tenant_id' | 'created_at'>): Promise<Vehicle> {
  const list = await listTransportVehicles(tenantId);
  const newVeh: Vehicle = {
    id: 'veh_' + Math.random().toString(36).slice(2, 9),
    tenant_id: tenantId,
    ...input,
    created_at: new Date().toISOString(),
  };
  list.unshift(newVeh);
  setLocalStore(`vehicles_${tenantId}`, list);
  return newVeh;
}

export async function updateVehicle(tenantId: string, id: string, patch: Partial<Vehicle>): Promise<Vehicle> {
  const list = await listTransportVehicles(tenantId);
  const idx = list.findIndex((v) => v.id === id);
  if (idx < 0) fail('Vehicle not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`vehicles_${tenantId}`, list);
  return updated;
}

export async function deleteVehicle(tenantId: string, id: string): Promise<boolean> {
  let list = await listTransportVehicles(tenantId);
  list = list.filter((v) => v.id !== id);
  setLocalStore(`vehicles_${tenantId}`, list);
  return true;
}

// Vehicle Sub-entities
export async function listVehicleDocuments(vehicleId: string): Promise<VehicleDocument[]> {
  const mockDocs: VehicleDocument[] = [
    {
      id: 'doc-1',
      tenant_id: 'tenant-1',
      vehicleId,
      type: 'INSURANCE',
      documentNumber: 'INS-2026-9981',
      expiryDate: '2026-11-30',
      issuer: 'Jubilee Insurance',
      notes: 'Comprehensive commercial cover',
      fileUrl: null,
    },
    {
      id: 'doc-2',
      tenant_id: 'tenant-1',
      vehicleId,
      type: 'INSPECTION',
      documentNumber: 'NTSA-INSP-441',
      expiryDate: '2026-08-15',
      issuer: 'NTSA Likoni Station',
      notes: 'Passed braking test',
      fileUrl: null,
    },
  ];
  return getLocalStore<VehicleDocument[]>(`docs_${vehicleId}`, mockDocs);
}

export async function createVehicleDocument(vehicleId: string, input: Omit<VehicleDocument, 'id' | 'vehicleId' | 'tenant_id'>): Promise<VehicleDocument> {
  const list = await listVehicleDocuments(vehicleId);
  const item: VehicleDocument = {
    id: 'doc_' + Math.random().toString(36).slice(2, 9),
    tenant_id: 'tenant-1',
    vehicleId,
    ...input,
  };
  list.unshift(item);
  setLocalStore(`docs_${vehicleId}`, list);
  return item;
}

export async function updateVehicleDocument(vehicleId: string, docId: string, patch: Partial<VehicleDocument>): Promise<VehicleDocument> {
  const list = await listVehicleDocuments(vehicleId);
  const idx = list.findIndex((d) => d.id === docId);
  if (idx < 0) fail('Document not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`docs_${vehicleId}`, list);
  return updated;
}

export async function deleteVehicleDocument(vehicleId: string, docId: string): Promise<boolean> {
  let list = await listVehicleDocuments(vehicleId);
  list = list.filter((d) => d.id !== docId);
  setLocalStore(`docs_${vehicleId}`, list);
  return true;
}

export async function listVehicleMaintenance(vehicleId: string): Promise<VehicleMaintenance[]> {
  const mockMaint: VehicleMaintenance[] = [
    {
      id: 'maint-1',
      tenant_id: 'tenant-1',
      vehicleId,
      type: 'SERVICE',
      title: '5,000 km Routine Service',
      description: 'Oil filter replacement, brake pad check.',
      cost: 14500,
      odometer: 48200,
      serviceDate: '2026-03-10',
      nextDueDate: '2026-09-10',
      nextDueOdometer: 53200,
      serviceProvider: 'Toyota Kenya Workshop',
    },
  ];
  return getLocalStore<VehicleMaintenance[]>(`maint_${vehicleId}`, mockMaint);
}

export async function createVehicleMaintenance(vehicleId: string, input: Omit<VehicleMaintenance, 'id' | 'vehicleId' | 'tenant_id'>): Promise<VehicleMaintenance> {
  const list = await listVehicleMaintenance(vehicleId);
  const item: VehicleMaintenance = {
    id: 'maint_' + Math.random().toString(36).slice(2, 9),
    tenant_id: 'tenant-1',
    vehicleId,
    ...input,
  };
  list.unshift(item);
  setLocalStore(`maint_${vehicleId}`, list);
  return item;
}

export async function updateVehicleMaintenance(vehicleId: string, maintId: string, patch: Partial<VehicleMaintenance>): Promise<VehicleMaintenance> {
  const list = await listVehicleMaintenance(vehicleId);
  const idx = list.findIndex((m) => m.id === maintId);
  if (idx < 0) fail('Maintenance record not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`maint_${vehicleId}`, list);
  return updated;
}

export async function deleteVehicleMaintenance(vehicleId: string, maintId: string): Promise<boolean> {
  let list = await listVehicleMaintenance(vehicleId);
  list = list.filter((m) => m.id !== maintId);
  setLocalStore(`maint_${vehicleId}`, list);
  return true;
}

export async function listVehicleFuel(vehicleId: string): Promise<VehicleFuel[]> {
  const mockFuel: VehicleFuel[] = [
    {
      id: 'fuel-1',
      tenant_id: 'tenant-1',
      vehicleId,
      date: '2026-05-12',
      litres: 120,
      amount: 21600,
      odometer: 49100,
      filledBy: 'John Kamau',
      station: 'Total Energies Muthaiga',
    },
  ];
  return getLocalStore<VehicleFuel[]>(`fuel_${vehicleId}`, mockFuel);
}

export async function createVehicleFuel(vehicleId: string, input: Omit<VehicleFuel, 'id' | 'vehicleId' | 'tenant_id'>): Promise<VehicleFuel> {
  const list = await listVehicleFuel(vehicleId);
  const item: VehicleFuel = {
    id: 'fuel_' + Math.random().toString(36).slice(2, 9),
    tenant_id: 'tenant-1',
    vehicleId,
    ...input,
  };
  list.unshift(item);
  setLocalStore(`fuel_${vehicleId}`, list);
  return item;
}

export async function updateVehicleFuel(vehicleId: string, fuelId: string, patch: Partial<VehicleFuel>): Promise<VehicleFuel> {
  const list = await listVehicleFuel(vehicleId);
  const idx = list.findIndex((f) => f.id === fuelId);
  if (idx < 0) fail('Fuel record not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`fuel_${vehicleId}`, list);
  return updated;
}

export async function deleteVehicleFuel(vehicleId: string, fuelId: string): Promise<boolean> {
  let list = await listVehicleFuel(vehicleId);
  list = list.filter((f) => f.id !== fuelId);
  setLocalStore(`fuel_${vehicleId}`, list);
  return true;
}

// 3. Crew
export async function listTransportCrew(tenantId: string): Promise<TransportCrew[]> {
  const mockCrew: TransportCrew[] = [
    {
      id: 'crew-1',
      tenant_id: tenantId,
      branch_id: null,
      staffId: 'stf-101',
      name: 'Peter Omondi',
      phone: '+254712345678',
      role: 'DRIVER',
      licenceNo: 'DL-998231',
      licenceClass: 'BCE',
      licenceExpiry: '2027-05-20',
      psvBadgeNo: 'PSV-8821',
      psvExpiry: '2026-10-15',
      goodConductExpiry: '2026-12-01',
      status: 'ACTIVE',
    },
    {
      id: 'crew-2',
      tenant_id: tenantId,
      branch_id: null,
      staffId: 'stf-102',
      name: 'Grace Wanjiku',
      phone: '+254722987654',
      role: 'ATTENDANT',
      licenceNo: null,
      licenceClass: null,
      licenceExpiry: null,
      psvBadgeNo: 'PSV-9912',
      psvExpiry: '2027-03-10',
      goodConductExpiry: '2027-01-05',
      status: 'ACTIVE',
    },
  ];
  return getLocalStore<TransportCrew[]>(`crew_${tenantId}`, mockCrew);
}

export async function createTransportCrew(tenantId: string, input: Omit<TransportCrew, 'id' | 'tenant_id'>): Promise<TransportCrew> {
  const list = await listTransportCrew(tenantId);
  const item: TransportCrew = {
    id: 'crew_' + Math.random().toString(36).slice(2, 9),
    tenant_id: tenantId,
    ...input,
  };
  list.unshift(item);
  setLocalStore(`crew_${tenantId}`, list);
  return item;
}

export async function updateTransportCrew(tenantId: string, id: string, patch: Partial<TransportCrew>): Promise<TransportCrew> {
  const list = await listTransportCrew(tenantId);
  const idx = list.findIndex((c) => c.id === id);
  if (idx < 0) fail('Crew member not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`crew_${tenantId}`, list);
  return updated;
}

export async function deleteTransportCrew(tenantId: string, id: string): Promise<boolean> {
  let list = await listTransportCrew(tenantId);
  list = list.filter((c) => c.id !== id);
  setLocalStore(`crew_${tenantId}`, list);
  return true;
}

// 4. Routes, Stops & Schedules
export async function listTransportRoutes(tenantId: string): Promise<Route[]> {
  const mockRoutes: Route[] = [
    {
      id: 'rte-1',
      tenant_id: tenantId,
      branch_id: null,
      name: 'Westlands & Lavington Express',
      code: 'WST-01',
      description: 'Morning and evening trunk route serving Westlands and Lavington.',
      defaultVehicleId: 'veh-1',
      defaultDriverId: 'crew-1',
      defaultAttendantId: 'crew-2',
      is_active: true,
    },
    {
      id: 'rte-2',
      tenant_id: tenantId,
      branch_id: null,
      name: 'Karen & Langata Shuttle',
      code: 'KRN-02',
      description: 'Residential feeder route covering Karen shopping centre.',
      defaultVehicleId: 'veh-2',
      defaultDriverId: null,
      defaultAttendantId: null,
      is_active: true,
    },
  ];

  try {
    const { data, error } = await localData.from('transport_routes').select('*').eq('tenant_id', tenantId);
    if (error || !data || data.length === 0) {
      return getLocalStore<Route[]>(`routes_${tenantId}`, mockRoutes);
    }
    return data.map((d) => ({
      id: d.id,
      tenant_id: d.tenant_id,
      branch_id: d.branch_id,
      name: d.name,
      code: d.code,
      description: d.description,
      defaultVehicleId: d.default_vehicle_id || d.defaultVehicleId || null,
      defaultDriverId: d.default_driver_id || d.defaultDriverId || null,
      defaultAttendantId: d.default_attendant_id || d.defaultAttendantId || null,
      is_active: d.is_active ?? true,
    }));
  } catch {
    return getLocalStore<Route[]>(`routes_${tenantId}`, mockRoutes);
  }
}

export async function createRoute(tenantId: string, input: Omit<Route, 'id' | 'tenant_id'>): Promise<Route> {
  const list = await listTransportRoutes(tenantId);
  const item: Route = {
    id: 'rte_' + Math.random().toString(36).slice(2, 9),
    tenant_id: tenantId,
    ...input,
  };
  list.unshift(item);
  setLocalStore(`routes_${tenantId}`, list);
  return item;
}

export async function updateRoute(tenantId: string, id: string, patch: Partial<Route>): Promise<Route> {
  const list = await listTransportRoutes(tenantId);
  const idx = list.findIndex((r) => r.id === id);
  if (idx < 0) fail('Route not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`routes_${tenantId}`, list);
  return updated;
}

export async function deleteRoute(tenantId: string, id: string): Promise<boolean> {
  let list = await listTransportRoutes(tenantId);
  list = list.filter((r) => r.id !== id);
  setLocalStore(`routes_${tenantId}`, list);
  return true;
}

// Stops
export async function listRouteStops(routeId: string): Promise<RouteStop[]> {
  const mockStops: RouteStop[] = [
    {
      id: 'stop-1',
      tenant_id: 'tenant-1',
      routeId,
      name: 'Sarit Centre Main Gate',
      landmark: 'Opposite Nakumatt Highridge',
      sequenceOrder: 1,
      pickupTime: '06:45',
      dropoffTime: '16:30',
      lat: -1.2618,
      lng: 36.8048,
    },
    {
      id: 'stop-2',
      tenant_id: 'tenant-1',
      routeId,
      name: 'Lavington Mall Shell',
      landmark: 'James Gichuru Road Junction',
      sequenceOrder: 2,
      pickupTime: '07:05',
      dropoffTime: '16:10',
      lat: -1.2833,
      lng: 36.7667,
    },
  ];
  return getLocalStore<RouteStop[]>(`stops_${routeId}`, mockStops);
}

export async function createRouteStop(routeId: string, input: Omit<RouteStop, 'id' | 'routeId' | 'tenant_id'>): Promise<RouteStop> {
  const list = await listRouteStops(routeId);
  const item: RouteStop = {
    id: 'stop_' + Math.random().toString(36).slice(2, 9),
    tenant_id: 'tenant-1',
    routeId,
    ...input,
  };
  list.push(item);
  setLocalStore(`stops_${routeId}`, list);
  return item;
}

export async function updateRouteStop(routeId: string, stopId: string, patch: Partial<RouteStop>): Promise<RouteStop> {
  const list = await listRouteStops(routeId);
  const idx = list.findIndex((s) => s.id === stopId);
  if (idx < 0) fail('Stop not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`stops_${routeId}`, list);
  return updated;
}

export async function deleteRouteStop(routeId: string, stopId: string): Promise<boolean> {
  let list = await listRouteStops(routeId);
  list = list.filter((s) => s.id !== stopId);
  setLocalStore(`stops_${routeId}`, list);
  return true;
}

export async function reorderRouteStops(routeId: string, stopIds: string[]): Promise<RouteStop[]> {
  const list = await listRouteStops(routeId);
  const map = new Map(list.map((s) => [s.id, s]));
  const reordered: RouteStop[] = [];
  stopIds.forEach((id, idx) => {
    const item = map.get(id);
    if (item) {
      item.sequenceOrder = idx + 1;
      reordered.push(item);
      map.delete(id);
    }
  });
  for (const item of map.values()) {
    reordered.push(item);
  }
  setLocalStore(`stops_${routeId}`, reordered);
  return reordered;
}

// Schedules
export async function listRouteSchedules(routeId: string): Promise<RouteSchedule[]> {
  const mockSched: RouteSchedule[] = [
    {
      id: 'sch-1',
      tenant_id: 'tenant-1',
      routeId,
      tripType: 'MORNING',
      departureTime: '06:30',
      days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    },
    {
      id: 'sch-2',
      tenant_id: 'tenant-1',
      routeId,
      tripType: 'AFTERNOON',
      departureTime: '15:45',
      days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    },
  ];
  return getLocalStore<RouteSchedule[]>(`schedules_${routeId}`, mockSched);
}

export async function createRouteSchedule(routeId: string, input: Omit<RouteSchedule, 'id' | 'routeId' | 'tenant_id'>): Promise<RouteSchedule> {
  const list = await listRouteSchedules(routeId);
  const item: RouteSchedule = {
    id: 'sch_' + Math.random().toString(36).slice(2, 9),
    tenant_id: 'tenant-1',
    routeId,
    ...input,
  };
  list.push(item);
  setLocalStore(`schedules_${routeId}`, list);
  return item;
}

export async function updateRouteSchedule(routeId: string, scheduleId: string, patch: Partial<RouteSchedule>): Promise<RouteSchedule> {
  const list = await listRouteSchedules(routeId);
  const idx = list.findIndex((s) => s.id === scheduleId);
  if (idx < 0) fail('Schedule not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`schedules_${routeId}`, list);
  return updated;
}

export async function deleteRouteSchedule(routeId: string, scheduleId: string): Promise<boolean> {
  let list = await listRouteSchedules(routeId);
  list = list.filter((s) => s.id !== scheduleId);
  setLocalStore(`schedules_${routeId}`, list);
  return true;
}

// 5. Enrolments & Student History
export async function listTransportEnrolments(tenantId: string): Promise<TransportEnrolment[]> {
  const mockEnrol: TransportEnrolment[] = [
    {
      id: 'enr-1',
      tenant_id: tenantId,
      studentId: 'stu-101',
      studentName: 'Zuri Kamau',
      routeId: 'rte-1',
      routeName: 'Westlands & Lavington Express',
      stopId: 'stop-1',
      stopName: 'Sarit Centre Main Gate',
      status: 'ACTIVE',
      enrolmentDate: '2026-05-01',
      endDate: null,
      notes: 'Morning & afternoon round trip.',
    },
    {
      id: 'enr-2',
      tenant_id: tenantId,
      studentId: 'stu-102',
      studentName: 'Brian Kiprop',
      routeId: 'rte-1',
      routeName: 'Westlands & Lavington Express',
      stopId: 'stop-2',
      stopName: 'Lavington Mall Shell',
      status: 'ACTIVE',
      enrolmentDate: '2026-05-02',
      endDate: null,
      notes: '',
    },
    {
      id: 'enr-3',
      tenant_id: tenantId,
      studentId: 'stu-103',
      studentName: 'Amina Mohamed',
      routeId: 'rte-2',
      routeName: 'Karen & Langata Shuttle',
      stopId: 'stop-x',
      stopName: 'Karen Hardy',
      status: 'WAITING_LIST',
      enrolmentDate: '2026-05-10',
      endDate: null,
      notes: 'Vehicle currently at full capacity.',
    },
  ];
  return getLocalStore<TransportEnrolment[]>(`enrolments_${tenantId}`, mockEnrol);
}

export async function createTransportEnrolment(tenantId: string, input: Omit<TransportEnrolment, 'id' | 'tenant_id'>): Promise<TransportEnrolment> {
  const list = await listTransportEnrolments(tenantId);
  const item: TransportEnrolment = {
    id: 'enr_' + Math.random().toString(36).slice(2, 9),
    tenant_id: tenantId,
    ...input,
  };
  list.unshift(item);
  setLocalStore(`enrolments_${tenantId}`, list);
  return item;
}

export async function getStudentTransportHistory(studentId: string): Promise<{
  activeEnrolment: TransportEnrolment | null;
  history: TransportEnrolment[];
  authorizedPersons: TransportAuthorizedPerson[];
}> {
  const mockAuth: TransportAuthorizedPerson[] = [
    {
      id: 'auth-1',
      tenant_id: 'tenant-1',
      studentId,
      fullName: 'David Kamau',
      relationship: 'Father',
      idNumber: '28192831',
      phone: '+254722112233',
      isPrimary: true,
    },
    {
      id: 'auth-2',
      tenant_id: 'tenant-1',
      studentId,
      fullName: 'Sarah Kamau',
      relationship: 'Mother',
      idNumber: '29381920',
      phone: '+254733445566',
      isPrimary: false,
    },
  ];
  const enrols = getLocalStore<TransportEnrolment[]>(`enrolments_tenant-1`, []);
  const studentEnrols = enrols.filter((e) => e.studentId === studentId);
  const activeEnrolment = studentEnrols.find((e) => e.status === 'ACTIVE') || studentEnrols[0] || null;

  return {
    activeEnrolment,
    history: studentEnrols,
    authorizedPersons: getLocalStore<TransportAuthorizedPerson[]>(`auth_${studentId}`, mockAuth),
  };
}

// 6. Trips, Dispatch & Safeguarding Execution
export async function listTransportTrips(tenantId: string, filters?: { date?: string; status?: string }): Promise<TransportTrip[]> {
  const today = getTodayIso();
  const mockTrips: TransportTrip[] = [
    {
      id: 'trip-1',
      tenant_id: tenantId,
      branch_id: null,
      routeId: 'rte-1',
      routeName: 'Westlands & Lavington Express',
      vehicleId: 'veh-1',
      vehicleReg: 'KCY 402B',
      driverId: 'crew-1',
      driverName: 'Peter Omondi',
      attendantId: 'crew-2',
      attendantName: 'Grace Wanjiku',
      tripDate: today,
      tripType: 'MORNING',
      status: 'IN_PROGRESS',
      odometerStart: 48200,
      odometerEnd: null,
      passengerCount: 2,
    },
    {
      id: 'trip-2',
      tenant_id: tenantId,
      branch_id: null,
      routeId: 'rte-2',
      routeName: 'Karen & Langata Shuttle',
      vehicleId: 'veh-2',
      vehicleReg: 'KDD 118R',
      driverId: 'crew-1',
      driverName: 'Peter Omondi',
      attendantId: null,
      attendantName: null,
      tripDate: today,
      tripType: 'AFTERNOON',
      status: 'SCHEDULED',
      odometerStart: null,
      odometerEnd: null,
      passengerCount: 1,
    },
  ];

  let list = getLocalStore<TransportTrip[]>(`trips_${tenantId}`, mockTrips);
  if (filters?.date) {
    list = list.filter((t) => t.tripDate === filters.date);
  }
  if (filters?.status && filters.status !== 'ALL') {
    list = list.filter((t) => t.status === filters.status);
  }
  return list;
}

export async function generateTransportTrips(tenantId: string, date: string): Promise<{ generatedCount: number; trips: TransportTrip[] }> {
  const existing = await listTransportTrips(tenantId, { date });
  if (existing.length > 0) {
    return { generatedCount: 0, trips: existing };
  }

  const routes = await listTransportRoutes(tenantId);
  const newTrips: TransportTrip[] = routes.map((r, i) => ({
    id: `trip_${date}_${r.id}_${i}`,
    tenant_id: tenantId,
    branch_id: r.branch_id,
    routeId: r.id,
    routeName: r.name,
    vehicleId: r.defaultVehicleId || 'veh-1',
    vehicleReg: 'KCY 402B',
    driverId: r.defaultDriverId || 'crew-1',
    driverName: 'Peter Omondi',
    attendantId: r.defaultAttendantId || 'crew-2',
    attendantName: 'Grace Wanjiku',
    tripDate: date,
    tripType: i % 2 === 0 ? 'MORNING' : 'AFTERNOON',
    status: 'SCHEDULED',
    odometerStart: null,
    odometerEnd: null,
    passengerCount: 2,
  }));

  const allTrips = [...getLocalStore<TransportTrip[]>(`trips_${tenantId}`, []), ...newTrips];
  setLocalStore(`trips_${tenantId}`, allTrips);
  return { generatedCount: newTrips.length, trips: newTrips };
}

export async function getTransportTrip(tripId: string): Promise<TransportTrip | null> {
  const trips = getLocalStore<TransportTrip[]>(`trips_tenant-1`, []);
  return trips.find((t) => t.id === tripId) || {
    id: tripId,
    tenant_id: 'tenant-1',
    branch_id: null,
    routeId: 'rte-1',
    routeName: 'Westlands & Lavington Express',
    vehicleId: 'veh-1',
    vehicleReg: 'KCY 402B',
    driverId: 'crew-1',
    driverName: 'Peter Omondi',
    attendantId: 'crew-2',
    attendantName: 'Grace Wanjiku',
    tripDate: getTodayIso(),
    tripType: 'MORNING',
    status: 'IN_PROGRESS',
    odometerStart: 48200,
    odometerEnd: null,
    passengerCount: 2,
  };
}

export async function getTripPickupList(tripId: string): Promise<TripPassenger[]> {
  const mockPassengers: TripPassenger[] = [
    {
      id: 'pax-1',
      tenant_id: 'tenant-1',
      tripId,
      studentId: 'stu-101',
      studentName: 'Zuri Kamau',
      admissionNumber: 'ADM-001',
      gradeName: 'Grade 5 East',
      photoUrl: null,
      stopId: 'stop-1',
      stopName: 'Sarit Centre Main Gate',
      stopSequence: 1,
      status: 'BOARDED',
      absentInClass: false,
      authorizedPersonId: 'auth-1',
      receivedByName: 'David Kamau',
      receivedByRelationship: 'Father',
      timeBoarded: '06:48',
      timeAlighted: null,
    },
    {
      id: 'pax-2',
      tenant_id: 'tenant-1',
      tripId,
      studentId: 'stu-102',
      studentName: 'Brian Kiprop',
      admissionNumber: 'ADM-002',
      gradeName: 'Grade 6 West',
      photoUrl: null,
      stopId: 'stop-2',
      stopName: 'Lavington Mall Shell',
      stopSequence: 2,
      status: 'PENDING',
      absentInClass: false,
      authorizedPersonId: null,
      receivedByName: null,
      receivedByRelationship: null,
      timeBoarded: null,
      timeAlighted: null,
    },
  ];
  return getLocalStore<TripPassenger[]>(`pax_${tripId}`, mockPassengers);
}

export async function startTrip(tripId: string, odometerStart?: number): Promise<TransportTrip> {
  const trip = await getTransportTrip(tripId);
  if (!trip) fail('Trip not found');
  trip.status = 'IN_PROGRESS';
  if (odometerStart !== undefined) {
    trip.odometerStart = odometerStart;
  }
  const trips = getLocalStore<TransportTrip[]>(`trips_tenant-1`, []);
  const idx = trips.findIndex((t) => t.id === tripId);
  if (idx >= 0) {
    trips[idx] = trip;
    setLocalStore(`trips_tenant-1`, trips);
  }
  return trip;
}

export async function updateTripPassenger(
  tripId: string,
  studentId: string,
  data: Partial<TripPassenger>
): Promise<TripPassenger> {
  const paxList = await getTripPickupList(tripId);
  const idx = paxList.findIndex((p) => p.studentId === studentId);
  if (idx < 0) fail('Passenger not found on trip');
  const updated = { ...paxList[idx], ...data };
  if (updated.status === 'BOARDED' && !updated.timeBoarded) {
    updated.timeBoarded = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  if ((updated.status === 'ALIGHTED' || updated.status === 'RETURNED_TO_SCHOOL') && !updated.timeAlighted) {
    updated.timeAlighted = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  paxList[idx] = updated;
  setLocalStore(`pax_${tripId}`, paxList);
  return updated;
}

export async function completeTrip(
  tripId: string,
  odometerEnd: number
): Promise<{ success: boolean; trip: TransportTrip; message?: string }> {
  const trip = await getTransportTrip(tripId);
  if (!trip) fail('Trip not found');

  const paxList = await getTripPickupList(tripId);
  const boardedCount = paxList.filter((p) => p.status === 'BOARDED').length;
  const accountedCount = paxList.filter(
    (p) => p.status === 'ALIGHTED' || p.status === 'RETURNED_TO_SCHOOL'
  ).length;

  if (boardedCount > accountedCount) {
    return {
      success: false,
      trip,
      message: `Reconciliation check failed: ${boardedCount} students are still marked as Boarded on the bus. All boarded children must be accounted for (Alighted or Returned to School) before completing the trip.`,
    };
  }

  trip.status = 'COMPLETED';
  trip.odometerEnd = odometerEnd;
  const trips = getLocalStore<TransportTrip[]>(`trips_tenant-1`, []);
  const idx = trips.findIndex((t) => t.id === tripId);
  if (idx >= 0) {
    trips[idx] = trip;
    setLocalStore(`trips_tenant-1`, trips);
  }

  return { success: true, trip };
}

// 7. Driver / Attendant View
export async function getDriverMyTrips(tenantId: string): Promise<TransportTrip[]> {
  const today = getTodayIso();
  return listTransportTrips(tenantId, { date: today });
}

// 8. Change Requests
export async function listTransportChangeRequests(tenantId: string): Promise<TransportChangeRequest[]> {
  const mockReqs: TransportChangeRequest[] = [
    {
      id: 'cr-1',
      tenant_id: tenantId,
      studentId: 'stu-101',
      studentName: 'Zuri Kamau',
      requestedById: 'parent-1',
      requestedByName: 'David Kamau (Parent)',
      type: 'STOP_CHANGE',
      currentDetails: 'Sarit Centre Main Gate',
      requestedDetails: 'Westgate Mall Entrance',
      reason: 'Relocated residence closer to Westgate.',
      status: 'PENDING',
      reviewedById: null,
      reviewedAt: null,
      created_at: new Date().toISOString(),
    },
  ];
  return getLocalStore<TransportChangeRequest[]>(`change_requests_${tenantId}`, mockReqs);
}

export async function createTransportChangeRequest(
  tenantId: string,
  input: Omit<TransportChangeRequest, 'id' | 'tenant_id' | 'status' | 'reviewedById' | 'reviewedAt' | 'created_at'>
): Promise<TransportChangeRequest> {
  const list = await listTransportChangeRequests(tenantId);
  const item: TransportChangeRequest = {
    id: 'cr_' + Math.random().toString(36).slice(2, 9),
    tenant_id: tenantId,
    ...input,
    status: 'PENDING',
    reviewedById: null,
    reviewedAt: null,
    created_at: new Date().toISOString(),
  };
  list.unshift(item);
  setLocalStore(`change_requests_${tenantId}`, list);
  return item;
}

export async function approveChangeRequest(tenantId: string, id: string): Promise<TransportChangeRequest> {
  const list = await listTransportChangeRequests(tenantId);
  const idx = list.findIndex((c) => c.id === id);
  if (idx < 0) fail('Change request not found');
  list[idx].status = 'APPROVED';
  list[idx].reviewedAt = new Date().toISOString();
  setLocalStore(`change_requests_${tenantId}`, list);
  return list[idx];
}

export async function rejectChangeRequest(tenantId: string, id: string): Promise<TransportChangeRequest> {
  const list = await listTransportChangeRequests(tenantId);
  const idx = list.findIndex((c) => c.id === id);
  if (idx < 0) fail('Change request not found');
  list[idx].status = 'REJECTED';
  list[idx].reviewedAt = new Date().toISOString();
  setLocalStore(`change_requests_${tenantId}`, list);
  return list[idx];
}

// 9. Incidents
export async function listTransportIncidents(tenantId: string): Promise<TransportIncident[]> {
  const mockIncidents: TransportIncident[] = [
    {
      id: 'inc-1',
      tenant_id: tenantId,
      branch_id: null,
      tripId: 'trip-1',
      vehicleId: 'veh-1',
      reportedById: 'crew-1',
      reportedByName: 'Peter Omondi (Driver)',
      severity: 'MEDIUM',
      type: 'DELAY',
      description: 'Heavy traffic congestion along Waiyaki Way caused 20-minute delay.',
      status: 'RESOLVED',
      resolutionNotes: 'Notified parents via SMS broadcast.',
      created_at: new Date().toISOString(),
    },
  ];
  return getLocalStore<TransportIncident[]>(`incidents_${tenantId}`, mockIncidents);
}

export async function createTransportIncident(
  tenantId: string,
  input: Omit<TransportIncident, 'id' | 'tenant_id' | 'status' | 'resolutionNotes' | 'created_at'>
): Promise<TransportIncident> {
  const list = await listTransportIncidents(tenantId);
  const item: TransportIncident = {
    id: 'inc_' + Math.random().toString(36).slice(2, 9),
    tenant_id: tenantId,
    ...input,
    status: 'OPEN',
    resolutionNotes: null,
    created_at: new Date().toISOString(),
  };
  list.unshift(item);
  setLocalStore(`incidents_${tenantId}`, list);
  return item;
}

export async function updateTransportIncident(
  tenantId: string,
  id: string,
  patch: Partial<TransportIncident>
): Promise<TransportIncident> {
  const list = await listTransportIncidents(tenantId);
  const idx = list.findIndex((i) => i.id === id);
  if (idx < 0) fail('Incident not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`incidents_${tenantId}`, list);
  return updated;
}

// 10. Parent Portal & Reports
export async function getParentChildTransport(studentId: string): Promise<{
  enrolment: TransportEnrolment | null;
  tripStatus: string;
  authorizedPersons: TransportAuthorizedPerson[];
}> {
  const history = await getStudentTransportHistory(studentId);
  return {
    enrolment: history.activeEnrolment,
    tripStatus: 'Boarded at Sarit Centre (06:48 AM)',
    authorizedPersons: history.authorizedPersons,
  };
}

export async function getTransportReports(tenantId: string): Promise<TransportReportData> {
  const vehicles = await listTransportVehicles(tenantId);
  const enrolments = await listTransportEnrolments(tenantId);
  const trips = await listTransportTrips(tenantId);
  const incidents = await listTransportIncidents(tenantId);

  const activeEnrolmentsCount = enrolments.filter((e) => e.status === 'ACTIVE').length;
  const waitingListCount = enrolments.filter((e) => e.status === 'WAITING_LIST').length;
  const totalVehicles = vehicles.length;
  const compliantVehicles = vehicles.filter((v) => v.complianceStatus === 'COMPLIANT').length;
  const totalTripsToday = trips.length;
  const completedTripsToday = trips.filter((t) => t.status === 'COMPLETED').length;

  return {
    tenant_id: tenantId,
    activeEnrolmentsCount,
    waitingListCount,
    totalVehicles,
    compliantVehicles,
    totalTripsToday,
    completedTripsToday,
    routeOccupancy: [
      { routeName: 'Westlands & Lavington Express', assignedCount: 28, capacity: 52, percentage: 54 },
      { routeName: 'Karen & Langata Shuttle', assignedCount: 14, capacity: 28, percentage: 50 },
    ],
    punctualityAudit: [
      { tripId: 'trip-1', routeName: 'Westlands & Lavington Express', date: getTodayIso(), status: 'IN_PROGRESS', punctuality: 'On Time' },
    ],
    expiringDocuments: vehicles
      .filter((v) => v.complianceStatus !== 'COMPLIANT')
      .map((v) => ({ vehicleReg: v.registrationNumber, docType: 'Insurance Cover', expiryDate: '2026-06-15' })),
    totalFuelCostKes: 43200,
    totalMaintenanceCostKes: 29000,
    openIncidentsCount: incidents.filter((i) => i.status === 'OPEN').length,
  };
}
