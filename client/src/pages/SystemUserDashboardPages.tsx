import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  ChartColumnBig,
  ClipboardCheck,
  GraduationCap,
  Minus,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/contexts/AuthContext';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  fetchAcademicTerms,
  fetchAcademicYears,
  fetchActivities,
  fetchClassrooms,
  fetchEnrollments,
  fetchFeePayments,
  fetchInvoices,
  fetchMyChildren,
  fetchMyWalletOverview,
  fetchStudents,
} from '@/lib/api';
import { listDemoRequests } from '@/lib/demo-requests';
import {
  formatCurrency,
  formatDate,
  formatNumber,
  outstanding,
} from '@/lib/format';
import { isPendingApprovalStatus, listSchoolApprovals } from '@/lib/school-approvals';
import type {
  AcademicTerm,
  AcademicYear,
  Activity,
  Classroom,
  Enrollment,
  FeePayment,
  GuardianChildTile,
  Invoice,
  ModuleKey,
  Student,
} from '@/types/types';

export type SystemUserRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'BRANCH_ADMIN'
  | 'MANAGER'
  | 'TEACHER'
  | 'STAFF'
  | 'BURSAR'
  | 'PARENT'
  | 'STUDENT';

interface QuickActionConfig {
  label: string;
  to: string;
  description: string;
  module?: ModuleKey;
  platformOnly?: boolean;
}

interface DashboardMetricTrend {
  direction?: 'up' | 'down' | 'neutral';
  tone?: 'positive' | 'negative' | 'neutral';
  label: string;
}

export interface DashboardMetricItem {
  label: string;
  value: string;
  detail: string;
  trend?: DashboardMetricTrend;
}

interface RoleDashboardConfig {
  label: string;
  title: string;
  subtitle: string;
  badge: string;
  metrics: DashboardMetricItem[];
  quickActions: QuickActionConfig[];
  focus: string[];
  schedule: string[];
}

