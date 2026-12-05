import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDownUp,
  Building2,
  CreditCard,
  Eye,
  Pencil,
  Plus,
  Power,
  School,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import {
  SCHOOL_OWNERSHIP_TONE,
  StatusBadge,
  SUBSCRIPTION_STATUS_TONE,
  TENANT_STATUS_TONE,
} from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { AddBranchDialog } from '@/components/schools/AddBranchDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { fetchSchoolDirectory, logAudit, updateTenant } from '@/lib/api';
import {
  formatDate,
  SCHOOL_OWNERSHIP_LABEL,
  SUBSCRIPTION_STATUS_LABEL,
  SUBSCRIPTION_TIER_LABEL,
  TENANT_STATUS_LABEL,
} from '@/lib/format';
import {
  getSchoolApprovalByTenantId,
  isApprovedOrActiveStatus,
  SCHOOL_APPROVAL_STATUS_LABEL,
  SCHOOL_APPROVAL_STATUS_TONE,
} from '@/lib/school-approvals';
import { generateSchoolCode, schoolInitials } from '@/lib/school-profile';
import type {
  SchoolDirectoryEntry,
  SchoolOwnershipType,
  SchoolType,
  SubscriptionStatus,
  TenantStatus,
} from '@/types/types';

type StatusFilter = TenantStatus | 'all';
type StructureFilter = SchoolType | 'all';
type SubscriptionFilter = SubscriptionStatus | 'all';
type OwnershipFilter = SchoolOwnershipType | 'all';

function resolveOwnershipType(entry: SchoolDirectoryEntry): SchoolOwnershipType | null {
  if (entry.ownership_type === 'public' || entry.ownership_type === 'private') {
    return entry.ownership_type;
  }
  const approval = getSchoolApprovalByTenantId(entry.school_id);
  if (approval?.ownership_type === 'public' || approval?.ownership_type === 'private') {
    return approval.ownership_type;
  }
  return null;
}

function resolveSubscriptionStatus(entry: SchoolDirectoryEntry): SubscriptionStatus {
  if (entry.subscription_status) return entry.subscription_status;
  const approval = getSchoolApprovalByTenantId(entry.school_id);
  if (entry.school_status === 'TRIAL') return 'TRIALING';
  if (approval && approval.requested_status === 'TRIAL' && isApprovedOrActiveStatus(approval.status)) {
    return 'TRIALING';
  }
  if (entry.school_status === 'ACTIVE') return 'ACTIVE';
  return 'INCOMPLETE';
}

function resolveSchoolCode(entry: SchoolDirectoryEntry): string {
  const direct = entry.school_code?.trim();
  if (direct) return direct;
  const approvalCode = getSchoolApprovalByTenantId(entry.school_id)?.school_code?.trim();
  if (approvalCode) return approvalCode;
  return generateSchoolCode(entry.school_name);
}

function MetricCard({
  label,
  value,
  unit,
  summary,
  icon: Icon,
}: {
  label: string;
  value: string;
  unit?: string;
  summary: string;
  icon: typeof School;
}) {
  return (
    <Card className="paper-surface">
      <CardContent className="flex h-full flex-col justify-between gap-2.5 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </div>
        <div className="flex items-baseline gap-1.5">
          <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {value}
          </p>
          {unit ? (
            <span className="text-xs font-normal tabular-nums text-muted-foreground">{unit}</span>
          ) : null}
        </div>
        <p className="border-t border-border/60 pt-2 text-xs tabular-nums text-muted-foreground">
          {summary}
        </p>
      </CardContent>
    </Card>
  );
}

