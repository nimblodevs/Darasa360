import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  authUser: { id: 'usr-admin' },
  workspace: {
    can: vi.fn(),
    currentBranchId: 'all',
    scopedBranches: [
      { id: 'br-1', name: 'Main Campus', currency: 'KES' },
    ],
    branchName: (id: string | null | undefined) => (id === 'br-1' ? 'Main Campus' : 'All branches'),
  },
  fetchAccounts: vi.fn(),
  fetchFinanceAccountMappings: vi.fn(),
  fetchFinanceSettings: vi.fn(),
  fetchJournalEntries: vi.fn(),
  fetchJournalLines: vi.fn(),
  fetchCostCentres: vi.fn(),
  fetchFiscalPeriods: vi.fn(),
  fetchFiscalYears: vi.fn(),
  fetchProfiles: vi.fn(),
  createGlAccount: vi.fn(),
  updateGlAccount: vi.fn(),
  postManualJournal: vi.fn(),
  reverseGlJournal: vi.fn(),
  runPeriodCloseChecks: vi.fn(),
  lockFiscalPeriod: vi.fn(),
  reopenFiscalPeriod: vi.fn(),
  upsertCostCentre: vi.fn(),
  updateFinanceAccountMapping: vi.fn(),
  updateFinanceSettings: vi.fn(),
  postOpeningBalances: vi.fn(),
  fetchExpenses: vi.fn(),
  fetchBudgets: vi.fn(),
  fetchBudgetLines: vi.fn(),
  fetchPettyCashFloats: vi.fn(),
  fetchPettyCashTransactions: vi.fn(),
  fetchApprovalActions: vi.fn(),
  createOrSubmitExpense: vi.fn(),
  approveExpense: vi.fn(),
  rejectExpense: vi.fn(),
  payExpense: vi.fn(),
  openPettyCashFloat: vi.fn(),
  recordPettyCashDisbursement: vi.fn(),
  replenishPettyCashFloat: vi.fn(),
  saveBudgetWithLines: vi.fn(),
  approveBudget: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: mocks.authUser }),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  inScope: (rowBranchId: string | null | undefined, currentBranchId: string) =>
    currentBranchId === 'all' || !rowBranchId || rowBranchId === currentBranchId,
  useWorkspace: () => mocks.workspace,
}));

vi.mock('@/lib/api', () => ({
  fetchAccounts: mocks.fetchAccounts,
  fetchFinanceAccountMappings: mocks.fetchFinanceAccountMappings,
  fetchFinanceSettings: mocks.fetchFinanceSettings,
  fetchJournalEntries: mocks.fetchJournalEntries,
  fetchJournalLines: mocks.fetchJournalLines,
  fetchCostCentres: mocks.fetchCostCentres,
  fetchFiscalPeriods: mocks.fetchFiscalPeriods,
  fetchFiscalYears: mocks.fetchFiscalYears,
  fetchProfiles: mocks.fetchProfiles,
  createGlAccount: mocks.createGlAccount,
  updateGlAccount: mocks.updateGlAccount,
  postManualJournal: mocks.postManualJournal,
  reverseGlJournal: mocks.reverseGlJournal,
  runPeriodCloseChecks: mocks.runPeriodCloseChecks,
  lockFiscalPeriod: mocks.lockFiscalPeriod,
  reopenFiscalPeriod: mocks.reopenFiscalPeriod,
  upsertCostCentre: mocks.upsertCostCentre,
  updateFinanceAccountMapping: mocks.updateFinanceAccountMapping,
  updateFinanceSettings: mocks.updateFinanceSettings,
  postOpeningBalances: mocks.postOpeningBalances,
  fetchExpenses: mocks.fetchExpenses,
  fetchBudgets: mocks.fetchBudgets,
  fetchBudgetLines: mocks.fetchBudgetLines,
  fetchPettyCashFloats: mocks.fetchPettyCashFloats,
  fetchPettyCashTransactions: mocks.fetchPettyCashTransactions,
  fetchApprovalActions: mocks.fetchApprovalActions,
  createOrSubmitExpense: mocks.createOrSubmitExpense,
  approveExpense: mocks.approveExpense,
  rejectExpense: mocks.rejectExpense,
  payExpense: mocks.payExpense,
  openPettyCashFloat: mocks.openPettyCashFloat,
  recordPettyCashDisbursement: mocks.recordPettyCashDisbursement,
  replenishPettyCashFloat: mocks.replenishPettyCashFloat,
  saveBudgetWithLines: mocks.saveBudgetWithLines,
  approveBudget: mocks.approveBudget,
}));