const dashboardConfig: Record<SystemUserRole, RoleDashboardConfig> = {
  SUPER_ADMIN: {
    label: 'Platform dashboard',
    title: 'School operations at a glance',
    subtitle:
      'Monitor schools, onboarding health, and platform-wide administration from one place.',
    badge: 'Super admin',
    metrics: [
      { label: 'Active schools', value: '0', detail: 'Across the platform' },
      { label: 'Open onboarding', value: '0', detail: 'Needs review' },
      { label: 'Demo requests', value: '0', detail: 'Awaiting follow-up' },
      { label: 'Active branches', value: '0', detail: 'Operational campuses' },
    ],
    quickActions: [
      {
        label: 'School directory',
        to: '/schools',
        description: 'Review all tenant schools',
        module: 'organization',
        platformOnly: true,
      },
      {
        label: 'School approvals',
        to: '/admin/school-approvals',
        description: 'Review onboarding submissions and compliance docs',
        module: 'organization',
        platformOnly: true,
      },
      {
        label: 'Demo requests',
        to: '/admin/demo-requests',
        description: 'Manage live walkthrough requests',
        module: 'organization',
        platformOnly: true,
      },
      {
        label: 'Audit logs',
        to: '/audit-logs',
        description: 'Track admin activity',
        module: 'audit',
      },
      {
        label: 'School profile',
        to: '/school-profile',
        description: 'Inspect selected-school context',
        module: 'organization',
      },
    ],
    focus: [
      'Review onboarding completion and compliance certificates for new schools.',
      'Follow up on pending demo requests and platform access approvals.',
      'Audit the latest school profile, wallet, and branch updates.',
    ],
    schedule: [
      'Platform health and school directory check at 09:00',
      'School onboarding compliance review at 11:30',
      'Demo pipeline and support prioritization at 15:00',
    ],
  },
  ADMIN: {
    label: 'School dashboard',
    title: 'School leadership overview',
    subtitle:
      'Stay on top of enrollment, staffing, fee collection, and the next required actions.',
    badge: 'School admin',
    metrics: [
      { label: 'Students on roll', value: '0', detail: 'Across active records' },
      { label: 'Staff accounts', value: '0', detail: 'Active in school' },
      { label: 'Pending fees', value: 'KES 0', detail: 'Open invoices' },
      { label: 'Active placements', value: '0', detail: 'Placed in classes' },
    ],
    quickActions: [
      {
        label: 'School profile',
        to: '/school-profile',
        description: 'Update school settings and compliance records',
        module: 'organization',
      },
      {
        label: 'User directory',
        to: '/users',
        description: 'Manage staff, roles, and branch access',
        module: 'users',
      },
      {
        label: 'Permission matrix',
        to: '/roles/permissions',
        description: 'Configure granular CRUD access per role',
        module: 'roles',
      },
      {
        label: 'Student records',
        to: '/students',
        description: 'Review learner records and guardians',
        module: 'students',
      },
      {
        label: 'Invoices & billing',
        to: '/invoices',
        description: 'Review balances and fee settlements',
        module: 'invoices',
      },
    ],
    focus: [
      'Clear unplaced applicants and confirm term class enrollments.',
      'Verify role assignments and branch-level staff coverage.',
      'Monitor overdue fee balances and school profile completeness.',
    ],
    schedule: [
      'Admissions and enrollment review at 09:30',
      'Fee settlement and staff allocation check at 12:00',
      'School leadership briefing at 16:00',
    ],
  },
  BRANCH_ADMIN: {
    label: 'Branch dashboard',
    title: 'Branch operations summary',
    subtitle:
      'Keep your campus running smoothly with a quick view of capacity, learners, and fee status.',
    badge: 'Branch admin',
    metrics: [
      { label: 'Students', value: '0', detail: 'In this branch' },
      { label: 'Classrooms', value: '0', detail: 'Seat utilization' },
      { label: 'Pending fees', value: 'KES 0', detail: 'Open invoices' },
      { label: 'Branches', value: '0', detail: 'Scoped campuses' },
    ],
    quickActions: [
      {
        label: 'Branches & tenant',
        to: '/organization',
        description: 'Review school and branch details',
        module: 'organization',
      },
      {
        label: 'Student records',
        to: '/students',
        description: 'Check learner records in branch',
        module: 'students',
      },
      {
        label: 'Classrooms',
        to: '/classrooms',
        description: 'Monitor room capacity and seating',
        module: 'classrooms',
      },
      {
        label: 'Enrollments',
        to: '/enrollments',
        description: 'Manage student class placements',
        module: 'enrollments',
      },
    ],
    focus: [
      'Monitor classroom seat capacity and placement gaps for this branch.',
      'Follow up on branch student records and guardian contacts.',
      'Resolve branch-level billing and operational items before close of day.',
    ],
    schedule: [
      'Morning campus enrollment check at 08:00',
      'Classroom and activity check at 12:30',
      'Branch task closeout at 15:45',
    ],
  },
  MANAGER: {
    label: 'Operations dashboard',
    title: 'Operational priorities',
    subtitle:
      'Track the school operations that need attention most today and keep academic delivery on schedule.',
    badge: 'Manager',
    metrics: [
      { label: 'Classrooms', value: '0', detail: 'Configured rooms' },
      { label: 'Enrollments', value: '0', detail: 'Active placements' },
      { label: 'Activities', value: '0', detail: 'Co-curricular clubs' },
      { label: 'Staff accounts', value: '0', detail: 'Assigned support team' },
    ],
    quickActions: [
      {
        label: 'Academic calendar',
        to: '/calendar',
        description: 'Review academic years and active terms',
        module: 'calendar',
      },
      {
        label: 'Curricula',
        to: '/curricula',
        description: 'Inspect grading scales and subjects',
        module: 'curricula',
      },
      {
        label: 'Enrollments',
        to: '/enrollments',
        description: 'Coordinate learner class placements',
        module: 'enrollments',
      },
      {
        label: 'Classrooms',
        to: '/classrooms',
        description: 'Balance room assignments and capacity',
        module: 'classrooms',
      },
    ],
    focus: [
      'Resolve classroom capacity and term placement bottlenecks.',
      'Keep academic calendar terms and co-curricular schedules synchronized.',
      'Align departmental operations with upcoming term milestones.',
    ],
    schedule: [
      'Academic operations check at 09:15',
      'Class coverage and placement planning at 12:00',
      'End-of-day operational summary at 16:30',
    ],
  },
  TEACHER: {
    label: 'Teacher dashboard',
    title: 'Teaching and learning overview',
    subtitle:
      'Access your Teacher Portal, borrow library books, and review class or library reports from one place.',
    badge: 'Teacher',
    metrics: [
      { label: 'Classrooms', value: '0', detail: 'Active rooms' },
      { label: 'Students', value: '0', detail: 'Across active records' },
      { label: 'Enrollments', value: '0', detail: 'Placed learners' },
      { label: 'Activities', value: '0', detail: 'Active clubs & sports' },
    ],
    quickActions: [
      {
        label: 'Open Teacher Portal',
        to: '/teacher',
        description: 'View today’s lessons, rosters, and daily attendance',
      },
      {
        label: 'Grading & assessments',
        to: '/teacher/gradebook',
        description: 'Enter CAT, exam, and practical marks against grade boundaries',
      },
      {
        label: 'Class assignments',
        to: '/teacher/assignments',
        description: 'Publish homework tasks and review learner submissions',
      },
      {
        label: 'Weekly timetable',
        to: '/teacher/timetable',
        description: 'Inspect your full weekly teaching schedule and venues',
      },
      {
        label: 'Notices & pastoral log',
        to: '/teacher/notices',
        description: 'Publish class notices and record student pastoral remarks',
      },
      {
        label: 'Class & academic reports',
        to: '/teacher/reports',
        description: 'Review class attendance rates, exam scores, and pastoral logs',
      },
      {
        label: 'Borrow a library book',
        to: '/library',
        description: 'Browse available catalog titles and borrow books',
        module: 'library',
      },
      {
        label: 'Library reports',
        to: '/library/reports',
        description: 'View collection holdings, popular titles, and overdue summaries',
        module: 'library',
      },
    ],
    focus: [
      'Prepare upcoming lessons, attendance registers, and term assessments.',
      'Publish timely class notices and log pastoral commendations or remarks.',
      'Review class performance and library resource availability for your streams.',
    ],
    schedule: [
      'Lesson and roster review at 07:30',
      'Classroom attendance and assessment check at 11:00',
      'Reports review and notices follow-up at 15:30',
    ],
  },
  STAFF: {
    label: 'Staff dashboard',
    title: 'Department tasks',
    subtitle:
      'Track day-to-day operational work, student support records, and school schedules.',
    badge: 'Staff',
    metrics: [
      { label: 'Students', value: '0', detail: 'Active learners' },
      { label: 'Classrooms', value: '0', detail: 'Campus spaces' },
      { label: 'Activities', value: '0', detail: 'Scheduled clubs' },
      { label: 'Branches', value: '0', detail: 'Active locations' },
    ],
    quickActions: [
      {
        label: 'School profile',
        to: '/school-profile',
        description: 'View school details and documents',
        module: 'organization',
      },
      {
        label: 'Student records',
        to: '/students',
        description: 'Access learner support data',
        module: 'students',
      },
      {
        label: 'Co-curricular activities',
        to: '/activities',
        description: 'Check activity schedules and rosters',
        module: 'cocurricular',
      },
      {
        label: 'Boarding',
        to: '/boarding',
        description: 'View hostels and bed allocations',
        module: 'boarding',
      },
    ],
    focus: [
      'Coordinate assigned operational tasks in priority order.',
      'Support campus logistics, boarding, and student records.',
      'Keep schedules and records aligned with school-day needs.',
    ],
    schedule: [
      'Morning operations check at 08:45',
      'Departmental follow-up review at 13:00',
      'Operational wrap-up at 16:15',
    ],
  },
  BURSAR: {
    label: 'Finance dashboard',
    title: 'School finance overview',
    subtitle:
      'Monitor fee collection, payment flow, ledger activity, and the invoices requiring attention.',
    badge: 'Bursar',
    metrics: [
      { label: 'Fee collections', value: 'KES 0', detail: 'Recorded payments' },
      { label: 'Pending fee balance', value: 'KES 0', detail: 'Open invoices' },
      { label: 'Overdue balance', value: 'KES 0', detail: 'Past due accounts' },
      { label: 'Students', value: '0', detail: 'Enrolled learners' },
    ],
    quickActions: [
      {
        label: 'Invoices',
        to: '/invoices',
        description: 'Issue, track, and settle student invoices',
        module: 'invoices',
      },
      {
        label: 'Fee payments',
        to: '/finance/payments',
        description: 'Review and record incoming fee payments',
        module: 'finance',
      },
      {
        label: 'General ledger',
        to: '/finance/ledger',
        description: 'Inspect posted journal entries and balances',
        module: 'finance',
      },
      {
        label: 'Student wallets',
        to: '/admin/wallets',
        description: 'Manage parent wallet balances and credits',
      },
    ],
    focus: [
      'Follow up on overdue fee balances and unallocated payments.',
      'Reconcile parent wallet settlements and posted journal entries.',
      'Keep invoice billing synchronized with term enrollments.',
    ],
    schedule: [
      'Fee collection and receipt check at 09:00',
      'Overdue invoice follow-up at 11:30',
      'Daily ledger reconciliation at 15:00',
    ],
  },
  PARENT: {
    label: 'Family dashboard',
    title: 'My child and school overview',
    subtitle:
      'Track your child’s learner profile, fee wallet balance, and key school updates in one place.',
    badge: 'Parent',
    metrics: [
      { label: 'Children', value: '0', detail: 'Linked accounts' },
      { label: 'Wallet balance', value: 'KES 0', detail: 'Available funds' },
      { label: 'Open invoices', value: '0', detail: 'Across linked learners' },
      { label: 'Current term', value: '—', detail: 'Academic calendar' },
    ],
    quickActions: [
      {
        label: 'My children',
        to: '/profile/children',
        description: 'View live attendance, grades, homework, and profiles',
      },
      {
        label: 'Notices & gate passes',
        to: '/profile/notices',
        description: 'Read class announcements and gate pickup logs',
      },
      {
        label: 'My wallet',
        to: '/wallet',
        description: 'Check wallet balance and top-up history',
      },
      {
        label: 'Settle invoices',
        to: '/wallet/settle',
        description: 'Pay school fee invoices from your wallet',
      },
    ],
    focus: [
      'Review active enrollments and fee status for each linked child.',
      'Settle open school invoices before term due dates.',
      'Keep guardian contact and emergency details up to date.',
    ],
    schedule: [
      'Review school notices and term dates at 08:30',
      'Check learner progress and wallet balance at 18:00',
      'Confirm upcoming term requirements at 19:15',
    ],
  },
  STUDENT: {
    label: 'Student dashboard',
    title: 'My learning dashboard',
    subtitle:
      'See your co-curricular clubs, active term dates, and school updates in one place.',
    badge: 'Student',
    metrics: [
      { label: 'Classrooms', value: '0', detail: 'Available rooms' },
      { label: 'Activities', value: '0', detail: 'Clubs & sports' },
      { label: 'Active enrollments', value: '0', detail: 'Current term' },
      { label: 'Current term', value: '—', detail: 'Academic calendar' },
    ],
    quickActions: [
      {
        label: 'Open Student Portal',
        to: '/student',
        description: 'View today’s schedule, averages, and notices',
      },
      {
        label: 'My timetable',
        to: '/student/timetable',
        description: 'Inspect weekly periods, teachers, and rooms',
      },
      {
        label: 'Grades & attendance',
        to: '/student/academics',
        description: 'Check assessment scores and attendance record',
      },
      {
        label: 'Assignments',
        to: '/student/assignments',
        description: 'View homework instructions and submit work',
      },
      {
        label: 'Campus life',
        to: '/student/campus',
        description: 'Library loans, clubs, boarding, and bus route',
      },
    ],
    focus: [
      'Stay active in scheduled classes and co-curricular clubs.',
      'Keep track of current term milestones and upcoming dates.',
      'Review achievements and activity participation records.',
    ],
    schedule: [
      'Morning timetable and announcements at 08:00',
      'Afternoon club or study session at 14:00',
      'Daily review and preparation at 18:30',
    ],
  },
};

