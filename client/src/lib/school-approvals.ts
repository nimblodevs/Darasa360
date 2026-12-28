import type { BadgeTone } from '@/components/common/StatusBadge';
import {
  attachInviteToDemoRequest,
  getDemoRequestById,
  listDemoRequests,
  markDemoRequestConverted,
} from '@/lib/demo-requests';
import type {
  ApprovalCommunicationChannel,
  ApprovalCommunicationEntry,
  ApprovalEvent,
  ApprovalEventAction,
  CanonicalSchoolApprovalStatus,
  DemoRequest,
  DuplicateMatch,
  ProvisioningJob,
  ProvisioningStep,
  ProvisioningStepKey,
  RegistrationInvite,
  RestrictedOperationalAction,
  ReviewerChecklistState,
  ReviewerRole,
  SchoolApprovalRecord,
  SchoolApprovalStatus,
  SchoolDirectoryEntry,
  SchoolDocumentStatus,
  SchoolDocumentType,
  SchoolDocumentVerification,
  SchoolOwnershipType,
  SchoolPlanModuleKey,
  Tenant,
  TenantStatus,
  TermsAcceptance,
} from '@/types/types';

const STORAGE_KEY = 'darasa360.school_approvals.v1';
const INVITES_STORAGE_KEY = 'darasa360.registration_invites.v1';
const EVENTS_STORAGE_KEY = 'darasa360.approval_events.v1';
const COMMS_STORAGE_KEY = 'darasa360.approval_comms.v1';

export const CURRENT_TERMS_VERSION = '2026.2';
export const CURRENT_DPA_VERSION = 'DPA-KE-2026.1';
export const DEFAULT_TRIAL_DAYS = 30;

export const SCHOOL_APPROVAL_PIPELINE_ORDER: CanonicalSchoolApprovalStatus[] = [
  'INVITED',
  'REGISTERED',
  'UNDER_REVIEW',
  'APPROVED',
  'PROVISIONED',
  'ACTIVE',
];

export const SCHOOL_APPROVAL_SIDE_STATUSES: CanonicalSchoolApprovalStatus[] = [
  'INFO_REQUESTED',
  'RESUBMITTED',
  'RETURNED',
  'REJECTED',
  'EXPIRED',
  'SUSPENDED',
];

export const SCHOOL_APPROVAL_STATUS_LABEL: Record<SchoolApprovalStatus, string> = {
  INVITED: 'Invited',
  REGISTERED: 'Registered',
  PENDING_APPROVAL: 'Registered',
  UNDER_REVIEW: 'Under review',
  INFO_REQUESTED: 'Info requested',
  CHANGES_REQUESTED: 'Info requested',
  RESUBMITTED: 'Resubmitted for review',
  RETURNED: 'Returned',
  APPROVED: 'Approved',
  PROVISIONED: 'Provisioned (trial)',
  ACTIVE: 'Active',
  REJECTED: 'Rejected',
  EXPIRED: 'Expired',
  SUSPENDED: 'Suspended',
};

export const SCHOOL_APPROVAL_STATUS_TONE: Record<SchoolApprovalStatus, BadgeTone> = {
  INVITED: 'info',
  REGISTERED: 'caution',
  PENDING_APPROVAL: 'caution',
  UNDER_REVIEW: 'ink',
  INFO_REQUESTED: 'caution',
  CHANGES_REQUESTED: 'caution',
  RESUBMITTED: 'ink',
  RETURNED: 'caution',
  APPROVED: 'positive',
  PROVISIONED: 'info',
  ACTIVE: 'positive',
  REJECTED: 'critical',
  EXPIRED: 'neutral',
  SUSPENDED: 'critical',
};

export const RESTRICTED_ACTION_META: Record<
  RestrictedOperationalAction,
  { title: string; reason: string; allowedInstead: string }
> = {
  SEND_PARENT_MESSAGES: {
    title: 'Parent SMS & Email dispatch held',
    reason:
      'Sending live SMS or email broadcasts to parents is blocked until your school verification passes review.',
    allowedInstead:
      'You can configure Sender IDs and draft SMS templates while verification is pending.',
  },
  COLLECT_PAYMENTS: {
    title: 'Live fee collection held',
    reason:
      'Collecting M-Pesa, Stripe, bank, or cash payments is disabled in pending-approval mode to protect parents and prevent fraud.',
    allowedInstead: 'Set up your fee plans, chart of accounts, and fee categories in draft mode.',
  },
  ISSUE_REAL_INVOICES: {
    title: 'Issuing live invoices held',
    reason:
      'Publishing live student invoices is restricted until your school registration is approved.',
    allowedInstead: 'You can save invoices as Drafts and design term fee structures.',
  },
  IMPORT_REAL_STUDENTS: {
    title: 'Real student import held',
    reason:
      'Adding or importing real learner records (protected child data) is locked until the DPA and school documents are approved.',
    allowedInstead: 'Configure grade levels, classrooms, academic year, and staff accounts first.',
  },
  CREATE_PARENT_LOGINS: {
    title: 'Parent portal logins held',
    reason:
      'Creating and linking live parent portal accounts is blocked while your school awaits verification.',
    allowedInstead: 'Prepare classrooms and internal staff roles while under review.',
  },
};

export const PLAN_MODULE_OPTIONS: Array<{
  key: SchoolPlanModuleKey;
  label: string;
  description: string;
  alwaysOn?: boolean;
}> = [
  {
    key: 'CORE_ACADEMICS',
    label: 'Core Academics & Rosters',
    description: 'School profile, academic calendar, grade levels, classes, and staff roles.',
    alwaysOn: true,
  },
  {
    key: 'FINANCE_WALLETS',
    label: 'Fee Plans, Invoicing & Wallets',
    description: 'Fee structures, general ledger, and M-Pesa/Stripe collections.',
    alwaysOn: true,
  },
  {
    key: 'BOARDING',
    label: 'Boarding & Dormitories',
    description: 'Hostel allocation, exeats, and boarding roll calls (off unless chosen).',
  },
  {
    key: 'TRANSPORT',
    label: 'School Transport',
    description: 'Bus routes, vehicle manifests, and pickup notifications (off unless chosen).',
  },
  {
    key: 'LIBRARY',
    label: 'Library Catalogue & Loans',
    description: 'Book inventory, lending ledger, and overdue fine tracking (off unless chosen).',
  },
];

export const ONBOARDING_CHECKLIST_ITEMS: Array<{
  key: string;
  label: string;
  href: string;
}> = [
  { key: 'school_profile', label: 'Complete school profile', href: '/school-profile' },
  { key: 'classes', label: 'Configure grade levels & classes', href: '/classrooms' },
  { key: 'import_students_staff', label: 'Import students & staff', href: '/students' },
  { key: 'setup_fees', label: 'Set up term fee plans', href: '/finance/fees' },
  { key: 'invite_teachers_parents', label: 'Invite teachers & parents', href: '/admin/parents' },
];

export function normalizeApprovalStatus(raw: string | undefined): CanonicalSchoolApprovalStatus {
  switch (raw) {
    case 'INVITED':
    case 'REGISTERED':
    case 'UNDER_REVIEW':
    case 'INFO_REQUESTED':
    case 'RESUBMITTED':
    case 'RETURNED':
    case 'APPROVED':
    case 'PROVISIONED':
    case 'ACTIVE':
    case 'REJECTED':
    case 'EXPIRED':
    case 'SUSPENDED':
      return raw;
    case 'PENDING_APPROVAL':
      return 'REGISTERED';
    case 'CHANGES_REQUESTED':
      return 'INFO_REQUESTED';
    default:
      return 'REGISTERED';
  }
}

export function isApprovedOrActiveStatus(status: SchoolApprovalStatus | undefined | null): boolean {
  if (!status) return false;
  const norm = normalizeApprovalStatus(status);
  return norm === 'APPROVED' || norm === 'PROVISIONED' || norm === 'ACTIVE';
}

export function isPendingApprovalStatus(status: SchoolApprovalStatus | undefined | null): boolean {
  if (!status) return false;
  const norm = normalizeApprovalStatus(status);
  return (
    norm === 'INVITED' ||
    norm === 'REGISTERED' ||
    norm === 'UNDER_REVIEW' ||
    norm === 'INFO_REQUESTED' ||
    norm === 'RESUBMITTED' ||
    norm === 'RETURNED'
  );
}

function createSamplePngDataUrl(label: string): string {
  // Valid 1x1 transparent PNG base64 placeholder that safely passes DocumentPreviewDialog SAFE_DATA_URL_PREFIX
  void label;
  return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
}

