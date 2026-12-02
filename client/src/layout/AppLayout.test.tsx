import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '@/components/layouts/AppLayout';
import { useUiStore } from '@/stores/useUiStore';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: {
      id: 'user-1',
      first_name: 'Platform',
      last_name: 'Administrator',
      email: 'admin@meridian.edu',
    },
    signOut: vi.fn(),
  }),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  useWorkspace: () => ({
    tenant: { id: 'ten-1', name: 'Cedar Grove Schools' },
    schools: [],
    homeTenantId: 'ten-1',
    isPlatformAdmin: false,
    isAdmin: true,
    switchSchool: vi.fn(),
    currentBranchId: 'all',
    setCurrentBranchId: vi.fn(),
    scopedBranches: [{ id: 'br-1', name: 'Main Campus' }],
    permissions: ['dashboard', 'students', 'invoices'],
    can: (module: string) => ['dashboard', 'students', 'invoices'].includes(module),
    branchName: () => 'All branches',
  }),
}));

describe('AppLayout with Sidebar, Navbar, and Footer', () => {
  beforeEach(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.setAttribute('data-theme', 'light');
    useUiStore.setState({
      theme: 'light',
      sidebarCollapsed: false,
      mobileNavOpen: false,
    });
  });

  it('renders Sidebar navigation, Navbar controls, main outlet, and Footer', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<div>Dashboard Content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument();
    expect(screen.getByText('Dashboard Content')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Cedar Grove Schools');
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Scope: All branches');

    const sidebar = screen.getByRole('complementary');
    expect(sidebar.className).toContain('sticky');
    expect(sidebar.className).toContain('top-0');
    expect(sidebar.className).toContain('h-screen');

    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});
