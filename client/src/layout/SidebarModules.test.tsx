import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Sidebar } from '@/layout/Sidebar';

const mocks = vi.hoisted(() => ({
  workspace: {
    tenant: {
      id: 'tenant-1',
      name: 'Acacia Ridge Academy',
      settings: { boardingEnabled: false },
    },
    currentBranchId: 'all',
    isAdmin: true,
    isPlatformAdmin: false,
    portalPersona: 'ADMIN' as 'ADMIN' | 'PLATFORM_ADMIN' | 'STAFF' | 'TEACHER' | 'PARENT' | 'STUDENT' | 'GUEST',
    guardian: null,
    student: null,
    can: vi.fn<(mod: string) => boolean>(() => true),
    canAction: vi.fn(() => true),
    canWallet: vi.fn(() => false),
    canPar: vi.fn(() => false),
    canTeacherPortal: vi.fn(() => true),
    canStudentPortal: vi.fn(() => false),
    canManageTenantModule: vi.fn(() => true),
    branchName: vi.fn(() => 'All branches'),
  },
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  useWorkspace: () => mocks.workspace,
}));

vi.mock('@/stores/useUiStore', () => ({
  useUiStore: () => ({
    sidebarCollapsed: false,
    mobileNavOpen: false,
    setMobileNavOpen: vi.fn(),
  }),
}));

describe('Sidebar split module mounting', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.workspace.isAdmin = true;
    mocks.workspace.isPlatformAdmin = false;
    mocks.workspace.portalPersona = 'ADMIN';
    mocks.workspace.can.mockReturnValue(true);
    mocks.workspace.canAction.mockReturnValue(true);
    mocks.workspace.canTeacherPortal.mockReturnValue(true);
    mocks.workspace.canStudentPortal.mockReturnValue(false);
    mocks.workspace.canManageTenantModule.mockReturnValue(true);
    mocks.workspace.tenant.settings = { boardingEnabled: false };
  });

  it('mounts Student life, Boarding, and Bulk SMS submenu items cleanly', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/activities/sessions']}>
        <Sidebar />
      </MemoryRouter>
    );

    // Student life split pages
    expect(screen.getByRole('link', { name: 'Activities' })).toHaveAttribute('href', '/activities');
    expect(screen.getByRole('link', { name: 'Members & Terms' })).toHaveAttribute(
      'href',
      '/activities/members'
    );
    expect(screen.getByRole('link', { name: 'Sessions & Attendance' })).toHaveAttribute(
      'href',
      '/activities/sessions'
    );
    expect(screen.getByRole('link', { name: 'Trips & Events' })).toHaveAttribute(
      'href',
      '/activities/events'
    );

    // Sub-route matches Sessions & Attendance without highlighting root Activities
    expect(screen.getByRole('link', { name: 'Sessions & Attendance' }).className).toContain(
      'bg-white/12'
    );
    expect(screen.getByRole('link', { name: 'Activities' }).className).not.toContain('bg-white/12');

    // Boarding split pages visible to boarding managers even when disabled
    expect(screen.getByRole('link', { name: 'Boarding Setup' })).toHaveAttribute('href', '/boarding');
    expect(screen.getByRole('link', { name: 'Hostels' })).toHaveAttribute('href', '/boarding/hostels');
    expect(screen.getByRole('link', { name: 'Rooms & Beds' })).toHaveAttribute(
      'href',
      '/boarding/rooms'
    );
    expect(screen.getByRole('link', { name: 'Student Profiles' })).toHaveAttribute(
      'href',
      '/boarding/profiles'
    );
    expect(screen.getByRole('link', { name: 'Bed Allocations' })).toHaveAttribute(
      'href',
      '/boarding/allocations'
    );
    expect(screen.getByRole('link', { name: 'Hostel Staff' })).toHaveAttribute(
      'href',
      '/boarding/staff'
    );

    // Bulk SMS submenu expanded by default under Communications
    const bulkSmsToggle = screen.getByRole('button', { name: 'Bulk SMS' });
    expect(bulkSmsToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Compose & Send' })).toHaveAttribute(
      'href',
      '/communications/sms'
    );
    expect(screen.getByRole('link', { name: 'Campaign History' })).toHaveAttribute(
      'href',
      '/communications/sms/history'
    );
    expect(screen.getByRole('link', { name: 'Sender ID & Groups' })).toHaveAttribute(
      'href',
      '/communications/sms/settings'
    );

    // Clicking Bulk SMS toggles submenu cleanly
    await user.click(bulkSmsToggle);
    expect(bulkSmsToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Campaign History' })).not.toBeInTheDocument();
  });

  it('hides Boarding sidebar group for non-managers while boardingEnabled is false', () => {
    mocks.workspace.isAdmin = false;
    mocks.workspace.canManageTenantModule.mockReturnValue(false);
    mocks.workspace.tenant.settings = { boardingEnabled: false };

    render(
      <MemoryRouter initialEntries={['/']}>
        <Sidebar />
      </MemoryRouter>
    );

    expect(screen.queryByRole('link', { name: 'Boarding Setup' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Hostels' })).not.toBeInTheDocument();
  });

  it('scopes Teacher sidebar exclusively to Dashboard, Teacher Portal, Book borrowing, and Reports', () => {
    mocks.workspace.isAdmin = false;
    mocks.workspace.isPlatformAdmin = false;
    mocks.workspace.portalPersona = 'TEACHER';
    mocks.workspace.can.mockImplementation((mod: string) =>
      ['dashboard', 'library'].includes(mod)
    );
    mocks.workspace.canAction.mockReturnValue(false);
    mocks.workspace.canManageTenantModule.mockReturnValue(false);
    mocks.workspace.canTeacherPortal.mockReturnValue(true);
    mocks.workspace.canStudentPortal.mockReturnValue(false);

    render(
      <MemoryRouter initialEntries={['/']}>
        <Sidebar />
      </MemoryRouter>
    );

    const allowedLinks = [
      'Dashboard',
      'Teacher Overview',
      'My Classes',
      'Attendance Register',
      'Grading',
      'Assignments',
      'Timetable',
      'Notices & Pastoral',
      'Class Reports',
      'Book Catalog',
      'Circulation & Loans',
      'Library Reports',
    ];
    for (const label of allowedLinks) {
      expect(screen.getByRole('link', { name: label })).toBeInTheDocument();
    }

    const forbiddenLinks = [
      'Student Records',
      'Classrooms',
      'Invoices',
      'Issue Book',
      'Library Setup',
      'Stocktake & Weeding',
      'Gate Log',
      'Live Trips & Boarding',
      'Student Home',
      'My Children',
      'Audit Logs',
    ];
    for (const label of forbiddenLinks) {
      expect(screen.queryByRole('link', { name: label })).not.toBeInTheDocument();
    }
  });
});
