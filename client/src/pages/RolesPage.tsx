import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  KeyRound,
  Lock,
  Pencil,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { createRole, deleteRole, logAudit, updateRole } from '@/lib/api';
import { MODULE_LABEL, SCOPE_LEVEL_LABEL } from '@/lib/format';
import { ALL_MODULES, useWorkspace } from '@/contexts/WorkspaceContext';
import { SCHOOL_POSITIONS } from '@/lib/school-positions';
import type { ModuleKey, Role, ScopeLevel } from '@/types/types';

const SCOPE_LEVELS: ScopeLevel[] = ['TENANT', 'BRANCH'];

interface RoleForm {
  name: string;
  scope_level: ScopeLevel;
  permissions: (ModuleKey | string)[];
}

const EMPTY_ROLE: RoleForm = {
  name: '',
  scope_level: 'TENANT',
  permissions: ['dashboard'],
};

function getGrantedModules(perms: (ModuleKey | string)[] | undefined): ModuleKey[] {
  if (!Array.isArray(perms)) return [];
  const set = new Set<ModuleKey>();
  perms.forEach((p) => {
    const mod = (p.includes(':') ? p.split(':')[0] : p) as ModuleKey;
    if (ALL_MODULES.includes(mod)) {
      set.add(mod);
    }
  });
  return Array.from(set);
}

