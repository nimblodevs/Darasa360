import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import RolesPage from './RolesPage';
import type { Role, SchoolDirectoryEntry, Tenant } from '@/types/types';

const mockApi = vi.hoisted(() => ({
  createRole: vi.fn(),
  updateRole: vi.fn(),
  deleteRole: vi.fn(),
  logAudit: vi.fn(),
}));

const mockWorkspace = vi.hoisted(() => ({
  roles: [] as Role[],
  assignments: [] as { role_id: string; user_id: string }[],
  tenant: null as Tenant | null,
  schools: [] as SchoolDirectoryEntry[],
  loading: false,
  isAdmin: true,
  isPlatformAdmin: true,
  switchSchool: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  createRole: mockApi.createRole,
  updateRole: mockApi.updateRole,
  deleteRole: mockApi.deleteRole,
  logAudit: mockApi.logAudit,
}));

vi.mock('@/contexts/WorkspaceContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/contexts/WorkspaceContext')>();
  return {
    ...actual,
    useWorkspace: () => mockWorkspace,
  };
});

describe('RolesPage', () => {
  beforeAll(() => {
    Object.defineProperty(Element.prototype, 'hasPointerCapture', {
      configurable: true,
      value: () => false,
    });
    Object.defineProperty(Element.prototype, 'releasePointerCapture', {
      configurable: true,
      value: () => undefined,
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: () => undefined,
    });
  });

  beforeEach(() => {
    mockApi.createRole.mockReset().mockResolvedValue(undefined);
    mockApi.updateRole.mockReset().mockResolvedValue(undefined);
    mockApi.deleteRole.mockReset().mockResolvedValue(undefined);
    mockApi.logAudit.mockReset().mockResolvedValue(undefined);
    mockWorkspace.switchSchool.mockReset().mockResolvedValue(undefined);
    mockWorkspace.refresh.mockReset().mockResolvedValue(undefined);
    mockWorkspace.roles = [];
    mockWorkspace.assignments = [];
    mockWorkspace.tenant = null;
    mockWorkspace.schools = [];
    mockWorkspace.loading = false;
    mockWorkspace.isAdmin = true;
    mockWorkspace.isPlatformAdmin = true;
  });

  it('offers built-in positions in the new role name dropdown', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <RolesPage />
      </MemoryRouter>
    );

    await user.click(screen.getAllByRole('button', { name: 'New role' })[0]);
    await user.click(screen.getByLabelText('Role name'));

    expect(await screen.findByRole('option', { name: 'Head Teacher' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Academic Prefect' })).toBeInTheDocument();
  });

  it('switches to the target school before creating a role when no tenant is selected', async () => {
    mockWorkspace.tenant = null;
    mockWorkspace.schools = [
      {
        school_id: 'school-1',
        school_name: 'Cedar Grove Schools',
        school_slug: 'cedar-grove',
        school_domain: null,
        school_status: 'ACTIVE',
        structure: 'MULTI_BRANCH',
        onboarded_at: '2026-01-01T00:00:00Z',
        branch_count: 2,
        active_branch_count: 2,
        admin_count: 1,
        student_count: 120,
      },
    ];

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RolesPage />
      </MemoryRouter>
    );

    await user.click(screen.getAllByRole('button', { name: 'New role' })[0]);
    await user.click(screen.getByLabelText('Role name'));
    await user.click(await screen.findByRole('option', { name: 'Head Teacher' }));
    await user.click(screen.getByRole('button', { name: 'Create role' }));

    await waitFor(() => {
      expect(mockWorkspace.switchSchool).toHaveBeenCalledWith('school-1');
      expect(mockApi.createRole).toHaveBeenCalledWith(
        expect.objectContaining({
          tenant_id: 'school-1',
          name: 'Head Teacher',
          scope_level: 'TENANT',
        })
      );
      expect(mockApi.logAudit).toHaveBeenCalled();
    });
  });

  it('creates a role for the active tenant without calling switchSchool', async () => {
    mockWorkspace.isPlatformAdmin = false;
    mockWorkspace.tenant = {
      id: 'tenant-active',
      name: 'Riverside International School',
      slug: 'riverside',
      domain: null,
      status: 'ACTIVE',
      school_type: 'STANDALONE',
      settings: {},
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    mockWorkspace.schools = [];

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RolesPage />
      </MemoryRouter>
    );

    await user.click(screen.getAllByRole('button', { name: 'New role' })[0]);
    await user.click(screen.getByLabelText('Role name'));
    await user.click(await screen.findByRole('option', { name: 'Librarian' }));
    await user.click(screen.getByRole('button', { name: 'Create role' }));

    await waitFor(() => {
      expect(mockWorkspace.switchSchool).not.toHaveBeenCalled();
      expect(mockApi.createRole).toHaveBeenCalledWith(
        expect.objectContaining({
          tenant_id: 'tenant-active',
          name: 'Librarian',
        })
      );
    });
  });
});
