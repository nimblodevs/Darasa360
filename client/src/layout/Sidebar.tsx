import { useMemo, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  BedDouble,
  BellRing,
  BookCheck,
  BookMarked,
  BookOpen,
  Building2,
  Bus,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Compass,
  DoorOpen,
  FileSpreadsheet,
  GraduationCap,
  History,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  Link2,
  Mail,
  MapPin,
  Megaphone,
  MessageSquareText,
  PackageCheck,
  Plus,
  Receipt,
  Scale,
  School,
  ScrollText,
  Send,
  Settings,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Truck,
  Trophy,
  User,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { hasParPermission } from '@/lib/par-permissions';
import { cn } from '@/lib/utils';
import { hasWalletPermission } from '@/lib/wallet-permissions';
import { useUiStore } from '@/stores/useUiStore';
import type { GuardianPermission, ModuleKey, WalletPermission } from '@/types/types';

interface SidebarSubItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  match?: (pathname: string) => boolean;
}

interface NavItem {
  label: string;
  to: string;
  module?: ModuleKey;
  anyModule?: ModuleKey[];
  walletPermission?: WalletPermission;
  parPermission?: GuardianPermission;
  portalRule?: 'TEACHER_PORTAL' | 'STUDENT_PORTAL';
  icon: typeof LayoutDashboard;
  platformOnly?: boolean;
  exact?: boolean;
  managerOnly?: boolean;
  teacherReport?: boolean;
  match?: (pathname: string) => boolean;
  children?: SidebarSubItem[];
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ label: 'Dashboard', to: '/', module: 'dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Organisation',
    items: [
      {
        label: 'School Directory',
        to: '/schools',
        module: 'organization',
        icon: Landmark,
        platformOnly: true,
      },
      { label: 'School Profile', to: '/school-profile', module: 'organization', icon: School },
      { label: 'Branches & Tenant', to: '/organization', module: 'organization', icon: Building2 },
      {
        label: 'Onboard School',
        to: '/onboard',
        module: 'organization',
        icon: School,
        platformOnly: true,
      },
      {
        label: 'School Approvals',
        to: '/admin/school-approvals',
        module: 'organization',
        icon: ShieldCheck,
        platformOnly: true,
      },
      {
        label: 'Registration Invites',
        to: '/admin/registration-invites',
        module: 'organization',
        icon: Mail,
        platformOnly: true,
      },
      {
        label: 'Demo Requests',
        to: '/admin/demo-requests',
        module: 'organization',
        icon: ClipboardCheck,
        platformOnly: true,
      },
      { label: 'Users', to: '/users', module: 'users', icon: Users },
      { label: 'Roles & Permissions', to: '/roles', module: 'roles', icon: ShieldCheck, exact: true },
      { label: 'Permission Matrix', to: '/roles/permissions', module: 'roles', icon: KeyRound },
    ],
  },
  {
    label: 'Academics',
    items: [
      { label: 'Curricula', to: '/curricula', module: 'curricula', icon: BookOpen },
      { label: 'Grade Levels', to: '/grade-levels', module: 'grade_levels', icon: GraduationCap },
      { label: 'Academic Calendar', to: '/calendar', module: 'calendar', icon: CalendarDays, exact: true },
      { label: 'Schedule & Events', to: '/calendar/events', module: 'calendar', icon: CalendarRange },
      { label: 'Classrooms', to: '/classrooms', module: 'classrooms', icon: DoorOpen },
    ],
  },
  {
    label: 'Students',
    items: [
      { label: 'Student Records', to: '/students', module: 'students', icon: Users },
      { label: 'Parents & Guardians', to: '/admin/parents', parPermission: 'PAR_READ_ALL', icon: Users },
      { label: 'Enrollments', to: '/enrollments', module: 'enrollments', icon: ClipboardList },
    ],
  },
  {
    label: 'Student life',
    items: [
      {
        label: 'Activities',
        to: '/activities',
        module: 'cocurricular',
        icon: Trophy,
        exact: true,
      },
      {
        label: 'Members & Terms',
        to: '/activities/members',
        module: 'cocurricular',
        icon: Users,
        match: (pathname) =>
          pathname === '/activities/members' || /^\/activities\/[^/]+\/members$/.test(pathname),
      },
      {
        label: 'Sessions & Attendance',
        to: '/activities/sessions',
        module: 'cocurricular',
        icon: CalendarCheck,
        match: (pathname) =>
          pathname === '/activities/sessions' || /^\/activities\/[^/]+\/sessions$/.test(pathname),
      },
      {
        label: 'Trips & Events',
        to: '/activities/events',
        module: 'cocurricular',
        icon: Compass,
        match: (pathname) =>
          pathname === '/activities/events' || /^\/activities\/[^/]+\/events$/.test(pathname),
      },
    ],
  },
  {
    label: 'Finance',
    items: [
      {
        label: 'Fee Plans',
        to: '/finance/fees',
        anyModule: ['finance', 'invoices'],
        icon: FileSpreadsheet,
      },
      {
        label: 'Setup Fee Plan',
        to: '/finance/fees/setup',
        anyModule: ['finance', 'invoices'],
        icon: Plus,
      },
      {
        label: 'Student Balances',
        to: '/finance/fees/balances',
        anyModule: ['finance', 'invoices'],
        icon: Users,
      },
      {
        label: 'Class Links',
        to: '/finance/fees/links',
        anyModule: ['finance', 'invoices'],
        icon: Link2,
      },
      { label: 'Invoices', to: '/invoices', module: 'invoices', icon: Receipt },
      { label: 'Fee Payments', to: '/finance/payments', module: 'finance', icon: Wallet },
      { label: 'Expenses & Budgets', to: '/finance/expenses', module: 'finance', icon: Receipt },
      { label: 'Student Wallets', to: '/admin/wallets', walletPermission: 'WALLET_READ_ALL', icon: Wallet },
      {
        label: 'Wallet Reconcile',
        to: '/admin/wallets/reconcile',
        walletPermission: 'WALLET_RECONCILE',
        platformOnly: true,
        icon: ShieldCheck,
      },
      { label: 'General Ledger', to: '/finance/ledger', module: 'finance', icon: BookOpen },
      { label: 'Chart of Accounts', to: '/finance/accounts', module: 'finance', icon: Scale },
      { label: 'Finance Setup', to: '/finance/setup', module: 'finance', icon: Settings },
    ],
  },
  {
    label: 'Teacher Portal',
    items: [
      { label: 'Teacher Overview', to: '/teacher', portalRule: 'TEACHER_PORTAL', icon: LayoutDashboard, exact: true },
      { label: 'My Classes', to: '/teacher/classes', portalRule: 'TEACHER_PORTAL', icon: BookOpen },
      { label: 'Attendance Register', to: '/teacher/attendance', portalRule: 'TEACHER_PORTAL', icon: ClipboardCheck },
      { label: 'Grading', to: '/teacher/gradebook', portalRule: 'TEACHER_PORTAL', icon: GraduationCap },
      { label: 'Assignments', to: '/teacher/assignments', portalRule: 'TEACHER_PORTAL', icon: BookCheck },
      { label: 'Report Remarks', to: '/teacher/remarks', portalRule: 'TEACHER_PORTAL', icon: FileSpreadsheet },
      { label: 'Planning & Schemes', to: '/teacher/planning', portalRule: 'TEACHER_PORTAL', icon: BookOpen },
      { label: 'Timetable', to: '/teacher/timetable', portalRule: 'TEACHER_PORTAL', icon: CalendarClock },
      { label: 'Notices & Pastoral', to: '/teacher/notices', portalRule: 'TEACHER_PORTAL', icon: Megaphone },
      { label: 'Class Reports', to: '/teacher/reports', portalRule: 'TEACHER_PORTAL', icon: BarChart3 },
      { label: 'Profile & Leave', to: '/teacher/me', portalRule: 'TEACHER_PORTAL', icon: User },
    ],
  },
  {
    label: 'Guardian Portal',
    items: [
      { label: 'My Profile', to: '/profile', parPermission: 'PAR_READ_OWN', icon: User, exact: true },
      { label: 'My Children', to: '/profile/children', parPermission: 'PAR_READ_OWN', icon: Users },
      { label: 'Notices & Gate', to: '/profile/notices', parPermission: 'PAR_READ_OWN', icon: BellRing },
      { label: 'My Wallet', to: '/wallet', walletPermission: 'WALLET_READ_OWN', icon: Wallet, exact: true },
      {
        label: 'Transactions',
        to: '/wallet/transactions',
        walletPermission: 'WALLET_READ_OWN',
        icon: Receipt,
      },
    ],
  },
  {
    label: 'Student Portal',
    items: [
      { label: 'Student Home', to: '/student', portalRule: 'STUDENT_PORTAL', icon: LayoutDashboard, exact: true },
      { label: 'My Timetable', to: '/student/timetable', portalRule: 'STUDENT_PORTAL', icon: CalendarDays },
      { label: 'Grades & Attendance', to: '/student/academics', portalRule: 'STUDENT_PORTAL', icon: GraduationCap },
      { label: 'Assignments', to: '/student/assignments', portalRule: 'STUDENT_PORTAL', icon: BookCheck },
      { label: 'Campus Life', to: '/student/campus', portalRule: 'STUDENT_PORTAL', icon: Compass },
    ],
  },
  {
    label: 'Boarding',
    items: [
      { label: 'Boarding Setup', to: '/boarding', module: 'boarding', icon: Settings, exact: true },
      { label: 'Hostels', to: '/boarding/hostels', module: 'boarding', icon: Building2 },
      { label: 'Rooms & Beds', to: '/boarding/rooms', module: 'boarding', icon: DoorOpen },
      { label: 'Student Profiles', to: '/boarding/profiles', module: 'boarding', icon: Users },
      { label: 'Bed Allocations', to: '/boarding/allocations', module: 'boarding', icon: BedDouble },
      { label: 'Hostel Staff', to: '/boarding/staff', module: 'boarding', icon: UserCheck },
    ],
  },
  {
    label: 'Transport',
    items: [
      { label: 'Live Trips & Boarding', to: '/transport/trips', module: 'transport', icon: Bus },
      { label: 'Student Enrolments', to: '/transport/enrolments', module: 'transport', icon: Users },
      { label: 'Routes & Stops', to: '/transport/routes', module: 'transport', icon: MapPin },
      { label: 'School Fleet', to: '/transport/vehicles', module: 'transport', icon: Truck },
      { label: 'Transport Reports', to: '/reports/transport', module: 'transport', icon: BarChart3 },
      { label: 'Transport Settings', to: '/transport/settings', module: 'transport', icon: Settings, exact: true },
    ],
  },
  {
    label: 'Visitors',
    items: [
      { label: 'Gate Log', to: '/visitors', module: 'visitors', icon: ClipboardList, exact: true },
      { label: 'Expected Visits', to: '/visitors/expected', module: 'visitors', icon: CalendarClock },
      { label: 'Student Passouts', to: '/visitors/passouts', module: 'visitors', icon: DoorOpen },
      { label: 'Watchlist', to: '/visitors/security', module: 'visitors', icon: ShieldAlert },
      { label: 'Gate Reports', to: '/visitors/reports', module: 'visitors', icon: BarChart3 },
      { label: 'Gate Settings', to: '/visitors/settings', module: 'visitors', icon: Settings },
    ],
  },
  {
    label: 'Library',
    items: [
      { label: 'Book Catalog', to: '/library', module: 'library', icon: BookOpen },
      { label: 'Circulation & Loans', to: '/library/loans', module: 'library', icon: BookMarked },
      { label: 'Issue Book', to: '/library/issue', module: 'library', icon: UserCheck, managerOnly: true },
      { label: 'Categories & Shelves', to: '/library/categories', module: 'library', icon: Layers, managerOnly: true },
      { label: 'Members & Clearance', to: '/library/members', module: 'library', icon: Users, managerOnly: true },
      { label: 'Reservations & Fines', to: '/library/reservations', module: 'library', icon: Receipt, managerOnly: true },
      { label: 'Stocktake & Weeding', to: '/library/stocktake', module: 'library', icon: ClipboardCheck, managerOnly: true },
      { label: 'Class Sets', to: '/library/class-sets', module: 'library', icon: PackageCheck, managerOnly: true },
      { label: 'Library Reports', to: '/library/reports', module: 'library', icon: BarChart3, managerOnly: true, teacherReport: true },
      { label: 'Library Setup', to: '/library/setup', module: 'library', icon: Settings, managerOnly: true },
    ],
  },
  {
    label: 'Communications',
    items: [
      {
        label: 'Bulk SMS',
        to: '/communications/sms',
        anyModule: ['communications', 'organization', 'students', 'invoices', 'finance'],
        icon: MessageSquareText,
        match: (pathname) => pathname.startsWith('/communications/sms'),
        children: [
          { label: 'Compose & Send', to: '/communications/sms', icon: Send, exact: true },
          { label: 'Campaign History', to: '/communications/sms/history', icon: History },
          { label: 'Sender ID & Groups', to: '/communications/sms/settings', icon: Settings2 },
        ],
      },
      {
        label: 'SMS Messages',
        to: '/communications/messages',
        anyModule: ['communications', 'organization', 'students', 'invoices', 'finance'],
        icon: Smartphone,
      },
    ],
  },
  {
    label: 'System',
    items: [{ label: 'Audit Logs', to: '/audit-logs', module: 'audit', icon: ScrollText }],
  },
];

