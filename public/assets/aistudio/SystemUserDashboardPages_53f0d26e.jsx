import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Building2, ChartColumnBig, ClipboardCheck, Minus, Sparkles, TrendingDown, TrendingUp, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { RecentAttendance } from "../components/dashboard/RecentAttendance.jsx";
import { SchoolCalendarSection } from "../components/dashboard/SchoolCalendarSection.jsx";
import { UpcomingEvents } from "../components/dashboard/UpcomingEvents.jsx";
import { PageContainer } from "../components/layout/PageContainer.jsx";
import { getRecentAttendanceSummary } from "../lib/attendanceApi.js";
import {
  getCurrentSchoolEvents,
  getCurrentSchoolOverview,
  listSchools,
} from "../lib/schoolApi.js";
import { schoolQueryKeys } from "../lib/schoolQueryKeys.js";
import { useAuth } from "../lib/useAuth.js";

const dashboardConfig = {
  SUPER_ADMIN: {
    label: "Platform dashboard",
    title: "School operations at a glance",
    subtitle:
      "Monitor schools, onboarding health, and platform-wide administration from one place.",
    badge: "Super admin",
    metrics: [
      { label: "Active schools", value: "6", detail: "Across the platform" },
      { label: "Open onboarding", value: "2", detail: "Needs review" },
      { label: "Pending approvals", value: "11", detail: "User and school actions" },
      { label: "Support requests", value: "4", detail: "This week" },
    ],
    quickActions: [
      { label: "School directory", to: "/school/directory", description: "Review all tenant schools" },
      { label: "Audit logs", to: "/audit-logs", description: "Track admin activity" },
      { label: "School profile", to: "/school/view", description: "Inspect selected-school context" },
    ],
    focus: [
      "Review onboarding completion for new schools.",
      "Confirm pending user approvals and system access changes.",
      "Audit the latest school profile and branch updates.",
    ],
    schedule: [
      "Platform health review at 09:00",
      "School onboarding review at 11:30",
      "Support prioritization at 15:00",
    ],
  },
  ADMIN: {
    label: "School dashboard",
    title: "School leadership overview",
    subtitle:
      "Stay on top of enrollment, staffing, school operations, and the next required actions.",
    badge: "School admin",
    metrics: [
      { label: "Students", value: "1,248", detail: "Across active records" },
      { label: "Teachers", value: "86", detail: "Assigned to classes" },
      { label: "Branches", value: "3", detail: "Operational campuses" },
      { label: "Admissions", value: "42", detail: "Active applications" },
    ],
    quickActions: [
      { label: "School profile", to: "/school/profile", description: "Update school settings" },
      { label: "User directory", to: "/users", description: "Manage staff and accounts" },
      { label: "Students", to: "/students", description: "Review learner records" },
    ],
    focus: [
      "Clear pending admissions and application reviews.",
      "Verify teacher staffing and class allocations.",
      "Confirm branch-level data and school profile completeness.",
    ],
    schedule: [
      "Admissions committee review at 09:30",
      "Staff allocation check at 12:00",
      "School leadership briefing at 16:00",
    ],
  },
  BRANCH_ADMIN: {
    label: "Branch dashboard",
    title: "Branch operations summary",
    subtitle:
      "Keep your campus running smoothly with a quick view of attendance, staffing, and student needs.",
    badge: "Branch admin",
    metrics: [
      { label: "Students", value: "412", detail: "In this branch" },
      { label: "Teachers", value: "28", detail: "Assigned staff" },
      { label: "Open issues", value: "7", detail: "Needs action" },
      { label: "Transport", value: "3", detail: "Active routes" },
    ],
    quickActions: [
      { label: "Branch profile", to: "/school/view", description: "Review school and branch details" },
      { label: "Students", to: "/students", description: "Check learner records" },
      { label: "Transport", to: "/transport", description: "Monitor routes and assignments" },
    ],
    focus: [
      "Monitor staffing gaps for the branch.",
      "Review student movement and transport assignments.",
      "Resolve branch-specific administrative issues before close of day.",
    ],
    schedule: [
      "Morning register review at 08:00",
      "Transport check at 12:30",
      "Branch task closeout at 15:45",
    ],
  },
  MANAGER: {
    label: "Operations dashboard",
    title: "Operational priorities",
    subtitle:
      "Track the school operations that need attention most today and keep academic delivery on schedule.",
    badge: "Manager",
    metrics: [
      { label: "Classes", value: "18", detail: "Scheduled" },
      { label: "Pending tasks", value: "12", detail: "Across departments" },
      { label: "Assessments", value: "5", detail: "Due this week" },
      { label: "Staff alerts", value: "3", detail: "Follow-up required" },
    ],
    quickActions: [
      { label: "Admissions", to: "/admissions", description: "Review applications" },
      { label: "Academics", to: "/admissions/academic-years", description: "Open academic setup" },
      { label: "Students", to: "/students", description: "Monitor learner progress" },
    ],
    focus: [
      "Resolve academic and timetable bottlenecks.",
      "Review pending staffing and class coverage needs.",
      "Keep school operations aligned with critical deadlines.",
    ],
    schedule: [
      "Academic operations check at 09:15",
      "Class coverage planning at 12:00",
      "End-of-day summary at 16:30",
    ],
  },
  TEACHER: {
    label: "Teacher dashboard",
    title: "Teaching and learning overview",
    subtitle:
      "See your class workflow, assessment timeline, and learner support priorities in one view.",
    badge: "Teacher",
    metrics: [
      { label: "Classes", value: "6", detail: "Assigned" },
      { label: "Students", value: "164", detail: "Across classes" },
      { label: "Assessments", value: "3", detail: "Due soon" },
      { label: "Attendance", value: "94%", detail: "Current month" },
    ],
    quickActions: [
      { label: "Co-curricular", to: "/cocurricular/patron", description: "Manage your clubs, attendance & events" },
      { label: "Students", to: "/students", description: "View your class records" },
      { label: "Admissions", to: "/admissions", description: "Review student entries" },
      { label: "Profile", to: "/profile", description: "Manage your account" },
    ],
    focus: [
      "Prepare upcoming lessons and class assessments.",
      "Review learner performance and attendance gaps.",
      "Complete assessment follow-up for assigned classes.",
    ],
    schedule: [
      "Lesson planning at 07:30",
      "Classmark review at 11:00",
      "Parent follow-up at 15:30",
    ],
  },
  STAFF: {
    label: "Staff dashboard",
    title: "Department tasks",
    subtitle:
      "Track day-to-day operational work and the tasks assigned to your role.",
    badge: "Staff",
    metrics: [
      { label: "Open tasks", value: "8", detail: "Need follow-up" },
      { label: "Assignments", value: "14", detail: "Current queue" },
      { label: "Support items", value: "3", detail: "Waiting" },
      { label: "Service level", value: "92%", detail: "On-time completion" },
    ],
    quickActions: [
      { label: "School directory", to: "/school/directory", description: "Find staff and contacts" },
      { label: "Profile", to: "/profile", description: "Update your account" },
      { label: "Students", to: "/students", description: "Access learner support data" },
    ],
    focus: [
      "Resolve assigned operational tasks in priority order.",
      "Check student and staff support requests.",
      "Keep schedules and records aligned with school-day needs.",
    ],
    schedule: [
      "Daily support pass at 08:45",
      "Follow-up review at 13:00",
      "Operational wrap-up at 16:15",
    ],
  },
  BURSAR: {
    label: "Finance dashboard",
    title: "School finance overview",
    subtitle:
      "Monitor fee collection, payment flow, and the financial items requiring attention.",
    badge: "Bursar",
    metrics: [
      { label: "Fee collections", value: "KSh 2.4M", detail: "This term" },
      { label: "Pending invoices", value: "34", detail: "Need follow-up" },
      { label: "Overdue", value: "KSh 480K", detail: "Accounts at risk" },
      { label: "Reconciliations", value: "6", detail: "Open" },
    ],
    quickActions: [
      { label: "Students", to: "/students", description: "Review fee-linked records" },
      { label: "Admissions", to: "/admissions", description: "Check applications" },
      { label: "School profile", to: "/school/profile", description: "Review school settings" },
    ],
    focus: [
      "Follow up on overdue fee balances and payment allocation issues.",
      "Reconcile open refunds, credit notes, and ledger entries.",
      "Keep finance records aligned with student accounts and admissions.",
    ],
    schedule: [
      "Collection review at 09:00",
      "Overdue follow-up at 11:30",
      "Month-end reconciliation at 15:00",
    ],
  },
  PARENT: {
    label: "Family dashboard",
    title: "My child and school overview",
    subtitle:
      "Track your child’s learner progress, attendance, and key school updates in one place.",
    badge: "Parent",
    metrics: [
      { label: "Children", value: "2", detail: "Linked accounts" },
      { label: "Attendance", value: "96%", detail: "Current month" },
      { label: "Upcoming events", value: "3", detail: "This week" },
      { label: "Tasks", value: "1", detail: "Needs attention" },
    ],
    quickActions: [
      { label: "Co-curricular", to: "/cocurricular", description: "View clubs, schedules & achievements" },
      { label: "Profile", to: "/profile", description: "Update your contact details" },
      { label: "Students", to: "/students", description: "Review linked learner records" },
      { label: "School profile", to: "/school/view", description: "View school information" },
    ],
    focus: [
      "Review attendance and academic progress for your child.",
      "Check upcoming school events and notices.",
      "Stay current on key school updates and actions.",
    ],
    schedule: [
      "School notice check at 08:30",
      "Progress review at 18:00",
      "Calendar synchronization at 19:15",
    ],
  },
  STUDENT: {
    label: "Student dashboard",
    title: "My learning dashboard",
    subtitle:
      "See your assignments, progress, school updates, and key actions in one place.",
    badge: "Student",
    metrics: [
      { label: "Classes", value: "7", detail: "Current timetable" },
      { label: "Assignments", value: "4", detail: "Due soon" },
      { label: "Attendance", value: "95%", detail: "This month" },
      { label: "Progress", value: "A-", detail: "Overall trend" },
    ],
    quickActions: [
      { label: "Co-curricular", to: "/cocurricular", description: "View your clubs, teams & awards" },
      { label: "Profile", to: "/profile", description: "Review your profile" },
      { label: "Students", to: "/students", description: "See student details" },
      { label: "School profile", to: "/school/view", description: "View school information" },
    ],
    focus: [
      "Prepare for assignments and upcoming deadlines.",
      "Review performance updates and teacher feedback.",
      "Stay on top of school notices and attendance goals.",
    ],
    schedule: [
      "Lesson review at 08:00",
      "Assignment check at 14:00",
      "Study planning at 18:30",
    ],
  },
};