export default function SchoolsPage() {
  const navigate = useNavigate();
  const { isAdmin, isPlatformAdmin, tenant, switchSchool, refresh } = useWorkspace();

  const [entries, setEntries] = useState<SchoolDirectoryEntry[]>([]);
  const [loading, setLoading] = useState(isAdmin);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [subscriptionFilter, setSubscriptionFilter] = useState<SubscriptionFilter>('all');
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('all');
  const [structureFilter, setStructureFilter] = useState<StructureFilter>('all');
  const [sortAscending, setSortAscending] = useState(true);

  const [branchTarget, setBranchTarget] = useState<SchoolDirectoryEntry | null>(null);
  const [statusTarget, setStatusTarget] = useState<SchoolDirectoryEntry | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [openingSchoolId, setOpeningSchoolId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setEntries(await fetchSchoolDirectory());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load the directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    void fetchSchoolDirectory()
      .then((data) => {
        if (cancelled) return;
        setEntries(data);
        setError(null);
      })
      .catch((loadError) => {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : 'Could not load the directory.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const matched = entries.filter((entry) => {
      if (statusFilter !== 'all' && entry.school_status !== statusFilter) return false;
      if (
        subscriptionFilter !== 'all' &&
        resolveSubscriptionStatus(entry) !== subscriptionFilter
      ) {
        return false;
      }
      if (ownershipFilter !== 'all' && resolveOwnershipType(entry) !== ownershipFilter) {
        return false;
      }
      if (structureFilter !== 'all' && entry.structure !== structureFilter) return false;
      if (!term) return true;
      return `${entry.school_name} ${resolveSchoolCode(entry)} ${entry.school_slug} ${entry.school_domain ?? ''}`
        .toLowerCase()
        .includes(term);
    });
    return [...matched].sort((a, b) =>
      sortAscending
        ? a.school_name.localeCompare(b.school_name)
        : b.school_name.localeCompare(a.school_name)
    );
  }, [entries, ownershipFilter, search, sortAscending, statusFilter, structureFilter, subscriptionFilter]);

  const schoolsPagination = usePagination(filtered);

  const totals = useMemo(() => {
    let activeSchools = 0;
    let privateSchools = 0;
    let publicSchools = 0;
    let standalone = 0;
    let multi = 0;
    let activeBranches = 0;
    let totalBranches = 0;
    let students = 0;
    let paidSubscriptions = 0;
    let trialSubscriptions = 0;
    let attentionSubscriptions = 0;

    for (const entry of entries) {
      if (entry.school_status === 'ACTIVE') activeSchools += 1;

      const ownership = resolveOwnershipType(entry);
      if (ownership === 'private') privateSchools += 1;
      else if (ownership === 'public') publicSchools += 1;

      if (entry.structure === 'MULTI_BRANCH') multi += 1;
      else standalone += 1;

      activeBranches += Number(entry.active_branch_count) || 0;
      totalBranches += Number(entry.branch_count) || 0;
      students += Number(entry.student_count) || 0;

      const subStatus = resolveSubscriptionStatus(entry);
      if (subStatus === 'ACTIVE') paidSubscriptions += 1;
      else if (subStatus === 'TRIALING') trialSubscriptions += 1;
      else attentionSubscriptions += 1;
    }

    const schools = entries.length;
    const avgStudents = schools > 0 ? Math.round(students / schools) : 0;

    return {
      schools,
      activeSchools,
      privateSchools,
      publicSchools,
      standalone,
      multi,
      activeBranches,
      totalBranches,
      students,
      avgStudents,
      paidSubscriptions,
      trialSubscriptions,
      attentionSubscriptions,
    };
  }, [entries]);

  async function ensureTenantScope(schoolId: string) {
    if (tenant?.id !== schoolId) {
      await switchSchool(schoolId);
    }
  }

  async function openSchoolProfile(entry: SchoolDirectoryEntry, mode: 'view' | 'edit') {
    setOpeningSchoolId(entry.school_id);
    try {
      await ensureTenantScope(entry.school_id);
      const query =
        mode === 'edit'
          ? `/school-profile?schoolId=${encodeURIComponent(entry.school_id)}&mode=edit`
          : `/school-profile?schoolId=${encodeURIComponent(entry.school_id)}`;
      navigate(query);
    } catch (switchError) {
      toast.error(
        switchError instanceof Error ? switchError.message : 'Could not open school profile.'
      );
    } finally {
      setOpeningSchoolId(null);
    }
  }

  async function confirmStatusToggle() {
    if (!statusTarget) return;
    const isActive = statusTarget.school_status === 'ACTIVE';
    const nextStatus: TenantStatus = isActive ? 'SUSPENDED' : 'ACTIVE';

    setTogglingStatus(true);
    try {
      await ensureTenantScope(statusTarget.school_id);
      await updateTenant(statusTarget.school_id, { status: nextStatus });
      await logAudit({
        action: 'UPDATE',
        entity_type: 'Tenant',
        entity_id: statusTarget.school_id,
        old_values: { status: statusTarget.school_status },
        new_values: { status: nextStatus },
      });
      toast.success(
        `${statusTarget.school_name} ${nextStatus === 'ACTIVE' ? 'activated' : 'deactivated'}.`
      );
      setStatusTarget(null);
      await Promise.all([load(), refresh()]);
    } catch (toggleError) {
      toast.error(
        toggleError instanceof Error ? toggleError.message : 'Could not update school status.'
      );
    } finally {
      setTogglingStatus(false);
    }
  }

  if (!isAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Platform" title="School directory" />
        <EmptyState
          title="Administrator access required"
          description="The platform school directory is only available to tenant administrators."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform"
        title="School directory"
        description="Browse, search, and manage every school workspace onboarded to the platform."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isPlatformAdmin ? (
              <Button variant="outline" size="sm" asChild>
                <Link to="/admin/school-approvals">
                  <ShieldCheck className="h-4 w-4" />
                  Approval queue
                </Link>
              </Button>
            ) : null}
            <Button size="sm" asChild>
              <Link to="/onboard">
                <Plus className="h-4 w-4" />
                Onboard school
              </Link>
            </Button>
          </div>
        }
      />

      {loading ? (
        <LoadingBlock label="Loading school directory" />
      ) : error ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm font-medium text-destructive">Could not load the directory</p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Schools"
              value={totals.schools.toLocaleString()}
              unit={`${totals.activeSchools.toLocaleString()} active`}
              summary={`${totals.privateSchools} private · ${totals.publicSchools} public`}
              icon={School}
            />
            <MetricCard
              label="Subscriptions"
              value={totals.paidSubscriptions.toLocaleString()}
              unit="paid"
              summary={
                totals.attentionSubscriptions > 0
                  ? `${totals.trialSubscriptions} on trial · ${totals.attentionSubscriptions} need attention`
                  : `${totals.trialSubscriptions} on trial · ${
                      totals.schools > 0
                        ? Math.round((totals.paidSubscriptions / totals.schools) * 100)
                        : 0
                    }% paid`
              }
              icon={CreditCard}
            />
            <MetricCard
              label="Branches"
              value={totals.activeBranches.toLocaleString()}
              unit={`of ${totals.totalBranches.toLocaleString()} active`}
              summary={`${totals.standalone} standalone · ${totals.multi} multi-branch`}
              icon={Building2}
            />
            <MetricCard
              label="Students"
              value={totals.students.toLocaleString()}
              unit="enrolled"
              summary={`Avg ${totals.avgStudents.toLocaleString()} per school`}
              icon={Users}
            />
          </div>

          <Card className="paper-surface min-w-0">
            <CardContent className="p-0">
              <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center">
                <div className="relative w-full md:max-w-xs">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Search school directory"
                    className="pl-8 pr-2"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search by name, slug, or domain"
                  />
                </div>
                <div className="flex flex-col gap-2 md:flex-row md:items-center">
                  <Select
                    value={statusFilter}
                    onValueChange={(value) => setStatusFilter(value as StatusFilter)}
                  >
                    <SelectTrigger className="h-9 w-full px-3 md:w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All statuses</SelectItem>
                      <SelectItem value="ACTIVE">Active</SelectItem>
                      <SelectItem value="TRIAL">Trial</SelectItem>
                      <SelectItem value="SUSPENDED">Suspended</SelectItem>
                      <SelectItem value="ARCHIVED">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select
                    value={subscriptionFilter}
                    onValueChange={(value) => setSubscriptionFilter(value as SubscriptionFilter)}
                  >
                    <SelectTrigger
                      aria-label="Filter by subscription status"
                      className="h-9 w-full px-3 md:w-44"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All subscriptions</SelectItem>
                      <SelectItem value="TRIALING">Trial</SelectItem>
                      <SelectItem value="ACTIVE">Active</SelectItem>
                      <SelectItem value="PAST_DUE">Past Due</SelectItem>
                      <SelectItem value="CANCELED">Canceled</SelectItem>
                      <SelectItem value="UNPAID">Unpaid</SelectItem>
                      <SelectItem value="INCOMPLETE">Incomplete</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select
                    value={ownershipFilter}
                    onValueChange={(value) => setOwnershipFilter(value as OwnershipFilter)}
                  >
                    <SelectTrigger
                      aria-label="Filter by ownership"
                      className="h-9 w-full px-3 md:w-40"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All ownership</SelectItem>
                      <SelectItem value="private">Private</SelectItem>
                      <SelectItem value="public">Public</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select
                    value={structureFilter}
                    onValueChange={(value) => setStructureFilter(value as StructureFilter)}
                  >
                    <SelectTrigger className="h-9 w-full px-3 md:w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All structures</SelectItem>
                      <SelectItem value="STANDALONE">Standalone</SelectItem>
                      <SelectItem value="MULTI_BRANCH">Multi-branch</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <p className="text-xs tabular-nums text-muted-foreground md:ml-auto">
                  {filtered.length} of {entries.length} schools
                </p>
              </div>

              {filtered.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="No schools match"
                    description="Adjust the search or filters to see more institutions."
                  />
                </div>
              ) : (
                <>
                  <div className="w-full max-w-full overflow-x-auto">
                    <table className="w-full min-w-max text-xs">
                      <thead>
                        <tr className="border-b border-border text-left text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                          <th className="whitespace-nowrap px-4 py-3 font-medium">
                            <button
                              type="button"
                              onClick={() => setSortAscending((prev) => !prev)}
                              className="inline-flex items-center gap-1.5 hover:text-foreground"
                            >
                              School
                              <ArrowDownUp className="h-3.5 w-3.5" />
                            </button>
                          </th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Structure</th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Ownership</th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Subscription</th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Branches</th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Students</th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Join Date</th>
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {schoolsPagination.pageItems.map((entry) => {
                        const isActive = entry.school_status === 'ACTIVE';
                        const isBusy = openingSchoolId === entry.school_id;
                        const approval = getSchoolApprovalByTenantId(entry.school_id);
                        const awaitingApproval = Boolean(
                          approval && !isApprovedOrActiveStatus(approval.status)
                        );
                        const ownership = resolveOwnershipType(entry);
                        const subStatus = resolveSubscriptionStatus(entry);
                        const tierLabel = entry.subscription_tier
                          ? SUBSCRIPTION_TIER_LABEL[entry.subscription_tier]
                          : null;
                        const trialEndsAt = entry.trial_ends_at ?? approval?.trial_ends_at ?? null;
                        const schoolCode = resolveSchoolCode(entry);
                        return (
                          <tr
                            key={entry.school_id}
                            className="border-b border-border/60 last:border-0 hover:bg-page/40"
                          >
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="flex items-center gap-3">
                                <span className="seal-stamp h-7 w-7 text-[10px]">
                                  {schoolInitials(entry.school_name)}
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-foreground">
                                    {entry.school_name}
                                  </p>
                                  <p className="truncate font-mono text-[11px] tabular-nums text-muted-foreground">
                                    {schoolCode}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <StatusBadge
                                label={
                                  entry.structure === 'MULTI_BRANCH' ? 'Multi-branch' : 'Standalone'
                                }
                                tone={entry.structure === 'MULTI_BRANCH' ? 'ink' : 'neutral'}
                                className="px-2 py-0.5 text-[11px]"
                              />
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              {ownership ? (
                                <StatusBadge
                                  label={SCHOOL_OWNERSHIP_LABEL[ownership]}
                                  tone={SCHOOL_OWNERSHIP_TONE[ownership] ?? 'neutral'}
                                  className="px-2 py-0.5 text-[11px]"
                                />
                              ) : (
                                <StatusBadge
                                  label="Unspecified"
                                  tone="neutral"
                                  className="px-2 py-0.5 text-[11px]"
                                />
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="flex flex-col items-start gap-1">
                                <StatusBadge
                                  label={TENANT_STATUS_LABEL[entry.school_status]}
                                  tone={TENANT_STATUS_TONE[entry.school_status]}
                                  className="px-2 py-0.5 text-[11px]"
                                />
                                {awaitingApproval && approval ? (
                                  <StatusBadge
                                    label={SCHOOL_APPROVAL_STATUS_LABEL[approval.status]}
                                    tone={SCHOOL_APPROVAL_STATUS_TONE[approval.status]}
                                    className="px-2 py-0.5 text-[11px]"
                                  />
                                ) : null}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="flex flex-col items-start gap-0.5">
                                <StatusBadge
                                  label={SUBSCRIPTION_STATUS_LABEL[subStatus]}
                                  tone={SUBSCRIPTION_STATUS_TONE[subStatus] ?? 'neutral'}
                                  className="px-2 py-0.5 text-[11px]"
                                />
                                {subStatus === 'TRIALING' && trialEndsAt ? (
                                  <span className="text-[11px] tabular-nums text-muted-foreground">
                                    Ends {formatDate(trialEndsAt)}
                                  </span>
                                ) : tierLabel ? (
                                  <span className="text-[11px] text-muted-foreground">
                                    {tierLabel}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 tabular-nums text-foreground">
                              {entry.active_branch_count} active
                              <span className="text-muted-foreground"> / {entry.branch_count}</span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 tabular-nums text-foreground">
                              {entry.student_count}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-[11px] tabular-nums text-muted-foreground">
                              {formatDate(entry.onboarded_at)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  disabled={isBusy}
                                  aria-label={`View ${entry.school_name}`}
                                  title="View school profile"
                                  onClick={() => void openSchoolProfile(entry, 'view')}
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  disabled={isBusy}
                                  aria-label={`Edit ${entry.school_name}`}
                                  title="Edit school profile"
                                  onClick={() => void openSchoolProfile(entry, 'edit')}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  disabled={!isActive}
                                  aria-label={`Add branch to ${entry.school_name}`}
                                  title={
                                    isActive
                                      ? 'Add branch'
                                      : 'Activate this school before adding a branch'
                                  }
                                  onClick={() => setBranchTarget(entry)}
                                >
                                  <Plus className="h-4 w-4" />
                                </Button>
                                {isPlatformAdmin ? (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className={`h-8 w-8 ${
                                      isActive
                                        ? 'text-muted-foreground hover:text-destructive'
                                        : 'text-muted-foreground hover:text-forest'
                                    }`}
                                    aria-label={`${isActive ? 'Deactivate' : 'Activate'} ${entry.school_name}`}
                                    title={
                                      awaitingApproval
                                        ? 'Complete onboarding approval before activating'
                                        : isActive
                                          ? 'Deactivate school'
                                          : 'Activate school'
                                    }
                                    onClick={() => {
                                      if (!isActive && awaitingApproval) {
                                        toast.info(
                                          `Approve ${entry.school_name} in School Approvals before activating.`
                                        );
                                        navigate('/admin/school-approvals');
                                        return;
                                      }
                                      setStatusTarget(entry);
                                    }}
                                  >
                                    <Power className="h-4 w-4" />
                                  </Button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      </tbody>
                    </table>
                  </div>
                  <TablePagination
                    page={schoolsPagination.page}
                    pageSize={schoolsPagination.pageSize}
                    totalItems={schoolsPagination.totalItems}
                    onPageChange={schoolsPagination.setPage}
                    onPageSizeChange={schoolsPagination.setPageSize}
                    itemLabel="schools"
                  />
                </>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <AddBranchDialog
        open={Boolean(branchTarget)}
        onOpenChange={(open) => !open && setBranchTarget(null)}
        tenantId={branchTarget?.school_id ?? null}
        schoolName={branchTarget?.school_name ?? 'School'}
        onBeforeCreate={
          branchTarget ? () => ensureTenantScope(branchTarget.school_id) : undefined
        }
        onCreated={async () => {
          await Promise.all([load(), refresh()]);
        }}
      />

      {statusTarget ? (
        <ConfirmationDialog
          title={`${statusTarget.school_status === 'ACTIVE' ? 'Deactivate' : 'Activate'} ${statusTarget.school_name}?`}
          description={
            statusTarget.school_status === 'ACTIVE'
              ? 'Users associated with this school will not be able to operate the workspace while suspended.'
              : 'Users associated with this school will regain full access to their workspace.'
          }
          confirmLabel={
            statusTarget.school_status === 'ACTIVE' ? 'Deactivate school' : 'Activate school'
          }
          isDestructive={statusTarget.school_status === 'ACTIVE'}
          isPending={togglingStatus}
          onConfirm={() => void confirmStatusToggle()}
          onCancel={() => setStatusTarget(null)}
        />
      ) : null}
    </div>
  );
}