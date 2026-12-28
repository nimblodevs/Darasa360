import type { BadgeTone } from '@/components/common/StatusBadge';
import type {
  DemoRequest,
  DemoRequestStatus,
  SchoolApprovalRecord,
  SchoolDirectoryEntry,
} from '@/types/types';

const STORAGE_KEY = 'darasa360.demo_requests.v1';

export const DEMO_PIPELINE_STAGES: DemoRequestStatus[] = [
  'PENDING',
  'DEMO_SCHEDULED',
  'CONTACTED',
  'APPROVED',
];

export const DEMO_STAGE_ORDER: Record<DemoRequestStatus, number> = {
  PENDING: 0,
  DEMO_SCHEDULED: 1,
  CONTACTED: 2,
  APPROVED: 3,
  REJECTED: -1,
};

export const NEXT_DEMO_STAGE: Record<DemoRequestStatus, Exclude<DemoRequestStatus, 'REJECTED'>> = {
  PENDING: 'DEMO_SCHEDULED',
  DEMO_SCHEDULED: 'CONTACTED',
  CONTACTED: 'APPROVED',
  APPROVED: 'APPROVED',
  REJECTED: 'PENDING',
};

export function canTransitionDemoStage(
  from: DemoRequestStatus,
  to: DemoRequestStatus,
  options?: { isReturnAction?: boolean }
): boolean {
  if (options?.isReturnAction) {
    return to === 'PENDING' && from !== 'PENDING' && from !== 'APPROVED';
  }
  if (to === 'REJECTED') {
    return from !== 'APPROVED' && from !== 'REJECTED';
  }
  if (from === 'REJECTED') {
    return false;
  }
  return DEMO_STAGE_ORDER[to] > DEMO_STAGE_ORDER[from];
}

export function isDemoSchoolActive(
  request: DemoRequest,
  approvals: SchoolApprovalRecord[],
  schools: SchoolDirectoryEntry[]
): boolean {
  if (request.status !== 'APPROVED') return false;

  const norm = (value?: string | null) => (value ?? '').trim().toLowerCase();
  const reqSchool = norm(request.school_name);
  const reqEmail = norm(request.email);

  const matchingApproval = approvals.find(
    (item) =>
      (Boolean(item.demo_request_id) && item.demo_request_id === request.id) ||
      norm(item.school_name) === reqSchool ||
      (Boolean(reqEmail) &&
        (norm(item.admin_email) === reqEmail || norm(item.school_email) === reqEmail))
  );

  const approvalCleared = Boolean(
    matchingApproval &&
      (matchingApproval.status === 'APPROVED' ||
        matchingApproval.status === 'PROVISIONED' ||
        matchingApproval.status === 'ACTIVE')
  );

  const matchingSchool = schools.find(
    (entry) =>
      (matchingApproval && entry.school_id === matchingApproval.tenant_id) ||
      norm(entry.school_name) === reqSchool
  );

  if (matchingSchool) {
    if (matchingApproval) {
      return approvalCleared && matchingSchool.school_status === 'ACTIVE';
    }
    return matchingSchool.school_status === 'ACTIVE';
  }

  if (matchingApproval) {
    return (
      approvalCleared &&
      (matchingApproval.requested_status === 'ACTIVE' || matchingApproval.status === 'ACTIVE')
    );
  }

  return false;
}

export const DEMO_REQUEST_STATUS_LABEL: Record<DemoRequestStatus, string> = {
  PENDING: 'Pending review',
  DEMO_SCHEDULED: 'Demo scheduled',
  CONTACTED: 'Contacted',
  APPROVED: 'Approved',
  REJECTED: 'Declined',
};

export const DEMO_REQUEST_STATUS_TONE: Record<DemoRequestStatus, BadgeTone> = {
  PENDING: 'caution',
  DEMO_SCHEDULED: 'info',
  CONTACTED: 'ink',
  APPROVED: 'positive',
  REJECTED: 'critical',
};

export const DEMO_SPECIALISTS = [
  'Dr. Sarah Lin',
  'Amara Wanjiku',
  'David Omondi',
  'Grace Mwangi',
] as const;