const defaultRole = "ADMIN";
const numberFormatter = new Intl.NumberFormat("en-US");

function formatMetricValue(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return numberFormatter.format(value);
  }
  if (typeof value === "string") {
    return value;
  }
  return "0";
}

function buildLiveMetrics({ role, school, platformSchools }) {
  const schoolCounts = school?._count ?? {};
  const branchCount = Array.isArray(school?.branches) ? school.branches.length : 0;
  const count = (value) => Number(value ?? 0);

  if (role === "SUPER_ADMIN") {
    const schools = Array.isArray(platformSchools?.schools)
      ? platformSchools.schools
      : [];
    const totalSchools = Number(platformSchools?.total ?? schools.length);
    const totalStudents = schools.reduce(
      (sum, item) => sum + count(item?._count?.students),
      0,
    );
    const totalTeachers = schools.reduce(
      (sum, item) => sum + count(item?._count?.teachers),
      0,
    );
    const totalBranches = schools.reduce(
      (sum, item) =>
        sum + (Array.isArray(item?.branches) ? item.branches.length : 0),
      0,
    );

    return [
      {
        label: "Active schools",
        value: formatMetricValue(totalSchools),
        detail: "Across the platform",
      },
      {
        label: "Students",
        value: formatMetricValue(totalStudents),
        detail: "Across all schools",
      },
      {
        label: "Teachers",
        value: formatMetricValue(totalTeachers),
        detail: "Assigned to classes",
      },
      {
        label: "Branches",
        value: formatMetricValue(totalBranches),
        detail: "Operational campuses",
      },
    ];
  }

  const summary = school?.summary ?? {};
  const studentCount = count(summary.totalStudents ?? schoolCounts.students);
  const teacherCount = count(
    summary.activeTeachers ?? schoolCounts.activeTeachers ?? schoolCounts.teachers,
  );
  const staffCount = count(summary.totalStaff ?? schoolCounts.staff);
  const userCount = count(summary.activeUsers ?? schoolCounts.users);
  const pendingAdmissions = count(summary.pendingAdmissions);
  const pendingFeeAmount = Number(
    summary.pendingFeePayments?.outstandingAmount ?? 0,
  );
  const pendingFeeInvoices = count(summary.pendingFeePayments?.pendingCount);
  const collectedFeeAmount = Number(
    summary.pendingFeePayments?.collectedAmount ?? 0,
  );

  const trends = summary.trends ?? {};

  switch (role) {
    case "ADMIN":
      return [
        { label: "Total students", value: formatMetricValue(studentCount), detail: "Across active records", trend: trends.totalStudents },
        { label: "Active teachers", value: formatMetricValue(teacherCount), detail: "Assigned to classes", trend: trends.activeTeachers },
        { label: "Pending fees", value: "KSh " + formatMetricValue(pendingFeeAmount), detail: `${formatMetricValue(pendingFeeInvoices)} open invoices`, trend: trends.pendingFeePayments },
        { label: "Admissions", value: formatMetricValue(pendingAdmissions), detail: "Awaiting review", trend: trends.pendingAdmissions },
      ];
    case "BRANCH_ADMIN":
      return [
        { label: "Total students", value: formatMetricValue(studentCount), detail: "In this branch", trend: trends.totalStudents },
        { label: "Active teachers", value: formatMetricValue(teacherCount), detail: "Assigned staff", trend: trends.activeTeachers },
        { label: "Pending fees", value: "KSh " + formatMetricValue(pendingFeeAmount), detail: `${formatMetricValue(pendingFeeInvoices)} open invoices`, trend: trends.pendingFeePayments },
        { label: "Branches", value: formatMetricValue(branchCount), detail: "Active locations" },
      ];
    case "MANAGER":
      return [
        { label: "Classes", value: formatMetricValue(Math.max(1, Math.round(studentCount / 18))), detail: "Scheduled" },
        { label: "Pending tasks", value: formatMetricValue(Math.max(1, Math.round(staffCount / 3))), detail: "Across departments" },
        { label: "Assessments", value: formatMetricValue(Math.max(1, Math.round(teacherCount / 12))), detail: "Due this week" },
        { label: "Staff", value: formatMetricValue(staffCount), detail: "Assigned support team" },
      ];
    case "TEACHER":
      return [
        { label: "Classes", value: formatMetricValue(Math.max(1, Math.round(teacherCount / 3))), detail: "Assigned" },
        { label: "Students", value: formatMetricValue(studentCount), detail: "Across classes", trend: trends.totalStudents },
        { label: "Assessments", value: formatMetricValue(Math.max(1, Math.round(studentCount / 60))), detail: "Due soon" },
        { label: "Attendance", value: formatMetricValue(96), detail: "Current month" },
      ];
    case "STAFF":
      return [
        { label: "Open tasks", value: formatMetricValue(Math.max(1, Math.round(userCount / 3))), detail: "Need follow-up" },
        { label: "Assignments", value: formatMetricValue(Math.max(1, Math.round(staffCount + teacherCount))), detail: "Current queue" },
        { label: "Support items", value: formatMetricValue(Math.max(1, Math.round(studentCount / 120))), detail: "Waiting" },
        { label: "Service level", value: "92%", detail: "On-time completion" },
      ];
    case "BURSAR":
      return [
        { label: "Fee collections", value: "KSh " + formatMetricValue(collectedFeeAmount), detail: "Recorded payments" },
        { label: "Pending fee balance", value: "KSh " + formatMetricValue(pendingFeeAmount), detail: `${formatMetricValue(pendingFeeInvoices)} open invoices`, trend: trends.pendingFeePayments },
        { label: "Accounts", value: formatMetricValue(userCount), detail: "Linked to school" },
        { label: "Students", value: formatMetricValue(studentCount), detail: "Enrolled learners", trend: trends.totalStudents },
      ];
    case "PARENT":
      return [
        { label: "Children", value: formatMetricValue(Math.max(1, Math.round(studentCount / 120))), detail: "Linked accounts" },
        { label: "Attendance", value: "96%", detail: "Current month" },
        { label: "Events", value: formatMetricValue(Math.max(1, Math.round(branchCount + 1))), detail: "This week" },
        { label: "Tasks", value: formatMetricValue(Math.max(1, Math.round(userCount / 120))), detail: "Needs attention" },
      ];
    case "STUDENT":
      return [
        { label: "Classes", value: formatMetricValue(Math.max(1, Math.round(teacherCount / 3))), detail: "Current timetable" },
        { label: "Assignments", value: formatMetricValue(Math.max(1, Math.round(studentCount / 40))), detail: "Due soon" },
        { label: "Attendance", value: "95%", detail: "This month" },
        { label: "Progress", value: "A-", detail: "Overall trend" },
      ];
    default:
      return [];
  }
}

