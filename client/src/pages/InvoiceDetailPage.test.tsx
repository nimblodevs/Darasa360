import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import InvoiceDetailPage from '@/pages/InvoiceDetailPage';
import { fetchInvoices, fetchTenant } from '@/lib/api';
import { buildInvoiceBreakdown } from '@/lib/invoice-breakdown';
import { postLibraryFineToFees, listLibraryFines } from '@/lib/libraryApi';
import { localData } from '@/lib/local-data';
import type { FeeBillingBatch, FeePlan, Invoice, Tenant } from '@/types/types';

const TENANT_ID = '10000001-0000-4000-8000-000000000001';

let currentTenantState: Tenant = {
  id: TENANT_ID,
  name: 'Acacia Ridge Academy',
  slug: 'acacia-ridge',
  domain: null,
  status: 'ACTIVE',
  school_type: 'MULTI_BRANCH',
  settings: {},
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const mockRefresh = vi.fn(async () => {
  const latest = await fetchTenant();
  if (latest) {
    currentTenantState = latest;
  }
});

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: {
      id: 'usr-1',
      email: 'admin@acaciaridge.edu',
      first_name: 'Amina',
      last_name: 'Ochieng',
    },
  }),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  inScope: () => true,
  useWorkspace: () => {
    const [, setTick] = useState(0);
    return {
      tenant: currentTenantState,
      branches: [],
      roles: [],
      assignments: [],
      profiles: [],
      schools: [],
      guardian: null,
      homeTenantId: TENANT_ID,
      isPlatformAdmin: false,
      isAdmin: true,
      loading: false,
      currentBranchId: 'all',
      setCurrentBranchId: vi.fn(),
      allowedBranchIds: [],
      scopedBranches: [
        {
          id: '20000001-0000-4000-8000-000000000001',
          tenant_id: TENANT_ID,
          name: 'Main Campus',
          code: 'MAIN',
          timezone: 'Africa/Nairobi',
          currency: 'KES',
          address: {},
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      permissions: ['dashboard', 'finance', 'invoices', 'students', 'organization', 'users', 'library'],
      can: () => true,
      canAction: () => true,
      canWallet: () => true,
      canPar: () => true,
      canManageTenantModule: () => true,
      branchName: () => 'Main Campus',
      switchSchool: vi.fn(),
      refresh: async () => {
        await mockRefresh();
        setTick((t) => t + 1);
      },
    };
  },
}));

