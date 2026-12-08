import { isSupabaseMock, supabase } from '@/lib/supabase';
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
  VehicleComplianceStatus,
} from '@/types/types';

function fail(message: string): never {
  throw new Error(message);
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

const STORAGE_PREFIX = 'darasa_transport_';

function getLocalStore<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : defaultValue;
  } catch {
    return defaultValue;
  }
}

function hasLocalStore(key: string): boolean {
  try {
    return localStorage.getItem(STORAGE_PREFIX + key) !== null;
  } catch {
    return false;
  }
}

function setLocalStore<T>(key: string, value: T): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

const DEFAULT_TENANT_ID = '10000001-0000-4000-8000-000000000001';
const DEMO_STUDENT_1_ID = '70000001-0000-4000-8000-000000000001'; // Zuri Kamau
const DEMO_STUDENT_2_ID = '70000001-0000-4000-8000-000000000002'; // Liam Mwangi
const DEMO_STUDENT_3_ID = '70000001-0000-4000-8000-000000000003'; // Nadia Hassan
const DEMO_BRANCH_1_ID = '20000001-0000-4000-8000-000000000001';
const DEMO_BRANCH_2_ID = '20000001-0000-4000-8000-000000000002';

function computeComplianceFromDocs(docs: VehicleDocument[]): VehicleComplianceStatus {
  if (docs.length === 0) return 'COMPLIANT';
  const today = getTodayIso();
  const soonDate = new Date();
  soonDate.setDate(soonDate.getDate() + 30);
  const soonIso = soonDate.toISOString().slice(0, 10);

  let hasExpiring = false;
  for (const doc of docs) {
    if (!doc.expiryDate) continue;
    if (doc.expiryDate < today) {
      return 'EXPIRED';
    }
    if (doc.expiryDate <= soonIso) {
      hasExpiring = true;
    }
  }
  return hasExpiring ? 'EXPIRING_SOON' : 'COMPLIANT';
}

export function getDocumentStatus(expiryDate: string): 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' {
  const today = getTodayIso();
  if (expiryDate < today) return 'EXPIRED';
  const soonDate = new Date();
  soonDate.setDate(soonDate.getDate() + 30);
  if (expiryDate <= soonDate.toISOString().slice(0, 10)) return 'EXPIRING_SOON';
  return 'VALID';
}

// Track known tenant IDs in localStorage so single-arg functions (getTransportTrip, getStudentTransportHistory) can locate the active tenant
function registerTenantId(tenantId: string) {
  const known = getLocalStore<string[]>('known_tenants', [DEFAULT_TENANT_ID]);
  if (!known.includes(tenantId)) {
    setLocalStore('known_tenants', [tenantId, ...known]);
  }
  setLocalStore('active_tenant', tenantId);
}

function getActiveTenantId(override?: string): string {
  if (override) return override;
  return getLocalStore<string>('active_tenant', DEFAULT_TENANT_ID);
}

// 1. Settings
export async function getTransportSettings(tenantId: string): Promise<TransportSettings> {
  registerTenantId(tenantId);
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

  if (!isSupabaseMock) {
    try {
      const { data, error } = await supabase
        .from('transport_settings')
        .select('*')
        .eq('tenant_id', tenantId)
        .maybeSingle();

      if (!error && data) {
        const mapped: TransportSettings = {
          tenant_id: data.tenant_id,
          isEnabled: data.is_enabled ?? true,
          defaultSeatBuffer: data.default_seat_buffer ?? 2,
          lateTripThresholdMinutes: data.late_trip_threshold_minutes ?? 15,
          complianceEnforcementPolicy: data.compliance_enforcement_policy ?? 'BLOCK_TRIP',
          notifyParentsOnBoarding: data.notify_parents_on_boarding ?? true,
          notifyParentsOnAlighting: data.notify_parents_on_alighting ?? true,
          requireAlightingConfirmation: data.require_alighting_confirmation ?? true,
          updated_at: data.updated_at || new Date().toISOString(),
        };
        setLocalStore(`settings_${tenantId}`, mapped);
        return mapped;
      }
    } catch {
      // fallback to local store
    }
  }

  return getLocalStore<TransportSettings>(`settings_${tenantId}`, defaultSt);
}

export async function updateTransportSettings(
  tenantId: string,
  patch: Partial<TransportSettings>
): Promise<TransportSettings> {
  registerTenantId(tenantId);
  const current = await getTransportSettings(tenantId);
  const updated: TransportSettings = {
    ...current,
    ...patch,
    tenant_id: tenantId,
    updated_at: new Date().toISOString(),
  };

  setLocalStore(`settings_${tenantId}`, updated);

  if (!isSupabaseMock) {
    try {
      await supabase.from('transport_settings').upsert({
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
    } catch {
      // ignore if remote table not pushed yet
    }
  }

  return updated;
}

// 2. Vehicles & Fleet
function seedMockVehicles(tenantId: string): Vehicle[] {
  return [
    {
      id: 'veh-1',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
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
      branch_id: DEMO_BRANCH_2_ID,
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
      branch_id: DEMO_BRANCH_1_ID,
      registrationNumber: 'KBC 881P',
      type: 'VAN',
      capacity: 14,
      status: 'UNDER_MAINTENANCE',
      gpsDeviceId: null,
      complianceStatus: 'EXPIRED',
      created_at: '2026-01-10T00:00:00Z',
    },
  ];
}

export async function listTransportVehicles(tenantId: string): Promise<Vehicle[]> {
  registerTenantId(tenantId);
  if (!isSupabaseMock) {
    try {
      const { data, error } = await supabase
        .from('transport_vehicles')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false });

      if (!error && data && data.length > 0) {
        const mapped = data.map((d) => ({
          id: d.id,
          tenant_id: d.tenant_id,
          branch_id: d.branch_id,
          registrationNumber: d.registration_number,
          type: d.type || 'BUS',
          capacity: d.capacity || 30,
          status: d.status || 'ACTIVE',
          gpsDeviceId: d.gps_device_id || null,
          complianceStatus: d.compliance_status || 'COMPLIANT',
          created_at: d.created_at || new Date().toISOString(),
        })) as Vehicle[];
        setLocalStore(`vehicles_${tenantId}`, mapped);
        return mapped;
      }
    } catch {
      // fallback to local
    }
  }

  if (!hasLocalStore(`vehicles_${tenantId}`)) {
    const seeded = seedMockVehicles(tenantId);
    setLocalStore(`vehicles_${tenantId}`, seeded);
    return seeded;
  }
  return getLocalStore<Vehicle[]>(`vehicles_${tenantId}`, []);
}

export async function createVehicle(
  tenantId: string,
  input: Omit<Vehicle, 'id' | 'tenant_id' | 'created_at'>
): Promise<Vehicle> {
  const list = await listTransportVehicles(tenantId);
  const duplicate = list.find(
    (v) => v.registrationNumber.trim().toUpperCase() === input.registrationNumber.trim().toUpperCase()
  );
  if (duplicate) {
    fail(`Vehicle ${input.registrationNumber} is already registered.`);
  }
  const newVeh: Vehicle = {
    id: makeId('veh'),
    tenant_id: tenantId,
    ...input,
    registrationNumber: input.registrationNumber.trim().toUpperCase(),
    created_at: new Date().toISOString(),
  };
  list.unshift(newVeh);
  setLocalStore(`vehicles_${tenantId}`, list);

  if (!isSupabaseMock) {
    try {
      await supabase.from('transport_vehicles').insert({
        tenant_id: tenantId,
        branch_id: newVeh.branch_id,
        registration_number: newVeh.registrationNumber,
        type: newVeh.type,
        capacity: newVeh.capacity,
        status: newVeh.status,
        gps_device_id: newVeh.gpsDeviceId,
        compliance_status: newVeh.complianceStatus,
      });
    } catch {
      // local state already updated
    }
  }
  return newVeh;
}

export async function updateVehicle(
  tenantId: string,
  id: string,
  patch: Partial<Vehicle>
): Promise<Vehicle> {
  const list = await listTransportVehicles(tenantId);
  const idx = list.findIndex((v) => v.id === id);
  if (idx < 0) fail('Vehicle not found');
  const updated: Vehicle = {
    ...list[idx],
    ...patch,
    registrationNumber: patch.registrationNumber
      ? patch.registrationNumber.trim().toUpperCase()
      : list[idx].registrationNumber,
  };
  list[idx] = updated;
  setLocalStore(`vehicles_${tenantId}`, list);

  if (!isSupabaseMock) {
    try {
      await supabase
        .from('transport_vehicles')
        .update({
          branch_id: updated.branch_id,
          registration_number: updated.registrationNumber,
          type: updated.type,
          capacity: updated.capacity,
          status: updated.status,
          gps_device_id: updated.gpsDeviceId,
          compliance_status: updated.complianceStatus,
        })
        .eq('id', id)
        .eq('tenant_id', tenantId);
    } catch {}
  }
  return updated;
}

