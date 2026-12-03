import type { BadgeTone } from '@/components/common/StatusBadge';
import type {
  SchoolApprovalRecord,
  SchoolApprovalStatus,
  SchoolType,
  TenantStatus,
} from '@/types/types';

const STORAGE_KEY = 'darasa360.school_approvals.v1';

export const SCHOOL_APPROVAL_STATUS_LABEL: Record<SchoolApprovalStatus, string> = {
  PENDING_APPROVAL: 'Pending approval',
  UNDER_REVIEW: 'Under review',
  CHANGES_REQUESTED: 'Changes requested',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

export const SCHOOL_APPROVAL_STATUS_TONE: Record<SchoolApprovalStatus, BadgeTone> = {
  PENDING_APPROVAL: 'caution',
  UNDER_REVIEW: 'ink',
  CHANGES_REQUESTED: 'caution',
  APPROVED: 'positive',
  REJECTED: 'critical',
};

const SEED_SCHOOL_APPROVALS: SchoolApprovalRecord[] = [
  {
    id: 'school-appr-2001',
    tenant_id: 'pending-tenant-kilimani',
    school_name: 'Kilimani Heritage School',
    school_slug: 'kilimani-heritage-school',
    school_code: 'SCH-KHS-2026',
    school_type: 'MULTI_BRANCH',
    requested_status: 'ACTIVE',
    branch_count: 2,
    admin_name: 'Grace Muthoni',
    admin_email: 'principal@kilimaniheritage.ac.ke',
    official_phone: '+254722458901',
    school_email: 'office@kilimaniheritage.ac.ke',
    county: 'Nairobi',
    documents_count: 3,
    document_names: [
      'MOE_Registration_Cert.pdf',
      'Fire_Clearance_2026.pdf',
      'Public_Health_Permit.pdf',
    ],
    status: 'PENDING_APPROVAL',
    reviewer_name: null,
    review_notes: null,
    rejection_reason: null,
    submitted_by: 'Amara Wanjiku',
    submitted_at: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
    reviewed_at: null,
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
  },
  {
    id: 'school-appr-2002',
    tenant_id: 'pending-tenant-eldoret',
    school_name: 'Eldoret Sunrise Academy',
    school_slug: 'eldoret-sunrise-academy',
    school_code: 'SCH-ESA-2026',
    school_type: 'STANDALONE',
    requested_status: 'TRIAL',
    branch_count: 1,
    admin_name: 'Peter Cheruiyot',
    admin_email: 'head@eldoretsunrise.ac.ke',
    official_phone: '+254733890112',
    school_email: 'admissions@eldoretsunrise.ac.ke',
    county: 'Uasin Gishu',
    documents_count: 2,
    document_names: ['Registration_Certificate.pdf', 'Fire_Safety_Inspection.pdf'],
    status: 'UNDER_REVIEW',
    reviewer_name: 'Amara Wanjiku',
    review_notes: 'Verifying Ministry of Education certificate number and KRA PIN record.',
    rejection_reason: null,
    submitted_by: 'Amara Wanjiku',
    submitted_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    reviewed_at: new Date(Date.now() - 1000 * 60 * 60 * 14).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 14).toISOString(),
  },
  {
    id: 'school-appr-2003',
    tenant_id: '10000001-0000-4000-8000-000000000001',
    school_name: 'Acacia Ridge Academy',
    school_slug: 'acacia-ridge',
    school_code: 'SCH-ARA-2025',
    school_type: 'MULTI_BRANCH',
    requested_status: 'ACTIVE',
    branch_count: 2,
    admin_name: 'Amara Wanjiku',
    admin_email: 'admin@darasa360.edu',
    official_phone: '+254711000111',
    school_email: 'hello@acaciaridge.edu',
    county: 'Nairobi',
    documents_count: 2,
    document_names: ['MOE_Certificate.pdf', 'Fire_Compliance.pdf'],
    status: 'APPROVED',
    reviewer_name: 'Amara Wanjiku',
    review_notes: 'All compliance certificates verified. Approved for live multi-branch operations.',
    rejection_reason: null,
    submitted_by: 'Amara Wanjiku',
    submitted_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 14).toISOString(),
    reviewed_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 13).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 13).toISOString(),
  },
];

let memoryFallback: SchoolApprovalRecord[] = [...SEED_SCHOOL_APPROVALS];

function readStore(): SchoolApprovalRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [...memoryFallback];
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_SCHOOL_APPROVALS));
      return [...SEED_SCHOOL_APPROVALS];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SchoolApprovalRecord[]) : [...SEED_SCHOOL_APPROVALS];
  } catch {
    return [...memoryFallback];
  }
}

function writeStore(items: SchoolApprovalRecord[]): void {
  memoryFallback = items;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    }
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function listSchoolApprovals(): SchoolApprovalRecord[] {
  return readStore().sort(
    (a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()
  );
}

export function getSchoolApprovalByTenantId(tenantId: string): SchoolApprovalRecord | null {
  return readStore().find((item) => item.tenant_id === tenantId) ?? null;
}

export function createSchoolApproval(input: {
  tenantId: string;
  schoolName: string;
  schoolSlug: string;
  schoolCode: string;
  schoolType: SchoolType;
  requestedStatus: TenantStatus;
  branchCount: number;
  adminName: string;
  adminEmail: string;
  officialPhone: string;
  schoolEmail: string;
  county: string;
  documentsCount: number;
  documentNames: string[];
  submittedBy?: string | null;
}): SchoolApprovalRecord {
  const existing = readStore().filter((item) => item.tenant_id !== input.tenantId);
  const now = new Date().toISOString();
  const created: SchoolApprovalRecord = {
    id: `school-appr-${Date.now()}`,
    tenant_id: input.tenantId,
    school_name: input.schoolName,
    school_slug: input.schoolSlug,
    school_code: input.schoolCode || 'PENDING',
    school_type: input.schoolType,
    requested_status: input.requestedStatus,
    branch_count: input.branchCount,
    admin_name: input.adminName,
    admin_email: input.adminEmail,
    official_phone: input.officialPhone,
    school_email: input.schoolEmail,
    county: input.county || 'Unspecified',
    documents_count: input.documentsCount,
    document_names: input.documentNames,
    status: 'PENDING_APPROVAL',
    reviewer_name: null,
    review_notes: null,
    rejection_reason: null,
    submitted_by: input.submittedBy ?? null,
    submitted_at: now,
    reviewed_at: null,
    updated_at: now,
  };
  writeStore([created, ...existing]);
  return created;
}

export function updateSchoolApproval(
  id: string,
  patch: {
    status: SchoolApprovalStatus;
    reviewer_name?: string | null;
    review_notes?: string | null;
    rejection_reason?: string | null;
  }
): SchoolApprovalRecord {
  const items = readStore();
  const now = new Date().toISOString();
  let updated: SchoolApprovalRecord | null = null;

  const next = items.map((item) => {
    if (item.id !== id) return item;
    updated = {
      ...item,
      status: patch.status,
      reviewer_name: patch.reviewer_name ?? item.reviewer_name,
      review_notes: patch.review_notes !== undefined ? patch.review_notes : item.review_notes,
      rejection_reason:
        patch.status === 'REJECTED' || patch.status === 'CHANGES_REQUESTED'
          ? (patch.rejection_reason ?? item.rejection_reason)
          : null,
      reviewed_at: now,
      updated_at: now,
    };
    return updated;
  });

  if (!updated) {
    throw new Error('School onboarding approval record could not be found.');
  }

  writeStore(next);
  return updated;
}
