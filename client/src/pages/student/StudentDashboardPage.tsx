import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookCheck,
  BookMarked,
  CalendarCheck,
  CalendarClock,
  ExternalLink,
  FileText,
  GraduationCap,
  Megaphone,
} from 'lucide-react';
import { StatCard } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { fetchStudentPortalSnapshot } from '@/lib/portalsApi';
import { getParentChildTimetable } from '@/lib/timetableApi';
import { formatDate } from '@/lib/format';
import type {
  ParentChildTimetableResponse,
  StudentPortalSnapshot,
  WeekdayKey,
} from '@/types/types';
import { StudentWorkspaceShell } from './StudentWorkspaceShell';

function getTodayWeekdayKey(): WeekdayKey {
  const idx = new Date().getDay();
  const map: Record<number, WeekdayKey> = {
    1: 'MONDAY',
    2: 'TUESDAY',
    3: 'WEDNESDAY',
    4: 'THURSDAY',
    5: 'FRIDAY',
    6: 'SATURDAY',
  };
  return map[idx] ?? 'MONDAY';
}

const WEEKDAY_LABEL: Record<WeekdayKey, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
};

export default function StudentDashboardPage() {
  const { tenant, student } = useWorkspace();
  const [snapshot, setSnapshot] = useState<StudentPortalSnapshot | null>(null);
  const [timetable, setTimetable] = useState<ParentChildTimetableResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const schoolId = tenant?.id ?? student?.tenant_id ?? '';
  const studentId = student?.id ?? '';

  useEffect(() => {
    if (!schoolId || !student) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetchStudentPortalSnapshot({ schoolId, student }),
      getParentChildTimetable(student.id, { schoolId }).catch(() => null),
    ])
      .then(([snap, tt]) => {
        if (cancelled) return;
        setSnapshot(snap);
        setTimetable(tt);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [schoolId, student, studentId]);

  const todayKey = getTodayWeekdayKey();
  const todaysLessons = useMemo(() => {
    if (!timetable) return [];
    return [...timetable.entries]
      .filter((e) => e.dayOfWeek === todayKey)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [timetable, todayKey]);

  const pendingAssignments = useMemo(
    () =>
      (snapshot?.academics.assignments ?? []).filter(
        (a) => a.submission_status === 'PENDING'
      ),
    [snapshot]
  );

  const attendancePct =
    snapshot?.academics.attendanceSummary.attendanceRatePercent !== null &&
    snapshot?.academics.attendanceSummary.attendanceRatePercent !== undefined
      ? `${snapshot.academics.attendanceSummary.attendanceRatePercent}%`
      : '—';

  const avgGradePct =
    snapshot?.academics.averageScorePercent !== null &&
    snapshot?.academics.averageScorePercent !== undefined
      ? `${snapshot.academics.averageScorePercent}%`
      : '—';

  const borrowedBooks = snapshot?.academics.librarySummary.activeLoansCount ?? 0;
  const classSummary = snapshot?.currentEnrollment
    ? `${snapshot.currentEnrollment.gradeLevel}${
        snapshot.currentEnrollment.classroomName
          ? ` · ${snapshot.currentEnrollment.classroomName}`
          : ''
      }`
    : 'Enrolled Student';

  return (
    <StudentWorkspaceShell
      title={student ? `Welcome back, ${student.first_name}` : 'Student Home'}
      description={`${classSummary} — track today's lessons, pending homework, term results, and campus life.`}
      actions={
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline" className="whitespace-nowrap shrink-0">
            <Link to="/student/timetable">
              <CalendarClock className="mr-1.5 h-3.5 w-3.5" />
              Weekly timetable
            </Link>
          </Button>
          <Button asChild size="sm" className="whitespace-nowrap shrink-0">
            <Link to="/student/assignments">
              <BookCheck className="mr-1.5 h-3.5 w-3.5" />
              My assignments
            </Link>
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Term Attendance"
          value={attendancePct}
          hint={`${snapshot?.academics.attendanceSummary.presentDays ?? 0} present · ${snapshot?.academics.attendanceSummary.absentDays ?? 0} absent`}
          icon={CalendarCheck}
        />
        <StatCard
          label="Term Average"
          value={avgGradePct}
          hint={`${snapshot?.academics.grades.filter((g) => g.score !== null).length ?? 0} graded assessments`}
          icon={GraduationCap}
        />
        <StatCard
          label="Pending Assignments"
          value={pendingAssignments.length}
          hint={`${snapshot?.academics.assignments.length ?? 0} total assigned tasks`}
          icon={BookCheck}
        />
        <StatCard
          label="Borrowed Books"
          value={borrowedBooks}
          hint={
            snapshot?.academics.librarySummary.overdueLoansCount
              ? `${snapshot.academics.librarySummary.overdueLoansCount} overdue`
              : 'Library clearance active'
          }
          icon={BookMarked}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-border bg-card lg:col-span-2">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Today&apos;s Lesson Schedule ({WEEKDAY_LABEL[todayKey]})
              </h2>
              <p className="text-xs text-muted-foreground">
                {timetable?.stream?.label ?? classSummary}
              </p>
            </div>
            <Link
              to="/student/timetable"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
            >
              Full week <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {loading ? (
            <div className="p-6 text-sm text-muted-foreground">Loading today&apos;s timetable…</div>
          ) : todaysLessons.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              No lessons scheduled for {WEEKDAY_LABEL[todayKey]}. Check the weekly timetable tab for full term classes.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Period</th>
                    <th className="px-4 py-2.5">Subject</th>
                    <th className="px-4 py-2.5">Teacher</th>
                    <th className="px-4 py-2.5">Room</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {todaysLessons.map((lesson) => (
                    <tr key={lesson.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium tabular-nums text-foreground">
                        {lesson.periodName}
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          {lesson.startTime}–{lesson.endTime}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-foreground">{lesson.subjectName}</td>
                      <td className="px-4 py-3 text-muted-foreground">{lesson.teacherName}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {lesson.roomName ?? 'Classroom'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-primary" />
              <h2 className="text-base font-semibold text-foreground">Campus &amp; Class Notices</h2>
            </div>
          </div>
          <div className="divide-y divide-border">
            {loading ? (
              <div className="p-5 text-sm text-muted-foreground">Loading notices…</div>
            ) : (snapshot?.academics.announcements ?? []).length === 0 ? (
              <div className="p-5 text-sm text-muted-foreground">
                No notices posted for your class or student portal yet.
              </div>
            ) : (
              (snapshot?.academics.announcements ?? []).slice(0, 5).map((notice) => (
                <div key={notice.id} className="space-y-1 px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-foreground">{notice.title}</p>
                    {notice.priority === 'IMPORTANT' ? (
                      <Badge variant="destructive" className="text-[10px] shrink-0">
                        Important
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">{notice.body}</p>
                  <p className="text-[11px] tabular-nums text-muted-foreground">
                    {notice.classroom_name ?? 'All Students'} ·{' '}
                    {formatDate(notice.created_at.slice(0, 10))}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Pending Homework &amp; Tasks</h2>
            <p className="text-xs text-muted-foreground">
              Open assignments due soon for {classSummary}
            </p>
          </div>
          <Link
            to="/student/assignments"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
          >
            Submit work <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        {loading ? (
          <div className="p-6 text-sm text-muted-foreground">Loading assignments…</div>
        ) : (snapshot?.academics.assignments ?? []).length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground">
            No homework assignments posted for your stream right now.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Title</th>
                  <th className="px-4 py-2.5">Subject</th>
                  <th className="px-4 py-2.5">Due Date</th>
                  <th className="px-4 py-2.5">Submission Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(snapshot?.academics.assignments ?? []).slice(0, 5).map((task) => (
                  <tr key={task.assignment_id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-medium text-foreground">{task.title}</td>
                    <td className="px-4 py-3 text-muted-foreground">{task.subject_name}</td>
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">
                      {formatDate(task.due_date)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={task.submission_status}
                        tone={
                          task.submission_status === 'REVIEWED'
                            ? 'positive'
                            : task.submission_status === 'SUBMITTED'
                              ? 'neutral'
                              : 'caution'
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to="/student/assignments"
                        className="text-xs font-medium text-primary hover:underline whitespace-nowrap"
                      >
                        {task.submission_status === 'PENDING' ? 'Open & submit' : 'View'}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <div>
              <h2 className="text-base font-semibold text-foreground">Teaching &amp; Study Notes</h2>
              <p className="text-xs text-muted-foreground">
                Revision guides and study links shared by your subject teachers
              </p>
            </div>
          </div>
          <Link
            to="/student/academics"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
          >
            All study notes <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        {loading ? (
          <div className="p-6 text-sm text-muted-foreground">Loading study notes…</div>
        ) : (snapshot?.academics.teachingNotes ?? []).length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground">
            No teaching notes or revision resources posted for your class yet.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {(snapshot?.academics.teachingNotes ?? []).slice(0, 5).map((note) => {
              const safeUrl =
                note.resource_url && /^https?:\/\//i.test(note.resource_url)
                  ? note.resource_url
                  : null;
              return (
                <div key={note.id} className="space-y-1.5 px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">{note.title}</p>
                    <Badge variant="outline" className="text-[11px]">
                      {note.subject_name ?? 'General Study'}
                    </Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">{note.body}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-muted-foreground">
                    <span className="tabular-nums">
                      {note.teacher_name ?? 'Teacher'} · {note.classroom_name ?? 'All Streams'} ·{' '}
                      {formatDate(note.created_at.slice(0, 10))}
                    </span>
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        Open resource <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </StudentWorkspaceShell>
  );
}
