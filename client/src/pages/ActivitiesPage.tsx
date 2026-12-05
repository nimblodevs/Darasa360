import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Activity as ActivityIcon, CalendarDays, CheckCircle2, Pencil, Plus, Search, UsersRound, X } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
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
import { FloatingInput } from '@/components/ui/floating-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ALL_BRANCHES, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  createActivity,
  fetchActivities,
  fetchActivityTerms,
  logAudit,
  updateActivity,
} from '@/lib/api';
import type {
  Activity,
  ActivityStatus,
  ActivityTerm,
  ActivityType,
} from '@/types/types';

interface ActivityForm {
  branch_id: string;
  name: string;
  type: ActivityType;
  description: string;
  status: ActivityStatus;
  max_members: string;
}

const EMPTY_FORM: ActivityForm = {
  branch_id: '',
  name: '',
  type: 'CLUB',
  description: '',
  status: 'ACTIVE',
  max_members: '',
};

const ACTIVITY_TYPES: ActivityType[] = ['CLUB', 'SPORT', 'ARTS', 'OTHER'];

function activityTypeLabel(type: ActivityType): string {
  return type === 'ARTS' ? 'Arts' : type.charAt(0) + type.slice(1).toLowerCase();
}

export default function ActivitiesPage() {
  const { tenant, currentBranchId, scopedBranches, branchName } = useWorkspace();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [activityTerms, setActivityTerms] = useState<ActivityTerm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [branchFilter, setBranchFilter] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [form, setForm] = useState<ActivityForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextActivities, nextActivityTerms] = await Promise.all([
        fetchActivities(),
        fetchActivityTerms(),
      ]);
      setActivities(nextActivities);
      setActivityTerms(nextActivityTerms);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load co-curricular activities.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeBranchFilter = branchFilter ?? currentBranchId;

  const filteredActivities = useMemo(
    () => {
      const query = searchQuery.trim().toLowerCase();
      return activities.filter(
        (activity) =>
          (activeBranchFilter === ALL_BRANCHES || activity.branch_id === activeBranchFilter) &&
          (typeFilter === 'all' || activity.type === typeFilter) &&
          (statusFilter === 'all' || activity.status === statusFilter) &&
          (!query ||
            `${activity.name} ${activity.description} ${branchName(activity.branch_id)}`
              .toLowerCase()
              .includes(query))
      );
    },
    [activities, activeBranchFilter, typeFilter, statusFilter, searchQuery, branchName]
  );

  const activitiesPagination = usePagination(filteredActivities);

  const activitySummary = useMemo(
    () => ({
      total: activities.length,
      active: activities.filter((activity) => activity.status === 'ACTIVE').length,
      scheduled: new Set(activityTerms.map((activityTerm) => activityTerm.activity_id)).size,
    }),
    [activities, activityTerms]
  );

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY_FORM, branch_id: activeBranchFilter !== ALL_BRANCHES
      ? activeBranchFilter
      : scopedBranches[0]?.id ?? '' });
    setFormOpen(true);
  }

  function clearFilters() {
    setBranchFilter(null);
    setTypeFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  }

  function openEdit(activity: Activity) {
    setEditing(activity);
    setForm({
      branch_id: activity.branch_id,
      name: activity.name,
      type: activity.type,
      description: activity.description,
      status: activity.status,
      max_members: activity.max_members === null ? '' : String(activity.max_members),
    });
    setFormOpen(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenant) {
      toast.error('No school workspace is available.');
      return;
    }
    const name = form.name.trim();
    const maxMembers = form.max_members.trim() ? Number(form.max_members) : null;
    if (!form.branch_id || !name) {
      toast.error('Select a branch and enter an activity name.');
      return;
    }
    if (maxMembers !== null && (!Number.isInteger(maxMembers) || maxMembers < 1)) {
      toast.error('Maximum members must be a positive whole number.');
      return;
    }
    const values = {
      branch_id: form.branch_id,
      name,
      type: form.type,
      description: form.description.trim(),
      status: form.status,
      max_members: maxMembers,
      min_grade_level_id: null,
    };

    setSaving(true);
    try {
      if (editing) {
        await updateActivity(editing.id, values);
        await logAudit({
          action: 'UPDATE',
          entity_type: 'Activity',
          entity_id: editing.id,
          branch_id: form.branch_id,
          old_values: {
            name: editing.name,
            type: editing.type,
            status: editing.status,
            max_members: editing.max_members,
          },
          new_values: values,
        });
        toast.success('Activity updated.');
      } else {
        const created = await createActivity({
          tenant_id: tenant.id,
          ...values,
        });
        await logAudit({
          action: 'CREATE',
          entity_type: 'Activity',
          entity_id: created.id,
          branch_id: created.branch_id,
          new_values: values,
        });
        toast.success('Activity created.');
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save the activity.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Student life"
        title="Co-curricular activities"
        description="Manage clubs, sports and other activities, their term schedules and student memberships."
        actions={
          <Button size="sm" onClick={openCreate} disabled={scopedBranches.length === 0}>
            <Plus className="mr-1 h-4 w-4" />
            New activity
          </Button>
        }
      />

      {!loading && !error ? (
        <section aria-label="Activity overview" className="grid gap-3 sm:grid-cols-3">
          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-sm text-muted-foreground">Total activities</p>
                <p className="mt-1 text-2xl font-semibold tracking-tight">{activitySummary.total}</p>
              </div>
              <ActivityIcon aria-hidden="true" className="h-5 w-5 text-primary" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-sm text-muted-foreground">Active</p>
                <p className="mt-1 text-2xl font-semibold tracking-tight">{activitySummary.active}</p>
              </div>
              <CheckCircle2 aria-hidden="true" className="h-5 w-5 text-primary" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-sm text-muted-foreground">Scheduled</p>
                <p className="mt-1 text-2xl font-semibold tracking-tight">{activitySummary.scheduled}</p>
              </div>
              <CalendarDays aria-hidden="true" className="h-5 w-5 text-primary" />
            </CardContent>
          </Card>
        </section>
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-4 p-4 xl:flex-row xl:items-end xl:justify-between">
          <div className="grid w-full gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-2 sm:col-span-2 xl:col-span-1">
              <Label htmlFor="activity-search">Search activities</Label>
              <div className="relative">
                <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="activity-search"
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Name, description, or branch"
                  className="pl-9"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="activity-branch-filter">Branch</Label>
              <Select value={activeBranchFilter} onValueChange={setBranchFilter}>
                <SelectTrigger id="activity-branch-filter" className="sm:w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_BRANCHES}>All branches</SelectItem>
                  {scopedBranches.map((branch) => (
                    <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="activity-type-filter">Type</Label>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger id="activity-type-filter" className="sm:w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {ACTIVITY_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>{activityTypeLabel(type)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="activity-status-filter">Status</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger id="activity-status-filter" className="sm:w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="INACTIVE">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <p aria-live="polite" className="shrink-0 text-xs font-medium text-muted-foreground">
            Showing {filteredActivities.length} of {activities.length}{' '}
            {activities.length === 1 ? 'activity' : 'activities'}
          </p>
        </CardContent>
      </Card>

      {loading ? <LoadingBlock label="Loading activities" /> : null}
      {!loading && error ? (
        <Card className="border-destructive/30">
          <CardContent className="flex items-center justify-between gap-3 p-5">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>Try again</Button>
          </CardContent>
        </Card>
      ) : null}
      {!loading && !error && filteredActivities.length === 0 ? (
        <EmptyState
          title={activities.length === 0 ? 'No activities yet' : 'No matching activities'}
          description={
            activities.length === 0
              ? 'Create an activity to start scheduling terms and managing student memberships.'
              : 'Try another search or adjust your filters to find an activity.'
          }
          action={activities.length === 0 ? (
            <Button size="sm" onClick={openCreate} disabled={scopedBranches.length === 0}>
              <Plus className="mr-1 h-4 w-4" />
              Create your first activity
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={clearFilters}>
              <X className="mr-1 h-4 w-4" />
              Clear search and filters
            </Button>
          )}
        />
      ) : null}
      {!loading && !error && filteredActivities.length > 0 ? (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    <th className="px-5 py-3 font-medium">Activity</th>
                    <th className="px-5 py-3 font-medium">Branch</th>
                    <th className="px-5 py-3 font-medium">Type</th>
                    <th className="px-5 py-3 font-medium">Capacity</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {activitiesPagination.pageItems.map((activity) => (
                    <tr key={activity.id} className="border-b border-border/60 last:border-0">
                      <td className="px-5 py-3">
                        <p className="font-medium text-foreground">{activity.name}</p>
                        {activity.description ? (
                          <p className="mt-0.5 max-w-sm truncate text-xs text-muted-foreground">
                            {activity.description}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">{branchName(activity.branch_id)}</td>
                      <td className="px-5 py-3">{activityTypeLabel(activity.type)}</td>
                      <td className="px-5 py-3">{activity.max_members ?? 'Unlimited'}</td>
                      <td className="px-5 py-3">
                        <StatusBadge
                          label={activity.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                          tone={activity.status === 'ACTIVE' ? 'positive' : 'neutral'}
                        />
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                          >
                            <Link
                              to={`/activities/${activity.id}/members`}
                              aria-label={`Manage ${activity.name} members at ${branchName(activity.branch_id)}`}
                            >
                              <UsersRound className="mr-1 h-4 w-4" />
                              Members
                            </Link>
                          </Button>
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                          >
                            <Link
                              to={`/activities/${activity.id}/sessions`}
                              aria-label={`Manage ${activity.name} sessions`}
                            >
                              Sessions
                            </Link>
                          </Button>
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                          >
                            <Link
                              to={`/activities/${activity.id}/events`}
                              aria-label={`Manage ${activity.name} trips and events`}
                            >
                              Events
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Edit ${activity.name}`}
                            onClick={() => openEdit(activity)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={activitiesPagination.page}
              pageSize={activitiesPagination.pageSize}
              totalItems={activitiesPagination.totalItems}
              onPageChange={activitiesPagination.setPage}
              onPageSizeChange={activitiesPagination.setPageSize}
              itemLabel="activities"
            />
          </CardContent>
        </Card>
      ) : null}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit activity' : 'Create activity'}</DialogTitle>
            <DialogDescription>
              Activities are managed within a branch. Schedule terms and manage students from the activity members page.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleSave}>
            <FloatingInput
              id="activity-name"
              label="Name"
              value={form.name}
              onChange={(event) => setForm((v) => ({ ...v, name: event.target.value }))}
              required
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="activity-branch">Branch</Label>
                <Select
                  value={form.branch_id}
                  disabled={editing !== null}
                  onValueChange={(value) => setForm((v) => ({ ...v, branch_id: value }))}
                >
                  <SelectTrigger id="activity-branch"><SelectValue placeholder="Select branch" /></SelectTrigger>
                  <SelectContent>
                    {scopedBranches.map((branch) => (
                      <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-type">Type</Label>
                <Select value={form.type} onValueChange={(value: ActivityType) => setForm((v) => ({ ...v, type: value }))}>
                  <SelectTrigger id="activity-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ACTIVITY_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>{activityTypeLabel(type)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="activity-description">Description</Label>
              <Textarea id="activity-description" value={form.description} onChange={(event) => setForm((v) => ({ ...v, description: event.target.value }))} rows={3} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col justify-end">
                <FloatingInput
                  id="activity-capacity"
                  label="Maximum members"
                  type="number"
                  min="1"
                  step="1"
                  value={form.max_members}
                  onChange={(event) => setForm((v) => ({ ...v, max_members: event.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-status">Status</Label>
                <Select value={form.status} onValueChange={(value: ActivityStatus) => setForm((v) => ({ ...v, status: value }))}>
                  <SelectTrigger id="activity-status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="INACTIVE">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create activity'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

    </div>
  );
}