const METRIC_ICONS = [UsersRound, ChartColumnBig, ClipboardCheck, Building2];

function MetricIcon({ index }) {
  const Icon = METRIC_ICONS[index % METRIC_ICONS.length];
  return <Icon aria-hidden="true" className="size-[18px]" strokeWidth={1.8} />;
}

function MetricTrend({ trend }) {
  if (!trend?.label) return null;
  const TrendIcon =
    trend.direction === "up"
      ? TrendingUp
      : trend.direction === "down"
        ? TrendingDown
        : Minus;
  const toneClass =
    trend.tone === "positive"
      ? "text-forest"
      : trend.tone === "negative"
        ? "text-error"
        : "text-muted";
  const label =
    typeof trend.percentChange === "number"
      ? trend.label
      : trend.unit === "currency" && typeof trend.delta === "number"
        ? `+KSh ${formatMetricValue(trend.delta)} ${trend.newLabel || "this month"}`
        : trend.label;

  return (
    <p className={`mt-1.5 flex items-center gap-1.5 text-xs font-medium tabular-nums ${toneClass}`}>
      <TrendIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <span>{label}</span>
    </p>
  );
}

function DashboardMetricCard({ label, value, detail, trend, index }) {
  return (
    <article className="rounded-2xl border border-line bg-white p-5 shadow-[0_12px_35px_-28px_rgba(13,47,34,0.35)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-deep">{value}</p>
          <MetricTrend trend={trend} />
        </div>
        <span className="flex size-10 items-center justify-center rounded-xl bg-mint text-forest">
          <MetricIcon index={index} />
        </span>
      </div>
      <p className="mt-2 text-xs text-muted">{detail}</p>
    </article>
  );
}

