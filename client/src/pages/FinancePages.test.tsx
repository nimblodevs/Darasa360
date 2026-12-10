import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  workspace: {
    can: vi.fn(),
    currentBranchId: 'all',
    scopedBranches: [
      { id: 'br-1', name: 'Main Campus', currency: 'KES' },
      { id: 'br-2', name: 'Westlands Annex', currency: 'KES' },
    ],
    branchName: (id: string | null | undefined) => {
      if (id === 'br-1') return 'Main Campus';
      if (id === 'br-2') return 'Westlands Annex';
      return 'All branches';
    },
  },
  fetchFeePayments: vi.fn(),
  fetchInvoices: vi.fn(),
  fetchStudents: vi.fn(),
  fetchJournalEntries: vi.fn(),
  fetchJournalLines: vi.fn(),
  fetchAccounts: vi.fn(),
  fetchCostCentres: vi.fn(),
  fetchFiscalPeriods: vi.fn(),
  fetchFiscalYears: vi.fn(),
  fetchFinanceSettings: vi.fn(),
  fetchFinanceAccountMappings: vi.fn(),
  fetchProfiles: vi.fn(),
  recordPayment: vi.fn(),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  inScope: (rowBranchId: string | null | undefined, currentBranchId: string) =>
    currentBranchId === 'all' || !rowBranchId || rowBranchId === currentBranchId,
  useWorkspace: () => mocks.workspace,
}));

vi.mock('@/lib/api', () => ({
  fetchFeePayments: mocks.fetchFeePayments,
  fetchInvoices: mocks.fetchInvoices,
  fetchStudents: mocks.fetchStudents,
  fetchJournalEntries: mocks.fetchJournalEntries,
  fetchJournalLines: mocks.fetchJournalLines,
  fetchAccounts: mocks.fetchAccounts,
  fetchCostCentres: mocks.fetchCostCentres,
  fetchFiscalPeriods: mocks.fetchFiscalPeriods,
  fetchFiscalYears: mocks.fetchFiscalYears,
  fetchFinanceSettings: mocks.fetchFinanceSettings,
  fetchFinanceAccountMappings: mocks.fetchFinanceAccountMappings,
  fetchProfiles: mocks.fetchProfiles,
  recordPayment: mocks.recordPayment,
}));

import FeePaymentsPage from './FeePaymentsPage';
import GeneralLedgerPage from './GeneralLedgerPage';
import ChartOfAccountsPage from './ChartOfAccountsPage';
import FinanceSetupPage from './FinanceSetupPage';

const SEED_ACCOUNTS = [
  {
    id: 'acc-1020',
    tenant_id: 'ten-1',
    code: '1020',
    name: 'M-Pesa Clearing',
    account_type: 'ASSET',
    parent_id: null,
    is_postable: true,
    normal_balance: 'DEBIT',
    is_active: true,
    created_at: '2026-01-10T08:00:00Z',
  },
  {
    id: 'acc-1100',
    tenant_id: 'ten-1',
    code: '1100',
    name: 'Fees Receivable',
    account_type: 'ASSET',
    parent_id: null,
    is_postable: true,
    normal_balance: 'DEBIT',
    is_active: true,
    created_at: '2026-01-10T08:00:00Z',
  },
  {
    id: 'acc-4000',
    tenant_id: 'ten-1',
    code: '4000',
    name: 'Fees Income',
    account_type: 'INCOME',
    parent_id: null,
    is_postable: true,
    normal_balance: 'CREDIT',
    is_active: true,
    created_at: '2026-01-10T08:00:00Z',
  },
];

const SEED_YEARS = [
  {
    id: 'fy-1',
    tenant_id: 'ten-1',
    academic_year_id: 'ay-1',
    name: '2026 Academic Year',
    start_date: '2026-01-05',
    end_date: '2026-11-27',
    status: 'OPEN',
    created_at: '2026-01-10T08:00:00Z',
  },
];

const SEED_PERIODS = [
  {
    id: 'fp-1',
    tenant_id: 'ten-1',
    fiscal_year_id: 'fy-1',
    academic_term_id: 'term-1',
    name: 'Term 2',
    start_date: '2026-05-04',
    end_date: '2026-08-07',
    status: 'OPEN',
    created_at: '2026-01-10T08:00:00Z',
  },
];

