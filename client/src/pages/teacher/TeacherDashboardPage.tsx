import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BellRing,
  BookOpen,
  CalendarClock,
  CheckSquare,
  ClipboardCheck,
  ExternalLink,
  FileText,
  GraduationCap,
  Megaphone,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { StatCard } from '@/components/common/StatCard';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { fetchTeacherClassRosters } from '@/lib/portalsApi';
import { useTeacherI18n } from '@/lib/teacherI18n';
import {
  createTeachingNote,
  deleteTeachingNote,
  getTeacherTodayDashboard,
  listTeachingNotes,
} from '@/lib/teacherPortalApi';
import type { TeacherClassRoster, TeacherTodayDashboard, TeachingNote } from '@/types/types';
import { TeacherWorkspaceShell } from './TeacherWorkspaceShell';

export default function TeacherDashboardPage() {
  const navigate = useNavigate();
  const { tenant, activeTeacherId, isAdmin, isPlatformAdmin } = useWorkspace();
  const { profile } = useAuth();
  const { t, formatDate } = useTeacherI18n();

  const [rosters, setRosters] = useState<TeacherClassRoster[]>([]);
  const [today, setToday] = useState<TeacherTodayDashboard | null>(null);
  const [notes, setNotes] = useState<TeachingNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);

  const [findLearnerOpen, setFindLearnerOpen] = useState(false);
  const [learnerQuery, setLearnerQuery] = useState('');

  const [noteOpen, setNoteOpen] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteClassroomId, setNoteClassroomId] = useState('ALL');
  const [noteSubjectId, setNoteSubjectId] = useState('ALL');
  const [noteBody, setNoteBody] = useState('');
  const [noteResourceUrl, setNoteResourceUrl] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const schoolId = tenant?.id ?? '';
  const teacherId = activeTeacherId ?? profile?.id ?? '';

  const loadWorkspace = useCallback(async () => {
    if (!schoolId || !teacherId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const r = await fetchTeacherClassRosters({
        schoolId,
        teacherId,
        includeAllForAdmin: (isAdmin || isPlatformAdmin) && teacherId === profile?.id,
      });
      setRosters(r);
      const [dash, noteList] = await Promise.all([
        getTeacherTodayDashboard({
          schoolId,
          teacherId,
          rosters: r,
        }),
        listTeachingNotes({ schoolId, teacherId }).catch(() => [] as TeachingNote[]),
      ]);
      setToday(dash);
      setNotes(noteList);
    } finally {
      setLoading(false);
      setRetrying(false);
    }
  }, [schoolId, teacherId, isAdmin, isPlatformAdmin, profile?.id]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const totalStudents = useMemo(() => {
    const seen = new Set<string>();
    rosters.forEach((r) => r.students.forEach((s) => seen.add(s.student_id)));
    return seen.size;
  }, [rosters]);

  const subjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    rosters.forEach((r) => r.subjects.forEach((s) => map.set(s.subject_id, s.subject_name)));
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [rosters]);

  const searchableLearners = useMemo(() => {
    const q = learnerQuery.trim().toLowerCase();
    const list: Array<{
      student_id: string;
      full_name: string;
      admission_number: string;
      classroom_id: string;
      classroom_name: string;
    }> = [];
    for (const r of rosters) {
      for (const st of r.students) {
        const fullName = `${st.first_name} ${st.last_name}`.trim();
        if (
          !q ||
          fullName.toLowerCase().includes(q) ||
          st.admission_number.toLowerCase().includes(q) ||
          r.classroom_name.toLowerCase().includes(q)
        ) {
          list.push({
            student_id: st.student_id,
            full_name: fullName,
            admission_number: st.admission_number,
            classroom_id: r.classroom_id,
            classroom_name: r.classroom_name,
          });
        }
      }
    }
    return list.slice(0, 20);
  }, [rosters, learnerQuery]);

  const handleRetryWidget = () => {
    setRetrying(true);
    void loadWorkspace();
  };

  const handleCreateNote = async () => {
    if (!schoolId || !teacherId) return;
    setSavingNote(true);
    try {
      const selectedRoster = rosters.find((r) => r.classroom_id === noteClassroomId);
      await createTeachingNote({
        schoolId,
        branchId: selectedRoster?.branch_id ?? null,
        teacherId,
        classroomId: noteClassroomId === 'ALL' ? null : noteClassroomId,
        subjectId: noteSubjectId === 'ALL' ? null : noteSubjectId,
        title: noteTitle,
        body: noteBody,
        resourceUrl: noteResourceUrl || null,
      });
      setNoteTitle('');
      setNoteBody('');
      setNoteResourceUrl('');
      setNoteOpen(false);
      const updated = await listTeachingNotes({ schoolId, teacherId });
      setNotes(updated);
      toast.success('Teaching note shared');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save teaching note');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!schoolId || !teacherId) return;
    try {
      await deleteTeachingNote({ schoolId, noteId, teacherId });
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      toast.success('Teaching note removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to remove teaching note');
    }
  };

  return (
    <TeacherWorkspaceShell
      title={t('portal.title')}
      description={t('portal.subtitle')}
      actions={
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline" className="whitespace-nowrap shrink-0">
            <Link to="/teacher/gradebook">
              <GraduationCap className="mr-1.5 h-3.5 w-3.5" />
              {t('nav.gradebook')}
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="whitespace-nowrap shrink-0">
            <Link to="/teacher/assignments">
              <BookOpen className="mr-1.5 h-3.5 w-3.5" />
              {t('nav.assignments')}
            </Link>
          </Button>
          <Button asChild size="sm" className="whitespace-nowrap shrink-0">
            <Link to="/teacher/attendance">
              <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
              {t('today.takeRegister')}
            </Link>
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Assigned Classes"
          value={rosters.length}
          hint={`${rosters.filter((r) => r.is_class_teacher).length} class-teacher stream(s)`}
          icon={BookOpen}
        />
        <StatCard
          label="Students Taught"
          value={totalStudents}
          hint="Active enrolled learners"
          icon={Users}
        />
        <StatCard
          label="Due Tasks & Cover"
          value={today?.tasks.length ?? 0}
          hint={`${today?.coverToday.length ?? 0} cover lesson(s) today`}
          icon={CheckSquare}
        />
        <StatCard
          label="Unread Notices"
          value={today?.unreadNoticesCount ?? 0}
          hint={`${today?.alerts.length ?? 0} absence alert(s) (3+ days)`}
          icon={BellRing}
        />
      </div>

      {/* Start Here Quick-Action Launchpad */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Start here
          </p>
          <span className="text-xs text-muted-foreground">Pick one</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              title: 'New test / exam',
              subtitle: 'Launch multi-class exam session',
              to: '/teacher/gradebook?newSession=1',
              icon: Plus,
            },
            {
              title: 'Assign homework',
              subtitle: 'Send coursework to a class',
              to: '/teacher/assignments',
              icon: BookOpen,
            },
            {
              title: 'Enter marks',
              subtitle: 'Record or import assessment scores',
              to: '/teacher/gradebook',
              icon: GraduationCap,
            },
            {
              title: 'Mark register',
              subtitle: 'Take today’s attendance',
              to: '/teacher/attendance',
              icon: ClipboardCheck,
            },
            {
              title: 'Send a message',
              subtitle: 'Reach parents or view notices',
              to: '/teacher/notices',
              icon: MessageSquare,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                to={item.to}
                className="group flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5 transition-colors hover:border-primary/40 hover:bg-muted/20"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{item.title}</p>
                    <p className="text-xs text-muted-foreground">{item.subtitle}</p>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setNoteOpen(true)}
            className="group flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5 text-left transition-colors hover:border-primary/40 hover:bg-muted/20"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-primary">
                <Share2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Share teaching notes</p>
                <p className="text-xs text-muted-foreground">Notes, handouts & reading links</p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-medium text-muted-foreground">
          <Link to="/teacher/timetable" className="inline-flex items-center gap-1 hover:text-primary">
            Timetable <ArrowRight className="h-3 w-3" />
          </Link>
          <Link to="/teacher/planning" className="inline-flex items-center gap-1 hover:text-primary">
            Lesson plans <ArrowRight className="h-3 w-3" />
          </Link>
          <Link to="/teacher/gradebook" className="inline-flex items-center gap-1 hover:text-primary">
            Grading <ArrowRight className="h-3 w-3" />
          </Link>
          <button
            type="button"
            onClick={() => setFindLearnerOpen(true)}
            className="inline-flex items-center gap-1 hover:text-primary"
          >
            Find a learner <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </section>

      {/* Next / Current Lesson Hero Card */}
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('today.nextLesson')} · {today ? formatDate(today.date) : ''}
            </p>
            {loading ? (
              <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
            ) : today?.widgetErrors.timetable ? (
              <div className="flex items-center gap-3 text-sm text-amber-700 dark:text-amber-300">
                <span>{today.widgetErrors.timetable}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleRetryWidget}
                  disabled={retrying}
                  className="h-7 px-2.5 text-xs"
                >
                  <RefreshCw className="mr-1 h-3 w-3" />
                  {t('today.retry')}
                </Button>
              </div>
            ) : today?.nextLesson ? (
              <>
                <h2 className="text-lg font-semibold text-foreground">
                  {today.nextLesson.subject_name} · {today.nextLesson.classroom_name}
                </h2>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {today.nextLesson.period_name} ({today.nextLesson.start_time}–
                  {today.nextLesson.end_time}) · {today.nextLesson.room_name ?? 'Classroom'} ·
                  Register: {today.nextLesson.register_status}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                No timetable slot scheduled next. Open any stream from your class list below.
              </p>
            )}
          </div>

          {today?.nextLesson ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild size="sm" className="whitespace-nowrap shrink-0">
                <Link
                  to={`/teacher/attendance?classroom=${today.nextLesson.classroom_id}&entry=${today.nextLesson.timetable_entry_id}`}
                >
                  <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
                  {t('today.takeRegister')}
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="whitespace-nowrap shrink-0">
                <Link to="/teacher/planning">{t('nav.planning')}</Link>
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Tasks + Cover + Today Schedule + Teaching Notes */}
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold text-foreground">{t('today.tasks')}</h2>
              </div>
              <Link
                to="/teacher/timetable"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
              >
                Weekly timetable <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {today?.widgetErrors.tasks ? (
              <div className="flex items-center justify-between p-5 text-sm text-amber-700 dark:text-amber-300">
                <span>{today.widgetErrors.tasks}</span>
                <Button type="button" size="sm" variant="outline" onClick={handleRetryWidget}>
                  {t('today.retry')}
                </Button>
              </div>
            ) : loading ? (
              <p className="p-5 text-sm text-muted-foreground">{t('common.loading')}</p>
            ) : (today?.tasks.length ?? 0) === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">
                All registers, marks, and approvals are up to date.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {today?.tasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-muted/20"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-foreground">{task.title}</p>
                        {task.priority === 'HIGH' ? (
                          <Badge variant="outline" className="text-[10px]">
                            Priority
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted-foreground">{task.subtitle}</p>
                    </div>
                    <Link
                      to={task.href}
                      className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                    >
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {(today?.todayLessons.length ?? 0) > 0 ? (
              <div className="border-t border-border">
                <div className="flex items-center gap-2 bg-muted/20 px-5 py-2.5 text-xs font-medium text-muted-foreground">
                  <CalendarClock className="h-3.5 w-3.5" />
                  Today&apos;s Scheduled Lessons ({today?.todayLessons.length})
                </div>
                <div className="divide-y divide-border">
                  {today?.todayLessons.map((lesson) => (
                    <div
                      key={lesson.timetable_entry_id}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-sm"
                    >
                      <div>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {lesson.start_time}–{lesson.end_time}
                        </span>
                        <span className="ml-2 font-medium text-foreground">
                          {lesson.subject_name}
                        </span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          {lesson.classroom_name} · {lesson.room_name ?? 'Classroom'}
                        </span>
                      </div>
                      <Link
                        to={`/teacher/attendance?classroom=${lesson.classroom_id}&entry=${lesson.timetable_entry_id}`}
                        className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                      >
                        Register
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {/* Teaching Notes & Shared Resources */}
          <section className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Teaching Notes ({notes.length})
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Revision sheets, practical guides, and reference links shared with streams
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setNoteOpen(true)}
                className="h-8 px-2.5 text-xs whitespace-nowrap shrink-0"
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                New note
              </Button>
            </div>
            {notes.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm font-medium text-foreground">No teaching notes shared yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Share worked examples or revision links for your classes.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-3"
                  onClick={() => setNoteOpen(true)}
                >
                  Share first note
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {notes.map((n) => (
                  <li key={n.id} className="flex items-start justify-between gap-4 px-5 py-3.5">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-foreground">{n.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {n.classroom_name ?? 'All assigned classes'} · {n.subject_name ?? 'General'} ·{' '}
                        <span className="tabular-nums">{n.created_at.slice(0, 10)}</span>
                      </p>
                      <p className="text-xs text-foreground/90">{n.body}</p>
                      {n.resource_url ? (
                        <a
                          href={n.resource_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          Open resource link <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleDeleteNote(n.id)}
                      className="h-7 w-7 shrink-0 p-0 text-muted-foreground hover:text-red-600"
                      aria-label={`Delete ${n.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Alerts + Duties + Notices */}
        <div className="space-y-6">
          <section className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <h2 className="text-sm font-semibold text-foreground">{t('today.alerts')}</h2>
              </div>
            </div>
            {today?.widgetErrors.alerts ? (
              <div className="flex items-center justify-between p-4 text-xs text-amber-700 dark:text-amber-300">
                <span>{today.widgetErrors.alerts}</span>
                <Button type="button" size="sm" variant="ghost" onClick={handleRetryWidget}>
                  {t('today.retry')}
                </Button>
              </div>
            ) : (today?.alerts.length ?? 0) === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">
                No learners with 3+ consecutive absences in your streams.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {today?.alerts.map((al) => (
                  <li key={al.student_id} className="flex items-center justify-between gap-2 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-foreground">{al.student_name}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {al.classroom_name} · {al.consecutive_absences} consecutive absences
                      </p>
                    </div>
                    <Link
                      to={`/teacher/classes/${al.classroom_id}/students/${al.student_id}`}
                      className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                    >
                      Profile
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card">
            <div className="flex items-center gap-2 border-b border-border px-5 py-3.5">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">{t('today.duties')}</h2>
            </div>
            {today?.widgetErrors.duties ? (
              <div className="flex items-center justify-between p-4 text-xs text-amber-700 dark:text-amber-300">
                <span>{today.widgetErrors.duties}</span>
                <Button type="button" size="sm" variant="ghost" onClick={handleRetryWidget}>
                  {t('today.retry')}
                </Button>
              </div>
            ) : (today?.duties.length ?? 0) === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">No extra duties assigned today.</p>
            ) : (
              <ul className="divide-y divide-border">
                {today?.duties.map((duty) => (
                  <li key={duty.id} className="px-4 py-2.5 text-xs">
                    <span className="font-semibold text-foreground">{duty.role}</span>
                    {duty.duty_label || duty.department_name ? (
                      <span className="ml-1.5 text-muted-foreground">
                        · {duty.duty_label ?? duty.department_name}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold text-foreground">{t('today.notices')}</h2>
              </div>
              <Link to="/teacher/notices" className="text-xs font-medium text-primary hover:underline">
                View all
              </Link>
            </div>
            {today?.widgetErrors.notices ? (
              <div className="flex items-center justify-between p-4 text-xs text-amber-700 dark:text-amber-300">
                <span>{today.widgetErrors.notices}</span>
                <Button type="button" size="sm" variant="ghost" onClick={handleRetryWidget}>
                  {t('today.retry')}
                </Button>
              </div>
            ) : (today?.recentNotices.length ?? 0) === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">No notices published yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {today?.recentNotices.slice(0, 3).map((n) => (
                  <div key={n.id} className="space-y-0.5 p-4">
                    <p className="text-xs font-semibold text-foreground">{n.title}</p>
                    <p className="line-clamp-2 text-xs text-muted-foreground">{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">My Teaching Classes</h2>
            <p className="text-xs text-muted-foreground">
              Structured overview of streams and subjects assigned to you
            </p>
          </div>
          <Link
            to="/teacher/classes"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
          >
            View rosters <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {rosters.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">
            No subject allocations or timetable lessons are assigned yet for this account.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Class Stream</th>
                  <th className="px-4 py-2.5">Campus</th>
                  <th className="px-4 py-2.5">Subjects Taught</th>
                  <th className="px-4 py-2.5 text-right">Learners</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rosters.map((cls) => (
                  <tr key={cls.classroom_id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-medium text-foreground">
                      {cls.classroom_name}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        · {cls.grade_level_name}
                      </span>
                      {cls.is_class_teacher ? (
                        <Badge variant="outline" className="ml-2 text-[10px]">
                          Class Teacher
                        </Badge>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{cls.branch_name}</td>
                    <td className="px-4 py-3 text-foreground">
                      {cls.subjects.map((s) => `${s.subject_name} (${s.lessons_per_week}/wk)`).join(' · ')}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums text-foreground">
                      {cls.students.length} / {cls.capacity}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-3">
                        <Link
                          to={`/teacher/attendance?classroom=${cls.classroom_id}`}
                          className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                        >
                          Attendance
                        </Link>
                        <Link
                          to={`/teacher/gradebook?classroom=${cls.classroom_id}`}
                          className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                        >
                          Grading
                        </Link>
                        <Link
                          to={`/teacher/assignments?classroom=${cls.classroom_id}`}
                          className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                        >
                          Assignments
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Find a Learner Dialog */}
      <Dialog open={findLearnerOpen} onOpenChange={setFindLearnerOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Find a learner</DialogTitle>
            <DialogDescription>
              Search your assigned streams by learner name or admission number to jump to their profile.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={learnerQuery}
                onChange={(e) => setLearnerQuery(e.target.value)}
                placeholder="Type learner name or admission number…"
                className="pl-9"
              />
            </div>
            <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border">
              {searchableLearners.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">No matching learners found.</p>
              ) : (
                searchableLearners.map((st) => (
                  <button
                    key={`${st.classroom_id}-${st.student_id}`}
                    type="button"
                    onClick={() => {
                      setFindLearnerOpen(false);
                      navigate(`/teacher/classes/${st.classroom_id}/students/${st.student_id}`);
                    }}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm hover:bg-muted/30"
                  >
                    <div>
                      <p className="font-medium text-foreground">{st.full_name}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {st.admission_number} · {st.classroom_name}
                      </p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Share Teaching Notes Dialog */}
      <Dialog open={noteOpen} onOpenChange={setNoteOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Share teaching notes</DialogTitle>
            <DialogDescription>
              Publish a study note, revision outline, or safe reference link for your learners and stream.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="teaching-note-title" className="text-xs font-medium text-foreground">
                Title
              </label>
              <Input
                id="teaching-note-title"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="e.g. Quadratic Factorization Worked Examples"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Class Stream</label>
                <Select value={noteClassroomId} onValueChange={setNoteClassroomId}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All assigned streams</SelectItem>
                    {rosters.map((r) => (
                      <SelectItem key={r.classroom_id} value={r.classroom_id}>
                        {r.classroom_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Subject</label>
                <Select value={noteSubjectId} onValueChange={setNoteSubjectId}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">General</SelectItem>
                    {subjectOptions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="teaching-note-body" className="text-xs font-medium text-foreground">
                Notes & instructions
              </label>
              <Textarea
                id="teaching-note-body"
                rows={4}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Key formulas, worked steps, or practice questions…"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="teaching-note-url" className="text-xs font-medium text-foreground">
                External link (optional, https://)
              </label>
              <Input
                id="teaching-note-url"
                value={noteResourceUrl}
                onChange={(e) => setNoteResourceUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setNoteOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleCreateNote()}
              disabled={savingNote || !noteTitle.trim() || !noteBody.trim()}
            >
              {savingNote ? 'Sharing…' : 'Share note'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TeacherWorkspaceShell>
  );
}