export default function RolesPage() {
  const {
    roles,
    assignments,
    tenant,
    schools,
    loading,
    isAdmin,
    isPlatformAdmin,
    switchSchool,
    refresh,
  } = useWorkspace();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [form, setForm] = useState<RoleForm>(EMPTY_ROLE);
  const [targetTenantId, setTargetTenantId] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Role | null>(null);
  const [deleting, setDeleting] = useState(false);

  const assignedCounts = useMemo(() => {
    const counts = new Map<string, Set<string>>();
    assignments.forEach((assignment) => {
      const set = counts.get(assignment.role_id) ?? new Set<string>();
      set.add(assignment.user_id);
      counts.set(assignment.role_id, set);
    });
    return counts;
  }, [assignments]);

  const rolesPagination = usePagination(roles);

  const systemRoleCount = roles.filter((role) => role.is_system).length;
  const customRoleCount = roles.length - systemRoleCount;

  const deleteAssignedCount = deleteTarget
    ? assignedCounts.get(deleteTarget.id)?.size ?? 0
    : 0;

  function openCreate() {
    setEditingRole(null);
    setForm(EMPTY_ROLE);
    setTargetTenantId(tenant?.id ?? schools[0]?.school_id ?? '');
    setDialogOpen(true);
  }

  function openEdit(role: Role) {
    setEditingRole(role);
    setForm({
      name: role.name,
      scope_level: role.scope_level,
      permissions: [...(role.permissions ?? [])],
    });
    setDialogOpen(true);
  }

  function togglePermission(module: ModuleKey) {
    setForm((current) => {
      const hasModule = current.permissions.some(
        (item) => item === module || item.startsWith(`${module}:`)
      );
      if (hasModule) {
        return {
          ...current,
          permissions: current.permissions.filter(
            (item) => item !== module && !item.startsWith(`${module}:`)
          ),
        };
      }
      return {
        ...current,
        permissions: [
          ...current.permissions,
          module,
          `${module}:view`,
          `${module}:add`,
          `${module}:edit`,
          `${module}:delete`,
        ],
      };
    });
  }

  async function saveRole() {
    const name = form.name.trim();
    if (!name) {
      toast.error('Role name is required.');
      return;
    }
    if (
      roles.some(
        (role) =>
          role.id !== editingRole?.id && role.name.trim().toLowerCase() === name.toLowerCase()
      )
    ) {
      toast.error('A role with this name already exists.');
      return;
    }
    if (form.permissions.length === 0) {
      toast.error('Select at least one module permission.');
      return;
    }
    setSaving(true);
    try {
      if (editingRole) {
        const patch = editingRole.is_system
          ? { permissions: form.permissions }
          : { name, scope_level: form.scope_level, permissions: form.permissions };
        await updateRole(editingRole.id, patch);
        await logAudit({
          action: 'UPDATE',
          entity_type: 'Role',
          entity_id: editingRole.id,
          old_values: {
            name: editingRole.name,
            scope_level: editingRole.scope_level,
            permissions: editingRole.permissions,
          },
          new_values: patch,
        });
        toast.success('Role updated.');
      } else {
        const tenantId =
          tenant?.id ?? (isPlatformAdmin ? targetTenantId || schools[0]?.school_id : undefined);
        if (!tenantId) {
          throw new Error(
            isPlatformAdmin
              ? 'Select or onboard a school before creating a role.'
              : 'Tenant record is unavailable. Please select a school first.'
          );
        }
        if (isPlatformAdmin && tenant?.id !== tenantId && switchSchool) {
          await switchSchool(tenantId);
        }
        const id = crypto.randomUUID();
        const payload = {
          id,
          tenant_id: tenantId,
          name,
          scope_level: form.scope_level,
          permissions: form.permissions,
          is_system: false,
        };
        await createRole(payload);
        await logAudit({
          action: 'CREATE',
          entity_type: 'Role',
          entity_id: id,
          new_values: payload,
        });
        toast.success('Role created.');
      }
      setDialogOpen(false);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save the role.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    if (deleteAssignedCount > 0) {
      toast.error('Reassign the users holding this role before deleting it.');
      return;
    }
    setDeleting(true);
    try {
      await deleteRole(deleteTarget.id);
      await logAudit({
        action: 'DELETE',
        entity_type: 'Role',
        entity_id: deleteTarget.id,
        old_values: {
          name: deleteTarget.name,
          scope_level: deleteTarget.scope_level,
          permissions: deleteTarget.permissions,
        },
      });
      setDeleteTarget(null);
      await refresh();
      toast.success('Role deleted.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete the role.');
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Access control" title="Roles & permissions" description="Loading roles." />
        <LoadingBlock label="Loading roles" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Access control"
        title="Roles & permissions"
        description="Roles bundle module permissions and decide whether a staff member sees the whole tenant or a single branch."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {roles.length > 0 ? (
              <Button asChild variant="outline" size="sm" className="h-8">
                <Link to="/roles/permissions">
                  <SlidersHorizontal className="h-4 w-4" />
                  Permission matrix
                </Link>
              </Button>
            ) : null}
            {isAdmin ? (
              <Button size="sm" className="h-8" onClick={openCreate}>
                <Plus />
                New role
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="space-y-6">
        <Card className="paper-surface">
            <CardContent className="grid grid-cols-1 divide-y divide-border p-0 md:grid-cols-3 md:divide-x md:divide-y-0">
              <div className="flex items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    Roles defined
                  </p>
                  <p className="mt-1 text-2xl font-semibold leading-none text-foreground">
                    {roles.length}
                  </p>
                </div>
                <KeyRound className="h-5 w-5 text-primary" strokeWidth={1.5} />
              </div>
              <div className="flex items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    System roles
                  </p>
                  <p className="mt-1 text-2xl font-semibold leading-none text-foreground">
                    {systemRoleCount}
                  </p>
                </div>
                <Lock className="h-5 w-5 text-primary" strokeWidth={1.5} />
              </div>
              <div className="flex items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    Custom roles
                  </p>
                  <p className="mt-1 text-2xl font-semibold leading-none text-foreground">
                    {customRoleCount}
                  </p>
                </div>
                <ShieldCheck className="h-5 w-5 text-primary" strokeWidth={1.5} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Role register</CardTitle>
              <p className="text-sm text-muted-foreground">
                System roles are protected from deletion; their permissions may still be tuned.
              </p>
            </CardHeader>
            <CardContent className="p-0">
              {roles.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    title="No roles defined"
                    description="Create a role to start granting module access to staff accounts."
                    action={
                      isAdmin ? (
                        <Button size="sm" className="h-8" onClick={openCreate}>
                          <Plus />
                          New role
                        </Button>
                      ) : null
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="w-full max-w-full overflow-x-auto bg-card">
                    <table className="w-full min-w-max text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                          <th className="whitespace-nowrap px-5 py-3 font-medium">Role</th>
                          <th className="whitespace-nowrap px-5 py-3 font-medium">Scope</th>
                          <th className="whitespace-nowrap px-5 py-3 font-medium">Type</th>
                          <th className="whitespace-nowrap px-5 py-3 font-medium">Permissions</th>
                          <th className="whitespace-nowrap px-5 py-3 font-medium">Assigned users</th>
                          <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rolesPagination.pageItems.map((role) => {
                        const assigned = assignedCounts.get(role.id)?.size ?? 0;
                        return (
                          <tr key={role.id} className="border-b border-border/60 last:border-0">
                            <td className="whitespace-nowrap px-5 py-3">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-foreground">{role.name}</span>
                                {role.is_system ? (
                                  <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                                ) : null}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-5 py-3">
                              <StatusBadge
                                label={SCOPE_LEVEL_LABEL[role.scope_level] ?? role.scope_level}
                                tone={role.scope_level === 'TENANT' ? 'ink' : 'neutral'}
                              />
                            </td>
                            <td className="whitespace-nowrap px-5 py-3">
                              <StatusBadge
                                label={role.is_system ? 'System' : 'Custom'}
                                tone={role.is_system ? 'caution' : 'neutral'}
                              />
                            </td>
                            <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                              {getGrantedModules(role.permissions).length} of {ALL_MODULES.length} modules
                            </td>
                            <td className="whitespace-nowrap px-5 py-3">
                              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                                <Users className="h-3.5 w-3.5" />
                                {assigned}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-5 py-3">
                              <div className="flex items-center justify-end gap-1">
                                {isAdmin ? (
                                  <>
                                    <Button
                                      asChild
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 px-2 text-forest hover:bg-mint hover:text-forest-dark"
                                    >
                                      <Link to={`/roles/permissions?role=${role.id}`}>
                                        <SlidersHorizontal className="h-3.5 w-3.5" />
                                        Permissions
                                      </Link>
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 px-2"
                                      onClick={() => openEdit(role)}
                                    >
                                      <Pencil />
                                      Edit
                                    </Button>
                                    {role.is_system ? (
                                      <span className="px-2 text-xs text-muted-foreground">Protected</span>
                                    ) : (
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-8 px-2 text-destructive hover:text-destructive"
                                        onClick={() => setDeleteTarget(role)}
                                      >
                                        <Trash2 />
                                        Delete
                                      </Button>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-xs text-muted-foreground">View only</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                  <TablePagination
                    page={rolesPagination.page}
                    pageSize={rolesPagination.pageSize}
                    totalItems={rolesPagination.totalItems}
                    onPageChange={rolesPagination.setPage}
                    onPageSizeChange={rolesPagination.setPageSize}
                    itemLabel="roles"
                  />
                </>
              )}
            </CardContent>
        </Card>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingRole ? 'Edit role' : 'New role'}</DialogTitle>
            <DialogDescription>
              {editingRole?.is_system
                ? 'This is a system role. Its name and scope are locked, but permissions can be adjusted.'
                : 'Name the role, choose its scope and tick the modules it may reach.'}
            </DialogDescription>
          </DialogHeader>

          {!editingRole && isPlatformAdmin && !tenant && schools.length > 0 ? (
            <div className="space-y-1.5">
              <Label htmlFor="role-school">School</Label>
              <Select value={targetTenantId} onValueChange={setTargetTenantId}>
                <SelectTrigger id="role-school" className="h-9 px-3">
                  <SelectValue placeholder="Select school" />
                </SelectTrigger>
                <SelectContent>
                  {schools.map((school) => (
                    <SelectItem key={school.school_id} value={school.school_id}>
                      {school.school_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="role-name">Role name</Label>
              <Select
                value={form.name || undefined}
                onValueChange={(value) => setForm((current) => ({ ...current, name: value }))}
                disabled={editingRole?.is_system ?? false}
              >
                <SelectTrigger id="role-name" className="h-9 px-3">
                  <SelectValue placeholder="Select a school position" />
                </SelectTrigger>
                <SelectContent>
                  {editingRole &&
                  !SCHOOL_POSITIONS.some((position) => position.label === editingRole.name) ? (
                    <SelectItem value={editingRole.name}>{editingRole.name} (existing role)</SelectItem>
                  ) : null}
                  {SCHOOL_POSITIONS.map((position) => (
                    <SelectItem key={position.key} value={position.label}>
                      {position.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="role-scope">Scope level</Label>
              <Select
                value={form.scope_level}
                onValueChange={(value) =>
                  setForm((f) => ({ ...f, scope_level: value as ScopeLevel }))
                }
                disabled={editingRole?.is_system ?? false}
              >
                <SelectTrigger id="role-scope" className="h-9 px-3">
                  <SelectValue placeholder="Select scope level" />
                </SelectTrigger>
                <SelectContent>
                  {SCOPE_LEVELS.map((scope) => (
                    <SelectItem key={scope} value={scope}>
                      {SCOPE_LEVEL_LABEL[scope]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Module permissions</p>
                <p className="text-xs text-muted-foreground">
                  {getGrantedModules(form.permissions).length} of {ALL_MODULES.length} modules selected.
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2"
                  onClick={() => setForm((f) => ({ ...f, permissions: [...ALL_MODULES] }))}
                >
                  Select all
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2"
                  onClick={() => setForm((f) => ({ ...f, permissions: [] }))}
                >
                  Clear
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {ALL_MODULES.map((module) => (
                <div
                  key={module}
                  className="flex items-center gap-2 rounded-sm border border-border bg-muted/30 px-3 py-2"
                >
                  <Checkbox
                    id={`permission-${module}`}
                    checked={getGrantedModules(form.permissions).includes(module)}
                    onCheckedChange={() => togglePermission(module)}
                  />
                  <label
                    htmlFor={`permission-${module}`}
                    className="flex-1 cursor-pointer text-sm text-foreground"
                  >
                    {MODULE_LABEL[module] ?? module}
                  </label>
                </div>
              ))}
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="h-9"
              onClick={() => setDialogOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button className="h-9" onClick={() => void saveRole()} disabled={saving}>
              {saving ? 'Saving' : editingRole ? 'Save role' : 'Create role'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {deleteTarget !== null ? (
        <ConfirmationDialog
          title="Delete role"
          description={
            deleteAssignedCount > 0
              ? `${deleteTarget.name} is still assigned to ${deleteAssignedCount} ${
                  deleteAssignedCount === 1 ? 'user' : 'users'
                }. Reassign those accounts to another role before deleting it.`
              : `Deleting ${deleteTarget.name} permanently removes the role and its permission set. This cannot be undone.`
          }
          confirmLabel={deleting ? 'Deleting…' : 'Delete role'}
          cancelLabel={deleteAssignedCount > 0 ? 'Close' : 'Cancel'}
          confirmDisabled={deleteAssignedCount > 0}
          isPending={deleting}
          isDestructive
          onConfirm={() => void confirmDelete()}
          onCancel={() => setDeleteTarget(null)}
        />
      ) : null}
    </div>
  );
}
