import type { BadgeTone } from '@/components/common/StatusBadge';
import type { DemoRequest, DemoRequestStatus } from '@/types/types';

const STORAGE_KEY = 'darasa360.demo_requests.v1';

export const DEMO_REQUEST_STATUS_LABEL: Record<DemoRequestStatus, string> = {
  PENDING: 'Pending review',
  UNDER_REVIEW: 'In review',
  APPROVED: 'Approved',
  REJECTED: 'Declined',
};

export const DEMO_REQUEST_STATUS_TONE: Record<DemoRequestStatus, BadgeTone> = {
  PENDING: 'caution',
  UNDER_REVIEW: 'ink',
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
    rejection_reason: null,
    scheduled_for: null,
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
    status: 'UNDER_REVIEW',
    assigned_specialist: 'Dr. Sarah Lin',
    review_notes: 'Evaluating multi-branch fee ledger migration for 3 campuses.',
    rejection_reason: null,
    scheduled_for: new Date(Date.now() + 1000 * 60 * 60 * 24 * 2).toISOString().slice(0, 16),
    reviewed_by: 'Amara Wanjiku',
    reviewed_at: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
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
    rejection_reason: null,
    scheduled_for: new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString().slice(0, 16),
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
    rejection_reason: 'Personal inquiry — institutional administrator email required for school demo provisioning.',
    scheduled_for: null,
    reviewed_by: 'Amara Wanjiku',
    reviewed_at: new Date(Date.now() - 1000 * 60 * 60 * 96).toISOString(),
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 120).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 96).toISOString(),
  },
];

let memoryFallback: DemoRequest[] = [...SEED_DEMO_REQUESTS];

function readStore(): DemoRequest[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [...memoryFallback];
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_DEMO_REQUESTS));
      return [...SEED_DEMO_REQUESTS];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as DemoRequest[]) : [...SEED_DEMO_REQUESTS];
  } catch {
    return [...memoryFallback];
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
    review_notes: null,
    rejection_reason: null,
    scheduled_for: null,
    reviewed_by: null,
    reviewed_at: null,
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
    rejection_reason?: string | null;
    scheduled_for?: string | null;
    reviewed_by?: string | null;
  }
): DemoRequest {
  const items = readStore();
  const now = new Date().toISOString();
  let updated: DemoRequest | null = null;

  const next = items.map((item) => {
    if (item.id !== id) return item;
    updated = {
      ...item,
      status: patch.status,
      assigned_specialist:
        patch.assigned_specialist !== undefined
          ? patch.assigned_specialist
          : item.assigned_specialist,
      review_notes: patch.review_notes !== undefined ? patch.review_notes : item.review_notes,
      rejection_reason:
        patch.status === 'REJECTED'
          ? (patch.rejection_reason ?? item.rejection_reason)
          : null,
      scheduled_for:
        patch.scheduled_for !== undefined ? patch.scheduled_for : item.scheduled_for,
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
