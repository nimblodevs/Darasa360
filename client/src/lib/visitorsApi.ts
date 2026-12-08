import { isSupabaseMock, supabase } from '@/lib/supabase';
import type {
  PassoutStatus,
  PassoutType,
  StudentPassout,
  VisitorCategory,
  VisitorLog,
  VisitorLogStatus,
  VisitorPreregistration,
  VisitorPreregStatus,
  VisitorSettings,
  VisitorWatchlistEntry,
  WatchlistAlertLevel,
} from '@/types/types';

const STORAGE_PREFIX = 'darasa_visitors_';
const DEFAULT_TENANT_ID = '10000001-0000-4000-8000-000000000001';
const DEMO_BRANCH_1_ID = '20000001-0000-4000-8000-000000000001';
const DEMO_BRANCH_2_ID = '20000001-0000-4000-8000-000000000002';
const DEMO_STUDENT_1_ID = '70000001-0000-4000-8000-000000000001'; // Zuri Kamau
const DEMO_STUDENT_2_ID = '70000001-0000-4000-8000-000000000002'; // Liam Mwangi

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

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
    // ignore quota errors
  }
}

function fail(message: string): never {
  throw new Error(message);
}

function hoursAgoIso(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString();
}

export function isVisitorOverstaying(
  log: Pick<VisitorLog, 'status' | 'checkInAt' | 'expectedDurationMinutes'>,
  overstayThresholdMinutes = 120
): boolean {
  if (log.status !== 'CHECKED_IN' && log.status !== 'FLAGGED') return false;
  const checkInMs = new Date(log.checkInAt).getTime();
  if (Number.isNaN(checkInMs)) return false;
  const elapsedMin = (Date.now() - checkInMs) / 60000;
  const limit = Math.max(log.expectedDurationMinutes || 60, overstayThresholdMinutes);
  return elapsedMin > limit;
}

