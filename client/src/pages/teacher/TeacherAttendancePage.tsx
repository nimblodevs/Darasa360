import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  FileWarning,
  History,
  Lock,
  Save,
  Send,
  XCircle,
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
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  fetchClassroomAttendance,
  fetchTeacherClassRosters,
  saveClassroomAttendanceBatch,
} from '@/lib/portalsApi';
import {
  listAttendanceCorrections,
  lockAttendanceSession,
  openAttendanceSession,
  requestAttendanceCorrection,
  reviewAttendanceCorrection,
  saveAttendanceSessionRecords,
  submitAttendanceSession,
} from '@/lib/teacherPortalApi';
import { getMyTimetable } from '@/lib/timetableApi';
import type {
  AttendanceCorrectionRequest,
  AttendanceSession,
  AttendanceSessionType,
  AttendanceStatus,
  MyTimetableResponse,
  StudentAttendanceRecord,
  TeacherClassRoster,
} from '@/types/types';
import { TeacherWorkspaceShell } from './TeacherWorkspaceShell';

const STATUS_OPTIONS: AttendanceStatus[] = ['PRESENT', 'LATE', 'EXCUSED', 'ABSENT', 'SUSPENDED'];

const STATUS_STYLES: Record<AttendanceStatus, string> = {
  PRESENT: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
  LATE: 'border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
  EXCUSED: 'border-sky-300 bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300',
  ABSENT: 'border-red-300 bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300',
  SUSPENDED: 'border-slate-300 bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-300',
};

interface DraftMarkRow {
  status: AttendanceStatus;
  arrival_time: string;
  prefill_source: string | null;
  remarks: string;
}