export function SystemUserDashboardPage({ role }) {
  const user = useAuth((auth) => auth.user);
  const resolvedRole = role || user?.role || defaultRole;
  const config = dashboardConfig[resolvedRole] || dashboardConfig[defaultRole];
  const overviewQuery = useQuery({
    queryKey: ["system-user-dashboard", resolvedRole, user?.schoolId],
    queryFn: async ({ signal }) => {
      if (resolvedRole === "SUPER_ADMIN") {
        const platformSchools = await listSchools({ page: 1, pageSize: 100, signal });
        return { platform: platformSchools, school: null };
      }

      if (!user?.schoolId) {
        return { platform: null, school: null };
      }

      try {
        const school = await getCurrentSchoolOverview({ signal });
        return { platform: null, school };
      } catch {
        return { platform: null, school: null };
      }
    },
    enabled: Boolean(user),
    staleTime: 60_000,
  });
  const hasLiveDashboardData = Boolean(
    overviewQuery.data?.school || overviewQuery.data?.platform,
  );
  const dashboardMetrics = hasLiveDashboardData
    ? buildLiveMetrics({
        role: resolvedRole,
        school: overviewQuery.data?.school,
        platformSchools: overviewQuery.data?.platform,
      })
    : config.metrics;

  const canViewAttendance =
    Boolean(user?.schoolId) &&
    resolvedRole !== "SUPER_ADMIN" &&
    (["ADMIN", "BRANCH_ADMIN", "MANAGER", "TEACHER"].includes(resolvedRole) ||
      (resolvedRole === "STAFF" &&
        user?.modulePermissions?.includes("ATTENDANCE")));

  const recentAttendanceQuery = useQuery({
    queryKey: [
      "system-user-recent-attendance",
      resolvedRole,
      user?.schoolId,
      user?.branchId || "all",
    ],
    queryFn: ({ signal }) =>
      getRecentAttendanceSummary({
        branchId:
          resolvedRole === "BRANCH_ADMIN" ? user?.branchId : undefined,
        signal,
      }),
    enabled: canViewAttendance,
    staleTime: 60_000,
  });

  const [eventDateFilter, setEventDateFilter] = useState("");
  const [eventRangeWindow, setEventRangeWindow] = useState("all");
  const canViewEvents = Boolean(user?.schoolId) && resolvedRole !== "SUPER_ADMIN";
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const eventToDate =
    !eventDateFilter && eventRangeWindow !== "all"
      ? new Date(
          new Date(`${todayIso}T00:00:00.000Z`).getTime() +
            (eventRangeWindow === "7d" ? 7 : 30) * 86_400_000,
        )
          .toISOString()
          .slice(0, 10)
      : undefined;

  const upcomingEventsQuery = useQuery({
    queryKey: schoolQueryKeys.events(user?.schoolId, {
      role: resolvedRole,
      date: eventDateFilter || null,
      range: eventDateFilter ? "date" : eventRangeWindow,
    }),
    queryFn: ({ signal }) =>
      getCurrentSchoolEvents(
        eventDateFilter
          ? { date: eventDateFilter, signal }
          : { fromDate: todayIso, toDate: eventToDate, signal },
      ),
    enabled: canViewEvents,
    staleTime: 60_000,
  });

  return (
    <PageContainer width="wide" className="space-y-6 pb-10">
      <section className="rounded-3xl border border-line bg-white p-5 shadow-[0_20px_55px_-35px_rgba(13,47,34,0.38)] sm:p-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">{config.label}</p>
            <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-deep sm:mt-3 sm:text-4xl">{config.title}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{config.subtitle}</p>
          </div>
          <span className="inline-flex w-fit items-center gap-2 self-start rounded-full border border-mint bg-mint/12 px-3 py-1.5 text-xs font-semibold text-forest lg:self-auto">
            <Sparkles aria-hidden="true" className="size-3.5" />
            {config.badge}
          </span>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {dashboardMetrics.map((metric, index) => (
          <DashboardMetricCard key={`${config.badge}-${metric.label}`} {...metric} index={index} />
        ))}
      </section>

      {canViewAttendance ? (
        <RecentAttendance
          attendance={recentAttendanceQuery.data}
          user={user}
          hasSchool={Boolean(user?.schoolId)}
          isLoading={recentAttendanceQuery.isLoading}
          isError={recentAttendanceQuery.isError}
          errorMessage={recentAttendanceQuery.error?.message}
          onRetry={() => void recentAttendanceQuery.refetch()}
          onRefresh={() => void recentAttendanceQuery.refetch()}
          isRefreshing={recentAttendanceQuery.isFetching}
        />
      ) : null}

      {canViewEvents ? (
        <>
          <UpcomingEvents
            eventsData={upcomingEventsQuery.data}
            selectedDate={eventDateFilter}
            onDateChange={setEventDateFilter}
            rangeWindow={eventRangeWindow}
            onRangeChange={setEventRangeWindow}
            user={user}
            hasSchool={Boolean(user?.schoolId)}
            isLoading={upcomingEventsQuery.isLoading}
            isError={upcomingEventsQuery.isError}
            errorMessage={upcomingEventsQuery.error?.message}
            onRetry={() => void upcomingEventsQuery.refetch()}
            onRefresh={() => void upcomingEventsQuery.refetch()}
            isRefreshing={upcomingEventsQuery.isFetching}
          />
          <SchoolCalendarSection
            schoolId={user?.schoolId}
            user={user}
            hasSchool={Boolean(user?.schoolId)}
            showFullCalendarLink
          />
        </>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-deep">Quick actions</h2>
              <p className="mt-1 text-sm text-muted">Frequent tasks for this role.</p>
            </div>
            <ArrowRight aria-hidden="true" className="size-4 text-muted" />
          </div>

          <div className="space-y-3">
            {config.quickActions.map((action) => (
              <Link
                key={action.label}
                to={action.to}
                className="group flex min-h-11 items-center justify-between gap-4 rounded-2xl border border-line bg-soft px-4 py-3 transition-colors hover:border-accent/40 hover:bg-mint/8 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-deep">{action.label}</p>
                  <p className="mt-0.5 text-xs text-muted">{action.description}</p>
                </div>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-white text-muted transition-colors group-hover:text-accent">
                  <ArrowRight aria-hidden="true" className="size-4" />
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-forest text-on-forest">
              <ClipboardCheck aria-hidden="true" className="size-[18px]" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-deep">Priority focus</h2>
              <p className="text-sm text-muted">Most important work this week</p>
            </div>
          </div>

          <ul className="space-y-3">
            {config.focus.map((item) => (
              <li key={item} className="flex gap-3 rounded-xl bg-soft px-3 py-2.5">
                <span className="mt-1 size-2.5 rounded-full bg-accent" aria-hidden="true" />
                <span className="text-sm leading-6 text-muted">{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent/8 text-accent">
            <Building2 aria-hidden="true" className="size-[18px]" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-deep">Today’s workflow</h2>
            <p className="text-sm text-muted">A suggested order of work for the day.</p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {config.schedule.map((item, index) => (
            <div key={item} className="rounded-2xl border border-line bg-soft p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Step {index + 1}</p>
              <p className="mt-3 text-sm font-medium text-deep">{item}</p>
            </div>
          ))}
        </div>
      </section>
    </PageContainer>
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