export async function deleteVehicle(tenantId: string, id: string): Promise<boolean> {
  const routes = await listTransportRoutes(tenantId);
  if (routes.some((r) => r.defaultVehicleId === id)) {
    fail('Cannot remove a vehicle assigned as the default vehicle on an active route.');
  }
  let list = await listTransportVehicles(tenantId);
  list = list.filter((v) => v.id !== id);
  setLocalStore(`vehicles_${tenantId}`, list);
  if (!isSupabaseMock) {
    try {
      await supabase.from('transport_vehicles').delete().eq('id', id).eq('tenant_id', tenantId);
    } catch {}
  }
  return true;
}

async function syncVehicleCompliance(tenantId: string, vehicleId: string, docs: VehicleDocument[]) {
  const nextStatus = computeComplianceFromDocs(docs);
  const vehicles = await listTransportVehicles(tenantId);
  const target = vehicles.find((v) => v.id === vehicleId);
  if (target && target.complianceStatus !== nextStatus) {
    await updateVehicle(tenantId, vehicleId, { complianceStatus: nextStatus });
  }
}

// Vehicle Sub-entities
function seedMockVehicleDocuments(tenantId: string, vehicleId: string): VehicleDocument[] {
  const today = new Date();
  const addDays = (days: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  };
  if (vehicleId === 'veh-2') {
    return [
      {
        id: 'doc-v2-1',
        tenant_id: tenantId,
        vehicleId,
        type: 'INSURANCE',
        documentNumber: 'INS-2026-4410',
        expiryDate: addDays(14),
        issuer: 'APA Insurance',
        notes: 'Renewal quote requested.',
        fileUrl: null,
      },
      {
        id: 'doc-v2-2',
        tenant_id: tenantId,
        vehicleId,
        type: 'INSPECTION',
        documentNumber: 'NTSA-INSP-812',
        expiryDate: addDays(180),
        issuer: 'NTSA Industrial Area',
        notes: 'Annual roadworthiness certificate.',
        fileUrl: null,
      },
    ];
  }
  if (vehicleId === 'veh-3') {
    return [
      {
        id: 'doc-v3-1',
        tenant_id: tenantId,
        vehicleId,
        type: 'INSPECTION',
        documentNumber: 'NTSA-INSP-109',
        expiryDate: addDays(-12),
        issuer: 'NTSA Likoni Station',
        notes: 'Expired during workshop suspension repair.',
        fileUrl: null,
      },
    ];
  }
  return [
    {
      id: `doc-${vehicleId}-1`,
      tenant_id: tenantId,
      vehicleId,
      type: 'INSURANCE',
      documentNumber: 'INS-2026-9981',
      expiryDate: addDays(210),
      issuer: 'Jubilee Insurance',
      notes: 'Comprehensive PSV institutional cover',
      fileUrl: null,
    },
    {
      id: `doc-${vehicleId}-2`,
      tenant_id: tenantId,
      vehicleId,
      type: 'INSPECTION',
      documentNumber: 'NTSA-INSP-441',
      expiryDate: addDays(145),
      issuer: 'NTSA Likoni Station',
      notes: 'Passed braking & emissions check',
      fileUrl: null,
    },
    {
      id: `doc-${vehicleId}-3`,
      tenant_id: tenantId,
      vehicleId,
      type: 'SPEED_GOVERNOR',
      documentNumber: 'SGV-80KPH-302',
      expiryDate: addDays(190),
      issuer: 'Kenya Bureau of Standards',
      notes: '80 km/h limiter calibrated',
      fileUrl: null,
    },
  ];
}

export async function listVehicleDocuments(
  vehicleId: string,
  tenantId = getActiveTenantId()
): Promise<VehicleDocument[]> {
  const key = `docs_${tenantId}_${vehicleId}`;
  if (!hasLocalStore(key)) {
    const seeded = seedMockVehicleDocuments(tenantId, vehicleId);
    setLocalStore(key, seeded);
    return seeded;
  }
  return getLocalStore<VehicleDocument[]>(key, []);
}

export async function createVehicleDocument(
  vehicleId: string,
  input: Omit<VehicleDocument, 'id' | 'vehicleId' | 'tenant_id'>,
  tenantId = getActiveTenantId()
): Promise<VehicleDocument> {
  const list = await listVehicleDocuments(vehicleId, tenantId);
  const item: VehicleDocument = {
    id: makeId('doc'),
    tenant_id: tenantId,
    vehicleId,
    ...input,
  };
  list.unshift(item);
  setLocalStore(`docs_${tenantId}_${vehicleId}`, list);
  await syncVehicleCompliance(tenantId, vehicleId, list);
  return item;
}

