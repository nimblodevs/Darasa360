import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  UserCheck,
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
  createStudentBehaviorNote,
  fetchTeacherClassRosters,
} from '@/lib/portalsApi';
import {
  getPortalSettings,
  getScopedStudentDetail,
  PARENT_MESSAGE_TEMPLATES,
  sendParentMessage,
} from '@/lib/teacherPortalApi';
import type {
  MessageTemplateKey,
  PortalSettings,
  StudentBehaviorCategory,
} from '@/types/types';
import { TeacherWorkspaceShell } from './TeacherWorkspaceShell';

type ScopedStudentDetail = Awaited<ReturnType<typeof getScopedStudentDetail>>;

export default function TeacherStudentProfilePage() {
  const { streamId = '', studentId = '' } = useParams();
  const { tenant, activeTeacherId, isAdmin, isPlatformAdmin, profiles } = useWorkspace();
  const { profile } = useAuth();

  const [detail, setDetail] = useState<ScopedStudentDetail | null>(null);
  const [settings, setSettings] = useState<PortalSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [noteCategory, setNoteCategory] = useState<StudentBehaviorCategory>('PASTORAL');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteDetails, setNoteDetails] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [msgDialogOpen, setMsgDialogOpen] = useState(false);
  const [msgChannel, setMsgChannel] = useState<'SMS' | 'EMAIL' | 'IN_APP'>('IN_APP');
  const [msgTemplateKey, setMsgTemplateKey] = useState<MessageTemplateKey>('ACADEMIC_PROGRESS_UPDATE');
  const [msgFreeText, setMsgFreeText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const schoolId = tenant?.id ?? '';
  const teacherId = activeTeacherId ?? profile?.id ?? '';
  const teacherProfile = profiles.find((p) => p.id === teacherId) ?? profile;
  const teacherName = teacherProfile
    ? `${teacherProfile.first_name} ${teacherProfile.last_name}`.trim()
    : 'Teacher';

  const loadDetail = async () => {
    if (!schoolId || !teacherId || !studentId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [rosters, portalSettings] = await Promise.all([
        fetchTeacherClassRosters({
          schoolId,
          teacherId,
          includeAllForAdmin: (isAdmin || isPlatformAdmin) && teacherId === profile?.id,
        }),
        getPortalSettings(schoolId),
      ]);
      setSettings(portalSettings);
      const scopedRosters = streamId
        ? rosters.filter((r) => r.classroom_id === streamId)
        : rosters;
      const result = await getScopedStudentDetail({
        schoolId,
        studentId,
        rosters: scopedRosters.length > 0 ? scopedRosters : rosters,
      });
      setDetail(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load student profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, teacherId, streamId, studentId]);

  const handleSaveNote = async () => {
    if (!schoolId || !detail || !noteTitle.trim() || !noteDetails.trim()) return;
    setSavingNote(true);
    try {
      await createStudentBehaviorNote({
        schoolId,
        branchId: detail.classroom.branch_id,
        studentId: detail.student.student_id,
        recordedBy: teacherId,
        recordedByName: teacherName,
        category: noteCategory,
        title: noteTitle.trim(),
        notes: noteDetails.trim(),
      });
      setNoteTitle('');
      setNoteDetails('');
      await loadDetail();
      toast.success('Pastoral remark saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save pastoral remark');
    } finally {
      setSavingNote(false);
    }
  };

  const handleSendMessage = async () => {
    if (!schoolId || !detail) return;
    setSendingMsg(true);
    try {
      const log = await sendParentMessage({
        schoolId,
        senderStaffId: teacherId,
        studentId: detail.student.student_id,
        channel: msgChannel,
        templateKey: msgTemplateKey,
        subjectName: detail.classroom.subjects[0]?.subject_name,
        freeTextBody: settings?.parent_messaging === 'FREE_TEXT' ? msgFreeText : undefined,
      });
      setMsgDialogOpen(false);
      setMsgFreeText('');
      toast.success(
        log.status === 'QUEUED'
          ? 'Message queued for morning delivery (quiet hours active)'
          : 'Guardian message sent'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to send guardian message');
    } finally {
      setSendingMsg(false);
    }
  };

  return (
    <TeacherWorkspaceShell
      title={
        detail
          ? `${detail.student.first_name} ${detail.student.last_name}`
          : 'Student Classroom Profile'
      }
      description="Scoped academic, attendance, and pastoral profile for learners enrolled in your assigned streams."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" variant="outline" className="whitespace-nowrap shrink-0">
            <Link to="/teacher/classes">
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back to classes
            </Link>
          </Button>
          {detail && settings?.parent_messaging !== 'OFF' ? (
            <Button
              type="button"
              size="sm"
              onClick={() => setMsgDialogOpen(true)}
              className="whitespace-nowrap shrink-0"
            >
              <Send className="mr-1.5 h-3.5 w-3.5" />
              Message guardian
            </Button>
          ) : null}
        </div>
      }
    >
      {loading ? (
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading student profile…
        </div>
      ) : errorMsg || !detail ? (
        <div className="rounded-xl border border-red-200 bg-red-50/60 p-6 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {errorMsg ?? 'Student record is outside your assigned teaching streams.'}
        </div>
      ) : (
        <>
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {detail.student.admission_number}
                  </span>
                  <Badge variant="outline" className="text-xs">
                    {detail.classroom.classroom_name}
                  </Badge>
                  <Badge variant="outline" className="text-xs">
                    {detail.classroom.is_class_teacher ? 'Class Teacher View (All Subjects)' : 'Subject Teacher Scope'}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {detail.student.has_allergy_alert ? (
                    <Badge
                      variant="outline"
                      className="border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
                    >
                      <ShieldAlert className="mr-1 h-3 w-3" />
                      Allergy Alert
                    </Badge>
                  ) : null}
                  {detail.student.has_welfare_flag ? (
                    <Badge
                      variant="outline"
                      className="border-sky-300 bg-sky-50 text-sky-800 dark:bg-sky-950/30 dark:text-sky-300"
                    >
                      Welfare Watch
                    </Badge>
                  ) : null}
                  {(detail.student.flags ?? []).map((flag) => (
                    <Badge key={flag} variant="secondary" className="text-xs">
                      {flag}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="text-sm">
                <p className="text-xs font-medium text-muted-foreground">Primary Guardian</p>
                <p className="font-medium text-foreground">
                  {detail.student.primary_guardian_name ?? 'No guardian linked'}
                </p>
                <p className="font-mono text-xs text-muted-foreground tabular-nums">
                  {detail.student.masked_guardian_phone ?? 'Contact hidden'}
                </p>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">Sessions Logged</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {detail.attendanceSummary.total}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">Present</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {detail.attendanceSummary.present}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">Late / Excused</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {detail.attendanceSummary.late + detail.attendanceSummary.excused}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">Absent</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-red-700 dark:text-red-400">
                {detail.attendanceSummary.absent}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-primary" />
                  <h2 className="text-base font-semibold text-foreground">
                    Academic Marks ({detail.marks.length})
                  </h2>
                </div>
                <span className="text-xs text-muted-foreground">
                  {detail.classroom.is_class_teacher ? 'All stream subjects' : 'Your subjects only'}
                </span>
              </div>
              {detail.marks.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">No assessment marks recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">Subject</th>
                        <th className="px-4 py-2.5">Assessment</th>
                        <th className="px-4 py-2.5 text-right">Score</th>
                        <th className="px-4 py-2.5">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {detail.marks.map((m) => (
                        <tr key={m.assessment_id} className="hover:bg-muted/20">
                          <td className="px-4 py-2.5 text-muted-foreground">{m.subject_name}</td>
                          <td className="px-4 py-2.5 font-medium text-foreground">
                            {m.title}
                            <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                              ({m.type})
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-foreground">
                            {m.status !== 'SCORED'
                              ? m.status
                              : m.score !== null
                                ? `${m.score} / ${m.max_score}`
                                : '—'}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-primary">
                            {m.grade_symbol ?? '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-border bg-card">
              <div className="flex items-center gap-2 border-b border-border px-5 py-4">
                <CalendarClock className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold text-foreground">
                  Recent Attendance ({detail.attendanceRecords.length})
                </h2>
              </div>
              {detail.attendanceRecords.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">No attendance records logged yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">Date</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {detail.attendanceRecords.slice(0, 10).map((att) => (
                        <tr key={att.id} className="hover:bg-muted/20">
                          <td className="px-4 py-2.5 tabular-nums text-foreground">
                            {att.attendance_date}
                          </td>
                          <td className="px-4 py-2.5 text-xs font-medium text-foreground">
                            {att.status}
                            {att.arrival_time ? ` (${att.arrival_time})` : ''}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-muted-foreground">
                            {att.remarks || att.prefill_source || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <MessageSquarePlus className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold text-foreground">Add Pastoral Note</h2>
              </div>
              <div className="mt-4 space-y-3">
                <Select
                  value={noteCategory}
                  onValueChange={(v) => setNoteCategory(v as StudentBehaviorCategory)}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="COMMENDATION">Commendation</SelectItem>
                    <SelectItem value="PASTORAL">Pastoral Check-in</SelectItem>
                    <SelectItem value="CONDUCT">Conduct Note</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Summary title"
                />
                <Textarea
                  rows={3}
                  value={noteDetails}
                  onChange={(e) => setNoteDetails(e.target.value)}
                  placeholder="Objective pastoral observation..."
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleSaveNote()}
                  disabled={savingNote || !noteTitle.trim() || !noteDetails.trim()}
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                  {savingNote ? 'Saving…' : 'Save note'}
                </Button>
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-5">
              <h2 className="border-b border-border pb-3 text-base font-semibold text-foreground">
                Pastoral &amp; Conduct History ({detail.behaviorNotes.length})
              </h2>
              {detail.behaviorNotes.length === 0 ? (
                <p className="pt-4 text-sm text-muted-foreground">No pastoral notes logged yet.</p>
              ) : (
                <ul className="divide-y divide-border pt-2">
                  {detail.behaviorNotes.map((n) => (
                    <li key={n.id} className="py-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-foreground">{n.title}</p>
                        <Badge variant="outline" className="text-[11px]">
                          {n.category}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{n.notes}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                        {n.recorded_by_name ?? 'Staff'} · {n.incident_date}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      <Dialog open={msgDialogOpen} onOpenChange={setMsgDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Message Primary Guardian</DialogTitle>
            <DialogDescription>
              School policy mode: {settings?.parent_messaging ?? 'TEMPLATES_ONLY'}. Quiet hours:{' '}
              {settings?.quiet_hours_start}–{settings?.quiet_hours_end}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Channel</label>
              <Select
                value={msgChannel}
                onValueChange={(v) => setMsgChannel(v as 'SMS' | 'EMAIL' | 'IN_APP')}
              >
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="IN_APP">Parent Portal Inbox</SelectItem>
                  <SelectItem value="SMS">SMS (max 320 chars)</SelectItem>
                  <SelectItem value="EMAIL">Email</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Approved Template</label>
              <Select
                value={msgTemplateKey}
                onValueChange={(v) => setMsgTemplateKey(v as MessageTemplateKey)}
              >
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PARENT_MESSAGE_TEMPLATES).map(([k, tpl]) => (
                    <SelectItem key={k} value={k}>
                      {tpl.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="rounded-lg border border-border bg-muted/30 p-2.5 text-xs text-muted-foreground">
                {PARENT_MESSAGE_TEMPLATES[msgTemplateKey].body}
              </p>
            </div>
            {settings?.parent_messaging === 'FREE_TEXT' ? (
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Custom Message</label>
                <Textarea
                  rows={3}
                  value={msgFreeText}
                  onChange={(e) => setMsgFreeText(e.target.value)}
                  placeholder="Optional custom note..."
                />
                {msgChannel === 'SMS' ? (
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {msgFreeText.length} / 320 characters
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setMsgDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void handleSendMessage()} disabled={sendingMsg}>
              {sendingMsg ? 'Sending…' : 'Send message'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TeacherWorkspaceShell>
  );
}
