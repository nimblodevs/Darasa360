import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BookCheck,
  CalendarDays,
  Compass,
  GraduationCap,
  LayoutDashboard,
} from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { cn } from '@/lib/utils';

const STUDENT_NAV_TABS = [
  { to: '/student', label: 'Overview', icon: LayoutDashboard, exact: true },
  { to: '/student/timetable', label: 'My Timetable', icon: CalendarDays, exact: false },
  { to: '/student/academics', label: 'Grades & Attendance', icon: GraduationCap, exact: false },
  { to: '/student/assignments', label: 'Assignments', icon: BookCheck, exact: false },
  { to: '/student/campus', label: 'Campus Life', icon: Compass, exact: false },
];

export function StudentWorkspaceShell({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const { tenant, student, branchName } = useWorkspace();

  const studentName = student
    ? `${student.first_name} ${student.last_name}`.trim()
    : 'Student Learner';
  const studentMeta = student
    ? `${studentName} · ${student.admission_number} · ${branchName(student.branch_id)}`
    : tenant?.name ?? 'School Workspace';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Student Portal · ${studentMeta}`}
        title={title}
        description={description}
        actions={actions}
      />

      <nav
        aria-label="Student Portal Navigation"
        className="flex flex-wrap items-center gap-1 border-b border-border pb-2"
      >
        {STUDENT_NAV_TABS.map((tab) => {
          const isActive = tab.exact
            ? pathname === tab.to
            : pathname === tab.to || pathname.startsWith(`${tab.to}/`);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {tab.label}
            </Link>
          );
        })}
      </nav>

      {!student ? (
        <EmptyState
          title="No student profile linked to this account"
          description="Sign in with a student account or switch to the Student preview role in Dev Role Switcher to view learner coursework, timetable, and campus services."
          action={
            <Button asChild size="sm" variant="outline">
              <Link to="/">Back to dashboard</Link>
            </Button>
          }
        />
      ) : (
        children
      )}
    </div>
  );
}
