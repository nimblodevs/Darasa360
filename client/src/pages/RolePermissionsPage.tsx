import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCheck,
  DoorOpen,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  History,
  KeyRound,
  LayoutDashboard,
  Lock,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { logAudit, updateRole } from '@/lib/api';
import { SCOPE_LEVEL_LABEL } from '@/lib/format';
import { ALL_MODULES, useWorkspace } from '@/contexts/WorkspaceContext';
import { cn } from '@/lib/utils';
import type { ModuleKey, Role } from '@/types/types';

interface ModuleMetadata {
  key: ModuleKey;
  label: string;
  category: 'admin' | 'academics' | 'students' | 'finance';
  categoryLabel: string;
  description: string;
  icon: typeof LayoutDashboard;
}

const MODULE_METADATA: ModuleMetadata[] = [
  {
    key: 'dashboard',
    label: 'Dashboard & Metrics',
    category: 'admin',
    categoryLabel: 'Administration & System',
    description: 'Executive overview, campus vitals, enrollment counters, and fee summaries.',
    icon: LayoutDashboard,
  },
  {
    key: 'organization',
    label: 'Institution & Branches',
    category: 'admin',
    categoryLabel: 'Administration & System',
    description: 'School entity setup, multi-branch hierarchy, contact profiles, and branding.',
    icon: Building2,
  },
  {
    key: 'users',
    label: 'User Management',
    category: 'admin',
    categoryLabel: 'Administration & System',
    description: 'Staff directory, account invites, branch scopes, and credential provisioning.',
    icon: Users,
  },
  {
    key: 'roles',
    label: 'Roles & Access Control',
    category: 'admin',
    categoryLabel: 'Administration & System',
    description: 'Security roles, scope assignments, and privilege administration.',
    icon: ShieldCheck,
  },
  {
    key: 'audit',
    label: 'Audit & Compliance Logs',
    category: 'admin',
    categoryLabel: 'Administration & System',
    description: 'Immutable system audit trails, forensics, timestamped user operations.',
    icon: History,
  },
  {
    key: 'communications',
    label: 'Bulk SMS & Communications',
    category: 'admin',
    categoryLabel: 'Administration & System',
    description: 'Brilio Technologies bulk SMS broadcasts, fee reminders, CSV uploads, and Sender ID settings.',
    icon: Users,
  },
  {
    key: 'curricula',
    label: 'Curricula & Grading',
    category: 'academics',
    categoryLabel: 'Academics & Structure',
    description: 'Curriculum frameworks, grading scales, subject catalogs, and grade ladders.',
    icon: BookOpen,
  },
  {
    key: 'grade_levels',
    label: 'Grade Levels & Years',
    category: 'academics',
    categoryLabel: 'Academics & Structure',
    description: 'Year-group sequences, branch offerings, and cohort structures.',
    icon: GraduationCap,
  },
  {
    key: 'calendar',
    label: 'Academic Calendar',
    category: 'academics',
    categoryLabel: 'Academics & Structure',
    description: 'Academic years, teaching terms, active term switching, and period schedules.',
    icon: CalendarDays,
  },
  {
    key: 'classrooms',
    label: 'Classrooms & Streams',
    category: 'academics',
    categoryLabel: 'Academics & Structure',
    description: 'Physical classrooms, cohort capacities, and stream allocations.',
    icon: DoorOpen,
  },
  {
    key: 'timetable',
    label: 'Timetable & Scheduling',
    category: 'academics',
    categoryLabel: 'Academics & Structure',
    description: 'Bell schedules, room venues, conflict-free master timetables, and daily cover.',
    icon: CalendarDays,
  },
  {
    key: 'library',
    label: 'Library & Circulation',
    category: 'academics',
    categoryLabel: 'Academics & Structure',
    description: 'Book catalog, accession copies, student/staff lending, returns, and fines.',
    icon: BookOpen,
  },
  {
    key: 'students',
    label: 'Student Directory & Rosters',
    category: 'students',
    categoryLabel: 'Students & Pastoral',
    description: 'Student files, biographical data, guardian relationships, and admission status.',
    icon: UserCheck,
  },
  {
    key: 'enrollments',
    label: 'Term Enrollments',
    category: 'students',
    categoryLabel: 'Students & Pastoral',
    description: 'Active enrollments per term, classroom promotions, and cohort transfers.',
    icon: Users,
  },
  {
    key: 'cocurricular',
    label: 'Co-curricular Activities',
    category: 'students',
    categoryLabel: 'Students & Pastoral',
    description: 'Clubs, sports squads, society memberships, fixtures, and staff patrons.',
    icon: Trophy,
  },
  {
    key: 'boarding',
    label: 'Boarding & Dormitories',
    category: 'students',
    categoryLabel: 'Students & Pastoral',
    description: 'Hostels, dorm rooms, bed inventory, boarding admissions, and hostel staff.',
    icon: Building2,
  },
  {
    key: 'transport',
    label: 'Transport & Fleet',
    category: 'admin',
    categoryLabel: 'Administration & System',
    description: 'School buses, routes, crew rosters, student transport enrolments, and live trip manifests.',
    icon: ShieldCheck,
  },
  {
    key: 'visitors',
    label: 'Visitors & Gate Security',
    category: 'admin',
    categoryLabel: 'Administration & System',
    description: 'Gate sign-in/out logs, pre-registered campus visits, badge passes, and safeguarding watchlist.',
    icon: UserCheck,
  },
  {
    key: 'invoices',
    label: 'Fee Invoices & Billing',
    category: 'finance',
    categoryLabel: 'Finance & Operations',
    description: 'Student fee generation, fee items, invoice dispatch, and payment settlements.',
    icon: Receipt,
  },
  {
    key: 'finance',
    label: 'General Ledger & Accounts',
    category: 'finance',
    categoryLabel: 'Finance & Operations',
    description: 'Chart of accounts, journal entries, trial balances, and financial setup.',
    icon: FileSpreadsheet,
  },
];

