import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Context, ReactNode } from 'react';
import {
  fetchBranches,
  fetchMyGuardianProfile,
  fetchProfiles,
  fetchRoles,
  fetchSchoolDirectory,
  fetchTenant,
  fetchUserBranchRoles,
  switchSchool as switchSchoolRequest,
} from '@/lib/api';
import {
  fetchMyStudentProfile,
  fetchPreviewStudentForTenant,
} from '@/lib/portalsApi';
import { hasParPermission } from '@/lib/par-permissions';
import { hasWalletPermission } from '@/lib/wallet-permissions';
import { useAuth } from '@/contexts/AuthContext';
import type {
  Branch,
  Guardian,
  GuardianPermission,
  ModuleKey,
  PermissionAction,
  PortalPersona,
  Profile,
  Role,
  SchoolDirectoryEntry,
  Student,
  Tenant,
  UserBranchRole,
  WalletPermission,
} from '@/types/types';

export const ALL_MODULES: ModuleKey[] = [
  'dashboard',
  'organization',
  'users',
  'roles',
  'curricula',
  'grade_levels',
  'calendar',
  'classrooms',
  'students',
  'enrollments',
  'cocurricular',
  'library',
  'timetable',
  'invoices',
  'finance',
  'communications',
  'boarding',
  'transport',
  'visitors',
  'audit',
];

export const ALL_BRANCHES = 'all';

interface WorkspaceContextValue {
  tenant: Tenant | null;
  branches: Branch[];
  roles: Role[];
  assignments: UserBranchRole[];
  profiles: Profile[];
  schools: SchoolDirectoryEntry[];
  guardian: Guardian | null;
  student: Student | null;
  activeTeacherId: string | null;
  portalPersona: PortalPersona;
  homeTenantId: string | null;
  isPlatformAdmin: boolean;
  switchSchool: (tenantId: string | null) => Promise<void>;
  loading: boolean;
  currentBranchId: string;
  setCurrentBranchId: (id: string) => void;
  allowedBranchIds: string[];
  scopedBranches: Branch[];
  permissions: ModuleKey[];
  can: (module: ModuleKey) => boolean;
  canAction: (module: ModuleKey, action: PermissionAction) => boolean;
  canWallet: (permission: WalletPermission) => boolean;
  canPar: (permission: GuardianPermission) => boolean;
  canTeacherPortal: () => boolean;
  canStudentPortal: () => boolean;
  canManageTenantModule: (module: ModuleKey) => boolean;
  isAdmin: boolean;
  branchName: (id: string | null | undefined) => string;
  refresh: () => Promise<void>;
}