function BrandMark({ compact = false }: { compact?: boolean }) {
  const { tenant } = useWorkspace();
  return (
    <div className={cn('flex items-center gap-3', compact && 'justify-center')}>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-mint/15 text-sm font-bold text-mint-strong ring-1 ring-white/15">
        D
      </div>
      {!compact ? (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight text-white">
            {tenant?.name ?? 'Darasa360°'}
          </p>
          <p className="mt-0.5 truncate text-[11px] font-medium text-mint-strong/75">
            School Platform
          </p>
        </div>
      ) : null}
    </div>
  );
}

function matchesItemPath(item: { to: string; exact?: boolean; match?: (p: string) => boolean }, pathname: string): boolean {
  if (item.match) return item.match(pathname);
  if (item.to === '/' || item.exact) return pathname === item.to;
  if (item.to === '/library') {
    return (
      pathname === '/library' ||
      pathname === '/library/new' ||
      pathname.startsWith('/library/books/') ||
      /^\/library\/[^/]+\/edit$/.test(pathname)
    );
  }
  if (item.to === '/admin/wallets') {
    return (
      pathname === '/admin/wallets' ||
      (pathname.startsWith('/admin/wallets/') && !pathname.startsWith('/admin/wallets/reconcile'))
    );
  }
  return pathname.startsWith(item.to);
}

