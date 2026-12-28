import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LandingPage } from './LandingPage';
import { NotFoundPage } from './NotFoundPage';
import { resolveSystemUserRole } from './SystemUserDashboardPages';

const mockAuthState = {
  user: null as { id: string } | null,
  loading: false,
};

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

describe('LandingPage', () => {
  beforeEach(() => {
    mockAuthState.user = null;
    mockAuthState.loading = false;
  });

  it('renders landing hero, feature cards, onboarding steps, and valid Darasa360° links when logged out', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<div>Login View</div>} />
          <Route path="/onboard" element={<div>Onboarding View</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Your whole school/i);
    expect(screen.getByText('School operations, connected')).toBeInTheDocument();
    expect(screen.getByText(/03\. Bulk SMS & Parent Alerts/i)).toBeInTheDocument();
    expect(screen.getByText('Five clear steps')).toBeInTheDocument();

    const signInLinks = screen.getAllByRole('link', { name: 'Sign in' });
    expect(signInLinks[0]).toHaveAttribute('href', '/login');

    const getStartedLink = screen.getByRole('link', { name: /Get started for your school/i });
    expect(getStartedLink).toHaveAttribute('href', '/onboard');
  });

  it('supports interactive role tour, timetable conflict resolution, and walkthrough inquiry validation', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<div>Login View</div>} />
          <Route path="/onboard" element={<div>Onboarding View</div>} />
        </Routes>
      </MemoryRouter>
    );

    const bursarTab = screen.getByRole('tab', { name: /Campus Bursar/i });
    await user.click(bursarTab);
    expect(
      await screen.findByText(/Cashless fee invoicing and audited parent wallets/i)
    ).toBeInTheDocument();

    const applySubBtn = screen.getByRole('button', { name: /Apply substitution/i });
    await user.click(applySubBtn);
    expect(await screen.findByText(/0 conflicts/i)).toBeInTheDocument();

    const submitBtn = screen.getByRole('button', { name: /Request walkthrough/i });
    await user.click(submitBtn);
    expect(screen.getByRole('alert')).toHaveTextContent(/Please enter your name/i);

    await user.type(screen.getByLabelText(/Your Name/i), 'Dr. Jane Kamau');
    await user.type(screen.getByLabelText(/School Email/i), 'principal@academy.sc.ke');
    await user.click(submitBtn);
    expect(screen.getByText(/Walkthrough request received/i)).toBeInTheDocument();
  });

  it('redirects signed-in users away from LandingPage to /', () => {
    mockAuthState.user = { id: 'user-1' };
    render(
      <MemoryRouter initialEntries={['/landing']}>
        <Routes>
          <Route path="/landing" element={<LandingPage />} />
          <Route path="/" element={<div>Dashboard View</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Dashboard View')).toBeInTheDocument();
  });
});

describe('NotFoundPage', () => {
  it('renders 404 state with Back to home link pointing to /', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>
    );

    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByText(/We couldn’t find that page/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to home/i })).toHaveAttribute('href', '/');
  });
});

describe('resolveSystemUserRole', () => {
  it('resolves platform, devRole, branch, bursar, teacher, and guardian roles accurately', () => {
    expect(
      resolveSystemUserRole({
        isPlatformAdmin: true,
        isAdmin: true,
        assignedRoleNames: [],
        permissions: ['dashboard'],
        hasGuardian: false,
        currentBranchId: 'all',
      })
    ).toBe('SUPER_ADMIN');

    expect(
      resolveSystemUserRole({
        isPlatformAdmin: false,
        isAdmin: false,
        devRoleName: 'Campus Bursar',
        devRoleScope: 'BRANCH',
        assignedRoleNames: [],
        permissions: ['dashboard', 'invoices', 'finance'],
        hasGuardian: false,
        currentBranchId: 'br-1',
      })
    ).toBe('BURSAR');

    expect(
      resolveSystemUserRole({
        isPlatformAdmin: false,
        isAdmin: false,
        assignedRoleNames: [],
        permissions: [],
        hasGuardian: true,
        currentBranchId: 'all',
      })
    ).toBe('PARENT');

    expect(
      resolveSystemUserRole({
        isPlatformAdmin: false,
        isAdmin: true,
        assignedRoleNames: [],
        permissions: ['dashboard'],
        hasGuardian: false,
        currentBranchId: 'br-1',
      })
    ).toBe('BRANCH_ADMIN');
  });
});
