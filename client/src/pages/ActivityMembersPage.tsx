import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, CreditCard, Plus, Search, Trash2, UserMinus } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader, SectionHeading } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import { usePagination } from '@/hooks/use-pagination';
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
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  createActivityEvent,
  createActivityEventParticipant,
  createActivityMembership,
  createActivityTerm,
  deleteActivityEventParticipant,
  deleteActivityTerm,
  fetchActivity,
  fetchActivityEventParticipants,
  fetchActivityEvents,
  fetchActivityMemberships,
  fetchActivityStudents,
  fetchActivityTerms,
  fetchAvailableActivityTerms,
  logAudit,
  updateActivityMembership,
} from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/format';
import type {
  AcademicTerm,
  Activity,
  ActivityEvent,
  ActivityEventLevel,
  ActivityEventParticipant,
  ActivityEventType,
  ActivityMembership,
  ActivityMembershipRole,
  ActivityTerm,
  Student,
} from '@/types/types';

const MEMBERSHIP_ROLES: ActivityMembershipRole[] = ['MEMBER', 'CAPTAIN', 'OFFICIAL'];

type ActivityStudent = Pick<Student, 'id' | 'first_name' | 'last_name' | 'admission_number'>;

function activityTypeLabel(type: Activity['type']): string {
  return type === 'ARTS' ? 'Arts' : type.charAt(0) + type.slice(1).toLowerCase();
}

function termLabel(term: AcademicTerm): string {
  return `${term.name} · ${term.start_date.slice(0, 4)}`;
}