export async function updateVehicleDocument(
  vehicleId: string,
  docId: string,
  patch: Partial<VehicleDocument>,
  tenantId = getActiveTenantId()
): Promise<VehicleDocument> {
  const list = await listVehicleDocuments(vehicleId, tenantId);
  const idx = list.findIndex((d) => d.id === docId);
  if (idx < 0) fail('Document not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`docs_${tenantId}_${vehicleId}`, list);
  await syncVehicleCompliance(tenantId, vehicleId, list);
  return updated;
}

export async function deleteVehicleDocument(
  vehicleId: string,
  docId: string,
  tenantId = getActiveTenantId()
): Promise<boolean> {
  let list = await listVehicleDocuments(vehicleId, tenantId);
  list = list.filter((d) => d.id !== docId);
  setLocalStore(`docs_${tenantId}_${vehicleId}`, list);
  await syncVehicleCompliance(tenantId, vehicleId, list);
  return true;
}

function seedMockVehicleMaintenance(tenantId: string, vehicleId: string): VehicleMaintenance[] {
  if (vehicleId === 'veh-3') {
    return [
      {
        id: 'maint-v3-1',
        tenant_id: tenantId,
        vehicleId,
        type: 'REPAIR',
        title: 'Rear leaf spring & shock absorber overhaul',
        description: 'Replaced worn rear suspension bushings and brake shoes.',
        cost: 28500,
        odometer: 94120,
        serviceDate: '2026-11-28',
        nextDueDate: '2027-03-01',
        nextDueOdometer: 99120,
        serviceProvider: 'CMC Motors Nairobi',
      },
    ];
  }
  return [
    {
      id: `maint-${vehicleId}-1`,
      tenant_id: tenantId,
      vehicleId,
      type: 'SERVICE',
      title: '5,000 km Routine Service',
      description: 'Oil filter replacement, brake pad check, and safety inspection.',
      cost: 14500,
      odometer: 48200,
      serviceDate: '2026-11-10',
      nextDueDate: '2027-02-10',
      nextDueOdometer: 53200,
      serviceProvider: 'Toyota Kenya Workshop',
    },
  ];
}

export async function listVehicleMaintenance(
  vehicleId: string,
  tenantId = getActiveTenantId()
): Promise<VehicleMaintenance[]> {
  const key = `maint_${tenantId}_${vehicleId}`;
  if (!hasLocalStore(key)) {
    const seeded = seedMockVehicleMaintenance(tenantId, vehicleId);
    setLocalStore(key, seeded);
    return seeded;
  }
  return getLocalStore<VehicleMaintenance[]>(key, []);
}

export async function createVehicleMaintenance(
  vehicleId: string,
  input: Omit<VehicleMaintenance, 'id' | 'vehicleId' | 'tenant_id'>,
  tenantId = getActiveTenantId()
): Promise<VehicleMaintenance> {
  const list = await listVehicleMaintenance(vehicleId, tenantId);
  const item: VehicleMaintenance = {
    id: makeId('maint'),
    tenant_id: tenantId,
    vehicleId,
    ...input,
  };
  list.unshift(item);
  setLocalStore(`maint_${tenantId}_${vehicleId}`, list);
  return item;
}

export async function updateVehicleMaintenance(
  vehicleId: string,
  maintId: string,
  patch: Partial<VehicleMaintenance>,
  tenantId = getActiveTenantId()
): Promise<VehicleMaintenance> {
  const list = await listVehicleMaintenance(vehicleId, tenantId);
  const idx = list.findIndex((m) => m.id === maintId);
  if (idx < 0) fail('Maintenance record not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`maint_${tenantId}_${vehicleId}`, list);
  return updated;
}

export async function deleteVehicleMaintenance(
  vehicleId: string,
  maintId: string,
  tenantId = getActiveTenantId()
): Promise<boolean> {
  let list = await listVehicleMaintenance(vehicleId, tenantId);
  list = list.filter((m) => m.id !== maintId);
  setLocalStore(`maint_${tenantId}_${vehicleId}`, list);
  return true;
}

function seedMockVehicleFuel(tenantId: string, vehicleId: string): VehicleFuel[] {
  return [
    {
      id: `fuel-${vehicleId}-1`,
      tenant_id: tenantId,
      vehicleId,
      date: getTodayIso(),
      litres: vehicleId === 'veh-1' ? 120 : 65,
      amount: vehicleId === 'veh-1' ? 21600 : 11700,
      odometer: vehicleId === 'veh-1' ? 49100 : 31400,
      filledBy: 'Peter Omondi',
      station: 'Total Energies Karen',
    },
  ];
}

export async function listVehicleFuel(
  vehicleId: string,
  tenantId = getActiveTenantId()
): Promise<VehicleFuel[]> {
  const key = `fuel_${tenantId}_${vehicleId}`;
  if (!hasLocalStore(key)) {
    const seeded = seedMockVehicleFuel(tenantId, vehicleId);
    setLocalStore(key, seeded);
    return seeded;
  }
  return getLocalStore<VehicleFuel[]>(key, []);
}

export async function createVehicleFuel(
  vehicleId: string,
  input: Omit<VehicleFuel, 'id' | 'vehicleId' | 'tenant_id'>,
  tenantId = getActiveTenantId()
): Promise<VehicleFuel> {
  const list = await listVehicleFuel(vehicleId, tenantId);
  const item: VehicleFuel = {
    id: makeId('fuel'),
    tenant_id: tenantId,
    vehicleId,
    ...input,
  };
  list.unshift(item);
  setLocalStore(`fuel_${tenantId}_${vehicleId}`, list);
  return item;
}

export async function updateVehicleFuel(
  vehicleId: string,
  fuelId: string,
  patch: Partial<VehicleFuel>,
  tenantId = getActiveTenantId()
): Promise<VehicleFuel> {
  const list = await listVehicleFuel(vehicleId, tenantId);
  const idx = list.findIndex((f) => f.id === fuelId);
  if (idx < 0) fail('Fuel record not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`fuel_${tenantId}_${vehicleId}`, list);
  return updated;
}

export async function deleteVehicleFuel(
  vehicleId: string,
  fuelId: string,
  tenantId = getActiveTenantId()
): Promise<boolean> {
  let list = await listVehicleFuel(vehicleId, tenantId);
  list = list.filter((f) => f.id !== fuelId);
  setLocalStore(`fuel_${tenantId}_${vehicleId}`, list);
  return true;
}

// 3. Crew
function seedMockCrew(tenantId: string): TransportCrew[] {
  return [
    {
      id: 'crew-1',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
      staffId: null,
      name: 'Peter Omondi',
      phone: '+254712345678',
      role: 'DRIVER',
      licenceNo: 'DL-998231',
      licenceClass: 'BCE',
      licenceExpiry: '2027-05-20',
      psvBadgeNo: 'PSV-8821',
      psvExpiry: '2027-03-15',
      goodConductExpiry: '2027-06-01',
      status: 'ACTIVE',
    },
    {
      id: 'crew-2',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
      staffId: null,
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
    {
      id: 'crew-3',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_2_ID,
      staffId: null,
      name: 'Joseph Njoroge',
      phone: '+254733881122',
      role: 'DRIVER',
      licenceNo: 'DL-774120',
      licenceClass: 'BCE',
      licenceExpiry: '2027-08-14',
      psvBadgeNo: 'PSV-6620',
      psvExpiry: '2027-02-28',
      goodConductExpiry: '2027-04-12',
      status: 'ACTIVE',
    },
  ];
}

export async function listTransportCrew(tenantId: string): Promise<TransportCrew[]> {
  registerTenantId(tenantId);
  if (!hasLocalStore(`crew_${tenantId}`)) {
    const seeded = seedMockCrew(tenantId);
    setLocalStore(`crew_${tenantId}`, seeded);
    return seeded;
  }
  return getLocalStore<TransportCrew[]>(`crew_${tenantId}`, []);
}

export async function createTransportCrew(
  tenantId: string,
  input: Omit<TransportCrew, 'id' | 'tenant_id'>
): Promise<TransportCrew> {
  const list = await listTransportCrew(tenantId);
  const item: TransportCrew = {
    id: makeId('crew'),
    tenant_id: tenantId,
    ...input,
  };
  list.unshift(item);
  setLocalStore(`crew_${tenantId}`, list);
  return item;
}

export async function updateTransportCrew(
  tenantId: string,
  id: string,
  patch: Partial<TransportCrew>
): Promise<TransportCrew> {
  const list = await listTransportCrew(tenantId);
  const idx = list.findIndex((c) => c.id === id);
  if (idx < 0) fail('Crew member not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`crew_${tenantId}`, list);
  return updated;
}

export async function upsertStaffTransportCrew(
  tenantId: string,
  input: Omit<TransportCrew, 'id' | 'tenant_id'> & { staffId: string }
): Promise<TransportCrew> {
  const list = await listTransportCrew(tenantId);
  const existingIdx = list.findIndex(
    (c) => c.staffId === input.staffId && c.role === input.role
  );
  if (existingIdx >= 0) {
    const updated: TransportCrew = { ...list[existingIdx], ...input };
    list[existingIdx] = updated;
    setLocalStore(`crew_${tenantId}`, list);
    return updated;
  }
  return createTransportCrew(tenantId, input);
}

export async function deleteTransportCrew(tenantId: string, id: string): Promise<boolean> {
  const routes = await listTransportRoutes(tenantId);
  if (routes.some((r) => r.defaultDriverId === id || r.defaultAttendantId === id)) {
    fail('Reassign routes using this crew member before removing them.');
  }
  let list = await listTransportCrew(tenantId);
  list = list.filter((c) => c.id !== id);
  setLocalStore(`crew_${tenantId}`, list);
  return true;
}

// 4. Routes, Stops & Schedules
function seedMockRoutes(tenantId: string): Route[] {
  return [
    {
      id: 'rte-1',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
      name: 'Westlands & Lavington Express',
      code: 'WST-01',
      description: 'Morning and evening trunk route serving Westlands, Lavington, and Kilimani.',
      defaultVehicleId: 'veh-1',
      defaultDriverId: 'crew-1',
      defaultAttendantId: 'crew-2',
      is_active: true,
    },
    {
      id: 'rte-2',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_2_ID,
      name: 'Karen & Langata Shuttle',
      code: 'KRN-02',
      description: 'Residential feeder route covering Karen Shopping Centre and Hardy.',
      defaultVehicleId: 'veh-2',
      defaultDriverId: 'crew-3',
      defaultAttendantId: 'crew-2',
      is_active: true,
    },
  ];
}

export async function listTransportRoutes(tenantId: string): Promise<Route[]> {
  registerTenantId(tenantId);
  if (!isSupabaseMock) {
    try {
      const { data, error } = await supabase
        .from('transport_routes')
        .select('*')
        .eq('tenant_id', tenantId);
      if (!error && data && data.length > 0) {
        const mapped = data.map((d) => ({
          id: d.id,
          tenant_id: d.tenant_id,
          branch_id: d.branch_id,
          name: d.name,
          code: d.code,
          description: d.description,
          defaultVehicleId: d.default_vehicle_id || null,
          defaultDriverId: d.default_driver_id || null,
          defaultAttendantId: d.default_attendant_id || null,
          is_active: d.is_active ?? true,
        })) as Route[];
        setLocalStore(`routes_${tenantId}`, mapped);
        return mapped;
      }
    } catch {}
  }

  if (!hasLocalStore(`routes_${tenantId}`)) {
    const seeded = seedMockRoutes(tenantId);
    setLocalStore(`routes_${tenantId}`, seeded);
    return seeded;
  }
  return getLocalStore<Route[]>(`routes_${tenantId}`, []);
}

export async function createRoute(
  tenantId: string,
  input: Omit<Route, 'id' | 'tenant_id'>
): Promise<Route> {
  const list = await listTransportRoutes(tenantId);
  if (list.some((r) => r.code.trim().toUpperCase() === input.code.trim().toUpperCase())) {
    fail(`Route code ${input.code} already exists.`);
  }
  const item: Route = {
    id: makeId('rte'),
    tenant_id: tenantId,
    ...input,
    code: input.code.trim().toUpperCase(),
  };
  list.unshift(item);
  setLocalStore(`routes_${tenantId}`, list);
  return item;
}

export async function updateRoute(
  tenantId: string,
  id: string,
  patch: Partial<Route>
): Promise<Route> {
  const list = await listTransportRoutes(tenantId);
  const idx = list.findIndex((r) => r.id === id);
  if (idx < 0) fail('Route not found');
  const updated = {
    ...list[idx],
    ...patch,
    code: patch.code ? patch.code.trim().toUpperCase() : list[idx].code,
  };
  list[idx] = updated;
  setLocalStore(`routes_${tenantId}`, list);
  return updated;
}

export async function deleteRoute(tenantId: string, id: string): Promise<boolean> {
  const enrolments = await listTransportEnrolments(tenantId);
  if (enrolments.some((e) => e.routeId === id && e.status === 'ACTIVE')) {
    fail('End or transfer active student enrolments on this route before deleting it.');
  }
  let list = await listTransportRoutes(tenantId);
  list = list.filter((r) => r.id !== id);
  setLocalStore(`routes_${tenantId}`, list);
  return true;
}

// Stops
function seedMockStops(tenantId: string, routeId: string): RouteStop[] {
  if (routeId === 'rte-2') {
    return [
      {
        id: 'stop-201',
        tenant_id: tenantId,
        routeId,
        name: 'Karen Shopping Centre',
        landmark: 'Waterfront Mall Roundabout',
        sequenceOrder: 1,
        pickupTime: '06:35',
        dropoffTime: '16:20',
        lat: -1.3189,
        lng: 36.7117,
      },
      {
        id: 'stop-202',
        tenant_id: tenantId,
        routeId,
        name: 'Karen Hardy',
        landmark: 'Hardy Post Junction',
        sequenceOrder: 2,
        pickupTime: '06:55',
        dropoffTime: '16:00',
        lat: -1.3396,
        lng: 36.7351,
      },
    ];
  }
  return [
    {
      id: 'stop-1',
      tenant_id: tenantId,
      routeId,
      name: 'Sarit Centre Main Gate',
      landmark: 'Karuna Road Drop-off Bay',
      sequenceOrder: 1,
      pickupTime: '06:45',
      dropoffTime: '16:30',
      lat: -1.2618,
      lng: 36.8048,
    },
    {
      id: 'stop-2',
      tenant_id: tenantId,
      routeId,
      name: 'Lavington Mall Shell',
      landmark: 'James Gichuru Road Junction',
      sequenceOrder: 2,
      pickupTime: '07:05',
      dropoffTime: '16:10',
      lat: -1.2833,
      lng: 36.7667,
    },
    {
      id: 'stop-3',
      tenant_id: tenantId,
      routeId,
      name: 'Junction Mall Stage',
      landmark: 'Ngong Road Footbridge',
      sequenceOrder: 3,
      pickupTime: '07:20',
      dropoffTime: '15:55',
      lat: -1.2988,
      lng: 36.7623,
    },
  ];
}

export async function listRouteStops(
  routeId: string,
  tenantId = getActiveTenantId()
): Promise<RouteStop[]> {
  const key = `stops_${tenantId}_${routeId}`;
  if (!hasLocalStore(key)) {
    const seeded = seedMockStops(tenantId, routeId);
    setLocalStore(key, seeded);
    return seeded;
  }
  const stops = getLocalStore<RouteStop[]>(key, []);
  return [...stops].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
}

export async function createRouteStop(
  routeId: string,
  input: Omit<RouteStop, 'id' | 'routeId' | 'tenant_id'>,
  tenantId = getActiveTenantId()
): Promise<RouteStop> {
  const list = await listRouteStops(routeId, tenantId);
  const item: RouteStop = {
    id: makeId('stop'),
    tenant_id: tenantId,
    routeId,
    ...input,
    sequenceOrder: input.sequenceOrder || list.length + 1,
  };
  list.push(item);
  setLocalStore(`stops_${tenantId}_${routeId}`, list);
  return item;
}

export async function updateRouteStop(
  routeId: string,
  stopId: string,
  patch: Partial<RouteStop>,
  tenantId = getActiveTenantId()
): Promise<RouteStop> {
  const list = await listRouteStops(routeId, tenantId);
  const idx = list.findIndex((s) => s.id === stopId);
  if (idx < 0) fail('Stop not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`stops_${tenantId}_${routeId}`, list);
  return updated;
}

export async function deleteRouteStop(
  routeId: string,
  stopId: string,
  tenantId = getActiveTenantId()
): Promise<boolean> {
  let list = await listRouteStops(routeId, tenantId);
  list = list
    .filter((s) => s.id !== stopId)
    .map((s, idx) => ({ ...s, sequenceOrder: idx + 1 }));
  setLocalStore(`stops_${tenantId}_${routeId}`, list);
  return true;
}

export async function reorderRouteStops(
  routeId: string,
  stopIds: string[],
  tenantId = getActiveTenantId()
): Promise<RouteStop[]> {
  const list = await listRouteStops(routeId, tenantId);
  const map = new Map(list.map((s) => [s.id, s]));
  const reordered: RouteStop[] = [];
  stopIds.forEach((id, idx) => {
    const item = map.get(id);
    if (item) {
      reordered.push({ ...item, sequenceOrder: idx + 1 });
      map.delete(id);
    }
  });
  for (const item of map.values()) {
    reordered.push({ ...item, sequenceOrder: reordered.length + 1 });
  }
  setLocalStore(`stops_${tenantId}_${routeId}`, reordered);
  return reordered;
}

// Schedules
function seedMockSchedules(tenantId: string, routeId: string): RouteSchedule[] {
  return [
    {
      id: `sch-${routeId}-1`,
      tenant_id: tenantId,
      routeId,
      tripType: 'MORNING',
      departureTime: '06:30',
      days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    },
    {
      id: `sch-${routeId}-2`,
      tenant_id: tenantId,
      routeId,
      tripType: 'AFTERNOON',
      departureTime: '15:45',
      days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    },
  ];
}

export async function listRouteSchedules(
  routeId: string,
  tenantId = getActiveTenantId()
): Promise<RouteSchedule[]> {
  const key = `schedules_${tenantId}_${routeId}`;
  if (!hasLocalStore(key)) {
    const seeded = seedMockSchedules(tenantId, routeId);
    setLocalStore(key, seeded);
    return seeded;
  }
  return getLocalStore<RouteSchedule[]>(key, []);
}

export async function createRouteSchedule(
  routeId: string,
  input: Omit<RouteSchedule, 'id' | 'routeId' | 'tenant_id'>,
  tenantId = getActiveTenantId()
): Promise<RouteSchedule> {
  const list = await listRouteSchedules(routeId, tenantId);
  const item: RouteSchedule = {
    id: makeId('sch'),
    tenant_id: tenantId,
    routeId,
    ...input,
  };
  list.push(item);
  setLocalStore(`schedules_${tenantId}_${routeId}`, list);
  return item;
}

export async function updateRouteSchedule(
  routeId: string,
  scheduleId: string,
  patch: Partial<RouteSchedule>,
  tenantId = getActiveTenantId()
): Promise<RouteSchedule> {
  const list = await listRouteSchedules(routeId, tenantId);
  const idx = list.findIndex((s) => s.id === scheduleId);
  if (idx < 0) fail('Schedule not found');
  const updated = { ...list[idx], ...patch };
  list[idx] = updated;
  setLocalStore(`schedules_${tenantId}_${routeId}`, list);
  return updated;
}

export async function deleteRouteSchedule(
  routeId: string,
  scheduleId: string,
  tenantId = getActiveTenantId()
): Promise<boolean> {
  let list = await listRouteSchedules(routeId, tenantId);
  list = list.filter((s) => s.id !== scheduleId);
  setLocalStore(`schedules_${tenantId}_${routeId}`, list);
  return true;
}

// 5. Enrolments & Student History & Authorized Persons
function seedMockEnrolments(tenantId: string): TransportEnrolment[] {
  return [
    {
      id: 'enr-1',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
      studentId: DEMO_STUDENT_1_ID,
      studentName: 'Zuri Kamau',
      admissionNumber: 'DEMO-2026-001',
      routeId: 'rte-1',
      routeName: 'Westlands & Lavington Express',
      stopId: 'stop-1',
      stopName: 'Sarit Centre Main Gate',
      status: 'ACTIVE',
      enrolmentDate: '2026-09-01',
      endDate: null,
      notes: 'Morning & afternoon round trip.',
    },
    {
      id: 'enr-2',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
      studentId: DEMO_STUDENT_2_ID,
      studentName: 'Liam Mwangi',
      admissionNumber: 'DEMO-2026-002',
      routeId: 'rte-1',
      routeName: 'Westlands & Lavington Express',
      stopId: 'stop-2',
      stopName: 'Lavington Mall Shell',
      status: 'ACTIVE',
      enrolmentDate: '2026-09-02',
      endDate: null,
      notes: 'Requires parent handover at Lavington Shell.',
    },
    {
      id: 'enr-3',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_2_ID,
      studentId: DEMO_STUDENT_3_ID,
      studentName: 'Nadia Hassan',
      admissionNumber: 'DEMO-2026-003',
      routeId: 'rte-2',
      routeName: 'Karen & Langata Shuttle',
      stopId: 'stop-201',
      stopName: 'Karen Shopping Centre',
      status: 'ACTIVE',
      enrolmentDate: '2026-09-05',
      endDate: null,
      notes: 'Afternoon shuttle only on Fridays.',
    },
  ];
}

export async function listTransportEnrolments(tenantId: string): Promise<TransportEnrolment[]> {
  registerTenantId(tenantId);
  if (!hasLocalStore(`enrolments_${tenantId}`)) {
    const seeded = seedMockEnrolments(tenantId);
    setLocalStore(`enrolments_${tenantId}`, seeded);
    return seeded;
  }
  return getLocalStore<TransportEnrolment[]>(`enrolments_${tenantId}`, []);
}

export async function createTransportEnrolment(
  tenantId: string,
  input: Omit<TransportEnrolment, 'id' | 'tenant_id'>
): Promise<TransportEnrolment> {
  const list = await listTransportEnrolments(tenantId);
  if (input.status === 'ACTIVE') {
    const existingActive = list.find(
      (e) => e.studentId === input.studentId && e.status === 'ACTIVE'
    );
    if (existingActive) {
      fail(`${existingActive.studentName || 'This student'} already has an active transport enrolment on ${existingActive.routeName}.`);
    }
  }

  // Enforce capacity check against vehicle + seat buffer
  const [routes, vehicles, settings] = await Promise.all([
    listTransportRoutes(tenantId),
    listTransportVehicles(tenantId),
    getTransportSettings(tenantId),
  ]);
  const route = routes.find((r) => r.id === input.routeId);
  const vehicle = vehicles.find((v) => v.id === route?.defaultVehicleId);
  const maxSeats = (vehicle?.capacity ?? 30) + (settings.defaultSeatBuffer ?? 0);
  const activeOnRoute = list.filter((e) => e.routeId === input.routeId && e.status === 'ACTIVE').length;

  const computedStatus =
    input.status === 'ACTIVE' && activeOnRoute >= maxSeats ? 'WAITING_LIST' : input.status;

  const item: TransportEnrolment = {
    id: makeId('enr'),
    tenant_id: tenantId,
    ...input,
    status: computedStatus,
  };
  list.unshift(item);
  setLocalStore(`enrolments_${tenantId}`, list);
  return item;
}

export async function updateTransportEnrolment(
  tenantId: string,
  id: string,
  patch: Partial<TransportEnrolment>
): Promise<TransportEnrolment> {
  const list = await listTransportEnrolments(tenantId);
  const idx = list.findIndex((e) => e.id === id);
  if (idx < 0) fail('Enrolment record not found');
  const updated: TransportEnrolment = {
    ...list[idx],
    ...patch,
    endDate: patch.status === 'ENDED' && !patch.endDate ? getTodayIso() : patch.endDate ?? list[idx].endDate,
  };
  list[idx] = updated;
  setLocalStore(`enrolments_${tenantId}`, list);
  return updated;
}

export async function deleteTransportEnrolment(tenantId: string, id: string): Promise<boolean> {
  let list = await listTransportEnrolments(tenantId);
  list = list.filter((e) => e.id !== id);
  setLocalStore(`enrolments_${tenantId}`, list);
  return true;
}

// Authorized pickup persons
function seedMockAuthorizedPersons(tenantId: string, studentId: string): TransportAuthorizedPerson[] {
  if (studentId === DEMO_STUDENT_2_ID) {
    return [
      {
        id: `auth-${studentId}-1`,
        tenant_id: tenantId,
        studentId,
        fullName: 'Grace Mwangi',
        relationship: 'Mother',
        idNumber: '26410982',
        phone: '+254712340118',
        isPrimary: true,
      },
      {
        id: `auth-${studentId}-2`,
        tenant_id: tenantId,
        studentId,
        fullName: 'Joseph Mwangi',
        relationship: 'Uncle',
        idNumber: '24901822',
        phone: '+254720554433',
        isPrimary: false,
      },
    ];
  }
  if (studentId === DEMO_STUDENT_3_ID) {
    return [
      {
        id: `auth-${studentId}-1`,
        tenant_id: tenantId,
        studentId,
        fullName: 'Fatuma Hassan',
        relationship: 'Guardian',
        idNumber: '27553019',
        phone: '+254733502910',
        isPrimary: true,
      },
    ];
  }
  return [
    {
      id: `auth-${studentId}-1`,
      tenant_id: tenantId,
      studentId,
      fullName: 'David Kamau',
      relationship: 'Father',
      idNumber: '28192831',
      phone: '+254722112233',
      isPrimary: true,
    },
    {
      id: `auth-${studentId}-2`,
      tenant_id: tenantId,
      studentId,
      fullName: 'Sarah Kamau',
      relationship: 'Mother',
      idNumber: '29381920',
      phone: '+254733445566',
      isPrimary: false,
    },
  ];
}

export async function listAuthorizedPersons(
  studentId: string,
  tenantId = getActiveTenantId()
): Promise<TransportAuthorizedPerson[]> {
  const key = `auth_${tenantId}_${studentId}`;
  if (!hasLocalStore(key)) {
    const seeded = seedMockAuthorizedPersons(tenantId, studentId);
    setLocalStore(key, seeded);
    return seeded;
  }
  return getLocalStore<TransportAuthorizedPerson[]>(key, []);
}

export async function createAuthorizedPerson(
  studentId: string,
  input: Omit<TransportAuthorizedPerson, 'id' | 'tenant_id' | 'studentId'>,
  tenantId = getActiveTenantId()
): Promise<TransportAuthorizedPerson> {
  const list = await listAuthorizedPersons(studentId, tenantId);
  if (input.isPrimary) {
    list.forEach((p) => {
      p.isPrimary = false;
    });
  }
  const person: TransportAuthorizedPerson = {
    id: makeId('auth'),
    tenant_id: tenantId,
    studentId,
    ...input,
  };
  list.unshift(person);
  setLocalStore(`auth_${tenantId}_${studentId}`, list);
  return person;
}

export async function deleteAuthorizedPerson(
  studentId: string,
  personId: string,
  tenantId = getActiveTenantId()
): Promise<boolean> {
  let list = await listAuthorizedPersons(studentId, tenantId);
  list = list.filter((p) => p.id !== personId);
  setLocalStore(`auth_${tenantId}_${studentId}`, list);
  return true;
}

export async function getStudentTransportHistory(
  studentId: string,
  tenantId = getActiveTenantId()
): Promise<{
  activeEnrolment: TransportEnrolment | null;
  history: TransportEnrolment[];
  authorizedPersons: TransportAuthorizedPerson[];
}> {
  const [enrols, authorizedPersons] = await Promise.all([
    listTransportEnrolments(tenantId),
    listAuthorizedPersons(studentId, tenantId),
  ]);
  const studentEnrols = enrols.filter((e) => e.studentId === studentId);
  const activeEnrolment =
    studentEnrols.find((e) => e.status === 'ACTIVE') ||
    studentEnrols.find((e) => e.status === 'WAITING_LIST') ||
    null;

  return {
    activeEnrolment,
    history: studentEnrols,
    authorizedPersons,
  };
}

// 6. Trips, Dispatch & Safeguarding Execution
function seedMockTrips(tenantId: string): TransportTrip[] {
  const today = getTodayIso();
  return [
    {
      id: 'trip-1',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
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
      branch_id: DEMO_BRANCH_1_ID,
      routeId: 'rte-1',
      routeName: 'Westlands & Lavington Express',
      vehicleId: 'veh-1',
      vehicleReg: 'KCY 402B',
      driverId: 'crew-1',
      driverName: 'Peter Omondi',
      attendantId: 'crew-2',
      attendantName: 'Grace Wanjiku',
      tripDate: today,
      tripType: 'AFTERNOON',
      status: 'SCHEDULED',
      odometerStart: null,
      odometerEnd: null,
      passengerCount: 2,
    },
    {
      id: 'trip-3',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_2_ID,
      routeId: 'rte-2',
      routeName: 'Karen & Langata Shuttle',
      vehicleId: 'veh-2',
      vehicleReg: 'KDD 118R',
      driverId: 'crew-3',
      driverName: 'Joseph Njoroge',
      attendantId: 'crew-2',
      attendantName: 'Grace Wanjiku',
      tripDate: today,
      tripType: 'AFTERNOON',
      status: 'SCHEDULED',
      odometerStart: null,
      odometerEnd: null,
      passengerCount: 1,
    },
  ];
}

export async function listTransportTrips(
  tenantId: string,
  filters?: { date?: string; status?: string }
): Promise<TransportTrip[]> {
  registerTenantId(tenantId);
  if (!hasLocalStore(`trips_${tenantId}`)) {
    const seeded = seedMockTrips(tenantId);
    setLocalStore(`trips_${tenantId}`, seeded);
  }
  let list = getLocalStore<TransportTrip[]>(`trips_${tenantId}`, []);
  if (filters?.date) {
    list = list.filter((t) => t.tripDate === filters.date);
  }
  if (filters?.status && filters.status !== 'ALL') {
    list = list.filter((t) => t.status === filters.status);
  }
  return list;
}

export async function createTransportTrip(
  tenantId: string,
  input: Omit<TransportTrip, 'id' | 'tenant_id' | 'passengerCount'>
): Promise<TransportTrip> {
  const [enrolments, stops] = await Promise.all([
    listTransportEnrolments(tenantId),
    listRouteStops(input.routeId, tenantId),
  ]);
  const activeEnrolments = enrolments.filter(
    (e) => e.routeId === input.routeId && e.status === 'ACTIVE'
  );
  const stopSeqMap = new Map(stops.map((s) => [s.id, s.sequenceOrder]));

  const newTrip: TransportTrip = {
    id: makeId('trip'),
    tenant_id: tenantId,
    ...input,
    passengerCount: activeEnrolments.length,
  };

  const passengers: TripPassenger[] = activeEnrolments
    .map((enr, index) => ({
      id: makeId('pax'),
      tenant_id: tenantId,
      tripId: newTrip.id,
      studentId: enr.studentId,
      studentName: enr.studentName || 'Enrolled Student',
      admissionNumber: enr.admissionNumber || `ADM-${index + 1}`,
      gradeName: 'Standard',
      photoUrl: null,
      stopId: enr.stopId,
      stopName: enr.stopName || 'Assigned Stop',
      stopSequence: stopSeqMap.get(enr.stopId) ?? index + 1,
      status: 'PENDING' as const,
      absentInClass: false,
      authorizedPersonId: null,
      receivedByName: null,
      receivedByRelationship: null,
      timeBoarded: null,
      timeAlighted: null,
    }))
    .sort((a, b) => a.stopSequence - b.stopSequence);

  const allTrips = await listTransportTrips(tenantId);
  allTrips.unshift(newTrip);
  setLocalStore(`trips_${tenantId}`, allTrips);
  setLocalStore(`pax_${tenantId}_${newTrip.id}`, passengers);
  return newTrip;
}

export async function generateTransportTrips(
  tenantId: string,
  date: string
): Promise<{ generatedCount: number; trips: TransportTrip[] }> {
  const [existing, routes, vehicles, crew, enrolments] = await Promise.all([
    listTransportTrips(tenantId, { date }),
    listTransportRoutes(tenantId),
    listTransportVehicles(tenantId),
    listTransportCrew(tenantId),
    listTransportEnrolments(tenantId),
  ]);

  const activeRoutes = routes.filter((r) => r.is_active);
  const createdTrips: TransportTrip[] = [];

  for (const route of activeRoutes) {
    const schedules = await listRouteSchedules(route.id, tenantId);
    const tripTypes: Array<'MORNING' | 'AFTERNOON'> =
      schedules.length > 0
        ? Array.from(
            new Set(
              schedules.flatMap((s) =>
                s.tripType === 'BOTH' ? (['MORNING', 'AFTERNOON'] as const) : [s.tripType]
              )
            )
          )
        : ['MORNING', 'AFTERNOON'];

    const vehicle = vehicles.find((v) => v.id === route.defaultVehicleId) || vehicles[0];
    const driver =
      crew.find((c) => c.id === route.defaultDriverId || c.staffId === route.defaultDriverId) ||
      crew.find((c) => c.role === 'DRIVER');
    const attendant =
      crew.find((c) => c.id === route.defaultAttendantId || c.staffId === route.defaultAttendantId) ||
      null;
    const routeEnrols = enrolments.filter((e) => e.routeId === route.id && e.status === 'ACTIVE');

    for (const tripType of tripTypes) {
      const alreadyExists = existing.some(
        (t) => t.routeId === route.id && t.tripDate === date && t.tripType === tripType
      );
      if (alreadyExists) continue;

      const created = await createTransportTrip(tenantId, {
        branch_id: route.branch_id,
        routeId: route.id,
        routeName: route.name,
        vehicleId: vehicle?.id || 'veh-1',
        vehicleReg: vehicle?.registrationNumber || 'Unassigned',
        driverId: driver?.id || 'crew-1',
        driverName: driver?.name || 'Unassigned',
        attendantId: attendant?.id || null,
        attendantName: attendant?.name || null,
        tripDate: date,
        tripType,
        status: 'SCHEDULED',
        odometerStart: null,
        odometerEnd: null,
      });
      created.passengerCount = routeEnrols.length;
      createdTrips.push(created);
    }
  }

  const allForDate = await listTransportTrips(tenantId, { date });
  return { generatedCount: createdTrips.length, trips: allForDate };
}

export async function getTransportTrip(
  tripId: string,
  tenantId = getActiveTenantId()
): Promise<TransportTrip | null> {
  const trips = await listTransportTrips(tenantId);
  return trips.find((t) => t.id === tripId) || null;
}

function seedMockPickupList(tenantId: string, trip: TransportTrip): TripPassenger[] {
  if (trip.routeId === 'rte-2') {
    return [
      {
        id: `pax-${trip.id}-1`,
        tenant_id: tenantId,
        tripId: trip.id,
        studentId: DEMO_STUDENT_3_ID,
        studentName: 'Nadia Hassan',
        admissionNumber: 'DEMO-2026-003',
        gradeName: 'Grade 6 Cedar',
        photoUrl: null,
        stopId: 'stop-201',
        stopName: 'Karen Shopping Centre',
        stopSequence: 1,
        status: trip.tripType === 'AFTERNOON' ? 'BOARDED' : 'PENDING',
        absentInClass: false,
        authorizedPersonId: null,
        receivedByName: null,
        receivedByRelationship: null,
        timeBoarded: trip.tripType === 'AFTERNOON' ? '15:45' : null,
        timeAlighted: null,
      },
    ];
  }
  return [
    {
      id: `pax-${trip.id}-1`,
      tenant_id: tenantId,
      tripId: trip.id,
      studentId: DEMO_STUDENT_1_ID,
      studentName: 'Zuri Kamau',
      admissionNumber: 'DEMO-2026-001',
      gradeName: 'Year 10 Acacia',
      photoUrl: null,
      stopId: 'stop-1',
      stopName: 'Sarit Centre Main Gate',
      stopSequence: 1,
      status: 'BOARDED',
      absentInClass: false,
      authorizedPersonId: null,
      receivedByName: null,
      receivedByRelationship: null,
      timeBoarded: trip.tripType === 'MORNING' ? '06:48' : '15:45',
      timeAlighted: null,
    },
    {
      id: `pax-${trip.id}-2`,
      tenant_id: tenantId,
      tripId: trip.id,
      studentId: DEMO_STUDENT_2_ID,
      studentName: 'Liam Mwangi',
      admissionNumber: 'DEMO-2026-002',
      gradeName: 'Year 10 Acacia',
      photoUrl: null,
      stopId: 'stop-2',
      stopName: 'Lavington Mall Shell',
      stopSequence: 2,
      status: trip.tripType === 'AFTERNOON' ? 'BOARDED' : 'PENDING',
      absentInClass: false,
      authorizedPersonId: null,
      receivedByName: null,
      receivedByRelationship: null,
      timeBoarded: trip.tripType === 'AFTERNOON' ? '15:46' : null,
      timeAlighted: null,
    },
  ];
}

export async function getTripPickupList(
  tripId: string,
  tenantId = getActiveTenantId()
): Promise<TripPassenger[]> {
  const key = `pax_${tenantId}_${tripId}`;
  if (!hasLocalStore(key)) {
    const trip = await getTransportTrip(tripId, tenantId);
    if (trip) {
      // Build from active enrolments if not seeded
      const enrols = await listTransportEnrolments(tenantId);
      const stops = await listRouteStops(trip.routeId, tenantId);
      const stopMap = new Map(stops.map((s) => [s.id, s]));
      const activeEnrols = enrols.filter((e) => e.routeId === trip.routeId && e.status === 'ACTIVE');
      if (trip.id === 'trip-1' || trip.id === 'trip-2' || trip.id === 'trip-3') {
        const seeded = seedMockPickupList(tenantId, trip);
        setLocalStore(key, seeded);
        return seeded;
      }
      const generated: TripPassenger[] = activeEnrols
        .map((e, idx) => ({
          id: makeId('pax'),
          tenant_id: tenantId,
          tripId: trip.id,
          studentId: e.studentId,
          studentName: e.studentName || 'Student',
          admissionNumber: e.admissionNumber || `ADM-${idx + 1}`,
          gradeName: 'Standard',
          photoUrl: null,
          stopId: e.stopId,
          stopName: e.stopName || stopMap.get(e.stopId)?.name || 'Assigned Stop',
          stopSequence: stopMap.get(e.stopId)?.sequenceOrder ?? idx + 1,
          status: 'PENDING' as const,
          absentInClass: false,
          authorizedPersonId: null,
          receivedByName: null,
          receivedByRelationship: null,
          timeBoarded: null,
          timeAlighted: null,
        }))
        .sort((a, b) => a.stopSequence - b.stopSequence);
      setLocalStore(key, generated);
      return generated;
    }
    return [];
  }
  return getLocalStore<TripPassenger[]>(key, []);
}

export async function startTrip(
  tripId: string,
  odometerStart?: number,
  tenantId = getActiveTenantId()
): Promise<TransportTrip> {
  const [trips, settings, vehicles, crew] = await Promise.all([
    listTransportTrips(tenantId),
    getTransportSettings(tenantId),
    listTransportVehicles(tenantId),
    listTransportCrew(tenantId),
  ]);
  const idx = trips.findIndex((t) => t.id === tripId);
  if (idx < 0) fail('Trip not found');
  const trip = { ...trips[idx] };

  const vehicle = vehicles.find((v) => v.id === trip.vehicleId);
  const driver = crew.find((c) => c.id === trip.driverId || c.staffId === trip.driverId);

  if (settings.complianceEnforcementPolicy === 'BLOCK_TRIP') {
    if (vehicle?.complianceStatus === 'EXPIRED') {
      fail(
        `Dispatch blocked: Vehicle ${vehicle.registrationNumber} has expired NTSA/insurance compliance documents.`
      );
    }
    if (vehicle?.status !== 'ACTIVE') {
      fail(
        `Dispatch blocked: Vehicle ${vehicle?.registrationNumber ?? ''} is currently ${vehicle?.status.replace('_', ' ').toLowerCase()}.`
      );
    }
    if (driver && driver.status !== 'ACTIVE') {
      fail(`Dispatch blocked: Driver ${driver.name} is currently ${driver.status.toLowerCase()}.`);
    }
  }

  trip.status = 'IN_PROGRESS';
  if (odometerStart !== undefined && !Number.isNaN(odometerStart)) {
    trip.odometerStart = odometerStart;
  }
  trips[idx] = trip;
  setLocalStore(`trips_${tenantId}`, trips);
  return trip;
}

export async function cancelTrip(
  tripId: string,
  tenantId = getActiveTenantId()
): Promise<TransportTrip> {
  const trips = await listTransportTrips(tenantId);
  const idx = trips.findIndex((t) => t.id === tripId);
  if (idx < 0) fail('Trip not found');
  trips[idx] = { ...trips[idx], status: 'CANCELLED' };
  setLocalStore(`trips_${tenantId}`, trips);
  return trips[idx];
}

export async function updateTripPassenger(
  tripId: string,
  studentId: string,
  data: Partial<TripPassenger>,
  tenantId = getActiveTenantId()
): Promise<TripPassenger> {
  const paxList = await getTripPickupList(tripId, tenantId);
  const idx = paxList.findIndex((p) => p.studentId === studentId);
  if (idx < 0) fail('Passenger not found on trip');
  const updated: TripPassenger = { ...paxList[idx], ...data };
  const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (updated.status === 'BOARDED' && !updated.timeBoarded) {
    updated.timeBoarded = nowTime;
  }
  if (
    (updated.status === 'ALIGHTED' || updated.status === 'RETURNED_TO_SCHOOL') &&
    !updated.timeAlighted
  ) {
    updated.timeAlighted = nowTime;
  }
  paxList[idx] = updated;
  setLocalStore(`pax_${tenantId}_${tripId}`, paxList);
  return updated;
}

export async function markAllBoardedAlightedAtSchool(
  tripId: string,
  tenantId = getActiveTenantId()
): Promise<TripPassenger[]> {
  const paxList = await getTripPickupList(tripId, tenantId);
  const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const updated = paxList.map((p) =>
    p.status === 'BOARDED'
      ? {
          ...p,
          status: 'ALIGHTED' as const,
          receivedByName: 'School Gate Duty Staff',
          receivedByRelationship: 'School Reception',
          timeAlighted: p.timeAlighted || nowTime,
        }
      : p
  );
  setLocalStore(`pax_${tenantId}_${tripId}`, updated);
  return updated;
}

export async function completeTrip(
  tripId: string,
  odometerEnd: number,
  tenantId = getActiveTenantId()
): Promise<{ success: boolean; trip: TransportTrip; message?: string }> {
  const trips = await listTransportTrips(tenantId);
  const idx = trips.findIndex((t) => t.id === tripId);
  if (idx < 0) fail('Trip not found');
  const trip = { ...trips[idx] };

  if (trip.odometerStart !== null && odometerEnd < trip.odometerStart) {
    return {
      success: false,
      trip,
      message: `End odometer (${odometerEnd.toLocaleString()} km) cannot be less than start odometer (${trip.odometerStart.toLocaleString()} km).`,
    };
  }

  const paxList = await getTripPickupList(tripId, tenantId);
  const stillOnBus = paxList.filter(
    (p) => p.status === 'BOARDED' || p.status === 'NOT_COLLECTED'
  );

  if (stillOnBus.length > 0) {
    return {
      success: false,
      trip,
      message: `Reconciliation check failed: ${stillOnBus.length} student(s) (${stillOnBus.map((s) => s.studentName).join(', ')}) are still on the bus. Every boarded or uncollected child must be Alighted or Returned to School before completing the trip.`,
    };
  }

  trip.status = 'COMPLETED';
  trip.odometerEnd = odometerEnd;
  trips[idx] = trip;
  setLocalStore(`trips_${tenantId}`, trips);

  return { success: true, trip };
}

// 7. Driver / Attendant View
export async function getDriverMyTrips(
  tenantId: string,
  date = getTodayIso(),
  driverId?: string
): Promise<TransportTrip[]> {
  const trips = await listTransportTrips(tenantId, { date });
  if (driverId && driverId !== 'ALL') {
    const crewList = await listTransportCrew(tenantId);
    const matchingIds = new Set<string>([
      driverId,
      ...crewList.filter((c) => c.staffId === driverId).map((c) => c.id),
    ]);
    return trips.filter(
      (t) =>
        matchingIds.has(t.driverId) || (t.attendantId ? matchingIds.has(t.attendantId) : false)
    );
  }
  return trips;
}

// 8. Change Requests
function seedMockChangeRequests(tenantId: string): TransportChangeRequest[] {
  return [
    {
      id: 'cr-1',
      tenant_id: tenantId,
      studentId: DEMO_STUDENT_1_ID,
      studentName: 'Zuri Kamau',
      requestedById: 'parent-1',
      requestedByName: 'David Kamau (Parent)',
      type: 'STOP_CHANGE',
      currentDetails: 'Sarit Centre Main Gate',
      requestedDetails: 'Lavington Mall Shell',
      targetRouteId: 'rte-1',
      targetStopId: 'stop-2',
      reason: 'Relocated residence closer to Lavington Mall.',
      status: 'PENDING',
      reviewedById: null,
      reviewedAt: null,
      created_at: new Date().toISOString(),
    },
  ];
}

export async function listTransportChangeRequests(
  tenantId: string
): Promise<TransportChangeRequest[]> {
  registerTenantId(tenantId);
  if (!hasLocalStore(`change_requests_${tenantId}`)) {
    const seeded = seedMockChangeRequests(tenantId);
    setLocalStore(`change_requests_${tenantId}`, seeded);
    return seeded;
  }
  return getLocalStore<TransportChangeRequest[]>(`change_requests_${tenantId}`, []);
}

export async function createTransportChangeRequest(
  tenantId: string,
  input: Omit<
    TransportChangeRequest,
    'id' | 'tenant_id' | 'status' | 'reviewedById' | 'reviewedAt' | 'created_at'
  >
): Promise<TransportChangeRequest> {
  const list = await listTransportChangeRequests(tenantId);
  const item: TransportChangeRequest = {
    id: makeId('cr'),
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

export async function approveChangeRequest(
  tenantId: string,
  id: string,
  reviewerId = 'admin'
): Promise<TransportChangeRequest> {
  const list = await listTransportChangeRequests(tenantId);
  const idx = list.findIndex((c) => c.id === id);
  if (idx < 0) fail('Change request not found');
  const req = { ...list[idx] };
  req.status = 'APPROVED';
  req.reviewedById = reviewerId;
  req.reviewedAt = new Date().toISOString();
  list[idx] = req;
  setLocalStore(`change_requests_${tenantId}`, list);

  // Apply the approved change to the student's enrolment
  const enrolments = await listTransportEnrolments(tenantId);
  const activeEnrol = enrolments.find(
    (e) => e.studentId === req.studentId && e.status === 'ACTIVE'
  );
  if (req.type === 'CANCELLATION' && activeEnrol) {
    await updateTransportEnrolment(tenantId, activeEnrol.id, {
      status: 'ENDED',
      endDate: getTodayIso(),
      notes: `Cancelled via approved request: ${req.reason}`,
    });
  } else if ((req.type === 'STOP_CHANGE' || req.type === 'ROUTE_CHANGE') && activeEnrol) {
    const routes = await listTransportRoutes(tenantId);
    const nextRouteId = req.targetRouteId || activeEnrol.routeId;
    const nextRoute = routes.find((r) => r.id === nextRouteId);
    const stops = await listRouteStops(nextRouteId, tenantId);
    const nextStop =
      stops.find((s) => s.id === req.targetStopId) ||
      stops.find((s) => s.name.toLowerCase() === req.requestedDetails.toLowerCase()) ||
      stops[0];
    await updateTransportEnrolment(tenantId, activeEnrol.id, {
      routeId: nextRouteId,
      routeName: nextRoute?.name || activeEnrol.routeName,
      stopId: nextStop?.id || activeEnrol.stopId,
      stopName: nextStop?.name || req.requestedDetails,
    });
  } else if (req.type === 'NEW_ENROLMENT' && !activeEnrol && req.targetRouteId) {
    const routes = await listTransportRoutes(tenantId);
    const nextRoute = routes.find((r) => r.id === req.targetRouteId);
    const stops = await listRouteStops(req.targetRouteId, tenantId);
    const nextStop = stops.find((s) => s.id === req.targetStopId) || stops[0];
    if (nextRoute && nextStop) {
      await createTransportEnrolment(tenantId, {
        studentId: req.studentId,
        studentName: req.studentName,
        routeId: nextRoute.id,
        routeName: nextRoute.name,
        stopId: nextStop.id,
        stopName: nextStop.name,
        status: 'ACTIVE',
        enrolmentDate: getTodayIso(),
        endDate: null,
        notes: req.reason,
      });
    }
  }

  return req;
}

export async function rejectChangeRequest(
  tenantId: string,
  id: string,
  reviewerId = 'admin'
): Promise<TransportChangeRequest> {
  const list = await listTransportChangeRequests(tenantId);
  const idx = list.findIndex((c) => c.id === id);
  if (idx < 0) fail('Change request not found');
  list[idx] = {
    ...list[idx],
    status: 'REJECTED',
    reviewedById: reviewerId,
    reviewedAt: new Date().toISOString(),
  };
  setLocalStore(`change_requests_${tenantId}`, list);
  return list[idx];
}

// 9. Incidents
function seedMockIncidents(tenantId: string): TransportIncident[] {
  return [
    {
      id: 'inc-1',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
      tripId: 'trip-1',
      vehicleId: 'veh-1',
      reportedById: 'crew-1',
      reportedByName: 'Peter Omondi (Driver)',
      severity: 'MEDIUM',
      type: 'DELAY',
      description: 'Heavy traffic congestion along Waiyaki Way caused 20-minute delay.',
      status: 'RESOLVED',
      resolutionNotes: 'Notified parents via Bulk SMS broadcast.',
      created_at: new Date().toISOString(),
    },
  ];
}

export async function listTransportIncidents(tenantId: string): Promise<TransportIncident[]> {
  registerTenantId(tenantId);
  if (!hasLocalStore(`incidents_${tenantId}`)) {
    const seeded = seedMockIncidents(tenantId);
    setLocalStore(`incidents_${tenantId}`, seeded);
    return seeded;
  }
  return getLocalStore<TransportIncident[]>(`incidents_${tenantId}`, []);
}

export async function createTransportIncident(
  tenantId: string,
  input: Omit<TransportIncident, 'id' | 'tenant_id' | 'status' | 'resolutionNotes' | 'created_at'>
): Promise<TransportIncident> {
  const list = await listTransportIncidents(tenantId);
  const item: TransportIncident = {
    id: makeId('inc'),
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
export async function getParentChildTransport(
  studentId: string,
  tenantId = getActiveTenantId()
): Promise<{
  enrolment: TransportEnrolment | null;
  tripStatus: string;
  authorizedPersons: TransportAuthorizedPerson[];
}> {
  const history = await getStudentTransportHistory(studentId, tenantId);
  let tripStatus = 'No active trip today';

  if (history.activeEnrolment) {
    const todayTrips = await listTransportTrips(tenantId, { date: getTodayIso() });
    const routeTrips = todayTrips.filter(
      (t) => t.routeId === history.activeEnrolment?.routeId
    );
    for (const trip of routeTrips) {
      const paxList = await getTripPickupList(trip.id, tenantId);
      const pax = paxList.find((p) => p.studentId === studentId);
      if (pax) {
        if (pax.status === 'ALIGHTED') {
          tripStatus = `Alighted at ${pax.stopName}${pax.timeAlighted ? ` (${pax.timeAlighted})` : ''}${pax.receivedByName ? ` · Handed to ${pax.receivedByName}` : ''}`;
          break;
        } else if (pax.status === 'BOARDED') {
          tripStatus = `Boarded ${trip.tripType.toLowerCase()} bus (${trip.vehicleReg}) at ${pax.stopName}${pax.timeBoarded ? ` (${pax.timeBoarded})` : ''}`;
          break;
        } else if (pax.status === 'RETURNED_TO_SCHOOL') {
          tripStatus = `Returned to school for safe pickup`;
          break;
        } else if (pax.status === 'ABSENT') {
          tripStatus = `Marked absent for ${trip.tripType.toLowerCase()} trip`;
        } else {
          tripStatus = `${trip.tripType} trip ${trip.status.toLowerCase().replace('_', ' ')} (${trip.vehicleReg})`;
        }
      }
    }
  }

  return {
    enrolment: history.activeEnrolment,
    tripStatus,
    authorizedPersons: history.authorizedPersons,
  };
}

export async function getTransportReports(tenantId: string): Promise<TransportReportData> {
  const [vehicles, routes, enrolments, trips, incidents] = await Promise.all([
    listTransportVehicles(tenantId),
    listTransportRoutes(tenantId),
    listTransportEnrolments(tenantId),
    listTransportTrips(tenantId, { date: getTodayIso() }),
    listTransportIncidents(tenantId),
  ]);

  const activeEnrolmentsCount = enrolments.filter((e) => e.status === 'ACTIVE').length;
  const waitingListCount = enrolments.filter((e) => e.status === 'WAITING_LIST').length;
  const totalVehicles = vehicles.length;
  const compliantVehicles = vehicles.filter((v) => v.complianceStatus === 'COMPLIANT').length;
  const totalTripsToday = trips.length;
  const completedTripsToday = trips.filter((t) => t.status === 'COMPLETED').length;

  const routeOccupancy = routes.map((route) => {
    const assignedCount = enrolments.filter(
      (e) => e.routeId === route.id && e.status === 'ACTIVE'
    ).length;
    const veh = vehicles.find((v) => v.id === route.defaultVehicleId);
    const capacity = veh?.capacity || 30;
    const percentage = capacity > 0 ? Math.min(100, Math.round((assignedCount / capacity) * 100)) : 0;
    return {
      routeName: route.name,
      assignedCount,
      capacity,
      percentage,
    };
  });

  const [allDocs, allFuel, allMaint] = await Promise.all([
    Promise.all(vehicles.map((v) => listVehicleDocuments(v.id, tenantId))),
    Promise.all(vehicles.map((v) => listVehicleFuel(v.id, tenantId))),
    Promise.all(vehicles.map((v) => listVehicleMaintenance(v.id, tenantId))),
  ]);

  const totalFuelCostKes = allFuel.flat().reduce((sum, f) => sum + Number(f.amount || 0), 0);
  const totalMaintenanceCostKes = allMaint.flat().reduce((sum, m) => sum + Number(m.cost || 0), 0);

  const expiringDocuments: TransportReportData['expiringDocuments'] = [];
  vehicles.forEach((v, index) => {
    const docs = allDocs[index] || [];
    docs.forEach((doc) => {
      const status = getDocumentStatus(doc.expiryDate);
      if (status !== 'VALID') {
        expiringDocuments.push({
          vehicleReg: v.registrationNumber,
          docType: `${doc.type.replace('_', ' ')} (${doc.documentNumber})`,
          expiryDate: doc.expiryDate,
        });
      }
    });
  });

  const punctualityAudit = trips.map((t) => ({
    tripId: t.id,
    routeName: t.routeName || 'Route',
    date: t.tripDate,
    status: t.status,
    punctuality:
      t.status === 'COMPLETED'
        ? 'Completed'
        : t.status === 'IN_PROGRESS'
        ? 'On Route'
        : 'Scheduled',
  }));

  return {
    tenant_id: tenantId,
    activeEnrolmentsCount,
    waitingListCount,
    totalVehicles,
    compliantVehicles,
    totalTripsToday,
    completedTripsToday,
    routeOccupancy,
    punctualityAudit,
    expiringDocuments,
    totalFuelCostKes,
    totalMaintenanceCostKes,
    openIncidentsCount: incidents.filter((i) => i.status !== 'RESOLVED').length,
  };
}
