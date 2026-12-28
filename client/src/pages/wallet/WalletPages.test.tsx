import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WALLET_ERROR_COPY, WalletApiError } from '@/lib/wallet-errors';
import { hasWalletPermission } from '@/lib/wallet-permissions';
import AdminWalletAdjustmentModal from '@/pages/admin/AdminWalletAdjustmentModal';
import AdminWalletDetailPage from '@/pages/admin/AdminWalletDetailPage';
import AdminWalletsPage from '@/pages/admin/AdminWalletsPage';
import AdminWalletsReconcilePage from '@/pages/admin/AdminWalletsReconcilePage';
import WalletPage from '@/pages/wallet/WalletPage';
import WalletSettlePage from '@/pages/wallet/WalletSettlePage';
import WalletTransactionsPage from '@/pages/wallet/WalletTransactionsPage';
import type { WalletPermission } from '@/types/types';

const mockFetchMyWalletOverview = vi.fn();
const mockFetchMyWalletTransactions = vi.fn();
const mockFetchAcademicTerms = vi.fn();
const mockFetchSettleableInvoices = vi.fn();
const mockSettleInvoicesFromWallet = vi.fn();
const mockFetchAdminWallets = vi.fn();
const mockFetchAdminWalletDetail = vi.fn();
const mockFetchFeePayments = vi.fn();
const mockAdminAdjustWallet = vi.fn();
const mockReconcileWallets = vi.fn();

let workspaceState = {
  isPlatformAdmin: false,
  isAdmin: false,
  permissions: [] as string[],
  guardian: {
    id: 'guard-1',
    tenant_id: 'ten-1',
    user_id: 'user-guard-1',
    first_name: 'Grace',
    last_name: 'Mwangi',
    phone: '+254712345678',
    email: 'guardian@darasa360.edu',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  tenant: {
    id: 'ten-1',
    name: 'Oakridge Academy',
    settings: { currency: 'KES', locale: 'en-KE', manualAdjustmentThresholdCents: 1_000_000 },
  },
  scopedBranches: [{ id: 'br-1', name: 'Main Campus', currency: 'KES' }],
};

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: { id: 'actor-1', email: 'bursar@darasa360.edu' },
  }),
}));

vi.mock('@/contexts/WorkspaceContext', () => {
  const getCtx = () => {
    const can = (mod: string) => workspaceState.permissions.includes(mod);
    return {
      ...workspaceState,
      can,
      canWallet: (perm: WalletPermission) =>
        hasWalletPermission(
          {
            isPlatformAdmin: workspaceState.isPlatformAdmin,
            isAdmin: workspaceState.isAdmin,
            can,
            hasOwnWallet: Boolean(workspaceState.guardian),
          },
          perm
        ),
    };
  };
  return {
    useWorkspace: getCtx,
    useOptionalWorkspace: getCtx,
  };
});

vi.mock('@/lib/api', () => ({
  fetchMyWalletOverview: () => mockFetchMyWalletOverview(),
  fetchMyWalletTransactions: (args: unknown) => mockFetchMyWalletTransactions(args),
  fetchAcademicTerms: () => mockFetchAcademicTerms(),
  fetchSettleableInvoices: () => mockFetchSettleableInvoices(),
  settleInvoicesFromWallet: (args: unknown) => mockSettleInvoicesFromWallet(args),
  fetchAdminWallets: (args: unknown) => mockFetchAdminWallets(args),
  fetchAdminWalletDetail: (args: unknown) => mockFetchAdminWalletDetail(args),
  fetchFeePayments: () => mockFetchFeePayments(),
  adminAdjustWallet: (args: unknown) => mockAdminAdjustWallet(args),
  reconcileWallets: () => mockReconcileWallets(),
}));

