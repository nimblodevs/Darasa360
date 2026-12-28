import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import SmsMessagesPage from '@/pages/SmsMessagesPage';
import { localData } from '@/lib/local-data';

const mockWorkspaceValue = vi.hoisted(() => ({
  tenant: {
    id: '10000001-0000-4000-8000-000000000001',
    name: 'Acacia Ridge Academy',
    slug: 'acacia-ridge',
    domain: null,
    status: 'ACTIVE' as const,
    school_type: 'MULTI_BRANCH' as const,
    settings: {},
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  branches: [],
  roles: [],
  assignments: [],
  profiles: [],
  schools: [],
  guardian: null,
  homeTenantId: '10000001-0000-4000-8000-000000000001',
  isPlatformAdmin: false,
  isAdmin: true,
  loading: false,
  currentBranchId: 'all',
  setCurrentBranchId: vi.fn(),
  allowedBranchIds: [],
  scopedBranches: [],
  permissions: ['dashboard', 'communications', 'invoices', 'finance', 'students'],
  can: () => true,
  canAction: () => true,
  canWallet: () => true,
  canPar: () => true,
  canManageTenantModule: () => true,
  branchName: () => 'All branches',
  switchSchool: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  inScope: () => true,
  useWorkspace: () => mockWorkspaceValue,
}));

describe('SmsMessagesPage', () => {
  beforeAll(async () => {
    await localData.auth.signInWithPassword({
      email: 'admin@acaciaridge.edu',
      password: 'demo-password',
    });
  });

  it('renders SMS messages balance, packages, and initial Grant movement', async () => {
    render(
      <MemoryRouter initialEntries={['/communications/messages']}>
        <SmsMessagesPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'SMS messages' })).toBeInTheDocument();
    expect(await screen.findByText('messages available')).toBeInTheDocument();
    expect(screen.getByText('Free this month')).toBeInTheDocument();
    expect(screen.getByText('0 of 0')).toBeInTheDocument();
    expect(screen.getByText('Bought')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: '50 msg' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('50 messages')).toBeInTheDocument();

    expect(screen.getByText('Recent movements')).toBeInTheDocument();
    expect(screen.getByText('Grant')).toBeInTheDocument();
    expect(screen.getByText(/signup_bonus/i)).toBeInTheDocument();
    expect(screen.getByText('+150')).toBeInTheDocument();
    expect(screen.getByText('balance 150')).toBeInTheDocument();
  });

  it('selects packages, overrides with custom message count, validates phone, and tops up with M-Pesa', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/communications/messages']}>
        <SmsMessagesPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('button', { name: '250 msg' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '250 msg' }));
    expect(screen.getByRole('button', { name: '250 msg' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('250 messages')).toBeInTheDocument();

    const customInput = screen.getByLabelText(/Custom messages \(10–10000\)/i);
    await user.clear(customInput);
    await user.type(customInput, '120');
    expect(screen.getByText('120 messages')).toBeInTheDocument();

    const payButton = screen.getByRole('button', { name: /Pay with M-Pesa/i });
    await user.click(payButton);

    expect(await screen.findByRole('alert')).toHaveTextContent(/valid Kenyan M-Pesa phone number/i);

    const phoneInput = screen.getByLabelText(/M-Pesa phone/i);
    await user.type(phoneInput, '0712345678');
    await user.click(payButton);

    await waitFor(() => {
      expect(screen.getByText('M-Pesa top-up')).toBeInTheDocument();
    });

    expect(screen.getByText('+120')).toBeInTheDocument();
    expect(screen.getByText('balance 270')).toBeInTheDocument();
    expect(screen.getAllByText('270').length).toBeGreaterThanOrEqual(2);
  });
});
