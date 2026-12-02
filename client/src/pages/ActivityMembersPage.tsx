import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Search, UserMinus } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader, SectionHeading } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  createActivityMembership,
  createActivityTerm,
  deleteActivityTerm,
  fetchActivity,
  fetchActivityMemberships,
  fetchActivityStudents,
  fetchActivityTerms,
  fetchAvailableActivityTerms,
  logAudit,
  updateActivityMembership,
} from '@/lib/api';
import { formatDate } from '@/lib/format';
import type {
  AcademicTerm,
  Activity,
  ActivityMembership,
  ActivityMembershipRole,
  ActivityTerm,
  Student,
} from '@/types/types';

const MEMBERSHIP_ROLES: ActivityMembershipRole[] = ['MEMBER', 'CAPTAIN', 'OFFICIAL'];
const MEMBER_PAGE_SIZE = 25;

type ActivityStudent = Pick<Student, 'id' | 'first_name' | 'last_name' | 'admission_number'>;

function activityTypeLabel(type: Activity['type']): string {
  return type === 'ARTS' ? 'Arts' : type.charAt(0) + type.slice(1).toLowerCase();
}

function termLabel(term: AcademicTerm): string {
  return `${term.name} · ${term.start_date.slice(0, 4)}`;
}

export default function ActivityMembersPage() {
  const { id } = useParams<{ id: string }>();
  const { tenant, branchName } = useWorkspace();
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
  const [memberPage, setMemberPage] = useState(1);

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

      const [nextActivityTerms, nextTerms, nextStudents] = await Promise.all([
        fetchActivityTerms(id),
        fetchAvailableActivityTerms(id),
        fetchActivityStudents(id),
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
      setSelectedTermId(defaultTerm?.id ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load activity members.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    // Load the activity and member data when the route changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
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

  const totalMemberPages = Math.max(1, Math.ceil(filteredMemberships.length / MEMBER_PAGE_SIZE));
  const safeMemberPage = Math.min(memberPage, totalMemberPages);
  const pageStart = (safeMemberPage - 1) * MEMBER_PAGE_SIZE;
  const pageEnd = Math.min(pageStart + MEMBER_PAGE_SIZE, filteredMemberships.length);
  const visibleMemberships = filteredMemberships.slice(pageStart, pageEnd);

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
      // The loader updates membership/loading state from the request result.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void loadMembers(activity.id, selectedTermId);
    } else {
      setMemberships([]);
    }
  }, [activity, loadMembers, selectedTermId]);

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
      setMemberPage(1);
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
      setMemberPage(1);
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
        setMemberPage(1);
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
      setMemberPage(1);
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
                  setMemberPage(1);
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
                            setMemberPage(1);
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
                          setMemberPage(1);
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
                      <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <p aria-live="polite" className="text-xs text-muted-foreground">
                          Showing {pageStart + 1}–{pageEnd} of {filteredMemberships.length} members
                        </p>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={safeMemberPage <= 1}
                            onClick={() => setMemberPage((page) => Math.max(1, page - 1))}
                          >
                            Previous
                          </Button>
                          <span className="text-xs text-muted-foreground">
                            Page {safeMemberPage} of {totalMemberPages}
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={safeMemberPage >= totalMemberPages}
                            onClick={() => setMemberPage((page) => Math.min(totalMemberPages, page + 1))}
                          >
                            Next
                          </Button>
                        </div>
                      </div>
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
    </div>
  );
}