export function formatVisitDuration(checkInAt: string, checkOutAt: string | null): string {
  const start = new Date(checkInAt).getTime();
  const end = checkOutAt ? new Date(checkOutAt).getTime() : Date.now();
  if (Number.isNaN(start) || Number.isNaN(end)) return '—';
  const totalMin = Math.max(0, Math.round((end - start) / 60000));
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

export function formatClockTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function normalizeMatchToken(val: string | null | undefined): string {
  return (val || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

export function matchWatchlistEntry(
  watchlist: VisitorWatchlistEntry[],
  candidate: { fullName?: string; idNumber?: string; phone?: string }
): VisitorWatchlistEntry | null {
  const idTok = normalizeMatchToken(candidate.idNumber);
  const phoneTok = normalizeMatchToken(candidate.phone);
  const nameTok = normalizeMatchToken(candidate.fullName);

  for (const entry of watchlist) {
    if (!entry.isActive) continue;
    const entryId = normalizeMatchToken(entry.idNumber);
    const entryPhone = normalizeMatchToken(entry.phone);
    const entryName = normalizeMatchToken(entry.fullName);

    if (idTok && entryId && idTok === entryId) return entry;
    if (phoneTok && entryPhone && phoneTok.length >= 6 && phoneTok === entryPhone) return entry;
    if (nameTok && entryName && nameTok === entryName) return entry;
  }
  return null;
}

// 1. Settings
export async function getVisitorSettings(tenantId = DEFAULT_TENANT_ID): Promise<VisitorSettings> {
  const defaultSt: VisitorSettings = {
    tenant_id: tenantId,
    isEnabled: true,
    requireIdVerification: true,
    requireHostApproval: false,
    overstayThresholdMinutes: 120,
    badgePrefix: 'VIS-',
    gateNames: ['Main Gate', 'Administration Reception', 'Boarding Gate'],
    updated_at: new Date().toISOString(),
  };

  if (!isSupabaseMock) {
    try {
      const { data, error } = await supabase
        .from('visitor_settings')
        .select('*')
        .eq('tenant_id', tenantId)
        .maybeSingle();

      if (!error && data) {
        const mapped: VisitorSettings = {
          tenant_id: data.tenant_id,
          isEnabled: data.is_enabled ?? true,
          requireIdVerification: data.require_id_verification ?? true,
          requireHostApproval: data.require_host_approval ?? false,
          overstayThresholdMinutes: data.overstay_threshold_minutes ?? 120,
          badgePrefix: data.badge_prefix ?? 'VIS-',
          gateNames: Array.isArray(data.gate_names) ? data.gate_names : defaultSt.gateNames,
          updated_at: data.updated_at || new Date().toISOString(),
        };
        setLocalStore(`settings_${tenantId}`, mapped);
        return mapped;
      }
    } catch {
      // fallback to local store
    }
  }

  return getLocalStore<VisitorSettings>(`settings_${tenantId}`, defaultSt);
}

export async function updateVisitorSettings(
  tenantId: string,
  patch: Partial<VisitorSettings>
): Promise<VisitorSettings> {
  const current = await getVisitorSettings(tenantId);
  const updated: VisitorSettings = {
    ...current,
    ...patch,
    tenant_id: tenantId,
    updated_at: new Date().toISOString(),
  };
  setLocalStore(`settings_${tenantId}`, updated);

  if (!isSupabaseMock) {
    try {
      await supabase.from('visitor_settings').upsert({
        tenant_id: tenantId,
        is_enabled: updated.isEnabled,
        require_id_verification: updated.requireIdVerification,
        require_host_approval: updated.requireHostApproval,
        overstay_threshold_minutes: updated.overstayThresholdMinutes,
        badge_prefix: updated.badgePrefix,
        gate_names: updated.gateNames,
        updated_at: updated.updated_at,
      });
    } catch {
      // ignore if remote table not pushed yet
    }
  }

  return updated;
}

// 2. Seed Data
function seedMockWatchlist(tenantId: string): VisitorWatchlistEntry[] {
  return [
    {
      id: 'wl-1',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
      fullName: 'Geoffrey Kiprono',
      idNumber: '24901822',
      phone: '+254722901822',
      alertLevel: 'ESCORT_REQUIRED',
      reason: 'Custody court order — requires Principal clearance before student contact.',
      instructions: 'Hold at Administration Reception and notify Dean of Students immediately.',
      isActive: true,
      created_at: hoursAgoIso(72),
    },
  ];
}

function seedMockPreregistrations(tenantId: string): VisitorPreregistration[] {
  const today = getTodayIso();
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  return [
    {
      id: 'pre-1',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
      fullName: 'Dr.Beatrice Muthoni',
      phone: '+254722445511',
      idNumber: '22119834',
      category: 'OFFICIAL',
      company: 'Ministry of Education (QASO)',
      hostStaffId: null,
      hostName: 'School Principal',
      studentId: null,
      studentName: null,
      purpose: 'Term 3 curriculum compliance & laboratory audit',
      expectedDate: today,
      expectedTime: '10:30',
      gateName: 'Administration Reception',
      status: 'SCHEDULED',
      notes: 'Prepare STEM lab inspection file.',
      created_at: hoursAgoIso(18),
    },
    {
      id: 'pre-2',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
      fullName: 'Samuel & Grace Njoroge',
      phone: '+254733812904',
      idNumber: '27550192',
      category: 'PROSPECTIVE',
      company: null,
      hostStaffId: null,
      hostName: 'Admissions Registrar',
      studentId: null,
      studentName: null,
      purpose: 'Grade 4 campus tour & admissions assessment inquiry',
      expectedDate: tomorrow,
      expectedTime: '09:30',
      gateName: 'Main Gate',
      status: 'SCHEDULED',
      notes: null,
      created_at: hoursAgoIso(12),
    },
    {
      id: 'pre-3',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_2_ID,
      fullName: 'Eng. Kelvin Ochieng',
      phone: '+254711220088',
      idNumber: '29304412',
      category: 'CONTRACTOR',
      company: 'Nairobi Solar Systems Ltd',
      hostStaffId: null,
      hostName: 'Estate & Maintenance Lead',
      studentId: null,
      studentName: null,
      purpose: 'Dormitory solar water heater preventive maintenance',
      expectedDate: today,
      expectedTime: '14:00',
      gateName: 'Boarding Gate',
      status: 'SCHEDULED',
      notes: 'Must wear contractor visibility vest.',
      created_at: hoursAgoIso(6),
    },
  ];
}

function seedMockVisitorLogs(tenantId: string): VisitorLog[] {
  return [
    {
      id: 'vis-1',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
      preregistrationId: null,
      badgeNumber: 'VIS-101',
      fullName: 'David Kamau',
      phone: '+254720112233',
      idNumber: '25678901',
      category: 'PARENT',
      company: null,
      vehicleReg: 'KDG 314M',
      hostStaffId: null,
      hostName: 'Accounts / Bursar Office',
      studentId: DEMO_STUDENT_1_ID,
      studentName: 'Zuri Kamau',
      purpose: 'Term fee clearance and transport schedule update',
      gateName: 'Main Gate',
      checkInAt: hoursAgoIso(0.75),
      checkOutAt: null,
      expectedDurationMinutes: 60,
      status: 'CHECKED_IN',
      watchlistFlagged: false,
      notes: null,
      recordedByName: 'Main Gate Security',
    },
    {
      id: 'vis-2',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
      preregistrationId: null,
      badgeNumber: 'VIS-102',
      fullName: 'Esther Wambui',
      phone: '+254715908877',
      idNumber: '31049221',
      category: 'CONTRACTOR',
      company: 'Rift Valley Water Works',
      vehicleReg: 'KCA 908F',
      hostStaffId: null,
      hostName: 'Facilities Manager',
      studentId: null,
      studentName: null,
      purpose: 'Borehole pump pressure check & meter calibration',
      gateName: 'Main Gate',
      checkInAt: hoursAgoIso(3.2),
      checkOutAt: null,
      expectedDurationMinutes: 90,
      status: 'CHECKED_IN',
      watchlistFlagged: false,
      notes: 'Overstay alert: still signed in past expected window.',
      recordedByName: 'Main Gate Security',
    },
    {
      id: 'vis-3',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_2_ID,
      preregistrationId: null,
      badgeNumber: 'VIS-103',
      fullName: 'Brian Mwangi',
      phone: '+254728445599',
      idNumber: '28331109',
      category: 'DELIVERY',
      company: 'TextBook Centre Dispatch',
      vehicleReg: 'KDK 441T',
      hostStaffId: null,
      hostName: 'Chief Librarian',
      studentId: DEMO_STUDENT_2_ID,
      studentName: 'Liam Mwangi',
      purpose: 'Delivery of Grade 6 CBC science workbooks (4 cartons)',
      gateName: 'Administration Reception',
      checkInAt: hoursAgoIso(4.5),
      checkOutAt: hoursAgoIso(3.8),
      expectedDurationMinutes: 45,
      status: 'CHECKED_OUT',
      watchlistFlagged: false,
      notes: 'Delivery note signed by Librarian.',
      recordedByName: 'Reception Desk',
    },
  ];
}

// 3. Watchlist CRUD
export async function listVisitorWatchlist(tenantId: string): Promise<VisitorWatchlistEntry[]> {
  if (!isSupabaseMock) {
    try {
      const { data, error } = await supabase
        .from('visitor_watchlist')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false });
      if (!error && data) {
        return data.map((row) => ({
          id: row.id,
          tenant_id: row.tenant_id,
          branch_id: row.branch_id ?? null,
          fullName: row.full_name,
          idNumber: row.id_number ?? null,
          phone: row.phone ?? null,
          alertLevel: row.alert_level as WatchlistAlertLevel,
          reason: row.reason,
          instructions: row.instructions ?? null,
          isActive: row.is_active ?? true,
          created_at: row.created_at,
        }));
      }
    } catch {
      // fallback
    }
  }

  if (!hasLocalStore(`watchlist_${tenantId}`)) {
    const seeded = seedMockWatchlist(tenantId);
    setLocalStore(`watchlist_${tenantId}`, seeded);
  }
  return getLocalStore<VisitorWatchlistEntry[]>(`watchlist_${tenantId}`, []);
}

export async function createWatchlistEntry(
  tenantId: string,
  input: Omit<VisitorWatchlistEntry, 'id' | 'tenant_id' | 'created_at'>
): Promise<VisitorWatchlistEntry> {
  if (!input.fullName.trim() || !input.reason.trim()) {
    fail('Visitor name and safeguarding reason are required.');
  }

  if (!isSupabaseMock) {
    try {
      const { data, error } = await supabase
        .from('visitor_watchlist')
        .insert({
          tenant_id: tenantId,
          branch_id: input.branch_id ?? null,
          full_name: input.fullName.trim(),
          id_number: input.idNumber?.trim() || null,
          phone: input.phone?.trim() || null,
          alert_level: input.alertLevel,
          reason: input.reason.trim(),
          instructions: input.instructions?.trim() || null,
          is_active: input.isActive,
        })
        .select()
        .single();
      if (!error && data) {
        return {
          id: data.id,
          tenant_id: data.tenant_id,
          branch_id: data.branch_id ?? null,
          fullName: data.full_name,
          idNumber: data.id_number ?? null,
          phone: data.phone ?? null,
          alertLevel: data.alert_level as WatchlistAlertLevel,
          reason: data.reason,
          instructions: data.instructions ?? null,
          isActive: data.is_active ?? true,
          created_at: data.created_at,
        };
      }
    } catch {
      // fallback
    }
  }

  const list = await listVisitorWatchlist(tenantId);
  const created: VisitorWatchlistEntry = {
    ...input,
    id: makeId('wl'),
    tenant_id: tenantId,
    created_at: new Date().toISOString(),
  };
  setLocalStore(`watchlist_${tenantId}`, [created, ...list]);
  return created;
}

export async function updateWatchlistEntry(
  tenantId: string,
  entryId: string,
  patch: Partial<VisitorWatchlistEntry>
): Promise<VisitorWatchlistEntry> {
  if (!isSupabaseMock) {
    try {
      const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (patch.fullName !== undefined) dbPatch.full_name = patch.fullName;
      if (patch.idNumber !== undefined) dbPatch.id_number = patch.idNumber;
      if (patch.phone !== undefined) dbPatch.phone = patch.phone;
      if (patch.alertLevel !== undefined) dbPatch.alert_level = patch.alertLevel;
      if (patch.reason !== undefined) dbPatch.reason = patch.reason;
      if (patch.instructions !== undefined) dbPatch.instructions = patch.instructions;
      if (patch.isActive !== undefined) dbPatch.is_active = patch.isActive;
      const { data, error } = await supabase
        .from('visitor_watchlist')
        .update(dbPatch)
        .eq('id', entryId)
        .eq('tenant_id', tenantId)
        .select()
        .single();
      if (!error && data) {
        return {
          id: data.id,
          tenant_id: data.tenant_id,
          branch_id: data.branch_id ?? null,
          fullName: data.full_name,
          idNumber: data.id_number ?? null,
          phone: data.phone ?? null,
          alertLevel: data.alert_level as WatchlistAlertLevel,
          reason: data.reason,
          instructions: data.instructions ?? null,
          isActive: data.is_active ?? true,
          created_at: data.created_at,
        };
      }
    } catch {
      // fallback
    }
  }

  const list = await listVisitorWatchlist(tenantId);
  const existing = list.find((e) => e.id === entryId);
  if (!existing) fail('Watchlist record not found.');
  const updated: VisitorWatchlistEntry = { ...existing, ...patch };
  setLocalStore(
    `watchlist_${tenantId}`,
    list.map((e) => (e.id === entryId ? updated : e))
  );
  return updated;
}

export async function deleteWatchlistEntry(tenantId: string, entryId: string): Promise<void> {
  if (!isSupabaseMock) {
    try {
      await supabase
        .from('visitor_watchlist')
        .delete()
        .eq('id', entryId)
        .eq('tenant_id', tenantId);
    } catch {
      // fallback
    }
  }
  const list = await listVisitorWatchlist(tenantId);
  setLocalStore(
    `watchlist_${tenantId}`,
    list.filter((e) => e.id !== entryId)
  );
}

// 4. Pre-registrations CRUD
export async function listVisitorPreregistrations(
  tenantId: string
): Promise<VisitorPreregistration[]> {
  if (!isSupabaseMock) {
    try {
      const { data, error } = await supabase
        .from('visitor_preregistrations')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('expected_date', { ascending: true });
      if (!error && data) {
        return data.map((row) => ({
          id: row.id,
          tenant_id: row.tenant_id,
          branch_id: row.branch_id ?? null,
          fullName: row.full_name,
          phone: row.phone ?? '',
          idNumber: row.id_number ?? null,
          category: row.category as VisitorCategory,
          company: row.company ?? null,
          hostStaffId: row.host_staff_id ?? null,
          hostName: row.host_name ?? '',
          studentId: row.student_id ?? null,
          studentName: row.student_name ?? null,
          purpose: row.purpose,
          expectedDate: row.expected_date,
          expectedTime: row.expected_time ?? '09:00',
          gateName: row.gate_name ?? 'Main Gate',
          status: row.status as VisitorPreregStatus,
          notes: row.notes ?? null,
          created_at: row.created_at,
        }));
      }
    } catch {
      // fallback
    }
  }

  if (!hasLocalStore(`prereg_${tenantId}`)) {
    const seeded = seedMockPreregistrations(tenantId);
    setLocalStore(`prereg_${tenantId}`, seeded);
  }
  return getLocalStore<VisitorPreregistration[]>(`prereg_${tenantId}`, []);
}

export async function createVisitorPreregistration(
  tenantId: string,
  input: Omit<VisitorPreregistration, 'id' | 'tenant_id' | 'created_at' | 'status'> & {
    status?: VisitorPreregStatus;
  }
): Promise<VisitorPreregistration> {
  if (!input.fullName.trim() || !input.purpose.trim()) {
    fail('Visitor full name and purpose of visit are required.');
  }

  if (!isSupabaseMock) {
    try {
      const { data, error } = await supabase
        .from('visitor_preregistrations')
        .insert({
          tenant_id: tenantId,
          branch_id: input.branch_id ?? null,
          full_name: input.fullName.trim(),
          phone: input.phone.trim(),
          id_number: input.idNumber?.trim() || null,
          category: input.category,
          company: input.company?.trim() || null,
          host_staff_id: input.hostStaffId ?? null,
          host_name: input.hostName.trim(),
          student_id: input.studentId ?? null,
          student_name: input.studentName ?? null,
          purpose: input.purpose.trim(),
          expected_date: input.expectedDate,
          expected_time: input.expectedTime,
          gate_name: input.gateName || 'Main Gate',
          status: input.status || 'SCHEDULED',
          notes: input.notes?.trim() || null,
        })
        .select()
        .single();
      if (!error && data) {
        return {
          id: data.id,
          tenant_id: data.tenant_id,
          branch_id: data.branch_id ?? null,
          fullName: data.full_name,
          phone: data.phone ?? '',
          idNumber: data.id_number ?? null,
          category: data.category as VisitorCategory,
          company: data.company ?? null,
          hostStaffId: data.host_staff_id ?? null,
          hostName: data.host_name ?? '',
          studentId: data.student_id ?? null,
          studentName: data.student_name ?? null,
          purpose: data.purpose,
          expectedDate: data.expected_date,
          expectedTime: data.expected_time ?? '09:00',
          gateName: data.gate_name ?? 'Main Gate',
          status: data.status as VisitorPreregStatus,
          notes: data.notes ?? null,
          created_at: data.created_at,
        };
      }
    } catch {
      // fallback
    }
  }

  const list = await listVisitorPreregistrations(tenantId);
  const created: VisitorPreregistration = {
    ...input,
    id: makeId('pre'),
    tenant_id: tenantId,
    status: input.status || 'SCHEDULED',
    created_at: new Date().toISOString(),
  };
  setLocalStore(`prereg_${tenantId}`, [created, ...list]);
  return created;
}

export async function updateVisitorPreregistration(
  tenantId: string,
  preregId: string,
  patch: Partial<VisitorPreregistration>
): Promise<VisitorPreregistration> {
  if (!isSupabaseMock) {
    try {
      const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (patch.status !== undefined) dbPatch.status = patch.status;
      if (patch.expectedDate !== undefined) dbPatch.expected_date = patch.expectedDate;
      if (patch.expectedTime !== undefined) dbPatch.expected_time = patch.expectedTime;
      if (patch.notes !== undefined) dbPatch.notes = patch.notes;
      const { data, error } = await supabase
        .from('visitor_preregistrations')
        .update(dbPatch)
        .eq('id', preregId)
        .eq('tenant_id', tenantId)
        .select()
        .single();
      if (!error && data) {
        return {
          id: data.id,
          tenant_id: data.tenant_id,
          branch_id: data.branch_id ?? null,
          fullName: data.full_name,
          phone: data.phone ?? '',
          idNumber: data.id_number ?? null,
          category: data.category as VisitorCategory,
          company: data.company ?? null,
          hostStaffId: data.host_staff_id ?? null,
          hostName: data.host_name ?? '',
          studentId: data.student_id ?? null,
          studentName: data.student_name ?? null,
          purpose: data.purpose,
          expectedDate: data.expected_date,
          expectedTime: data.expected_time ?? '09:00',
          gateName: data.gate_name ?? 'Main Gate',
          status: data.status as VisitorPreregStatus,
          notes: data.notes ?? null,
          created_at: data.created_at,
        };
      }
    } catch {
      // fallback
    }
  }

  const list = await listVisitorPreregistrations(tenantId);
  const existing = list.find((p) => p.id === preregId);
  if (!existing) fail('Pre-registration not found.');
  const updated: VisitorPreregistration = { ...existing, ...patch };
  setLocalStore(
    `prereg_${tenantId}`,
    list.map((p) => (p.id === preregId ? updated : p))
  );
  return updated;
}

export async function deleteVisitorPreregistration(tenantId: string, preregId: string): Promise<void> {
  if (!isSupabaseMock) {
    try {
      await supabase
        .from('visitor_preregistrations')
        .delete()
        .eq('id', preregId)
        .eq('tenant_id', tenantId);
    } catch {
      // fallback
    }
  }
  const list = await listVisitorPreregistrations(tenantId);
  setLocalStore(
    `prereg_${tenantId}`,
    list.filter((p) => p.id !== preregId)
  );
}

// 5. Gate Visitor Logs CRUD
export async function listVisitorLogs(tenantId: string): Promise<VisitorLog[]> {
  if (!isSupabaseMock) {
    try {
      const { data, error } = await supabase
        .from('visitor_logs')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('check_in_at', { ascending: false });
      if (!error && data) {
        return data.map((row) => ({
          id: row.id,
          tenant_id: row.tenant_id,
          branch_id: row.branch_id ?? null,
          preregistrationId: row.preregistration_id ?? null,
          badgeNumber: row.badge_number,
          fullName: row.full_name,
          phone: row.phone ?? '',
          idNumber: row.id_number ?? '',
          category: row.category as VisitorCategory,
          company: row.company ?? null,
          vehicleReg: row.vehicle_reg ?? null,
          hostStaffId: row.host_staff_id ?? null,
          hostName: row.host_name ?? '',
          studentId: row.student_id ?? null,
          studentName: row.student_name ?? null,
          purpose: row.purpose,
          gateName: row.gate_name ?? 'Main Gate',
          checkInAt: row.check_in_at,
          checkOutAt: row.check_out_at ?? null,
          expectedDurationMinutes: row.expected_duration_minutes ?? 60,
          status: row.status as VisitorLogStatus,
          watchlistFlagged: Boolean(row.watchlist_flagged),
          categoryDetails:
            row.category_details && typeof row.category_details === 'object'
              ? (row.category_details as Record<string, string>)
              : null,
          notes: row.notes ?? null,
          recordedByName: row.recorded_by_name ?? null,
        }));
      }
    } catch {
      // fallback
    }
  }

  if (!hasLocalStore(`logs_${tenantId}`)) {
    const seeded = seedMockVisitorLogs(tenantId);
    setLocalStore(`logs_${tenantId}`, seeded);
  }
  return getLocalStore<VisitorLog[]>(`logs_${tenantId}`, []);
}

export interface CreateVisitorSignInInput {
  branch_id?: string | null;
  preregistrationId?: string | null;
  badgeNumber?: string;
  fullName: string;
  phone: string;
  idNumber: string;
  category: VisitorCategory;
  company?: string | null;
  vehicleReg?: string | null;
  hostStaffId?: string | null;
  hostName: string;
  studentId?: string | null;
  studentName?: string | null;
  purpose: string;
  gateName: string;
  expectedDurationMinutes?: number;
  categoryDetails?: Record<string, string> | null;
  notes?: string | null;
  recordedByName?: string | null;
  allowFlaggedOverride?: boolean;
}

export async function createVisitorSignIn(
  tenantId: string,
  input: CreateVisitorSignInInput
): Promise<{ log: VisitorLog; matchedWatchlist: VisitorWatchlistEntry | null }> {
  const [settings, existingLogs, watchlist] = await Promise.all([
    getVisitorSettings(tenantId),
    listVisitorLogs(tenantId),
    listVisitorWatchlist(tenantId),
  ]);

  if (!input.fullName.trim() || !input.purpose.trim()) {
    fail('Visitor full name and purpose are required.');
  }
  if (settings.requireIdVerification && !input.idNumber.trim()) {
    fail('National ID or Passport number is required by school gate policy.');
  }

  const matched = matchWatchlistEntry(watchlist, {
    fullName: input.fullName,
    idNumber: input.idNumber,
    phone: input.phone,
  });

  if (matched && matched.alertLevel === 'BANNED' && !input.allowFlaggedOverride) {
    fail(`Entry blocked by safeguarding watchlist (${matched.fullName}): ${matched.reason}`);
  }

  const nextNum = 101 + existingLogs.length;
  const badgeNumber = input.badgeNumber?.trim() || `${settings.badgePrefix}${nextNum}`;
  const status: VisitorLogStatus = matched ? 'FLAGGED' : 'CHECKED_IN';
  const nowIso = new Date().toISOString();

  if (!isSupabaseMock) {
    try {
      const { data, error } = await supabase
        .from('visitor_logs')
        .insert({
          tenant_id: tenantId,
          branch_id: input.branch_id ?? null,
          preregistration_id: input.preregistrationId ?? null,
          badge_number: badgeNumber,
          full_name: input.fullName.trim(),
          phone: input.phone.trim(),
          id_number: input.idNumber.trim(),
          category: input.category,
          company: input.company?.trim() || null,
          vehicle_reg: input.vehicleReg?.trim().toUpperCase() || null,
          host_staff_id: input.hostStaffId ?? null,
          host_name: input.hostName.trim() || 'Reception Desk',
          student_id: input.studentId ?? null,
          student_name: input.studentName ?? null,
          purpose: input.purpose.trim(),
          gate_name: input.gateName || settings.gateNames[0] || 'Main Gate',
          check_in_at: nowIso,
          check_out_at: null,
          expected_duration_minutes: input.expectedDurationMinutes ?? 60,
          status,
          watchlist_flagged: Boolean(matched),
          category_details: input.categoryDetails ?? {},
          notes: matched
            ? `${input.notes ? `${input.notes.trim()} · ` : ''}Watchlist Alert (${matched.alertLevel}): ${matched.reason}`
            : input.notes?.trim() || null,
          recorded_by_name: input.recordedByName ?? 'Gate Reception',
        })
        .select()
        .single();

      if (!error && data) {
        if (input.preregistrationId) {
          await updateVisitorPreregistration(tenantId, input.preregistrationId, {
            status: 'CHECKED_IN',
          });
        }
        return {
          log: {
            id: data.id,
            tenant_id: data.tenant_id,
            branch_id: data.branch_id ?? null,
            preregistrationId: data.preregistration_id ?? null,
            badgeNumber: data.badge_number,
            fullName: data.full_name,
            phone: data.phone ?? '',
            idNumber: data.id_number ?? '',
            category: data.category as VisitorCategory,
            company: data.company ?? null,
            vehicleReg: data.vehicle_reg ?? null,
            hostStaffId: data.host_staff_id ?? null,
            hostName: data.host_name ?? '',
            studentId: data.student_id ?? null,
            studentName: data.student_name ?? null,
            purpose: data.purpose,
            gateName: data.gate_name ?? 'Main Gate',
            checkInAt: data.check_in_at,
            checkOutAt: data.check_out_at ?? null,
            expectedDurationMinutes: data.expected_duration_minutes ?? 60,
            status: data.status as VisitorLogStatus,
            watchlistFlagged: Boolean(data.watchlist_flagged),
            categoryDetails:
              data.category_details && typeof data.category_details === 'object'
                ? (data.category_details as Record<string, string>)
                : null,
            notes: data.notes ?? null,
            recordedByName: data.recorded_by_name ?? null,
          },
          matchedWatchlist: matched,
        };
      }
    } catch {
      // fallback
    }
  }

  const created: VisitorLog = {
    id: makeId('vis'),
    tenant_id: tenantId,
    branch_id: input.branch_id ?? null,
    preregistrationId: input.preregistrationId ?? null,
    badgeNumber,
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
    idNumber: input.idNumber.trim(),
    category: input.category,
    company: input.company?.trim() || null,
    vehicleReg: input.vehicleReg?.trim().toUpperCase() || null,
    hostStaffId: input.hostStaffId ?? null,
    hostName: input.hostName.trim() || 'Reception Desk',
    studentId: input.studentId ?? null,
    studentName: input.studentName ?? null,
    purpose: input.purpose.trim(),
    gateName: input.gateName || settings.gateNames[0] || 'Main Gate',
    checkInAt: nowIso,
    checkOutAt: null,
    expectedDurationMinutes: input.expectedDurationMinutes ?? 60,
    status,
    watchlistFlagged: Boolean(matched),
    categoryDetails: input.categoryDetails ?? null,
    notes: matched
      ? `${input.notes ? `${input.notes.trim()} · ` : ''}Watchlist Alert (${matched.alertLevel}): ${matched.reason}`
      : input.notes?.trim() || null,
    recordedByName: input.recordedByName ?? 'Gate Reception',
  };

  setLocalStore(`logs_${tenantId}`, [created, ...existingLogs]);
  if (input.preregistrationId) {
    await updateVisitorPreregistration(tenantId, input.preregistrationId, {
      status: 'CHECKED_IN',
    });
  }
  return { log: created, matchedWatchlist: matched };
}

export async function signOutVisitor(tenantId: string, logId: string): Promise<VisitorLog> {
  const nowIso = new Date().toISOString();
  if (!isSupabaseMock) {
    try {
      const { data, error } = await supabase
        .from('visitor_logs')
        .update({
          status: 'CHECKED_OUT',
          check_out_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', logId)
        .eq('tenant_id', tenantId)
        .select()
        .single();
      if (!error && data) {
        return {
          id: data.id,
          tenant_id: data.tenant_id,
          branch_id: data.branch_id ?? null,
          preregistrationId: data.preregistration_id ?? null,
          badgeNumber: data.badge_number,
          fullName: data.full_name,
          phone: data.phone ?? '',
          idNumber: data.id_number ?? '',
          category: data.category as VisitorCategory,
          company: data.company ?? null,
          vehicleReg: data.vehicle_reg ?? null,
          hostStaffId: data.host_staff_id ?? null,
          hostName: data.host_name ?? '',
          studentId: data.student_id ?? null,
          studentName: data.student_name ?? null,
          purpose: data.purpose,
          gateName: data.gate_name ?? 'Main Gate',
          checkInAt: data.check_in_at,
          checkOutAt: data.check_out_at ?? nowIso,
          expectedDurationMinutes: data.expected_duration_minutes ?? 60,
          status: data.status as VisitorLogStatus,
          watchlistFlagged: Boolean(data.watchlist_flagged),
          categoryDetails:
            data.category_details && typeof data.category_details === 'object'
              ? (data.category_details as Record<string, string>)
              : null,
          notes: data.notes ?? null,
          recordedByName: data.recorded_by_name ?? null,
        };
      }
    } catch {
      // fallback
    }
  }

  const list = await listVisitorLogs(tenantId);
  const existing = list.find((l) => l.id === logId);
  if (!existing) fail('Visitor log record not found.');
  const updated: VisitorLog = {
    ...existing,
    status: 'CHECKED_OUT',
    checkOutAt: nowIso,
  };
  setLocalStore(
    `logs_${tenantId}`,
    list.map((l) => (l.id === logId ? updated : l))
  );
  return updated;
}

export async function deleteVisitorLog(tenantId: string, logId: string): Promise<void> {
  if (!isSupabaseMock) {
    try {
      await supabase.from('visitor_logs').delete().eq('id', logId).eq('tenant_id', tenantId);
    } catch {
      // fallback
    }
  }
  const list = await listVisitorLogs(tenantId);
  setLocalStore(
    `logs_${tenantId}`,
    list.filter((l) => l.id !== logId)
  );
}

export async function checkInFromPreregistration(
  tenantId: string,
  prereg: VisitorPreregistration,
  overrides?: { idNumber?: string; badgeNumber?: string; vehicleReg?: string; recordedByName?: string }
): Promise<{ log: VisitorLog; matchedWatchlist: VisitorWatchlistEntry | null }> {
  return createVisitorSignIn(tenantId, {
    branch_id: prereg.branch_id,
    preregistrationId: prereg.id,
    badgeNumber: overrides?.badgeNumber,
    fullName: prereg.fullName,
    phone: prereg.phone,
    idNumber: overrides?.idNumber || prereg.idNumber || 'PRE-VERIFIED',
    category: prereg.category,
    company: prereg.company,
    vehicleReg: overrides?.vehicleReg,
    hostStaffId: prereg.hostStaffId,
    hostName: prereg.hostName,
    studentId: prereg.studentId,
    studentName: prereg.studentName,
    purpose: prereg.purpose,
    gateName: prereg.gateName,
    notes: prereg.notes,
    recordedByName: overrides?.recordedByName,
  });
}

// 6. Student Gate Passouts & Authorized Pickups
function seedMockStudentPassouts(tenantId: string): StudentPassout[] {
  const twoHoursLater = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const tomorrowMorning = new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString();
  return [
    {
      id: 'pas-1',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_1_ID,
      passoutCode: 'PAS-101',
      studentId: DEMO_STUDENT_1_ID,
      studentName: 'Zuri Kamau',
      admissionNumber: 'ADM-2026-001',
      passoutType: 'MEDICAL',
      reason: 'Scheduled dental appointment at Karen Hospital',
      collectorName: 'David Kamau',
      collectorIdNumber: '25678901',
      collectorPhone: '+254720112233',
      relationship: 'Father',
      approvedByName: 'Deputy Principal (Pastoral)',
      gateName: 'Main Gate',
      status: 'RELEASED',
      releasedAt: hoursAgoIso(1.1),
      expectedReturnAt: twoHoursLater,
      returnedAt: null,
      watchlistFlagged: false,
      notes: 'Return expected after afternoon clinic.',
      created_at: hoursAgoIso(1.5),
    },
    {
      id: 'pas-2',
      tenant_id: tenantId,
      branch_id: DEMO_BRANCH_2_ID,
      passoutCode: 'PAS-102',
      studentId: DEMO_STUDENT_2_ID,
      studentName: 'Liam Mwangi',
      admissionNumber: 'ADM-2026-002',
      passoutType: 'WEEKEND_EXEAT',
      reason: 'Approved family weekend exeat (Boarding)',
      collectorName: 'Margaret Mwangi',
      collectorIdNumber: '24110922',
      collectorPhone: '+254721889900',
      relationship: 'Mother',
      approvedByName: 'Senior Housemaster',
      gateName: 'Boarding Gate',
      status: 'PENDING_PICKUP',
      releasedAt: null,
      expectedReturnAt: tomorrowMorning,
      returnedAt: null,
      watchlistFlagged: false,
      notes: 'Guardian carrying national ID for verification.',
      created_at: hoursAgoIso(0.5),
    },
  ];
}

function mapPassoutRow(row: Record<string, unknown>): StudentPassout {
  return {
    id: String(row.id),
    tenant_id: String(row.tenant_id),
    branch_id: (row.branch_id as string | null) ?? null,
    passoutCode: String(row.passout_code),
    studentId: (row.student_id as string | null) ?? null,
    studentName: String(row.student_name),
    admissionNumber: String(row.admission_number ?? ''),
    passoutType: row.passout_type as PassoutType,
    reason: String(row.reason),
    collectorName: String(row.collector_name),
    collectorIdNumber: String(row.collector_id_number ?? ''),
    collectorPhone: String(row.collector_phone ?? ''),
    relationship: String(row.relationship ?? 'Parent / Guardian'),
    approvedByName: String(row.approved_by_name ?? 'Deputy Principal'),
    gateName: String(row.gate_name ?? 'Main Gate'),
    status: row.status as PassoutStatus,
    releasedAt: (row.released_at as string | null) ?? null,
    expectedReturnAt: (row.expected_return_at as string | null) ?? null,
    returnedAt: (row.returned_at as string | null) ?? null,
    watchlistFlagged: Boolean(row.watchlist_flagged),
    notes: (row.notes as string | null) ?? null,
    created_at: String(row.created_at),
  };
}

export async function listStudentPassouts(tenantId: string): Promise<StudentPassout[]> {
  if (!isSupabaseMock) {
    try {
      const { data, error } = await supabase
        .from('visitor_student_passouts')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false });
      if (!error && data) {
        return data.map((row) => mapPassoutRow(row as Record<string, unknown>));
      }
    } catch {
      // fallback
    }
  }

  if (!hasLocalStore(`passouts_${tenantId}`)) {
    const seeded = seedMockStudentPassouts(tenantId);
    setLocalStore(`passouts_${tenantId}`, seeded);
  }
  return getLocalStore<StudentPassout[]>(`passouts_${tenantId}`, []);
}

export interface CreateStudentPassoutInput {
  branch_id?: string | null;
  studentId?: string | null;
  studentName: string;
  admissionNumber?: string;
  passoutType: PassoutType;
  reason: string;
  collectorName: string;
  collectorIdNumber: string;
  collectorPhone: string;
  relationship: string;
  approvedByName: string;
  gateName: string;
  expectedReturnAt?: string | null;
  releaseImmediately?: boolean;
  notes?: string | null;
}

export async function createStudentPassout(
  tenantId: string,
  input: CreateStudentPassoutInput
): Promise<{ passout: StudentPassout; matchedWatchlist: VisitorWatchlistEntry | null }> {
  if (!input.studentName.trim() || !input.collectorName.trim() || !input.reason.trim()) {
    fail('Student, authorized collector, and reason are required.');
  }

  const [existing, watchlist] = await Promise.all([
    listStudentPassouts(tenantId),
    listVisitorWatchlist(tenantId),
  ]);

  const matched = matchWatchlistEntry(watchlist, {
    fullName: input.collectorName,
    idNumber: input.collectorIdNumber,
    phone: input.collectorPhone,
  });

  if (matched && matched.alertLevel === 'BANNED') {
    fail(
      `Student release blocked by safeguarding watchlist (${matched.fullName}): ${matched.reason}`
    );
  }

  const passoutCode = `PAS-${101 + existing.length}`;
  const nowIso = new Date().toISOString();
  const status: PassoutStatus = input.releaseImmediately ? 'RELEASED' : 'PENDING_PICKUP';

  if (!isSupabaseMock) {
    try {
      const { data, error } = await supabase
        .from('visitor_student_passouts')
        .insert({
          tenant_id: tenantId,
          branch_id: input.branch_id ?? null,
          passout_code: passoutCode,
          student_id: input.studentId ?? null,
          student_name: input.studentName.trim(),
          admission_number: input.admissionNumber?.trim() || '',
          passout_type: input.passoutType,
          reason: input.reason.trim(),
          collector_name: input.collectorName.trim(),
          collector_id_number: input.collectorIdNumber.trim(),
          collector_phone: input.collectorPhone.trim(),
          relationship: input.relationship.trim() || 'Parent / Guardian',
          approved_by_name: input.approvedByName.trim() || 'Deputy Principal',
          gate_name: input.gateName || 'Main Gate',
          status,
          released_at: input.releaseImmediately ? nowIso : null,
          expected_return_at: input.expectedReturnAt || null,
          returned_at: null,
          watchlist_flagged: Boolean(matched),
          notes: matched
            ? `${input.notes ? `${input.notes.trim()} · ` : ''}Watchlist Alert (${matched.alertLevel}): ${matched.reason}`
            : input.notes?.trim() || null,
        })
        .select()
        .single();
      if (!error && data) {
        return {
          passout: mapPassoutRow(data as Record<string, unknown>),
          matchedWatchlist: matched,
        };
      }
    } catch {
      // fallback
    }
  }

  const created: StudentPassout = {
    id: makeId('pas'),
    tenant_id: tenantId,
    branch_id: input.branch_id ?? null,
    passoutCode,
    studentId: input.studentId ?? null,
    studentName: input.studentName.trim(),
    admissionNumber: input.admissionNumber?.trim() || '',
    passoutType: input.passoutType,
    reason: input.reason.trim(),
    collectorName: input.collectorName.trim(),
    collectorIdNumber: input.collectorIdNumber.trim(),
    collectorPhone: input.collectorPhone.trim(),
    relationship: input.relationship.trim() || 'Parent / Guardian',
    approvedByName: input.approvedByName.trim() || 'Deputy Principal',
    gateName: input.gateName || 'Main Gate',
    status,
    releasedAt: input.releaseImmediately ? nowIso : null,
    expectedReturnAt: input.expectedReturnAt || null,
    returnedAt: null,
    watchlistFlagged: Boolean(matched),
    notes: matched
      ? `${input.notes ? `${input.notes.trim()} · ` : ''}Watchlist Alert (${matched.alertLevel}): ${matched.reason}`
      : input.notes?.trim() || null,
    created_at: nowIso,
  };

  setLocalStore(`passouts_${tenantId}`, [created, ...existing]);
  return { passout: created, matchedWatchlist: matched };
}

export async function updateStudentPassoutStatus(
  tenantId: string,
  passoutId: string,
  nextStatus: PassoutStatus
): Promise<StudentPassout> {
  const nowIso = new Date().toISOString();
  if (!isSupabaseMock) {
    try {
      const dbPatch: Record<string, unknown> = {
        status: nextStatus,
        updated_at: nowIso,
      };
      if (nextStatus === 'RELEASED') dbPatch.released_at = nowIso;
      if (nextStatus === 'RETURNED') dbPatch.returned_at = nowIso;
      const { data, error } = await supabase
        .from('visitor_student_passouts')
        .update(dbPatch)
        .eq('id', passoutId)
        .eq('tenant_id', tenantId)
        .select()
        .single();
      if (!error && data) {
        return mapPassoutRow(data as Record<string, unknown>);
      }
    } catch {
      // fallback
    }
  }

  const list = await listStudentPassouts(tenantId);
  const existing = list.find((p) => p.id === passoutId);
  if (!existing) fail('Student passout record not found.');
  const updated: StudentPassout = {
    ...existing,
    status: nextStatus,
    releasedAt: nextStatus === 'RELEASED' ? nowIso : existing.releasedAt,
    returnedAt: nextStatus === 'RETURNED' ? nowIso : existing.returnedAt,
  };
  setLocalStore(
    `passouts_${tenantId}`,
    list.map((p) => (p.id === passoutId ? updated : p))
  );
  return updated;
}

export async function deleteStudentPassout(tenantId: string, passoutId: string): Promise<void> {
  if (!isSupabaseMock) {
    try {
      await supabase
        .from('visitor_student_passouts')
        .delete()
        .eq('id', passoutId)
        .eq('tenant_id', tenantId);
    } catch {
      // fallback
    }
  }
  const list = await listStudentPassouts(tenantId);
  setLocalStore(
    `passouts_${tenantId}`,
    list.filter((p) => p.id !== passoutId)
  );
}
