import type { Branch, Profile, Tenant } from '@/types/types';

export interface SchoolOwnershipRecord {
  id: string;
  isPrimary: boolean;
  ownershipType: 'public' | 'private' | '';
  schoolAdminName: string;
  schoolAdminEmail: string;
  schoolAdminMobile: string;
  alternativeMobile: string;
}

export interface SchoolDocumentRecord {
  id: string;
  key: string;
  label: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  required?: boolean;
}

export interface BranchAdminTitleOption {
  value: '' | 'HEAD_TEACHER' | 'PRINCIPAL' | 'BRANCH_ADMIN';
  label: string;
}

export const BRANCH_ADMIN_TITLES: BranchAdminTitleOption[] = [
  { value: '', label: 'Not specified' },
  { value: 'HEAD_TEACHER', label: 'Head Teacher' },
  { value: 'PRINCIPAL', label: 'Principal' },
  { value: 'BRANCH_ADMIN', label: 'Branch Admin' },
];

export const TIMEZONES = [
  'Africa/Nairobi',
  'Africa/Kampala',
  'Africa/Dar_es_Salaam',
  'Africa/Lagos',
  'UTC',
];

export const CURRENCIES = ['KES', 'UGX', 'TZS', 'NGN', 'USD', 'GBP', 'EUR'];

export const DOCUMENT_SLOTS = [
  {
    key: 'registrationCertificate',
    label: 'School registration certificate',
    description: 'Official Ministry of Education or registrar certificate confirming the school is registered.',
    required: true,
  },
  {
    key: 'fireSafetyCertificate',
    label: 'Fire safety certificate',
    description: 'Current county or fire authority safety inspection and compliance certificate.',
    required: true,
  },
  {
    key: 'publicHealthCertificate',
    label: 'Public health certificate',
    description: 'Optional public health inspection or sanitation compliance record.',
    required: false,
  },
  {
    key: 'operatingLicence',
    label: 'Operating licence',
    description: 'Optional licence or county approval to operate.',
    required: false,
  },
  {
    key: 'accreditationCertificate',
    label: 'Ministry / Accreditation approval',
    description: 'Optional curriculum or national examination centre approval letter.',
    required: false,
  },
  {
    key: 'taxComplianceCertificate',
    label: 'Tax compliance certificate',
    description: 'Optional institutional tax compliance certificate.',
    required: false,
  },
  {
    key: 'otherSupportingDocument',
    label: 'Other supporting document',
    description: 'Optional additional record that supports your school registration.',
    required: false,
  },
] as const;

export interface SchoolProfileSnapshot {
  schoolCode: string;
  schoolNemisNo: string;
  schoolKraPin: string;
  schoolMotto: string;
  visionStatement: string;
  missionStatement: string;
  officialPhone: string;
  schoolEmail: string;
  website: string;
  headOfficeAddress: string;
  logoDataUrl: string;
  ownerships: SchoolOwnershipRecord[];
  documents: SchoolDocumentRecord[];
}

export interface BranchLocationSnapshot {
  county: string;
  subCounty: string;
  ward: string;
  area: string;
  latitude: string;
  longitude: string;
  nearestLandmark: string;
  city: string;
  line1: string;
  branchAdminTitle: '' | 'HEAD_TEACHER' | 'PRINCIPAL' | 'BRANCH_ADMIN';
  branchAdminName: string;
  branchAdminEmail: string;
  branchAdminMobile: string;
  branchAdminAlternativeMobile: string;
}

export function slugifySchoolName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function generateSchoolCode(name: string): string {
  const words = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'SCH-001';
  const letters =
    words.length >= 2
      ? words
          .slice(0, 3)
          .map((w) => w.charAt(0))
          .join('')
      : words[0].slice(0, 3);
  return `SCH-${letters.padEnd(3, 'X')}01`;
}

export function schoolInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  if (parts.length === 0) return 'SC';
  return parts.map((p) => p.charAt(0).toUpperCase()).join('');
}

export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const cleaned = fullName.trim().replace(/\s+/g, ' ');
  if (!cleaned) return { firstName: '', lastName: '' };
  const parts = cleaned.split(' ');
  if (parts.length === 1) return { firstName: parts[0], lastName: 'Admin' };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' '),
  };
}

