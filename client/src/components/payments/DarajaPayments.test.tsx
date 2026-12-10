import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { DarajaTreasuryPanel } from '@/components/payments/DarajaTreasuryPanel';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import { supabase } from '@/lib/supabase';

const TENANT_ID = '10000001-0000-4000-8000-000000000001';
const GUARDIAN_1_ID = '45000001-0000-4000-8000-000000000001';
const INVOICE_3_ID = 'a0000001-0000-4000-8000-000000000003';
const INVOICE_2_ID = 'a0000001-0000-4000-8000-000000000002';
const MPESA_CLEARING_ACCOUNT_ID = 'f2000001-0000-4000-8000-000000000003';
const UNSPECIFIED_ACCOUNT_ID = 'f2000001-0000-4000-8000-000000000004';
const FEES_RECEIVABLE_ACCOUNT_ID = 'f2000001-0000-4000-8000-000000000005';
const GENERAL_EXPENSE_ACCOUNT_ID = 'f2000001-0000-4000-8000-000000000008';

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Safaricom M-Pesa Daraja APIs Integration', () => {
  beforeAll(async () => {
    await supabase.auth.signInWithPassword({
      email: 'admin@acaciaridge.edu',
      password: 'demo-password',
    });
  });

  it('settles an invoice via Safaricom Daraja STK Push and posts balanced M-Pesa Clearing ledger lines', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();

    renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="INVOICE"
        invoiceId={INVOICE_3_ID}
        amountCents={5000000}
        title="Pay INV-2026-0003"
        onSuccess={onSuccess}
      />
    );

    const darajaBtn = await screen.findByRole('button', { name: /Safaricom \(Daraja\)/i });
    await user.click(darajaBtn);

    const phoneInput = await screen.findByLabelText(/Safaricom M-Pesa number/i);
    await user.clear(phoneInput);
    await user.type(phoneInput, '0712345678');

    await user.click(screen.getByRole('button', { name: /Send Safaricom STK Push/i }));
    await screen.findByText(/Safaricom STK sent to 254712345678/i);

    await user.click(screen.getByRole('button', { name: /Simulate Safaricom PIN Confirm/i }));
    await screen.findByText('Safaricom M-Pesa settled');

    expect(onSuccess).toHaveBeenCalledTimes(1);
    const settled = onSuccess.mock.calls[0]?.[0];
    expect(settled.status).toBe('SUCCEEDED');
    expect(settled.payment_method_type).toBe('mpesa_daraja');

    const { data: invoiceRow } = await supabase
      .from('invoices')
      .select('status, paid_amount')
      .eq('id', INVOICE_3_ID)
      .single();
    expect(invoiceRow?.status).toBe('PARTIALLY_PAID');
    expect(Number(invoiceRow?.paid_amount)).toBe(50000);

    const { data: paymentRow } = await supabase
      .from('fee_payments')
      .select('method, journal_entry_id, amount')
      .eq('id', settled.id)
      .single();
    expect(paymentRow?.method).toBe('MPESA');
    expect(Number(paymentRow?.amount)).toBe(50000);

    const { data: lines } = await supabase
      .from('journal_lines')
      .select('account_id, debit, credit')
      .eq('entry_id', paymentRow?.journal_entry_id ?? '');
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          account_id: MPESA_CLEARING_ACCOUNT_ID,
          debit: 50000,
          credit: 0,
        }),
        expect.objectContaining({
          account_id: FEES_RECEIVABLE_ACCOUNT_ID,
          debit: 0,
          credit: 50000,
        }),
      ])
    );
  });

  it('recovers a pending STK Push via STK Push Query', async () => {
    const user = userEvent.setup();
    const { data: walletBefore } = await supabase
      .from('wallets')
      .select('balance_cents')
      .eq('guardian_id', GUARDIAN_1_ID)
      .single();
    const beforeCents = Number(walletBefore?.balance_cents ?? 0);

    const { unmount } = renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="WALLET_TOPUP"
        guardianId={GUARDIAN_1_ID}
        amountCents={200000}
        title="Wallet STK Query test"
      />
    );

    await user.click(await screen.findByRole('button', { name: /Safaricom \(Daraja\)/i }));
    await user.type(screen.getByLabelText(/Safaricom M-Pesa number/i), '0722112233');
    await user.click(screen.getByRole('button', { name: /Send Safaricom STK Push/i }));
    await screen.findByText(/Safaricom STK sent to 254722112233/i);

    // Recover using synchronous STK Query button without clicking PIN confirm
    await user.click(screen.getByRole('button', { name: /Query Daraja STK Status/i }));
    await screen.findByText('Safaricom M-Pesa settled');

    const { data: walletAfter } = await supabase
      .from('wallets')
      .select('balance_cents')
      .eq('guardian_id', GUARDIAN_1_ID)
      .single();
    expect(Number(walletAfter?.balance_cents ?? 0)).toBe(beforeCents + 200000);
    unmount();
  });

  it('validates C2B Paybill references via C2B Hakikisha (accepts open invoice, rejects invalid ref with C2B00012)', async () => {
    const user = userEvent.setup();
    renderWithQuery(<DarajaTreasuryPanel tenantId={TENANT_ID} />);

    // Register C2B URLs in Setup tab
    const regBtn = await screen.findByRole('button', { name: /Register C2B URLs/i });
    await user.click(regBtn);
    await screen.findByText(/C2B URLs registered:/i);

    await user.click(screen.getByRole('tab', { name: /C2B & Hakikisha/i }));

    // 1. Invalid BillRef -> Rejected with C2B00012
    const refInput = await screen.findByLabelText(/Paybill Account \/ Ref/i);
    await user.clear(refInput);
    await user.type(refInput, 'INVALID-REF-999');
    await user.click(screen.getByRole('button', { name: /Simulate C2B Hakikisha & Confirmation/i }));

    await screen.findByText(/C2B00012: Invalid Account Number/i);
    await screen.findByText(/REJECTED \(C2B00012\)/i);

    // 2. Valid open invoice INV-2026-0002 -> Accepted & settled
    await user.clear(refInput);
    await user.type(refInput, 'INV-2026-0002');
    const amountInput = screen.getByLabelText(/Amount \(KES\)/i);
    await user.clear(amountInput);
    await user.type(amountInput, '15000');
    await user.click(screen.getByRole('button', { name: /Simulate C2B Hakikisha & Confirmation/i }));

    await screen.findByText(/0: Accepted/i);
    await screen.findByText(/ACCEPTED \(0\)/i);

    const { data: invAfter } = await supabase
      .from('invoices')
      .select('paid_amount')
      .eq('id', INVOICE_2_ID)
      .single();
    expect(Number(invAfter?.paid_amount ?? 0)).toBe(95000);
  });

  it('verifies subscriber KYC name with B2C Hakikisha before sending B2C v3 payout and posts balanced expense journal', async () => {
    const user = userEvent.setup();
    renderWithQuery(<DarajaTreasuryPanel tenantId={TENANT_ID} />);

    await user.click(await screen.findByRole('tab', { name: /B2C & Hakikisha/i }));

    await user.type(await screen.findByLabelText(/Recipient M-Pesa mobile/i), '0712345678');
    await user.click(screen.getByRole('button', { name: /Verify Name \(B2C Hakikisha\)/i }));

    await screen.findByText(/B2C Hakikisha Confirmed Name:/i);

    await user.type(screen.getByLabelText(/Amount \(KES\)/i), '3500');
    await user.type(screen.getByLabelText(/Remarks/i), 'Stationery purchase');
    await user.click(screen.getByRole('button', { name: /Send M-Pesa B2C Payout/i }));

    await screen.findByText('Verified');

    const { data: payouts } = await supabase
      .from('daraja_b2c_payouts')
      .select('*')
      .eq('party_b', '254712345678');
    expect(payouts?.length).toBeGreaterThanOrEqual(1);
    const created = payouts?.[0];
    expect(created?.hakikisha_verified).toBe(true);
    expect(created?.status).toBe('SUCCEEDED');

    const { data: lines } = await supabase
      .from('journal_lines')
      .select('account_id, debit, credit')
      .eq('entry_id', created?.journal_entry_id ?? '');
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          account_id: GENERAL_EXPENSE_ACCOUNT_ID,
          debit: 3500,
          credit: 0,
        }),
        expect.objectContaining({
          account_id: MPESA_CLEARING_ACCOUNT_ID,
          debit: 0,
          credit: 3500,
        }),
      ])
    );
  });

  it('runs Transaction Status Query, Reversal (with reversing ledger journal), and Mobile & KYC Validation', async () => {
    const user = userEvent.setup();
    renderWithQuery(<DarajaTreasuryPanel tenantId={TENANT_ID} />);

    await user.click(await screen.findByRole('tab', { name: /Status Query & Reversal/i }));

    // Transaction Status Query
    await user.type(await screen.findByLabelText(/M-Pesa Transaction ID \/ Receipt/i), 'RKL9102938');
    await user.click(screen.getByRole('button', { name: /Query Transaction Status/i }));
    await screen.findByText(/Completed \(RKL9102938\)/i);

    // Reversal
    await user.type(screen.getByLabelText(/Receipt ID to reverse/i), 'RKL9102938');
    await user.type(screen.getByLabelText(/Reversal amount \(KES\)/i), '1200');
    await user.click(screen.getByRole('button', { name: /Request M-Pesa Reversal/i }));
    await screen.findByText(/Reversal of KES 1200\.00 for RKL9102938 completed/i);

    const { data: ops } = await supabase
      .from('daraja_transaction_ops')
      .select('*')
      .eq('operation_type', 'REVERSAL')
      .eq('target_transaction_id', 'RKL9102938');
    const revOp = ops?.[0];
    expect(revOp?.status).toBe('COMPLETED');

    const { data: revLines } = await supabase
      .from('journal_lines')
      .select('account_id, debit, credit')
      .eq('entry_id', revOp?.journal_entry_id ?? '');
    expect(revLines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          account_id: UNSPECIFIED_ACCOUNT_ID,
          debit: 1200,
          credit: 0,
        }),
        expect.objectContaining({
          account_id: MPESA_CLEARING_ACCOUNT_ID,
          debit: 0,
          credit: 1200,
        }),
      ])
    );

    // Mobile & KYC Validation
    await user.click(screen.getByRole('tab', { name: /Mobile & KYC Validation/i }));
    await user.type(await screen.findByLabelText(/Mobile number to validate/i), '0712345678');
    await user.type(screen.getByLabelText(/National ID \(optional KYC match\)/i), '29481023');
    await user.click(screen.getByRole('button', { name: /Validate Mobile Number/i }));

    await waitFor(() => {
      expect(screen.getByText('254712345678')).toBeInTheDocument();
      expect(screen.getByText('Safaricom')).toBeInTheDocument();
      expect(screen.getByText('ID Matched')).toBeInTheDocument();
    });
  });

  it('supports partial invoice payment via Safaricom Daraja STK Push', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();

    renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="INVOICE"
        invoiceId={INVOICE_3_ID}
        amountCents={6200000}
        title="Pay INV-2026-0003"
        onSuccess={onSuccess}
      />
    );

    await user.click(await screen.findByRole('button', { name: /Partial payment/i }));
    const partialInput = screen.getByLabelText(/Amount to pay/i);
    await user.type(partialInput, '12000');

    await user.click(screen.getByRole('button', { name: /Safaricom \(Daraja\)/i }));
    await user.type(await screen.findByLabelText(/Safaricom M-Pesa number/i), '0712345678');
    await user.click(
      screen.getByRole('button', { name: /Send Safaricom STK Push \(Ksh\s*12,000(\.00)?\)/i })
    );

    await screen.findByText(/Safaricom STK sent to 254712345678/i);
    await user.click(
      screen.getByRole('button', { name: /Simulate Safaricom PIN Confirm \(Ksh\s*12,000(\.00)?\)/i })
    );
    await screen.findByText('Safaricom M-Pesa settled');
    expect(screen.getByText(/Remaining invoice balance: Ksh\s*50,000(\.00)?/i)).toBeInTheDocument();

    const { data: invoiceRow } = await supabase
      .from('invoices')
      .select('status, paid_amount')
      .eq('id', INVOICE_3_ID)
      .single();
    expect(invoiceRow?.status).toBe('PARTIALLY_PAID');
    expect(Number(invoiceRow?.paid_amount)).toBe(62000);
  });
});
