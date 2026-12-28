import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CurrencyInput } from '@/components/wallets/CurrencyInput';
import { TransactionRow } from '@/components/wallets/TransactionRow';
import { WalletBalanceCard } from '@/components/wallets/WalletBalanceCard';

describe('Wallet UI primitives', () => {
  describe('CurrencyInput', () => {
    it('rejects 0, negative, NaN, and 1e20, and rounds valid amounts to integer cents on blur', async () => {
      const user = userEvent.setup();
      const onChangeCents = vi.fn();

      render(<CurrencyInput valueCents={null} onChangeCents={onChangeCents} ariaLabel="Test amount" />);
      const input = screen.getByLabelText('Test amount');

      await user.type(input, '0');
      fireEvent.blur(input);
      expect(await screen.findByRole('alert')).toHaveTextContent('Amount must be greater than zero.');
      expect(onChangeCents).toHaveBeenLastCalledWith(null);

      await user.clear(input);
      await user.type(input, '-50');
      expect((input as HTMLInputElement).value).toBe('50');

      await user.clear(input);
      await user.type(input, 'NaN');
      fireEvent.blur(input);
      expect(await screen.findByRole('alert')).toHaveTextContent('Enter a valid positive amount.');
      expect(onChangeCents).toHaveBeenLastCalledWith(null);

      await user.clear(input);
      await user.type(input, '1e20');
      fireEvent.blur(input);
      expect(await screen.findByRole('alert')).toHaveTextContent('Enter a valid positive amount.');

      await user.clear(input);
      await user.type(input, '125.556');
      fireEvent.blur(input);
      expect(onChangeCents).toHaveBeenLastCalledWith(12556);
      expect((input as HTMLInputElement).value).toBe('125.56');
    });
  });

  describe('TransactionRow', () => {
    it('renders + for CREDIT, − for DEBIT, balance after, and View payment action', async () => {
      const user = userEvent.setup();
      const onPaymentClick = vi.fn();

      render(
        <div>
          <TransactionRow
            id="tx-1"
            type="CREDIT"
            amountCents={250000}
            balanceAfterCents={1250000}
            description="Cash deposit at bursar desk"
            relatedPaymentId="pay-123"
            createdAt="2026-02-01T08:30:00.000Z"
            onPaymentClick={onPaymentClick}
          />
          <TransactionRow
            id="tx-2"
            type="DEBIT"
            amountCents={50000}
            balanceAfterCents={1200000}
            description="Invoice settlement INV-2026-0001"
            createdAt="2026-02-02T09:15:00.000Z"
          />
        </div>
      );

      expect(screen.getByText(/\+/)).toBeInTheDocument();
      expect(screen.getByText(/−/)).toBeInTheDocument();
      expect(screen.getAllByText(/Balance after/)).toHaveLength(2);

      await user.click(screen.getByRole('button', { name: /View payment/i }));
      expect(onPaymentClick).toHaveBeenCalledWith('pay-123');
    });
  });

  describe('WalletBalanceCard', () => {
    it('renders No balance and hides Settle CTA when balance is 0', () => {
      render(
        <WalletBalanceCard
          balanceCents={0}
          updatedAt={new Date().toISOString()}
          onSettleClick={vi.fn()}
          showSettleCta
        />
      );

      expect(screen.getByText('No balance')).toBeInTheDocument();
      expect(screen.queryByText(/0\.00/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Settle invoices' })).not.toBeInTheDocument();
    });

    it('shows Low balance badge below threshold and stale indicator after 60s', () => {
      const twoMinutesAgo = new Date(Date.now() - 120_000).toISOString();
      render(
        <WalletBalanceCard
          balanceCents={350_000}
          lowBalanceThresholdCents={500_000}
          updatedAt={twoMinutesAgo}
          onSettleClick={vi.fn()}
          showSettleCta
        />
      );

      expect(screen.getByText('Low balance')).toBeInTheDocument();
      expect(screen.getByText(/\(stale — refresh\)/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Settle invoices' })).toBeInTheDocument();
    });
  });
});
