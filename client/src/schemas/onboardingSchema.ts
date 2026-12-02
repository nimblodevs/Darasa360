import { z } from 'zod';

const optionalUrlSchema = z
  .string()
  .trim()
  .refine((val) => {
    if (!val) return true;
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Enter a valid website URL starting with https:// or http://.');

export const locationSchema = z.object({
  county: z.string().trim().min(1, 'County is required.'),
  subCounty: z.string().trim().min(1, 'Sub county is required.'),
  ward: z.string().trim().min(1, 'Ward is required.'),
  area: z.string().trim().min(1, 'Area is required.'),
  latitude: z.string().trim().min(1, 'Latitude is required.'),
  longitude: z.string().trim().min(1, 'Longitude is required.'),
  nearestLandmark: z.string().trim().min(1, 'Nearest landmark is required.'),
});

export const branchSchema = locationSchema.extend({
  id: z.string().optional(),
  name: z.string().trim().min(1, 'Branch name is required.'),
  code: z.string().trim().optional().default(''),
  timezone: z.string().trim().optional().default('Africa/Nairobi'),
  currency: z.string().trim().optional().default('KES'),
  branchAdminTitle: z.enum(['', 'HEAD_TEACHER', 'PRINCIPAL', 'BRANCH_ADMIN']).default(''),
  branchAdminName: z.string().trim().min(1, 'Branch admin name is required.'),
  branchAdminEmail: z.string().trim().email('Enter a valid branch admin email.'),
  branchAdminMobile: z.string().trim().min(6, 'Branch admin mobile is required.'),
  branchAdminAlternativeMobile: z.string().trim().optional().default(''),
});

export const ownershipSchema = z.object({
  id: z.string().optional(),
  isPrimary: z.boolean().optional(),
  ownershipType: z
    .enum(['', 'public', 'private'])
    .refine((v) => v === 'public' || v === 'private', {
      message: 'Select public or private ownership.',
    }),
  schoolAdminName: z.string().trim().min(1, 'Administrator name is required.'),
  schoolAdminEmail: z.string().trim().email('Enter a valid administrator email.'),
  schoolAdminMobile: z.string().trim().min(6, 'Administrator mobile number is required.'),
  alternativeMobile: z.string().trim().optional().default(''),
});

const identityStepSchema = z.object({
  schoolName: z.string().trim().min(2, 'School name is required.'),
  schoolSlug: z
    .string()
    .trim()
    .min(2, 'School slug is required.')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and hyphens only.'),
  domain: z.string().trim().optional().default(''),
  status: z.enum(['ACTIVE', 'TRIAL', 'SUSPENDED']).default('ACTIVE'),
  schoolType: z.enum(['standalone', 'multi-branch']).default('standalone'),
  schoolNemisNo: z.string().trim().optional().default(''),
  schoolKraPin: z.string().trim().optional().default(''),
  schoolMotto: z.string().trim().min(2, 'School motto is required.'),
  visionStatement: z.string().trim().min(5, 'Vision statement is required.'),
  missionStatement: z.string().trim().min(5, 'Mission statement is required.'),
});

const baseLocationStepFields = z.object({
  schoolType: z.enum(['standalone', 'multi-branch']),
  schoolLocation: z.object({
    county: z.string().trim().optional().default(''),
    subCounty: z.string().trim().optional().default(''),
    ward: z.string().trim().optional().default(''),
    area: z.string().trim().optional().default(''),
    latitude: z.string().trim().optional().default(''),
    longitude: z.string().trim().optional().default(''),
    nearestLandmark: z.string().trim().optional().default(''),
  }),
  primaryBranchTimezone: z.string().trim().default('Africa/Nairobi'),
  primaryBranchCurrency: z.string().trim().default('KES'),
  primaryBranchAdminTitle: z.enum(['', 'HEAD_TEACHER', 'PRINCIPAL', 'BRANCH_ADMIN']).default(''),
  primaryBranchAdminName: z.string().trim().optional().default(''),
  primaryBranchAdminEmail: z.string().trim().optional().default(''),
  primaryBranchAdminMobile: z.string().trim().optional().default(''),
  primaryBranchAdminAlternativeMobile: z.string().trim().optional().default(''),
  branches: z.array(
    z.object({
      id: z.string().optional(),
      name: z.string().trim().optional().default(''),
      code: z.string().trim().optional().default(''),
      timezone: z.string().trim().optional().default('Africa/Nairobi'),
      currency: z.string().trim().optional().default('KES'),
      county: z.string().trim().optional().default(''),
      subCounty: z.string().trim().optional().default(''),
      ward: z.string().trim().optional().default(''),
      area: z.string().trim().optional().default(''),
      latitude: z.string().trim().optional().default(''),
      longitude: z.string().trim().optional().default(''),
      nearestLandmark: z.string().trim().optional().default(''),
      branchAdminTitle: z.enum(['', 'HEAD_TEACHER', 'PRINCIPAL', 'BRANCH_ADMIN']).default(''),
      branchAdminName: z.string().trim().optional().default(''),
      branchAdminEmail: z.string().trim().optional().default(''),
      branchAdminMobile: z.string().trim().optional().default(''),
      branchAdminAlternativeMobile: z.string().trim().optional().default(''),
    })
  ),
});

const locationStepSchema = baseLocationStepFields.superRefine((data, ctx) => {
  if (data.schoolType === 'standalone') {
    const locResult = locationSchema.safeParse(data.schoolLocation);
    if (!locResult.success) {
      for (const issue of locResult.error.issues) {
        ctx.addIssue({
          ...issue,
          path: ['schoolLocation', ...issue.path],
        });
      }
    }
    if (!data.primaryBranchAdminName?.trim()) {
      ctx.addIssue({
        code: 'custom',
        message: 'Campus administrator name is required.',
        path: ['primaryBranchAdminName'],
      });
    }
    if (
      !data.primaryBranchAdminEmail?.trim() ||
      !z.string().email().safeParse(data.primaryBranchAdminEmail.trim()).success
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Enter a valid campus administrator email.',
        path: ['primaryBranchAdminEmail'],
      });
    }
    if (!data.primaryBranchAdminMobile?.trim() || data.primaryBranchAdminMobile.trim().length < 6) {
      ctx.addIssue({
        code: 'custom',
        message: 'Campus administrator mobile is required.',
        path: ['primaryBranchAdminMobile'],
      });
    }
    return;
  }

  if (data.branches.length === 0) {
    ctx.addIssue({
      code: 'custom',
      message: 'Add at least one branch location.',
      path: ['branches'],
    });
    return;
  }

  data.branches.forEach((branch, index) => {
    const parsed = branchSchema.safeParse(branch);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({
          ...issue,
          path: ['branches', index, ...issue.path],
        });
      }
    }
  });
});