function renderWithQuery(initialEntry: string, element: React.ReactNode, path = '*') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path={path} element={element} />
          <Route path="/wallet" element={<div>Guardian Wallet Home</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Module 18 Wallet pages', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.clearAllMocks();
    workspaceState = {
      isPlatformAdmin: false,
      isAdmin: false,
      permissions: [],
      guardian: {
        id: 'guard-1',
        tenant_id: 'ten-1',
        user_id: 'user-guard-1',
        first_name: 'Grace',
        last_name: 'Mwangi',
        phone: '+254712345678',
        email: 'guardian@darasa360.edu',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      tenant: {
        id: 'ten-1',
        name: 'Oakridge Academy',
        settings: { currency: 'KES', locale: 'en-KE', manualAdjustmentThresholdCents: 1_000_000 },
      },
      scopedBranches: [{ id: 'br-1', name: 'Main Campus', currency: 'KES' }],
    };
  });

  it('redirects /wallet/settle to /wallet?toast=no-balance when balance is 0', async () => {
    mockFetchMyWalletOverview.mockResolvedValueOnce({
      guardian: workspaceState.guardian,
      wallet: {
        id: 'wal-1',
        tenant_id: 'ten-1',
        guardian_id: 'guard-1',
        currency: 'KES',
        balance_cents: 0,
        low_balance_threshold_cents: 500_000,
        last_transaction_at: null,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: new Date().toISOString(),
      },
      recent_transactions: [],
    });
    mockFetchSettleableInvoices.mockResolvedValueOnce([]);

    renderWithQuery('/wallet/settle', <WalletSettlePage />, '/wallet/settle');

    expect(await screen.findByText('Guardian Wallet Home')).toBeInTheDocument();
  });

  it('handles multi-invoice settlement with idempotency key and double-submit protection', async () => {
    const user = userEvent.setup();
    mockFetchMyWalletOverview.mockResolvedValue({
      guardian: workspaceState.guardian,
      wallet: {
        id: 'wal-1',
        tenant_id: 'ten-1',
        guardian_id: 'guard-1',
        currency: 'KES',
        balance_cents: 1_500_000,
        low_balance_threshold_cents: 500_000,
        last_transaction_at: null,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: new Date().toISOString(),
      },
      recent_transactions: [],
    });
    mockFetchSettleableInvoices.mockResolvedValue([
      {
        id: 'inv-1',
        invoice_number: 'INV-2026-0001',
        student_id: 'stu-1',
        student_name: 'Amina Mwangi',
        admission_number: 'ADM-001',
        currency: 'KES',
        total_cents: 500_000,
        paid_cents: 0,
        outstanding_cents: 500_000,
        due_date: '2026-03-01',
        status: 'ISSUED',
      },
      {
        id: 'inv-2',
        invoice_number: 'INV-2026-0002',
        student_id: 'stu-2',
        student_name: 'Daniel Mwangi',
        admission_number: 'ADM-002',
        currency: 'KES',
        total_cents: 400_000,
        paid_cents: 0,
        outstanding_cents: 400_000,
        due_date: '2026-03-05',
        status: 'PARTIALLY_PAID',
      },
    ]);

    let resolveMutation: ((val: unknown) => void) | undefined;
    mockSettleInvoicesFromWallet.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveMutation = resolve;
        })
    );

    renderWithQuery('/wallet/settle', <WalletSettlePage />, '/wallet/settle');

    await user.click(await screen.findByLabelText('Select invoice INV-2026-0001'));
    await user.click(screen.getByLabelText('Select invoice INV-2026-0002'));

    const submitBtn = screen.getByRole('button', { name: /Confirm & settle/i });
    await user.click(submitBtn);
    await user.click(submitBtn);

    expect(mockSettleInvoicesFromWallet).toHaveBeenCalledTimes(1);
    const callArg = mockSettleInvoicesFromWallet.mock.calls[0][0] as {
      allocations: Array<{ invoice_id: string; amount_cents: number }>;
      idempotencyKey: string;
    };
    expect(callArg.allocations).toEqual([
      { invoice_id: 'inv-1', amount_cents: 500_000 },
      { invoice_id: 'inv-2', amount_cents: 400_000 },
    ]);
    expect(callArg.idempotencyKey).toBeTruthy();
    expect(screen.getAllByText('Processing…').length).toBeGreaterThan(0);

    resolveMutation?.({ wallet: { balance_cents: 600_000 }, transactions: [] });
    expect(await screen.findByText('Guardian Wallet Home')).toBeInTheDocument();
  });

  it('surfaces WAL_INSUFFICIENT_BALANCE error copy cleanly on settlement failure', async () => {
    const user = userEvent.setup();
    mockFetchMyWalletOverview.mockResolvedValue({
      guardian: workspaceState.guardian,
      wallet: {
        id: 'wal-1',
        tenant_id: 'ten-1',
        guardian_id: 'guard-1',
        currency: 'KES',
        balance_cents: 500_000,
        low_balance_threshold_cents: 500_000,
        last_transaction_at: null,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: new Date().toISOString(),
      },
      recent_transactions: [],
    });
    mockFetchSettleableInvoices.mockResolvedValue([
      {
        id: 'inv-1',
        invoice_number: 'INV-2026-0001',
        student_id: 'stu-1',
        student_name: 'Amina Mwangi',
        admission_number: 'ADM-001',
        currency: 'KES',
        total_cents: 500_000,
        paid_cents: 0,
        outstanding_cents: 500_000,
        due_date: '2026-03-01',
        status: 'ISSUED',
      },
    ]);
    mockSettleInvoicesFromWallet.mockRejectedValueOnce(
      new WalletApiError('WAL_INSUFFICIENT_BALANCE', WALLET_ERROR_COPY.WAL_INSUFFICIENT_BALANCE)
    );

    renderWithQuery('/wallet/settle', <WalletSettlePage />, '/wallet/settle');
    await user.click(await screen.findByLabelText('Select invoice INV-2026-0001'));
    await user.click(screen.getByRole('button', { name: /Confirm & settle/i }));

    expect(
      await screen.findByText('Not enough balance in your wallet for this operation.')
    ).toBeInTheDocument();
  });

  it('denies guardian access to /admin/wallets', () => {
    renderWithQuery('/admin/wallets', <AdminWalletsPage />, '/admin/wallets');
    expect(screen.getByText('Access denied')).toBeInTheDocument();
    expect(mockFetchAdminWallets).not.toHaveBeenCalled();
  });

  it('enforces debit warning, insufficient balance block, and type-to-confirm above threshold on AdminWalletAdjustmentModal', async () => {
    const user = userEvent.setup();
    workspaceState.permissions = ['finance'];
    mockFetchAdminWalletDetail.mockResolvedValue({
      guardian: workspaceState.guardian,
      wallet: {
        id: 'wal-1',
        tenant_id: 'ten-1',
        guardian_id: 'guard-1',
        currency: 'KES',
        balance_cents: 1_500_000,
        low_balance_threshold_cents: 500_000,
        last_transaction_at: null,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: new Date().toISOString(),
      },
      children: [],
      transactions: [],
      hasMore: false,
      nextCursor: null,
    });
    mockFetchFeePayments.mockResolvedValue([]);
    mockAdminAdjustWallet.mockResolvedValue({ wallet: {}, transaction: {} });

    renderWithQuery(
      '/admin/wallets/guard-1/debit',
      <AdminWalletAdjustmentModal mode="DEBIT" />,
      '/admin/wallets/:parentId/debit'
    );

    expect(
      await screen.findByText(
        'Manual debits bypass the settlement flow. Prefer /wallet/settle for invoice payments.'
      )
    ).toBeInTheDocument();

    const amountInput = screen.getByLabelText('Adjustment amount');
    await user.type(amountInput, '20000');
    expect(await screen.findByText(/Amount cannot exceed/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Record debit' })).toBeDisabled();

    await user.clear(amountInput);
    await user.type(amountInput, '12000');
    await user.type(screen.getByLabelText('Description'), 'Manual debit correction');

    // Type-to-confirm required above KES 10,000
    const confirmInput = screen.getByLabelText(/Large adjustment confirmation/i);
    expect(screen.getByRole('button', { name: 'Record debit' })).toBeDisabled();
    await user.type(confirmInput, 'CONFIRM');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Record debit' })).toBeEnabled();
    });
  });

  it('restricts /admin/wallets/reconcile to platform admins and displays read-only drift banner without Fix button', async () => {
    workspaceState.isAdmin = true;
    workspaceState.isPlatformAdmin = false;

    const { unmount } = renderWithQuery(
      '/admin/wallets/reconcile',
      <AdminWalletsReconcilePage />,
      '/admin/wallets/reconcile'
    );
    expect(screen.getByText('Platform admin access required')).toBeInTheDocument();
    expect(mockReconcileWallets).not.toHaveBeenCalled();
    unmount();

    workspaceState.isPlatformAdmin = true;
    mockReconcileWallets.mockResolvedValueOnce({
      checked_at: '2026-02-10T09:15:00.000Z',
      drifts: [
        {
          wallet_id: 'wal-drift-1',
          guardian_id: 'guard-1',
          guardian_name: 'Grace Mwangi',
          currency: 'KES',
          balance_cents: 120000,
          ledger_balance_cents: 100000,
          delta_cents: 20000,
        },
      ],
    });

    renderWithQuery(
      '/admin/wallets/reconcile',
      <AdminWalletsReconcilePage />,
      '/admin/wallets/reconcile'
    );

    expect(
      await screen.findByText(
        'Ledger drift detected. Do not attempt to fix from this page. Escalate to platform.'
      )
    ).toBeInTheDocument();
    expect(screen.getByText('wal-drift-1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /fix/i })).not.toBeInTheDocument();
  });

  it('grants super admin (platform admin) access to all 8 wallet routes', async () => {
    workspaceState.isPlatformAdmin = true;
    workspaceState.isAdmin = true;
    workspaceState.permissions = [];
    workspaceState.guardian = null as unknown as typeof workspaceState.guardian;

    mockFetchAcademicTerms.mockResolvedValue([]);
    mockFetchAdminWallets.mockResolvedValue({
      items: [
        {
          wallet_id: 'wal-1',
          guardian_id: 'guard-1',
          guardian_name: 'Grace Mwangi',
          phone: '+254712345678',
          email: 'grace@darasa360.edu',
          children_count: 1,
          balance_cents: 500_000,
          currency: 'KES',
          low_balance_threshold_cents: 500_000,
          is_low_balance: false,
          last_transaction_at: null,
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      total_count: 1,
    });
    mockFetchAdminWalletDetail.mockResolvedValue({
      guardian: {
        id: 'guard-1',
        tenant_id: 'ten-1',
        user_id: null,
        first_name: 'Grace',
        last_name: 'Mwangi',
        phone: '+254712345678',
        email: 'grace@darasa360.edu',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      wallet: {
        id: 'wal-1',
        tenant_id: 'ten-1',
        guardian_id: 'guard-1',
        currency: 'KES',
        balance_cents: 500_000,
        low_balance_threshold_cents: 500_000,
        last_transaction_at: null,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      children: [],
      transactions: [],
      hasMore: false,
      nextCursor: null,
    });
    mockFetchFeePayments.mockResolvedValue([]);
    mockReconcileWallets.mockResolvedValue({
      checked_at: '2026-02-10T09:15:00.000Z',
      drifts: [],
    });

    // 1. /wallet
    const r1 = renderWithQuery('/wallet', <WalletPage />, '/wallet');
    expect(screen.getByText('My wallet')).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r1.unmount();

    // 2. /wallet/transactions
    const r2 = renderWithQuery('/wallet/transactions', <WalletTransactionsPage />, '/wallet/transactions');
    expect(screen.getByText('Transaction history')).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r2.unmount();

    // 3. /wallet/settle
    const r3 = renderWithQuery('/wallet/settle', <WalletSettlePage />, '/wallet/settle');
    expect(screen.getByText('Settle invoices')).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r3.unmount();

    // 4. /admin/wallets
    const r4 = renderWithQuery('/admin/wallets', <AdminWalletsPage />, '/admin/wallets');
    expect(await screen.findByText('Grace Mwangi')).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r4.unmount();

    // 5. /admin/wallets/:parentId
    const r5 = renderWithQuery(
      '/admin/wallets/guard-1',
      <AdminWalletDetailPage />,
      '/admin/wallets/:parentId'
    );
    expect(await screen.findByText('Grace Mwangi')).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r5.unmount();

    // 6. /admin/wallets/:parentId/credit
    const r6 = renderWithQuery(
      '/admin/wallets/guard-1/credit',
      <AdminWalletAdjustmentModal mode="CREDIT" />,
      '/admin/wallets/:parentId/credit'
    );
    expect(await screen.findByRole('button', { name: 'Record credit' })).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r6.unmount();

    // 7. /admin/wallets/:parentId/debit
    const r7 = renderWithQuery(
      '/admin/wallets/guard-1/debit',
      <AdminWalletAdjustmentModal mode="DEBIT" />,
      '/admin/wallets/:parentId/debit'
    );
    expect(await screen.findByRole('button', { name: 'Record debit' })).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r7.unmount();

    // 8. /admin/wallets/reconcile
    const r8 = renderWithQuery(
      '/admin/wallets/reconcile',
      <AdminWalletsReconcilePage />,
      '/admin/wallets/reconcile'
    );
    expect(await screen.findByText(/All wallets reconcile/i)).toBeInTheDocument();
    expect(screen.queryByText('Access denied')).not.toBeInTheDocument();
    r8.unmount();
  });
});