import ChartOfAccountsPage from './ChartOfAccountsPage';
import GeneralLedgerPage from './GeneralLedgerPage';
import FinanceSetupPage from './FinanceSetupPage';
import ExpensesPage from './ExpensesPage';

const ACCOUNTS = [
  {
    id: 'acc-1000',
    tenant_id: 'ten-1',
    code: '1000',
    name: 'Cash on Hand',
    account_type: 'ASSET',
    parent_id: null,
    is_postable: true,
    is_system: true,
    normal_balance: 'DEBIT',
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'acc-1100',
    tenant_id: 'ten-1',
    code: '1100',
    name: 'Fees Receivable',
    account_type: 'ASSET',
    parent_id: null,
    is_postable: true,
    is_system: true,
    normal_balance: 'DEBIT',
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'acc-4000',
    tenant_id: 'ten-1',
    code: '4000',
    name: 'Fees Income',
    account_type: 'INCOME',
    parent_id: null,
    is_postable: true,
    is_system: true,
    normal_balance: 'CREDIT',
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'acc-5100',
    tenant_id: 'ten-1',
    code: '5100',
    name: 'Utilities',
    account_type: 'EXPENSE',
    parent_id: null,
    is_postable: true,
    is_system: false,
    normal_balance: 'DEBIT',
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
  },
];

const YEARS = [
  {
    id: 'fy-1',
    tenant_id: 'ten-1',
    academic_year_id: 'ay-1',
    name: '2026 Academic Year',
    start_date: '2026-01-01',
    end_date: '2026-12-31',
    status: 'OPEN',
    created_at: '2026-01-01T00:00:00Z',
  },
];

const PERIODS = [
  {
    id: 'fp-1',
    tenant_id: 'ten-1',
    fiscal_year_id: 'fy-1',
    academic_term_id: 'term-1',
    name: 'Term 2',
    start_date: '2026-05-01',
    end_date: '2026-08-31',
    status: 'OPEN',
    locked_by: null,
    locked_at: null,
    created_at: '2026-01-01T00:00:00Z',
  },
];

const ENTRIES = [
  {
    id: 'jrn-1',
    tenant_id: 'ten-1',
    branch_id: 'br-1',
    entry_no: 'JRN-00000001',
    entry_date: '2026-05-04',
    period_id: 'fp-1',
    source_type: 'MANUAL',
    source_id: null,
    reference: 'JV-001',
    description: 'Manual utility accrual',
    status: 'POSTED',
    reversed_by_entry_id: null,
    idempotency_key: null,
    created_by: 'usr-admin',
    approved_by: 'usr-admin',
    posted_at: '2026-05-04T09:00:00Z',
  },
];

const LINES = [
  {
    id: 'jl-1',
    tenant_id: 'ten-1',
    entry_id: 'jrn-1',
    account_id: 'acc-5100',
    cost_centre_id: 'cc-1',
    debit: 10000,
    credit: 0,
    memo: 'Power bill',
    created_at: '2026-05-04T09:00:00Z',
  },
  {
    id: 'jl-2',
    tenant_id: 'ten-1',
    entry_id: 'jrn-1',
    account_id: 'acc-1000',
    cost_centre_id: null,
    debit: 0,
    credit: 10000,
    memo: 'Cash paid',
    created_at: '2026-05-04T09:00:00Z',
  },
];

