import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  CalendarClock,
  CheckCircle2,
  LayoutGrid,
  List,
  ShieldCheck,
  XCircle,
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
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  listSwapColleagues,
  listSwapRequests,
  proposeSwapRequest,
  respondSwapRequest,
  reviewSwapRequest,
} from '@/lib/teacherPortalApi';
import { getMyTimetable } from '@/lib/timetableApi';
import type { MyTimetableResponse, TimetableSwapRequest, WeekdayKey } from '@/types/types';
import { TeacherWorkspaceShell } from './TeacherWorkspaceShell';

const WEEKDAY_ORDER: WeekdayKey[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

const WEEKDAY_LABEL: Record<WeekdayKey, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
};

export default function TeacherTimetablePage() {
  const { tenant, activeTeacherId, isAdmin, isPlatformAdmin } = useWorkspace();
  const { profile } = useAuth();
  const [timetable, setTimetable] = useState<MyTimetableResponse | null>(null);
  const [swaps, setSwaps] = useState<TimetableSwapRequest[]>([]);
  const [colleagueSlots, setColleagueSlots] = useState<
    Array<{ entry_id: string; teacher_id: string; teacher_name: string; label: string }>
  >([]);

  const [selectedDay, setSelectedDay] = useState<'ALL' | WeekdayKey>('ALL');
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [loading, setLoading] = useState(true);

  const [myEntryId, setMyEntryId] = useState('');
  const [partnerEntryId, setPartnerEntryId] = useState('');
  const [swapDate, setSwapDate] = useState(new Date().toISOString().slice(0, 10));
  const [swapReason, setSwapReason] = useState('');
  const [proposing, setProposing] = useState(false);

  const schoolId = tenant?.id ?? '';
  const teacherId = activeTeacherId ?? profile?.id ?? '';

  const loadData = async () => {
    if (!schoolId || !teacherId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [tt, swList, collList] = await Promise.all([
        getMyTimetable({ schoolId, actorId: teacherId }),
        listSwapRequests(schoolId).catch(() => [] as TimetableSwapRequest[]),
        listSwapColleagues(schoolId, teacherId).catch(() => []),
      ]);
      setTimetable(tt);
      setSwaps(swList);
      setColleagueSlots(collList);
      if (tt?.entries?.length) {
        setMyEntryId((prev) => prev || tt.entries[0].id);
      }
      if (collList.length > 0) {
        setPartnerEntryId((prev) => prev || collList[0].entry_id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, teacherId]);

  const sortedEntries = useMemo(() => {
    const entries = [...(timetable?.entries ?? [])];
    return entries.sort((a, b) => {
      const dayDiff = WEEKDAY_ORDER.indexOf(a.dayOfWeek) - WEEKDAY_ORDER.indexOf(b.dayOfWeek);
      if (dayDiff !== 0) return dayDiff;
      return a.startTime.localeCompare(b.startTime);
    });
  }, [timetable]);

  const filteredEntries = useMemo(() => {
    if (selectedDay === 'ALL') return sortedEntries;
    return sortedEntries.filter((e) => e.dayOfWeek === selectedDay);
  }, [sortedEntries, selectedDay]);

  const entriesByDay = useMemo(() => {
    const map = new Map<WeekdayKey, typeof filteredEntries>();
    for (const day of WEEKDAY_ORDER) {
      const items = filteredEntries.filter((e) => e.dayOfWeek === day);
      if (items.length > 0) map.set(day, items);
    }
    return map;
  }, [filteredEntries]);

  const handleProposeSwap = async () => {
    if (!schoolId || !myEntryId || !partnerEntryId) return;
    const partnerSlot = colleagueSlots.find((c) => c.entry_id === partnerEntryId);
    if (!partnerSlot) return;
    setProposing(true);
    try {
      await proposeSwapRequest({
        schoolId,
        requesterStaffId: teacherId,
        requesterEntryId: myEntryId,
        partnerStaffId: partnerSlot.teacher_id,
        partnerEntryId: partnerSlot.entry_id,
        swapDate,
        reason: swapReason,
      });
      setSwapReason('');
      await loadData();
      toast.success('Lesson swap request sent to colleague');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to propose lesson swap');
    } finally {
      setProposing(false);
    }
  };

  const handlePartnerRespond = async (swapId: string, accept: 'YES' | 'NO') => {
    if (!schoolId) return;
    try {
      await respondSwapRequest({
        schoolId,
        swapId,
        partnerStaffId: teacherId,
        accept,
      });
      await loadData();
      toast.success(accept === 'YES' ? 'Swap accepted — awaiting HOD/Admin sign-off' : 'Swap declined');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to respond to swap');
    }
  };

  const handleAdminReview = async (swapId: string, decision: 'APPROVED' | 'REJECTED') => {
    if (!schoolId) return;
    try {
      await reviewSwapRequest({
        schoolId,
        swapId,
        reviewerId: teacherId,
        decision,
      });
      await loadData();
      toast.success(`Swap ${decision.toLowerCase()}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to review swap');
    }
  };

  const substitutions = timetable?.substitutions ?? [];

  return (
    <TeacherWorkspaceShell
      title="Weekly Teaching Timetable"
      description="Inspect your complete weekly teaching periods, assigned cover lessons, and colleague lesson swap requests."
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
      <section className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold text-foreground">
              Teaching Schedule
              {timetable?.version ? ` · ${timetable.version.name}` : ''}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedDay('ALL')}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                selectedDay === 'ALL'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/50 text-muted-foreground hover:text-foreground'
              }`}
            >
              All Days ({sortedEntries.length})
            </button>
            {WEEKDAY_ORDER.map((day) => {
              const count = sortedEntries.filter((e) => e.dayOfWeek === day).length;
              if (count === 0) return null;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    selectedDay === day
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted/50 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {WEEKDAY_LABEL[day].slice(0, 3)} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-muted-foreground">Loading weekly timetable…</p>
        ) : filteredEntries.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">
            No weekly lessons are currently published for your teaching profile.
          </p>
        ) : viewMode === 'list' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Day</th>
                  <th className="px-4 py-2.5">Period &amp; Time</th>
                  <th className="px-4 py-2.5">Class Stream</th>
                  <th className="px-4 py-2.5">Subject</th>
                  <th className="px-4 py-2.5">Room</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-medium text-foreground">
                      {WEEKDAY_LABEL[entry.dayOfWeek] ?? entry.dayOfWeek}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-foreground">
                      {entry.periodName}{' '}
                      <span className="text-xs text-muted-foreground">
                        ({entry.startTime}–{entry.endTime})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-foreground">{entry.streamLabel}</td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {entry.subjectName}
                      {entry.isDouble ? (
                        <span className="ml-2 text-xs font-normal text-primary">· Double</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {entry.roomName ?? 'Classroom'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/teacher/attendance?classroom=${entry.streamId}&entry=${entry.id}`}
                        className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                      >
                        Mark register
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from(entriesByDay.entries()).map(([day, lessons]) => (
              <div key={day} className="rounded-xl border border-border bg-background p-4">
                <div className="flex items-center justify-between border-b border-border pb-2.5">
                  <h3 className="text-sm font-semibold text-foreground">{WEEKDAY_LABEL[day]}</h3>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'}
                  </span>
                </div>
                <ul className="mt-3 divide-y divide-border">
                  {lessons.map((lesson) => (
                    <li key={lesson.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-foreground">{lesson.subjectName}</p>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {lesson.startTime}–{lesson.endTime}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {lesson.streamLabel} · {lesson.roomName ?? 'Classroom'}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {substitutions.length > 0 ? (
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold text-foreground">
              Assigned Cover Lessons ({substitutions.length})
            </h2>
          </div>
          <div className="mt-3 divide-y divide-border">
            {substitutions.map((sub) => (
              <div key={sub.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div>
                  <span className="font-medium text-foreground">
                    {sub.subjectName} · {sub.streamLabel}
                  </span>
                  <span className="ml-2 text-xs text-muted-foreground tabular-nums">
                    {sub.date} · {sub.periodName} ({sub.startTime}–{sub.endTime}) · Covering{' '}
                    {sub.absentTeacherName}
                  </span>
                </div>
                <Badge variant="outline" className="text-[11px]">
                  {sub.status}
                </Badge>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <ArrowLeftRight className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold text-foreground">Propose Lesson Swap</h2>
          </div>
          <div className="mt-4 space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Your Lesson Slot</label>
              <Select value={myEntryId} onValueChange={setMyEntryId}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Choose your lesson" />
                </SelectTrigger>
                <SelectContent>
                  {sortedEntries.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.dayOfWeek.slice(0, 3)} {e.periodName} · {e.subjectName} ({e.streamLabel})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Colleague Slot</label>
              <Select value={partnerEntryId} onValueChange={setPartnerEntryId}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Choose colleague slot" />
                </SelectTrigger>
                <SelectContent>
                  {colleagueSlots.map((c) => (
                    <SelectItem key={c.entry_id} value={c.entry_id}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Swap Date</label>
                <Input
                  type="date"
                  value={swapDate}
                  onChange={(e) => setSwapDate(e.target.value)}
                  className="h-9 tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Reason</label>
                <Input
                  value={swapReason}
                  onChange={(e) => setSwapReason(e.target.value)}
                  placeholder="Optional reason"
                  className="h-9"
                />
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleProposeSwap()}
              disabled={proposing || !myEntryId || !partnerEntryId}
            >
              {proposing ? 'Sending…' : 'Propose swap'}
            </Button>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="border-b border-border pb-3 text-base font-semibold text-foreground">
            Lesson Swap Requests ({swaps.length})
          </h2>
          {swaps.length === 0 ? (
            <p className="pt-4 text-sm text-muted-foreground">No lesson swap requests yet.</p>
          ) : (
            <div className="divide-y divide-border pt-2">
              {swaps.map((sw) => {
                const isPartner = sw.partner_staff_id === teacherId;
                return (
                  <div key={sw.id} className="space-y-2 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {sw.requester_name} ↔ {sw.partner_name}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {sw.status}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      {sw.swap_date} · {sw.requester_slot_label}
                      {sw.partner_slot_label ? ` ↔ ${sw.partner_slot_label}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {isPartner && sw.status === 'PENDING' && !sw.partner_accepted ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handlePartnerRespond(sw.id, 'YES')}
                            className="h-7 px-2 text-xs"
                          >
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            Accept
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handlePartnerRespond(sw.id, 'NO')}
                            className="h-7 px-2 text-xs"
                          >
                            <XCircle className="mr-1 h-3 w-3" />
                            Decline
                          </Button>
                        </>
                      ) : null}
                      {(isAdmin || isPlatformAdmin) &&
                      sw.status === 'PENDING' &&
                      sw.partner_accepted === 'YES' ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void handleAdminReview(sw.id, 'APPROVED')}
                            className="h-7 px-2 text-xs"
                          >
                            Approve Swap
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handleAdminReview(sw.id, 'REJECTED')}
                            className="h-7 px-2 text-xs"
                          >
                            Reject
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </TeacherWorkspaceShell>
  );
}