export default function TeacherAttendancePage() {
  const [searchParams] = useSearchParams();
  const { tenant, activeTeacherId, isAdmin, isPlatformAdmin } = useWorkspace();
  const { profile } = useAuth();

  const [rosters, setRosters] = useState<TeacherClassRoster[]>([]);
  const [timetable, setTimetable] = useState<MyTimetableResponse | null>(null);
  const [classroomId, setClassroomId] = useState<string>(searchParams.get('classroom') ?? '');
  const [attendanceDate, setAttendanceDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [sessionType, setSessionType] = useState<AttendanceSessionType>(
    searchParams.get('entry') ? 'LESSON' : 'DAILY'
  );
  const [selectedEntryId, setSelectedEntryId] = useState<string>(searchParams.get('entry') ?? '');

  const [activeTab, setActiveTab] = useState<'register' | 'history' | 'corrections'>('register');
  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [draftMarks, setDraftMarks] = useState<Record<string, DraftMarkRow>>({});
  const [historyRecords, setHistoryRecords] = useState<StudentAttendanceRecord[]>([]);
  const [corrections, setCorrections] = useState<AttendanceCorrectionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [corrStudentId, setCorrStudentId] = useState('');
  const [corrToStatus, setCorrToStatus] = useState<AttendanceStatus>('PRESENT');
  const [corrReason, setCorrReason] = useState('');
  const [corrSubmitting, setCorrSubmitting] = useState(false);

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
      getMyTimetable({ schoolId, actorId: teacherId }).catch(() => null),
    ])
      .then(([data, tt]) => {
        if (cancelled) return;
        setRosters(data);
        setTimetable(tt);
        if (data.length > 0) {
          setClassroomId((prev) =>
            prev && data.some((c) => c.classroom_id === prev) ? prev : data[0].classroom_id
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [schoolId, teacherId, isAdmin, isPlatformAdmin, profile?.id]);

  const activeRoster = useMemo(
    () => rosters.find((c) => c.classroom_id === classroomId) ?? rosters[0] ?? null,
    [rosters, classroomId]
  );

  const classLessons = useMemo(() => {
    if (!timetable || !activeRoster) return [];
    return timetable.entries.filter((e) => e.streamId === activeRoster.classroom_id);
  }, [timetable, activeRoster]);

  useEffect(() => {
    if (sessionType === 'LESSON' && classLessons.length > 0) {
      setSelectedEntryId((prev) =>
        prev && classLessons.some((l) => l.id === prev) ? prev : classLessons[0].id
      );
    }
  }, [sessionType, classLessons]);

  useEffect(() => {
    if (!schoolId || !activeRoster) return;
    let cancelled = false;

    const loadSessionAndHistory = async () => {
      const [dayRows, allRows, corrList] = await Promise.all([
        fetchClassroomAttendance({
          schoolId,
          classroomId: activeRoster.classroom_id,
          date: attendanceDate,
        }),
        fetchClassroomAttendance({
          schoolId,
          classroomId: activeRoster.classroom_id,
        }),
        listAttendanceCorrections({
          schoolId,
          classroomId: activeRoster.classroom_id,
        }).catch(() => [] as AttendanceCorrectionRequest[]),
      ]);

      if (cancelled) return;

      let openedSession: AttendanceSession | null;
      let prefillByStudent = new Map<
        string,
        { status: AttendanceStatus; arrival_time: string | null; prefill_source: string | null; remarks: string }
      >();

      try {
        const opened = await openAttendanceSession({
          schoolId,
          branchId: activeRoster.branch_id,
          classroomId: activeRoster.classroom_id,
          date: attendanceDate,
          type: sessionType,
          timetableEntryId: sessionType === 'LESSON' ? selectedEntryId || null : null,
          openedBy: teacherId,
          students: activeRoster.students,
        });
        openedSession = opened.session;
        prefillByStudent = new Map(opened.records.map((r) => [r.student_id, r]));
      } catch {
        openedSession = null;
      }

      if (cancelled) return;
      setSession(openedSession);
      setCorrections(corrList);

      const byStudent = new Map(dayRows.map((r) => [r.student_id, r]));
      const nextDraft: Record<string, DraftMarkRow> = {};
      for (const st of activeRoster.students) {
        const existing = byStudent.get(st.student_id);
        const pre = prefillByStudent.get(st.student_id);
        nextDraft[st.student_id] = {
          status: existing?.status ?? pre?.status ?? 'PRESENT',
          arrival_time: existing?.arrival_time ?? pre?.arrival_time ?? '08:15',
          prefill_source: existing?.prefill_source ?? pre?.prefill_source ?? null,
          remarks: existing?.remarks ?? pre?.remarks ?? '',
        };
      }
      setDraftMarks(nextDraft);
      setHistoryRecords(allRows);
      if (activeRoster.students.length > 0) {
        setCorrStudentId((prev) => prev || activeRoster.students[0].student_id);
      }
    };

    void loadSessionAndHistory();

    return () => {
      cancelled = true;
    };
  }, [schoolId, activeRoster, attendanceDate, sessionType, selectedEntryId, teacherId]);

  const isLocked = session?.status === 'LOCKED';

  const handleMarkAllPresent = () => {
    if (!activeRoster || isLocked) return;
    const next: Record<string, DraftMarkRow> = {};
    for (const st of activeRoster.students) {
      const current = draftMarks[st.student_id];
      next[st.student_id] = {
        status: current?.prefill_source ? current.status : 'PRESENT',
        arrival_time: current?.arrival_time ?? '08:15',
        prefill_source: current?.prefill_source ?? null,
        remarks: current?.remarks ?? '',
      };
    }
    setDraftMarks(next);
  };

  const handleSave = async () => {
    if (!schoolId || !activeRoster || isLocked) return;
    setSaving(true);
    try {
      await saveClassroomAttendanceBatch({
        schoolId,
        branchId: activeRoster.branch_id,
        classroomId: activeRoster.classroom_id,
        attendanceDate,
        recordedBy: teacherId,
        entries: activeRoster.students.map((st) => ({
          student_id: st.student_id,
          status: draftMarks[st.student_id]?.status ?? 'PRESENT',
          remarks: draftMarks[st.student_id]?.remarks ?? '',
        })),
      });

      if (session) {
        try {
          const updatedSess = await saveAttendanceSessionRecords({
            schoolId,
            branchId: activeRoster.branch_id,
            session,
            recordedBy: teacherId,
            entries: activeRoster.students.map((st) => {
              const row = draftMarks[st.student_id];
              return {
                student_id: st.student_id,
                status: row?.status ?? 'PRESENT',
                arrival_time: row?.status === 'LATE' ? row.arrival_time || '08:15' : null,
                prefill_source: row?.prefill_source ?? null,
                remarks: row?.remarks ?? '',
              };
            }),
          });
          setSession(updatedSess);
        } catch {
          // Session sync is best-effort alongside daily register save
        }
      }

      const updatedHistory = await fetchClassroomAttendance({
        schoolId,
        classroomId: activeRoster.classroom_id,
      });
      setHistoryRecords(updatedHistory);
      toast.success(`Saved attendance for ${activeRoster.classroom_name} (${attendanceDate})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save attendance register');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitSession = async () => {
    if (!schoolId || !session) return;
    try {
      await handleSave();
      const submitted = await submitAttendanceSession({
        schoolId,
        sessionId: session.id,
        submittedBy: teacherId,
      });
      setSession(submitted);
      toast.success('Attendance register submitted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit register');
    }
  };

  const handleLockSession = async () => {
    if (!schoolId || !session) return;
    try {
      const locked = await lockAttendanceSession({
        schoolId,
        sessionId: session.id,
        actorId: teacherId,
      });
      setSession(locked);
      toast.success('Attendance session locked');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to lock session');
    }
  };

  const handleRequestCorrection = async () => {
    if (!schoolId || !session || !activeRoster || !corrStudentId) return;
    setCorrSubmitting(true);
    try {
      const st = activeRoster.students.find((s) => s.student_id === corrStudentId);
      const currentStatus = draftMarks[corrStudentId]?.status ?? 'ABSENT';
      await requestAttendanceCorrection({
        schoolId,
        sessionId: session.id,
        requestedBy: teacherId,
        reason: corrReason,
        changes: [
          {
            student_id: corrStudentId,
            student_name: st ? `${st.first_name} ${st.last_name}`.trim() : 'Student',
            from_status: currentStatus,
            to_status: corrToStatus,
            remarks: corrReason,
          },
        ],
      });
      const updated = await listAttendanceCorrections({
        schoolId,
        classroomId: activeRoster.classroom_id,
      });
      setCorrections(updated);
      setCorrectionOpen(false);
      setCorrReason('');
      toast.success('Correction request sent for second-reviewer approval');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to request correction');
    } finally {
      setCorrSubmitting(false);
    }
  };

  const handleReviewCorrection = async (requestId: string, decision: 'APPROVED' | 'REJECTED') => {
    if (!schoolId || !activeRoster) return;
    try {
      await reviewAttendanceCorrection({
        schoolId,
        requestId,
        reviewerId: teacherId,
        decision,
      });
      const updated = await listAttendanceCorrections({
        schoolId,
        classroomId: activeRoster.classroom_id,
      });
      setCorrections(updated);
      toast.success(`Correction request ${decision.toLowerCase()}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to review correction');
    }
  };

  const summaryCounts = useMemo(() => {
    const vals = Object.values(draftMarks);
    return {
      present: vals.filter((v) => v.status === 'PRESENT').length,
      late: vals.filter((v) => v.status === 'LATE').length,
      excused: vals.filter((v) => v.status === 'EXCUSED').length,
      absent: vals.filter((v) => v.status === 'ABSENT').length,
    };
  }, [draftMarks]);

  return (
    <TeacherWorkspaceShell
      title="Attendance Register"
      description="Take daily morning roll call or lesson-level attendance with prefilled exeats, arrival times, and post-lock corrections."
      actions={
        <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
          <Button
            type="button"
            variant={activeTab === 'register' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab('register')}
            className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <ClipboardCheck className="mr-1 h-3.5 w-3.5" />
            Register
          </Button>
          <Button
            type="button"
            variant={activeTab === 'history' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab('history')}
            className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <History className="mr-1 h-3.5 w-3.5" />
            History Log
          </Button>
          <Button
            type="button"
            variant={activeTab === 'corrections' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab('corrections')}
            className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <FileWarning className="mr-1 h-3.5 w-3.5" />
            Corrections ({corrections.filter((c) => c.status === 'PENDING').length})
          </Button>
        </div>
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-56 space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Class Stream</label>
            <Select
              value={activeRoster?.classroom_id ?? ''}
              onValueChange={setClassroomId}
              disabled={rosters.length === 0}
            >
              <SelectTrigger className="h-9 bg-background">
                <SelectValue placeholder="Select class stream" />
              </SelectTrigger>
              <SelectContent>
                {rosters.map((cls) => (
                  <SelectItem key={cls.classroom_id} value={cls.classroom_id}>
                    {cls.classroom_name} ({cls.students.length})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="w-40 space-y-1">
            <label htmlFor="att-date" className="text-xs font-medium text-muted-foreground">
              Register Date
            </label>
            <Input
              id="att-date"
              type="date"
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
              className="h-9 tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Register Mode</label>
            <div className="inline-flex h-9 items-center rounded-lg border border-border bg-background p-0.5">
              <button
                type="button"
                onClick={() => setSessionType('DAILY')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  sessionType === 'DAILY'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Daily Roll Call
              </button>
              <button
                type="button"
                onClick={() => setSessionType('LESSON')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  sessionType === 'LESSON'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Lesson Register
              </button>
            </div>
          </div>

          {sessionType === 'LESSON' && classLessons.length > 0 ? (
            <div className="w-56 space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Lesson Slot</label>
              <Select value={selectedEntryId} onValueChange={setSelectedEntryId}>
                <SelectTrigger className="h-9 bg-background">
                  <SelectValue placeholder="Select period" />
                </SelectTrigger>
                <SelectContent>
                  {classLessons.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.dayOfWeek.slice(0, 3)} {l.periodName} · {l.subjectName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </div>

        {activeTab === 'register' && activeRoster ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs text-muted-foreground tabular-nums">
              P {summaryCounts.present} · L {summaryCounts.late} · E {summaryCounts.excused} · A{' '}
              {summaryCounts.absent}
            </span>
            {session ? (
              <Badge variant="outline" className="text-xs">
                {session.status}
                {session.edited_after_submit ? ' · Edited' : ''}
              </Badge>
            ) : null}
            {!isLocked ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleMarkAllPresent}
                  className="whitespace-nowrap shrink-0"
                >
                  <CheckCheck className="mr-1.5 h-3.5 w-3.5" />
                  Mark all present
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleSave()}
                  disabled={saving || activeRoster.students.length === 0}
                  className="whitespace-nowrap shrink-0"
                >
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                  {saving ? 'Saving…' : 'Save register'}
                </Button>
                {session && session.status === 'OPEN' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleSubmitSession()}
                    className="whitespace-nowrap shrink-0"
                  >
                    <Send className="mr-1.5 h-3.5 w-3.5" />
                    Submit
                  </Button>
                ) : null}
                {session && session.status === 'SUBMITTED' && (isAdmin || isPlatformAdmin) ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleLockSession()}
                    className="whitespace-nowrap shrink-0"
                  >
                    <Lock className="mr-1.5 h-3.5 w-3.5" />
                    Lock
                  </Button>
                ) : null}
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setCorrectionOpen(true)}
                className="whitespace-nowrap shrink-0"
              >
                <FileWarning className="mr-1.5 h-3.5 w-3.5" />
                Request correction
              </Button>
            )}
          </div>
        ) : null}
      </div>

      {loading ? (
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading class attendance register…
        </div>
      ) : !activeRoster ? (
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          No classes assigned to take attendance for.
        </div>
      ) : activeTab === 'register' ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Admission #</th>
                <th className="px-4 py-2.5">Learner Name</th>
                <th className="px-4 py-2.5">Attendance Status</th>
                <th className="px-4 py-2.5">Arrival / Prefill</th>
                <th className="px-4 py-2.5">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {activeRoster.students.map((st) => {
                const current = draftMarks[st.student_id] ?? {
                  status: 'PRESENT' as AttendanceStatus,
                  arrival_time: '08:15',
                  prefill_source: null,
                  remarks: '',
                };
                return (
                  <tr key={st.student_id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground tabular-nums">
                      {st.admission_number}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {st.first_name} {st.last_name}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {STATUS_OPTIONS.map((statusOption) => {
                          const selected = current.status === statusOption;
                          return (
                            <button
                              key={statusOption}
                              type="button"
                              disabled={isLocked}
                              onClick={() =>
                                setDraftMarks((prev) => ({
                                  ...prev,
                                  [st.student_id]: { ...current, status: statusOption },
                                }))
                              }
                              className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                selected
                                  ? STATUS_STYLES[statusOption]
                                  : 'border-border bg-background text-muted-foreground hover:bg-muted/50'
                              }`}
                            >
                              {statusOption}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {current.status === 'LATE' ? (
                        <Input
                          type="time"
                          disabled={isLocked}
                          value={current.arrival_time}
                          onChange={(e) =>
                            setDraftMarks((prev) => ({
                              ...prev,
                              [st.student_id]: { ...current, arrival_time: e.target.value },
                            }))
                          }
                          className="h-8 w-28 text-xs tabular-nums"
                        />
                      ) : current.prefill_source ? (
                        <Badge variant="outline" className="text-[11px]">
                          {current.prefill_source}
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Input
                        disabled={isLocked}
                        value={current.remarks}
                        onChange={(e) =>
                          setDraftMarks((prev) => ({
                            ...prev,
                            [st.student_id]: { ...current, remarks: e.target.value },
                          }))
                        }
                        placeholder="Optional note (e.g. Clinic visit, traffic)"
                        className="h-8 text-xs"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : activeTab === 'history' ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          {historyRecords.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              No historical attendance entries recorded for {activeRoster.classroom_name} yet.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Admission #</th>
                  <th className="px-4 py-2.5">Learner</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {historyRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 tabular-nums text-foreground">
                      {rec.attendance_date}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground tabular-nums">
                      {rec.admission_number || '—'}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {rec.student_name ?? 'Student'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[rec.status]}`}
                      >
                        {rec.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {rec.remarks || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          {corrections.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              No post-lock attendance correction requests for {activeRoster.classroom_name}.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Requested By</th>
                  <th className="px-4 py-2.5">Changes</th>
                  <th className="px-4 py-2.5">Reason</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Peer Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {corrections.map((c) => {
                  const isOwn = c.requested_by === teacherId;
                  return (
                    <tr key={c.id}>
                      <td className="px-4 py-3 tabular-nums text-foreground">
                        {c.session_date ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-foreground">{c.requested_by_name}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {c.changes
                          .map((ch) => `${ch.student_name ?? ch.student_id}: ${ch.from_status} → ${ch.to_status}`)
                          .join(', ')}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{c.reason}</td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="text-[11px]">
                          {c.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {c.status === 'PENDING' ? (
                          isOwn ? (
                            <span className="text-xs text-muted-foreground">
                              Awaiting peer reviewer (SoD)
                            </span>
                          ) : (
                            <div className="inline-flex gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void handleReviewCorrection(c.id, 'APPROVED')}
                                className="h-7 px-2 text-xs"
                              >
                                <CheckCircle2 className="mr-1 h-3 w-3" />
                                Approve
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void handleReviewCorrection(c.id, 'REJECTED')}
                                className="h-7 px-2 text-xs"
                              >
                                <XCircle className="mr-1 h-3 w-3" />
                                Reject
                              </Button>
                            </div>
                          )
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      <Dialog open={correctionOpen} onOpenChange={setCorrectionOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request Locked Register Correction</DialogTitle>
            <DialogDescription>
              Locked registers require peer approval (segregation of duties) before updating attendance.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Learner</label>
              <Select value={corrStudentId} onValueChange={setCorrStudentId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose learner" />
                </SelectTrigger>
                <SelectContent>
                  {activeRoster?.students.map((st) => (
                    <SelectItem key={st.student_id} value={st.student_id}>
                      {st.first_name} {st.last_name} ({st.admission_number})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Corrected Status</label>
              <Select
                value={corrToStatus}
                onValueChange={(v) => setCorrToStatus(v as AttendanceStatus)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Reason</label>
              <Textarea
                rows={3}
                value={corrReason}
                onChange={(e) => setCorrReason(e.target.value)}
                placeholder="Explain why the locked attendance mark must be updated..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCorrectionOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleRequestCorrection()}
              disabled={corrSubmitting || !corrReason.trim()}
            >
              {corrSubmitting ? 'Submitting…' : 'Submit correction'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TeacherWorkspaceShell>
  );
}