describe('Finance Back-Office workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.workspace.can.mockReturnValue(true);
    mocks.authUser = { id: 'usr-admin' };

    mocks.fetchFinanceSettings.mockResolvedValue({
      tenant_id: 'ten-1',
      base_currency: 'KES',
      strict_budget: false,
      allow_negative_stock: false,
      vat_recoverable: false,
      match_tolerance_pct: 2,
      default_payment_terms_days: 30,
      receipt_required_above: 500,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });
    mocks.fetchAccounts.mockResolvedValue(ACCOUNTS);
    mocks.fetchFinanceAccountMappings.mockResolvedValue([
      {
        tenant_id: 'ten-1',
        mapping_key: 'FEE_RECEIVABLE',
        account_id: 'acc-1100',
        created_at: '2026-01-01T00:00:00Z',
      },
    ]);
    mocks.fetchFiscalYears.mockResolvedValue(YEARS);
    mocks.fetchFiscalPeriods.mockResolvedValue(PERIODS);
    mocks.fetchCostCentres.mockResolvedValue([
      {
        id: 'cc-1',
        tenant_id: 'ten-1',
        branch_id: null,
        name: 'Maintenance',
        head_staff_id: 'usr-admin',
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
      },
    ]);
    mocks.fetchProfiles.mockResolvedValue([
      {
        id: 'usr-admin',
        tenant_id: 'ten-1',
        email: 'admin@school.edu',
        first_name: 'Amina',
        last_name: 'Ochieng',
        role: 'admin',
        is_platform_admin: false,
        is_active: true,
        last_login_at: null,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'usr-staff',
        tenant_id: 'ten-1',
        email: 'bursar@school.edu',
        first_name: 'Peter',
        last_name: 'Mwangi',
        role: 'staff',
        is_platform_admin: false,
        is_active: true,
        last_login_at: null,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
    ]);
    mocks.fetchJournalEntries.mockResolvedValue(ENTRIES);
    mocks.fetchJournalLines.mockResolvedValue(LINES);
    mocks.fetchExpenses.mockResolvedValue([
      {
        id: 'exp-1',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        expense_no: 'EXP-2026-00001',
        expense_date: '2026-05-05',
        cost_centre_id: 'cc-1',
        account_id: 'acc-5100',
        payee_name: 'Kenya Power',
        description: 'Campus electricity',
        amount: 4500,
        vat_amount: 0,
        total_amount: 4500,
        payment_method: 'BANK',
        payment_reference: null,
        receipt_url: 'KPLC-8841',
        status: 'SUBMITTED',
        rejection_reason: null,
        created_by: 'usr-staff',
        approved_by: null,
        paid_by: null,
        approved_at: null,
        paid_at: null,
        journal_entry_id: null,
        created_at: '2026-05-05T09:00:00Z',
        updated_at: '2026-05-05T09:00:00Z',
      },
      {
        id: 'exp-2',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        expense_no: 'EXP-2026-00002',
        expense_date: '2026-05-06',
        cost_centre_id: 'cc-1',
        account_id: 'acc-5100',
        payee_name: 'Self Submitted Supply',
        description: 'Self prepared expense',
        amount: 1200,
        vat_amount: 0,
        total_amount: 1200,
        payment_method: 'BANK',
        payment_reference: null,
        receipt_url: 'INV-12',
        status: 'SUBMITTED',
        rejection_reason: null,
        created_by: 'usr-admin',
        approved_by: null,
        paid_by: null,
        approved_at: null,
        paid_at: null,
        journal_entry_id: null,
        created_at: '2026-05-06T09:00:00Z',
        updated_at: '2026-05-06T09:00:00Z',
      },
      {
        id: 'exp-3',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        expense_no: 'EXP-2026-00003',
        expense_date: '2026-05-07',
        cost_centre_id: 'cc-1',
        account_id: 'acc-5100',
        payee_name: 'Nairobi Water',
        description: 'Water bill',
        amount: 3200,
        vat_amount: 0,
        total_amount: 3200,
        payment_method: 'BANK',
        payment_reference: null,
        receipt_url: 'NWSC-22',
        status: 'APPROVED',
        rejection_reason: null,
        created_by: 'usr-staff',
        approved_by: 'usr-admin',
        paid_by: null,
        approved_at: '2026-05-07T10:00:00Z',
        paid_at: null,
        journal_entry_id: null,
        created_at: '2026-05-07T08:00:00Z',
        updated_at: '2026-05-07T10:00:00Z',
      },
    ]);
    mocks.fetchBudgets.mockResolvedValue([
      {
        id: 'bdg-1',
        tenant_id: 'ten-1',
        fiscal_year_id: 'fy-1',
        cost_centre_id: 'cc-1',
        name: '2026 Academic Year · Maintenance Budget',
        status: 'APPROVED',
        created_by: 'usr-staff',
        approved_by: 'usr-admin',
        approved_at: '2026-01-10T00:00:00Z',
        created_at: '2026-01-05T00:00:00Z',
        updated_at: '2026-01-10T00:00:00Z',
      },
    ]);
    mocks.fetchBudgetLines.mockResolvedValue([
      {
        id: 'bl-1',
        tenant_id: 'ten-1',
        budget_id: 'bdg-1',
        account_id: 'acc-5100',
        period_id: null,
        allocated_amount: 50000,
        notes: 'Annual utilities budget',
        created_at: '2026-01-05T00:00:00Z',
        updated_at: '2026-01-05T00:00:00Z',
      },
    ]);
    mocks.fetchPettyCashFloats.mockResolvedValue([
      {
        id: 'pf-1',
        tenant_id: 'ten-1',
        branch_id: 'br-1',
        name: 'Main Campus Imprest Float',
        custodian_id: 'usr-staff',
        gl_account_id: 'acc-1000',
        float_limit: 20000,
        current_balance: 18500,
        is_active: true,
        created_at: '2026-01-05T00:00:00Z',
        updated_at: '2026-01-05T00:00:00Z',
      },
    ]);
    mocks.fetchPettyCashTransactions.mockResolvedValue([
      {
        id: 'pcv-1',
        tenant_id: 'ten-1',
        float_id: 'pf-1',
        tx_no: 'PCV-2026-00001',
        tx_date: '2026-05-02',
        tx_type: 'DISBURSEMENT',
        account_id: 'acc-5100',
        cost_centre_id: 'cc-1',
        payee_name: 'Office Mart',
        description: 'Bulb replacement',
        amount: 1500,
        receipt_ref: 'RCP-12',
        created_by: 'usr-staff',
        approved_by: null,
        journal_entry_id: 'jrn-1',
        created_at: '2026-05-02T10:00:00Z',
      },
    ]);
    mocks.fetchApprovalActions.mockResolvedValue([]);
  });

  it('supports GL account creation and Income & Expenditure / Balance Sheet / Cash Book on ChartOfAccountsPage', async () => {
    const user = userEvent.setup();
    mocks.createGlAccount.mockResolvedValue({
      ...ACCOUNTS[3],
      id: 'acc-5240',
      code: '5240',
      name: 'Lab Consumables',
    });

    render(
      <MemoryRouter>
        <ChartOfAccountsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Cash on Hand')).toBeInTheDocument();

    // Open New Account dialog and create an account
    await user.click(screen.getByRole('button', { name: /New account/i }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Account code'), '5240');
    await user.type(within(dialog).getByLabelText('Account name'), 'Lab Consumables');
    await user.click(within(dialog).getByRole('button', { name: /Create account/i }));

    expect(mocks.createGlAccount).toHaveBeenCalledWith(
      expect.objectContaining({
        code: '5240',
        name: 'Lab Consumables',
        account_type: 'EXPENSE',
      })
    );

    // Switch to Financial statements -> Income & Expenditure, Balance Sheet, Cash Book
    await user.click(screen.getByRole('tab', { name: /Financial statements/i }));
    expect(await screen.findByText('Total Expenditure')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Balance sheet/i }));
    expect(await screen.findByText('Total Assets')).toBeInTheDocument();
    expect(screen.getByText('Current Period Surplus / (Deficit)')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Cash book/i }));
    expect(await screen.findByLabelText('Cash or bank account')).toBeInTheDocument();
    expect(screen.getByText('JRN-00000001')).toBeInTheDocument();
  });

  it('posts a balanced manual journal and reverses an eligible entry on GeneralLedgerPage', async () => {
    const user = userEvent.setup();
    mocks.postManualJournal.mockResolvedValue({
      ...ENTRIES[0],
      id: 'jrn-new',
      entry_no: 'JRN-00000002',
    });
    mocks.reverseGlJournal.mockResolvedValue({
      ...ENTRIES[0],
      id: 'jrn-rev',
      entry_no: 'JRN-00000003',
      source_type: 'REVERSAL',
    });

    render(
      <MemoryRouter>
        <GeneralLedgerPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('JRN-00000001')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /New manual journal/i }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Description'), 'Accrue water expense');
    fireEvent.change(within(dialog).getByLabelText('Line 1 debit'), { target: { value: '2500' } });
    fireEvent.change(within(dialog).getByLabelText('Line 2 credit'), { target: { value: '2500' } });
    await user.click(within(dialog).getByRole('button', { name: /Post journal entry/i }));

    expect(mocks.postManualJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        description: 'Accrue water expense',
        lines: expect.arrayContaining([
          expect.objectContaining({ debit: 2500, credit: 0 }),
          expect.objectContaining({ debit: 0, credit: 2500 }),
        ]),
      })
    );

    // Trigger reversal on JRN-00000001
    await user.click(screen.getByRole('button', { name: 'Reverse journal entry JRN-00000001' }));
    const revDialog = await screen.findByRole('dialog');
    await user.type(within(revDialog).getByLabelText('Reason for reversal'), 'Posted to wrong month');
    await user.click(within(revDialog).getByRole('button', { name: /Confirm reversal/i }));

    expect(mocks.reverseGlJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        entry_id: 'jrn-1',
        reason: 'Posted to wrong month',
      })
    );
  });

  it('runs period close checks, locks period, and updates policies on FinanceSetupPage', async () => {
    const user = userEvent.setup();
    mocks.runPeriodCloseChecks.mockResolvedValue({
      period_id: 'fp-1',
      period_name: 'Term 2',
      trial_balance_diff: 0,
      trial_balance_ok: true,
      gl_fees_receivable: 0,
      subledger_fees_receivable: 0,
      ar_variance: 0,
      unapproved_expenses_count: 0,
      draft_invoices_count: 0,
      checked_at: '2026-05-10T10:00:00Z',
    });
    mocks.lockFiscalPeriod.mockResolvedValue({ ...PERIODS[0], status: 'LOCKED' });
    mocks.updateFinanceSettings.mockResolvedValue({
      tenant_id: 'ten-1',
      base_currency: 'KES',
      strict_budget: true,
      allow_negative_stock: false,
      vat_recoverable: false,
      match_tolerance_pct: 2,
      default_payment_terms_days: 30,
      receipt_required_above: 500,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });

    render(
      <MemoryRouter>
        <FinanceSetupPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Term 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Run close & lock/i }));
    const closeDialog = await screen.findByRole('dialog');
    expect(await within(closeDialog).findByText('Balanced')).toBeInTheDocument();
    await user.click(within(closeDialog).getByRole('button', { name: /Confirm lock period/i }));
    expect(mocks.lockFiscalPeriod).toHaveBeenCalledWith('fp-1');

    // Update finance policies
    await user.click(screen.getByRole('tab', { name: /Policies & controls/i }));
    await user.click(await screen.findByRole('button', { name: /Save finance policies/i }));
    expect(mocks.updateFinanceSettings).toHaveBeenCalled();
  });

  it('handles expense submission, SoD approval guard, disbursement to GL, petty cash, and budget variance on ExpensesPage', async () => {
    const user = userEvent.setup();
    mocks.approveExpense.mockImplementation(async (id: string) => {
      if (id === 'exp-2') {
        throw new Error('SOD_VIOLATION: Preparer cannot approve their own expense');
      }
      return { id, status: 'APPROVED' };
    });
    mocks.payExpense.mockResolvedValue({
      id: 'exp-3',
      expense_no: 'EXP-2026-00003',
      status: 'PAID',
      journal_entry_id: 'jrn-pay-exp',
    });
    mocks.saveBudgetWithLines.mockResolvedValue({ id: 'bdg-1' });

    render(
      <MemoryRouter>
        <ExpensesPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('EXP-2026-00001')).toBeInTheDocument();

    // Test SoD error alert on self-prepared EXP-2026-00002
    const rows = screen.getAllByRole('row');
    const exp2Row = rows.find((r) => within(r).queryByText('EXP-2026-00002'))!;
    await user.click(within(exp2Row).getByRole('button', { name: /Approve/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('SOD_VIOLATION');

    // Approve peer-submitted EXP-2026-00001
    const exp1Row = screen.getAllByRole('row').find((r) => within(r).queryByText('EXP-2026-00001'))!;
    await user.click(within(exp1Row).getByRole('button', { name: /Approve/i }));
    expect(mocks.approveExpense).toHaveBeenCalledWith('exp-1');

    // Pay approved EXP-2026-00003
    const exp3Row = screen.getAllByRole('row').find((r) => within(r).queryByText('EXP-2026-00003'))!;
    await user.click(within(exp3Row).getByRole('button', { name: /Pay & post/i }));
    const payDialog = await screen.findByRole('dialog');
    await user.click(within(payDialog).getByRole('button', { name: /Confirm payment & post GL/i }));
    expect(mocks.payExpense).toHaveBeenCalledWith('exp-3', undefined);

    // Petty Cash tab
    await user.click(screen.getByRole('tab', { name: /Petty cash/i }));
    const floatMatches = await screen.findAllByText('Main Campus Imprest Float');
    expect(floatMatches.length).toBeGreaterThan(0);
    expect(screen.getByText('PCV-2026-00001')).toBeInTheDocument();

    // Budgets & Variance tab
    await user.click(screen.getByRole('tab', { name: /Budgets & variance/i }));
    expect(await screen.findByText(/Annual utilities budget/i)).toBeInTheDocument();
    expect(screen.getAllByText(/20%/).length).toBeGreaterThan(0);
  });
});