type ActionKey = 'view' | 'add' | 'edit' | 'delete';

type RolePermissionMap = Record<ModuleKey, Record<ActionKey, boolean>>;

function parseRolePermissions(role: Role | null | undefined): RolePermissionMap {
  const result: RolePermissionMap = {} as RolePermissionMap;
  ALL_MODULES.forEach((mod) => {
    result[mod] = { view: false, add: false, edit: false, delete: false };
  });

  if (!role || !Array.isArray(role.permissions)) return result;

  const raw = role.permissions;

  ALL_MODULES.forEach((mod) => {
    const hasView = raw.includes(`${mod}:view`);
    const hasAdd = raw.includes(`${mod}:add`);
    const hasEdit = raw.includes(`${mod}:edit`);
    const hasDelete = raw.includes(`${mod}:delete`);
    const hasExplicitAny = hasView || hasAdd || hasEdit || hasDelete;

    if (hasExplicitAny) {
      result[mod] = {
        view: hasView,
        add: hasAdd,
        edit: hasEdit,
        delete: hasDelete,
      };
    } else if (raw.includes(mod)) {
      // Legacy grant with whole module string defaults to full actions
      result[mod] = {
        view: true,
        add: true,
        edit: true,
        delete: true,
      };
    }
  });

  return result;
}

function serializeRolePermissions(map: RolePermissionMap): string[] {
  const tokens: string[] = [];

  ALL_MODULES.forEach((mod) => {
    const actions = map[mod];
    const anyGranted = actions.view || actions.add || actions.edit || actions.delete;

    if (anyGranted) {
      // Always store module key for backward-compatibility with older role checks
      tokens.push(mod);
      if (actions.view) tokens.push(`${mod}:view`);
      if (actions.add) tokens.push(`${mod}:add`);
      if (actions.edit) tokens.push(`${mod}:edit`);
      if (actions.delete) tokens.push(`${mod}:delete`);
    }
  });

  return tokens;
}