const documentsStepSchema = z.object({});

const contactStepSchema = z
  .object({
    officialPhone: z.string().trim().min(6, 'Official school phone is required.'),
    schoolEmail: z.string().trim().email('Enter a valid school email address.'),
    website: optionalUrlSchema.optional().default(''),
    headOfficeAddress: z.string().trim().optional().default(''),
    ownerships: z.array(ownershipSchema).min(1, 'At least one administrator record is required.'),
    adminPassword: z.string().min(8, 'Administrator password must be at least 8 characters.'),
    adminConfirmPassword: z.string().min(1, 'Please confirm the administrator password.'),
  })
  .refine((data) => data.adminPassword === data.adminConfirmPassword, {
    message: 'Passwords do not match.',
    path: ['adminConfirmPassword'],
  });

const reviewStepSchema = z.object({
  confirmedAccurate: z.boolean().refine((value) => value === true, {
    message: 'Confirm that all school details are accurate before submitting.',
  }),
});

export const STEP_SCHEMAS = [
  identityStepSchema,
  locationStepSchema,
  documentsStepSchema,
  contactStepSchema,
  reviewStepSchema,
] as const;

export const STEP_FIELDS = [
  [
    'schoolName',
    'schoolSlug',
    'domain',
    'status',
    'schoolType',
    'schoolNemisNo',
    'schoolKraPin',
    'schoolMotto',
    'visionStatement',
    'missionStatement',
  ],
  [
    'schoolType',
    'schoolLocation',
    'primaryBranchTimezone',
    'primaryBranchCurrency',
    'primaryBranchAdminTitle',
    'primaryBranchAdminName',
    'primaryBranchAdminEmail',
    'primaryBranchAdminMobile',
    'primaryBranchAdminAlternativeMobile',
    'branches',
  ],
  [],
  [
    'officialPhone',
    'schoolEmail',
    'website',
    'headOfficeAddress',
    'ownerships',
    'adminPassword',
    'adminConfirmPassword',
  ],
  ['confirmedAccurate'],
] as const;

