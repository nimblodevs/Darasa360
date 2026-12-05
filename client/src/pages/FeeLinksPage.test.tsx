import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type {
  AcademicTerm,
  Classroom,
  Enrollment,
  FeeBillingBatch,
  FeePlan,
  GradeLevel,
  Invoice,
  Student,
  Tenant,
} from '@/types/types';

const TENANT_ID = 'ten-1';
const BRANCH_ID = 'br-1';
const YEAR_ID = 'ay-2026';
const TERM_1_ID = 'term-1';
const TERM_2_ID = 'term-2';
const GRADE_4_ID = 'grade-4';
const GRADE_6_ID = 'grade-6';
const CLASS_G4_NORTH_ID = 'cls-g4-north';
const CLASS_G4_SOUTH_ID = 'cls-g4-south';
const CLASS_G6_CEDAR_ID = 'cls-g6-cedar';
const PLAN_ID = 'plan-2026';

const GRADE_LEVELS: GradeLevel[] = [
  {
    id: GRADE_4_ID,
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    curriculum_id: 'curr-1',
    name: 'Grade 4',
    sequence_order: 4,
  },
  {
    id: GRADE_6_ID,
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    curriculum_id: 'curr-1',
    name: 'Grade 6',
    sequence_order: 6,
  },
];

const CLASSROOMS: Classroom[] = [
  {
    id: CLASS_G4_NORTH_ID,
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    grade_level_id: GRADE_4_ID,
    name: 'Grade 4 North',
    capacity: 30,
  },
  {
    id: CLASS_G4_SOUTH_ID,
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    grade_level_id: GRADE_4_ID,
    name: 'Grade 4 South',
    capacity: 30,
  },
  {
    id: CLASS_G6_CEDAR_ID,
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    grade_level_id: GRADE_6_ID,
    name: 'Grade 6 Cedar',
    capacity: 28,
  },
];