export default function RolePermissionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { roles, assignments, loading, isAdmin, refresh } = useWorkspace();

  const roleParam = searchParams.get('role');

  const selectedRole = useMemo(() => {
    if (!roles || roles.length === 0) return null;
    if (roleParam) {
      const match = roles.find((r) => r.id === roleParam);
      if (match) return match;
    }
    return roles[0];
  }, [roles, roleParam]);

  const [permissionMap, setPermissionMap] = useState<RolePermissionMap>(() =>
    parseRolePermissions(selectedRole)
  );
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingSwitchRoleId, setPendingSwitchRoleId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'granted' | 'restricted'>('all');

  // Sync state whenever selected role changes
  useEffect(() => {
    if (selectedRole) {
      setPermissionMap(parseRolePermissions(selectedRole));
      setIsDirty(false);
    }
  }, [selectedRole]);

  const handleSelectRole = (roleId: string) => {
    if (roleId === selectedRole?.id) return;
    if (isDirty) {
      setPendingSwitchRoleId(roleId);
      return;
    }
    setSearchParams({ role: roleId });
  };

  const assignedUsersCount = useMemo(() => {
    if (!selectedRole) return 0;
    const users = new Set<string>();
    assignments.forEach((a) => {
      if (a.role_id === selectedRole.id) users.add(a.user_id);
    });
    return users.size;
  }, [selectedRole, assignments]);

  const stats = useMemo(() => {
    let modulesGranted = 0;
    let actionsGranted = 0;
    ALL_MODULES.forEach((mod) => {
      const actions = permissionMap[mod];
      if (actions.view || actions.add || actions.edit || actions.delete) {
        modulesGranted++;
      }
      if (actions.view) actionsGranted++;
      if (actions.add) actionsGranted++;
      if (actions.edit) actionsGranted++;
      if (actions.delete) actionsGranted++;
    });
    return {
      modulesGranted,
      totalModules: ALL_MODULES.length,
      actionsGranted,
      totalActions: ALL_MODULES.length * 4,
    };
  }, [permissionMap]);

  const toggleAction = (moduleKey: ModuleKey, action: ActionKey) => {
    setPermissionMap((prev) => {
      const current = prev[moduleKey];
      const nextVal = !current[action];
      const updatedModule = { ...current, [action]: nextVal };

      // If granting add/edit/delete, automatically grant view as well for ergonomics
      if (nextVal && action !== 'view' && !updatedModule.view) {
        updatedModule.view = true;
      }
      // If revoking view, also revoke add/edit/delete
      if (!nextVal && action === 'view') {
        updatedModule.add = false;
        updatedModule.edit = false;
        updatedModule.delete = false;
      }

      return {
        ...prev,
        [moduleKey]: updatedModule,
      };
    });
    setIsDirty(true);
  };

  const setModuleAll = (moduleKey: ModuleKey, grant: boolean) => {
    setPermissionMap((prev) => ({
      ...prev,
      [moduleKey]: {
        view: grant,
        add: grant,
        edit: grant,
        delete: grant,
      },
    }));
    setIsDirty(true);
  };

  const setModuleReadOnly = (moduleKey: ModuleKey) => {
    setPermissionMap((prev) => ({
      ...prev,
      [moduleKey]: {
        view: true,
        add: false,
        edit: false,
        delete: false,
      },
    }));
    setIsDirty(true);
  };

  // Templates & Presets
  const applyPreset = (preset: 'full' | 'staff' | 'auditor' | 'academic' | 'finance' | 'clear') => {
    const next: RolePermissionMap = {} as RolePermissionMap;

    ALL_MODULES.forEach((mod) => {
      if (preset === 'full') {
        next[mod] = { view: true, add: true, edit: true, delete: true };
      } else if (preset === 'staff') {
        next[mod] = { view: true, add: true, edit: true, delete: false };
      } else if (preset === 'auditor') {
        next[mod] = { view: true, add: false, edit: false, delete: false };
      } else if (preset === 'academic') {
        const isAcademic = [
          'curricula',
          'grade_levels',
          'calendar',
          'classrooms',
          'timetable',
          'library',
          'students',
          'enrollments',
          'cocurricular',
          'dashboard',
        ].includes(mod);
        next[mod] = isAcademic
          ? { view: true, add: true, edit: true, delete: false }
          : { view: false, add: false, edit: false, delete: false };
      } else if (preset === 'finance') {
        const isFinance = ['finance', 'invoices', 'students', 'dashboard'].includes(mod);
        next[mod] = isFinance
          ? { view: true, add: true, edit: true, delete: false }
          : { view: false, add: false, edit: false, delete: false };
      } else {
        next[mod] = { view: false, add: false, edit: false, delete: false };
      }
    });

    setPermissionMap(next);
    setIsDirty(true);
    toast.info(`Applied ${preset.toUpperCase()} preset template.`);
  };

  const handleReset = () => {
    if (selectedRole) {
      setPermissionMap(parseRolePermissions(selectedRole));
      setIsDirty(false);
      toast.info('Discarded changes.');
    }
  };

  const handleSave = async () => {
    if (!selectedRole) return;
    setSaving(true);
    try {
      const newPermissions = serializeRolePermissions(permissionMap);
      await updateRole(selectedRole.id, { permissions: newPermissions });
      await logAudit({
        action: 'UPDATE',
        entity_type: 'RolePermissions',
        entity_id: selectedRole.id,
        old_values: {
          name: selectedRole.name,
          permissions: selectedRole.permissions,
        },
        new_values: {
          name: selectedRole.name,
          permissions: newPermissions,
        },
      });
      await refresh();
      setIsDirty(false);
      toast.success(`Permissions saved successfully for ${selectedRole.name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save role permissions.');
    } finally {
      setSaving(false);
    }
  };

  const filteredModules = useMemo(() => {
    return MODULE_METADATA.filter((mod) => {
      if (categoryFilter !== 'all' && mod.category !== categoryFilter) return false;
      const actions = permissionMap[mod.key];
      const hasAny = actions.view || actions.add || actions.edit || actions.delete;
      if (statusFilter === 'granted' && !hasAny) return false;
      if (statusFilter === 'restricted' && hasAny) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        mod.label.toLowerCase().includes(q) ||
        mod.description.toLowerCase().includes(q) ||
        mod.key.toLowerCase().includes(q) ||
        mod.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, statusFilter, searchQuery, permissionMap]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Access & Governance"
        title="Role Permissions Matrix"
        description="Fine-tune granular CRUD privileges (View, Add, Edit, Delete) for each system module by role."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/roles">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Back to roles
              </Link>
            </Button>
            {isAdmin && isDirty ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleReset}
                disabled={saving}
                className="gap-1.5 text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="h-4 w-4" />
                Discard
              </Button>
            ) : null}
            {isAdmin ? (
              <Button
                size="sm"
                onClick={() => void handleSave()}
                disabled={!isDirty || saving}
                className="gap-1.5 bg-forest text-on-forest hover:bg-forest-dark"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving changes…' : 'Save permissions'}
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Role Selection & Overview Strip */}
      <Card className="border-line bg-card shadow-xs">
        <CardContent className="p-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="w-full sm:w-72">
                <Label htmlFor="active-role-select" className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Active role to configure
                </Label>
                <Select
                  value={selectedRole?.id ?? ''}
                  onValueChange={handleSelectRole}
                  disabled={loading || roles.length === 0}
                >
                  <SelectTrigger id="active-role-select" className="h-10 px-3.5 bg-surface font-medium">
                    <SelectValue placeholder="Select a role…" />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{r.name}</span>
                          <span className="text-[11px] text-muted-foreground">
                            ({SCOPE_LEVEL_LABEL[r.scope_level]})
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedRole ? (
                <div className="flex flex-wrap items-center gap-2 pt-1 sm:pt-4">
                  <StatusBadge
                    label={SCOPE_LEVEL_LABEL[selectedRole.scope_level]}
                    tone={selectedRole.scope_level === 'TENANT' ? 'ink' : 'neutral'}
                  />
                  {selectedRole.is_system ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-line bg-soft px-2 py-0.5 text-xs font-medium text-ink">
                      <Lock className="h-3 w-3 text-muted-foreground" />
                      System role
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1 rounded-md border border-line bg-soft px-2 py-0.5 text-xs text-muted-foreground">
                    <Users className="h-3 w-3" />
                    {assignedUsersCount} {assignedUsersCount === 1 ? 'user' : 'users'} assigned
                  </span>
                </div>
              ) : null}
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-2 gap-4 border-t border-line pt-4 sm:flex sm:items-center sm:gap-6 sm:border-t-0 sm:pt-0">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Modules Access</p>
                <p className="mt-0.5 text-lg font-semibold text-ink">
                  {stats.modulesGranted}{' '}
                  <span className="text-xs font-normal text-muted-foreground">/ {stats.totalModules}</span>
                </p>
              </div>
              <div className="sm:border-l sm:border-line sm:pl-6">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Granted Actions</p>
                <p className="mt-0.5 text-lg font-semibold text-ink">
                  {stats.actionsGranted}{' '}
                  <span className="text-xs font-normal text-muted-foreground">/ {stats.totalActions}</span>
                </p>
              </div>
            </div>
          </div>

          {isDirty ? (
            <div className="mt-4 flex items-center justify-between rounded-lg border border-warning/40 bg-warning-soft px-4 py-2.5 text-xs text-warning">
              <div className="flex items-center gap-2 font-medium">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>You have unsaved changes for {selectedRole?.name}. Click &quot;Save permissions&quot; to apply.</span>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" onClick={handleReset} className="h-7 text-xs">
                  Discard
                </Button>
                <Button size="sm" onClick={() => void handleSave()} disabled={saving} className="h-7 text-xs bg-forest text-on-forest hover:bg-forest-dark">
                  Save now
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Preset Action Strip */}
      {isAdmin ? (
        <Card className="border-line bg-card shadow-xs">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-forest" />
              <span className="text-xs font-semibold text-ink">Quick Presets:</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => applyPreset('full')}
                className="h-8 gap-1 text-xs hover:border-forest hover:text-forest"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Full Admin (All CRUD)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => applyPreset('staff')}
                className="h-8 gap-1 text-xs hover:border-forest hover:text-forest"
              >
                Standard Staff (No Delete)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => applyPreset('auditor')}
                className="h-8 gap-1 text-xs hover:border-forest hover:text-forest"
              >
                <Eye className="h-3.5 w-3.5" />
                Auditor (View Only)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => applyPreset('academic')}
                className="h-8 gap-1 text-xs hover:border-forest hover:text-forest"
              >
                <GraduationCap className="h-3.5 w-3.5" />
                Academics Only
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => applyPreset('finance')}
                className="h-8 gap-1 text-xs hover:border-forest hover:text-forest"
              >
                <Receipt className="h-3.5 w-3.5" />
                Finance Only
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => applyPreset('clear')}
                className="h-8 gap-1 text-xs text-error hover:bg-error-soft hover:text-error"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear All
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Filter and Matrix Section */}
      <Card className="border-line bg-card shadow-xs">
        <CardHeader className="border-b border-line pb-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle className="text-base font-semibold text-ink">Module Permission Matrix</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Assign specific CRUD action permissions for &quot;{selectedRole?.name}&quot;.
              </CardDescription>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Filter modules…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 pl-8 text-xs"
                />
              </div>

              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="h-8 w-36 px-2.5 text-xs">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  <SelectItem value="admin">Administration</SelectItem>
                  <SelectItem value="academics">Academics</SelectItem>
                  <SelectItem value="students">Students</SelectItem>
                  <SelectItem value="finance">Finance</SelectItem>
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
                <SelectTrigger className="h-8 w-32 px-2.5 text-xs">
                  <SelectValue placeholder="Access" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="granted">Accessible</SelectItem>
                  <SelectItem value="restricted">Restricted</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-soft/60 text-xs font-semibold text-ink">
                <tr>
                  <th scope="col" className="px-5 py-3 min-w-[260px]">
                    Module & Scope
                  </th>
                  <th scope="col" className="px-3 py-3 text-center w-28">
                    <span className="flex items-center justify-center gap-1">
                      <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                      View / Read
                    </span>
                  </th>
                  <th scope="col" className="px-3 py-3 text-center w-28">
                    <span className="flex items-center justify-center gap-1">
                      <Plus className="h-3.5 w-3.5 text-forest" />
                      Add / Create
                    </span>
                  </th>
                  <th scope="col" className="px-3 py-3 text-center w-28">
                    <span className="flex items-center justify-center gap-1">
                      <Pencil className="h-3.5 w-3.5 text-warning" />
                      Edit / Update
                    </span>
                  </th>
                  <th scope="col" className="px-3 py-3 text-center w-28">
                    <span className="flex items-center justify-center gap-1">
                      <Trash2 className="h-3.5 w-3.5 text-error" />
                      Delete
                    </span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-right min-w-[140px]">
                    Quick Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredModules.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-muted-foreground">
                      No modules match your current filters.
                    </td>
                  </tr>
                ) : (
                  filteredModules.map((mod) => {
                    const actions = permissionMap[mod.key];
                    const isAllSelected =
                      actions.view && actions.add && actions.edit && actions.delete;
                    const isAnySelected =
                      actions.view || actions.add || actions.edit || actions.delete;
                    const Icon = mod.icon;

                    return (
                      <tr
                        key={mod.key}
                        className={cn(
                          'transition-colors hover:bg-soft/40',
                          isAnySelected ? 'bg-transparent' : 'bg-muted/20 opacity-75'
                        )}
                      >
                        {/* Module Info */}
                        <td className="px-5 py-3.5">
                          <div className="flex items-start gap-3">
                            <div
                              className={cn(
                                'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border',
                                isAnySelected
                                  ? 'border-mint-strong bg-mint text-forest'
                                  : 'border-line bg-soft text-muted-foreground'
                              )}
                            >
                              <Icon className="size-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-ink">{mod.label}</span>
                                <span className="rounded-sm bg-soft px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                                  {mod.key}
                                </span>
                              </div>
                              <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                                {mod.description}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* View Action Checkbox */}
                        <td className="px-3 py-3.5 text-center">
                          <div className="flex items-center justify-center">
                            <label className="flex cursor-pointer items-center justify-center p-1 rounded-md hover:bg-soft">
                              <Checkbox
                                checked={actions.view}
                                disabled={!isAdmin}
                                onCheckedChange={() => toggleAction(mod.key, 'view')}
                                aria-label={`${mod.label} Can View`}
                              />
                            </label>
                          </div>
                        </td>

                        {/* Add Action Checkbox */}
                        <td className="px-3 py-3.5 text-center">
                          <div className="flex items-center justify-center">
                            <label className="flex cursor-pointer items-center justify-center p-1 rounded-md hover:bg-soft">
                              <Checkbox
                                checked={actions.add}
                                disabled={!isAdmin}
                                onCheckedChange={() => toggleAction(mod.key, 'add')}
                                aria-label={`${mod.label} Can Add`}
                              />
                            </label>
                          </div>
                        </td>

                        {/* Edit Action Checkbox */}
                        <td className="px-3 py-3.5 text-center">
                          <div className="flex items-center justify-center">
                            <label className="flex cursor-pointer items-center justify-center p-1 rounded-md hover:bg-soft">
                              <Checkbox
                                checked={actions.edit}
                                disabled={!isAdmin}
                                onCheckedChange={() => toggleAction(mod.key, 'edit')}
                                aria-label={`${mod.label} Can Edit`}
                              />
                            </label>
                          </div>
                        </td>

                        {/* Delete Action Checkbox */}
                        <td className="px-3 py-3.5 text-center">
                          <div className="flex items-center justify-center">
                            <label className="flex cursor-pointer items-center justify-center p-1 rounded-md hover:bg-soft">
                              <Checkbox
                                checked={actions.delete}
                                disabled={!isAdmin}
                                onCheckedChange={() => toggleAction(mod.key, 'delete')}
                                aria-label={`${mod.label} Can Delete`}
                              />
                            </label>
                          </div>
                        </td>

                        {/* Row Quick Actions */}
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          {isAdmin ? (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setModuleAll(mod.key, !isAllSelected)}
                                className="h-7 px-2 text-xs font-medium text-forest hover:bg-mint hover:text-forest-dark"
                              >
                                {isAllSelected ? 'Deselect all' : 'Grant all'}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setModuleReadOnly(mod.key)}
                                className="h-7 px-2 text-xs text-muted-foreground hover:text-ink"
                              >
                                Read only
                              </Button>
                              {isAnySelected ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setModuleAll(mod.key, false)}
                                  className="h-7 px-2 text-xs text-error/80 hover:bg-error-soft hover:text-error"
                                >
                                  Revoke
                                </Button>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">View only</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between text-xs text-muted-foreground">
            <div>
              Showing {filteredModules.length} of {ALL_MODULES.length} system modules.
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-block size-2 rounded-full bg-forest" />
              <span>Full CRUD: View + Add + Edit + Delete</span>
              <span className="mx-2 text-line">•</span>
              <span className="inline-block size-2 rounded-full bg-muted-foreground" />
              <span>Read-Only: View only</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {pendingSwitchRoleId !== null ? (
        <ConfirmationDialog
          title="Discard unsaved permissions?"
          description={`You have unsaved changes for ${selectedRole?.name ?? 'this role'}. Switching roles will discard them.`}
          confirmLabel="Switch role"
          cancelLabel="Stay here"
          isDestructive
          onConfirm={() => {
            setSearchParams({ role: pendingSwitchRoleId });
            setPendingSwitchRoleId(null);
            setIsDirty(false);
          }}
          onCancel={() => setPendingSwitchRoleId(null)}
        />
      ) : null}
    </div>
  );
}