export interface OnboardingBranchFormValue {
  id?: string;
  name: string;
  code: string;
  timezone: string;
  currency: string;
  county: string;
  subCounty: string;
  ward: string;
  area: string;
  latitude: string;
  longitude: string;
  nearestLandmark: string;
  branchAdminTitle: '' | 'HEAD_TEACHER' | 'PRINCIPAL' | 'BRANCH_ADMIN';
  branchAdminName: string;
  branchAdminEmail: string;
  branchAdminMobile: string;
  branchAdminAlternativeMobile: string;
}

export interface OnboardingOwnershipFormValue {
  id?: string;
  isPrimary?: boolean;
  ownershipType: '' | 'public' | 'private';
  schoolAdminName: string;
  schoolAdminEmail: string;
  schoolAdminMobile: string;
  alternativeMobile: string;
}

export interface OnboardingFormValues {
  schoolName: string;
  schoolSlug: string;
  domain: string;
  status: 'ACTIVE' | 'TRIAL' | 'SUSPENDED';
  schoolNemisNo: string;
  schoolKraPin: string;
  schoolMotto: string;
  visionStatement: string;
  missionStatement: string;
  schoolType: 'standalone' | 'multi-branch';
  schoolLocation: {
    county: string;
    subCounty: string;
    ward: string;
    area: string;
    latitude: string;
    longitude: string;
    nearestLandmark: string;
  };
  primaryBranchTimezone: string;
  primaryBranchCurrency: string;
  primaryBranchAdminTitle: '' | 'HEAD_TEACHER' | 'PRINCIPAL' | 'BRANCH_ADMIN';
  primaryBranchAdminName: string;
  primaryBranchAdminEmail: string;
  primaryBranchAdminMobile: string;
  primaryBranchAdminAlternativeMobile: string;
  branches: OnboardingBranchFormValue[];
  officialPhone: string;
  schoolEmail: string;
  website: string;
  headOfficeAddress: string;
  ownerships: OnboardingOwnershipFormValue[];
  adminPassword: string;
  adminConfirmPassword: string;
  confirmedAccurate: boolean;
}