function hashTokenSync(token: string): string {
  let h1 = 0xdeadbeef ^ token.length;
  let h2 = 0x41c6ce57 ^ token.length;
  for (let i = 0; i < token.length; i += 1) {
    const ch = token.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `sha256:${part1}${part2}${part1.split('').reverse().join('')}${part2.split('').reverse().join('')}`;
}

function buildDefaultChecklist(
  record: Partial<SchoolApprovalRecord>,
  docs: SchoolDocumentVerification[]
): ReviewerChecklistState {
  const isApproved = isApprovedOrActiveStatus(record.status);
  return {
    identityVerified: Boolean(record.checklist?.identityVerified ?? isApproved),
    moeNumber: record.checklist?.moeNumber ?? record.moe_registration_no ?? '',
    schoolLevel: record.checklist?.schoolLevel ?? record.school_level ?? 'Primary & Junior School',
    physicalAddress:
      record.checklist?.physicalAddress ??
      record.physical_address ??
      `${record.county ?? 'Nairobi'} County`,
    documentsVerified:
      record.checklist?.documentsVerified ??
      (docs.length > 0 && docs.every((d) => d.status === 'VERIFIED')),
    duplicatesChecked: Boolean(record.checklist?.duplicatesChecked ?? isApproved),
    emailOtpVerified: Boolean(record.checklist?.emailOtpVerified ?? record.email_verified ?? true),
    phoneOtpVerified: Boolean(record.checklist?.phoneOtpVerified ?? record.phone_verified ?? true),
    highRiskPhoneCallCompleted: Boolean(
      record.checklist?.highRiskPhoneCallCompleted ?? isApproved
    ),
    consistencyVerified: Boolean(record.checklist?.consistencyVerified ?? isApproved),
    termsDpaVerified: Boolean(
      record.checklist?.termsDpaVerified ?? record.terms_acceptance ?? isApproved
    ),
  };
}

function inferDocType(name: string, index: number): { type: SchoolDocumentType; label: string } {
  const lower = name.toLowerCase();
  if (lower.includes('fire')) {
    return { type: 'FIRE_SAFETY_CERT', label: 'Fire safety inspection certificate' };
  }
  if (lower.includes('auth') || lower.includes('letter') || lower.includes('id') || index === 1) {
    return {
      type: 'REGISTRANT_AUTHORIZATION',
      label: 'Proof of registrant authority (Principal / Proprietor ID or letter)',
    };
  }
  if (lower.includes('licence') || lower.includes('license')) {
    return { type: 'MINISTRY_LICENCE', label: 'Ministry of Education operating licence' };
  }
  return {
    type: 'SCHOOL_REGISTRATION_CERT',
    label: 'School registration certificate',
  };
}

function buildDefaultDocs(record: Partial<SchoolApprovalRecord>): SchoolDocumentVerification[] {
  if (record.documents && record.documents.length > 0) {
    return record.documents;
  }
  const names = record.document_names ?? [];
  const docStatus: SchoolDocumentStatus = isApprovedOrActiveStatus(record.status)
    ? 'VERIFIED'
    : 'PENDING';
  return names.map((fileName, index) => {
    const inferred = inferDocType(fileName, index);
    return {
      id: `${record.id ?? 'appr'}-doc-${index + 1}`,
      approvalId: record.id ?? 'appr',
      type: inferred.type,
      label: inferred.label,
      fileName,
      fileUrl: createSamplePngDataUrl(fileName),
      mimeType: 'image/png',
      size: 184320,
      status: docStatus,
      verifiedBy: docStatus === 'VERIFIED' ? (record.reviewer_name ?? 'Amara Wanjiku') : null,
      verifiedAt: docStatus === 'VERIFIED' ? (record.reviewed_at ?? record.submitted_at ?? null) : null,
      rejectionNote: null,
    };
  });
}

export function createInitialProvisioningSteps(
  selectedModules: SchoolPlanModuleKey[] = ['CORE_ACADEMICS', 'FINANCE_WALLETS']
): ProvisioningStep[] {
  const optionalEnabled = selectedModules.filter((m) => m !== 'CORE_ACADEMICS' && m !== 'FINANCE_WALLETS');
  return [
    {
      key: 'MARK_TRIAL_ACTIVE',
      label: 'Mark school ACTIVE (trial window)',
      description: `Set tenant status to TRIAL/ACTIVE with ${DEFAULT_TRIAL_DAYS}-day trial start and expiry dates.`,
      status: 'PENDING',
      updatedAt: null,
      error: null,
    },
    {
      key: 'CREATE_PRIMARY_ADMIN',
      label: 'Create first administrator & send activation email',
      description: 'Activate primary school admin account from registrant details and send password-setup email.',
      status: 'PENDING',
      updatedAt: null,
      error: null,
    },
    {
      key: 'SEED_DEFAULTS',
      label: 'Seed curriculum, calendar, roles & fee templates',
      description:
        'Provision default roles & permissions, grade levels, academic year & term templates, fee categories, and SMS/email templates.',
      status: 'PENDING',
      updatedAt: null,
      error: null,
    },
    {
      key: 'ENABLE_PLAN_MODULES',
      label: 'Enable selected plan modules',
      description:
        optionalEnabled.length > 0
          ? `Enable core modules plus selected add-ons: ${optionalEnabled.join(', ')}.`
          : 'Enable core academic & finance modules (boarding, transport, library remain off unless chosen).',
      status: 'PENDING',
      updatedAt: null,
      error: null,
    },
    {
      key: 'LIFT_RESTRICTIONS',
      label: 'Lift pending-approval restrictions',
      description:
        'Unlock live parent messaging, M-Pesa/Stripe payments, real invoicing, student CSV imports, and parent portal logins.',
      status: 'PENDING',
      updatedAt: null,
      error: null,
    },
    {
      key: 'SEND_WELCOME_CHECKLIST',
      label: 'Send welcome message & onboarding checklist',
      description:
        'Dispatch welcome instructions covering school profile, classes, student/staff imports, fee setup, and parent/teacher invites.',
      status: 'PENDING',
      updatedAt: null,
      error: null,
    },
    {
      key: 'CONVERT_DEMO_REQUEST',
      label: 'Notify lead owner & mark demo request converted',
      description:
        'Notify onboarding/sales owner and mark the source demo request record as converted.',
      status: 'PENDING',
      updatedAt: null,
      error: null,
    },
  ];
}

const hoursAgo = (h: number) => new Date(Date.now() - 1000 * 60 * 60 * h).toISOString();
const daysFromNow = (d: number) => new Date(Date.now() + 1000 * 60 * 60 * 24 * d).toISOString();

const SEED_INVITES: RegistrationInvite[] = [
  {
    id: 'inv-1003',
    token: 'INV-LAKEVIEW-2026',
    tokenHash: hashTokenSync('INV-LAKEVIEW-2026'),
    demoRequestId: 'demo-req-1003',
    schoolName: 'Lakeview International Academy',
    recipientName: 'Miriam Achieng',
    recipientEmail: 'director@lakeviewacademy.edu',
    recipientPhone: '+254712889900',
    salesOwner: 'Amara Wanjiku',
    createdAt: hoursAgo(48),
    expiresAt: daysFromNow(28),
    usedAt: null,
    expiredAt: null,
    remindersSent: [{ dayMilestone: 3, channel: 'EMAIL', sentAt: hoursAgo(12) }],
  },
  {
    id: 'inv-2001',
    token: 'INV-KILIMANI-2026',
    tokenHash: hashTokenSync('INV-KILIMANI-2026'),
    demoRequestId: 'demo-req-1001',
    schoolName: 'Kilimani Heritage School',
    recipientName: 'Grace Muthoni',
    recipientEmail: 'principal@kilimaniheritage.ac.ke',
    recipientPhone: '+254722458901',
    salesOwner: 'Dr. Sarah Lin',
    createdAt: hoursAgo(18),
    expiresAt: daysFromNow(29),
    usedAt: hoursAgo(5),
    expiredAt: null,
    remindersSent: [],
  },
];

const SEED_SCHOOL_APPROVALS: SchoolApprovalRecord[] = [
  {
    id: 'school-appr-2001',
    tenant_id: 'pending-tenant-kilimani',
    demo_request_id: 'demo-req-1001',
    invite_id: 'inv-2001',
    school_name: 'Kilimani Heritage School',
    school_slug: 'kilimani-heritage-school',
    school_code: 'SCH-KHS-2026',
    school_type: 'MULTI_BRANCH',
    ownership_type: 'private',
    requested_status: 'TRIAL',
    branch_count: 2,
    admin_name: 'Grace Muthoni',
    admin_email: 'principal@kilimaniheritage.ac.ke',
    official_phone: '+254722458901',
    school_email: 'office@kilimaniheritage.ac.ke',
    county: 'Nairobi',
    moe_registration_no: 'MOE/NBI/PR/44812',
    school_level: 'Primary & Junior Secondary (CBC)',
    physical_address: 'Kirichwa Road, Kilimani, Nairobi',
    selected_modules: ['CORE_ACADEMICS', 'FINANCE_WALLETS', 'TRANSPORT'],
    email_verified: true,
    phone_verified: true,
    documents_count: 3,
    document_names: [
      'MOE_Registration_Cert.png',
      'Principal_Authorization_Letter.png',
      'Fire_Clearance_2026.png',
    ],
    status: 'REGISTERED',
    sales_owner: 'Dr. Sarah Lin',
    reviewer_name: null,
    reviewer_id: null,
    reviewer_role: null,
    decision: null,
    reason: null,
    review_notes: null,
    rejection_reason: null,
    submitted_by: 'Dr. Sarah Lin',
    invited_at: hoursAgo(18),
    registered_at: hoursAgo(5),
    submitted_at: hoursAgo(5),
    reviewed_at: null,
    updated_at: hoursAgo(5),
    terms_acceptance: {
      id: 'terms-2001',
      schoolId: 'pending-tenant-kilimani',
      userId: 'user-kilimani-admin',
      acceptedByName: 'Grace Muthoni',
      termsVersion: CURRENT_TERMS_VERSION,
      dpaVersion: CURRENT_DPA_VERSION,
      acceptedAt: hoursAgo(5),
      ip: '102.68.79.14',
    },
    onboarding_checklist_completed: ['school_profile'],
  },
  {
    id: 'school-appr-2002',
    tenant_id: 'pending-tenant-eldoret',
    demo_request_id: null,
    invite_id: null,
    school_name: 'Eldoret Sunrise Academy',
    school_slug: 'eldoret-sunrise-academy',
    school_code: 'SCH-ESA-2026',
    school_type: 'STANDALONE',
    ownership_type: 'public',
    requested_status: 'TRIAL',
    branch_count: 1,
    admin_name: 'Peter Cheruiyot',
    admin_email: 'head@eldoretsunrise.ac.ke',
    official_phone: '+254733890112',
    school_email: 'admissions@eldoretsunrise.ac.ke',
    county: 'Uasin Gishu',
    moe_registration_no: 'MOE/UG/88219',
    school_level: 'Secondary Boarding',
    physical_address: 'Kapsoya Estate, Eldoret',
    selected_modules: ['CORE_ACADEMICS', 'FINANCE_WALLETS', 'BOARDING', 'LIBRARY'],
    email_verified: true,
    phone_verified: true,
    documents_count: 2,
    document_names: ['Registration_Certificate.png', 'Proprietor_Authorization_ID.png'],
    status: 'UNDER_REVIEW',
    sales_owner: 'Grace Mwangi',
    reviewer_name: 'Amara Wanjiku',
    reviewer_id: 'rev-amara',
    reviewer_role: 'PLATFORM_REVIEWER',
    decision: null,
    reason: null,
    review_notes: 'Verifying Ministry of Education certificate number and NEMIS centre record.',
    rejection_reason: null,
    submitted_by: 'Grace Mwangi',
    invited_at: hoursAgo(40),
    registered_at: hoursAgo(24),
    under_review_at: hoursAgo(14),
    submitted_at: hoursAgo(24),
    reviewed_at: hoursAgo(14),
    updated_at: hoursAgo(14),
    terms_acceptance: {
      id: 'terms-2002',
      schoolId: 'pending-tenant-eldoret',
      userId: 'user-eldoret-admin',
      acceptedByName: 'Peter Cheruiyot',
      termsVersion: CURRENT_TERMS_VERSION,
      dpaVersion: CURRENT_DPA_VERSION,
      acceptedAt: hoursAgo(24),
      ip: '197.232.61.88',
    },
    checklist: {
      identityVerified: true,
      moeNumber: 'MOE/UG/88219',
      schoolLevel: 'Secondary Boarding',
      physicalAddress: 'Kapsoya Estate, Eldoret',
      documentsVerified: false,
      duplicatesChecked: true,
      emailOtpVerified: true,
      phoneOtpVerified: true,
      highRiskPhoneCallCompleted: false,
      consistencyVerified: true,
      termsDpaVerified: true,
    },
  },
  {
    id: 'school-appr-2004',
    tenant_id: 'pending-tenant-mombasa',
    demo_request_id: null,
    invite_id: null,
    school_name: 'Mombasa Coastal Academy',
    school_slug: 'mombasa-coastal-academy',
    school_code: 'SCH-MCA-2026',
    school_type: 'STANDALONE',
    ownership_type: 'private',
    requested_status: 'TRIAL',
    branch_count: 1,
    admin_name: 'Hassan Omar',
    admin_email: 'principal@coastalacademy.ac.ke',
    official_phone: '+254720554433',
    school_email: 'info@coastalacademy.ac.ke',
    county: 'Mombasa',
    moe_registration_no: 'MOE/MSA/19204',
    school_level: 'Primary School',
    physical_address: 'Links Road, Nyali, Mombasa',
    selected_modules: ['CORE_ACADEMICS', 'FINANCE_WALLETS'],
    email_verified: true,
    phone_verified: true,
    documents_count: 2,
    document_names: ['Coastal_MOE_Cert.png', 'Blurry_ID_Letter.png'],
    status: 'INFO_REQUESTED',
    sales_owner: 'David Omondi',
    reviewer_name: 'Amara Wanjiku',
    reviewer_id: 'rev-amara',
    reviewer_role: 'PLATFORM_REVIEWER',
    decision: 'REQUEST_INFO',
    reason:
      'Please upload a clearer signed authorization letter on school letterhead confirming Hassan Omar as Principal.',
    review_notes:
      'MOE certificate verified; authorization letter signature page is cut off. SLA clock paused.',
    rejection_reason:
      'Please upload a clearer signed authorization letter on school letterhead confirming Hassan Omar as Principal.',
    submitted_by: 'David Omondi',
    invited_at: hoursAgo(90),
    registered_at: hoursAgo(72),
    under_review_at: hoursAgo(60),
    info_requested_at: hoursAgo(48),
    sla_paused_at: hoursAgo(48),
    sla_paused_ms: 0,
    info_reply_due_at: daysFromNow(5),
    submitted_at: hoursAgo(72),
    reviewed_at: hoursAgo(48),
    decided_at: hoursAgo(48),
    updated_at: hoursAgo(48),
    terms_acceptance: {
      id: 'terms-2004',
      schoolId: 'pending-tenant-mombasa',
      userId: 'user-mombasa-admin',
      acceptedByName: 'Hassan Omar',
      termsVersion: CURRENT_TERMS_VERSION,
      dpaVersion: CURRENT_DPA_VERSION,
      acceptedAt: hoursAgo(72),
      ip: '41.90.185.20',
    },
  },
  {
    id: 'school-appr-2003',
    tenant_id: '10000001-0000-4000-8000-000000000001',
    demo_request_id: null,
    invite_id: null,
    school_name: 'Acacia Ridge Academy',
    school_slug: 'acacia-ridge',
    school_code: 'SCH-ARA-2025',
    school_type: 'MULTI_BRANCH',
    ownership_type: 'private',
    requested_status: 'ACTIVE',
    branch_count: 2,
    admin_name: 'Amara Wanjiku',
    admin_email: 'admin@darasa360.edu',
    official_phone: '+254711000111',
    school_email: 'hello@acaciaridge.edu',
    county: 'Nairobi',
    moe_registration_no: 'MOE/NBI/AC/10012',
    school_level: 'K-12 International & CBC',
    physical_address: 'Karen Plains Road, Nairobi',
    selected_modules: ['CORE_ACADEMICS', 'FINANCE_WALLETS', 'BOARDING', 'TRANSPORT', 'LIBRARY'],
    email_verified: true,
    phone_verified: true,
    documents_count: 2,
    document_names: ['MOE_Certificate.png', 'Fire_Compliance.png'],
    status: 'APPROVED',
    sales_owner: 'Dr. Sarah Lin',
    reviewer_name: 'Amara Wanjiku',
    reviewer_id: 'rev-amara',
    reviewer_role: 'PLATFORM_ADMIN',
    decision: 'APPROVE',
    reason: 'All compliance certificates verified. Approved for live multi-branch operations.',
    review_notes: 'All compliance certificates verified. Approved for live multi-branch operations.',
    rejection_reason: null,
    submitted_by: 'Dr. Sarah Lin',
    invited_at: hoursAgo(24 * 16),
    registered_at: hoursAgo(24 * 14),
    under_review_at: hoursAgo(24 * 13 + 12),
    decided_at: hoursAgo(24 * 13),
    provisioned_at: hoursAgo(24 * 13),
    activated_at: hoursAgo(24 * 12),
    first_activity_at: hoursAgo(24 * 11),
    trial_starts_at: hoursAgo(24 * 13),
    trial_ends_at: daysFromNow(17),
    submitted_at: hoursAgo(24 * 14),
    reviewed_at: hoursAgo(24 * 13),
    updated_at: hoursAgo(24 * 12),
    terms_acceptance: {
      id: 'terms-2003',
      schoolId: '10000001-0000-4000-8000-000000000001',
      userId: 'user-acacia-admin',
      acceptedByName: 'Amara Wanjiku',
      termsVersion: CURRENT_TERMS_VERSION,
      dpaVersion: CURRENT_DPA_VERSION,
      acceptedAt: hoursAgo(24 * 14),
      ip: '197.232.10.5',
    },
    provisioning_job: {
      id: 'prov-2003',
      approvalId: 'school-appr-2003',
      schoolId: '10000001-0000-4000-8000-000000000001',
      status: 'COMPLETED',
      attempts: 1,
      lastRunAt: hoursAgo(24 * 13),
      steps: createInitialProvisioningSteps([
        'CORE_ACADEMICS',
        'FINANCE_WALLETS',
        'BOARDING',
        'TRANSPORT',
        'LIBRARY',
      ]).map((step) => ({
        ...step,
        status: 'COMPLETED',
        updatedAt: hoursAgo(24 * 13),
      })),
    },
    onboarding_checklist_completed: [
      'school_profile',
      'classes',
      'import_students_staff',
      'setup_fees',
      'invite_teachers_parents',
    ],
  },
];

const SEED_EVENTS: ApprovalEvent[] = [
  {
    id: 'evt-2001-1',
    approvalId: 'school-appr-2001',
    fromStatus: null,
    toStatus: 'INVITED',
    actor: 'Dr. Sarah Lin',
    actorRole: 'SYSTEM',
    action: 'INVITED',
    note: 'Single-use registration invite dispatched upon demo approval.',
    at: hoursAgo(18),
  },
  {
    id: 'evt-2001-2',
    approvalId: 'school-appr-2001',
    fromStatus: 'INVITED',
    toStatus: 'REGISTERED',
    actor: 'Grace Muthoni',
    actorRole: 'SCHOOL_APPLICANT',
    action: 'REGISTERED',
    note: 'Completed invite registration with verified email/phone OTP, 3 documents, and DPA v2026.1.',
    at: hoursAgo(5),
  },
  {
    id: 'evt-2002-1',
    approvalId: 'school-appr-2002',
    fromStatus: 'REGISTERED',
    toStatus: 'UNDER_REVIEW',
    actor: 'Amara Wanjiku',
    actorRole: 'PLATFORM_REVIEWER',
    action: 'STATUS_CHANGE',
    note: 'Started 6-point verification checklist.',
    at: hoursAgo(14),
  },
  {
    id: 'evt-2004-1',
    approvalId: 'school-appr-2004',
    fromStatus: 'UNDER_REVIEW',
    toStatus: 'INFO_REQUESTED',
    actor: 'Amara Wanjiku',
    actorRole: 'PLATFORM_REVIEWER',
    action: 'INFO_REQUESTED',
    note: 'Requested clearer authorization letter on school letterhead. SLA clock paused (7-day reply target).',
    at: hoursAgo(48),
  },
  {
    id: 'evt-2003-1',
    approvalId: 'school-appr-2003',
    fromStatus: 'UNDER_REVIEW',
    toStatus: 'APPROVED',
    actor: 'Amara Wanjiku',
    actorRole: 'PLATFORM_ADMIN',
    action: 'APPROVED',
    note: 'Approved and provisioned live multi-branch workspace.',
    at: hoursAgo(24 * 13),
  },
];

const SEED_COMMS: ApprovalCommunicationEntry[] = [
  {
    id: 'comm-2001-1',
    approvalId: 'school-appr-2001',
    channel: 'EMAIL',
    template: 'Registration Received & Pending-Approval Access',
    recipient: 'principal@kilimaniheritage.ac.ke',
    summary:
      'Confirmed receipt of registration for Kilimani Heritage School; guided setup access granted while verification runs (1–2 business days).',
    sentAt: hoursAgo(5),
  },
  {
    id: 'comm-2004-1',
    approvalId: 'school-appr-2004',
    channel: 'EMAIL',
    template: 'Action Required: Additional Document Requested',
    recipient: 'principal@coastalacademy.ac.ke',
    summary: 'Requested signed Principal authorization letter within 7 days.',
    sentAt: hoursAgo(48),
  },
  {
    id: 'comm-2004-2',
    approvalId: 'school-appr-2004',
    channel: 'WHATSAPP',
    template: 'Quick Clarification Alert',
    recipient: '+254720554433',
    summary: 'WhatsApp alert notifying school admin to re-upload authorization letter.',
    sentAt: hoursAgo(47),
  },
];

let memoryApprovalsFallback: SchoolApprovalRecord[] = [];
let memoryInvitesFallback: RegistrationInvite[] = [...SEED_INVITES];
let memoryEventsFallback: ApprovalEvent[] = [...SEED_EVENTS];
let memoryCommsFallback: ApprovalCommunicationEntry[] = [...SEED_COMMS];

function normalizeApprovalRecord(
  item: SchoolApprovalRecord & { status?: string }
): SchoolApprovalRecord {
  // Keep explicit APPROVED intact for legacy test fixtures; normalize PENDING_APPROVAL/CHANGES_REQUESTED
  const rawStatus = item.status;
  const status: SchoolApprovalStatus =
    rawStatus === 'PENDING_APPROVAL'
      ? 'REGISTERED'
      : rawStatus === 'CHANGES_REQUESTED'
        ? 'INFO_REQUESTED'
        : normalizeApprovalStatus(rawStatus);

  const docs = buildDefaultDocs({ ...item, status });
  const checklist = buildDefaultChecklist({ ...item, status }, docs);

  return {
    ...item,
    status,
    documents: docs,
    documents_count: docs.length || item.documents_count,
    document_names: docs.length > 0 ? docs.map((d) => d.fileName) : item.document_names,
    checklist,
    selected_modules:
      item.selected_modules && item.selected_modules.length > 0
        ? item.selected_modules
        : ['CORE_ACADEMICS', 'FINANCE_WALLETS'],
    sales_owner: item.sales_owner ?? item.submitted_by ?? null,
    email_verified: item.email_verified ?? true,
    phone_verified: item.phone_verified ?? true,
    sla_paused_ms: item.sla_paused_ms ?? 0,
    can_reapply: item.can_reapply ?? true,
  };
}

memoryApprovalsFallback = SEED_SCHOOL_APPROVALS.map(normalizeApprovalRecord);

function readStore(): SchoolApprovalRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return memoryApprovalsFallback.map(normalizeApprovalRecord);
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = SEED_SCHOOL_APPROVALS.map(normalizeApprovalRecord);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed as Array<SchoolApprovalRecord & { status?: string }>).map(normalizeApprovalRecord)
      : SEED_SCHOOL_APPROVALS.map(normalizeApprovalRecord);
  } catch {
    return memoryApprovalsFallback.map(normalizeApprovalRecord);
  }
}

