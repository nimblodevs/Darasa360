import { useEffect, useState } from 'react';
import {
  Award,
  CalendarCheck,
  ExternalLink,
  FileText,
  GraduationCap,
  LayoutGrid,
  List,
  ShieldCheck,
} from 'lucide-react';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatCard } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { formatDate } from '@/lib/format';
import { fetchStudentPortalSnapshot } from '@/lib/portalsApi';
import type { StudentPortalSnapshot } from '@/types/types';
import { StudentWorkspaceShell } from './StudentWorkspaceShell';

export default function StudentAcademicsPage() {
  const { tenant, student } = useWorkspace();
  const [snapshot, setSnapshot] = useState<StudentPortalSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [sectionTab, setSectionTab] = useState<'grades' | 'attendance' | 'conduct' | 'notes'>('grades');

  const schoolId = tenant?.id ?? student?.tenant_id ?? '';
  const studentId = student?.id ?? '';

  useEffect(() => {
    if (!schoolId || !student) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchStudentPortalSnapshot({ schoolId, student })
      .then((res) => {
        if (!cancelled) setSnapshot(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [schoolId, student, studentId]);

  const att = snapshot?.academics.attendanceSummary;
  const grades = snapshot?.academics.grades ?? [];
  const attendanceRecords = snapshot?.academics.attendanceRecords ?? [];
  const behaviorNotes = snapshot?.academics.behaviorNotes ?? [];
  const teachingNotes = snapshot?.academics.teachingNotes ?? [];

  return (
    <StudentWorkspaceShell
      title="Grades & Attendance"
      description="Inspect published assessment results, subject grades, term attendance records, and pastoral commendations."
      actions={
        <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
          <Button
            type="button"
            variant={viewMode === 'list' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setViewMode('list')}
            className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <List className="mr-1 h-3.5 w-3.5" />
            List
          </Button>
          <Button
            type="button"
            variant={viewMode === 'cards' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setViewMode('cards')}
            className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <LayoutGrid className="mr-1 h-3.5 w-3.5" />
            Cards
          </Button>
        </div>
      }
    >
      {loading ? (
        <LoadingBlock label="Loading grades and attendance" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Term Average"
              value={
                snapshot?.academics.averageScorePercent !== null &&
                snapshot?.academics.averageScorePercent !== undefined
                  ? `${snapshot.academics.averageScorePercent}%`
                  : '—'
              }
              hint={`${grades.filter((g) => g.score !== null).length} graded results`}
              icon={Award}
            />
            <StatCard
              label="Attendance Rate"
              value={
                att?.attendanceRatePercent !== null && att?.attendanceRatePercent !== undefined
                  ? `${att.attendanceRatePercent}%`
                  : '—'
              }
              hint={`${att?.totalDays ?? 0} recorded school days`}
              icon={CalendarCheck}
            />
            <StatCard
              label="Days Present / Late"
              value={`${att?.presentDays ?? 0} / ${att?.lateDays ?? 0}`}
              hint={`${att?.absentDays ?? 0} absent · ${att?.excusedDays ?? 0} excused`}
              icon={GraduationCap}
            />
            <StatCard
              label="Teacher Remarks"
              value={behaviorNotes.length}
              hint="Pastoral & commendation notes"
              icon={ShieldCheck}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'grades', label: `Assessment Results (${grades.length})` },
                { id: 'attendance', label: `Attendance Log (${attendanceRecords.length})` },
                { id: 'conduct', label: `Pastoral & Conduct (${behaviorNotes.length})` },
                { id: 'notes', label: `Study Notes (${teachingNotes.length})` },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.id}
                type="button"
                size="sm"
                variant={sectionTab === tab.id ? 'default' : 'outline'}
                onClick={() => setSectionTab(tab.id)}
                className="whitespace-nowrap shrink-0"
              >
                {tab.label}
              </Button>
            ))}
          </div>

          {sectionTab === 'grades' ? (
            grades.length === 0 ? (
              <EmptyState
                title="No published assessments yet"
                description="Your term exam scores and subject grades will appear here once published by your teachers."
              />
            ) : viewMode === 'list' ? (
              <section className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">Assessment</th>
                        <th className="px-4 py-3">Subject</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Score</th>
                        <th className="px-4 py-3">Grade</th>
                        <th className="px-4 py-3">Teacher Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {grades.map((g) => (
                        <tr key={g.assessment_id} className="hover:bg-muted/20">
                          <td className="px-4 py-3 font-medium text-foreground">{g.title}</td>
                          <td className="px-4 py-3 text-muted-foreground">{g.subject_name}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{g.type}</td>
                          <td className="px-4 py-3 tabular-nums text-foreground">
                            {g.score !== null ? `${g.score} / ${g.max_score} (${g.percent}%)` : 'Pending'}
                          </td>
                          <td className="px-4 py-3">
                            {g.grade_symbol ? (
                              <StatusBadge label={g.grade_symbol} tone="positive" />
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {g.remarks ?? '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {grades.map((g) => (
                  <Card key={g.assessment_id} className="rounded-xl border border-border bg-card">
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle className="text-base">{g.title}</CardTitle>
                          <p className="text-xs text-muted-foreground">
                            {g.subject_name} · {g.type}
                          </p>
                        </div>
                        {g.grade_symbol ? (
                          <StatusBadge label={g.grade_symbol} tone="positive" />
                        ) : null}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1.5 text-sm">
                      <p className="font-semibold tabular-nums text-foreground">
                        {g.score !== null ? `${g.score} / ${g.max_score} (${g.percent}%)` : 'Pending score'}
                      </p>
                      <p className="text-xs text-muted-foreground">{g.remarks ?? 'No remark logged.'}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )
          ) : null}

          {sectionTab === 'attendance' ? (
            attendanceRecords.length === 0 ? (
              <EmptyState
                title="No attendance records yet"
                description="Daily roll calls marked by your class and subject teachers appear here."
              />
            ) : viewMode === 'list' ? (
              <section className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Class</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {attendanceRecords.map((rec) => (
                        <tr key={rec.id} className="hover:bg-muted/20">
                          <td className="px-4 py-3 font-medium tabular-nums text-foreground">
                            {formatDate(rec.attendance_date)}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {rec.classroom_name ?? 'Class'}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              label={rec.status}
                              tone={
                                rec.status === 'PRESENT'
                                  ? 'positive'
                                  : rec.status === 'LATE' || rec.status === 'EXCUSED'
                                    ? 'caution'
                                    : 'critical'
                              }
                            />
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {rec.remarks ?? '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {attendanceRecords.map((rec) => (
                  <Card key={rec.id} className="rounded-xl border border-border bg-card">
                    <CardContent className="space-y-2 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold tabular-nums text-foreground">
                          {formatDate(rec.attendance_date)}
                        </p>
                        <StatusBadge
                          label={rec.status}
                          tone={
                            rec.status === 'PRESENT'
                              ? 'positive'
                              : rec.status === 'LATE' || rec.status === 'EXCUSED'
                                ? 'caution'
                                : 'critical'
                          }
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">{rec.classroom_name ?? 'Class'}</p>
                      {rec.remarks ? (
                        <p className="text-xs text-foreground">{rec.remarks}</p>
                      ) : null}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )
          ) : null}

          {sectionTab === 'conduct' ? (
            behaviorNotes.length === 0 ? (
              <EmptyState
                title="No pastoral or commendation notes"
                description="Commendations and conduct notes logged by faculty appear here."
              />
            ) : viewMode === 'list' ? (
              <section className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Title</th>
                        <th className="px-4 py-3">Details</th>
                        <th className="px-4 py-3">Recorded By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {behaviorNotes.map((note) => (
                        <tr key={note.id} className="hover:bg-muted/20">
                          <td className="px-4 py-3 tabular-nums text-foreground">
                            {formatDate(note.incident_date)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              label={note.category}
                              tone={
                                note.category === 'COMMENDATION'
                                  ? 'positive'
                                  : note.category === 'PASTORAL'
                                    ? 'neutral'
                                    : 'caution'
                              }
                            />
                          </td>
                          <td className="px-4 py-3 font-medium text-foreground">{note.title}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{note.notes}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {note.recorded_by_name ?? 'Faculty'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {behaviorNotes.map((note) => (
                  <Card key={note.id} className="rounded-xl border border-border bg-card">
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-base">{note.title}</CardTitle>
                        <StatusBadge
                          label={note.category}
                          tone={
                            note.category === 'COMMENDATION'
                              ? 'positive'
                              : note.category === 'PASTORAL'
                                ? 'neutral'
                                : 'caution'
                          }
                        />
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2 text-xs text-muted-foreground">
                      <p className="text-sm text-foreground">{note.notes}</p>
                      <p className="tabular-nums">
                        {formatDate(note.incident_date)} · {note.recorded_by_name ?? 'Faculty'}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )
          ) : null}

          {sectionTab === 'notes' ? (
            teachingNotes.length === 0 ? (
              <EmptyState
                title="No teaching notes posted yet"
                description="Revision guides, summaries, and study links published by your teachers will appear here."
              />
            ) : viewMode === 'list' ? (
              <section className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="divide-y divide-border">
                  {teachingNotes.map((note) => {
                    const safeUrl =
                      note.resource_url && /^https?:\/\//i.test(note.resource_url)
                        ? note.resource_url
                        : null;
                    return (
                      <div key={note.id} className="space-y-1.5 px-5 py-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-primary" />
                            <h3 className="text-sm font-semibold text-foreground">{note.title}</h3>
                          </div>
                          <StatusBadge label={note.subject_name ?? 'General Study'} tone="neutral" />
                        </div>
                        <p className="text-xs leading-relaxed text-muted-foreground">{note.body}</p>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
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
              </section>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {teachingNotes.map((note) => {
                  const safeUrl =
                    note.resource_url && /^https?:\/\//i.test(note.resource_url)
                      ? note.resource_url
                      : null;
                  return (
                    <Card key={note.id} className="rounded-xl border border-border bg-card">
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle className="text-base">{note.title}</CardTitle>
                          <StatusBadge label={note.subject_name ?? 'General'} tone="neutral" />
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-2 text-xs text-muted-foreground">
                        <p className="text-sm text-foreground">{note.body}</p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="tabular-nums">
                            {note.teacher_name ?? 'Teacher'} · {formatDate(note.created_at.slice(0, 10))}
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
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )
          ) : null}
        </>
      )}
    </StudentWorkspaceShell>
  );
}