const SEED_DEMO_REQUESTS: DemoRequest[] = [
  {
    id: 'demo-req-1001',
    reference_code: 'DEMO-2026-1041',
    first_name: 'Beatrice',
    last_name: 'Njoroge',
    email: 'b.njoroge@highlandprep.ac.ke',
    school_name: 'Highland Preparatory School',
    role_title: 'Principal',
    status: 'PENDING',
    assigned_specialist: null,
    review_notes: null,
    contacted_notes: null,
    rejection_reason: null,
    scheduled_for: null,
    contacted_at: null,
    reviewed_by: null,
    reviewed_at: null,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
  },
  {
    id: 'demo-req-1002',
    reference_code: 'DEMO-2026-1038',
    first_name: 'Samuel',
    last_name: 'Kiprop',
    email: 'bursar@riftvalleyschools.org',
    school_name: 'Rift Valley Group of Schools',
    role_title: 'Chief Bursar',
    status: 'DEMO_SCHEDULED',
    assigned_specialist: 'Dr. Sarah Lin',
    review_notes: 'Evaluating multi-branch fee ledger migration for 3 campuses.',
    contacted_notes: null,
    rejection_reason: null,
    scheduled_for: new Date(Date.now() + 1000 * 60 * 60 * 24 * 2).toISOString().slice(0, 16),
    contacted_at: null,
    reviewed_by: 'Amara Wanjiku',
    reviewed_at: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
  },
  {
    id: 'demo-req-1005',
    reference_code: 'DEMO-2026-1036',
    first_name: 'Esther',
    last_name: 'Mutua',
    email: 'e.mutua@stmarksacademy.ac.ke',
    school_name: "St. Mark's Senior Academy",
    role_title: 'Deputy Principal',
    status: 'CONTACTED',
    assigned_specialist: 'Grace Mwangi',
    review_notes: 'Walkthrough covered student wallets, CBC term grading, and boarding rosters.',
    contacted_notes: 'Spoke with Principal & Bursar after demo; awaiting final board sign-off.',
    rejection_reason: null,
    scheduled_for: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString().slice(0, 16),
    contacted_at: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(),
    reviewed_by: 'Grace Mwangi',
    reviewed_at: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(),
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 54).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(),
  },
  {
    id: 'demo-req-1003',
    reference_code: 'DEMO-2026-1034',
    first_name: 'Miriam',
    last_name: 'Achieng',
    email: 'director@lakeviewacademy.edu',
    school_name: 'Lakeview International Academy',
    role_title: 'Academic Director',
    status: 'APPROVED',
    assigned_specialist: 'Amara Wanjiku',
    review_notes: 'Approved for 45-minute walkthrough covering CBC curriculum and guardian wallets.',
    contacted_notes: 'Confirmed term-start timeline and CSV roster migration readiness.',
    rejection_reason: null,
    scheduled_for: new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString().slice(0, 16),
    contacted_at: new Date(Date.now() - 1000 * 60 * 60 * 50).toISOString(),
    reviewed_by: 'Amara Wanjiku',
    reviewed_at: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
  },
  {
    id: 'demo-req-1004',
    reference_code: 'DEMO-2026-1029',
    first_name: 'Kevin',
    last_name: 'Osei',
    email: 'kevin.osei@gmail.com',
    school_name: 'Test Inquiry Academy',
    role_title: 'Student',
    status: 'REJECTED',
    assigned_specialist: 'David Omondi',
    review_notes: 'Submitted from a personal email without institutional verification.',
    contacted_notes: null,
    rejection_reason:
      'Personal inquiry — institutional administrator email required for school demo provisioning.',
    scheduled_for: null,
    contacted_at: null,
    reviewed_by: 'Amara Wanjiku',
    reviewed_at: new Date(Date.now() - 1000 * 60 * 60 * 96).toISOString(),
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 120).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 96).toISOString(),
  },
];

let memoryFallback: DemoRequest[] = [...SEED_DEMO_REQUESTS];

function normalizeDemoStatus(rawStatus: string | undefined): DemoRequestStatus {
  if (rawStatus === 'UNDER_REVIEW') return 'DEMO_SCHEDULED';
  if (
    rawStatus === 'PENDING' ||
    rawStatus === 'DEMO_SCHEDULED' ||
    rawStatus === 'CONTACTED' ||
    rawStatus === 'APPROVED' ||
    rawStatus === 'REJECTED'
  ) {
    return rawStatus;
  }
  return 'PENDING';
}

function normalizeDemoRequest(item: DemoRequest & { status?: string }): DemoRequest {
  return {
    ...item,
    status: normalizeDemoStatus(item.status),
    contacted_notes: item.contacted_notes ?? null,
    contacted_at: item.contacted_at ?? null,
    invite_id: item.invite_id ?? null,
    sales_owner: item.sales_owner ?? item.assigned_specialist ?? null,
    converted_at: item.converted_at ?? null,
    converted_school_id: item.converted_school_id ?? null,
  };
}

function readStore(): DemoRequest[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return memoryFallback.map(normalizeDemoRequest);
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_DEMO_REQUESTS));
      return [...SEED_DEMO_REQUESTS];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed as Array<DemoRequest & { status?: string }>).map(normalizeDemoRequest)
      : [...SEED_DEMO_REQUESTS];
  } catch {
    return memoryFallback.map(normalizeDemoRequest);
  }
}