function writeStore(items: SchoolApprovalRecord[]): void {
  const normalized = items.map(normalizeApprovalRecord);
  memoryApprovalsFallback = normalized;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

function readInvitesStore(): RegistrationInvite[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [...memoryInvitesFallback];
    }
    const raw = window.localStorage.getItem(INVITES_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(INVITES_STORAGE_KEY, JSON.stringify(SEED_INVITES));
      return [...SEED_INVITES];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as RegistrationInvite[]) : [...SEED_INVITES];
  } catch {
    return [...memoryInvitesFallback];
  }
}

function writeInvitesStore(items: RegistrationInvite[]): void {
  memoryInvitesFallback = items;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(INVITES_STORAGE_KEY, JSON.stringify(items));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function readEventsStore(): ApprovalEvent[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [...memoryEventsFallback];
    }
    const raw = window.localStorage.getItem(EVENTS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(SEED_EVENTS));
      return [...SEED_EVENTS];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ApprovalEvent[]) : [...SEED_EVENTS];
  } catch {
    return [...memoryEventsFallback];
  }
}

function writeEventsStore(items: ApprovalEvent[]): void {
  memoryEventsFallback = items;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(items));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function readCommsStore(): ApprovalCommunicationEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [...memoryCommsFallback];
    }
    const raw = window.localStorage.getItem(COMMS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(COMMS_STORAGE_KEY, JSON.stringify(SEED_COMMS));
      return [...SEED_COMMS];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ApprovalCommunicationEntry[]) : [...SEED_COMMS];
  } catch {
    return [...memoryCommsFallback];
  }
}

