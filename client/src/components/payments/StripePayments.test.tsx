import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ConnectPayoutsPanel } from '@/components/payments/ConnectPayoutsPanel';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import { TenantSubscriptionPanel } from '@/components/payments/TenantSubscriptionPanel';
import { localData } from '@/lib/local-data';

const TENANT_ID = '10000001-0000-4000-8000-000000000001';
const GUARDIAN_1_ID = '45000001-0000-4000-8000-000000000001';
const INVOICE_4_ID = 'a0000001-0000-4000-8000-000000000004';
const LOAN_2_ID = '97000001-0000-4000-8000-000000000002';
const PARTICIPANT_1_ID = '85000001-0000-4000-8000-000000000001';
const STRIPE_CLEARING_ACCOUNT_ID = 'f2000001-0000-4000-8000-000000000009';

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Stripe & Link Payment Flows', () => {
  beforeAll(async () => {
    await localData.auth.signInWithPassword({
      email: 'admin@acaciaridge.edu',
      password: 'demo-password',
    });
  });

  it('settles an invoice via Link and posts a balanced Stripe Clearing journal entry', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();

    renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="INVOICE"
        invoiceId={INVOICE_4_ID}
        amountCents={850000}
        email="parent@acaciaridge.edu"
        title="Pay INV-2026-0004"
        onSuccess={onSuccess}
      />
    );

    const confirmBtn = await screen.findByRole('button', { name: /Confirm/i });
    await user.click(confirmBtn);

    await screen.findByText('Payment settled');
    expect(onSuccess).toHaveBeenCalledTimes(1);

    const settledOrder = onSuccess.mock.calls[0]?.[0];
    expect(settledOrder.status).toBe('SUCCEEDED');
    expect(settledOrder.payment_method_type).toBe('link');

    const { data: invoiceRow } = await localData
      .from('invoices')
      .select('status, paid_amount')
      .eq('id', INVOICE_4_ID)
      .single();
    expect(invoiceRow?.status).toBe('PAID');
    expect(Number(invoiceRow?.paid_amount)).toBe(8500);

    const { data: paymentRow } = await localData
      .from('fee_payments')
      .select('method, journal_entry_id, amount')
      .eq('id', settledOrder.id)
      .single();
    expect(paymentRow?.method).toBe('STRIPE');
    expect(Number(paymentRow?.amount)).toBe(8500);

    const { data: lines } = await localData
      .from('journal_lines')
      .select('account_id, debit, credit')
      .eq('entry_id', paymentRow?.journal_entry_id ?? '');
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          account_id: STRIPE_CLEARING_ACCOUNT_ID,
          debit: 8500,
          credit: 0,
        }),
      ])
    );
  });

  it('credits guardian prepaid wallet with STRIPE_TOPUP ledger entry', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();

    const { data: walletBefore } = await localData
      .from('wallets')
      .select('balance_cents')
      .eq('guardian_id', GUARDIAN_1_ID)
      .single();
    const beforeBalanceCents = Number(walletBefore?.balance_cents ?? 0);

    renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="WALLET_TOPUP"
        guardianId={GUARDIAN_1_ID}
        amountCents={250000}
        email="guardian@acaciaridge.edu"
        title="Wallet top-up"
        onSuccess={onSuccess}
      />
    );

    const cardButton = await screen.findByRole('button', { name: /Card/i });
    await user.click(cardButton);
    await user.click(screen.getByRole('button', { name: /Confirm/i }));

    await screen.findByText('Payment settled');
    expect(onSuccess).toHaveBeenCalledTimes(1);

    const { data: walletAfter } = await localData
      .from('wallets')
      .select('balance_cents')
      .eq('guardian_id', GUARDIAN_1_ID)
      .single();
    expect(Number(walletAfter?.balance_cents ?? 0)).toBe(beforeBalanceCents + 250000);

    const { data: txRows } = await localData
      .from('wallet_transactions')
      .select('reason_code, amount_cents')
      .eq('guardian_id', GUARDIAN_1_ID);
    expect(txRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          reason_code: 'STRIPE_TOPUP',
          amount_cents: 250000,
        }),
      ])
    );
  });

  it('marks overdue library fine paid via StripeCheckoutDialog', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();

    renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="LIBRARY_FINE"
        loanId={LOAN_2_ID}
        amountCents={50000}
        title="Pay overdue library fine"
        onSuccess={onSuccess}
      />
    );

    await user.click(await screen.findByRole('button', { name: /Confirm/i }));
    await screen.findByText('Payment settled');

    const { data: loanRow } = await localData
      .from('library_loans')
      .select('fine_paid, fine_payment_order_id')
      .eq('id', LOAN_2_ID)
      .single();
    expect(loanRow?.fine_paid).toBe(true);
    expect(loanRow?.fine_payment_order_id).toBeTruthy();
  });

  it('marks co-curricular activity trip participant fee paid', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();

    renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="ACTIVITY_EVENT"
        participantId={PARTICIPANT_1_ID}
        amountCents={250000}
        title="Pay trip fee"
        onSuccess={onSuccess}
      />
    );

    await user.click(await screen.findByRole('button', { name: /Confirm/i }));
    await screen.findByText('Payment settled');

    const { data: partRow } = await localData
      .from('activity_event_participants')
      .select('fee_paid, payment_order_id')
      .eq('id', PARTICIPANT_1_ID)
      .single();
    expect(partRow?.fee_paid).toBe(true);
    expect(partRow?.payment_order_id).toBeTruthy();
  });

  it('renders ConnectPayoutsPanel, supports refunds, and provisions unlinked school tenants', async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithQuery(<ConnectPayoutsPanel tenantId={TENANT_ID} />);

    await screen.findByText('Stripe Connect Payout Account');
    expect(screen.getByText('Transfers active')).toBeInTheDocument();

    const refundButtons = await screen.findAllByRole('button', { name: /Refund/i });
    expect(refundButtons.length).toBeGreaterThan(0);
    await user.click(refundButtons[0]);

    await waitFor(() => {
      expect(screen.getAllByText('Refunded').length).toBeGreaterThan(0);
    });

    unmount();

    const newTenantId = '10000002-0000-4000-8000-000000000099';
    renderWithQuery(<ConnectPayoutsPanel tenantId={newTenantId} />);
    await screen.findByText('Activate school payouts with Stripe Connect');
    await user.click(screen.getByRole('button', { name: /Set up school payouts/i }));
    await screen.findByText('Stripe Connect Payout Account');
  });

  it('renders TenantSubscriptionPanel and launches subscription upgrade checkout', async () => {
    const user = userEvent.setup();
    renderWithQuery(<TenantSubscriptionPanel tenantId={TENANT_ID} email="admin@acaciaridge.edu" />);

    await screen.findByText('Darasa360° SaaS Plan');
    expect(await screen.findByText('Current')).toBeInTheDocument();

    const switchButtons = screen.getAllByRole('button', { name: /Switch to plan/i });
    expect(switchButtons.length).toBeGreaterThan(0);
    await user.click(switchButtons[0]);

    await screen.findByText(/Subscribe ·/);
    await user.click(await screen.findByRole('button', { name: /Confirm/i }));
    await screen.findByText('Payment settled');
  });

  it('allows partial invoice payment via Card & Link and validates bounds', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    const INVOICE_3_ID = 'a0000001-0000-4000-8000-000000000003';

    renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="INVOICE"
        invoiceId={INVOICE_3_ID}
        amountCents={11200000}
        email="parent@acaciaridge.edu"
        title="Pay INV-2026-0003"
        onSuccess={onSuccess}
      />
    );

    await screen.findByRole('button', { name: /Confirm/i });
    await user.click(screen.getByRole('button', { name: /Partial payment/i }));

    const partialInput = screen.getByLabelText(/Amount to pay/i);
    expect(screen.getByText(/Enter a valid partial payment amount above/i)).toBeInTheDocument();

    await user.type(partialInput, '150000');
    expect(await screen.findByText(/Amount exceeds the outstanding balance/i)).toBeInTheDocument();

    await user.clear(partialInput);
    await user.type(partialInput, '30000');
    expect(screen.getByText(/Remaining balance after payment:/i)).toBeInTheDocument();

    const confirmBtn = await screen.findByRole('button', { name: /Confirm Ksh\s*30,000/i });
    await waitFor(() => expect(confirmBtn).toBeEnabled());
    await user.click(confirmBtn);

    await screen.findByText('Payment settled');
    expect(screen.getByText(/Remaining invoice balance: Ksh\s*82,000/i)).toBeInTheDocument();
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onSuccess.mock.calls[0]?.[0]?.gross_amount_cents).toBe(3000000);

    const { data: invoiceRow } = await localData
      .from('invoices')
      .select('status, paid_amount')
      .eq('id', INVOICE_3_ID)
      .single();
    expect(invoiceRow?.status).toBe('PARTIALLY_PAID');
    expect(Number(invoiceRow?.paid_amount)).toBe(30000);
  });

  it('keeps Card & Link controls stable while editing partial amount and settles via Card', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    const INVOICE_2_ID = 'a0000001-0000-4000-8000-000000000002';

    renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="INVOICE"
        invoiceId={INVOICE_2_ID}
        amountCents={6500000}
        email="parent2@acaciaridge.edu"
        title="Pay INV-2026-0002"
        onSuccess={onSuccess}
      />
    );

    await screen.findByRole('button', { name: /Confirm/i });
    await user.click(screen.getByRole('button', { name: /Partial payment/i }));

    const partialInput = screen.getByLabelText(/Amount to pay/i);
    await user.type(partialInput, '150000');
    expect(
      await screen.findByText(/Adjust the partial payment amount above to continue with Card & Link/i)
    ).toBeInTheDocument();

    await user.clear(partialInput);
    await user.type(partialInput, '25000');

    // Card & Link toggle remains mounted while session syncs for the typed amount
    const cardButton = screen.getByRole('button', { name: /^Card$/i });
    await user.click(cardButton);

    const confirmBtn = await screen.findByRole('button', { name: /Confirm Ksh\s*25,000/i });
    await waitFor(() => expect(confirmBtn).toBeEnabled());
    await user.click(confirmBtn);

    await screen.findByText('Payment settled');
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onSuccess.mock.calls[0]?.[0]?.gross_amount_cents).toBe(2500000);
    expect(onSuccess.mock.calls[0]?.[0]?.payment_method_type).toBe('card');
  });

  it('does not show partial payment toggle for fixed-fee purposes like WALLET_TOPUP', async () => {
    renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="WALLET_TOPUP"
        guardianId={GUARDIAN_1_ID}
        amountCents={100000}
        title="Wallet top-up"
      />
    );

    await screen.findByRole('button', { name: /Confirm/i });
    expect(screen.queryByRole('button', { name: /Partial payment/i })).not.toBeInTheDocument();
  });
});