describe('buildInvoiceBreakdown', () => {
  it('combines fee plan lines, linked library fines, and base charges to reconcile to invoice total', () => {
    const invoice: Invoice = {
      id: 'inv-1',
      tenant_id: TENANT_ID,
      branch_id: 'br-1',
      student_id: 'stu-1',
      invoice_number: 'INV-2026-0099',
      currency: 'KES',
      total_amount: 15200,
      paid_amount: 0,
      status: 'ISSUED',
      due_date: '2026-10-15',
      created_at: '2026-09-01T00:00:00Z',
    };
    const plan: FeePlan = {
      id: 'plan-1',
      tenant_id: TENANT_ID,
      academic_year_id: 'ay-1',
      academic_year_name: '2026',
      name: 'Day Scholar Plan',
      status: 'ACTIVE',
      pricingMode: 'UNIFORM',
      gradeIds: [],
      linkedClassroomIds: [],
      termIds: ['term-1'],
      lineItems: [
        { key: 'tuition', label: 'Tuition', required: true },
        { key: 'lunch', label: 'Lunch', required: false },
      ],
      termAmounts: {
        tuition: { 'term-1': 12000 },
        lunch: { 'term-1': 3000 },
      },
      letterConfig: {
        defaultGradeId: '',
        includedTermIds: ['term-1'],
        layout: 'classic_official',
      },
      billedBatchCount: 1,
      lastBilledAt: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    const batch: FeeBillingBatch = {
      id: 'batch-1',
      fee_plan_id: 'plan-1',
      academic_term_id: 'term-1',
      academic_term_name: 'Term 1',
      classroom_ids: [],
      line_keys: ['tuition', 'lunch'],
      per_student_amount: 15000,
      invoice_count: 1,
      skipped_existing_count: 0,
      total_amount: 15000,
      due_date: '2026-10-15',
      status: 'ISSUED',
      note: '',
      invoice_ids: ['inv-1'],
      created_at: '2026-09-01T00:00:00Z',
    };

    const result = buildInvoiceBreakdown({
      invoice,
      origin: { plan, batch },
      branchLabel: 'Main Campus',
      linkedFines: [
        {
          id: 'fine-1',
          tenant_id: TENANT_ID,
          memberId: 'mem-1',
          memberName: 'Liam Mwangi',
          memberIdentifier: 'DEMO-2026-002',
          loanId: 'loan-1',
          bookTitle: 'The River and the Source',
          accessionNumber: 'LIB-0012',
          type: 'OVERDUE',
          amount: 200,
          accruedDays: 10,
          status: 'INVOICED',
          waivedBy: null,
          waiverReason: null,
          feeInvoiceLineId: 'inv-1',
          feeInvoiceNumber: 'INV-2026-0099',
          feeInvoiceStatus: 'ISSUED',
          studentId: 'stu-1',
          createdAt: '2026-09-10T00:00:00Z',
        },
      ],
    });

    expect(result.lines).toHaveLength(3);
    expect(result.lines.map((l) => [l.label, l.amount])).toEqual([
      ['Tuition', 12000],
      ['Lunch', 3000],
      ['Overdue return fine', 200],
    ]);
    expect(result.itemizedTotal).toBe(15200);
  });
});

describe('InvoiceDetailPage', () => {
  beforeAll(async () => {
    await localData.auth.signInWithPassword({
      email: 'admin@acaciaridge.edu',
      password: 'demo-password',
    });
    const t = await fetchTenant();
    if (t) {
      currentTenantState = t;
    }
  });

  it('displays invoice breakdown, receipts made against the invoice, and inline journal details', async () => {
    const user = userEvent.setup();
    const invoices = await fetchInvoices();
    const partialInv = invoices.find((inv) => inv.invoice_number === 'INV-2026-0002');
    expect(partialInv).toBeDefined();

    render(
      <MemoryRouter initialEntries={[`/invoices/${partialInv!.id}`]}>
        <Routes>
          <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', { name: partialInv!.invoice_number })
    ).toBeInTheDocument();
    expect(screen.getByText('Invoice breakdown')).toBeInTheDocument();
    expect(screen.getByText('Tuition & fee charges')).toBeInTheDocument();
    expect(screen.getByText('Payment receipts (1)')).toBeInTheDocument();
    expect(screen.getByText('EFT-44108')).toBeInTheDocument();
    expect(screen.getByText('Bank Transfer')).toBeInTheDocument();

    const journalHeader = screen.getByRole('columnheader', { name: 'Journal' });
    const receiptsTable = journalHeader.closest('table');
    if (!receiptsTable) throw new Error('Journal column is not inside a table.');
    const journalBtn = within(receiptsTable).getByRole('button', { name: 'JRN-00000002' });
    await user.click(journalBtn);
    const journalPanel = await screen.findByRole('region', {
      name: /Journal entry JRN-00000002/i,
    });
    expect(within(journalPanel).getByText('JRN-00000002')).toBeInTheDocument();
  });

  it('shows posted library fines in the invoice breakdown and supports Pay online and manual payment capture', async () => {
    const user = userEvent.setup();
    const tenant = await fetchTenant();
    const { fines } = await listLibraryFines({ schoolId: tenant!.id });
    const pendingFine = fines.find((f) => f.status === 'PENDING');
    expect(pendingFine).toBeDefined();

    const posted = await postLibraryFineToFees(pendingFine!.id, { schoolId: tenant!.id });
    const updatedInvoiceId = posted.invoice.id;

    render(
      <MemoryRouter initialEntries={[`/invoices/${updatedInvoiceId}`]}>
        <Routes>
          <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', { name: posted.invoice.invoice_number })
    ).toBeInTheDocument();
    expect(screen.getByText('Overdue return fine')).toBeInTheDocument();

    // Pay online opens checkout modal
    const payOnlineButtons = screen.getAllByRole('button', { name: /Pay online/i });
    await user.click(payOnlineButtons[0]);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(`Pay ${posted.invoice.invoice_number}`);
    await user.keyboard('{Escape}');

    // Record manual partial payment
    await user.click(screen.getByRole('button', { name: 'Record payment' }));
    const amountInput = await screen.findByLabelText('Amount');
    await user.clear(amountInput);
    await user.type(amountInput, '500');
    const refInput = screen.getByLabelText(/Receipt \/ transaction reference/i);
    await user.type(refInput, 'MPESA-DETAIL-01');
    await user.click(screen.getByRole('button', { name: 'Confirm payment' }));

    expect(await screen.findByText('MPESA-DETAIL-01')).toBeInTheDocument();
  });
});