function writeCommsStore(items: ApprovalCommunicationEntry[]): void {
  memoryCommsFallback = items;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(COMMS_STORAGE_KEY, JSON.stringify(items));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function appendApprovalEvent(event: Omit<ApprovalEvent, 'id' | 'at'> & { at?: string }): ApprovalEvent {
  const created: ApprovalEvent = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    at: event.at ?? new Date().toISOString(),
    ...event,
  };
  const existing = readEventsStore();
  writeEventsStore([created, ...existing]);
  return created;
}

export function listApprovalEvents(approvalId?: string): ApprovalEvent[] {
  const all = readEventsStore();
  const filtered = approvalId ? all.filter((e) => e.approvalId === approvalId) : all;
  return filtered.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

export function appendApprovalCommunication(
  entry: Omit<ApprovalCommunicationEntry, 'id' | 'sentAt'> & { sentAt?: string }
): ApprovalCommunicationEntry {
  const created: ApprovalCommunicationEntry = {
    id: `comm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sentAt: entry.sentAt ?? new Date().toISOString(),
    ...entry,
  };
  const existing = readCommsStore();
  writeCommsStore([created, ...existing]);
  return created;
}

export function listApprovalCommunications(approvalId?: string): ApprovalCommunicationEntry[] {
  const all = readCommsStore();
  const filtered = approvalId ? all.filter((c) => c.approvalId === approvalId) : all;
  return filtered.sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime());
}

export function listSchoolApprovals(): SchoolApprovalRecord[] {
  return readStore().sort(
    (a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()
  );
}

export function getSchoolApprovalById(id: string): SchoolApprovalRecord | null {
  return readStore().find((item) => item.id === id) ?? null;
}

export function getSchoolApprovalByTenantId(tenantId: string): SchoolApprovalRecord | null {
  return readStore().find((item) => item.tenant_id === tenantId) ?? null;
}

export function listRegistrationInvites(): RegistrationInvite[] {
  return readInvitesStore().sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function validateRegistrationInvite(
  token: string
):
  | { status: 'VALID'; invite: RegistrationInvite; demoRequest: DemoRequest | null }
  | { status: 'USED' | 'EXPIRED' | 'NOT_FOUND'; invite: RegistrationInvite | null; demoRequest: DemoRequest | null } {
  const clean = token.trim();
  if (!clean) {
    return { status: 'NOT_FOUND', invite: null, demoRequest: null };
  }
  const hash = hashTokenSync(clean);
  const invite =
    readInvitesStore().find(
      (item) => item.token.toLowerCase() === clean.toLowerCase() || item.tokenHash === hash
    ) ?? null;
  if (!invite) {
    return { status: 'NOT_FOUND', invite: null, demoRequest: null };
  }
  const demoRequest = getDemoRequestById(invite.demoRequestId);
  if (invite.usedAt) {
    return { status: 'USED', invite, demoRequest };
  }
  if (invite.expiredAt || new Date(invite.expiresAt).getTime() < Date.now()) {
    return { status: 'EXPIRED', invite, demoRequest };
  }
  return { status: 'VALID', invite, demoRequest };
}

export function issueRegistrationInvite(input: {
  demoRequestId: string;
  actor: string;
  actorRole?: ReviewerRole;
  expiryDays?: number;
}): { invite: RegistrationInvite; approval: SchoolApprovalRecord } {
  const demo = getDemoRequestById(input.demoRequestId);
  if (!demo) {
    throw new Error('Source demo request not found.');
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const expiryDays = input.expiryDays ?? 30;
  const expiresAt = new Date(now.getTime() + expiryDays * 24 * 60 * 60 * 1000).toISOString();
  const shortPrefix = demo.school_name
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 6)
    .toUpperCase();
  const token = `INV-${shortPrefix || 'SCHOOL'}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const invites = readInvitesStore().map((item) =>
    item.demoRequestId === demo.id && !item.usedAt && !item.expiredAt
      ? { ...item, expiredAt: nowIso }
      : item
  );

  const invite: RegistrationInvite = {
    id: `inv-${Date.now()}`,
    token,
    tokenHash: hashTokenSync(token),
    demoRequestId: demo.id,
    schoolName: demo.school_name,
    recipientName: `${demo.first_name} ${demo.last_name}`.trim(),
    recipientEmail: demo.email,
    recipientPhone: null,
    salesOwner: demo.sales_owner ?? demo.assigned_specialist ?? input.actor,
    createdAt: nowIso,
    expiresAt,
    usedAt: null,
    expiredAt: null,
    remindersSent: [],
  };
  writeInvitesStore([invite, ...invites]);
  attachInviteToDemoRequest(demo.id, invite.id);

  const approvals = readStore();
  const existing = approvals.find((a) => a.demo_request_id === demo.id);
  const slug = demo.school_name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const approval: SchoolApprovalRecord = existing
    ? {
        ...existing,
        invite_id: invite.id,
        status: existing.status === 'EXPIRED' ? 'INVITED' : existing.status,
        invited_at: nowIso,
        updated_at: nowIso,
      }
    : normalizeApprovalRecord({
        id: `school-appr-${Date.now()}`,
        tenant_id: `pending-tenant-${slug || Date.now()}`,
        demo_request_id: demo.id,
        invite_id: invite.id,
        school_name: demo.school_name,
        school_slug: slug || `school-${Date.now()}`,
        school_code: `SCH-${shortPrefix.slice(0, 3) || 'NEW'}-${new Date().getFullYear()}`,
        school_type: 'STANDALONE',
        requested_status: 'TRIAL',
        branch_count: 1,
        admin_name: `${demo.first_name} ${demo.last_name}`.trim(),
        admin_email: demo.email,
        official_phone: '+254700000000',
        school_email: demo.email,
        county: 'Pending registration',
        documents_count: 0,
        document_names: [],
        status: 'INVITED',
        sales_owner: demo.sales_owner ?? demo.assigned_specialist ?? input.actor,
        reviewer_name: null,
        review_notes: null,
        rejection_reason: null,
        submitted_by: demo.sales_owner ?? demo.assigned_specialist ?? input.actor,
        invited_at: nowIso,
        submitted_at: nowIso,
        reviewed_at: null,
        updated_at: nowIso,
      });

  const nextApprovals = existing
    ? approvals.map((a) => (a.id === approval.id ? approval : a))
    : [approval, ...approvals];
  writeStore(nextApprovals);

  appendApprovalEvent({
    approvalId: approval.id,
    fromStatus: existing?.status ?? null,
    toStatus: approval.status,
    actor: input.actor,
    actorRole: input.actorRole ?? 'PLATFORM_ADMIN',
    action: 'INVITED',
    note: `Issued single-use registration link expiring ${expiresAt.slice(0, 10)}.`,
  });

  appendApprovalCommunication({
    approvalId: approval.id,
    channel: 'EMAIL',
    template: 'School Self-Registration Invite Link',
    recipient: demo.email,
    summary: `Single-use invite link (/register?token=${invite.token}) sent to ${invite.recipientName} (expires in ${expiryDays} days).`,
  });

  return { invite, approval };
}

export function sendInviteReminder(
  inviteId: string,
  dayMilestone: 3 | 7,
  channel: ApprovalCommunicationChannel,
  actor: string
): RegistrationInvite {
  const invites = readInvitesStore();
  const target = invites.find((i) => i.id === inviteId);
  if (!target) {
    throw new Error('Registration invite not found.');
  }
  const now = new Date().toISOString();
  const updated: RegistrationInvite = {
    ...target,
    remindersSent: [...target.remindersSent, { dayMilestone, channel, sentAt: now }],
  };
  writeInvitesStore(invites.map((i) => (i.id === inviteId ? updated : i)));

  const approval = readStore().find((a) => a.invite_id === inviteId || a.demo_request_id === target.demoRequestId);
  if (approval) {
    appendApprovalEvent({
      approvalId: approval.id,
      fromStatus: approval.status,
      toStatus: approval.status,
      actor,
      actorRole: 'PLATFORM_REVIEWER',
      action: 'REMINDER_SENT',
      note: `Sent Day ${dayMilestone} registration reminder via ${channel}.`,
    });
    appendApprovalCommunication({
      approvalId: approval.id,
      channel,
      template: `Day ${dayMilestone} Incomplete Registration Reminder`,
      recipient: channel === 'EMAIL' ? target.recipientEmail : target.recipientPhone || target.recipientEmail,
      summary: `Day ${dayMilestone} reminder dispatched to complete registration for ${target.schoolName}.`,
    });
  }
  return updated;
}

export function submitInviteRegistration(input: {
  token?: string;
  schoolName: string;
  schoolSlug?: string;
  schoolCode?: string;
  schoolType: 'STANDALONE' | 'MULTI_BRANCH';
  ownershipType?: SchoolOwnershipType;
  branchCount?: number;
  moeRegistrationNo: string;
  schoolLevel: string;
  county: string;
  physicalAddress: string;
  adminName: string;
  adminEmail: string;
  officialPhone: string;
  schoolEmail: string;
  selectedModules: SchoolPlanModuleKey[];
  documents: Array<{
    type: SchoolDocumentType;
    label: string;
    fileName: string;
    fileUrl: string;
    mimeType?: string;
    size?: number;
  }>;
  emailVerified: boolean;
  phoneVerified: boolean;
  termsVersion?: string;
  dpaVersion?: string;
  ip?: string;
}): { approval: SchoolApprovalRecord; invite: RegistrationInvite | null } {
  const now = new Date().toISOString();
  let consumedInvite: RegistrationInvite | null = null;
  let demoRequest: DemoRequest | null = null;

  if (input.token && input.token.trim()) {
    const check = validateRegistrationInvite(input.token);
    if (check.status !== 'VALID') {
      throw new Error(
        check.status === 'USED'
          ? 'This registration link has already been used.'
          : check.status === 'EXPIRED'
            ? 'This registration link has expired. Request a new invite from your onboarding specialist.'
            : 'Invalid registration invite token.'
      );
    }
    consumedInvite = { ...check.invite, usedAt: now };
    demoRequest = check.demoRequest;
    const invites = readInvitesStore().map((i) => (i.id === consumedInvite!.id ? consumedInvite! : i));
    writeInvitesStore(invites);
  }

  const approvals = readStore();
  const existing = consumedInvite
    ? approvals.find(
        (a) => a.invite_id === consumedInvite!.id || a.demo_request_id === consumedInvite!.demoRequestId
      )
    : undefined;

  const approvalId = existing?.id ?? `school-appr-${Date.now()}`;
  const slug =
    input.schoolSlug?.trim() ||
    input.schoolName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  const tenantId = existing?.tenant_id ?? `pending-tenant-${slug || Date.now()}`;

  const docEntries: SchoolDocumentVerification[] = input.documents.map((doc, idx) => ({
    id: `${approvalId}-doc-${Date.now()}-${idx + 1}`,
    approvalId,
    type: doc.type,
    label: doc.label,
    fileName: doc.fileName,
    fileUrl: doc.fileUrl || createSamplePngDataUrl(doc.fileName),
    mimeType: doc.mimeType ?? 'image/png',
    size: doc.size ?? 128000,
    status: 'PENDING',
    verifiedBy: null,
    verifiedAt: null,
    rejectionNote: null,
  }));

  const terms: TermsAcceptance = {
    id: `terms-${Date.now()}`,
    schoolId: tenantId,
    userId: `reg-${Date.now()}`,
    acceptedByName: input.adminName.trim(),
    termsVersion: input.termsVersion ?? CURRENT_TERMS_VERSION,
    dpaVersion: input.dpaVersion ?? CURRENT_DPA_VERSION,
    acceptedAt: now,
    ip: input.ip ?? '102.68.79.104',
  };

  const created = normalizeApprovalRecord({
    id: approvalId,
    tenant_id: tenantId,
    demo_request_id: demoRequest?.id ?? consumedInvite?.demoRequestId ?? existing?.demo_request_id ?? null,
    invite_id: consumedInvite?.id ?? existing?.invite_id ?? null,
    school_name: input.schoolName.trim(),
    school_slug: slug,
    school_code:
      input.schoolCode?.trim() ||
      existing?.school_code ||
      `SCH-${slug.slice(0, 3).toUpperCase() || 'NEW'}-${new Date().getFullYear()}`,
    school_type: input.schoolType,
    ownership_type: input.ownershipType ?? existing?.ownership_type ?? 'private',
    requested_status: 'TRIAL',
    branch_count: input.branchCount ?? (input.schoolType === 'MULTI_BRANCH' ? 2 : 1),
    admin_name: input.adminName.trim(),
    admin_email: input.adminEmail.trim().toLowerCase(),
    official_phone: input.officialPhone.trim(),
    school_email: input.schoolEmail.trim().toLowerCase(),
    county: input.county.trim(),
    moe_registration_no: input.moeRegistrationNo.trim(),
    school_level: input.schoolLevel.trim(),
    physical_address: input.physicalAddress.trim(),
    selected_modules: Array.from(
      new Set<SchoolPlanModuleKey>(['CORE_ACADEMICS', 'FINANCE_WALLETS', ...input.selectedModules])
    ),
    email_verified: input.emailVerified,
    phone_verified: input.phoneVerified,
    documents_count: docEntries.length,
    document_names: docEntries.map((d) => d.fileName),
    documents: docEntries,
    status: 'REGISTERED',
    sales_owner:
      consumedInvite?.salesOwner ?? demoRequest?.sales_owner ?? existing?.sales_owner ?? 'Dr. Sarah Lin',
    reviewer_name: null,
    reviewer_id: null,
    reviewer_role: null,
    decision: null,
    reason: null,
    review_notes: null,
    rejection_reason: null,
    submitted_by:
      consumedInvite?.salesOwner ?? demoRequest?.sales_owner ?? existing?.submitted_by ?? 'Self-registration',
    invited_at: consumedInvite?.createdAt ?? existing?.invited_at ?? now,
    registered_at: now,
    submitted_at: now,
    reviewed_at: null,
    updated_at: now,
    terms_acceptance: terms,
    checklist: {
      identityVerified: false,
      moeNumber: input.moeRegistrationNo.trim(),
      schoolLevel: input.schoolLevel.trim(),
      physicalAddress: input.physicalAddress.trim(),
      documentsVerified: false,
      duplicatesChecked: false,
      emailOtpVerified: input.emailVerified,
      phoneOtpVerified: input.phoneVerified,
      highRiskPhoneCallCompleted: false,
      consistencyVerified: false,
      termsDpaVerified: true,
    },
  });

  const nextApprovals = existing
    ? approvals.map((a) => (a.id === created.id ? created : a))
    : [created, ...approvals];
  writeStore(nextApprovals);

  appendApprovalEvent({
    approvalId: created.id,
    fromStatus: existing?.status ?? null,
    toStatus: 'REGISTERED',
    actor: created.admin_name,
    actorRole: 'SCHOOL_APPLICANT',
    action: 'REGISTERED',
    note: `School submitted registration (${docEntries.length} documents, Email/Phone OTP verified=${
      input.emailVerified && input.phoneVerified
    }, DPA ${terms.dpaVersion}). Pending-approval mode enabled.`,
  });

  appendApprovalCommunication({
    approvalId: created.id,
    channel: 'EMAIL',
    template: 'Registration Received · Pending-Approval Access Active',
    recipient: created.admin_email,
    summary:
      'Registration received. You can configure school profile, classes, staff, and fee drafts while review completes in 1–2 business days.',
  });
  appendApprovalCommunication({
    approvalId: created.id,
    channel: 'SMS',
    template: 'Registration Confirmation SMS',
    recipient: created.official_phone,
    summary: `Darasa360: Registration received for ${created.school_name}. Review takes 1-2 business days.`,
  });

  return { approval: created, invite: consumedInvite };
}

export function createSchoolApproval(input: {
  tenantId: string;
  schoolName: string;
  schoolSlug: string;
  schoolCode: string;
  schoolType: 'STANDALONE' | 'MULTI_BRANCH';
  ownershipType?: SchoolOwnershipType;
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
  demoRequestId?: string | null;
  selectedModules?: SchoolPlanModuleKey[];
  moeRegistrationNo?: string;
}): SchoolApprovalRecord {
  const existing = readStore().filter((item) => item.tenant_id !== input.tenantId);
  const now = new Date().toISOString();
  const approvalId = `school-appr-${Date.now()}`;
  const created = normalizeApprovalRecord({
    id: approvalId,
    tenant_id: input.tenantId,
    demo_request_id: input.demoRequestId ?? null,
    school_name: input.schoolName,
    school_slug: input.schoolSlug,
    school_code: input.schoolCode || 'PENDING',
    school_type: input.schoolType,
    ownership_type: input.ownershipType ?? 'private',
    requested_status: input.requestedStatus,
    branch_count: input.branchCount,
    admin_name: input.adminName,
    admin_email: input.adminEmail,
    official_phone: input.officialPhone,
    school_email: input.schoolEmail,
    county: input.county || 'Unspecified',
    moe_registration_no: input.moeRegistrationNo ?? '',
    selected_modules: input.selectedModules ?? ['CORE_ACADEMICS', 'FINANCE_WALLETS'],
    documents_count: input.documentsCount,
    document_names: input.documentNames,
    status: 'REGISTERED',
    sales_owner: input.submittedBy ?? null,
    reviewer_name: null,
    review_notes: null,
    rejection_reason: null,
    submitted_by: input.submittedBy ?? null,
    registered_at: now,
    submitted_at: now,
    reviewed_at: null,
    updated_at: now,
    terms_acceptance: {
      id: `terms-${Date.now()}`,
      schoolId: input.tenantId,
      userId: 'onboarding-admin',
      acceptedByName: input.adminName,
      termsVersion: CURRENT_TERMS_VERSION,
      dpaVersion: CURRENT_DPA_VERSION,
      acceptedAt: now,
      ip: '102.68.79.104',
    },
  });
  writeStore([created, ...existing]);

  appendApprovalEvent({
    approvalId: created.id,
    fromStatus: null,
    toStatus: 'REGISTERED',
    actor: input.submittedBy || input.adminName,
    actorRole: 'SCHOOL_APPLICANT',
    action: 'REGISTERED',
    note: `Submitted onboarding packet with ${input.documentsCount} compliance document(s).`,
  });

  return created;
}

export function resubmitSchoolApproval(
  approvalId: string,
  input: {
    note: string;
    actor: string;
    updatedDocuments?: Array<{
      type: SchoolDocumentType;
      label: string;
      fileName: string;
      fileUrl: string;
      mimeType?: string;
      size?: number;
    }>;
  }
): SchoolApprovalRecord {
  const items = readStore();
  const target = items.find((item) => item.id === approvalId);
  if (!target) {
    throw new Error('School approval record not found.');
  }
  const normStatus = normalizeApprovalStatus(target.status);
  if (normStatus !== 'INFO_REQUESTED' && normStatus !== 'RETURNED') {
    throw new Error('Only Info requested or Returned applications can be resubmitted.');
  }

  const now = new Date().toISOString();
  const pausedDelta = target.sla_paused_at
    ? Math.max(0, Date.now() - new Date(target.sla_paused_at).getTime())
    : 0;

  let docs = target.documents ?? [];
  if (input.updatedDocuments && input.updatedDocuments.length > 0) {
    const newDocs: SchoolDocumentVerification[] = input.updatedDocuments.map((d, idx) => ({
      id: `${approvalId}-doc-${Date.now()}-${idx + 1}`,
      approvalId,
      type: d.type,
      label: d.label,
      fileName: d.fileName,
      fileUrl: d.fileUrl || createSamplePngDataUrl(d.fileName),
      mimeType: d.mimeType ?? 'image/png',
      size: d.size ?? 128000,
      status: 'PENDING',
      verifiedBy: null,
      verifiedAt: null,
      rejectionNote: null,
    }));
    const replacedTypes = new Set(newDocs.map((d) => d.type));
    docs = [...docs.filter((d) => !replacedTypes.has(d.type)), ...newDocs];
  }

  const updated = normalizeApprovalRecord({
    ...target,
    status: 'RESUBMITTED',
    documents: docs,
    documents_count: docs.length,
    document_names: docs.map((d) => d.fileName),
    resubmitted_at: now,
    sla_paused_at: null,
    sla_paused_ms: (target.sla_paused_ms ?? 0) + pausedDelta,
    review_notes: input.note.trim() || target.review_notes,
    updated_at: now,
  });

  writeStore(items.map((item) => (item.id === approvalId ? updated : item)));

  appendApprovalEvent({
    approvalId,
    fromStatus: target.status,
    toStatus: 'RESUBMITTED',
    actor: input.actor,
    actorRole: 'SCHOOL_APPLICANT',
    action: 'RESUBMITTED',
    note: input.note.trim() || 'School submitted requested clarifications and documents.',
  });

  appendApprovalCommunication({
    approvalId,
    channel: 'EMAIL',
    template: 'Resubmission Received',
    recipient: updated.admin_email,
    summary: `Resubmission logged for ${updated.school_name}; queued for reviewer follow-up.`,
  });

  return updated;
}

export function verifySchoolDocument(
  approvalId: string,
  documentId: string,
  status: SchoolDocumentStatus,
  reviewerName: string,
  reviewerRole: ReviewerRole,
  note?: string
): SchoolApprovalRecord {
  const items = readStore();
  const target = items.find((i) => i.id === approvalId);
  if (!target) {
    throw new Error('School approval record not found.');
  }
  const now = new Date().toISOString();
  const nextDocs = (target.documents ?? []).map((doc) => {
    if (doc.id !== documentId) return doc;
    return {
      ...doc,
      status,
      verifiedBy: reviewerName,
      verifiedAt: now,
      rejectionNote: status === 'REJECTED' ? (note?.trim() || 'Document rejected during verification.') : null,
    };
  });

  const targetDoc = nextDocs.find((d) => d.id === documentId);
  const allVerified = nextDocs.length >= 2 && nextDocs.every((d) => d.status === 'VERIFIED');

  const updated = normalizeApprovalRecord({
    ...target,
    documents: nextDocs,
    checklist: {
      ...(target.checklist ?? buildDefaultChecklist(target, nextDocs)),
      documentsVerified: allVerified,
    },
    updated_at: now,
  });

  writeStore(items.map((i) => (i.id === approvalId ? updated : i)));

  if (targetDoc) {
    appendApprovalEvent({
      approvalId,
      fromStatus: updated.status,
      toStatus: updated.status,
      actor: reviewerName,
      actorRole: reviewerRole,
      action: status === 'REJECTED' ? 'DOC_REJECTED' : 'DOC_VERIFIED',
      note:
        status === 'REJECTED'
          ? `Rejected document ${targetDoc.fileName}: ${targetDoc.rejectionNote}`
          : `Verified document ${targetDoc.fileName}.`,
    });
  }

  return updated;
}

export function logApprovalDocumentView(
  approvalId: string,
  fileName: string,
  reviewerName: string,
  reviewerRole: ReviewerRole
): void {
  const approval = getSchoolApprovalById(approvalId);
  appendApprovalEvent({
    approvalId,
    fromStatus: approval?.status ?? null,
    toStatus: approval?.status ?? null,
    actor: reviewerName,
    actorRole: reviewerRole,
    action: 'DOC_VIEWED',
    note: `Opened and inspected document: ${fileName}.`,
  });
}

export function updateReviewerChecklist(
  approvalId: string,
  patch: Partial<ReviewerChecklistState>,
  reviewerName: string,
  reviewerRole: ReviewerRole
): SchoolApprovalRecord {
  const items = readStore();
  const target = items.find((i) => i.id === approvalId);
  if (!target) {
    throw new Error('School approval record not found.');
  }
  const now = new Date().toISOString();
  const nextChecklist: ReviewerChecklistState = {
    ...(target.checklist ?? buildDefaultChecklist(target, target.documents ?? [])),
    ...patch,
  };
  const updated = normalizeApprovalRecord({
    ...target,
    moe_registration_no: nextChecklist.moeNumber || target.moe_registration_no,
    school_level: nextChecklist.schoolLevel || target.school_level,
    physical_address: nextChecklist.physicalAddress || target.physical_address,
    checklist: nextChecklist,
    reviewer_name: target.reviewer_name ?? reviewerName,
    reviewer_role: reviewerRole,
    updated_at: now,
  });
  writeStore(items.map((i) => (i.id === approvalId ? updated : i)));
  return updated;
}

export function detectDuplicateSchools(
  record: SchoolApprovalRecord,
  allApprovals: SchoolApprovalRecord[],
  directorySchools: SchoolDirectoryEntry[]
): DuplicateMatch[] {
  const norm = (val?: string | null) => (val ?? '').trim().toLowerCase();
  const domainOf = (email?: string | null) => {
    const clean = norm(email);
    const domain = clean.includes('@') ? clean.split('@')[1] : '';
    const generic = new Set(['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com']);
    return domain && !generic.has(domain) ? domain : '';
  };

  const targetName = norm(record.school_name);
  const targetCounty = norm(record.county);
  const targetPhone = norm(record.official_phone).replace(/\s+/g, '');
  const targetDomain = domainOf(record.school_email) || domainOf(record.admin_email);
  const targetMoe = norm(record.moe_registration_no);

  const matches: DuplicateMatch[] = [];

  for (const other of allApprovals) {
    if (other.id === record.id || other.tenant_id === record.tenant_id) continue;
    const reasons: string[] = [];
    if (targetName && norm(other.school_name) === targetName && norm(other.county) === targetCounty) {
      reasons.push('Same school name & county');
    }
    if (targetPhone && norm(other.official_phone).replace(/\s+/g, '') === targetPhone) {
      reasons.push('Matching official phone');
    }
    const otherDomain = domainOf(other.school_email) || domainOf(other.admin_email);
    if (targetDomain && otherDomain && targetDomain === otherDomain) {
      reasons.push(`Shared domain (${targetDomain})`);
    }
    if (targetMoe && norm(other.moe_registration_no) === targetMoe) {
      reasons.push(`Matching MOE/NEMIS no. (${record.moe_registration_no})`);
    }
    if (reasons.length > 0) {
      matches.push({
        matchId: other.id,
        schoolName: other.school_name,
        county: other.county,
        reasons,
      });
    }
  }

  for (const entry of directorySchools) {
    if (entry.school_id === record.tenant_id) continue;
    const reasons: string[] = [];
    if (targetName && norm(entry.school_name) === targetName) {
      reasons.push('Same school name in directory');
    }
    if (targetDomain && norm(entry.school_domain) === targetDomain) {
      reasons.push(`Matching domain (${entry.school_domain})`);
    }
    if (reasons.length > 0 && !matches.some((m) => norm(m.schoolName) === norm(entry.school_name))) {
      matches.push({
        matchId: entry.school_id,
        schoolName: entry.school_name,
        county: 'Directory workspace',
        reasons,
      });
    }
  }

  return matches;
}

export function checkReviewerConflictOfInterest(
  record: SchoolApprovalRecord,
  reviewerName: string,
  reviewerRole: ReviewerRole,
  overrideReason?: string
): { hasConflict: boolean; allowed: boolean; message: string | null } {
  const norm = (val?: string | null) => (val ?? '').trim().toLowerCase();
  const reviewer = norm(reviewerName);
  const leadOwner = norm(record.sales_owner || record.submitted_by);

  if (!reviewer || !leadOwner || reviewer !== leadOwner) {
    return { hasConflict: false, allowed: true, message: null };
  }

  if (reviewerRole !== 'PLATFORM_ADMIN') {
    return {
      hasConflict: true,
      allowed: false,
      message: `Separation of duties: ${reviewerName} brought in this lead and cannot approve their own deal. Assign another reviewer or escalate to a Platform Admin.`,
    };
  }

  if (!overrideReason?.trim()) {
    return {
      hasConflict: true,
      allowed: false,
      message: `Conflict of interest: ${reviewerName} is recorded as the lead owner. Enter a Platform Admin override justification to proceed.`,
    };
  }

  return {
    hasConflict: true,
    allowed: true,
    message: null,
  };
}

export function runSchoolProvisioning(
  approvalId: string,
  options: {
    actor: string;
    actorRole?: ReviewerRole;
    simulateFailureStepKey?: ProvisioningStepKey | null;
  }
): SchoolApprovalRecord {
  const items = readStore();
  const target = items.find((i) => i.id === approvalId);
  if (!target) {
    throw new Error('School approval record not found.');
  }

  const now = new Date().toISOString();
  const selectedModules =
    target.selected_modules && target.selected_modules.length > 0
      ? target.selected_modules
      : (['CORE_ACADEMICS', 'FINANCE_WALLETS'] as SchoolPlanModuleKey[]);

  const existingJob = target.provisioning_job;
  const baseSteps =
    existingJob?.steps && existingJob.steps.length === 7
      ? existingJob.steps
      : createInitialProvisioningSteps(selectedModules);

  let failed = false;
  const nextSteps: ProvisioningStep[] = baseSteps.map((step) => {
    // Idempotent: never re-run already COMPLETED steps
    if (step.status === 'COMPLETED') {
      return step;
    }
    if (options.simulateFailureStepKey && step.key === options.simulateFailureStepKey) {
      failed = true;
      return {
        ...step,
        status: 'FAILED',
        updatedAt: now,
        error: `Transient provisioning timeout on ${step.label}. Safe to re-run.`,
      };
    }
    return {
      ...step,
      status: 'COMPLETED',
      updatedAt: now,
      error: null,
    };
  });

  const jobStatus: ProvisioningJob['status'] = failed ? 'PARTIAL_FAILURE' : 'COMPLETED';
  const nextJob: ProvisioningJob = {
    id: existingJob?.id ?? `prov-${Date.now()}`,
    approvalId,
    schoolId: target.tenant_id,
    status: jobStatus,
    attempts: (existingJob?.attempts ?? 0) + 1,
    lastRunAt: now,
    steps: nextSteps,
  };

  if (!failed && target.demo_request_id) {
    markDemoRequestConverted(target.demo_request_id, target.tenant_id);
  }

  const trialStart = target.trial_starts_at ?? now;
  const trialEnd =
    target.trial_ends_at ??
    new Date(Date.now() + DEFAULT_TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const updated = normalizeApprovalRecord({
    ...target,
    status: failed ? 'APPROVED' : 'PROVISIONED',
    provisioned_at: failed ? target.provisioned_at ?? null : target.provisioned_at ?? now,
    trial_starts_at: trialStart,
    trial_ends_at: trialEnd,
    provisioning_job: nextJob,
    updated_at: now,
  });

  writeStore(items.map((i) => (i.id === approvalId ? updated : i)));

  appendApprovalEvent({
    approvalId,
    fromStatus: target.status,
    toStatus: updated.status,
    actor: options.actor,
    actorRole: options.actorRole ?? 'PLATFORM_ADMIN',
    action: existingJob ? 'PROVISIONING_RETRY' : 'PROVISIONED',
    note: failed
      ? `Provisioning run #${nextJob.attempts} partially failed at step ${options.simulateFailureStepKey}; completed steps preserved idempotently.`
      : `Provisioning run #${nextJob.attempts} completed (trial window ${trialStart.slice(0, 10)} → ${trialEnd.slice(0, 10)}, defaults seeded, restrictions lifted, demo marked converted).`,
  });

  if (!failed) {
    appendApprovalCommunication({
      approvalId,
      channel: 'EMAIL',
      template: 'Welcome & Onboarding Checklist',
      recipient: updated.admin_email,
      summary: `Welcome to Darasa360! Your ${DEFAULT_TRIAL_DAYS}-day trial is active. Onboarding checklist: profile, classes, imports, fees, parent/teacher invites.`,
    });
    if (updated.sales_owner) {
      appendApprovalCommunication({
        approvalId,
        channel: 'EMAIL',
        template: 'Lead Owner Conversion Notice',
        recipient: updated.sales_owner,
        summary: `${updated.school_name} was approved & provisioned; source demo request marked converted.`,
      });
    }
  }

  return updated;
}

export function decideSchoolApproval(
  approvalId: string,
  input: {
    decision:
      | 'START_REVIEW'
      | 'APPROVE'
      | 'REQUEST_INFO'
      | 'RETURN'
      | 'REJECT'
      | 'SUSPEND'
      | 'EXPIRE'
      | 'MARK_ACTIVE';
    reviewerName: string;
    reviewerRole: ReviewerRole;
    reason?: string;
    notes?: string;
    canReapply?: boolean;
    adminOverrideReason?: string;
    simulateProvisionFailureStepKey?: ProvisioningStepKey | null;
  }
): SchoolApprovalRecord {
  const items = readStore();
  const target = items.find((i) => i.id === approvalId);
  if (!target) {
    throw new Error('School onboarding approval record could not be found.');
  }

  const trimmedReason = input.reason?.trim() ?? '';
  const trimmedNotes = input.notes?.trim() ?? '';
  const now = new Date().toISOString();

  const needsReason =
    input.decision === 'REQUEST_INFO' ||
    input.decision === 'RETURN' ||
    input.decision === 'REJECT' ||
    input.decision === 'SUSPEND' ||
    input.decision === 'EXPIRE';

  if (needsReason && !trimmedReason) {
    throw new Error('A clear decision reason is required for every non-approval outcome.');
  }

  if (input.decision === 'SUSPEND' && input.reviewerRole !== 'PLATFORM_ADMIN') {
    throw new Error('Only Platform Admins can suspend a school.');
  }

  if (input.decision === 'APPROVE') {
    const conflict = checkReviewerConflictOfInterest(
      target,
      input.reviewerName,
      input.reviewerRole,
      input.adminOverrideReason
    );
    if (!conflict.allowed) {
      throw new Error(conflict.message ?? 'Reviewer conflict of interest check failed.');
    }
    if (conflict.hasConflict && input.adminOverrideReason?.trim()) {
      appendApprovalEvent({
        approvalId,
        fromStatus: target.status,
        toStatus: target.status,
        actor: input.reviewerName,
        actorRole: input.reviewerRole,
        action: 'ADMIN_OVERRIDE',
        note: `Platform Admin override on lead-owner separation of duties: ${input.adminOverrideReason.trim()}`,
      });
    }
  }

  let nextStatus: SchoolApprovalStatus = target.status;
  let action: ApprovalEventAction = 'STATUS_CHANGE';
  let decisionField = target.decision ?? null;
  let slaPausedAt = target.sla_paused_at ?? null;
  let slaPausedMs = target.sla_paused_ms ?? 0;

  // If moving out of INFO_REQUESTED, unpause SLA clock
  if (normalizeApprovalStatus(target.status) === 'INFO_REQUESTED' && slaPausedAt) {
    slaPausedMs += Math.max(0, Date.now() - new Date(slaPausedAt).getTime());
    slaPausedAt = null;
  }

  switch (input.decision) {
    case 'START_REVIEW':
      nextStatus = 'UNDER_REVIEW';
      action = 'STATUS_CHANGE';
      break;
    case 'REQUEST_INFO':
      nextStatus = 'INFO_REQUESTED';
      action = 'INFO_REQUESTED';
      decisionField = 'REQUEST_INFO';
      slaPausedAt = now;
      break;
    case 'RETURN':
      nextStatus = 'RETURNED';
      action = 'RETURNED';
      decisionField = 'RETURN';
      break;
    case 'REJECT':
      nextStatus = 'REJECTED';
      action = 'REJECTED';
      decisionField = 'REJECT';
      break;
    case 'SUSPEND':
      nextStatus = 'SUSPENDED';
      action = 'SUSPENDED';
      decisionField = 'SUSPEND';
      break;
    case 'EXPIRE':
      nextStatus = 'EXPIRED';
      action = 'EXPIRED';
      decisionField = 'EXPIRE';
      break;
    case 'APPROVE':
      nextStatus = 'APPROVED';
      action = 'APPROVED';
      decisionField = 'APPROVE';
      break;
    case 'MARK_ACTIVE':
      nextStatus = 'ACTIVE';
      action = 'STATUS_CHANGE';
      decisionField = 'APPROVE';
      break;
  }

  const updated = normalizeApprovalRecord({
    ...target,
    status: nextStatus,
    reviewer_name: input.reviewerName,
    reviewer_role: input.reviewerRole,
    decision: decisionField,
    reason: needsReason ? trimmedReason : input.decision === 'APPROVE' ? trimmedNotes || 'Verified all 6 checklist criteria.' : target.reason,
    review_notes: trimmedNotes || target.review_notes,
    rejection_reason: needsReason ? trimmedReason : null,
    can_reapply: input.decision === 'REJECT' ? (input.canReapply ?? true) : target.can_reapply,
    under_review_at:
      input.decision === 'START_REVIEW' ? (target.under_review_at ?? now) : target.under_review_at,
    info_requested_at:
      input.decision === 'REQUEST_INFO' ? now : target.info_requested_at,
    info_reply_due_at:
      input.decision === 'REQUEST_INFO'
        ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
        : target.info_reply_due_at,
    sla_paused_at: slaPausedAt,
    sla_paused_ms: slaPausedMs,
    decided_at: input.decision !== 'START_REVIEW' ? now : target.decided_at,
    activated_at: input.decision === 'MARK_ACTIVE' ? now : target.activated_at,
    reviewed_at: now,
    updated_at: now,
  });

  writeStore(items.map((i) => (i.id === approvalId ? updated : i)));

  if (input.decision === 'EXPIRE' && updated.invite_id) {
    const invites = readInvitesStore().map((inv) =>
      inv.id === updated.invite_id ? { ...inv, expiredAt: now } : inv
    );
    writeInvitesStore(invites);
  }

  appendApprovalEvent({
    approvalId,
    fromStatus: target.status,
    toStatus: nextStatus,
    actor: input.reviewerName,
    actorRole: input.reviewerRole,
    action,
    note: trimmedReason || trimmedNotes || `Transitioned status to ${SCHOOL_APPROVAL_STATUS_LABEL[nextStatus]}.`,
  });

  if (input.decision === 'REQUEST_INFO' || input.decision === 'RETURN') {
    appendApprovalCommunication({
      approvalId,
      channel: 'EMAIL',
      template: 'Information Requested (SLA Clock Paused)',
      recipient: updated.admin_email,
      summary: `Action needed within 7 days: ${trimmedReason}`,
    });
    appendApprovalCommunication({
      approvalId,
      channel: 'SMS',
      template: 'Approval Update Alert',
      recipient: updated.official_phone,
      summary: `Darasa360 review update for ${updated.school_name}: ${trimmedReason.slice(0, 90)}`,
    });
  } else if (input.decision === 'REJECT') {
    const reapplyText = (input.canReapply ?? true)
      ? 'You may re-apply once the documented issue is addressed.'
      : 'Re-application is not permitted under this decision.';
    appendApprovalCommunication({
      approvalId,
      channel: 'EMAIL',
      template: 'Respectful Application Decision Notice',
      recipient: updated.admin_email,
      summary: `Decision for ${updated.school_name}: ${trimmedReason}. ${reapplyText}`,
    });
  } else if (input.decision === 'SUSPEND') {
    appendApprovalCommunication({
      approvalId,
      channel: 'EMAIL',
      template: 'Workspace Suspension Notice',
      recipient: updated.admin_email,
      summary: `Workspace suspended by Platform Admin: ${trimmedReason}`,
    });
  } else if (input.decision === 'APPROVE') {
    appendApprovalCommunication({
      approvalId,
      channel: 'EMAIL',
      template: 'School Verification Approved',
      recipient: updated.admin_email,
      summary: `${updated.school_name} passed review. Automatic tenant provisioning started.`,
    });
    return runSchoolProvisioning(approvalId, {
      actor: input.reviewerName,
      actorRole: input.reviewerRole,
      simulateFailureStepKey: input.simulateProvisionFailureStepKey,
    });
  }

  return updated;
}

export function updateSchoolApproval(
  id: string,
  patch: {
    status: SchoolApprovalStatus;
    reviewer_name?: string | null;
    review_notes?: string | null;
    rejection_reason?: string | null;
    reviewer_role?: ReviewerRole;
  }
): SchoolApprovalRecord {
  const normStatus = normalizeApprovalStatus(patch.status);
  const reviewer = patch.reviewer_name ?? 'Platform Admin';
  const role = patch.reviewer_role ?? 'PLATFORM_ADMIN';

  if (normStatus === 'APPROVED') {
    return decideSchoolApproval(id, {
      decision: 'APPROVE',
      reviewerName: reviewer,
      reviewerRole: role,
      notes: patch.review_notes ?? undefined,
      adminOverrideReason: 'Platform Admin direct approval update.',
    });
  }
  if (normStatus === 'REJECTED') {
    return decideSchoolApproval(id, {
      decision: 'REJECT',
      reviewerName: reviewer,
      reviewerRole: role,
      reason: patch.rejection_reason || patch.review_notes || 'Rejected during verification review.',
      notes: patch.review_notes ?? undefined,
    });
  }
  if (normStatus === 'INFO_REQUESTED') {
    return decideSchoolApproval(id, {
      decision: 'REQUEST_INFO',
      reviewerName: reviewer,
      reviewerRole: role,
      reason: patch.rejection_reason || patch.review_notes || 'Additional compliance information required.',
      notes: patch.review_notes ?? undefined,
    });
  }
  if (normStatus === 'UNDER_REVIEW') {
    return decideSchoolApproval(id, {
      decision: 'START_REVIEW',
      reviewerName: reviewer,
      reviewerRole: role,
      notes: patch.review_notes ?? undefined,
    });
  }

  const items = readStore();
  const now = new Date().toISOString();
  let updated: SchoolApprovalRecord | null = null;
  const next = items.map((item) => {
    if (item.id !== id) return item;
    updated = normalizeApprovalRecord({
      ...item,
      status: normStatus,
      reviewer_name: reviewer,
      review_notes: patch.review_notes !== undefined ? patch.review_notes : item.review_notes,
      rejection_reason: patch.rejection_reason ?? item.rejection_reason,
      reviewed_at: now,
      updated_at: now,
    });
    return updated;
  });
  if (!updated) {
    throw new Error('School onboarding approval record could not be found.');
  }
  writeStore(next);
  return updated;
}

export function getTenantApprovalGate(
  tenant: Tenant | null | undefined,
  approvals?: SchoolApprovalRecord[]
): {
  isPendingApproval: boolean;
  approval: SchoolApprovalRecord | null;
  status: SchoolApprovalStatus | null;
  canPerform: (action: RestrictedOperationalAction) => boolean;
  blockReason: (action: RestrictedOperationalAction) => string | null;
} {
  if (!tenant) {
    return {
      isPendingApproval: false,
      approval: null,
      status: null,
      canPerform: () => true,
      blockReason: () => null,
    };
  }

  const all = approvals ?? readStore();
  const matched =
    all.find(
      (a) =>
        a.tenant_id === tenant.id ||
        (Boolean(tenant.slug) && a.school_slug.toLowerCase() === tenant.slug.toLowerCase())
    ) ?? null;

  const settingsApproval =
    typeof tenant.settings?.approvalStatus === 'string'
      ? (tenant.settings.approvalStatus as SchoolApprovalStatus)
      : null;

  const effectiveStatus = matched?.status ?? settingsApproval;

  // Active live workspaces without a pending status are unrestricted.
  const restricted = Boolean(
    effectiveStatus
      ? !isApprovedOrActiveStatus(effectiveStatus)
      : tenant.status === 'SUSPENDED'
  );

  return {
    isPendingApproval: restricted,
    approval: matched,
    status: effectiveStatus,
    canPerform: () => !restricted,
    blockReason: (action) => (restricted ? RESTRICTED_ACTION_META[action].reason : null),
  };
}

export function computeApprovalPipelineMetrics(
  approvals: SchoolApprovalRecord[],
  demos: DemoRequest[] = listDemoRequests()
): {
  avgDemoToRegHours: number | null;
  avgRegToApprovalHours: number | null;
  avgApprovalToFirstActivityHours: number | null;
  topNonApprovalReasons: Array<{ reason: string; count: number }>;
  counts: {
    total: number;
    invited: number;
    registeredQueue: number;
    infoRequested: number;
    approvedProvisioned: number;
    active: number;
    closedOrSuspended: number;
  };
} {
  const demoMap = new Map(demos.map((d) => [d.id, d]));

  const demoToRegDiffs: number[] = [];
  const regToApprovalDiffs: number[] = [];
  const approvalToActivityDiffs: number[] = [];
  const reasonMap = new Map<string, number>();

  for (const item of approvals) {
    if (item.registered_at && item.demo_request_id) {
      const demo = demoMap.get(item.demo_request_id);
      const baseTime = demo?.reviewed_at || item.invited_at;
      if (baseTime) {
        const hrs =
          (new Date(item.registered_at).getTime() - new Date(baseTime).getTime()) /
          (1000 * 60 * 60);
        if (Number.isFinite(hrs) && hrs >= 0) demoToRegDiffs.push(hrs);
      }
    }

    const regTime = item.registered_at || item.submitted_at;
    const decTime = item.decided_at || (isApprovedOrActiveStatus(item.status) ? item.reviewed_at : null);
    if (regTime && decTime && isApprovedOrActiveStatus(item.status)) {
      const rawMs = new Date(decTime).getTime() - new Date(regTime).getTime() - (item.sla_paused_ms ?? 0);
      const hrs = Math.max(0, rawMs / (1000 * 60 * 60));
      if (Number.isFinite(hrs)) regToApprovalDiffs.push(hrs);
    }

    if (decTime && item.first_activity_at) {
      const hrs =
        (new Date(item.first_activity_at).getTime() - new Date(decTime).getTime()) /
        (1000 * 60 * 60);
      if (Number.isFinite(hrs) && hrs >= 0) approvalToActivityDiffs.push(hrs);
    }

    const r = (item.rejection_reason || (item.decision && item.decision !== 'APPROVE' ? item.reason : ''))?.trim();
    if (r) {
      const short = r.length > 52 ? `${r.slice(0, 49)}…` : r;
      reasonMap.set(short, (reasonMap.get(short) ?? 0) + 1);
    }
  }

  const avg = (arr: number[]) =>
    arr.length > 0 ? Math.round((arr.reduce((s, v) => s + v, 0) / arr.length) * 10) / 10 : null;

  const norm = (s: SchoolApprovalStatus) => normalizeApprovalStatus(s);

  return {
    avgDemoToRegHours: avg(demoToRegDiffs),
    avgRegToApprovalHours: avg(regToApprovalDiffs),
    avgApprovalToFirstActivityHours: avg(approvalToActivityDiffs),
    topNonApprovalReasons: Array.from(reasonMap.entries())
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3),
    counts: {
      total: approvals.length,
      invited: approvals.filter((a) => norm(a.status) === 'INVITED').length,
      registeredQueue: approvals.filter((a) =>
        ['REGISTERED', 'UNDER_REVIEW', 'RESUBMITTED'].includes(norm(a.status))
      ).length,
      infoRequested: approvals.filter((a) =>
        ['INFO_REQUESTED', 'RETURNED'].includes(norm(a.status))
      ).length,
      approvedProvisioned: approvals.filter((a) =>
        ['APPROVED', 'PROVISIONED'].includes(norm(a.status))
      ).length,
      active: approvals.filter((a) => norm(a.status) === 'ACTIVE').length,
      closedOrSuspended: approvals.filter((a) =>
        ['REJECTED', 'EXPIRED', 'SUSPENDED'].includes(norm(a.status))
      ).length,
    },
  };
}
