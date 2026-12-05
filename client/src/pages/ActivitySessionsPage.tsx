import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarCheck, Plus, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader, SectionHeading } from '@/components/common/PageHeader';
import { DatePicker } from '@/components/ui/date-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  createActivitySession,
  createActivityStaff,
  deleteActivitySession,
  deleteActivityStaff,
  fetchActivities,
  fetchActivity,
  fetchActivityAttendance,
  fetchActivityMemberships,
  fetchActivitySessions,
  fetchActivityStaff,
  fetchActivityStudents,
  fetchActivityTerms,
  fetchAvailableActivityTerms,
  fetchProfiles,
  logAudit,
  saveActivityAttendance,
} from '@/lib/api';
import { formatDate } from '@/lib/format';
import type {
  AcademicTerm,
  Activity,
  ActivityAttendanceStatus,
  ActivityMembership,
  ActivitySession,
  ActivityStaff,
  ActivityStaffRole,
  ActivityTerm,
  Profile,
  Student,
} from '@/types/types';

type ActivityStudent = Pick<Student, 'id' | 'first_name' | 'last_name' | 'admission_number'>;

const STAFF_ROLES: ActivityStaffRole[] = ['PATRON', 'COACH', 'ASSISTANT'];
const ATTENDANCE_OPTIONS: ActivityAttendanceStatus[] = ['PRESENT', 'ABSENT', 'EXCUSED'];

function roleLabel(role: string): string {
  return role.charAt(0) + role.slice(1).toLowerCase();
}

