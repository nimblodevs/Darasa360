import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FeePlanDetailView } from '@/components/finance/fees/FeePlanDetailView';
import * as api from '@/lib/api';
import type {
  AcademicTerm,
  Classroom,
  FeeLetterheadSettings,
  FeePlan,
  GradeLevel,
  Tenant,
} from '@/types/types';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    fetchAdminParents: vi.fn(),
    logAudit: vi.fn().mockResolvedValue(undefined),
  };
});

const APPROVED_TENANT: Tenant = {
  id: 'tenant-1',
  name: 'Acacia Ridge Academy',
  slug: 'acacia-ridge',
  domain: null,
  status: 'ACTIVE',
  school_type: 'STANDALONE',
  settings: {
    approvalStatus: 'ACTIVE',
    onboarding: { completion_state: 'ACTIVATED' },
  },
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const PENDING_TENANT: Tenant = {
  ...APPROVED_TENANT,
  id: 'tenant-pending',
  slug: 'pending-school',
  status: 'TRIAL',
  settings: {
    approvalStatus: 'UNDER_REVIEW',
  },
};

const TERMS: AcademicTerm[] = [
  {
    id: 'term-1',
    tenant_id: 'tenant-1',
    academic_year_id: 'yr-2026',
    name: 'Term 1',
    start_date: '2026-01-05',
    end_date: '2026-04-03',
    is_current: true,
  },
  {
    id: 'term-2',
    tenant_id: 'tenant-1',
    academic_year_id: 'yr-2026',
    name: 'Term 2',
    start_date: '2026-05-04',
    end_date: '2026-08-07',
    is_current: false,
  },
];

const GRADES: GradeLevel[] = [
  {
    id: 'grade-1',
    tenant_id: 'tenant-1',
    branch_id: 'branch-1',
    curriculum_id: 'cur-1',
    name: 'Grade 4',
    sequence_order: 4,
  },
  {
    id: 'grade-2',
    tenant_id: 'tenant-1',
    branch_id: 'branch-1',
    curriculum_id: 'cur-1',
    name: 'Grade 5',
    sequence_order: 5,
  },
];

const CLASSROOMS: Classroom[] = [
  {
    id: 'cls-1',
    tenant_id: 'tenant-1',
    branch_id: 'branch-1',
    grade_level_id: 'grade-1',
    name: 'Grade 4 East',
    capacity: 35,
  },
];

const LETTERHEAD: FeeLetterheadSettings = {
  schoolName: 'Acacia Ridge Academy',
  postalAddress: 'P.O. Box 1234-00100, Nairobi',
  websiteOrEmail: 'bursar@acaciaridge.edu',
  phone: '+254 700 000 001',
  circularRefPrefix: 'ARA/FEE',
  bankDetails: 'KCB Bank · 1100223344',
  mpesaPaybill: 'Paybill 522522 · Account Admission No',
  signatoryName: 'Mercy Wanjiku',
  signatoryTitle: 'School Bursar',
  footerNote: 'Fees are payable on or before opening day.',
};

const FEE_PLAN: FeePlan = {
  id: 'plan-1',
  tenant_id: 'tenant-1',
  academic_year_id: 'yr-2026',
  academic_year_name: '2026',
  name: 'Standard Term Plan',
  status: 'ACTIVE',
  pricingMode: 'PER_GRADE',
  gradeIds: ['grade-1', 'grade-2'],
  linkedClassroomIds: ['cls-1'],
  termIds: ['term-1', 'term-2'],
  lineItems: [
    { key: 'tuition', label: 'Tuition Fee', required: true },
    { key: 'lunch', label: 'Lunch Program', required: false },
  ],
  termAmounts: {
    tuition: { 'term-1': 25000, 'term-2': 25000 },
    lunch: { 'term-1': 6000, 'term-2': 6000 },
  },
  gradeTermAmounts: {
    'grade-1': {
      tuition: { 'term-1': 25000, 'term-2': 25000 },
      lunch: { 'term-1': 6000, 'term-2': 6000 },
    },
    'grade-2': {
      tuition: { 'term-1': 28000, 'term-2': 28000 },
      lunch: { 'term-1': 6500, 'term-2': 6500 },
    },
  },
  letterConfig: {
    defaultGradeId: 'grade-1',
    includedTermIds: ['term-1', 'term-2'],
    layout: 'classic_official',
  },
  billedBatchCount: 0,
  lastBilledAt: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

function renderFeePlanDetail(tenant: Tenant = APPROVED_TENANT) {
  return render(
    <MemoryRouter>
      <FeePlanDetailView
        plan={FEE_PLAN}
        academicTerms={TERMS}
        gradeLevels={GRADES}
        classrooms={CLASSROOMS}
        letterhead={LETTERHEAD}
        currency="KES"
        tenant={tenant}
        branchId="branch-1"
        onBack={vi.fn()}
        onEditAmounts={vi.fn()}
        onBillPlan={vi.fn()}
        onUpdatePlan={vi.fn().mockResolvedValue(undefined)}
        onDuplicatePlan={vi.fn().mockResolvedValue(undefined)}
        onDeletePlan={vi.fn().mockResolvedValue(undefined)}
      />
    </MemoryRouter>
  );
}

describe('FeePlanDetailView preview modal & email workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.fetchAdminParents).mockResolvedValue({
      items: [
        {
          id: 'parent-1',
          tenant_id: 'tenant-1',
          user_id: 'u-p1',
          first_name: 'Grace',
          last_name: 'Ochieng',
          email: 'grace.ochieng@example.com',
          phone: '+254712345678',
          active_children_count: 1,
          fee_payer_count: 1,
          wallet_balance_cents: 0,
          wallet_currency: 'KES',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      total_count: 1,
    });
  });

  it('opens the fee structure Preview Modal from the Schedule tab and sends via email', async () => {
    const user = userEvent.setup();
    renderFeePlanDetail();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Preview fee structure/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Parent fee structure letter preview')).toBeInTheDocument();
    expect(within(dialog).getByText(/Grade 4 · 2026/i)).toBeInTheDocument();
    expect(within(dialog).getByText('Tuition Fee')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /Send via email/i }));

    await within(dialog).findByRole('button', { name: /Add linked parents/i });
    await user.click(within(dialog).getByRole('button', { name: /Send email/i }));
    expect(
      await within(dialog).findByText(/Enter at least one valid recipient email address/i)
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /Add linked parents/i }));
    const recipientInput = within(dialog).getByLabelText(/Recipient email\(s\)/i);
    expect(recipientInput).toHaveValue('grace.ochieng@example.com');

    await user.click(within(dialog).getByRole('button', { name: /^Send email$/i }));

    await waitFor(() => {
      expect(api.logAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          branch_id: 'branch-1',
          action: 'FEE_LETTER_EMAILED',
          entity_type: 'fee_plan',
          entity_id: 'plan-1',
        })
      );
    });

    const mailLink = await within(dialog).findByRole('link', { name: /Open in email app/i });
    expect(mailLink.getAttribute('href')).toContain('mailto:grace.ochieng%40example.com?');
  });

  it('uses Preview Modal (not inline preview) from the Parent letter tab and enforces approval gate', async () => {
    const user = userEvent.setup();
    renderFeePlanDetail(PENDING_TENANT);

    await user.click(screen.getByRole('button', { name: 'Parent letter' }));
    expect(screen.queryByRole('region', { name: /Parent fee structure letter preview/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Preview letter/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('region', { name: /Parent fee structure letter preview/i })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /Send via email/i }));
    expect(
      await within(dialog).findByText(/Sending live SMS or email broadcasts to parents is blocked/i)
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^Send email$/i })).toBeDisabled();
  });
});