export function formatBranchAdminTitle(title: string | undefined): string {
  if (title === 'HEAD_TEACHER') return 'Head Teacher';
  if (title === 'PRINCIPAL') return 'Principal';
  if (title === 'BRANCH_ADMIN') return 'Branch Admin';
  return '';
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function extractSchoolProfile(
  tenant: Tenant | null,
  profiles: Profile[] = []
): SchoolProfileSnapshot {
  const settings = (tenant?.settings ?? {}) as Record<string, unknown>;
  const adminProfile =
    profiles.find((p) => p.is_platform_admin) ??
    profiles.find((p) => p.role === 'admin') ??
    profiles[0];

  const rawOwnerships = Array.isArray(settings.ownerships) ? settings.ownerships : [];
  const ownerships: SchoolOwnershipRecord[] = rawOwnerships
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: asString(item.id) || `own-${idx + 1}`,
      isPrimary: Boolean(item.isPrimary ?? idx === 0),
      ownershipType:
        item.ownershipType === 'public' || item.ownershipType === 'private'
          ? item.ownershipType
          : '',
      schoolAdminName: asString(item.schoolAdminName),
      schoolAdminEmail: asString(item.schoolAdminEmail),
      schoolAdminMobile: asString(item.schoolAdminMobile),
      alternativeMobile: asString(item.alternativeMobile),
    }));

  if (ownerships.length === 0) {
    const fallbackOwnership =
      settings.ownershipType === 'public' || settings.ownershipType === 'private'
        ? settings.ownershipType
        : '';
    ownerships.push({
      id: 'own-1',
      isPrimary: true,
      ownershipType: fallbackOwnership,
      schoolAdminName: adminProfile
        ? `${adminProfile.first_name} ${adminProfile.last_name}`.trim()
        : '',
      schoolAdminEmail: adminProfile?.email ?? '',
      schoolAdminMobile: '',
      alternativeMobile: '',
    });
  }

  const rawDocuments = Array.isArray(settings.documents) ? settings.documents : [];
  const documents: SchoolDocumentRecord[] = rawDocuments
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: asString(item.id) || `doc-${idx + 1}`,
      key: asString(item.key) || `doc-${idx + 1}`,
      label: asString(item.label) || asString(item.originalName) || 'School Document',
      originalName: asString(item.originalName),
      mimeType: asString(item.mimeType) || 'application/octet-stream',
      size: typeof item.size === 'number' ? item.size : 0,
      url: asString(item.url),
      required: Boolean(item.required),
    }));

  return {
    schoolCode: asString(settings.schoolCode) || (tenant ? generateSchoolCode(tenant.name) : ''),
    schoolNemisNo: asString(settings.schoolNemisNo),
    schoolKraPin: asString(settings.schoolKraPin),
    schoolMotto: asString(settings.schoolMotto),
    visionStatement: asString(settings.visionStatement),
    missionStatement: asString(settings.missionStatement),
    officialPhone: asString(settings.officialPhone),
    schoolEmail: asString(settings.schoolEmail) || adminProfile?.email || '',
    website: asString(settings.website) || (tenant?.domain ? `https://${tenant.domain}` : ''),
    headOfficeAddress: asString(settings.headOfficeAddress),
    logoDataUrl: asString(settings.logoDataUrl) || asString(settings.logoUrl),
    ownerships,
    documents,
  };
}

export function extractBranchLocation(branch: Branch): BranchLocationSnapshot {
  const addr = (branch.address ?? {}) as Record<string, unknown>;
  const rawTitle = asString(addr.branchAdminTitle);
  const branchAdminTitle =
    rawTitle === 'HEAD_TEACHER' || rawTitle === 'PRINCIPAL' || rawTitle === 'BRANCH_ADMIN'
      ? rawTitle
      : '';

  return {
    county: asString(addr.county) || asString(addr.city),
    subCounty: asString(addr.subCounty),
    ward: asString(addr.ward),
    area: asString(addr.area),
    latitude: asString(addr.latitude),
    longitude: asString(addr.longitude),
    nearestLandmark: asString(addr.nearestLandmark) || asString(addr.line1),
    city: asString(addr.city) || asString(addr.county),
    line1: asString(addr.line1) || asString(addr.nearestLandmark),
    branchAdminTitle,
    branchAdminName: asString(addr.branchAdminName),
    branchAdminEmail: asString(addr.branchAdminEmail),
    branchAdminMobile: asString(addr.branchAdminMobile),
    branchAdminAlternativeMobile: asString(addr.branchAdminAlternativeMobile),
  };
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}
