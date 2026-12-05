import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Award, CreditCard, Plus, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader, SectionHeading } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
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
import { useAuth } from '@/contexts/AuthContext';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  createActivityAchievement,
  createActivityEvent,
  createActivityEventParticipant,
  deleteActivityAchievement,
  deleteActivityEventParticipant,
  fetchActivities,
  fetchActivity,
  fetchActivityAchievements,
  fetchActivityEventParticipants,
  fetchActivityEvents,
  fetchActivityStudents,
  logAudit,
} from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/format';
import type {
  Activity,
  ActivityAchievement,
  ActivityEvent,
  ActivityEventLevel,
  ActivityEventParticipant,
  ActivityEventType,
  Student,
} from '@/types/types';

type ActivityStudent = Pick<Student, 'id' | 'first_name' | 'last_name' | 'admission_number'>;

export default function ActivityEventsPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const { tenant, branchName, branches = [], currentBranchId } = useWorkspace();

  const [activities, setActivities] = useState<Activity[]>([]);
  const [selectedActivityId, setSelectedActivityId] = useState(id ?? '');
  const [activity, setActivity] = useState<Activity | null>(null);
  const [students, setStudents] = useState<ActivityStudent[]>([]);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [participants, setParticipants] = useState<ActivityEventParticipant[]>([]);
  const [achievements, setAchievements] = useState<ActivityAchievement[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [participantsLoading, setParticipantsLoading] = useState(false);

  const [eventDialogOpen, setEventDialogOpen] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventType, setEventType] = useState<ActivityEventType>('TRIP');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [eventVenue, setEventVenue] = useState('');
  const [eventLevel, setEventLevel] = useState<ActivityEventLevel>('INTER_SCHOOL');
  const [eventFeeMajor, setEventFeeMajor] = useState('0');
  const [creatingEvent, setCreatingEvent] = useState(false);

  const [participantStudentId, setParticipantStudentId] = useState('');
  const [addingParticipant, setAddingParticipant] = useState(false);
  const [payingParticipant, setPayingParticipant] = useState<ActivityEventParticipant | null>(null);

  // Achievements form
  const [achievementTitle, setAchievementTitle] = useState('');
  const [achievementPosition, setAchievementPosition] = useState('');
  const [achievementStudentId, setAchievementStudentId] = useState('team');
  const [achievementDate, setAchievementDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingAchievement, setSavingAchievement] = useState(false);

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
      const [nextStudents, nextEvents, nextAchievements] = await Promise.all([
        fetchActivityStudents(activeActivityId),
        fetchActivityEvents(activeActivityId),
        fetchActivityAchievements(activeActivityId),
      ]);
      setActivity(nextActivity);
      setStudents(nextStudents);
      setEvents(nextEvents);
      setAchievements(nextAchievements);
      setSelectedEventId((prev) =>
        prev && nextEvents.some((evt) => evt.id === prev) ? prev : nextEvents[0]?.id ?? ''
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load trips and events.');
    } finally {
      setLoading(false);
    }
  }, [activeActivityId, id]);

  useEffect(() => {
    if (activeActivityId) void load();
  }, [activeActivityId, load]);

  const loadParticipants = useCallback(async (eventId: string) => {
    setParticipantsLoading(true);
    try {
      setParticipants(await fetchActivityEventParticipants(eventId));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load trip participants.');
    } finally {
      setParticipantsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedEventId) {
      void loadParticipants(selectedEventId);
    } else {
      setParticipants([]);
    }
  }, [selectedEventId, loadParticipants]);

  const studentById = useMemo(
    () => new Map(students.map((student) => [student.id, student])),
    [students]
  );

  function studentName(studentId: string): string {
    const student = studentById.get(studentId);
    return student ? `${student.first_name} ${student.last_name}` : 'Unknown student';
  }

  function studentAdmissionNumber(studentId: string): string {
    return studentById.get(studentId)?.admission_number ?? '—';
  }

  async function handleCreateEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activity || !tenant || !eventTitle.trim()) return;
    const feeMajor = Number(eventFeeMajor || 0);
    if (!Number.isFinite(feeMajor) || feeMajor < 0) {
      toast.error('Event fee cannot be negative.');
      return;
    }
    const branchCurrency =
      branches.find((b) => b.id === activity.branch_id)?.currency ?? 'KES';
    setCreatingEvent(true);
    try {
      const created = await createActivityEvent({
        tenant_id: tenant.id,
        branch_id: activity.branch_id,
        activity_id: activity.id,
        title: eventTitle.trim(),
        type: eventType,
        event_date: eventDate,
        venue: eventVenue.trim() || 'Campus / Off-site',
        opponent_host: '',
        level: eventLevel,
        result: '',
        notes: '',
        fee_amount: feeMajor,
        currency: branchCurrency,
      });
      setEvents((prev) => [created, ...prev]);
      setSelectedEventId(created.id);
      setEventDialogOpen(false);
      setEventTitle('');
      setEventVenue('');
      setEventFeeMajor('0');
      toast.success('Activity trip / event scheduled.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to schedule event.');
    } finally {
      setCreatingEvent(false);
    }
  }

  async function handleAddParticipant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activity || !tenant || !selectedEventId || !participantStudentId) return;
    setAddingParticipant(true);
    try {
      await createActivityEventParticipant({
        tenant_id: tenant.id,
        branch_id: activity.branch_id,
        activity_id: activity.id,
        event_id: selectedEventId,
        student_id: participantStudentId,
        role: 'PARTICIPANT',
        guardian_consent: true,
        fee_paid: false,
      });
      setParticipantStudentId('');
      await loadParticipants(selectedEventId);
      toast.success('Student registered for event.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to register student.');
    } finally {
      setAddingParticipant(false);
    }
  }

  async function handleRemoveParticipant(participantId: string) {
    if (!selectedEventId) return;
    try {
      await deleteActivityEventParticipant(participantId);
      await loadParticipants(selectedEventId);
      toast.success('Participant removed from event.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to remove participant.');
    }
  }

  async function handleAddAchievement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activity || !tenant || !achievementTitle.trim()) return;
    setSavingAchievement(true);
    try {
      const created = await createActivityAchievement({
        tenant_id: tenant.id,
        branch_id: activity.branch_id,
        activity_id: activity.id,
        student_id: achievementStudentId === 'team' ? null : achievementStudentId,
        event_id: selectedEventId || null,
        title: achievementTitle.trim(),
        level: 'INTER_SCHOOL',
        position: achievementPosition.trim() || 'Awarded',
        achievement_date: achievementDate,
      });
      await logAudit({
        action: 'CREATE',
        entity_type: 'ActivityAchievement',
        entity_id: created.id,
        branch_id: activity.branch_id,
        new_values: { title: created.title, position: created.position },
      });
      setAchievements((prev) => [created, ...prev]);
      setAchievementTitle('');
      setAchievementPosition('');
      toast.success('Achievement recorded.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save achievement.');
    } finally {
      setSavingAchievement(false);
    }
  }

  async function handleDeleteAchievement(achievementId: string) {
    try {
      await deleteActivityAchievement(achievementId);
      setAchievements((prev) => prev.filter((item) => item.id !== achievementId));
      toast.success('Achievement deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete achievement.');
    }
  }

  if (loading) {
    return <LoadingBlock label="Loading trips, competitions & awards" />;
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Student life"
          title="Trips & Events"
          description="Schedule trips, collect participation fees, and log student awards."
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
          title="Trips & Events"
          description="Schedule competitions, field trips, and record achievements."
        />
        <EmptyState
          title="No activities available"
          description={
            currentBranchId === ALL_BRANCHES || !currentBranchId
              ? 'Create a club, sport, or arts activity first before scheduling trips or competitions.'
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
        <PageHeader eyebrow="Student life" title="Trips & Events" />
        <EmptyState
          title="Activity not found"
          description="Select an active activity to manage trips, events, and achievements."
          action={
            <Button asChild variant="outline">
              <Link to="/activities"><ArrowLeft className="mr-1 h-4 w-4" />Back to activities</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const selectedEvent = events.find((evt) => evt.id === selectedEventId) ?? null;
  const selectedEventCurrency =
    selectedEvent?.currency ||
    branches.find((b) => b.id === activity.branch_id)?.currency ||
    'KES';
  const eligibleEventStudents = students.filter(
    (student) => !participants.some((part) => part.student_id === student.id)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Student life"
        title={`${activity.name} · Trips, Events & Awards`}
        description="Schedule off-campus trips and fixtures, collect event fees online, and recognize student achievements."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to={`/activities/${activity.id}/members`}>
                <Users className="mr-1.5 h-3.5 w-3.5" />
                Members
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to={`/activities/${activity.id}/sessions`}>Sessions</Link>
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
              <Label htmlFor="events-activity-picker" className="text-sm font-medium">
                Selected activity
              </Label>
              <p className="text-xs text-muted-foreground">
                Switch between clubs, sports, and teams to manage trips and competition awards.
              </p>
            </div>
            <Select value={activity.id} onValueChange={setSelectedActivityId}>
              <SelectTrigger id="events-activity-picker" className="sm:w-72">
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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            title="Trips, competitions & event fees"
            description="Schedule trips or fixtures and collect participant event fees online via Stripe & Link."
          />
          <Button size="sm" variant="outline" onClick={() => setEventDialogOpen(true)}>
            <Plus className="mr-1 h-4 w-4" />
            New trip / event
          </Button>
        </div>
        <Card>
          <CardContent className="space-y-4 p-4">
            {events.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                No trips or events scheduled yet. Create one to track participants and collect fees online.
              </p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <div className="space-y-1.5">
                    <Label htmlFor="activity-event-select">Selected trip / event</Label>
                    <Select value={selectedEventId} onValueChange={setSelectedEventId}>
                      <SelectTrigger id="activity-event-select">
                        <SelectValue placeholder="Choose an event" />
                      </SelectTrigger>
                      <SelectContent>
                        {events.map((evt) => (
                          <SelectItem key={evt.id} value={evt.id}>
                            {evt.title} · {formatDate(evt.event_date)}
                            {Number(evt.fee_amount ?? 0) > 0
                              ? ` · ${formatCurrency(Number(evt.fee_amount ?? 0), evt.currency || selectedEventCurrency)}`
                              : ' · Free'}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {selectedEvent ? (
                    <div className="rounded-lg border border-border bg-muted/30 px-3.5 py-2 text-xs">
                      <p className="text-muted-foreground">
                        {selectedEvent.venue || 'Campus'} · Event fee
                      </p>
                      <p className="font-semibold tabular-nums text-foreground">
                        {Number(selectedEvent.fee_amount ?? 0) > 0
                          ? formatCurrency(
                              Number(selectedEvent.fee_amount ?? 0),
                              selectedEventCurrency
                            )
                          : 'Free'}
                      </p>
                    </div>
                  ) : null}
                </div>

                {selectedEvent ? (
                  <>
                    <form className="grid gap-2 sm:grid-cols-[1fr_auto]" onSubmit={handleAddParticipant}>
                      <Select
                        value={participantStudentId}
                        onValueChange={setParticipantStudentId}
                      >
                        <SelectTrigger
                          aria-label="Register student for event"
                          disabled={eligibleEventStudents.length === 0}
                        >
                          <SelectValue
                            placeholder={
                              eligibleEventStudents.length
                                ? 'Add student to event roster'
                                : 'All students registered'
                            }
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {eligibleEventStudents.map((student) => (
                            <SelectItem key={student.id} value={student.id}>
                              {student.first_name} {student.last_name} · {student.admission_number}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={!participantStudentId || addingParticipant}
                      >
                        {addingParticipant ? 'Adding…' : 'Register student'}
                      </Button>
                    </form>

                    {participantsLoading ? (
                      <LoadingBlock label="Loading event participants" />
                    ) : participants.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                        No students registered for {selectedEvent.title} yet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-border">
                        <table className="w-full min-w-[600px] text-sm">
                          <thead>
                            <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                              <th className="px-4 py-2.5 font-medium">Student</th>
                              <th className="px-4 py-2.5 font-medium">Role</th>
                              <th className="px-4 py-2.5 font-medium">Fee status</th>
                              <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {participants.map((part) => {
                              const feeAmount = Number(selectedEvent.fee_amount ?? 0);
                              const unpaidFee = feeAmount > 0 && !part.fee_paid;
                              return (
                                <tr
                                  key={part.id}
                                  className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                                >
                                  <td className="px-4 py-3 font-medium text-foreground">
                                    {studentName(part.student_id)}
                                    <p className="text-xs font-normal text-muted-foreground">
                                      {studentAdmissionNumber(part.student_id)}
                                    </p>
                                  </td>
                                  <td className="px-4 py-3 text-muted-foreground">{part.role}</td>
                                  <td className="px-4 py-3">
                                    {feeAmount <= 0 ? (
                                      <StatusBadge label="No fee" tone="neutral" />
                                    ) : part.fee_paid ? (
                                      <StatusBadge label="Paid" tone="positive" />
                                    ) : (
                                      <StatusBadge label="Fee due" tone="caution" />
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    <div className="inline-flex items-center gap-1.5">
                                      {unpaidFee ? (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => setPayingParticipant(part)}
                                        >
                                          <CreditCard className="h-3.5 w-3.5" />
                                          Pay trip fee
                                        </Button>
                                      ) : null}
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        aria-label={`Remove ${studentName(part.student_id)} from event`}
                                        onClick={() => void handleRemoveParticipant(part.id)}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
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
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <SectionHeading
          title="Achievements & awards"
          description="Record team trophies, certificates, and individual student honors."
        />
        <Card>
          <CardContent className="space-y-4 p-4">
            <form
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_140px_auto]"
              onSubmit={handleAddAchievement}
            >
              <Input
                placeholder="Award title (e.g. Regional Chess Gold)"
                value={achievementTitle}
                onChange={(e) => setAchievementTitle(e.target.value)}
                required
              />
              <Input
                placeholder="Standing / position (e.g. 1st Place)"
                value={achievementPosition}
                onChange={(e) => setAchievementPosition(e.target.value)}
              />
              <Select value={achievementStudentId} onValueChange={setAchievementStudentId}>
                <SelectTrigger aria-label="Recipient student">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="team">Team / Club Award</SelectItem>
                  {students.map((student) => (
                    <SelectItem key={student.id} value={student.id}>
                      {student.first_name} {student.last_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="date"
                value={achievementDate}
                onChange={(e) => setAchievementDate(e.target.value)}
                required
              />
              <Button type="submit" disabled={savingAchievement}>
                <Award className="mr-1.5 h-4 w-4" />
                {savingAchievement ? 'Saving…' : 'Record'}
              </Button>
            </form>

            {achievements.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                No achievements recorded yet for {activity.name}.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {achievements.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-foreground">
                        {item.title} · <span className="text-muted-foreground">{item.position}</span>
                      </p>
                      <p className="text-xs tabular-nums text-muted-foreground">
                        {item.student_id ? studentName(item.student_id) : 'Team award'} ·{' '}
                        {formatDate(item.achievement_date)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete achievement ${item.title}`}
                      onClick={() => void handleDeleteAchievement(item.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      <Dialog open={eventDialogOpen} onOpenChange={setEventDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Schedule activity trip or event</DialogTitle>
            <DialogDescription>
              Set an optional per-student participation fee to accept online Link &amp; card payments.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleCreateEvent}>
            <div className="space-y-1.5">
              <Label htmlFor="event-title">Event title</Label>
              <Input
                id="event-title"
                placeholder="e.g. Science Congress Regional Trip"
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="event-type">Event type</Label>
                <Select
                  value={eventType}
                  onValueChange={(val: ActivityEventType) => setEventType(val)}
                >
                  <SelectTrigger id="event-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TRIP">Trip</SelectItem>
                    <SelectItem value="COMPETITION">Competition</SelectItem>
                    <SelectItem value="MATCH">Match</SelectItem>
                    <SelectItem value="PERFORMANCE">Performance</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="event-level">Level</Label>
                <Select
                  value={eventLevel}
                  onValueChange={(val: ActivityEventLevel) => setEventLevel(val)}
                >
                  <SelectTrigger id="event-level">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INTRA_SCHOOL">Intra-school</SelectItem>
                    <SelectItem value="INTER_SCHOOL">Inter-school</SelectItem>
                    <SelectItem value="COUNTY">County</SelectItem>
                    <SelectItem value="NATIONAL">National</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <DatePicker
                label="Event date"
                value={eventDate}
                onChange={setEventDate}
                required
              />
              <div className="space-y-1.5">
                <Label htmlFor="event-fee">Fee ({selectedEventCurrency})</Label>
                <Input
                  id="event-fee"
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  value={eventFeeMajor}
                  onChange={(e) => setEventFeeMajor(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-venue">Venue / destination</Label>
              <Input
                id="event-venue"
                placeholder="e.g. Nairobi National Museum"
                value={eventVenue}
                onChange={(e) => setEventVenue(e.target.value)}
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEventDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={creatingEvent}>
                {creatingEvent ? 'Saving…' : 'Save event'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {payingParticipant && selectedEvent && tenant ? (
        <StripeCheckoutDialog
          open={Boolean(payingParticipant)}
          onOpenChange={(open) => {
            if (!open) setPayingParticipant(null);
          }}
          tenantId={tenant.id}
          purpose="ACTIVITY_EVENT"
          participantId={payingParticipant.id}
          amountCents={Math.round(Number(selectedEvent.fee_amount ?? 0) * 100)}
          email={profile?.email ?? undefined}
          title={`Pay trip fee · ${selectedEvent.title}`}
          description={`Participation fee for ${studentName(payingParticipant.student_id)} via Link or card.`}
          onSuccess={() => {
            void loadParticipants(selectedEvent.id);
          }}
        />
      ) : null}
    </div>
  );
}