const SEED_ENTRIES = [
  {
    id: 'jrn-1',
    tenant_id: 'ten-1',
    branch_id: 'br-1',
    entry_no: 'JRN-00000001',
    entry_date: '2026-05-04',
    period_id: 'fp-1',
    source_type: 'FEE_INVOICE',
    source_id: 'inv-1',
    description: 'Fee invoice INV-2026-0001 issued',
    status: 'POSTED',
    reversed_by_entry_id: null,
    created_by: 'usr-1',
    approved_by: null,
    posted_at: '2026-05-04T09:00:00Z',
  },
  {
    id: 'jrn-2',
    tenant_id: 'ten-1',
    branch_id: 'br-1',
    entry_no: 'JRN-00000002',
    entry_date: '2026-05-06',
    period_id: 'fp-1',
    source_type: 'FEE_PAYMENT',
    source_id: 'pay-1',
    description: 'Payment received for invoice INV-2026-0001',
    status: 'POSTED',
    reversed_by_entry_id: null,
    created_by: 'usr-2',
    approved_by: null,
    posted_at: '2026-05-06T12:00:00Z',
  },
];

const SEED_LINES = [
  {
    id: 'jl-1',
    tenant_id: 'ten-1',
    entry_id: 'jrn-1',
    account_id: 'acc-1100',
    cost_centre_id: 'cc-1',
    debit: 45000,
    credit: 0,
    memo: 'Student fees receivable',
    created_at: '2026-05-04T09:00:00Z',
  },
  {
    id: 'jl-2',
    tenant_id: 'ten-1',
    entry_id: 'jrn-1',
    account_id: 'acc-4000',
    cost_centre_id: 'cc-1',
    debit: 0,
    credit: 45000,
    memo: 'Fees income',
    created_at: '2026-05-04T09:00:00Z',
  },
  {
    id: 'jl-3',
    tenant_id: 'ten-1',
    entry_id: 'jrn-2',
    account_id: 'acc-1020',
    cost_centre_id: null,
    debit: 45000,
    credit: 0,
    memo: 'Fee payment received',
    created_at: '2026-05-06T12:00:00Z',
  },
  {
    id: 'jl-4',
    tenant_id: 'ten-1',
    entry_id: 'jrn-2',
    account_id: 'acc-1100',
    cost_centre_id: null,
    debit: 0,
    credit: 45000,
    memo: 'Reduce fees receivable',
    created_at: '2026-05-06T12:00:00Z',
  },
];

