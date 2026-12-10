import { useEffect, useMemo, useState } from 'react';
import {
  CheckCheck,
  LayoutGrid,
  List,
  Megaphone,
  MessageSquarePlus,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  createPortalAnnouncement,
  createStudentBehaviorNote,
  fetchTeacherClassRosters,
  listPortalAnnouncements,
  listStudentBehaviorNotes,
} from '@/lib/portalsApi';
import {
  getPortalSettings,
  listNoticeReadIds,
  listParentMessageLog,
  markNoticeRead,
  PARENT_MESSAGE_TEMPLATES,
  sendParentMessage,
} from '@/lib/teacherPortalApi';
import type {
  MessageTemplateKey,
  ParentMessageLog,
  PortalAnnouncement,
  PortalAnnouncementAudience,
  PortalSettings,
  StudentBehaviorCategory,
  StudentBehaviorNote,
  TeacherClassRoster,
} from '@/types/types';
import { TeacherWorkspaceShell } from './TeacherWorkspaceShell';

export default function TeacherNoticesPage() {
  const { tenant, activeTeacherId, isAdmin, isPlatformAdmin, profiles } = useWorkspace();
  const { profile } = useAuth();
  const [rosters, setRosters] = useState<TeacherClassRoster[]>([]);
  const [announcements, setAnnouncements] = useState<PortalAnnouncement[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [behaviorNotes, setBehaviorNotes] = useState<StudentBehaviorNote[]>([]);
  const [settings, setSettings] = useState<PortalSettings | null>(null);
  const [messageLogs, setMessageLogs] = useState<ParentMessageLog[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [loading, setLoading] = useState(true);

  const [noticeAudience, setNoticeAudience] = useState<PortalAnnouncementAudience>('CLASSROOM');
  const [noticeClassroomId, setNoticeClassroomId] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticePriority, setNoticePriority] = useState<'NORMAL' | 'IMPORTANT'>('NORMAL');

  const [noteStudentId, setNoteStudentId] = useState('');
  const [noteCategory, setNoteCategory] = useState<StudentBehaviorCategory>('COMMENDATION');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteDetails, setNoteDetails] = useState('');

  const [msgStudentId, setMsgStudentId] = useState('');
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

  const loadAll = async () => {
    if (!schoolId || !teacherId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [r, notices, notes, reads, pSettings, logs] = await Promise.all([
        fetchTeacherClassRosters({
          schoolId,
          teacherId,
          includeAllForAdmin: (isAdmin || isPlatformAdmin) && teacherId === profile?.id,
        }),
        listPortalAnnouncements({
          schoolId,
          audiences: ['ALL', 'TEACHERS', 'PARENTS', 'STUDENTS', 'CLASSROOM'],
        }),
        listStudentBehaviorNotes({ schoolId }),
        listNoticeReadIds(schoolId, teacherId).catch(() => [] as string[]),
        getPortalSettings(schoolId).catch(() => null),
        listParentMessageLog(schoolId, teacherId).catch(() => [] as ParentMessageLog[]),
      ]);
      setRosters(r);
      if (r.length > 0) {
        setNoticeClassroomId((prev) => prev || r[0].classroom_id);
        const allStudents = r.flatMap((c) => c.students);
        if (allStudents.length > 0) {
          setNoteStudentId((prev) => prev || allStudents[0].student_id);
          setMsgStudentId((prev) => prev || allStudents[0].student_id);
        }
      }
      setAnnouncements(notices);
      setBehaviorNotes(notes);
      setReadIds(reads);
      setSettings(pSettings);
      setMessageLogs(logs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, teacherId]);

  const uniqueStudents = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    for (const r of rosters) {
      for (const s of r.students) {
        if (!map.has(s.student_id)) {
          map.set(s.student_id, {
            id: s.student_id,
            label: `${s.first_name} ${s.last_name} (${r.classroom_name})`,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [rosters]);

  const recipientEstimate = useMemo(() => {
    if (noticeAudience === 'CLASSROOM') {
      return rosters.find((r) => r.classroom_id === noticeClassroomId)?.students.length ?? 0;
    }
    return uniqueStudents.length;
  }, [noticeAudience, noticeClassroomId, rosters, uniqueStudents]);

  const handlePublishNotice = async () => {
    if (!schoolId) return;
    try {
      const targetClass = rosters.find((r) => r.classroom_id === noticeClassroomId);
      await createPortalAnnouncement({
        schoolId,
        branchId: targetClass?.branch_id ?? null,
        targetAudience: noticeAudience,
        classroomId: noticeAudience === 'CLASSROOM' ? noticeClassroomId : null,
        title: noticeTitle,
        body: noticeBody,
        priority: noticePriority,
        publishedBy: teacherId,
        publishedByName: teacherName,
      });
      setNoticeTitle('');
      setNoticeBody('');
      const refreshed = await listPortalAnnouncements({
        schoolId,
        audiences: ['ALL', 'TEACHERS', 'PARENTS', 'STUDENTS', 'CLASSROOM'],
      });
      setAnnouncements(refreshed);
      toast.success('Class notice published');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to publish notice');
    }
  };

  const handleMarkRead = async (announcementId: string) => {
    if (!schoolId || !teacherId) return;
    await markNoticeRead({ schoolId, announcementId, userId: teacherId });
    setReadIds((prev) => (prev.includes(announcementId) ? prev : [...prev, announcementId]));
  };

  const handleSaveBehaviorNote = async () => {
    if (!schoolId || !noteStudentId) return;
    try {
      const ownerClass = rosters.find((r) =>
        r.students.some((s) => s.student_id === noteStudentId)
      );
      await createStudentBehaviorNote({
        schoolId,
        branchId: ownerClass?.branch_id ?? null,
        studentId: noteStudentId,
        recordedBy: teacherId,
        recordedByName: teacherName,
        category: noteCategory,
        title: noteTitle,
        notes: noteDetails,
      });
      setNoteTitle('');
      setNoteDetails('');
      const refreshed = await listStudentBehaviorNotes({ schoolId });
      setBehaviorNotes(refreshed);
      toast.success('Conduct & pastoral note recorded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to record note');
    }
  };

  const handleSendParentMessage = async () => {
    if (!schoolId || !msgStudentId) return;
    setSendingMsg(true);
    try {
      const sent = await sendParentMessage({
        schoolId,
        senderStaffId: teacherId,
        studentId: msgStudentId,
        channel: msgChannel,
        templateKey: msgTemplateKey,
        freeTextBody: settings?.parent_messaging === 'FREE_TEXT' ? msgFreeText : undefined,
      });
      setMsgFreeText('');
      const logs = await listParentMessageLog(schoolId, teacherId);
      setMessageLogs(logs);
      toast.success(
        sent.status === 'QUEUED'
          ? 'Message queued until morning (quiet hours active)'
          : 'Guardian message sent'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to send guardian message');
    } finally {
      setSendingMsg(false);
    }
  };

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  return (
    <TeacherWorkspaceShell
      title="Notices & Pastoral Log"
      description="Post class updates, acknowledge campus notices, send guardrailed guardian messages, and log student pastoral remarks."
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
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-primary" />
              <h2 className="text-base font-semibold text-foreground">Publish Class Notice</h2>
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">
              ~{recipientEstimate} recipient(s)
            </span>
          </div>
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Audience</label>
                <Select
                  value={noticeAudience}
                  onValueChange={(v) => setNoticeAudience(v as PortalAnnouncementAudience)}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CLASSROOM">Specific Class</SelectItem>
                    <SelectItem value="PARENTS">Parents &amp; Guardians</SelectItem>
                    <SelectItem value="STUDENTS">All Students</SelectItem>
                    <SelectItem value="ALL">Entire Campus</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {noticeAudience === 'CLASSROOM' ? (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Class Stream</label>
                  <Select value={noticeClassroomId} onValueChange={setNoticeClassroomId}>
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Choose stream" />
                    </SelectTrigger>
                    <SelectContent>
                      {rosters.map((r) => (
                        <SelectItem key={r.classroom_id} value={r.classroom_id}>
                          {r.classroom_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Priority</label>
                  <Select
                    value={noticePriority}
                    onValueChange={(v) => setNoticePriority(v as 'NORMAL' | 'IMPORTANT')}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NORMAL">Normal</SelectItem>
                      <SelectItem value="IMPORTANT">Important</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <Input
              value={noticeTitle}
              onChange={(e) => setNoticeTitle(e.target.value)}
              placeholder="Notice headline"
            />
            <Textarea
              rows={3}
              value={noticeBody}
              onChange={(e) => setNoticeBody(e.target.value)}
              placeholder="Write instructions or reminder for learners and parents…"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => void handlePublishNotice()}
              disabled={!noticeTitle.trim() || !noticeBody.trim()}
            >
              Publish notice
            </Button>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <MessageSquarePlus className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold text-foreground">
              Record Conduct &amp; Pastoral Remark
            </h2>
          </div>
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Learner</label>
                <Select value={noteStudentId} onValueChange={setNoteStudentId}>
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Choose learner" />
                  </SelectTrigger>
                  <SelectContent>
                    {uniqueStudents.map((st) => (
                      <SelectItem key={st.id} value={st.id}>
                        {st.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Category</label>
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
              </div>
            </div>
            <Input
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Summary title (e.g. Science Fair Mentorship)"
            />
            <Textarea
              rows={3}
              value={noteDetails}
              onChange={(e) => setNoteDetails(e.target.value)}
              placeholder="Objective pastoral or behavioural observation…"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => void handleSaveBehaviorNote()}
              disabled={!noteStudentId || !noteTitle.trim() || !noteDetails.trim()}
            >
              Save pastoral remark
            </Button>
          </div>
        </section>
      </div>

      {/* Guardrailed Parent Messaging */}
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Send className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold text-foreground">
              Guardrailed Guardian Messaging
            </h2>
          </div>
          <span className="text-xs text-muted-foreground">
            Policy: {settings?.parent_messaging ?? 'TEMPLATES_ONLY'} · Limit{' '}
            {settings?.messages_per_teacher_per_hour ?? 20}/hr · Quiet hours{' '}
            {settings?.quiet_hours_start ?? '20:00'}–{settings?.quiet_hours_end ?? '06:00'}
          </span>
        </div>

        {settings?.parent_messaging === 'OFF' ? (
          <p className="pt-4 text-sm text-muted-foreground">
            Direct parent messaging is currently disabled by school administration.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Select value={msgStudentId} onValueChange={setMsgStudentId}>
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Choose learner" />
                  </SelectTrigger>
                  <SelectContent>
                    {uniqueStudents.map((st) => (
                      <SelectItem key={st.id} value={st.id}>
                        {st.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
              <p className="rounded-lg border border-border bg-muted/20 p-2.5 text-xs text-muted-foreground">
                {PARENT_MESSAGE_TEMPLATES[msgTemplateKey].body}
              </p>
              {settings?.parent_messaging === 'FREE_TEXT' ? (
                <Textarea
                  rows={2}
                  value={msgFreeText}
                  onChange={(e) => setMsgFreeText(e.target.value)}
                  placeholder="Optional custom note..."
                />
              ) : null}
              <Button
                type="button"
                size="sm"
                onClick={() => void handleSendParentMessage()}
                disabled={sendingMsg || !msgStudentId}
              >
                {sendingMsg ? 'Sending…' : 'Send guardian message'}
              </Button>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Recent Message Log ({messageLogs.length})
              </h3>
              {messageLogs.length === 0 ? (
                <p className="text-xs text-muted-foreground">No direct parent messages sent yet.</p>
              ) : (
                <ul className="max-h-52 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                  {messageLogs.map((log) => (
                    <li key={log.id} className="p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-foreground">
                          {log.student_name} → {log.guardian_name} ({log.channel})
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {log.status}
                        </Badge>
                      </div>
                      <p className="mt-1 text-muted-foreground">{log.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold text-foreground">
              Published Notices ({announcements.length})
            </h2>
          </div>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-muted-foreground">Loading notices…</p>
        ) : announcements.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No announcements published yet.</p>
        ) : viewMode === 'list' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Headline</th>
                  <th className="px-4 py-2.5">Message</th>
                  <th className="px-4 py-2.5">Audience</th>
                  <th className="px-4 py-2.5">Priority</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {announcements.map((n) => {
                  const isRead = readSet.has(n.id);
                  return (
                    <tr key={n.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium text-foreground">{n.title}</td>
                      <td className="px-4 py-3 text-muted-foreground">{n.body}</td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="text-[11px]">
                          {n.classroom_name ?? n.target_audience}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-foreground">{n.priority}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                        {new Date(n.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isRead ? (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                            <CheckCheck className="h-3.5 w-3.5" />
                            Read
                          </span>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleMarkRead(n.id)}
                            className="h-7 px-2 text-xs"
                          >
                            Mark read
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
            {announcements.map((n) => (
              <div key={n.id} className="rounded-xl border border-border bg-background p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">{n.title}</h3>
                  <Badge variant="outline" className="text-[11px]">
                    {n.classroom_name ?? n.target_audience}
                  </Badge>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{n.body}</p>
                <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                  <span>
                    {n.published_by_name ?? 'Teacher'} · {new Date(n.created_at).toLocaleDateString()}
                  </span>
                  {readSet.has(n.id) ? (
                    <span className="text-emerald-700">Read</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleMarkRead(n.id)}
                      className="font-medium text-primary hover:underline"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold text-foreground">
              Pastoral &amp; Conduct Log ({behaviorNotes.length})
            </h2>
          </div>
        </div>

        {behaviorNotes.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No pastoral or conduct remarks yet.</p>
        ) : viewMode === 'list' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Learner</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Title</th>
                  <th className="px-4 py-2.5">Notes</th>
                  <th className="px-4 py-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {behaviorNotes.map((note) => (
                  <tr key={note.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-medium text-foreground">
                      {note.student_name ?? 'Learner'}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-foreground">
                      {note.category}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">{note.title}</td>
                    <td className="px-4 py-3 text-muted-foreground">{note.notes}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                      {note.incident_date}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
            {behaviorNotes.map((note) => (
              <div key={note.id} className="rounded-xl border border-border bg-background p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    {note.student_name} · {note.title}
                  </h3>
                  <Badge variant="outline" className="text-[11px]">
                    {note.category}
                  </Badge>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{note.notes}</p>
                <p className="mt-3 text-[11px] text-muted-foreground tabular-nums">
                  {note.recorded_by_name ?? 'Teacher'} · {note.incident_date}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </TeacherWorkspaceShell>
  );
}