const METRIC_ICONS: LucideIcon[] = [
  UsersRound,
  ChartColumnBig,
  ClipboardCheck,
  Building2,
];

function MetricIcon({ index }: { index: number }) {
  const Icon = METRIC_ICONS[index % METRIC_ICONS.length];
  return <Icon aria-hidden="true" className="size-[18px]" strokeWidth={1.8} />;
}

function MetricTrend({ trend }: { trend?: DashboardMetricTrend }) {
  if (!trend?.label) return null;
  const TrendIcon =
    trend.direction === 'up'
      ? TrendingUp
      : trend.direction === 'down'
        ? TrendingDown
        : Minus;
  const toneClass =
    trend.tone === 'positive'
      ? 'text-forest'
      : trend.tone === 'negative'
        ? 'text-error'
        : 'text-muted-foreground';

  return (
    <p
      className={`mt-1.5 flex items-center gap-1.5 text-xs font-medium tabular-nums ${toneClass}`}
    >
      <TrendIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <span>{trend.label}</span>
    </p>
  );
}

function DashboardMetricCard({
  label,
  value,
  detail,
  trend,
  index,
}: DashboardMetricItem & { index: number }) {
  return (
    <article className="album-card rounded-2xl border border-border/80 bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className="mt-3 truncate text-2xl font-semibold tracking-tight tabular-nums text-deep sm:text-3xl">
            {value}
          </p>
          <MetricTrend trend={trend} />
        </div>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-mint text-forest">
          <MetricIcon index={index} />
        </span>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{detail}</p>
    </article>
  );
}