describe('Finance module pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.workspace.can.mockReturnValue(true);
    mocks.workspace.currentBranchId = 'all';

    mocks.fetchFinanceSettings.mockResolvedValue({
      tenant_id: 'ten-1',
      base_currency: 'KES',
      created_at: '2026-01-10T08:00:00Z',
      updated_at: '2026-01-10T08:00:00Z',
    });
    mocks.fetchFiscalYears.mockResolvedValue(SEED_YEARS);
    mocks.fetchFiscalPeriods.mockResolvedValue(SEED_PERIODS);
    mocks.fetchAccounts.mockResolvedValue(SEED_ACCOUNTS);
    mocks.fetchCostCentres.mockResolvedValue([
      {
        id: 'cc-1',
        tenant_id: 'ten-1',
        branch_id: null,
        name: 'Academics',
        head_staff_id: 'usr-1',
        is_active: true,
        created_at: '2026-01-10T08:00:00Z',
      },
    ]);
    mocks.fetchFinanceAccountMappings.mockResolvedValue([
      { tenant_id: 'ten-1', mapping_key: 'FEE_RECEIVABLE', account_id: 'acc-1100', created_at: '2026-01-10T08:00:00Z' },
      { tenant_id: 'ten-1', mapping_key: 'FEE_INCOME', account_id: 'acc-4000', created_at: '2026-01-10T08:00:00Z' },
      { tenant_id: 'ten-1', mapping_key: 'FEE_MPESA', account_id: 'acc-1020', created_at: '2026-01-10T08:00:00Z' },
    ]);
    mocks.fetchJournalEntries.mockResolvedValue(SEED_ENTRIES);
    mocks.fetchJournalLines.mockResolvedValue(SEED_LINES);
    mocks.fetchFeePayments.mockResolvedValue([
      {
        id: 'pay-1',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        invoice_id: 'inv-1',
        amount: 45000,
        method: 'MPESA',
        reference: 'MPESA-9041K',
        paid_at: '2026-05-06T12:00:00Z',
        received_by: 'usr-2',
        journal_entry_id: 'jrn-2',
        created_at: '2026-05-06T12:00:00Z',
      },
    ]);
    mocks.fetchInvoices.mockResolvedValue([
      {
        id: 'inv-1',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        student_id: 'stu-1',
        invoice_number: 'INV-2026-0001',
        currency: 'KES',
        total_amount: 45000,
        paid_amount: 45000,
        status: 'PAID',
        due_date: '2026-05-20',
        created_at: '2026-05-04T09:00:00Z',
      },
    ]);
    mocks.fetchStudents.mockResolvedValue([
      {
        id: 'stu-1',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        admission_number: 'ADM-2026-001',
        first_name: 'Zuri',
        last_name: 'Kamau',
        date_of_birth: '2013-04-12',
        gender: 'Female',
        status: 'ACTIVE',
        sensitive_data: {},
        created_at: '2026-01-10T08:00:00Z',
        updated_at: '2026-01-10T08:00:00Z',
      },
    ]);
    mocks.fetchProfiles.mockResolvedValue([
      {
        id: 'usr-1',
        tenant_id: 'ten-1',
        email: 'admin@riverside-intl.edu',
        first_name: 'Amina',
        last_name: 'Ochieng',
        role: 'admin',
        is_platform_admin: true,
        is_active: true,
        last_login_at: null,
        created_at: '2026-01-10T08:00:00Z',
        updated_at: '2026-01-10T08:00:00Z',
      },
    ]);
  });

  it('blocks access to Finance pages when the finance module permission is absent', () => {
    mocks.workspace.can.mockReturnValue(false);
    render(
      <MemoryRouter>
        <GeneralLedgerPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Ask a tenant administrator to grant the Finance permission'
    );
    expect(mocks.fetchJournalEntries).not.toHaveBeenCalled();
  });

  it('renders FeePaymentsPage, channel sub-tabs, and inline linked journal inspector', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <FeePaymentsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('INV-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('MPESA-9041K')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'JRN-00000002' }));
    const inspector = await screen.findByRole('region', { name: /Journal entry JRN-00000002/i });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(inspector).getByText('M-Pesa Clearing')).toBeInTheDocument();
    expect(within(inspector).getByText('Reduce fees receivable')).toBeInTheDocument();
  });

  it('renders GeneralLedgerPage entries, status sub-tabs, and switches to the Ledger lines tab', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <GeneralLedgerPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('JRN-00000001')).toBeInTheDocument();
    expect(screen.getByText('Fee invoice INV-2026-0001 issued')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Ledger lines/i }));
    expect(await screen.findByText('Student fees receivable')).toBeInTheDocument();
    expect(screen.getByText('Fees income')).toBeInTheDocument();
  });

  it('computes trial balance on ChartOfAccountsPage, filters by sub-tab, and opens inline account activity', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ChartOfAccountsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Balanced \(Dr = Cr .*90,000(\.00)?\)/)).toBeInTheDocument();
    expect(screen.getByText('Fees Receivable')).toBeInTheDocument();
    expect(screen.getByText('Fees Income')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Income' }));
    expect(screen.getByText('Fees Income')).toBeInTheDocument();
    expect(screen.queryByText('M-Pesa Clearing')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'View activity for 4000 Fees Income' }));
    const inspector = await screen.findByRole('region', {
      name: /Account activity 4000 Fees Income/i,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(inspector).getByText('4000 · Fees Income')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Trial balance statement/i }));
    expect(await screen.findByText('Asset accounts')).toBeInTheDocument();
  });

  it('renders FinanceSetupPage two-tier tabs for periods, cost centres, mappings, and channels', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <FinanceSetupPage />
      </MemoryRouter>
    );

    expect((await screen.findAllByText('2026 Academic Year')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Term 2')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Cost centres' }));
    expect(await screen.findByText('Academics')).toBeInTheDocument();
    expect(screen.getByText('Amina Ochieng')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Account mappings' }));
    expect(await screen.findByText('FEE_RECEIVABLE')).toBeInTheDocument();
    expect(screen.getByText('Fees Receivable')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Payment channels' }));
    expect(
      await screen.findByRole('tab', { name: /Payouts & Stripe Connect/i })
    ).toBeInTheDocument();
  });
});