function writeStore(items: DemoRequest[]): void {
  memoryFallback = items;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    }
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function listDemoRequests(): DemoRequest[] {
  return readStore().sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export function getDemoRequestById(id: string): DemoRequest | null {
  return readStore().find((item) => item.id === id) ?? null;
}

export function findDemoRequestByEmail(email: string): DemoRequest | null {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  return (
    listDemoRequests().find((item) => item.email.trim().toLowerCase() === normalized) ?? null
  );
}

export function createDemoRequest(input: {
  firstName: string;
  lastName: string;
  email: string;
  schoolName: string;
  role: string;
}): DemoRequest {
  const existing = readStore();
  const now = new Date().toISOString();
  const suffix = String(1042 + existing.length);
  const created: DemoRequest = {
    id: `demo-req-${Date.now()}`,
    reference_code: `DEMO-${new Date().getFullYear()}-${suffix}`,
    first_name: input.firstName.trim(),
    last_name: input.lastName.trim(),
    email: input.email.trim().toLowerCase(),
    school_name: input.schoolName.trim(),
    role_title: input.role.trim(),
    status: 'PENDING',
    assigned_specialist: 'Dr. Sarah Lin',
    sales_owner: 'Dr. Sarah Lin',
    review_notes: null,
    contacted_notes: null,
    rejection_reason: null,
    scheduled_for: null,
    contacted_at: null,
    reviewed_by: null,
    reviewed_at: null,
    invite_id: null,
    converted_at: null,
    converted_school_id: null,
    created_at: now,
    updated_at: now,
  };
  writeStore([created, ...existing]);
  return created;
}

export function updateDemoRequest(
  id: string,
  patch: {
    status: DemoRequestStatus;
    assigned_specialist?: string | null;
    review_notes?: string | null;
    contacted_notes?: string | null;
    rejection_reason?: string | null;
    return_reason?: string | null;
    scheduled_for?: string | null;
    contacted_at?: string | null;
    reviewed_by?: string | null;
    is_return_action?: boolean;
  }
): DemoRequest {
  const items = readStore();
  const target = items.find((item) => item.id === id);
  if (!target) {
    throw new Error('Demo request could not be found.');
  }

  if (
    patch.status !== target.status &&
    !canTransitionDemoStage(target.status, patch.status, {
      isReturnAction: patch.is_return_action,
    })
  ) {
    throw new Error(
      patch.status === 'PENDING'
        ? 'Use the Return action to move a request back to pending resubmission review.'
        : 'Cannot move backward to an already completed workflow stage.'
    );
  }

  const now = new Date().toISOString();
  let updated: DemoRequest | null = null;

  const next = items.map((item) => {
    if (item.id !== id) return item;
    const isReturn = Boolean(patch.is_return_action && patch.status === 'PENDING');
    const nextContactedAt = isReturn
      ? null
      : patch.contacted_at !== undefined
        ? patch.contacted_at
        : patch.status === 'CONTACTED' || (patch.status === 'APPROVED' && !item.contacted_at)
          ? (item.contacted_at ?? now)
          : item.contacted_at ?? null;

    updated = {
      ...item,
      status: patch.status,
      assigned_specialist:
        patch.assigned_specialist !== undefined
          ? patch.assigned_specialist
          : item.assigned_specialist,
      sales_owner:
        item.sales_owner ??
        (patch.assigned_specialist !== undefined
          ? patch.assigned_specialist
          : item.assigned_specialist),
      review_notes: patch.review_notes !== undefined ? patch.review_notes : item.review_notes,
      contacted_notes:
        patch.contacted_notes !== undefined ? patch.contacted_notes : (item.contacted_notes ?? null),
      rejection_reason:
        patch.status === 'REJECTED'
          ? (patch.rejection_reason ?? item.rejection_reason)
          : null,
      resubmission_requested: isReturn ? true : false,
      return_reason: isReturn ? (patch.return_reason ?? item.return_reason ?? null) : null,
      scheduled_for: isReturn
        ? null
        : patch.scheduled_for !== undefined
          ? patch.scheduled_for
          : item.scheduled_for,
      contacted_at: nextContactedAt,
      reviewed_by: patch.reviewed_by ?? item.reviewed_by,
      reviewed_at: now,
      updated_at: now,
    };
    return updated;
  });

  if (!updated) {
    throw new Error('Demo request could not be found.');
  }

  writeStore(next);
  return updated;
}

export function attachInviteToDemoRequest(demoRequestId: string, inviteId: string): DemoRequest | null {
  const items = readStore();
  let updated: DemoRequest | null = null;
  const now = new Date().toISOString();
  const next = items.map((item) => {
    if (item.id !== demoRequestId) return item;
    updated = {
      ...item,
      invite_id: inviteId,
      updated_at: now,
    };
    return updated;
  });
  if (updated) {
    writeStore(next);
  }
  return updated;
}

export function markDemoRequestConverted(demoRequestId: string, schoolId: string): DemoRequest | null {
  const items = readStore();
  let updated: DemoRequest | null = null;
  const now = new Date().toISOString();
  const next = items.map((item) => {
    if (item.id !== demoRequestId) return item;
    updated = {
      ...item,
      status: 'APPROVED',
      converted_at: item.converted_at ?? now,
      converted_school_id: schoolId,
      updated_at: now,
    };
    return updated;
  });
  if (updated) {
    writeStore(next);
  }
  return updated;
}