const WORKSPACE_CONTEXT_KEY = Symbol.for('darasa360.WorkspaceContext');
const globalWithWorkspace = globalThis as typeof globalThis & {
  [WORKSPACE_CONTEXT_KEY]?: Context<WorkspaceContextValue | undefined>;
};
const WorkspaceContext =
  globalWithWorkspace[WORKSPACE_CONTEXT_KEY] ??
  (globalWithWorkspace[WORKSPACE_CONTEXT_KEY] = createContext<WorkspaceContextValue | undefined>(undefined));

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { profile, user, devRole } = useAuth();
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [assignments, setAssignments] = useState<UserBranchRole[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [schools, setSchools] = useState<SchoolDirectoryEntry[]>([]);
  const [guardian, setGuardian] = useState<Guardian | null>(null);
  const [student, setStudent] = useState<Student | null>(null);
  const [previewStudent, setPreviewStudent] = useState<Student | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentBranchId, setCurrentBranchId] = useState<string>(ALL_BRANCHES);

  const isPlatformAdmin = profile?.is_platform_admin === true;

  const refresh = useCallback(async () => {
    if (!user) {
      setTenant(null);
      setBranches([]);
      setRoles([]);
      setAssignments([]);
      setProfiles([]);
      setSchools([]);
      setGuardian(null);
      setStudent(null);
      setPreviewStudent(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const nextTenant = await fetchTenant();
      const [
        nextBranches,
        nextRoles,
        nextAssignments,
        nextProfiles,
        nextSchools,
        nextGuardian,
        nextStudent,
        nextPreviewStudent,
      ] = await Promise.all([
        fetchBranches(),
        fetchRoles(nextTenant?.id),
        fetchUserBranchRoles(),
        fetchProfiles(nextTenant?.id),
        isPlatformAdmin ? fetchSchoolDirectory() : Promise.resolve([]),
        fetchMyGuardianProfile(user.id),
        fetchMyStudentProfile(user.id),
        nextTenant?.id ? fetchPreviewStudentForTenant(nextTenant.id) : Promise.resolve(null),
      ]);
      setTenant(nextTenant);
      setBranches(nextBranches);
      setRoles(nextRoles);
      setAssignments(nextAssignments);
      setProfiles(nextProfiles);
      setSchools(nextSchools);
      setGuardian(nextGuardian);
      setStudent(nextStudent);
      setPreviewStudent(nextPreviewStudent);
    } finally {
      setLoading(false);
    }
  }, [user, isPlatformAdmin]);

  const switchSchool = useCallback(
    async (tenantId: string | null) => {
      await switchSchoolRequest(tenantId);
      setCurrentBranchId(ALL_BRANCHES);
      await refresh();
    },
    [refresh]
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const isAdmin = (profile?.role === 'admin' || profile?.is_platform_admin === true) && !devRole;

  const myAssignments = useMemo(
    () => assignments.filter((a) => a.user_id === profile?.id),
    [assignments, profile?.id]
  );

  const devRoleName = devRole?.name?.toLowerCase() ?? '';
  const assignedRoleNames = useMemo(
    () =>
      myAssignments
        .map((a) => roles.find((r) => r.id === a.role_id)?.name?.toLowerCase() ?? '')
        .filter(Boolean),
    [myAssignments, roles]
  );

  const portalPersona = useMemo<PortalPersona>(() => {
    if (devRole) {
      if (devRoleName.includes('student') || devRoleName.includes('learner')) return 'STUDENT';
      if (devRoleName.includes('parent') || devRoleName.includes('guardian')) return 'PARENT';
      if (devRoleName.includes('teacher')) return 'TEACHER';
      if (devRoleName.includes('admin') || devRoleName.includes('principal')) return 'ADMIN';
      return 'STAFF';
    }
    if (profile?.is_platform_admin || isAdmin) return 'ADMIN';
    if (student || assignedRoleNames.some((n) => n.includes('student'))) return 'STUDENT';
    if (guardian || assignedRoleNames.some((n) => n.includes('parent') || n.includes('guardian'))) {
      return 'PARENT';
    }
    if (assignedRoleNames.some((n) => n.includes('teacher'))) return 'TEACHER';
    if (profile?.role === 'user' && assignedRoleNames.length === 0) return 'TEACHER';
    return 'STAFF';
  }, [devRole, devRoleName, profile?.is_platform_admin, profile?.role, isAdmin, student, guardian, assignedRoleNames]);

  const resolvedStudent = useMemo<Student | null>(() => {
    if (student) return student;
    if (portalPersona === 'STUDENT') return previewStudent;
    return null;
  }, [student, portalPersona, previewStudent]);

  const activeTeacherId = useMemo<string | null>(() => {
    if (!profile) return null;
    if (portalPersona === 'TEACHER') {
      const isDirectTeacher = assignedRoleNames.some((n) => n.includes('teacher'));
      if (isDirectTeacher && !devRole) return profile.id;
      const teacherProfile =
        profiles.find((p) => {
          const roleMatch = assignments.some(
            (a) =>
              a.user_id === p.id &&
              (roles.find((r) => r.id === a.role_id)?.name?.toLowerCase().includes('teacher') ?? false)
          );
          return roleMatch;
        }) ?? profiles.find((p) => p.email.includes('teacher'));
      return teacherProfile?.id ?? profile.id;
    }
    return profile.id;
  }, [profile, portalPersona, assignedRoleNames, devRole, profiles, assignments, roles]);

  const allowedBranchIds = useMemo(() => {
    if (isAdmin) return branches.map((b) => b.id);
    const tenantScoped = myAssignments.some((a) => {
      const role = roles.find((r) => r.id === a.role_id);
      return role?.scope_level === 'TENANT';
    });
    if (tenantScoped) return branches.map((b) => b.id);
    const ids = new Set<string>();
    myAssignments.forEach((a) => {
      if (a.branch_id) ids.add(a.branch_id);
    });
    return Array.from(ids);
  }, [isAdmin, myAssignments, roles, branches]);

  const scopedBranches = useMemo(
    () => branches.filter((b) => allowedBranchIds.includes(b.id)),
    [branches, allowedBranchIds]
  );

  const permissions = useMemo<ModuleKey[]>(() => {
    if (profile?.is_platform_admin && !devRole) return ALL_MODULES;
    if (devRole) {
      const perms = devRole.permissions ?? [];
      return ALL_MODULES.filter((m) =>
        perms.some((p) => p === m || p === `${m}:view` || p.startsWith(`${m}:`))
      );
    }
    if (isAdmin) return ALL_MODULES;
    const set = new Set<ModuleKey>();
    myAssignments.forEach((a) => {
      const role = roles.find((r) => r.id === a.role_id);
      role?.permissions?.forEach((p) => {
        const modKey = (p.includes(':') ? p.split(':')[0] : p) as ModuleKey;
        if (ALL_MODULES.includes(modKey)) {
          set.add(modKey);
        }
      });
    });
    return ALL_MODULES.filter((m) => set.has(m));
  }, [profile?.is_platform_admin, devRole, isAdmin, myAssignments, roles]);

  useEffect(() => {
    if (currentBranchId === ALL_BRANCHES) {
      if (allowedBranchIds.length === 0) return;
      if (!isAdmin && scopedBranches.length > 0) {
        setCurrentBranchId(scopedBranches[0].id);
      }
      return;
    }
    if (!allowedBranchIds.includes(currentBranchId)) {
      setCurrentBranchId(isAdmin ? ALL_BRANCHES : scopedBranches[0]?.id ?? ALL_BRANCHES);
    }
  }, [allowedBranchIds, currentBranchId, isAdmin, scopedBranches]);

  const can = useCallback((module: ModuleKey) => permissions.includes(module), [permissions]);

  const canAction = useCallback(
    (module: ModuleKey, action: PermissionAction) => {
      if (profile?.is_platform_admin && !devRole) return true;
      if (isAdmin && !devRole) return true;
      const targetToken = `${module}:${action}`;
      if (devRole) {
        const perms = devRole.permissions ?? [];
        if (perms.includes(targetToken) || perms.includes(`${module}:*`) || perms.includes('*')) return true;
        if (perms.includes(module) && !perms.some((p) => p.startsWith(`${module}:`))) return true;
        return false;
      }
      return myAssignments.some((a) => {
        const role = roles.find((r) => r.id === a.role_id);
        if (!role) return false;
        const perms = role.permissions ?? [];
        if (perms.includes(targetToken) || perms.includes(`${module}:*`) || perms.includes('*')) return true;
        if (perms.includes(module) && !perms.some((p) => p.startsWith(`${module}:`))) return true;
        return false;
      });
    },
    [profile?.is_platform_admin, isAdmin, devRole, myAssignments, roles]
  );
  const canWallet = useCallback(
    (permission: WalletPermission) =>
      hasWalletPermission(
        {
          isPlatformAdmin,
          isAdmin,
          can,
          hasOwnWallet: Boolean(guardian),
        },
        permission
      ),
    [isPlatformAdmin, isAdmin, can, guardian]
  );
  const canPar = useCallback(
    (permission: GuardianPermission) =>
      hasParPermission(
        {
          isPlatformAdmin,
          isAdmin,
          can,
          hasOwnProfile: Boolean(guardian) || portalPersona === 'PARENT',
        },
        permission
      ),
    [isPlatformAdmin, isAdmin, can, guardian, portalPersona]
  );
  const canTeacherPortal = useCallback(
    () => isPlatformAdmin || isAdmin || portalPersona === 'TEACHER',
    [isPlatformAdmin, isAdmin, portalPersona]
  );
  const canStudentPortal = useCallback(
    () => isPlatformAdmin || isAdmin || Boolean(student) || portalPersona === 'STUDENT',
    [isPlatformAdmin, isAdmin, student, portalPersona]
  );
  const canManageTenantModule = useCallback(
    (module: ModuleKey) =>
      isAdmin ||
      myAssignments.some((assignment) => {
        const role = roles.find((item) => item.id === assignment.role_id);
        return (
          assignment.branch_id === null &&
          role?.scope_level === 'TENANT' &&
          role.permissions.includes(module)
        );
      }),
    [isAdmin, myAssignments, roles]
  );

  const branchName = useCallback(
    (id: string | null | undefined) => {
      if (!id) return 'All branches';
      return branches.find((b) => b.id === id)?.name ?? 'Unknown branch';
    },
    [branches]
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      tenant,
      branches,
      roles,
      assignments,
      profiles,
      schools,
      guardian,
      student: resolvedStudent,
      activeTeacherId,
      portalPersona,
      homeTenantId: profile?.tenant_id ?? null,
      isPlatformAdmin,
      switchSchool,
      loading,
      currentBranchId,
      setCurrentBranchId,
      allowedBranchIds,
      scopedBranches,
      permissions,
      can,
      canAction,
      canWallet,
      canPar,
      canTeacherPortal,
      canStudentPortal,
      canManageTenantModule,
      isAdmin,
      branchName,
      refresh,
    }),
    [
      tenant,
      branches,
      roles,
      assignments,
      profiles,
      schools,
      guardian,
      resolvedStudent,
      activeTeacherId,
      portalPersona,
      profile?.tenant_id,
      isPlatformAdmin,
      switchSchool,
      loading,
      currentBranchId,
      allowedBranchIds,
      scopedBranches,
      permissions,
      can,
      canAction,
      canWallet,
      canPar,
      canTeacherPortal,
      canStudentPortal,
      canManageTenantModule,
      isAdmin,
      branchName,
      refresh,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}

export function useOptionalWorkspace(): WorkspaceContextValue | undefined {
  return useContext(WorkspaceContext);
}

/** Returns true when a record belongs to the active branch scope. */
export function inScope(branchId: string | null | undefined, currentBranchId: string): boolean {
  if (currentBranchId === ALL_BRANCHES) return true;
  return branchId === currentBranchId;
}