export default function ActivityMembersPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const { tenant, branchName, branches = [] } = useWorkspace();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [activityTerms, setActivityTerms] = useState<ActivityTerm[]>([]);
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [students, setStudents] = useState<ActivityStudent[]>([]);
  const [memberships, setMemberships] = useState<ActivityMembership[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [membersLoading, setMembersLoading] = useState(false);
  const [selectedTermId, setSelectedTermId] = useState('');
  const [newTermId, setNewTermId] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedRole, setSelectedRole] = useState<ActivityMembershipRole>('MEMBER');
  const [addingMember, setAddingMember] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'all' | ActivityMembership['status']>('all');

  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [participants, setParticipants] = useState<ActivityEventParticipant[]>([]);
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

  const load = useCallback(async () => {
    if (!id) {
      setActivity(null);
      setError('This activity could not be found.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const nextActivity = await fetchActivity(id);
      if (!nextActivity) {
        setActivity(null);
        setActivityTerms([]);
        setTerms([]);
        setStudents([]);
        setMemberships([]);
        setSelectedTermId('');
        return;
      }

      const [nextActivityTerms, nextTerms, nextStudents, nextEvents] = await Promise.all([
        fetchActivityTerms(id),
        fetchAvailableActivityTerms(id),
        fetchActivityStudents(id),
        typeof fetchActivityEvents === 'function'
          ? fetchActivityEvents(id)
          : Promise.resolve([]),
      ]);
      const linkedTermIds = new Set(nextActivityTerms.map((activityTerm) => activityTerm.term_id));
      const linkedTerms = nextTerms
        .filter((term) => linkedTermIds.has(term.id))
        .sort((first, second) => first.start_date.localeCompare(second.start_date));
      const defaultTerm = linkedTerms.find((term) => term.is_current)
        ?? linkedTerms[linkedTerms.length - 1];

      setActivity(nextActivity);
      setActivityTerms(nextActivityTerms);
      setTerms(nextTerms);
      setStudents(nextStudents);
      setEvents(nextEvents);
      setSelectedEventId((prev) =>
        prev && nextEvents.some((evt) => evt.id === prev) ? prev : nextEvents[0]?.id ?? ''
      );
      setSelectedTermId(defaultTerm?.id ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load activity members.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const activityTermOptions = useMemo(
    () => activityTerms.flatMap((activityTerm) => {
      const term = terms.find((item) => item.id === activityTerm.term_id);
      return term ? [{ ...activityTerm, term }] : [];
    }),
    [activityTerms, terms]
  );

  const eligibleStudents = useMemo(
    () => students.filter((student) => !memberships.some(
      (membership) => membership.student_id === student.id && membership.status === 'ACTIVE'
    )),
    [students, memberships]
  );

  const studentById = useMemo(
    () => new Map(students.map((student) => [student.id, student])),
    [students]
  );

  const filteredMemberships = useMemo(() => {
    const query = memberSearch.trim().toLowerCase();
    return memberships.filter((membership) => {
      const student = studentById.get(membership.student_id);
      const searchableText = [
        student?.first_name,
        student?.last_name,
        student?.admission_number,
        membership.role,
        membership.status,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return (
        (memberStatusFilter === 'all' || membership.status === memberStatusFilter) &&
        (!query || searchableText.includes(query))
      );
    });
  }, [memberSearch, memberStatusFilter, memberships, studentById]);

  const membersPagination = usePagination(filteredMemberships);
  const visibleMemberships = membersPagination.pageItems;

  const loadMembers = useCallback(async (activityId: string, termId: string) => {
    setMembersLoading(true);
    setMemberships([]);
    try {
      setMemberships(await fetchActivityMemberships(activityId, termId));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load activity members.');
    } finally {
      setMembersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activity && selectedTermId) {
      void loadMembers(activity.id, selectedTermId);
    } else {
      setMemberships([]);
    }
  }, [activity, loadMembers, selectedTermId]);

  const loadParticipants = useCallback(async (eventId: string) => {
    setParticipantsLoading(true);
    try {
      const list =
        typeof fetchActivityEventParticipants === 'function'
          ? await fetchActivityEventParticipants(eventId)
          : [];
      setParticipants(list);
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

  function studentName(studentId: string): string {
    const student = studentById.get(studentId);
    return student
      ? `${student.first_name} ${student.last_name}`
      : 'Unknown student';
  }

  function studentAdmissionNumber(studentId: string): string {
    return studentById.get(studentId)?.admission_number ?? '—';
  }

  function handleMemberStatusFilter(value: string) {
    if (value === 'all' || value === 'ACTIVE' || value === 'WITHDRAWN') {
      setMemberStatusFilter(value);
      membersPagination.setPage(1);
    }
  }

  async function handleAddTerm() {
    if (!activity || !newTermId) return;
    if (!tenant) {
      toast.error('No school workspace is available.');
      return;
    }
    const term = terms.find((item) => item.id === newTermId);
    if (!term) return;

    try {
      const linked = await createActivityTerm({
        tenant_id: tenant.id,
        branch_id: activity.branch_id,
        activity_id: activity.id,
        academic_year_id: term.academic_year_id,
        term_id: term.id,
      });
      setActivityTerms((current) => [...current, linked]);
      setSelectedTermId(term.id);
      membersPagination.setPage(1);
      setNewTermId('');
      await logAudit({
        action: 'CREATE',
        entity_type: 'ActivityTerm',
        entity_id: linked.id,
        branch_id: activity.branch_id,
        new_values: { activity_id: activity.id, term_id: term.id },
      });
      toast.success('Term added to activity.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add this term.');
    }
  }

  async function handleRemoveTerm(activityTerm: ActivityTerm) {
    try {
      await deleteActivityTerm(activityTerm.id);
      await logAudit({
        action: 'DELETE',
        entity_type: 'ActivityTerm',
        entity_id: activityTerm.id,
        branch_id: activityTerm.branch_id,
        old_values: { activity_id: activityTerm.activity_id, term_id: activityTerm.term_id },
      });
      const remainingLinks = activityTerms.filter((item) => item.id !== activityTerm.id);
      setActivityTerms(remainingLinks);
      if (selectedTermId === activityTerm.term_id) {
        const remainingTermIds = new Set(remainingLinks.map((item) => item.term_id));
        const remainingTerms = terms
          .filter((term) => remainingTermIds.has(term.id))
          .sort((first, second) => first.start_date.localeCompare(second.start_date));
        const nextTerm = remainingTerms.find((term) => term.is_current)
          ?? remainingTerms[remainingTerms.length - 1];
        setSelectedTermId(nextTerm?.id ?? '');
        membersPagination.setPage(1);
      }
      toast.success('Term removed from activity.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to remove this term.');
    }
  }

  async function handleAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activity || !selectedTermId || !selectedStudentId) return;
    if (!tenant) {
      toast.error('No school workspace is available.');
      return;
    }

    setAddingMember(true);
    try {
      const withdrawn = memberships.find(
        (membership) =>
          membership.student_id === selectedStudentId && membership.status === 'WITHDRAWN'
      );
      let membershipId: string;
      if (withdrawn) {
        await updateActivityMembership(withdrawn.id, { role: selectedRole, status: 'ACTIVE' });
        membershipId = withdrawn.id;
      } else {
        const created = await createActivityMembership({
          tenant_id: tenant.id,
          branch_id: activity.branch_id,
          activity_id: activity.id,
          student_id: selectedStudentId,
          term_id: selectedTermId,
          role: selectedRole,
          status: 'ACTIVE',
        });
        membershipId = created.id;
      }
      await logAudit({
        action: withdrawn ? 'UPDATE' : 'CREATE',
        entity_type: 'ActivityMembership',
        entity_id: membershipId,
        branch_id: activity.branch_id,
        old_values: withdrawn
          ? { status: withdrawn.status, role: withdrawn.role }
          : null,
        new_values: {
          activity_id: activity.id,
          student_id: selectedStudentId,
          term_id: selectedTermId,
          role: selectedRole,
        },
      });
      setSelectedStudentId('');
      membersPagination.setPage(1);
      await loadMembers(activity.id, selectedTermId);
      toast.success('Student added to activity.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add this student.');
    } finally {
      setAddingMember(false);
    }
  }

  async function handleWithdraw(membership: ActivityMembership) {
    try {
      await updateActivityMembership(membership.id, { role: membership.role, status: 'WITHDRAWN' });
      await logAudit({
        action: 'UPDATE',
        entity_type: 'ActivityMembership',
        entity_id: membership.id,
        branch_id: membership.branch_id,
        old_values: { status: membership.status, role: membership.role },
        new_values: { status: 'WITHDRAWN', role: membership.role },
      });
      await loadMembers(membership.activity_id, membership.term_id);
      toast.success('Student withdrawn from activity.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to withdraw this student.');
    }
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

  if (loading) {
    return <LoadingBlock label="Loading activity members" />;
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Activity members"
          description="Manage scheduled terms and student memberships."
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

  if (!activity) {
    return (
      <div className="space-y-6">
        <PageHeader title="Activity members" />
        <EmptyState
          title="Activity not found"
          description="This activity may have been removed or may not be available in the current school."
          action={
            <Button asChild variant="outline">
              <Link to="/activities"><ArrowLeft className="mr-1 h-4 w-4" />Back to activities</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const activeMembershipCount = memberships.filter((membership) => membership.status === 'ACTIVE').length;
  const availableTerms = terms.filter(
    (term) => !activityTerms.some((activityTerm) => activityTerm.term_id === term.id)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${activity.name} members`}
        description={activity.description || 'Schedule terms and manage this activity’s student roster.'}
        actions={
          <Button asChild variant="outline">
            <Link to="/activities"><ArrowLeft className="mr-1 h-4 w-4" />Back to activities</Link>
          </Button>
        }
      />

      <Card>
        <CardContent className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Branch</p>
            <p className="mt-1 text-sm font-medium">{branchName(activity.branch_id)}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Type</p>
            <p className="mt-1 text-sm font-medium">{activityTypeLabel(activity.type)}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Status</p>
            <div className="mt-1">
              <StatusBadge
                label={activity.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                tone={activity.status === 'ACTIVE' ? 'positive' : 'neutral'}
              />
            </div>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Capacity</p>
            <p className="mt-1 text-sm font-medium">{activity.max_members ?? 'Unlimited'}</p>
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <SectionHeading
          title="Scheduled terms"
          description="Choose the academic terms when this activity runs."
        />
        <Card>
          <CardContent className="space-y-4 p-4">
            {activityTermOptions.length > 0 ? (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {activityTermOptions.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <span className="text-sm font-medium">{termLabel(item.term)}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${termLabel(item.term)}`}
                      onClick={() => void handleRemoveTerm(item)}
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">
                No terms scheduled yet. Add a term to start enrolling students.
              </p>
            )}
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <Select value={newTermId} onValueChange={setNewTermId}>
                <SelectTrigger aria-label="Academic term to add">
                  <SelectValue placeholder="Choose an academic term" />
                </SelectTrigger>
                <SelectContent>
                  {availableTerms.map((term) => (
                    <SelectItem key={term.id} value={term.id}>{termLabel(term)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={() => void handleAddTerm()} disabled={!newTermId}>
                <CalendarDays className="mr-1 h-4 w-4" />
                Add term
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            title="Members"
            description="Enroll active students from this branch and review the selected term’s roster."
          />
          {activityTermOptions.length > 0 ? (
            <div className="w-full space-y-2 sm:w-64">
              <Label htmlFor="membership-term">Membership term</Label>
              <Select
                value={selectedTermId}
                onValueChange={(value) => {
                  setSelectedTermId(value);
                  membersPagination.setPage(1);
                }}
              >
                <SelectTrigger id="membership-term"><SelectValue placeholder="Select a term" /></SelectTrigger>
                <SelectContent>
                  {activityTermOptions.map((item) => (
                    <SelectItem key={item.id} value={item.term_id}>{termLabel(item.term)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </div>
        <Card>
          <CardContent className="space-y-4 p-4">
            {activityTermOptions.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                Schedule a term above before enrolling students.
              </p>
            ) : selectedTermId ? (
              <>
                <form className="grid gap-2 sm:grid-cols-[1fr_160px_auto]" onSubmit={handleAddMember}>
                  <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
                    <SelectTrigger aria-label="Student" disabled={eligibleStudents.length === 0}>
                      <SelectValue placeholder={eligibleStudents.length ? 'Choose an active student' : 'No eligible students'} />
                    </SelectTrigger>
                    <SelectContent>
                      {eligibleStudents.map((student) => (
                        <SelectItem key={student.id} value={student.id}>
                          {student.first_name} {student.last_name} · {student.admission_number}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={selectedRole}
                    onValueChange={(value: ActivityMembershipRole) => setSelectedRole(value)}
                  >
                    <SelectTrigger aria-label="Membership role"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MEMBERSHIP_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>{role[0] + role.slice(1).toLowerCase()}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="submit"
                    disabled={!selectedStudentId || eligibleStudents.length === 0 || addingMember}
                  >
                    {addingMember ? 'Adding…' : 'Add member'}
                  </Button>
                </form>

                <div className="overflow-hidden rounded-lg border border-border">
                  <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/30 px-4 py-3">
                    <p className="text-sm font-medium">Member roster</p>
                    <p className="text-xs text-muted-foreground">
                      {activeMembershipCount} active · {memberships.length} total
                    </p>
                  </div>
                  <div className="grid gap-3 border-b border-border p-3 sm:grid-cols-[minmax(0,1fr)_180px]">
                    <div className="space-y-2">
                      <Label htmlFor="member-search">Search members</Label>
                      <div className="relative">
                        <Search
                          aria-hidden="true"
                          className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                        />
                        <Input
                          id="member-search"
                          type="search"
                          value={memberSearch}
                          onChange={(event) => {
                            setMemberSearch(event.target.value);
                            membersPagination.setPage(1);
                          }}
                          placeholder="Name, admission number, or role"
                          className="pl-9"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="member-status-filter">Status</Label>
                      <Select value={memberStatusFilter} onValueChange={handleMemberStatusFilter}>
                        <SelectTrigger id="member-status-filter">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All statuses</SelectItem>
                          <SelectItem value="ACTIVE">Active</SelectItem>
                          <SelectItem value="WITHDRAWN">Withdrawn</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  {membersLoading ? <LoadingBlock label="Loading members" /> : memberships.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                      No members in this term yet.
                    </p>
                  ) : filteredMemberships.length === 0 ? (
                    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
                      <p className="text-sm text-muted-foreground">No members match these filters.</p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setMemberSearch('');
                          setMemberStatusFilter('all');
                          membersPagination.setPage(1);
                        }}
                      >
                        Clear filters
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[760px] text-sm">
                          <caption className="sr-only">Activity member roster</caption>
                          <thead>
                            <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                              <th scope="col" className="px-4 py-3 font-medium">Student</th>
                              <th scope="col" className="px-4 py-3 font-medium">Role</th>
                              <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Joined</th>
                              <th scope="col" className="px-4 py-3 font-medium">Status</th>
                              <th scope="col" className="px-4 py-3 text-right font-medium">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleMemberships.map((membership) => (
                              <tr
                                key={membership.id}
                                className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                              >
                                <th scope="row" className="px-4 py-3 text-left">
                                  <p className="font-medium text-foreground">
                                    {studentName(membership.student_id)}
                                  </p>
                                  <p className="mt-0.5 text-xs text-muted-foreground">
                                    {studentAdmissionNumber(membership.student_id)}
                                  </p>
                                </th>
                                <td className="whitespace-nowrap px-4 py-3">
                                  {membership.role[0] + membership.role.slice(1).toLowerCase()}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {formatDate(membership.joined_at)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <StatusBadge
                                    label={membership.status === 'ACTIVE' ? 'Active' : 'Withdrawn'}
                                    tone={membership.status === 'ACTIVE' ? 'positive' : 'critical'}
                                  />
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-right">
                                  {membership.status === 'ACTIVE' ? (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      aria-label={`Withdraw ${studentName(membership.student_id)}`}
                                      onClick={() => void handleWithdraw(membership)}
                                    >
                                      <UserMinus className="mr-1 h-4 w-4" />
                                      Withdraw
                                    </Button>
                                  ) : null}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <TablePagination
                        page={membersPagination.page}
                        pageSize={membersPagination.pageSize}
                        totalItems={membersPagination.totalItems}
                        onPageChange={membersPagination.setPage}
                        onPageSizeChange={membersPagination.setPageSize}
                        itemLabel="members"
                      />
                    </>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Select a membership term to view its roster.</p>
            )}
          </CardContent>
        </Card>
      </section>

      {(() => {
        const selectedEvent = events.find((evt) => evt.id === selectedEventId) ?? null;
        const selectedEventCurrency =
          selectedEvent?.currency ||
          branches.find((b) => b.id === activity.branch_id)?.currency ||
          'KES';
        const eligibleEventStudents = students.filter(
          (student) => !participants.some((part) => part.student_id === student.id)
        );
        return (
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
                          <p className="tabular font-semibold text-foreground">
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
          </section>
        );
      })()}
    </div>
  );
}