const STUDENTS: Student[] = [
  {
    id: 'stu-1',
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    admission_number: 'ADM-001',
    first_name: 'Amani',
    last_name: 'Odhiambo',
    date_of_birth: '2016-01-10',
    gender: 'FEMALE',
    status: 'ACTIVE',
    sensitive_data: {},
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'stu-2',
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    admission_number: 'ADM-002',
    first_name: 'Baraka',
    last_name: 'Kiptoo',
    date_of_birth: '2016-03-14',
    gender: 'MALE',
    status: 'ACTIVE',
    sensitive_data: {},
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'stu-3',
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    admission_number: 'ADM-003',
    first_name: 'Chidi',
    last_name: 'Wanjiku',
    date_of_birth: '2016-05-20',
    gender: 'FEMALE',
    status: 'ACTIVE',
    sensitive_data: {},
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'stu-4',
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    admission_number: 'ADM-004',
    first_name: 'Dara',
    last_name: 'Mutua',
    date_of_birth: '2016-07-02',
    gender: 'MALE',
    status: 'ACTIVE',
    sensitive_data: {},
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'stu-5',
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    admission_number: 'ADM-005',
    first_name: 'Elena',
    last_name: 'Njeri',
    date_of_birth: '2014-02-11',
    gender: 'FEMALE',
    status: 'ACTIVE',
    sensitive_data: {},
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

const ENROLLMENTS: Enrollment[] = [
  {
    id: 'enr-1',
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    student_id: 'stu-1',
    academic_year_id: YEAR_ID,
    grade_level_id: GRADE_4_ID,
    classroom_id: CLASS_G4_NORTH_ID,
    enrolled_at: '2026-01-05T00:00:00Z',
    is_active: true,
  },
  {
    id: 'enr-2',
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    student_id: 'stu-2',
    academic_year_id: YEAR_ID,
    grade_level_id: GRADE_4_ID,
    classroom_id: CLASS_G4_NORTH_ID,
    enrolled_at: '2026-01-05T00:00:00Z',
    is_active: true,
  },
  {
    id: 'enr-3',
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    student_id: 'stu-3',
    academic_year_id: YEAR_ID,
    grade_level_id: GRADE_4_ID,
    classroom_id: CLASS_G4_SOUTH_ID,
    enrolled_at: '2026-01-05T00:00:00Z',
    is_active: true,
  },
  {
    id: 'enr-4',
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    student_id: 'stu-4',
    academic_year_id: YEAR_ID,
    grade_level_id: GRADE_4_ID,
    classroom_id: CLASS_G4_SOUTH_ID,
    enrolled_at: '2026-01-05T00:00:00Z',
    is_active: true,
  },
  {
    id: 'enr-5',
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    student_id: 'stu-5',
    academic_year_id: YEAR_ID,
    grade_level_id: GRADE_6_ID,
    classroom_id: CLASS_G6_CEDAR_ID,
    enrolled_at: '2026-01-05T00:00:00Z',
    is_active: true,
  },
];

const TERMS: AcademicTerm[] = [
  {
    id: TERM_1_ID,
    tenant_id: TENANT_ID,
    academic_year_id: YEAR_ID,
    name: 'Term 1',
    start_date: '2026-01-05',
    end_date: '2026-04-02',
    is_current: true,
  },
  {
    id: TERM_2_ID,
    tenant_id: TENANT_ID,
    academic_year_id: YEAR_ID,
    name: 'Term 2',
    start_date: '2026-05-04',
    end_date: '2026-08-07',
    is_current: false,
  },
];

function createFeePlan(overrides: Partial<FeePlan> = {}): FeePlan {
  return {
    id: PLAN_ID,
    tenant_id: TENANT_ID,
    academic_year_id: YEAR_ID,
    academic_year_name: '2026',
    name: '2026 Standard Day Plan',
    status: 'ACTIVE',
    pricingMode: 'PER_GRADE',
    gradeIds: [GRADE_4_ID, GRADE_6_ID],
    linkedClassroomIds: [CLASS_G4_NORTH_ID, CLASS_G6_CEDAR_ID],
    termIds: [TERM_1_ID, TERM_2_ID],
    lineItems: [
      { key: 'tuition', label: 'Tuition', required: true },
      { key: 'lunch', label: 'Lunch', required: false },
    ],
    termAmounts: {
      tuition: { [TERM_1_ID]: 20000, [TERM_2_ID]: 20000 },
      lunch: { [TERM_1_ID]: 5000, [TERM_2_ID]: 5000 },
    },
    gradeTermAmounts: {
      [GRADE_4_ID]: {
        tuition: { [TERM_1_ID]: 30000, [TERM_2_ID]: 30000 },
        lunch: { [TERM_1_ID]: 5000, [TERM_2_ID]: 5000 },
      },
      [GRADE_6_ID]: {
        tuition: { [TERM_1_ID]: 40000, [TERM_2_ID]: 40000 },
        lunch: { [TERM_1_ID]: 6000, [TERM_2_ID]: 6000 },
      },
    },
    letterConfig: {
      defaultGradeId: GRADE_4_ID,
      includedTermIds: [TERM_1_ID, TERM_2_ID],
      layout: 'classic_official',
    },
    billedBatchCount: 0,
    lastBilledAt: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function createTenant(plans: FeePlan[], batches: FeeBillingBatch[] = []): Tenant {
  return {
    id: TENANT_ID,
    name: 'Acacia Ridge Academy',
    slug: 'acacia-ridge',
    domain: null,
    status: 'ACTIVE',
    school_type: 'STANDALONE',
    settings: {
      feePlans: plans,
      feeBillingBatches: batches,
    },
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

const mocks = vi.hoisted(() => ({
  workspace: {
    tenant: null as Tenant | null,
    can: vi.fn(),
    canAction: vi.fn(),
    currentBranchId: 'all',
    scopedBranches: [
      { id: 'br-1', name: 'Main Campus', currency: 'KES' },
    ],
    branchName: () => 'Main Campus',
    refresh: vi.fn(),
  },
  fetchGradeLevels: vi.fn(),
  fetchClassrooms: vi.fn(),
  fetchEnrollments: vi.fn(),
  fetchStudents: vi.fn(),
  fetchAcademicTerms: vi.fn(),
  fetchInvoices: vi.fn(),
  fetchFeePayments: vi.fn(),
  fetchFinanceSettings: vi.fn(),
  saveTenantFeePlansState: vi.fn(),
  bulkGenerateTermInvoices: vi.fn(),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  inScope: (rowBranchId: string | null | undefined, currentBranchId: string) =>
    currentBranchId === 'all' || !rowBranchId || rowBranchId === currentBranchId,
  useWorkspace: () => mocks.workspace,
}));

vi.mock('@/lib/api', () => ({
  fetchGradeLevels: mocks.fetchGradeLevels,
  fetchClassrooms: mocks.fetchClassrooms,
  fetchEnrollments: mocks.fetchEnrollments,
  fetchStudents: mocks.fetchStudents,
  fetchAcademicTerms: mocks.fetchAcademicTerms,
  fetchInvoices: mocks.fetchInvoices,
  fetchFeePayments: mocks.fetchFeePayments,
  fetchFinanceSettings: mocks.fetchFinanceSettings,
  saveTenantFeePlansState: mocks.saveTenantFeePlansState,
  bulkGenerateTermInvoices: mocks.bulkGenerateTermInvoices,
}));

import FeeLinksPage from './FeeLinksPage';

function buildGeneratedInvoices(
  studentIds: string[],
  perStudentAmount: number,
  dueDate: string,
  status: 'DRAFT' | 'ISSUED' = 'ISSUED'
): Invoice[] {
  return studentIds.map((studentId, index) => ({
    id: `inv-gen-${index + 1}`,
    tenant_id: TENANT_ID,
    branch_id: BRANCH_ID,
    student_id: studentId,
    invoice_number: `INV-2026-10${index + 1}`,
    currency: 'KES',
    total_amount: perStudentAmount,
    paid_amount: 0,
    status,
    due_date: dueDate,
    created_at: '2026-01-15T00:00:00Z',
  }));
}

describe('FeeLinksPage (/finance/fees/links)', () => {
  let invoicesStore: Invoice[];

  beforeEach(() => {
    vi.clearAllMocks();
    invoicesStore = [];
    mocks.workspace.tenant = createTenant([createFeePlan()]);
    mocks.workspace.can.mockReturnValue(true);
    mocks.workspace.canAction.mockReturnValue(true);
    mocks.workspace.refresh.mockResolvedValue(undefined);

    mocks.fetchGradeLevels.mockResolvedValue(GRADE_LEVELS);
    mocks.fetchClassrooms.mockResolvedValue(CLASSROOMS);
    mocks.fetchEnrollments.mockResolvedValue(ENROLLMENTS);
    mocks.fetchStudents.mockResolvedValue(STUDENTS);
    mocks.fetchAcademicTerms.mockResolvedValue(TERMS);
    mocks.fetchInvoices.mockImplementation(async () => [...invoicesStore]);
    mocks.fetchFeePayments.mockResolvedValue([]);
    mocks.fetchFinanceSettings.mockResolvedValue({
      tenant_id: TENANT_ID,
      base_currency: 'KES',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });
    mocks.saveTenantFeePlansState.mockResolvedValue(undefined);
    mocks.bulkGenerateTermInvoices.mockImplementation(
      async (params: {
        plan: FeePlan;
        term: AcademicTerm;
        selectedClassroomIds: string[];
        selectedLineKeys: string[];
        dueDate: string;
        status: 'DRAFT' | 'ISSUED';
        existingPlans?: FeePlan[];
        existingBatches?: FeeBillingBatch[];
      }) => {
        const alreadyBilled = new Set(
          (params.existingBatches ?? [])
            .filter(
              (b) =>
                b.fee_plan_id === params.plan.id && b.academic_term_id === params.term.id
            )
            .flatMap((b) => b.invoice_ids)
            .map((invId) => invoicesStore.find((i) => i.id === invId))
            .filter((inv): inv is Invoice => Boolean(inv && inv.status !== 'VOID'))
            .map((inv) => inv.student_id)
        );
        const targetStudentIds = ENROLLMENTS.filter(
          (e) =>
            e.is_active &&
            e.classroom_id &&
            params.selectedClassroomIds.includes(e.classroom_id) &&
            !alreadyBilled.has(e.student_id)
        ).map((e) => e.student_id);
        const perStudentAmount = params.selectedClassroomIds.includes(CLASS_G6_CEDAR_ID)
          ? 46000
          : 35000;
        const createdInvoices = buildGeneratedInvoices(
          targetStudentIds,
          perStudentAmount,
          params.dueDate,
          params.status
        );
        invoicesStore = [...invoicesStore, ...createdInvoices];
        const batch: FeeBillingBatch = {
          id: `batch-${(params.existingBatches?.length ?? 0) + 1}`,
          fee_plan_id: params.plan.id,
          academic_term_id: params.term.id,
          academic_term_name: params.term.name,
          classroom_ids: [...params.selectedClassroomIds],
          line_keys: [...params.selectedLineKeys],
          per_student_amount: perStudentAmount,
          invoice_count: createdInvoices.length,
          skipped_existing_count: alreadyBilled.size,
          total_amount: createdInvoices.length * perStudentAmount,
          due_date: params.dueDate,
          status: params.status,
          note: '',
          invoice_ids: createdInvoices.map((i) => i.id),
          created_at: '2026-01-15T00:00:00Z',
        };
        const updatedPlans = params.existingPlans ?? [params.plan];
        const updatedBatches = [...(params.existingBatches ?? []), batch];
        mocks.workspace.tenant = createTenant(updatedPlans, updatedBatches);
        return {
          createdCount: createdInvoices.length,
          skippedExistingCount: alreadyBilled.size,
          totalAmount: batch.total_amount,
          batch,
          updatedPlans,
          updatedBatches,
        };
      }
    );
  });

  it('denies access when finance and invoices permissions are absent', () => {
    mocks.workspace.can.mockReturnValue(false);
    render(
      <MemoryRouter>
        <FeeLinksPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Ask a tenant administrator to grant the Finance permission'
    );
    expect(mocks.fetchClassrooms).not.toHaveBeenCalled();
  });

  it('steps through Generate term invoices wizard for multi-stream grade and updates Actions status from Invoice to Invoiced', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <FeeLinksPage />
      </MemoryRouter>
    );

    const northCell = await screen.findByText('Grade 4 North');
    const northRow = northCell.closest('tr')!;
    expect(within(northRow).getByText('2 streams in grade')).toBeInTheDocument();
    expect(within(northRow).getByText('2 students')).toBeInTheDocument();

    await user.click(within(northRow).getByRole('button', { name: /^Invoice$/i }));

    const wizard = await screen.findByRole('region', {
      name: /Generate term invoices wizard/i,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Step 1: Plan & term
    expect(within(wizard).getByText(/Step 1 of 4/i)).toBeInTheDocument();
    expect(within(wizard).getByText('4 students selected')).toBeInTheDocument();
    await user.click(within(wizard).getByRole('button', { name: /Continue to classes/i }));

    // Step 2: Classes & streams (defaults all 2 streams of Grade 4)
    expect(within(wizard).getByText(/Step 2 of 4/i)).toBeInTheDocument();
    expect(within(wizard).getByText('All 2 streams in Grade 4')).toBeInTheDocument();
    expect(within(wizard).getByText(/Multi-stream grade:/)).toBeInTheDocument();
    expect(within(wizard).getByText('Grade 4 North')).toBeInTheDocument();
    expect(within(wizard).getByText('Grade 4 South')).toBeInTheDocument();
    expect(within(wizard).queryByText('Grade 6 Cedar')).not.toBeInTheDocument();
    await user.click(within(wizard).getByRole('button', { name: /Continue to fee lines/i }));

    // Step 3: Fee lines (Grade 4 PER_GRADE amount = 35,000 × 4 = 140,000)
    expect(within(wizard).getByText(/Step 3 of 4/i)).toBeInTheDocument();
    expect(within(wizard).getAllByText(/35,000/).length).toBeGreaterThanOrEqual(1);
    expect(within(wizard).getAllByText(/140,000/).length).toBeGreaterThanOrEqual(1);
    await user.click(
      within(wizard).getByRole('button', { name: /Continue to dates & generate/i })
    );

    // Step 4: Dates & generate
    expect(within(wizard).getByText(/Step 4 of 4/i)).toBeInTheDocument();
    expect(within(wizard).getByText(/Summary before posting/i)).toBeInTheDocument();
    const dueInput = within(wizard).getByLabelText(/Payment due date/i);
    await user.type(dueInput, '2026-02-15');
    await user.click(within(wizard).getByRole('button', { name: /^Generate invoices$/i }));

    await waitFor(() => {
      expect(mocks.bulkGenerateTermInvoices).toHaveBeenCalledTimes(1);
    });

    const callArg = mocks.bulkGenerateTermInvoices.mock.calls[0][0];
    expect(callArg.selectedClassroomIds).toEqual([CLASS_G4_NORTH_ID, CLASS_G4_SOUTH_ID]);
    expect(callArg.term.id).toBe(TERM_1_ID);
    expect(callArg.dueDate).toBe('2026-02-15');
    const updatedPlan = callArg.existingPlans.find((p: FeePlan) => p.id === PLAN_ID);
    expect(updatedPlan?.linkedClassroomIds).toContain(CLASS_G4_SOUTH_ID);

    // Wizard closes and Actions status transitions from Invoice to Invoiced for both streams of Grade 4
    await waitFor(() => {
      expect(
        screen.queryByRole('region', { name: /Generate term invoices wizard/i })
      ).not.toBeInTheDocument();
    });

    const refreshedNorthRow = (await screen.findByText('Grade 4 North')).closest('tr')!;
    const refreshedSouthRow = screen.getByText('Grade 4 South').closest('tr')!;
    const refreshedCedarRow = screen.getByText('Grade 6 Cedar').closest('tr')!;

    expect(within(refreshedNorthRow).getByText('Invoiced')).toBeInTheDocument();
    expect(
      within(refreshedNorthRow).queryByRole('button', { name: /^Invoice$/i })
    ).not.toBeInTheDocument();

    expect(within(refreshedSouthRow).getByText('Invoiced')).toBeInTheDocument();
    expect(
      within(refreshedSouthRow).queryByRole('button', { name: /^Invoice$/i })
    ).not.toBeInTheDocument();

    // Grade 6 Cedar was not in this batch, so its Actions button stays Invoice
    expect(within(refreshedCedarRow).getByRole('button', { name: /^Invoice$/i })).toBeInTheDocument();
    expect(within(refreshedCedarRow).queryByText('Invoiced')).not.toBeInTheDocument();
  });

  it('allows narrowing a multi-stream grade to a single stream and only marks that stream Invoiced', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <FeeLinksPage />
      </MemoryRouter>
    );

    const northCell = await screen.findByText('Grade 4 North');
    await user.click(
      within(northCell.closest('tr')!).getByRole('button', { name: /^Invoice$/i })
    );

    const wizard = await screen.findByRole('region', {
      name: /Generate term invoices wizard/i,
    });
    await user.click(within(wizard).getByRole('button', { name: /Continue to classes/i }));
    await user.click(within(wizard).getByRole('button', { name: 'Only Grade 4 North' }));

    expect(within(wizard).getByText('2 students selected')).toBeInTheDocument();
    await user.click(within(wizard).getByRole('button', { name: /Continue to fee lines/i }));
    expect(within(wizard).getAllByText(/70,000/).length).toBeGreaterThanOrEqual(1);
    await user.click(
      within(wizard).getByRole('button', { name: /Continue to dates & generate/i })
    );

    await user.type(within(wizard).getByLabelText(/Payment due date/i), '2026-02-15');
    await user.click(within(wizard).getByRole('button', { name: /^Generate invoices$/i }));

    await waitFor(() => {
      expect(mocks.bulkGenerateTermInvoices).toHaveBeenCalledTimes(1);
    });
    expect(mocks.bulkGenerateTermInvoices.mock.calls[0][0].selectedClassroomIds).toEqual([
      CLASS_G4_NORTH_ID,
    ]);

    const refreshedNorthRow = (await screen.findByText('Grade 4 North')).closest('tr')!;
    const refreshedSouthRow = screen.getByText('Grade 4 South').closest('tr')!;
    expect(within(refreshedNorthRow).getByText('Invoiced')).toBeInTheDocument();
    expect(within(refreshedSouthRow).getByRole('button', { name: /^Invoice$/i })).toBeInTheDocument();
  });

  it('keeps partially billed classrooms invoiceable, skips already-billed students, and honors VOIDed batches', async () => {
    const existingBatch: FeeBillingBatch = {
      id: 'batch-prev',
      fee_plan_id: PLAN_ID,
      academic_term_id: TERM_1_ID,
      academic_term_name: 'Term 1',
      classroom_ids: [CLASS_G4_NORTH_ID],
      line_keys: ['tuition', 'lunch'],
      per_student_amount: 35000,
      invoice_count: 1,
      skipped_existing_count: 0,
      total_amount: 35000,
      due_date: '2026-02-01',
      status: 'ISSUED',
      note: '',
      invoice_ids: ['inv-existing-1'],
      created_at: '2026-01-10T00:00:00Z',
    };
    const existingInv: Invoice = {
      id: 'inv-existing-1',
      tenant_id: TENANT_ID,
      branch_id: BRANCH_ID,
      student_id: 'stu-1',
      invoice_number: 'INV-2026-0001',
      currency: 'KES',
      total_amount: 35000,
      paid_amount: 0,
      status: 'ISSUED',
      due_date: '2026-02-01',
      created_at: '2026-01-10T00:00:00Z',
    };

    invoicesStore = [existingInv];
    mocks.workspace.tenant = createTenant([createFeePlan()], [existingBatch]);

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <FeeLinksPage />
      </MemoryRouter>
    );

    const northCell = await screen.findByText('Grade 4 North');
    const northRow = northCell.closest('tr')!;
    // Only 1 of 2 students is invoiced, so Invoice button remains active with partial status
    expect(within(northRow).getByText(/1\/2 invoiced/i)).toBeInTheDocument();
    await user.click(within(northRow).getByRole('button', { name: /^Invoice$/i }));

    const wizard = await screen.findByRole('region', {
      name: /Generate term invoices wizard/i,
    });
    await user.click(within(wizard).getByRole('button', { name: /Continue to classes/i }));
    await user.click(within(wizard).getByRole('button', { name: /Continue to fee lines/i }));

    expect(
      within(wizard).getByText(/1 enrolled student in these classes already have a Term 1 invoice/i)
    ).toBeInTheDocument();
    // 3 billable students × 35,000 = 105,000
    expect(within(wizard).getAllByText(/105,000/).length).toBeGreaterThanOrEqual(1);
  });

  it('reverts a classroom back to Invoice when its batch invoices are voided', async () => {
    const voidedBatch: FeeBillingBatch = {
      id: 'batch-voided',
      fee_plan_id: PLAN_ID,
      academic_term_id: TERM_1_ID,
      academic_term_name: 'Term 1',
      classroom_ids: [CLASS_G6_CEDAR_ID],
      line_keys: ['tuition', 'lunch'],
      per_student_amount: 46000,
      invoice_count: 1,
      skipped_existing_count: 0,
      total_amount: 46000,
      due_date: '2026-02-01',
      status: 'ISSUED',
      note: '',
      invoice_ids: ['inv-void-1'],
      created_at: '2026-01-10T00:00:00Z',
    };
    const voidInv: Invoice = {
      id: 'inv-void-1',
      tenant_id: TENANT_ID,
      branch_id: BRANCH_ID,
      student_id: 'stu-5',
      invoice_number: 'INV-2026-0009',
      currency: 'KES',
      total_amount: 46000,
      paid_amount: 0,
      status: 'VOID',
      due_date: '2026-02-01',
      created_at: '2026-01-10T00:00:00Z',
    };

    invoicesStore = [voidInv];
    mocks.workspace.tenant = createTenant([createFeePlan()], [voidedBatch]);

    render(
      <MemoryRouter>
        <FeeLinksPage />
      </MemoryRouter>
    );

    const cedarCell = await screen.findByText('Grade 6 Cedar');
    const cedarRow = cedarCell.closest('tr')!;
    expect(within(cedarRow).getByRole('button', { name: /^Invoice$/i })).toBeInTheDocument();
    expect(within(cedarRow).queryByText('Invoiced')).not.toBeInTheDocument();
  });

  it('supports single-stream grade invoicing through the wizard and Back step navigation', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <FeeLinksPage />
      </MemoryRouter>
    );

    const cedarCell = await screen.findByText('Grade 6 Cedar');
    await user.click(
      within(cedarCell.closest('tr')!).getByRole('button', { name: /^Invoice$/i })
    );

    const wizard = await screen.findByRole('region', {
      name: /Generate term invoices wizard/i,
    });
    expect(within(wizard).getByText('1 students selected')).toBeInTheDocument();

    await user.click(within(wizard).getByRole('button', { name: /Continue to classes/i }));
    expect(
      within(wizard).queryByRole('group', { name: /Grade stream billing scope/i })
    ).not.toBeInTheDocument();

    // Navigate back to Step 1 and forward again
    await user.click(within(wizard).getByRole('button', { name: /^Back$/i }));
    expect(within(wizard).getByText(/Step 1 of 4/i)).toBeInTheDocument();
    await user.click(within(wizard).getByRole('button', { name: /Continue to classes/i }));
    await user.click(within(wizard).getByRole('button', { name: /Continue to fee lines/i }));

    // Grade 6 per-grade fee = 40,000 + 6,000 = 46,000
    expect(within(wizard).getAllByText(/46,000/).length).toBeGreaterThanOrEqual(1);
    await user.click(
      within(wizard).getByRole('button', { name: /Continue to dates & generate/i })
    );
    await user.type(within(wizard).getByLabelText(/Payment due date/i), '2026-02-15');
    await user.click(within(wizard).getByRole('button', { name: /^Generate invoices$/i }));

    const refreshedCedarRow = (await screen.findByText('Grade 6 Cedar')).closest('tr')!;
    expect(within(refreshedCedarRow).getByText('Invoiced')).toBeInTheDocument();
  });
});
