import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, ShieldAlert, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FloatingInput } from '@/components/ui/floating-input';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { createManagedUser, logAudit, replaceUserAssignments, updateProfile } from '@/lib/api';
import { formatDateTime, initials } from '@/lib/format';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import type { Branch, ModuleKey, Profile, Role, RoleAssignmentInput } from '@/types/types';
import SchoolPositionAssignmentsPanel from './SchoolPositionAssignmentsPanel';

interface AssignmentDraft {
  key: string;
  role_id: string;
  branch_id: string;
}

function newDraft(): AssignmentDraft {
  return { key: crypto.randomUUID(), role_id: '', branch_id: '' };
}

function toAssignments(rows: AssignmentDraft[]): RoleAssignmentInput[] {
  return rows.map((row) => ({ role_id: row.role_id, branch_id: row.branch_id || null }));
}

function validateAssignments(rows: AssignmentDraft[], roles: Role[]): string | null {
  for (const row of rows) {
    if (!row.role_id) return 'Choose a role for every assignment row.';
    const role = roles.find((r) => r.id === row.role_id);
    if (role?.scope_level === 'BRANCH' && !row.branch_id) {
      return `Select a branch for the ${role.name} role.`;
    }
  }
  return null;
}

function AssignmentEditor({
  rows,
  roles,
  branches,
  onChange,
}: {
  rows: AssignmentDraft[];
  roles: Role[];
  branches: Branch[];
  onChange: (rows: AssignmentDraft[]) => void;
}) {
  function updateRow(key: string, patch: Partial<AssignmentDraft>) {
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  return (
    <div className="space-y-2">
      {rows.length === 0 ? (
        <p className="rounded-sm border border-dashed border-border bg-muted/30 px-3 py-3 text-sm text-muted-foreground">
          No roles assigned yet. Add at least one role to define what this account can reach.
        </p>
      ) : null}

      {rows.map((row) => {
        const role = roles.find((r) => r.id === row.role_id);
        const needsBranch = role?.scope_level === 'BRANCH';
        return (
          <div
            key={row.key}
            className="flex flex-col gap-2 rounded-sm border border-border bg-muted/30 p-2 md:flex-row md:items-center"
          >
            <Select
              value={row.role_id}
              onValueChange={(value) => updateRow(row.key, { role_id: value, branch_id: '' })}
            >
              <SelectTrigger className="h-9 w-full px-3 md:flex-1">
                <SelectValue placeholder="Select role" />
              </SelectTrigger>
              <SelectContent>
                {roles.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {needsBranch ? (
              <Select
                value={row.branch_id || 'none'}
                onValueChange={(value) =>
                  updateRow(row.key, { branch_id: value === 'none' ? '' : value })
                }
              >
                <SelectTrigger className="h-9 w-full px-3 md:w-48">
                  <SelectValue placeholder="Select branch" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Select branch</SelectItem>
                  {branches.map((branch) => (
                    <SelectItem key={branch.id} value={branch.id}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <span className="inline-flex h-9 items-center rounded-sm border border-border bg-card px-3 text-xs uppercase tracking-[0.14em] text-muted-foreground md:w-48">
                Tenant-wide
              </span>
            )}

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0 self-end md:self-auto"
              aria-label="Remove assignment"
              onClick={() => onChange(rows.filter((item) => item.key !== row.key))}
            >
              <Trash2 />
            </Button>
          </div>
        );
      })}

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8"
        onClick={() => onChange([...rows, newDraft()])}
      >
        <Plus />
        Add role
      </Button>
    </div>
  );
}

export default function UsersPage() {
  const {
    profiles,
    roles,
    assignments,
    branches,
    tenant,
    schools,
    loading,
    isAdmin,
    isPlatformAdmin,
    switchSchool,
    branchName,
    refresh,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    isActive: true,
  });
  const [createAssignments, setCreateAssignments] = useState<AssignmentDraft[]>([]);
  const [creating, setCreating] = useState(false);

  const [editTarget, setEditTarget] = useState<Profile | null>(null);
  const [editForm, setEditForm] = useState({ firstName: '', lastName: '', isActive: true });
  const [editAssignments, setEditAssignments] = useState<AssignmentDraft[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return profiles.filter((profile) => {
      const haystack = `${profile.first_name} ${profile.last_name} ${profile.email}`.toLowerCase();
      const matchesQuery = needle.length === 0 || haystack.includes(needle);
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' ? profile.is_active : !profile.is_active);
      return matchesQuery && matchesStatus;
    });
  }, [profiles, query, statusFilter]);

  const usersPagination = usePagination(filtered);

  const effectiveRoles = useMemo(() => {
    if (roles.length > 0) return roles;
    return [
      {
        id: 'default-admin-role',
        tenant_id: tenant?.id ?? 'default',
        name: 'Administrator',
        scope_level: 'TENANT' as const,
        permissions: ['dashboard', 'organization', 'users', 'roles', 'curricula', 'grade_levels', 'calendar', 'classrooms', 'students', 'enrollments', 'cocurricular', 'library', 'timetable', 'invoices', 'finance', 'communications', 'boarding', 'audit'] as ModuleKey[],
        is_system: true,
        created_at: new Date().toISOString(),
      },
      {
        id: 'default-teacher-role',
        tenant_id: tenant?.id ?? 'default',
        name: 'Teacher',
        scope_level: 'BRANCH' as const,
        permissions: ['dashboard', 'students', 'enrollments', 'calendar', 'classrooms', 'timetable', 'library'] as ModuleKey[],
        is_system: true,
        created_at: new Date().toISOString(),
      },
    ];
  }, [roles, tenant?.id]);

  function assignmentsFor(userId: string) {
    return assignments.filter((assignment) => assignment.user_id === userId);
  }

  function assignmentLabel(roleId: string, branchId: string | null): string {
    const role = effectiveRoles.find((r) => r.id === roleId);
    const scope = branchId ? branchName(branchId) : 'Tenant-wide';
    return `${role?.name ?? 'Unknown role'} · ${scope}`;
  }

  function openCreate() {
    setCreateForm({ firstName: '', lastName: '', email: '', password: '', isActive: true });
    setCreateAssignments([newDraft()]);
    setCreateOpen(true);
  }

  function openEdit(profile: Profile) {
    setEditTarget(profile);
    setEditForm({
      firstName: profile.first_name,
      lastName: profile.last_name,
      isActive: profile.is_active,
    });
    setEditAssignments(
      assignmentsFor(profile.id).map((assignment) => ({
        key: crypto.randomUUID(),
        role_id: assignment.role_id,
        branch_id: assignment.branch_id ?? '',
      }))
    );
  }

  async function submitCreate() {
    const firstName = createForm.firstName.trim();
    const lastName = createForm.lastName.trim();
    const email = createForm.email.trim().toLowerCase();
    if (!firstName || !lastName) {
      toast.error('First name and last name are required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error('Enter a valid email address.');
      return;
    }
    if (createForm.password.length < 8) {
      toast.error('Password must be at least 8 characters long.');
      return;
    }
    const assignmentError = validateAssignments(createAssignments, effectiveRoles);
    if (assignmentError) {
      toast.error(assignmentError);
      return;
    }
    const payloadAssignments = toAssignments(createAssignments);
    setCreating(true);
    try {
      await createManagedUser({
        email,
        password: createForm.password,
        first_name: firstName,
        last_name: lastName,
        is_active: createForm.isActive,
        assignments: payloadAssignments,
      });
      await logAudit({
        action: 'CREATE',
        entity_type: 'User',
        entity_id: email,
        new_values: {
          email,
          first_name: firstName,
          last_name: lastName,
          is_active: createForm.isActive,
          assignments: payloadAssignments,
        },
      });
      setCreateOpen(false);
      await refresh();
      toast.success('Staff account created.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create the staff account.');
    } finally {
      setCreating(false);
    }
  }

  async function submitEdit() {
    if (!editTarget) return;
    const firstName = editForm.firstName.trim();
    const lastName = editForm.lastName.trim();
    if (!firstName || !lastName) {
      toast.error('First name and last name are required.');
      return;
    }
    const assignmentError = validateAssignments(editAssignments, effectiveRoles);
    if (assignmentError) {
      toast.error(assignmentError);
      return;
    }
    const tenantId = editTarget.tenant_id ?? tenant?.id ?? schools[0]?.school_id;
    if (!tenantId) {
      toast.error('Tenant context is unavailable. Please select a school first.');
      return;
    }
    const payloadAssignments = toAssignments(editAssignments);
    const previousAssignments = assignmentsFor(editTarget.id).map((assignment) => ({
      role_id: assignment.role_id,
      branch_id: assignment.branch_id,
    }));
    setSavingEdit(true);
    try {
      if (isPlatformAdmin && tenant?.id !== tenantId && switchSchool) {
        await switchSchool(tenantId);
      }
      await updateProfile(editTarget.id, {
        first_name: firstName,
        last_name: lastName,
        is_active: editForm.isActive,
      });
      await replaceUserAssignments(editTarget.id, tenantId, payloadAssignments);
      await logAudit({
        action: 'UPDATE',
        entity_type: 'User',
        entity_id: editTarget.id,
        old_values: {
          first_name: editTarget.first_name,
          last_name: editTarget.last_name,
          is_active: editTarget.is_active,
          assignments: previousAssignments,
        },
        new_values: {
          first_name: firstName,
          last_name: lastName,
          is_active: editForm.isActive,
          assignments: payloadAssignments,
        },
      });
      setEditTarget(null);
      await refresh();
      toast.success('Staff account updated.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update the staff account.');
    } finally {
      setSavingEdit(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Access control" title="Staff accounts" description="Loading staff accounts." />
        <LoadingBlock label="Loading staff accounts" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Access control"
        title="Staff accounts"
        description="Every staff member signs in with a tenant email address and reaches only the branches granted by their roles."
        actions={
          isAdmin ? (
            <Button size="sm" className="h-8" onClick={openCreate}>
              <UserPlus />
              New staff account
            </Button>
          ) : null
        }
      />

      {!isAdmin ? (
        <div className="flex items-start gap-3 rounded-sm border border-border bg-secondary/40 px-4 py-3">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-secondary-foreground" />
          <div>
            <p className="text-sm font-medium text-foreground">Review-only access</p>
            <p className="text-sm text-muted-foreground">
              You can inspect staff accounts and their role assignments, but only tenant
              administrators can create or modify accounts.
            </p>
          </div>
        </div>
      ) : null}

      <Tabs defaultValue="accounts" className="space-y-4">
        <TabsList>
          <TabsTrigger value="accounts">Staff accounts</TabsTrigger>
          {isAdmin ? <TabsTrigger value="positions">Staff positions</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="accounts" className="mt-0">
          <Card>
        <CardHeader className="flex flex-col gap-3 pb-3 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="text-base">Account register</CardTitle>
            <p className="text-sm text-muted-foreground">
              {profiles.length} staff {profiles.length === 1 ? 'account' : 'accounts'} in this tenant.
            </p>
          </div>
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <div className="relative w-full md:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-9 pl-9 pr-3"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or email"
                aria-label="Search staff accounts"
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(value) =>
                setStatusFilter(value as 'all' | 'active' | 'inactive')
              }
            >
              <SelectTrigger className="h-9 w-full px-3 md:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title={profiles.length === 0 ? 'No staff accounts yet' : 'No accounts match'}
                description={
                  profiles.length === 0
                    ? 'Create the first staff account to grant access to the console.'
                    : 'Adjust the search term or status filter to see more accounts.'
                }
                action={
                  isAdmin && profiles.length === 0 ? (
                    <Button size="sm" className="h-8" onClick={openCreate}>
                      <UserPlus />
                      New staff account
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
                      <th className="whitespace-nowrap px-5 py-3 font-medium">Name</th>
                      <th className="whitespace-nowrap px-5 py-3 font-medium">Email</th>
                      <th className="whitespace-nowrap px-5 py-3 font-medium">Status</th>
                      <th className="whitespace-nowrap px-5 py-3 font-medium">Last login</th>
                      <th className="whitespace-nowrap px-5 py-3 font-medium">Roles</th>
                      <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersPagination.pageItems.map((profile) => {
                    const userAssignments = assignmentsFor(profile.id);
                    return (
                      <tr key={profile.id} className="border-b border-border/60 last:border-0">
                        <td className="whitespace-nowrap px-5 py-3">
                          <div className="flex items-center gap-3">
                            <span className="seal-stamp h-8 w-8 text-[10px]">
                              {initials(profile.first_name, profile.last_name)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-medium text-foreground">
                                {profile.first_name} {profile.last_name}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {profile.role === 'admin' ? 'Administrator' : 'Staff'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                          {profile.email}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3">
                          <StatusBadge
                            label={profile.is_active ? 'Active' : 'Inactive'}
                            tone={profile.is_active ? 'positive' : 'neutral'}
                          />
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                          {profile.last_login_at ? formatDateTime(profile.last_login_at) : 'Never'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3">
                          {userAssignments.length === 0 ? (
                            <span className="text-xs text-muted-foreground">No roles</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {userAssignments.map((assignment) => (
                                <StatusBadge
                                  key={assignment.id}
                                  label={assignmentLabel(assignment.role_id, assignment.branch_id)}
                                  tone="ink"
                                />
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3">
                          <div className="flex items-center justify-end">
                            {isAdmin ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 px-2"
                                onClick={() => openEdit(profile)}
                              >
                                <Pencil />
                                Edit
                              </Button>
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
                page={usersPagination.page}
                pageSize={usersPagination.pageSize}
                totalItems={usersPagination.totalItems}
                onPageChange={usersPagination.setPage}
                onPageSizeChange={usersPagination.setPageSize}
                itemLabel="accounts"
              />
            </>
          )}
        </CardContent>
          </Card>

        </TabsContent>

        {isAdmin ? (
          <TabsContent value="positions" className="mt-0">
            <SchoolPositionAssignmentsPanel assigneeType="STAFF" />
          </TabsContent>
        ) : null}
      </Tabs>

      {isAdmin ? (
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
            <DialogHeader>
              <DialogTitle>New staff account</DialogTitle>
              <DialogDescription>
                Use the staff member’s email address for sign-in.
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FloatingInput
                id="staff-first-name"
                label="First name"
                value={createForm.firstName}
                onChange={(e) => setCreateForm((f) => ({ ...f, firstName: e.target.value }))}
              />
              <FloatingInput
                id="staff-last-name"
                label="Last name"
                value={createForm.lastName}
                onChange={(e) => setCreateForm((f) => ({ ...f, lastName: e.target.value }))}
              />
              <FloatingInput
                id="staff-email"
                label="Email address"
                type="email"
                value={createForm.email}
                onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                autoComplete="email"
                required
              />
              <FloatingInput
                id="staff-password"
                label="Temporary password"
                type="password"
                value={createForm.password}
                onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
              />
              <div className="flex items-center justify-between gap-3 rounded-sm border border-border bg-muted/30 px-3 py-2 md:col-span-2">
                <div>
                  <p className="text-sm font-medium text-foreground">Account is active</p>
                  <p className="text-xs text-muted-foreground">
                    Inactive accounts cannot sign in until they are re-enabled.
                  </p>
                </div>
                <Switch
                  checked={createForm.isActive}
                  onCheckedChange={(checked) =>
                    setCreateForm((f) => ({ ...f, isActive: checked }))
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <p className="text-sm font-medium text-foreground">Role assignments</p>
                <p className="text-xs text-muted-foreground">
                  Branch-level roles must be tied to a single campus.
                </p>
              </div>
              <AssignmentEditor
                rows={createAssignments}
                roles={effectiveRoles}
                branches={branches}
                onChange={setCreateAssignments}
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                className="h-9"
                onClick={() => setCreateOpen(false)}
                disabled={creating}
              >
                Cancel
              </Button>
              <Button className="h-9" onClick={() => void submitCreate()} disabled={creating}>
                {creating ? 'Creating' : 'Create account'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {isAdmin ? (
        <Dialog
          open={editTarget !== null}
          onOpenChange={(open) => {
            if (!open) setEditTarget(null);
          }}
        >
          <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
            <DialogHeader>
              <DialogTitle>Edit account</DialogTitle>
              <DialogDescription>
                {editTarget ? editTarget.email : 'Update the staff account.'}
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FloatingInput
                id="edit-first-name"
                label="First name"
                value={editForm.firstName}
                onChange={(e) => setEditForm((f) => ({ ...f, firstName: e.target.value }))}
              />
              <FloatingInput
                id="edit-last-name"
                label="Last name"
                value={editForm.lastName}
                onChange={(e) => setEditForm((f) => ({ ...f, lastName: e.target.value }))}
              />
              <div className="flex items-center justify-between gap-3 rounded-sm border border-border bg-muted/30 px-3 py-2 md:col-span-2">
                <div>
                  <p className="text-sm font-medium text-foreground">Account is active</p>
                  <p className="text-xs text-muted-foreground">
                    Inactive accounts keep their history but cannot sign in.
                  </p>
                </div>
                <Switch
                  checked={editForm.isActive}
                  onCheckedChange={(checked) => setEditForm((f) => ({ ...f, isActive: checked }))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <p className="text-sm font-medium text-foreground">Role assignments</p>
                <p className="text-xs text-muted-foreground">
                  Saving replaces every existing assignment for this account.
                </p>
              </div>
              <AssignmentEditor
                rows={editAssignments}
                roles={effectiveRoles}
                branches={branches}
                onChange={setEditAssignments}
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                className="h-9"
                onClick={() => setEditTarget(null)}
                disabled={savingEdit}
              >
                Cancel
              </Button>
              <Button className="h-9" onClick={() => void submitEdit()} disabled={savingEdit}>
                {savingEdit ? 'Saving' : 'Save account'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}