export default function ActivitySessionsPage() {
  const { id } = useParams<{ id: string }>();
  const { tenant, branchName, currentBranchId } = useWorkspace();
  const tenantId = tenant?.id ?? null;

  const [activities, setActivities] = useState<Activity[]>([]);
  const [selectedActivityId, setSelectedActivityId] = useState(id ?? '');
  const [activity, setActivity] = useState<Activity | null>(null);
  const [sessions, setSessions] = useState<ActivitySession[]>([]);
  const [staffAssignments, setStaffAssignments] = useState<ActivityStaff[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [students, setStudents] = useState<ActivityStudent[]>([]);
  const [memberships, setMemberships] = useState<ActivityMembership[]>([]);
  const [activityTerms, setActivityTerms] = useState<ActivityTerm[]>([]);
  const [terms, setTerms] = useState<AcademicTerm[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Staff form
  const [staffId, setStaffId] = useState('');
  const [staffRole, setStaffRole] = useState<ActivityStaffRole>('PATRON');
  const [addingStaff, setAddingStaff] = useState(false);

  // Session creation modal
  const [sessionDialogOpen, setSessionDialogOpen] = useState(false);
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('15:30');
  const [endTime, setEndTime] = useState('17:00');
  const [venue, setVenue] = useState('');
  const [notes, setNotes] = useState('');
  const [creatingSession, setCreatingSession] = useState(false);

  // Attendance state
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [attendanceMap, setAttendanceMap] = useState<Record<string, ActivityAttendanceStatus>>({});
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [savingAttendance, setSavingAttendance] = useState(false);

  useEffect(() => {
    if (id) setSelectedActivityId(id);
  }, [id]);

  const activeActivityId = id ?? selectedActivityId;

  const loadDirectory = useCallback(async () => {
    if (id) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchActivities();
      const scoped = list.filter((item) =>
        currentBranchId ? inScope(item.branch_id, currentBranchId) : true
      );
      setActivities(scoped);
      setSelectedActivityId((prev) =>
        prev && scoped.some((item) => item.id === prev) ? prev : scoped[0]?.id ?? ''
      );
      if (scoped.length === 0) {
        setActivity(null);
        setLoading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load activities.');
      setLoading(false);
    }
  }, [id, currentBranchId]);

  useEffect(() => {
    if (!id) void loadDirectory();
  }, [id, loadDirectory]);

  const load = useCallback(async () => {
    if (!activeActivityId) {
      if (id) {
        setActivity(null);
        setError('This activity could not be found.');
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const nextActivity = await fetchActivity(activeActivityId);
      if (!nextActivity) {
        setActivity(null);
        setLoading(false);
        return;
      }

      const [
        nextSessions,
        nextStaff,
        nextProfiles,
        nextStudents,
        nextActivityTerms,
        nextTerms,
      ] = await Promise.all([
        fetchActivitySessions(activeActivityId),
        fetchActivityStaff(activeActivityId),
        tenantId ? fetchProfiles(tenantId) : Promise.resolve([] as Profile[]),
        fetchActivityStudents(activeActivityId),
        fetchActivityTerms(activeActivityId),
        fetchAvailableActivityTerms(activeActivityId),
      ]);

      const linkedIds = new Set(nextActivityTerms.map((item) => item.term_id));
      const linkedTerms = nextTerms
        .filter((term) => linkedIds.has(term.id))
        .sort((a, b) => a.start_date.localeCompare(b.start_date));
      const activeTerm =
        linkedTerms.find((t) => t.is_current) ?? linkedTerms[linkedTerms.length - 1];

      const nextMemberships = activeTerm
        ? await fetchActivityMemberships(activeActivityId, activeTerm.id)
        : [];

      setActivity(nextActivity);
      setSessions(nextSessions);
      setStaffAssignments(nextStaff);
      setProfiles(nextProfiles.filter((p) => p.is_active));
      setStudents(nextStudents);
      setActivityTerms(nextActivityTerms);
      setTerms(nextTerms);
      setMemberships(nextMemberships.filter((m) => m.status === 'ACTIVE'));
      setSelectedSessionId((prev) =>
        prev && nextSessions.some((s) => s.id === prev) ? prev : nextSessions[0]?.id ?? ''
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sessions and attendance.');
    } finally {
      setLoading(false);
    }
  }, [activeActivityId, id, tenantId]);

  useEffect(() => {
    if (activeActivityId) void load();
  }, [activeActivityId, load]);

  const loadSessionAttendance = useCallback(
    async (sessionId: string) => {
      if (!sessionId) {
        setAttendanceMap({});
        return;
      }
      setAttendanceLoading(true);
      try {
        const records = await fetchActivityAttendance(sessionId);
        const nextMap: Record<string, ActivityAttendanceStatus> = {};
        for (const rec of records) {
          nextMap[rec.student_id] = rec.status;
        }
        setAttendanceMap(nextMap);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Unable to load session attendance.');
      } finally {
        setAttendanceLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadSessionAttendance(selectedSessionId);
  }, [selectedSessionId, loadSessionAttendance]);

  const profileById = useMemo(
    () => new Map(profiles.map((p) => [p.id, p])),
    [profiles]
  );

  const studentById = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students]
  );

  const rosterStudents = useMemo(() => {
    if (memberships.length > 0) {
      return memberships
        .map((m) => studentById.get(m.student_id))
        .filter((s): s is ActivityStudent => Boolean(s));
    }
    return students;
  }, [memberships, studentById, students]);

  const unassignedStaff = useMemo(
    () => profiles.filter((p) => !staffAssignments.some((s) => s.staff_id === p.id)),
    [profiles, staffAssignments]
  );

  const selectedSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) ?? null,
    [sessions, selectedSessionId]
  );

  const currentTermLabel = useMemo(() => {
    const linkedIds = new Set(activityTerms.map((item) => item.term_id));
    const current = terms.find((t) => linkedIds.has(t.id) && t.is_current) ??
      terms.find((t) => linkedIds.has(t.id));
    return current ? current.name : 'Current roster';
  }, [activityTerms, terms]);

  async function handleAddStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activity || !tenant || !staffId) return;
    setAddingStaff(true);
    try {
      const created = await createActivityStaff({
        tenant_id: tenant.id,
        branch_id: activity.branch_id,
        activity_id: activity.id,
        staff_id: staffId,
        role: staffRole,
      });
      await logAudit({
        action: 'CREATE',
        entity_type: 'ActivityStaff',
        entity_id: created.id,
        branch_id: activity.branch_id,
        new_values: { activity_id: activity.id, staff_id: staffId, role: staffRole },
      });
      setStaffAssignments((prev) => [...prev, created]);
      setStaffId('');
      toast.success('Patron / coach assigned.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to assign staff.');
    } finally {
      setAddingStaff(false);
    }
  }

  async function handleRemoveStaff(assignment: ActivityStaff) {
    try {
      await deleteActivityStaff(assignment.id);
      await logAudit({
        action: 'DELETE',
        entity_type: 'ActivityStaff',
        entity_id: assignment.id,
        branch_id: assignment.branch_id,
        old_values: { staff_id: assignment.staff_id, role: assignment.role },
      });
      setStaffAssignments((prev) => prev.filter((item) => item.id !== assignment.id));
      toast.success('Staff assignment removed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to remove staff assignment.');
    }
  }

  async function handleCreateSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activity || !tenant || !sessionDate) return;
    setCreatingSession(true);
    try {
      const created = await createActivitySession({
        tenant_id: tenant.id,
        branch_id: activity.branch_id,
        activity_id: activity.id,
        session_date: sessionDate,
        start_time: startTime || '15:30',
        end_time: endTime || '17:00',
        venue: venue.trim() || 'Main Grounds',
        notes: notes.trim(),
      });
      await logAudit({
        action: 'CREATE',
        entity_type: 'ActivitySession',
        entity_id: created.id,
        branch_id: activity.branch_id,
        new_values: { session_date: created.session_date, venue: created.venue },
      });
      setSessions((prev) => [...prev, created]);
      setSelectedSessionId(created.id);
      setSessionDialogOpen(false);
      setVenue('');
      setNotes('');
      toast.success('Activity session scheduled.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create session.');
    } finally {
      setCreatingSession(false);
    }
  }

  async function handleDeleteSession(session: ActivitySession) {
    try {
      await deleteActivitySession(session.id);
      const remaining = sessions.filter((item) => item.id !== session.id);
      setSessions(remaining);
      if (selectedSessionId === session.id) {
        setSelectedSessionId(remaining[0]?.id ?? '');
      }
      toast.success('Session removed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete session.');
    }
  }

  async function handleSaveAttendance() {
    if (!activity || !tenant || !selectedSession || rosterStudents.length === 0) return;
    const records = rosterStudents.map((student) => ({
      tenant_id: tenant.id,
      branch_id: activity.branch_id,
      activity_id: activity.id,
      session_id: selectedSession.id,
      student_id: student.id,
      status: attendanceMap[student.id] ?? ('PRESENT' as ActivityAttendanceStatus),
    }));

    setSavingAttendance(true);
    try {
      await saveActivityAttendance(records);
      await logAudit({
        action: 'UPDATE',
        entity_type: 'ActivitySessionAttendance',
        entity_id: selectedSession.id,
        branch_id: activity.branch_id,
        new_values: { session_id: selectedSession.id, count: records.length },
      });
      toast.success(`Saved attendance for ${records.length} student(s).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save attendance.');
    } finally {
      setSavingAttendance(false);
    }
  }

  if (loading) {
    return <LoadingBlock label="Loading sessions and attendance" />;
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Student life"
          title="Sessions & Attendance"
          description="Schedule practice sessions, manage patrons and coaches, and take attendance."
          actions={
            <Button asChild variant="outline">
              <Link to="/activities"><ArrowLeft className="mr-1 h-4 w-4" />Activities</Link>
            </Button>
          }
        />
        <Card className="border-destructive/30">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>Try again</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!id && activities.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Student life"
          title="Sessions & Attendance"
          description="Schedule sessions, assign patrons/coaches, and take student attendance."
        />
        <EmptyState
          title="No activities available"
          description={
            currentBranchId === ALL_BRANCHES || !currentBranchId
              ? 'Create a club, sport, or arts activity first before scheduling sessions.'
              : 'No activities exist for the selected branch yet.'
          }
          action={
            <Button asChild variant="outline">
              <Link to="/activities">Go to activities</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (!activity) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Student life" title="Sessions & Attendance" />
        <EmptyState
          title="Activity not found"
          description="Select an active activity to schedule sessions and track attendance."
          action={
            <Button asChild variant="outline">
              <Link to="/activities"><ArrowLeft className="mr-1 h-4 w-4" />Back to activities</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Student life"
        title={`${activity.name} · Sessions & Attendance`}
        description="Assign patrons and coaches, schedule meeting times, and record student attendance."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to={`/activities/${activity.id}/members`}>
                <Users className="mr-1.5 h-3.5 w-3.5" />
                Members
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to={`/activities/${activity.id}/events`}>Trips &amp; Events</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/activities"><ArrowLeft className="mr-1 h-4 w-4" />Back to activities</Link>
            </Button>
          </div>
        }
      />

      {!id && activities.length > 1 ? (
        <Card>
          <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Label htmlFor="sessions-activity-picker" className="text-sm font-medium">
                Selected activity
              </Label>
              <p className="text-xs text-muted-foreground">
                Choose the club, sport, or society whose sessions and attendance you want to manage.
              </p>
            </div>
            <Select value={activity.id} onValueChange={setSelectedActivityId}>
              <SelectTrigger id="sessions-activity-picker" className="sm:w-72">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {activities.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name} · {branchName(item.branch_id)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      ) : null}

      <section className="space-y-3">
        <SectionHeading
          title="Patrons & coaches"
          description="Assign staff members supervising this activity."
        />
        <Card>
          <CardContent className="space-y-4 p-4">
            <form className="grid gap-2 sm:grid-cols-[1fr_180px_auto]" onSubmit={handleAddStaff}>
              <Select value={staffId} onValueChange={setStaffId}>
                <SelectTrigger aria-label="Staff member" disabled={unassignedStaff.length === 0}>
                  <SelectValue
                    placeholder={
                      unassignedStaff.length ? 'Choose a staff member' : 'All staff assigned'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {unassignedStaff.map((person) => (
                    <SelectItem key={person.id} value={person.id}>
                      {person.first_name} {person.last_name} · {person.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={staffRole}
                onValueChange={(value: ActivityStaffRole) => setStaffRole(value)}
              >
                <SelectTrigger aria-label="Staff role"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STAFF_ROLES.map((role) => (
                    <SelectItem key={role} value={role}>{roleLabel(role)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="submit" disabled={!staffId || addingStaff}>
                {addingStaff ? 'Assigning…' : 'Assign staff'}
              </Button>
            </form>

            {staffAssignments.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">
                No patrons or coaches assigned yet.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {staffAssignments.map((assignment) => {
                  const person = profileById.get(assignment.staff_id);
                  return (
                    <li
                      key={assignment.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                    >
                      <div>
                        <p className="font-medium text-foreground">
                          {person ? `${person.first_name} ${person.last_name}` : 'Staff member'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {roleLabel(assignment.role)}
                          {person?.email ? ` · ${person.email}` : ''}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${person ? `${person.first_name} ${person.last_name}` : 'staff member'}`}
                        onClick={() => void handleRemoveStaff(assignment)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            title="Sessions & attendance"
            description="Select a scheduled session to mark student attendance."
          />
          <Button size="sm" onClick={() => setSessionDialogOpen(true)}>
            <Plus className="mr-1 h-4 w-4" />
            Schedule session
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardContent className="space-y-3 p-4">
              <p className="text-sm font-medium text-foreground">Scheduled sessions</p>
              {sessions.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                  No sessions scheduled yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {sessions.map((session) => {
                    const active = session.id === selectedSessionId;
                    return (
                      <li
                        key={session.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                          active ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/40'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedSessionId(session.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="font-medium tabular-nums text-foreground">
                            {formatDate(session.session_date)} · {session.start_time}–{session.end_time}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {session.venue || 'Main Grounds'}
                            {session.notes ? ` · ${session.notes}` : ''}
                          </p>
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete session on ${session.session_date}`}
                          onClick={() => void handleDeleteSession(session)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardContent className="space-y-4 p-4">
              {!selectedSession ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  Select or create a session to record student attendance.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        Attendance · {formatDate(selectedSession.session_date)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {currentTermLabel} · {rosterStudents.length} student(s)
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => void handleSaveAttendance()}
                      disabled={savingAttendance || rosterStudents.length === 0}
                    >
                      <CalendarCheck className="mr-1.5 h-4 w-4" />
                      {savingAttendance ? 'Saving…' : 'Save attendance'}
                    </Button>
                  </div>

                  {attendanceLoading ? (
                    <LoadingBlock label="Loading attendance sheet" />
                  ) : rosterStudents.length === 0 ? (
                    <EmptyState
                      title="No members enrolled"
                      description="Add students on the Members & Terms page to mark attendance for this session."
                      action={
                        <Button asChild variant="outline" size="sm">
                          <Link to={`/activities/${activity.id}/members`}>Manage members</Link>
                        </Button>
                      }
                    />
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-border">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            <th className="px-4 py-2.5 font-medium">Student</th>
                            <th className="px-4 py-2.5 text-right font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rosterStudents.map((student) => {
                            const status = attendanceMap[student.id] ?? 'PRESENT';
                            return (
                              <tr key={student.id} className="border-b border-border/60 last:border-0">
                                <td className="px-4 py-2.5">
                                  <p className="font-medium text-foreground">
                                    {student.first_name} {student.last_name}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {student.admission_number}
                                  </p>
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  <div className="inline-flex rounded-md border border-border p-0.5">
                                    {ATTENDANCE_OPTIONS.map((option) => (
                                      <button
                                        key={option}
                                        type="button"
                                        onClick={() =>
                                          setAttendanceMap((prev) => ({
                                            ...prev,
                                            [student.id]: option,
                                          }))
                                        }
                                        className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                                          status === option
                                            ? option === 'PRESENT'
                                              ? 'bg-primary text-primary-foreground'
                                              : option === 'ABSENT'
                                                ? 'bg-destructive text-destructive-foreground'
                                                : 'bg-muted text-foreground'
                                            : 'text-muted-foreground hover:text-foreground'
                                        }`}
                                      >
                                        {roleLabel(option)}
                                      </button>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      <Dialog open={sessionDialogOpen} onOpenChange={setSessionDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Schedule activity session</DialogTitle>
            <DialogDescription>
              Create a training or club meeting session for {activity.name}.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleCreateSession}>
            <DatePicker
              label="Session date"
              value={sessionDate}
              onChange={setSessionDate}
              required
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="session-start">Start time</Label>
                <Input
                  id="session-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="session-end">End time</Label>
                <Input
                  id="session-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="session-venue">Venue</Label>
              <Input
                id="session-venue"
                placeholder="e.g. Science Lab 2 or Sports Field"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="session-notes">Notes (optional)</Label>
              <Input
                id="session-notes"
                placeholder="Agenda or equipment needed"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSessionDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={creatingSession}>
                {creatingSession ? 'Saving…' : 'Save session'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
