import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { JengaConfigPanel } from '@/components/payments/JengaConfigPanel';
import { JengaEodReconciliationPanel } from '@/components/payments/JengaEodReconciliationPanel';
import { JengaPesaLinkPanel } from '@/components/payments/JengaPesaLinkPanel';
import { JengaTransactionLookupPanel } from '@/components/payments/JengaTransactionQueryDialog';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import { supabase } from '@/lib/supabase';

const TENANT_ID = '10000001-0000-4000-8000-000000000001';
const GUARDIAN_1_ID = '45000001-0000-4000-8000-000000000001';
const INVOICE_4_ID = 'a0000001-0000-4000-8000-000000000004';
const LOAN_2_ID = '97000001-0000-4000-8000-000000000002';
const PARTICIPANT_1_ID = '85000001-0000-4000-8000-000000000001';
const MPESA_CLEARING_ACCOUNT_ID = 'f2000001-0000-4000-8000-000000000003';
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

describe('Jenga API M-Pesa STK / USSD Payment Flows', () => {
  beforeAll(async () => {
    await supabase.auth.signInWithPassword({
      email: 'admin@acaciaridge.edu',
      password: 'demo-password',
    });
  });

  it('settles an invoice via Jenga M-Pesa STK push and posts balanced M-Pesa Clearing ledger lines', async () => {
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
        title="Pay INV-2026-0004"
        onSuccess={onSuccess}
      />
    );

    const mpesaRailBtn = await screen.findByRole('button', { name: /M-Pesa \(Jenga STK\)/i });
    await user.click(mpesaRailBtn);

    const phoneInput = await screen.findByLabelText(/M-Pesa mobile number/i);
    await user.clear(phoneInput);
    await user.type(phoneInput, '0722000000');

    await user.click(screen.getByRole('button', { name: /Send M-Pesa STK Push/i }));
    await screen.findByText(/Prompt sent to 254722000000/i);

    const simConfirmBtn = await screen.findByRole('button', { name: /Simulate M-Pesa PIN Confirm/i });
    await user.click(simConfirmBtn);

    await screen.findByText('M-Pesa payment settled');
    expect(onSuccess).toHaveBeenCalledTimes(1);

    const settledOrder = onSuccess.mock.calls[0]?.[0];
    expect(settledOrder.status).toBe('SUCCEEDED');
    expect(settledOrder.payment_method_type).toBe('mpesa');

    const { data: invoiceRow } = await supabase
      .from('invoices')
      .select('status, paid_amount')
      .eq('id', INVOICE_4_ID)
      .single();
    expect(invoiceRow?.status).toBe('PAID');
    expect(Number(invoiceRow?.paid_amount)).toBe(8500);

    const { data: paymentRow } = await supabase
      .from('fee_payments')
      .select('method, journal_entry_id, amount')
      .eq('id', settledOrder.id)
      .single();
    expect(paymentRow?.method).toBe('MPESA');
    expect(Number(paymentRow?.amount)).toBe(8500);

    const { data: lines } = await supabase
      .from('journal_lines')
      .select('account_id, debit, credit')
      .eq('entry_id', paymentRow?.journal_entry_id ?? '');
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          account_id: MPESA_CLEARING_ACCOUNT_ID,
          debit: 8500,
          credit: 0,
        }),
        expect.objectContaining({
          account_id: FEES_RECEIVABLE_ACCOUNT_ID,
          debit: 0,
          credit: 8500,
        }),
      ])
    );
  });

  it('credits guardian prepaid wallet with MPESA_TOPUP ledger entry', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();

    const { data: walletBefore } = await supabase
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
        amountCents={150000}
        title="Wallet top-up"
        onSuccess={onSuccess}
      />
    );

    await user.click(await screen.findByRole('button', { name: /M-Pesa \(Jenga STK\)/i }));
    await user.type(screen.getByLabelText(/M-Pesa mobile number/i), '254712345678');
    await user.selectOptions(screen.getByLabelText(/Push type/i), 'USSD');
    await user.click(screen.getByRole('button', { name: /Send M-Pesa USSD Push/i }));

    await screen.findByText(/Prompt sent to 254712345678/i);
    await user.click(screen.getByRole('button', { name: /Simulate M-Pesa PIN Confirm/i }));

    await screen.findByText('M-Pesa payment settled');

    const { data: walletAfter } = await supabase
      .from('wallets')
      .select('balance_cents')
      .eq('guardian_id', GUARDIAN_1_ID)
      .single();
    expect(Number(walletAfter?.balance_cents ?? 0)).toBe(beforeBalanceCents + 150000);

    const { data: txRows } = await supabase
      .from('wallet_transactions')
      .select('reason_code, amount_cents')
      .eq('guardian_id', GUARDIAN_1_ID);
    expect(txRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          reason_code: 'MPESA_TOPUP',
          amount_cents: 150000,
        }),
      ])
    );
  });

  it('settles library fine and co-curricular trip fee via Jenga M-Pesa STK push', async () => {
    const user = userEvent.setup();

    const { unmount } = renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="LIBRARY_FINE"
        loanId={LOAN_2_ID}
        amountCents={50000}
        title="Pay library fine"
      />
    );

    await user.click(await screen.findByRole('button', { name: /M-Pesa \(Jenga STK\)/i }));
    await user.type(screen.getByLabelText(/M-Pesa mobile number/i), '0700112233');
    await user.click(screen.getByRole('button', { name: /Send M-Pesa STK Push/i }));
    await screen.findByText(/Prompt sent to 254700112233/i);
    await user.click(screen.getByRole('button', { name: /Simulate M-Pesa PIN Confirm/i }));
    await screen.findByText('M-Pesa payment settled');

    const { data: loanRow } = await supabase
      .from('library_loans')
      .select('fine_paid, fine_payment_order_id')
      .eq('id', LOAN_2_ID)
      .single();
    expect(loanRow?.fine_paid).toBe(true);
    expect(loanRow?.fine_payment_order_id).toBeTruthy();

    unmount();

    renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="ACTIVITY_EVENT"
        participantId={PARTICIPANT_1_ID}
        amountCents={250000}
        title="Pay trip fee"
      />
    );

    await user.click(await screen.findByRole('button', { name: /M-Pesa \(Jenga STK\)/i }));
    await user.type(screen.getByLabelText(/M-Pesa mobile number/i), '0799887766');
    await user.click(screen.getByRole('button', { name: /Send M-Pesa STK Push/i }));
    await screen.findByText(/Prompt sent to 254799887766/i);
    await user.click(screen.getByRole('button', { name: /Simulate M-Pesa PIN Confirm/i }));
    await screen.findByText('M-Pesa payment settled');

    const { data: partRow } = await supabase
      .from('activity_event_participants')
      .select('fee_paid, payment_order_id')
      .eq('id', PARTICIPANT_1_ID)
      .single();
    expect(partRow?.fee_paid).toBe(true);
    expect(partRow?.payment_order_id).toBeTruthy();
  });

  it('rejects invalid phone numbers and supports JengaConfigPanel account management', async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="WALLET_TOPUP"
        guardianId={GUARDIAN_1_ID}
        amountCents={50000}
        title="Wallet top-up"
      />
    );

    await user.click(await screen.findByRole('button', { name: /M-Pesa \(Jenga STK\)/i }));
    await user.type(screen.getByLabelText(/M-Pesa mobile number/i), '12345');
    await user.click(screen.getByRole('button', { name: /Send M-Pesa STK Push/i }));

    await screen.findByText(/Enter a valid Kenyan mobile number/i);
    unmount();

    renderWithQuery(<JengaConfigPanel tenantId={TENANT_ID} />);
    const accountInput = await screen.findByLabelText(/Equity settlement account number/i);
    await waitFor(() => {
      expect((accountInput as HTMLInputElement).value).toBe('0170194290581');
    });

    await user.clear(accountInput);
    await user.type(accountInput, '0170194290999');
    await user.click(screen.getByRole('button', { name: /Save Jenga settings/i }));

    await waitFor(() => {
      expect((screen.getByLabelText(/Equity settlement account number/i) as HTMLInputElement).value).toBe(
        '0170194290999'
      );
    });
  });

  it('sends a PesaLink transfer to a bank account and posts a balanced ledger journal', async () => {
    const user = userEvent.setup();
    renderWithQuery(<JengaPesaLinkPanel tenantId={TENANT_ID} />);

    await user.type(await screen.findByLabelText(/Recipient name/i), 'TextBook Centre Ltd');
    await user.selectOptions(screen.getByLabelText(/Destination bank/i), '01');
    await user.type(screen.getByLabelText(/Recipient bank account number/i), '99901288715910');
    await user.type(screen.getByLabelText(/Amount \(KES\)/i), '1500');
    await user.type(screen.getByLabelText(/Description \/ narration/i), 'Term 2 lab textbooks');

    await user.click(screen.getByRole('button', { name: /Send PesaLink to Bank/i }));

    await screen.findByText('TextBook Centre Ltd');

    const { data: transfers } = await supabase
      .from('jenga_pesalink_transfers')
      .select('*')
      .eq('destination_name', 'TextBook Centre Ltd');
    expect(transfers?.length).toBe(1);
    const created = transfers?.[0];
    expect(created?.destination_type).toBe('BANK');
    expect(created?.destination_bank_code).toBe('01');
    expect(created?.destination_account_number).toBe('99901288715910');
    expect(created?.status).toBe('SUCCEEDED');
    expect(created?.journal_entry_id).toBeTruthy();

    const { data: lines } = await supabase
      .from('journal_lines')
      .select('account_id, debit, credit')
      .eq('entry_id', created?.journal_entry_id ?? '');
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          account_id: GENERAL_EXPENSE_ACCOUNT_ID,
          debit: 1500,
          credit: 0,
        }),
        expect.objectContaining({
          account_id: MPESA_CLEARING_ACCOUNT_ID,
          debit: 0,
          credit: 1500,
        }),
      ])
    );
  });

  it('validates mobile numbers and completes PesaLink to Mobile transfers', async () => {
    const user = userEvent.setup();
    renderWithQuery(<JengaPesaLinkPanel tenantId={TENANT_ID} />);

    await user.click(await screen.findByRole('button', { name: /PesaLink to Mobile/i }));
    await user.type(screen.getByLabelText(/Recipient name/i), 'Amina Hassan');
    await user.selectOptions(screen.getByLabelText(/Destination bank/i), '11');
    await user.type(screen.getByLabelText(/Recipient mobile number/i), '12345');
    await user.type(screen.getByLabelText(/Amount \(KES\)/i), '750');
    await user.type(screen.getByLabelText(/Description \/ narration/i), 'Coach transport refund');
    await user.click(screen.getByRole('button', { name: /Send PesaLink to Mobile/i }));

    await screen.findByText(/Enter a valid Kenyan mobile number for PesaLink/i);

    const mobileInput = screen.getByLabelText(/Recipient mobile number/i);
    await user.clear(mobileInput);
    await user.type(mobileInput, '254722000000');
    await user.click(screen.getByRole('button', { name: /Send PesaLink to Mobile/i }));

    await screen.findByText('Amina Hassan');

    const { data: transfers } = await supabase
      .from('jenga_pesalink_transfers')
      .select('destination_type, destination_mobile_number, status')
      .eq('destination_name', 'Amina Hassan');
    expect(transfers?.[0]).toEqual(
      expect.objectContaining({
        destination_type: 'MOBILE',
        destination_mobile_number: '0722000000',
        status: 'SUCCEEDED',
      })
    );
  });

  it('runs End-of-Day Full Statement reconciliation and resolves flagged discrepancies', async () => {
    const user = userEvent.setup();
    renderWithQuery(<JengaEodReconciliationPanel tenantId={TENANT_ID} />);

    await user.click(await screen.findByRole('button', { name: /Run End-of-Day Reconciliation/i }));

    await screen.findByText(/EXCISE DUTY & SETTLEMENT ACCOUNT MAINTENANCE FEE/i);
    await screen.findByText('Variance flagged');

    await user.click(screen.getByRole('button', { name: /^Resolve$/i }));
    await user.type(
      screen.getByLabelText(/Discrepancy resolution note/i),
      'Posted monthly excise duty to 5000 Expenses'
    );
    await user.click(screen.getByRole('button', { name: /Confirm resolution/i }));

    await screen.findByText('Reconciled');
    expect(screen.getByText(/Note: Posted monthly excise duty to 5000 Expenses/i)).toBeInTheDocument();
  });

  it('queries Jenga transaction details, handles failed references, and auto-recovers pending STK pushes', async () => {
    const user = userEvent.setup();

    const { unmount } = renderWithQuery(
      <JengaTransactionLookupPanel tenantId={TENANT_ID} />
    );

    await user.type(screen.getByLabelText(/Transaction or M-Pesa reference/i), 'MPESA-9041K');
    await user.click(screen.getByRole('button', { name: /Query Jenga/i }));

    expect((await screen.findAllByText('Success')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Fee Receipt · MPESA/i)).toBeInTheDocument();

    const refInput = screen.getByLabelText(/Transaction or M-Pesa reference/i);
    await user.clear(refInput);
    await user.type(refInput, 'FAIL991');
    await user.click(screen.getByRole('button', { name: /Query Jenga/i }));

    await screen.findByText('Failed');
    expect(screen.getByText(/code 400105/i)).toBeInTheDocument();
    unmount();

    // Initiate a pending STK push without simulating PIN confirmation, then recover it via Transaction Lookup
    const { unmount: unmountCheckout } = renderWithQuery(
      <StripeCheckoutDialog
        open
        onOpenChange={vi.fn()}
        tenantId={TENANT_ID}
        purpose="WALLET_TOPUP"
        guardianId={GUARDIAN_1_ID}
        amountCents={100000}
        title="Pending STK recovery"
      />
    );
    await user.click(await screen.findByRole('button', { name: /M-Pesa \(Jenga STK\)/i }));
    await user.type(screen.getByLabelText(/M-Pesa mobile number/i), '0733445566');
    await user.click(screen.getByRole('button', { name: /Send M-Pesa STK Push/i }));
    await screen.findByText(/Prompt sent to 254733445566/i);
    unmountCheckout();

    const { data: pendingReqs } = await supabase
      .from('jenga_payment_requests')
      .select('payment_ref, status')
      .eq('mobile_number', '254733445566')
      .order('created_at', { ascending: false });
    const pendingRef = pendingReqs?.[0]?.payment_ref as string;
    expect(pendingReqs?.[0]?.status).toBe('ACKNOWLEDGED');

    renderWithQuery(<JengaTransactionLookupPanel tenantId={TENANT_ID} />);
    await user.type(screen.getByLabelText(/Transaction or M-Pesa reference/i), pendingRef);
    await user.click(screen.getByRole('button', { name: /Query Jenga/i }));

    await screen.findByText(/Auto-reconciled pending payment/i);
    const { data: recoveredReqs } = await supabase
      .from('jenga_payment_requests')
      .select('status')
      .eq('payment_ref', pendingRef);
    expect(recoveredReqs?.[0]?.status).toBe('SUCCEEDED');
  });

  it('supports partial invoice payment via Jenga M-Pesa STK push', async () => {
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
        title="Pay INV-2026-0003"
        onSuccess={onSuccess}
      />
    );

    await user.click(await screen.findByRole('button', { name: /Partial payment/i }));
    await user.click(screen.getByRole('button', { name: '25%' }));

    await user.click(screen.getByRole('button', { name: /M-Pesa \(Jenga STK\)/i }));
    await user.type(await screen.findByLabelText(/M-Pesa mobile number/i), '0722000000');
    await user.click(screen.getByRole('button', { name: /Send M-Pesa STK Push \(Ksh\s*28,000(\.00)?\)/i }));

    await screen.findByText(/Prompt sent to 254722000000/i);
    await user.click(screen.getByRole('button', { name: /Simulate M-Pesa PIN Confirm \(Ksh\s*28,000(\.00)?\)/i }));

    await screen.findByText('M-Pesa payment settled');
    expect(screen.getByText(/Remaining invoice balance: Ksh\s*84,000(\.00)?/i)).toBeInTheDocument();

    const { data: invoiceRow } = await supabase
      .from('invoices')
      .select('status, paid_amount')
      .eq('id', INVOICE_3_ID)
      .single();
    expect(invoiceRow?.status).toBe('PARTIALLY_PAID');
    expect(Number(invoiceRow?.paid_amount)).toBe(28000);
  });
});