export const defaultOnboardingValues: OnboardingFormValues = {
  schoolName: '',
  schoolSlug: '',
  domain: '',
  status: 'ACTIVE',
  schoolNemisNo: '',
  schoolKraPin: '',
  schoolMotto: '',
  visionStatement: '',
  missionStatement: '',
  schoolType: 'standalone',
  schoolLocation: {
    county: '',
    subCounty: '',
    ward: '',
    area: '',
    latitude: '',
    longitude: '',
    nearestLandmark: '',
  },
  primaryBranchTimezone: 'Africa/Nairobi',
  primaryBranchCurrency: 'KES',
  primaryBranchAdminTitle: '',
  primaryBranchAdminName: '',
  primaryBranchAdminEmail: '',
  primaryBranchAdminMobile: '',
  primaryBranchAdminAlternativeMobile: '',
  branches: [
    {
      id: 'branch-1',
      name: '',
      code: 'BR-01',
      timezone: 'Africa/Nairobi',
      currency: 'KES',
      county: '',
      subCounty: '',
      ward: '',
      area: '',
      latitude: '',
      longitude: '',
      nearestLandmark: '',
      branchAdminTitle: '',
      branchAdminName: '',
      branchAdminEmail: '',
      branchAdminMobile: '',
      branchAdminAlternativeMobile: '',
    },
  ],
  officialPhone: '',
  schoolEmail: '',
  website: '',
  headOfficeAddress: '',
  ownerships: [
    {
      id: 'own-1',
      isPrimary: true,
      ownershipType: 'private',
      schoolAdminName: '',
      schoolAdminEmail: '',
      schoolAdminMobile: '',
      alternativeMobile: '',
    },
  ],
  adminPassword: '',
  adminConfirmPassword: '',
  confirmedAccurate: false,
};

export const schoolProfileSchema = z.object({
  schoolName: z.string().trim().min(2, 'School name is required.'),
  schoolCode: z.string().trim().min(2, 'School code is required.'),
  schoolSlug: z
    .string()
    .trim()
    .min(2, 'School slug is required.')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and hyphens only.'),
  domain: z.string().trim().optional().default(''),
  schoolNemisNo: z.string().trim().optional().default(''),
  schoolKraPin: z.string().trim().optional().default(''),
  schoolMotto: z.string().trim().min(1, 'School motto is required.'),
  visionStatement: z.string().trim().optional().default(''),
  missionStatement: z.string().trim().optional().default(''),
  officialPhone: z.string().trim().optional().default(''),
  schoolEmail: z
    .string()
    .trim()
    .refine(
      (val) => !val || z.string().email().safeParse(val).success,
      'Enter a valid school email address.'
    ),
  website: optionalUrlSchema.optional().default(''),
  headOfficeAddress: z.string().trim().optional().default(''),
  schoolType: z.enum(['standalone', 'multi-branch']),
  branches: z
    .array(
      z.object({
        id: z.string(),
        name: z.string().trim().min(1, 'Branch name is required.'),
        code: z.string().trim().optional().default(''),
        county: z.string().trim().optional().default(''),
        subCounty: z.string().trim().optional().default(''),
        ward: z.string().trim().optional().default(''),
        area: z.string().trim().optional().default(''),
        latitude: z.string().trim().optional().default(''),
        longitude: z.string().trim().optional().default(''),
        nearestLandmark: z.string().trim().optional().default(''),
        branchAdminTitle: z.enum(['', 'HEAD_TEACHER', 'PRINCIPAL', 'BRANCH_ADMIN']).default(''),
        branchAdminName: z.string().trim().optional().default(''),
        branchAdminEmail: z
          .string()
          .trim()
          .refine(
            (val) => !val || z.string().email().safeParse(val).success,
            'Enter a valid branch admin email.'
          ),
        branchAdminMobile: z.string().trim().optional().default(''),
        branchAdminAlternativeMobile: z.string().trim().optional().default(''),
      })
    )
    .default([]),
  ownerships: z
    .array(
      z.object({
        id: z.string(),
        isPrimary: z.boolean().optional(),
        ownershipType: z.enum(['', 'public', 'private']).default(''),
        schoolAdminName: z.string().trim().optional().default(''),
        schoolAdminEmail: z
          .string()
          .trim()
          .refine(
            (val) => !val || z.string().email().safeParse(val).success,
            'Enter a valid administrator email.'
          ),
        schoolAdminMobile: z.string().trim().optional().default(''),
        alternativeMobile: z.string().trim().optional().default(''),
      })
    )
    .default([]),
});

export type SchoolProfileFormValues = z.infer<typeof schoolProfileSchema>;