function NavList({
  onNavigate,
  collapsed = false,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const {
    can,
    canAction,
    canWallet,
    canPar,
    canTeacherPortal,
    canStudentPortal,
    canManageTenantModule,
    guardian,
    student,
    portalPersona,
    isAdmin,
    isPlatformAdmin,
    tenant,
  } = useWorkspace();
  const location = useLocation();
  const boardingEnabled = tenant?.settings?.boardingEnabled === true;
  const transportEnabled = tenant?.settings?.transportEnabled !== false;
  const visitorsEnabled = tenant?.settings?.visitorsEnabled !== false;
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({
    'Bulk SMS': true,
  });
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const canManageLibrary = Boolean(
    isAdmin ||
      isPlatformAdmin ||
      canAction?.('library', 'add') ||
      canAction?.('library', 'edit') ||
      canManageTenantModule?.('library')
  );
  const isTeacherScoped = portalPersona === 'TEACHER' && !isAdmin && !isPlatformAdmin;

  const groups = useMemo(
    () =>
      NAV_GROUPS.map((group) => {
        return {
          ...group,
          items: group.items.filter((item) => {
            if (isTeacherScoped) {
              const allowedForTeacher =
                item.to === '/' ||
                item.portalRule === 'TEACHER_PORTAL' ||
                (item.module === 'library' && (!item.managerOnly || Boolean(item.teacherReport)));
              if (!allowedForTeacher) return false;
            }
            if (item.platformOnly && !isPlatformAdmin) return false;
            if (item.walletPermission) {
              const allowed = canWallet
                ? canWallet(item.walletPermission)
                : hasWalletPermission(
                    {
                      isPlatformAdmin: Boolean(isPlatformAdmin),
                      isAdmin: Boolean(isAdmin),
                      can,
                      hasOwnWallet: Boolean(guardian),
                    },
                    item.walletPermission
                  );
              if (!allowed) return false;
            }
            if (item.parPermission) {
              const allowed = canPar
                ? canPar(item.parPermission)
                : hasParPermission(
                    {
                      isPlatformAdmin: Boolean(isPlatformAdmin),
                      isAdmin: Boolean(isAdmin),
                      can,
                      hasOwnProfile: Boolean(guardian),
                    },
                    item.parPermission
                  );
              if (!allowed) return false;
            }
            if (item.portalRule === 'TEACHER_PORTAL') {
              const allowed =
                typeof canTeacherPortal === 'function'
                  ? canTeacherPortal()
                  : Boolean(isAdmin || isPlatformAdmin);
              if (!allowed) return false;
            }
            if (item.portalRule === 'STUDENT_PORTAL') {
              const allowed =
                typeof canStudentPortal === 'function'
                  ? canStudentPortal()
                  : Boolean(student || isAdmin || isPlatformAdmin);
              if (!allowed) return false;
            }
            if (item.anyModule && !item.anyModule.some((mod) => can(mod))) {
              return false;
            }
            if (item.module) {
              if (!can(item.module)) return false;
              if (
                item.module === 'boarding' &&
                !boardingEnabled &&
                !(typeof canManageTenantModule === 'function' ? canManageTenantModule('boarding') : isAdmin)
              ) {
                return false;
              }
              if (
                item.module === 'transport' &&
                !transportEnabled &&
                !(typeof canManageTenantModule === 'function' ? canManageTenantModule('transport') : isAdmin)
              ) {
                return false;
              }
              if (
                item.module === 'visitors' &&
                !visitorsEnabled &&
                !(typeof canManageTenantModule === 'function' ? canManageTenantModule('visitors') : isAdmin)
              ) {
                return false;
              }
              if (
                item.module === 'library' &&
                item.managerOnly &&
                !canManageLibrary &&
                !(item.teacherReport && isTeacherScoped)
              ) {
                return false;
              }
            }
            return true;
          }),
        };
      }).filter((group) => group.items.length > 0),
    [
      boardingEnabled,
      transportEnabled,
      visitorsEnabled,
      can,
      canWallet,
      canPar,
      canTeacherPortal,
      canStudentPortal,
      canManageTenantModule,
      canManageLibrary,
      guardian,
      student,
      isTeacherScoped,
      isAdmin,
      isPlatformAdmin,
    ]
  );

  return (
    <nav aria-label="Primary navigation" className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {groups.map((group) => {
        const hasActiveItem = group.items.some((item) => matchesItemPath(item, location.pathname));
        const isGroupOpen = isPlatformAdmin ? (openGroups[group.label] ?? hasActiveItem) : true;

        return (
          <div key={group.label}>
            {!collapsed ? (
              isPlatformAdmin ? (
                <button
                  type="button"
                  aria-expanded={isGroupOpen}
                  onClick={() =>
                    setOpenGroups((prev) => ({
                      ...prev,
                      [group.label]: !isGroupOpen,
                    }))
                  }
                  className="mb-1.5 flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-mint-strong/80 transition-colors hover:bg-white/8 hover:text-white"
                >
                  <span className="truncate">{group.label}</span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 text-mint-strong/70 transition-transform duration-150',
                      !isGroupOpen && '-rotate-90'
                    )}
                  />
                </button>
              ) : (
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-mint-strong/60">
                  {group.label}
                </p>
              )
            ) : null}

            {isGroupOpen || collapsed ? (
              <ul className="space-y-0.5">
                {group.items.map((item) => {
              const active = matchesItemPath(item, location.pathname);
              const Icon = item.icon;

              if (item.children && item.children.length > 0 && !collapsed) {
                const isOpen = openMenus[item.label] ?? true;
                const submenuId = `submenu-${item.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
                return (
                  <li key={item.to}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={submenuId}
                      onClick={() =>
                        setOpenMenus((prev) => ({ ...prev, [item.label]: !isOpen }))
                      }
                      className={cn(
                        'group flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm transition-colors',
                        active
                          ? 'bg-white/12 font-medium text-white'
                          : 'text-white/75 hover:bg-white/8 hover:text-white'
                      )}
                    >
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0 transition-colors',
                          active ? 'text-mint-strong' : 'text-white/60 group-hover:text-white'
                        )}
                        strokeWidth={1.75}
                      />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      <ChevronDown
                        className={cn(
                          'h-3.5 w-3.5 shrink-0 text-white/60 transition-transform duration-150',
                          !isOpen && '-rotate-90'
                        )}
                      />
                    </button>
                    {isOpen ? (
                      <ul
                        id={submenuId}
                        aria-label={`${item.label} menu`}
                        className="mt-1 ml-4 space-y-0.5 border-l border-white/15 pl-2.5"
                      >
                        {item.children.map((sub) => {
                          const subActive = matchesItemPath(sub, location.pathname);
                          const SubIcon = sub.icon;
                          return (
                            <li key={sub.to}>
                              <NavLink
                                to={sub.to}
                                onClick={onNavigate}
                                className={cn(
                                  'group flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-xs transition-colors',
                                  subActive
                                    ? 'bg-white/12 font-medium text-white'
                                    : 'text-white/70 hover:bg-white/8 hover:text-white'
                                )}
                              >
                                <SubIcon
                                  className={cn(
                                    'h-3.5 w-3.5 shrink-0 transition-colors',
                                    subActive
                                      ? 'text-mint-strong'
                                      : 'text-white/55 group-hover:text-white'
                                  )}
                                  strokeWidth={1.75}
                                />
                                <span className="min-w-0 flex-1 truncate">{sub.label}</span>
                              </NavLink>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </li>
                );
              }

              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      'group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm transition-colors',
                      collapsed && 'justify-center px-0',
                      active
                        ? 'bg-white/12 font-medium text-white'
                        : 'text-white/70 hover:bg-white/8 hover:text-white'
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0 transition-colors',
                        active ? 'text-mint-strong' : 'text-white/60 group-hover:text-white'
                      )}
                      strokeWidth={1.75}
                    />
                    {!collapsed ? <span className="min-w-0 flex-1 truncate">{item.label}</span> : null}
                  </NavLink>
                </li>
              );
            })}
          </ul>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}

export function Sidebar() {
  const { sidebarCollapsed, mobileNavOpen, setMobileNavOpen } = useUiStore();
  const { currentBranchId, branchName } = useWorkspace();

  return (
    <>
      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:flex print:hidden',
          sidebarCollapsed ? 'w-[70px]' : 'w-64'
        )}
      >
        <div
          className={cn(
            'flex h-16 items-center border-b border-sidebar-border px-4',
            sidebarCollapsed && 'justify-center px-2'
          )}
        >
          <Link to="/" className="min-w-0">
            <BrandMark compact={sidebarCollapsed} />
          </Link>
        </div>
        <NavList collapsed={sidebarCollapsed} />
        {!sidebarCollapsed ? (
          <div className="m-3 rounded-lg border border-white/15 bg-white/8 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-mint-strong/80">
              <span className="h-1.5 w-1.5 rounded-full bg-mint-strong" />
              Active scope
            </p>
            <p className="mt-1 truncate text-xs font-medium text-white">
              {branchName(currentBranchId)}
            </p>
          </div>
        ) : null}
      </aside>

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="flex w-72 flex-col bg-sidebar p-0 text-white">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <div className="flex h-16 items-center border-b border-sidebar-border px-4">
            <Link to="/" onClick={() => setMobileNavOpen(false)} className="min-w-0">
              <BrandMark />
            </Link>
          </div>
          <NavList onNavigate={() => setMobileNavOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}
