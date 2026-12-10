import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  GraduationCap,
  LayoutGrid,
  List,
  MessageSquareText,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/common/StatCard';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { downloadCsv, downloadXlsx } from '@/lib/export';
import {
  fetchClassroomAttendance,
  fetchTeacherClassRosters,
  listAssessments,
  listAssessmentScores,
  listStudentBehaviorNotes,
} from '@/lib/portalsApi';
import { getClassConsolidatedResults } from '@/lib/teacherPortalApi';
import type {
  Assessment,
  AssessmentScore,
  StudentAttendanceRecord,
  StudentBehaviorNote,
  TeacherClassRoster,
} from '@/types/types';
import { TeacherWorkspaceShell } from './TeacherWorkspaceShell';

type ConsolidatedResults = Awaited<ReturnType<typeof getClassConsolidatedResults>>;

export default function TeacherReportsPage() {
  const { tenant, activeTeacherId, isAdmin, isPlatformAdmin } = useWorkspace();
  const { profile } = useAuth();

  const [rosters, setRosters] = useState<TeacherClassRoster[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [activeReport, setActiveReport] = useState<
    'attendance' | 'assessments' | 'pastoral' | 'consolidated'
  >('attendance');
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [attendanceRecords, setAttendanceRecords] = useState<StudentAttendanceRecord[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>('');
  const [scores, setScores] = useState<AssessmentScore[]>([]);
  const [behaviorNotes, setBehaviorNotes] = useState<StudentBehaviorNote[]>([]);
  const [consolidated, setConsolidated] = useState<ConsolidatedResults | null>(null);
  const [loading, setLoading] = useState(true);

  const schoolId = tenant?.id ?? '';
  const teacherId = activeTeacherId ?? profile?.id ?? '';

  useEffect(() => {
    if (!schoolId || !teacherId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetchTeacherClassRosters({
        schoolId,
        teacherId,
        includeAllForAdmin: (isAdmin || isPlatformAdmin) && teacherId === profile?.id,
      }),
      listAssessments({ schoolId }),
      listStudentBehaviorNotes({ schoolId }),
    ])
      .then(([r, allAssessments, allNotes]) => {
        if (cancelled) return;
        setRosters(r);
        if (r.length > 0) {
          setSelectedClassId((prev) =>
            prev && r.some((c) => c.classroom_id === prev) ? prev : r[0].classroom_id
          );
        }
        const classIds = new Set(r.map((c) => c.classroom_id));
        setAssessments(allAssessments.filter((a) => classIds.has(a.classroom_id)));
        const studentIds = new Set(r.flatMap((c) => c.students.map((s) => s.student_id)));
        setBehaviorNotes(allNotes.filter((n) => studentIds.has(n.student_id)));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [schoolId, teacherId, isAdmin, isPlatformAdmin, profile?.id]);

  const activeRoster = useMemo(
    () => rosters.find((c) => c.classroom_id === selectedClassId) ?? rosters[0] ?? null,
    [rosters, selectedClassId]
  );

  const classAssessments = useMemo(
    () => assessments.filter((a) => !activeRoster || a.classroom_id === activeRoster.classroom_id),
    [assessments, activeRoster]
  );

  useEffect(() => {
    if (classAssessments.length > 0) {
      setSelectedAssessmentId((prev) =>
        classAssessments.some((a) => a.id === prev) ? prev : classAssessments[0].id
      );
    } else {
      setSelectedAssessmentId('');
    }
  }, [classAssessments]);

  useEffect(() => {
    if (!schoolId || !activeRoster) {
      setAttendanceRecords([]);
      setConsolidated(null);
      return;
    }
    let cancelled = false;
    Promise.all([
      fetchClassroomAttendance({
        schoolId,
        classroomId: activeRoster.classroom_id,
      }),
      activeRoster.is_class_teacher
        ? getClassConsolidatedResults({
            schoolId,
            classroomId: activeRoster.classroom_id,
            students: activeRoster.students,
          }).catch(() => null)
        : Promise.resolve(null),
    ]).then(([rows, cons]) => {
      if (!cancelled) {
        setAttendanceRecords(rows);
        setConsolidated(cons);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [schoolId, activeRoster]);

  useEffect(() => {
    if (!schoolId || !selectedAssessmentId) {
      setScores([]);
      return;
    }
    let cancelled = false;
    listAssessmentScores({ schoolId, assessmentId: selectedAssessmentId }).then((rows) => {
      if (!cancelled) setScores(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [schoolId, selectedAssessmentId]);

  const attendanceRows = useMemo(() => {
    if (!activeRoster) return [];
    return activeRoster.students.map((st) => {
      const records = attendanceRecords.filter((r) => r.student_id === st.student_id);
      const present = records.filter((r) => r.status === 'PRESENT').length;
      const late = records.filter((r) => r.status === 'LATE').length;
      const excused = records.filter((r) => r.status === 'EXCUSED').length;
      const absent = records.filter((r) => r.status === 'ABSENT').length;
      const total = records.length;
      const rate = total > 0 ? Math.round(((present + late) / total) * 100) : null;
      return {
        student_id: st.student_id,
        admission_number: st.admission_number,
        name: `${st.first_name} ${st.last_name}`.trim(),
        present,
        late,
        excused,
        absent,
        total,
        rate,
      };
    });
  }, [activeRoster, attendanceRecords]);

  const activeAssessment = useMemo(
    () => classAssessments.find((a) => a.id === selectedAssessmentId) ?? null,
    [classAssessments, selectedAssessmentId]
  );

  const assessmentRows = useMemo(() => {
    if (!activeRoster || !activeAssessment) return [];
    const byStudent = new Map(scores.map((s) => [s.student_id, s]));
    return activeRoster.students.map((st) => {
      const sc = byStudent.get(st.student_id);
      const numericScore = sc?.score ?? null;
      const percent =
        numericScore !== null && activeAssessment.max_score > 0
          ? Math.round((numericScore / activeAssessment.max_score) * 100)
          : null;
      return {
        student_id: st.student_id,
        admission_number: st.admission_number,
        name: `${st.first_name} ${st.last_name}`.trim(),
        score: numericScore,
        maxScore: activeAssessment.max_score,
        percent,
        gradeSymbol: sc?.grade_symbol ?? '—',
        remarks: sc?.remarks ?? '',
      };
    });
  }, [activeRoster, activeAssessment, scores]);

  const classBehaviorNotes = useMemo(() => {
    if (!activeRoster) return behaviorNotes;
    const ids = new Set(activeRoster.students.map((s) => s.student_id));
    return behaviorNotes.filter((n) => ids.has(n.student_id));
  }, [activeRoster, behaviorNotes]);

  const overallAttendanceRate = useMemo(() => {
    const withData = attendanceRows.filter((r) => r.rate !== null);
    if (withData.length === 0) return '—';
    const avg = Math.round(withData.reduce((sum, r) => sum + (r.rate ?? 0), 0) / withData.length);
    return `${avg}%`;
  }, [attendanceRows]);

  const averageAssessmentPercent = useMemo(() => {
    const graded = assessmentRows.filter((r) => r.percent !== null);
    if (graded.length === 0) return '—';
    const avg = Math.round(graded.reduce((sum, r) => sum + (r.percent ?? 0), 0) / graded.length);
    return `${avg}%`;
  }, [assessmentRows]);

  const handleExport = (format: 'csv' | 'xlsx') => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    if (activeReport === 'attendance') {
      const cols = [
        { header: 'Admission #', value: (r: (typeof attendanceRows)[number]) => r.admission_number },
        { header: 'Learner', value: (r: (typeof attendanceRows)[number]) => r.name },
        { header: 'Present', value: (r: (typeof attendanceRows)[number]) => r.present },
        { header: 'Late', value: (r: (typeof attendanceRows)[number]) => r.late },
        { header: 'Excused', value: (r: (typeof attendanceRows)[number]) => r.excused },
        { header: 'Absent', value: (r: (typeof attendanceRows)[number]) => r.absent },
        { header: 'Total Sessions', value: (r: (typeof attendanceRows)[number]) => r.total },
        { header: 'Attendance Rate (%)', value: (r: (typeof attendanceRows)[number]) => r.rate ?? '' },
      ];
      if (format === 'xlsx') {
        downloadXlsx(`teacher-attendance-report-${dateStamp}.xlsx`, 'Attendance', cols, attendanceRows);
      } else {
        downloadCsv(`teacher-attendance-report-${dateStamp}.csv`, cols, attendanceRows);
      }
      return;
    }
    if (activeReport === 'assessments') {
      const cols = [
        { header: 'Admission #', value: (r: (typeof assessmentRows)[number]) => r.admission_number },
        { header: 'Learner', value: (r: (typeof assessmentRows)[number]) => r.name },
        { header: 'Score', value: (r: (typeof assessmentRows)[number]) => r.score ?? '' },
        { header: 'Max Score', value: (r: (typeof assessmentRows)[number]) => r.maxScore },
        { header: 'Percent (%)', value: (r: (typeof assessmentRows)[number]) => r.percent ?? '' },
        { header: 'Grade', value: (r: (typeof assessmentRows)[number]) => r.gradeSymbol },
        { header: 'Remarks', value: (r: (typeof assessmentRows)[number]) => r.remarks },
      ];
      if (format === 'xlsx') {
        downloadXlsx(`teacher-assessment-report-${dateStamp}.xlsx`, 'Assessments', cols, assessmentRows);
      } else {
        downloadCsv(`teacher-assessment-report-${dateStamp}.csv`, cols, assessmentRows);
      }
      return;
    }
    if (activeReport === 'consolidated' && consolidated) {
      const cols = [
        { header: 'Admission #', value: (r: ConsolidatedResults['rows'][number]) => r.admission_number },
        { header: 'Learner', value: (r: ConsolidatedResults['rows'][number]) => r.student_name },
        ...consolidated.subjectColumns.map((c) => ({
          header: `${c.subject_name} (%)`,
          value: (r: ConsolidatedResults['rows'][number]) => r.bySubject[c.subject_id] ?? '',
        })),
        { header: 'Overall Avg (%)', value: (r: ConsolidatedResults['rows'][number]) => r.overallPercent ?? '' },
      ];
      if (format === 'xlsx') {
        downloadXlsx(`teacher-consolidated-report-${dateStamp}.xlsx`, 'Consolidated', cols, consolidated.rows);
      } else {
        downloadCsv(`teacher-consolidated-report-${dateStamp}.csv`, cols, consolidated.rows);
      }
      return;
    }
    const cols = [
      { header: 'Date', value: (r: StudentBehaviorNote) => r.incident_date },
      { header: 'Learner', value: (r: StudentBehaviorNote) => r.student_name ?? '' },
      { header: 'Category', value: (r: StudentBehaviorNote) => r.category },
      { header: 'Title', value: (r: StudentBehaviorNote) => r.title },
      { header: 'Details', value: (r: StudentBehaviorNote) => r.notes },
    ];
    if (format === 'xlsx') {
      downloadXlsx(`teacher-pastoral-report-${dateStamp}.xlsx`, 'Pastoral', cols, classBehaviorNotes);
    } else {
      downloadCsv(`teacher-pastoral-report-${dateStamp}.csv`, cols, classBehaviorNotes);
    }
  };

  return (
    <TeacherWorkspaceShell
      title="Class & Academic Reports"
      description="Inspect attendance trends, assessment performance breakdowns, consolidated term reports, and pastoral remarks with safe XLSX/CSV export."
      actions={
        <div className="flex flex-wrap items-center gap-2">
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleExport('csv')}
            disabled={loading || !activeRoster}
            className="whitespace-nowrap shrink-0"
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleExport('xlsx')}
            disabled={loading || !activeRoster}
            className="whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
            Export XLSX
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Assigned Streams"
          value={rosters.length}
          hint={activeRoster ? `Viewing ${activeRoster.classroom_name}` : 'No streams'}
          icon={BarChart3}
        />
        <StatCard
          label="Class Attendance Avg"
          value={overallAttendanceRate}
          hint={`${attendanceRecords.length} roll-call marks`}
          icon={ClipboardCheck}
        />
        <StatCard
          label="Assessment Average"
          value={averageAssessmentPercent}
          hint={activeAssessment ? activeAssessment.title : 'No assessment selected'}
          icon={GraduationCap}
        />
        <StatCard
          label="Pastoral Entries"
          value={classBehaviorNotes.length}
          hint="Commendations & conduct notes"
          icon={MessageSquareText}
        />
      </div>

      <section className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'attendance' as const, label: 'Attendance Summary' },
              { id: 'assessments' as const, label: 'Assessment Performance' },
              ...(activeRoster?.is_class_teacher
                ? [{ id: 'consolidated' as const, label: 'Consolidated Term Report' }]
                : []),
              { id: 'pastoral' as const, label: 'Pastoral & Conduct' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveReport(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  activeReport === tab.id
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/50 text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {rosters.length > 0 ? (
              <Select value={activeRoster?.classroom_id ?? ''} onValueChange={setSelectedClassId}>
                <SelectTrigger className="h-8 w-48 text-xs">
                  <SelectValue placeholder="Choose class" />
                </SelectTrigger>
                <SelectContent>
                  {rosters.map((r) => (
                    <SelectItem key={r.classroom_id} value={r.classroom_id}>
                      {r.classroom_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}

            {activeReport === 'assessments' && classAssessments.length > 0 ? (
              <Select value={selectedAssessmentId} onValueChange={setSelectedAssessmentId}>
                <SelectTrigger className="h-8 w-56 text-xs">
                  <SelectValue placeholder="Choose assessment" />
                </SelectTrigger>
                <SelectContent>
                  {classAssessments.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.title} ({a.subject_name})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-muted-foreground">Compiling class reports…</p>
        ) : !activeRoster ? (
          <p className="p-6 text-sm text-muted-foreground">
            No classes are allocated to your teaching profile yet.
          </p>
        ) : activeReport === 'consolidated' && consolidated ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Admission #</th>
                  <th className="px-4 py-2.5">Learner</th>
                  {consolidated.subjectColumns.map((col) => (
                    <th key={col.subject_id} className="px-4 py-2.5 text-right">
                      {col.subject_name}
                    </th>
                  ))}
                  <th className="px-4 py-2.5 text-right">Overall Avg</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {consolidated.rows.map((row) => (
                  <tr key={row.student_id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-muted-foreground">
                      {row.admission_number}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">{row.student_name}</td>
                    {consolidated.subjectColumns.map((col) => (
                      <td
                        key={col.subject_id}
                        className="px-4 py-3 text-right tabular-nums text-foreground"
                      >
                        {row.bySubject[col.subject_id] !== null &&
                        row.bySubject[col.subject_id] !== undefined
                          ? `${row.bySubject[col.subject_id]}%`
                          : '—'}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-primary">
                      {row.overallPercent !== null ? `${row.overallPercent}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : activeReport === 'attendance' ? (
          attendanceRows.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No learners enrolled in this stream.</p>
          ) : viewMode === 'list' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Admission #</th>
                    <th className="px-4 py-2.5">Learner</th>
                    <th className="px-4 py-2.5 text-right">Present</th>
                    <th className="px-4 py-2.5 text-right">Late</th>
                    <th className="px-4 py-2.5 text-right">Excused</th>
                    <th className="px-4 py-2.5 text-right">Absent</th>
                    <th className="px-4 py-2.5 text-right">Attendance Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {attendanceRows.map((row) => (
                    <tr key={row.student_id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground tabular-nums">
                        {row.admission_number}
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">{row.name}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-foreground">
                        {row.present}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-foreground">
                        {row.late}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-foreground">
                        {row.excused}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-foreground">
                        {row.absent}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                        {row.rate !== null ? `${row.rate}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
              {attendanceRows.map((row) => (
                <div key={row.student_id} className="rounded-xl border border-border bg-background p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{row.name}</p>
                      <p className="font-mono text-xs text-muted-foreground tabular-nums">
                        {row.admission_number}
                      </p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums text-primary">
                      {row.rate !== null ? `${row.rate}%` : '—'}
                    </span>
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground tabular-nums">
                    Present {row.present} · Late {row.late} · Excused {row.excused} · Absent{' '}
                    {row.absent}
                  </p>
                </div>
              ))}
            </div>
          )
        ) : activeReport === 'assessments' ? (
          !activeAssessment ? (
            <p className="p-6 text-sm text-muted-foreground">
              No assessments published for {activeRoster.classroom_name} yet.
            </p>
          ) : viewMode === 'list' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Admission #</th>
                    <th className="px-4 py-2.5">Learner</th>
                    <th className="px-4 py-2.5 text-right">Score</th>
                    <th className="px-4 py-2.5 text-right">Percent</th>
                    <th className="px-4 py-2.5">Grade</th>
                    <th className="px-4 py-2.5">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {assessmentRows.map((row) => (
                    <tr key={row.student_id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground tabular-nums">
                        {row.admission_number}
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">{row.name}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-foreground">
                        {row.score !== null ? `${row.score} / ${row.maxScore}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                        {row.percent !== null ? `${row.percent}%` : '—'}
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">{row.gradeSymbol}</td>
                      <td className="px-4 py-3 text-muted-foreground">{row.remarks || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
              {assessmentRows.map((row) => (
                <div key={row.student_id} className="rounded-xl border border-border bg-background p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{row.name}</p>
                      <p className="font-mono text-xs text-muted-foreground tabular-nums">
                        {row.admission_number}
                      </p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums text-primary">
                      {row.percent !== null ? `${row.percent}% (${row.gradeSymbol})` : '—'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                    Score: {row.score !== null ? `${row.score} / ${row.maxScore}` : 'Not graded'}
                  </p>
                  {row.remarks ? (
                    <p className="mt-1 text-xs text-muted-foreground">{row.remarks}</p>
                  ) : null}
                </div>
              ))}
            </div>
          )
        ) : classBehaviorNotes.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">
            No pastoral or conduct entries recorded for {activeRoster.classroom_name}.
          </p>
        ) : viewMode === 'list' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Learner</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Title</th>
                  <th className="px-4 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {classBehaviorNotes.map((note) => (
                  <tr key={note.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                      {note.incident_date}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {note.student_name ?? 'Learner'}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-foreground">
                      {note.category}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">{note.title}</td>
                    <td className="px-4 py-3 text-muted-foreground">{note.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
            {classBehaviorNotes.map((note) => (
              <div key={note.id} className="rounded-xl border border-border bg-background p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">
                    {note.student_name} · {note.title}
                  </p>
                  <span className="text-xs font-medium text-muted-foreground">{note.category}</span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{note.notes}</p>
                <p className="mt-2 text-[11px] text-muted-foreground tabular-nums">
                  {note.incident_date}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </TeacherWorkspaceShell>
  );
}
