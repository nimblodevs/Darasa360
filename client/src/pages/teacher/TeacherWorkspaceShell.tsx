import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BarChart3,
  BookCheck,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  FilePenLine,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  UserCircle2,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { type TeacherI18nKey, useTeacherI18n } from '@/lib/teacherI18n';
import { cn } from '@/lib/utils';

const TEACHER_NAV_TABS: Array<{
  to: string;
  key: TeacherI18nKey;
  fallback: string;
  icon: typeof LayoutDashboard;
  exact: boolean;
}> = [
  { to: '/teacher', key: 'nav.today', fallback: 'Overview', icon: LayoutDashboard, exact: true },
  { to: '/teacher/classes', key: 'nav.classes', fallback: 'My Classes', icon: BookOpen, exact: false },
  { to: '/teacher/attendance', key: 'nav.attendance', fallback: 'Attendance', icon: ClipboardCheck, exact: false },
  { to: '/teacher/gradebook', key: 'nav.gradebook', fallback: 'Grading', icon: GraduationCap, exact: false },
  { to: '/teacher/assignments', key: 'nav.assignments', fallback: 'Assignments', icon: BookCheck, exact: false },
  { to: '/teacher/remarks', key: 'nav.remarks', fallback: 'Remarks', icon: FilePenLine, exact: false },
  { to: '/teacher/planning', key: 'nav.planning', fallback: 'Planning', icon: ClipboardList, exact: false },
  { to: '/teacher/timetable', key: 'nav.timetable', fallback: 'Timetable', icon: CalendarClock, exact: false },
  { to: '/teacher/notices', key: 'nav.notices', fallback: 'Notices', icon: Megaphone, exact: false },
  { to: '/teacher/reports', key: 'nav.reports', fallback: 'Reports', icon: BarChart3, exact: false },
  { to: '/teacher/me', key: 'nav.me', fallback: 'Profile & Leave', icon: UserCircle2, exact: false },
];

export function TeacherWorkspaceShell({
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
  const { profile } = useAuth();
  const { tenant, activeTeacherId, profiles } = useWorkspace();
  const { locale, setLocale, t } = useTeacherI18n();

  const activeTeacher =
    profiles.find((p) => p.id === activeTeacherId) ?? profile;
  const teacherLabel = activeTeacher
    ? `${activeTeacher.first_name} ${activeTeacher.last_name}`.trim()
    : 'Faculty Member';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Teacher Portal · ${tenant?.name ?? 'School Workspace'} · ${teacherLabel}`}
        title={title}
        description={description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Workspace Language"
              className="inline-flex items-center rounded-lg border border-border bg-card p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => setLocale('en')}
                className={cn(
                  'rounded-md px-2 py-1 font-medium transition-colors',
                  locale === 'en'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLocale('sw')}
                className={cn(
                  'rounded-md px-2 py-1 font-medium transition-colors',
                  locale === 'sw'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                SW
              </button>
            </div>
            {actions}
          </div>
        }
      />

      <nav
        aria-label="Teacher Portal Navigation"
        className="flex flex-wrap items-center gap-1 border-b border-border pb-2"
      >
        {TEACHER_NAV_TABS.map((tab) => {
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
              {locale === 'sw' ? t(tab.key) : tab.fallback}
            </Link>
          );
        })}
      </nav>

      {children}
    </div>
  );
}