function matchRoleKeyword(name: string): SystemUserRole | null {
  const lower = name.toLowerCase();
  if (lower.includes('super') || lower.includes('platform')) return 'SUPER_ADMIN';
  if (lower.includes('bursar') || lower.includes('finance') || lower.includes('accountant')) {
    return 'BURSAR';
  }
  if (lower.includes('branch')) return 'BRANCH_ADMIN';
  if (lower.includes('manager') || lower.includes('academic')) return 'MANAGER';
  if (lower.includes('teacher') || lower.includes('patron') || lower.includes('tutor')) {
    return 'TEACHER';
  }
  if (lower.includes('parent') || lower.includes('guardian')) return 'PARENT';
  if (lower.includes('student') || lower.includes('learner')) return 'STUDENT';
  if (lower.includes('staff')) return 'STAFF';
  if (lower.includes('admin') || lower.includes('principal')) return 'ADMIN';
  return null;
}

export function resolveSystemUserRole({
  explicitRole,
  isPlatformAdmin,
  isAdmin,
  devRoleName,
  devRoleScope,
  assignedRoleNames,
  permissions,
  hasGuardian,
  hasStudent,
  currentBranchId,
}: {
  explicitRole?: SystemUserRole;
  isPlatformAdmin: boolean;
  isAdmin: boolean;
  devRoleName?: string | null;
  devRoleScope?: string | null;
  assignedRoleNames: string[];
  permissions: ModuleKey[];
  hasGuardian: boolean;
  hasStudent?: boolean;
  currentBranchId: string;
}): SystemUserRole {
  if (explicitRole) return explicitRole;

  if (devRoleName) {
    const matched = matchRoleKeyword(devRoleName);
    if (matched) return matched;
    if (devRoleScope === 'BRANCH' && permissions.includes('finance')) return 'BURSAR';
    if (devRoleScope === 'BRANCH') return 'BRANCH_ADMIN';
    return 'STAFF';
  }

  if (isPlatformAdmin) return 'SUPER_ADMIN';

  if (permissions.length === 0 && hasStudent) return 'STUDENT';
  if (permissions.length === 0 && hasGuardian) return 'PARENT';

  for (const roleName of assignedRoleNames) {
    const matched = matchRoleKeyword(roleName);
    if (matched) return matched;
  }

  if (isAdmin) {
    return currentBranchId !== ALL_BRANCHES ? 'BRANCH_ADMIN' : 'ADMIN';
  }

  if (permissions.includes('finance') || permissions.includes('invoices')) {
    return 'BURSAR';
  }
  if (permissions.includes('cocurricular') || permissions.includes('curricula')) {
    return 'TEACHER';
  }
  return 'STAFF';
}

const EMPTY_STUDENTS: Student[] = [];
const EMPTY_CLASSROOMS: Classroom[] = [];
const EMPTY_ENROLLMENTS: Enrollment[] = [];
const EMPTY_INVOICES: Invoice[] = [];
const EMPTY_PAYMENTS: FeePayment[] = [];
const EMPTY_YEARS: AcademicYear[] = [];
const EMPTY_TERMS: AcademicTerm[] = [];
const EMPTY_ACTIVITIES: Activity[] = [];
const EMPTY_CHILDREN: GuardianChildTile[] = [];

interface SystemUserDashboardPageProps {
  role?: SystemUserRole;
  analyticsSection?: ReactNode;
}

export function SystemUserDashboardPage({
  role,
  analyticsSection,
}: SystemUserDashboardPageProps) {
  const { profile, devRole } = useAuth();
  const {
    tenant,
    schools,
    profiles,
    roles,
    assignments,
    guardian,
    student,
    currentBranchId,
    scopedBranches,
    permissions,
    isPlatformAdmin,
    isAdmin,
    can,
    branchName,
  } = useWorkspace();

  const profileId = profile?.id;
  const assignedRoleNames = useMemo(() => {
    if (!profileId) return [];
    return assignments
      .filter((a) => a.user_id === profileId)
      .map((a) => roles.find((r) => r.id === a.role_id)?.name ?? '')
      .filter(Boolean);
  }, [assignments, profileId, roles]);

  const resolvedRole = resolveSystemUserRole({
    explicitRole: role,
    isPlatformAdmin,
    isAdmin,
    devRoleName: devRole?.name ?? null,
    devRoleScope: devRole?.scope_level ?? null,
    assignedRoleNames,
    permissions,
    hasGuardian: Boolean(guardian),
    hasStudent: Boolean(student),
    currentBranchId,
  });

  const config = dashboardConfig[resolvedRole] ?? dashboardConfig.ADMIN;

  const dashboardDataQuery = useQuery({
    queryKey: [
      'system-user-dashboard-v2',
      resolvedRole,
      tenant?.id ?? 'none',
      guardian?.id ?? 'none',
    ],
    queryFn: async () => {
      const [
        students,
        classrooms,
        enrollments,
        invoices,
        feePayments,
        academicYears,
        academicTerms,
        activities,
        children,
        walletOverview,
      ] = await Promise.all([
        fetchStudents().catch(() => EMPTY_STUDENTS),
        fetchClassrooms().catch(() => EMPTY_CLASSROOMS),
        fetchEnrollments().catch(() => EMPTY_ENROLLMENTS),
        fetchInvoices().catch(() => EMPTY_INVOICES),
        fetchFeePayments().catch(() => EMPTY_PAYMENTS),
        fetchAcademicYears().catch(() => EMPTY_YEARS),
        fetchAcademicTerms().catch(() => EMPTY_TERMS),
        fetchActivities().catch(() => EMPTY_ACTIVITIES),
        guardian ? fetchMyChildren().catch(() => []) : Promise.resolve([]),
        guardian ? fetchMyWalletOverview().catch(() => null) : Promise.resolve(null),
      ]);

      return {
        students,
        classrooms,
        enrollments,
        invoices,
        feePayments,
        academicYears,
        academicTerms,
        activities,
        children,
        walletOverview,
      };
    },
    staleTime: 60_000,
  });

  const students = dashboardDataQuery.data?.students ?? EMPTY_STUDENTS;
  const classrooms = dashboardDataQuery.data?.classrooms ?? EMPTY_CLASSROOMS;
  const enrollments = dashboardDataQuery.data?.enrollments ?? EMPTY_ENROLLMENTS;
  const invoices = dashboardDataQuery.data?.invoices ?? EMPTY_INVOICES;
  const feePayments = dashboardDataQuery.data?.feePayments ?? EMPTY_PAYMENTS;
  const academicYears = dashboardDataQuery.data?.academicYears ?? EMPTY_YEARS;
  const academicTerms = dashboardDataQuery.data?.academicTerms ?? EMPTY_TERMS;
  const activities = dashboardDataQuery.data?.activities ?? EMPTY_ACTIVITIES;
  const myChildren = dashboardDataQuery.data?.children ?? EMPTY_CHILDREN;
  const walletOverview = dashboardDataQuery.data?.walletOverview ?? null;

  const tenantId = tenant?.id;
  const scopedStudents = useMemo(
    () =>
      students.filter(
        (s) => (!tenantId || s.tenant_id === tenantId) && inScope(s.branch_id, currentBranchId)
      ),
    [students, tenantId, currentBranchId]
  );
  const scopedClassrooms = useMemo(
    () =>
      classrooms.filter(
        (c) => (!tenantId || c.tenant_id === tenantId) && inScope(c.branch_id, currentBranchId)
      ),
    [classrooms, tenantId, currentBranchId]
  );
  const scopedEnrollments = useMemo(
    () =>
      enrollments.filter(
        (e) => (!tenantId || e.tenant_id === tenantId) && inScope(e.branch_id, currentBranchId)
      ),
    [enrollments, tenantId, currentBranchId]
  );
  const scopedInvoices = useMemo(
    () =>
      invoices.filter(
        (i) => (!tenantId || i.tenant_id === tenantId) && inScope(i.branch_id, currentBranchId)
      ),
    [invoices, tenantId, currentBranchId]
  );
  const scopedPayments = useMemo(
    () =>
      feePayments.filter(
        (p) => (!tenantId || p.tenant_id === tenantId) && inScope(p.branch_id, currentBranchId)
      ),
    [feePayments, tenantId, currentBranchId]
  );
  const scopedActivities = useMemo(
    () =>
      activities.filter(
        (a) => (!tenantId || a.tenant_id === tenantId) && inScope(a.branch_id, currentBranchId)
      ),
    [activities, tenantId, currentBranchId]
  );

  const displayCurrency = useMemo(() => {
    if (currentBranchId !== ALL_BRANCHES) {
      return (
        scopedBranches.find((b) => b.id === currentBranchId)?.currency ??
        scopedInvoices[0]?.currency ??
        'KES'
      );
    }
    return scopedBranches[0]?.currency ?? scopedInvoices[0]?.currency ?? 'KES';
  }, [currentBranchId, scopedBranches, scopedInvoices]);

  const currentYear = useMemo(
    () => academicYears.find((y) => y.is_current) ?? academicYears[0] ?? null,
    [academicYears]
  );
  const currentTerm = useMemo(
    () => academicTerms.find((t) => t.is_current) ?? academicTerms[0] ?? null,
    [academicTerms]
  );
  const yearTerms = useMemo(
    () =>
      academicTerms
        .filter((t) => !currentYear || t.academic_year_id === currentYear.id)
        .slice(0, 4),
    [academicTerms, currentYear]
  );

  const walletBalanceCents = walletOverview?.wallet?.balance_cents ?? 0;
  const currentTermName = currentTerm?.name ?? '—';
  const currentYearName = currentYear?.name ?? 'Academic calendar';

  const liveMetrics = useMemo<DashboardMetricItem[]>(() => {
    const activeStudents = scopedStudents.filter((s) => s.status === 'ACTIVE').length;
    const applicantCount = scopedStudents.filter((s) => s.status === 'APPLICANT').length;
    const activeEnrollments = scopedEnrollments.filter((e) => e.is_active).length;
    const totalSeats = scopedClassrooms.reduce((sum, c) => sum + Number(c.capacity ?? 0), 0);
    const classroomIds = new Set(scopedClassrooms.map((c) => c.id));
    const occupiedSeats = scopedEnrollments.filter(
      (e) => e.is_active && e.classroom_id && classroomIds.has(e.classroom_id)
    ).length;
    const seatRate = totalSeats > 0 ? Math.round((occupiedSeats / totalSeats) * 100) : 0;

    const liveInvoices = scopedInvoices.filter((i) => i.status !== 'VOID');
    const billed = liveInvoices.reduce((sum, i) => sum + Number(i.total_amount), 0);
    const collected = liveInvoices.reduce((sum, i) => sum + Number(i.paid_amount), 0);
    const receivable = liveInvoices.reduce(
      (sum, i) => sum + outstanding(i.total_amount, i.paid_amount),
      0
    );
    const openInvoicesCount = liveInvoices.filter(
      (i) => outstanding(i.total_amount, i.paid_amount) > 0
    ).length;
    const overdueAmount = liveInvoices
      .filter((i) => i.status === 'OVERDUE')
      .reduce((sum, i) => sum + outstanding(i.total_amount, i.paid_amount), 0);
    const collectionRate = billed > 0 ? Math.round((collected / billed) * 100) : 0;

    const activeStaffCount = profiles.filter((p) => p.is_active).length;
    const activeActivitiesCount = scopedActivities.filter((a) => a.status === 'ACTIVE').length;

    if (resolvedRole === 'SUPER_ADMIN') {
      const approvals = listSchoolApprovals();
      const pendingApprovals = approvals.filter((item) =>
        isPendingApprovalStatus(item.status)
      ).length;
      const demos = listDemoRequests();
      const openDemos = demos.filter(
        (item) =>
          item.status === 'PENDING' ||
          item.status === 'DEMO_SCHEDULED' ||
          item.status === 'CONTACTED'
      ).length;
      const totalSchools = schools.length > 0 ? schools.length : tenant ? 1 : 0;

      return [
        {
          label: 'Active schools',
          value: formatNumber(totalSchools),
          detail: 'Registered tenant workspaces',
          trend: {
            direction: 'up',
            tone: 'positive',
            label: `${formatNumber(schools.filter((s) => s.school_status === 'ACTIVE').length || 1)} live`,
          },
        },
        {
          label: 'Open onboarding',
          value: formatNumber(pendingApprovals),
          detail: 'Awaiting platform approval',
          trend:
            pendingApprovals > 0
              ? { direction: 'neutral', tone: 'neutral', label: 'Review queue active' }
              : { direction: 'up', tone: 'positive', label: 'Queue clear' },
        },
        {
          label: 'Demo requests',
          value: formatNumber(openDemos),
          detail: `${formatNumber(demos.length)} total inquiries`,
        },
        {
          label: 'Branches in view',
          value: formatNumber(scopedBranches.length),
          detail: tenant?.name ?? 'Current school context',
        },
      ];
    }

    if (resolvedRole === 'ADMIN') {
      return [
        {
          label: 'Students on roll',
          value: formatNumber(scopedStudents.length),
          detail: `${formatNumber(activeStudents)} active · ${formatNumber(applicantCount)} applicants`,
          trend: {
            direction: 'up',
            tone: 'positive',
            label: `${formatNumber(activeEnrollments)} placed in classes`,
          },
        },
        {
          label: 'Staff accounts',
          value: formatNumber(activeStaffCount),
          detail: `${formatNumber(roles.length)} configured roles`,
        },
        {
          label: 'Pending fees',
          value: formatCurrency(receivable, displayCurrency),
          detail: `${formatNumber(openInvoicesCount)} open invoices`,
          trend:
            overdueAmount > 0
              ? {
                  direction: 'down',
                  tone: 'negative',
                  label: `${formatCurrency(overdueAmount, displayCurrency)} overdue`,
                }
              : {
                  direction: 'up',
                  tone: 'positive',
                  label: `${collectionRate}% collected`,
                },
        },
        {
          label: 'Classrooms',
          value: formatNumber(scopedClassrooms.length),
          detail: `${formatNumber(occupiedSeats)}/${formatNumber(totalSeats)} seats filled (${seatRate}%)`,
        },
      ];
    }

    if (resolvedRole === 'BRANCH_ADMIN') {
      return [
        {
          label: 'Students',
          value: formatNumber(scopedStudents.length),
          detail: `${formatNumber(activeStudents)} active learners`,
        },
        {
          label: 'Classrooms',
          value: formatNumber(scopedClassrooms.length),
          detail: `${formatNumber(occupiedSeats)}/${formatNumber(totalSeats)} seats (${seatRate}%)`,
        },
        {
          label: 'Pending fees',
          value: formatCurrency(receivable, displayCurrency),
          detail: `${formatNumber(openInvoicesCount)} open invoices`,
        },
        {
          label: 'Scoped branches',
          value: formatNumber(scopedBranches.length),
          detail: branchName(currentBranchId === ALL_BRANCHES ? null : currentBranchId),
        },
      ];
    }

    if (resolvedRole === 'MANAGER') {
      return [
        {
          label: 'Classrooms',
          value: formatNumber(scopedClassrooms.length),
          detail: `${seatRate}% seat utilization`,
        },
        {
          label: 'Enrollments',
          value: formatNumber(activeEnrollments),
          detail: 'Active term placements',
        },
        {
          label: 'Co-curricular',
          value: formatNumber(activeActivitiesCount),
          detail: 'Active clubs & squads',
        },
        {
          label: 'Staff accounts',
          value: formatNumber(activeStaffCount),
          detail: 'Active team members',
        },
      ];
    }

    if (resolvedRole === 'TEACHER') {
      return [
        {
          label: 'Classrooms',
          value: formatNumber(scopedClassrooms.length),
          detail: `${formatNumber(totalSeats)} total seats`,
        },
        {
          label: 'Students',
          value: formatNumber(scopedStudents.length),
          detail: `${formatNumber(activeStudents)} active learners`,
        },
        {
          label: 'Enrollments',
          value: formatNumber(activeEnrollments),
          detail: 'Active class placements',
        },
        {
          label: 'Activities',
          value: formatNumber(activeActivitiesCount),
          detail: 'Co-curricular programs',
        },
      ];
    }

    if (resolvedRole === 'BURSAR') {
      return [
        {
          label: 'Fee collections',
          value: formatCurrency(collected, displayCurrency),
          detail: `${formatNumber(scopedPayments.length)} recorded payments`,
          trend: {
            direction: 'up',
            tone: 'positive',
            label: `${collectionRate}% collection rate`,
          },
        },
        {
          label: 'Pending fee balance',
          value: formatCurrency(receivable, displayCurrency),
          detail: `${formatNumber(openInvoicesCount)} open invoices`,
        },
        {
          label: 'Overdue balance',
          value: formatCurrency(overdueAmount, displayCurrency),
          detail: 'Requires follow-up',
          trend:
            overdueAmount > 0
              ? { direction: 'down', tone: 'negative', label: 'Past due invoices present' }
              : { direction: 'up', tone: 'positive', label: 'No overdue balance' },
        },
        {
          label: 'Students billed',
          value: formatNumber(scopedStudents.length),
          detail: `${formatCurrency(billed, displayCurrency)} total billed`,
        },
      ];
    }

    if (resolvedRole === 'PARENT') {
      const totalOutstanding = myChildren.reduce(
        (sum, child) => sum + Number(child.outstanding_balance ?? 0),
        0
      );
      const childCurrency = myChildren[0]?.currency ?? displayCurrency;
      return [
        {
          label: 'Linked children',
          value: formatNumber(myChildren.length),
          detail: 'Guardian-linked learners',
        },
        {
          label: 'Wallet balance',
          value: formatCurrency(walletBalanceCents / 100, displayCurrency),
          detail: 'Available for invoice settlement',
        },
        {
          label: 'Fee balance',
          value: formatCurrency(totalOutstanding, childCurrency),
          detail: 'Across linked learners',
        },
        {
          label: 'Current term',
          value: currentTermName,
          detail: currentYearName,
        },
      ];
    }

    if (resolvedRole === 'STUDENT') {
      return [
        {
          label: 'Classrooms',
          value: formatNumber(scopedClassrooms.length),
          detail: 'Active campus rooms',
        },
        {
          label: 'Activities',
          value: formatNumber(activeActivitiesCount),
          detail: 'Clubs & sports squads',
        },
        {
          label: 'Active enrollments',
          value: formatNumber(activeEnrollments),
          detail: 'Current term placements',
        },
        {
          label: 'Current term',
          value: currentTermName,
          detail: currentYearName,
        },
      ];
    }

    return [
      {
        label: 'Students',
        value: formatNumber(scopedStudents.length),
        detail: `${formatNumber(activeStudents)} active learners`,
      },
      {
        label: 'Classrooms',
        value: formatNumber(scopedClassrooms.length),
        detail: `${seatRate}% seats filled`,
      },
      {
        label: 'Activities',
        value: formatNumber(activeActivitiesCount),
        detail: 'Active co-curricular clubs',
      },
      {
        label: 'Branches',
        value: formatNumber(scopedBranches.length),
        detail: 'Active locations',
      },
    ];
  }, [
    resolvedRole,
    scopedStudents,
    scopedEnrollments,
    scopedClassrooms,
    scopedInvoices,
    scopedPayments,
    scopedActivities,
    scopedBranches,
    profiles,
    roles.length,
    schools,
    tenant,
    displayCurrency,
    currentBranchId,
    branchName,
    walletBalanceCents,
    myChildren,
    currentTermName,
    currentYearName,
  ]);

  const visibleQuickActions = useMemo(
    () =>
      config.quickActions.filter((action) => {
        if (action.platformOnly && !isPlatformAdmin) return false;
        if (action.module && !can(action.module)) return false;
        return true;
      }),
    [config.quickActions, isPlatformAdmin, can]
  );

  const scopeLabel = branchName(currentBranchId === ALL_BRANCHES ? null : currentBranchId);
  const showSchoolSections = resolvedRole !== 'SUPER_ADMIN' || Boolean(tenant);

  if (dashboardDataQuery.isLoading && !dashboardDataQuery.data) {
    return (
      <div className="space-y-6">
        <LoadingBlock label={`Assembling ${config.label.toLowerCase()}…`} />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <section className="rounded-3xl border border-border bg-card p-5 shadow-[0_20px_55px_-35px_rgba(13,47,34,0.32)] sm:p-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
              {config.label} · {tenant?.name ?? 'Darasa360°'} · {scopeLabel}
            </p>
            <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-deep sm:mt-3 sm:text-4xl">
              {config.title}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {config.subtitle}
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-2 self-start rounded-full border border-mint-strong/60 bg-mint-soft px-3.5 py-1.5 text-xs font-semibold text-forest lg:self-auto">
            <Sparkles aria-hidden="true" className="size-3.5" />
            {config.badge}
          </span>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {liveMetrics.map((metric, index) => (
          <DashboardMetricCard
            key={`${config.badge}-${metric.label}`}
            {...metric}
            index={index}
          />
        ))}
      </section>

      {analyticsSection}

      {showSchoolSections ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card className="album-card rounded-2xl border-border/80">
            <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-mint text-forest">
                  <CalendarDays aria-hidden="true" className="size-[18px]" />
                </span>
                <div>
                  <CardTitle className="text-base">Academic calendar</CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {currentYear
                      ? `${currentYear.name} (${formatDate(currentYear.start_date)} – ${formatDate(currentYear.end_date)})`
                      : 'Active academic terms and dates'}
                  </p>
                </div>
              </div>
              {can('calendar') ? (
                <Button asChild variant="ghost" size="sm">
                  <Link to="/calendar">
                    Full calendar
                    <ArrowRight className="ml-1 size-3.5" />
                  </Link>
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-2.5">
              {yearTerms.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No academic terms configured yet.
                </p>
              ) : (
                yearTerms.map((term) => (
                  <div
                    key={term.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-soft px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-deep">{term.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(term.start_date)} – {formatDate(term.end_date)}
                      </p>
                    </div>
                    <StatusBadge
                      label={term.is_current ? 'Current term' : 'Scheduled'}
                      tone={term.is_current ? 'positive' : 'neutral'}
                    />
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="album-card rounded-2xl border-border/80">
            <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-mint text-forest">
                  <Trophy aria-hidden="true" className="size-[18px]" />
                </span>
                <div>
                  <CardTitle className="text-base">Co-curricular programs</CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Active clubs, sports teams, and student activities
                  </p>
                </div>
              </div>
              {can('cocurricular') ? (
                <Button asChild variant="ghost" size="sm">
                  <Link to="/activities">
                    View all
                    <ArrowRight className="ml-1 size-3.5" />
                  </Link>
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-2.5">
              {scopedActivities.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No co-curricular activities registered in this scope yet.
                </p>
              ) : (
                scopedActivities.slice(0, 4).map((activity) =>
                  can('cocurricular') ? (
                    <Link
                      key={activity.id}
                      to={`/activities/${activity.id}/members`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-soft px-3.5 py-2.5 transition-colors hover:border-forest/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-deep">{activity.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {activity.type}
                          {activity.max_members ? ` · Max ${activity.max_members} members` : ''}
                        </p>
                      </div>
                      <StatusBadge
                        label={activity.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                        tone={activity.status === 'ACTIVE' ? 'positive' : 'neutral'}
                      />
                    </Link>
                  ) : (
                    <div
                      key={activity.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-soft px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-deep">{activity.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {activity.type}
                          {activity.max_members ? ` · Max ${activity.max_members} members` : ''}
                        </p>
                      </div>
                      <StatusBadge
                        label={activity.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                        tone={activity.status === 'ACTIVE' ? 'positive' : 'neutral'}
                      />
                    </div>
                  )
                )
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <section className="album-card rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-deep">Quick actions</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Frequent tasks for this role.
              </p>
            </div>
            <GraduationCap aria-hidden="true" className="size-4 text-muted-foreground" />
          </div>

          <div className="space-y-3">
            {visibleQuickActions.map((action) => (
              <Link
                key={action.label}
                to={action.to}
                className="group flex min-h-11 items-center justify-between gap-4 rounded-2xl border border-border bg-soft px-4 py-3 transition-colors hover:border-accent/40 hover:bg-mint-soft/70 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-deep">{action.label}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {action.description}
                  </p>
                </div>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-surface text-muted-foreground transition-colors group-hover:text-accent">
                  <ArrowRight aria-hidden="true" className="size-4" />
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="album-card rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-forest text-on-forest">
              <ClipboardCheck aria-hidden="true" className="size-[18px]" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-deep">Priority focus</h2>
              <p className="text-sm text-muted-foreground">
                Most important work this week
              </p>
            </div>
          </div>

          <ul className="space-y-3">
            {config.focus.map((item) => (
              <li
                key={item}
                className="flex gap-3 rounded-xl bg-soft px-3.5 py-2.5"
              >
                <span
                  className="mt-2 size-2 shrink-0 rounded-full bg-accent"
                  aria-hidden="true"
                />
                <span className="text-sm leading-6 text-muted-foreground">{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="album-card rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
            <Building2 aria-hidden="true" className="size-[18px]" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-deep">Today’s workflow</h2>
            <p className="text-sm text-muted-foreground">
              A suggested order of work for the day.
            </p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {config.schedule.map((item, index) => (
            <div
              key={item}
              className="rounded-2xl border border-border bg-soft p-4"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Step {index + 1}
              </p>
              <p className="mt-3 text-sm font-medium text-deep">{item}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function SuperAdminDashboardPage() {
  return <SystemUserDashboardPage role="SUPER_ADMIN" />;
}

export function AdminDashboardPage() {
  return <SystemUserDashboardPage role="ADMIN" />;
}

export function BranchAdminDashboardPage() {
  return <SystemUserDashboardPage role="BRANCH_ADMIN" />;
}

export function ManagerDashboardPage() {
  return <SystemUserDashboardPage role="MANAGER" />;
}

export function TeacherDashboardPage() {
  return <SystemUserDashboardPage role="TEACHER" />;
}

export function StaffDashboardPage() {
  return <SystemUserDashboardPage role="STAFF" />;
}

export function BursarDashboardPage() {
  return <SystemUserDashboardPage role="BURSAR" />;
}

export function ParentDashboardPage() {
  return <SystemUserDashboardPage role="PARENT" />;
}

export function StudentDashboardPage() {
  return <SystemUserDashboardPage role="STUDENT" />;
}

export default SystemUserDashboardPage;
