import {
  CheckCircle2,
  Download,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { downloadCsv } from '@/lib/export';
import { formatDate } from '@/lib/format';
import {
  getLibraryClearance,
  listLibraryMembers,
  syncLibraryMembers,
  updateLibraryMemberStatus,
} from '@/lib/libraryApi';
import { cn } from '@/lib/utils';
import type { LibraryBorrowerType, LibraryMember, LibraryMemberStatus } from '@/types/types';

const selectClass =
  'h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground outline-none transition focus:border-forest focus:ring-2 focus:ring-mint/50';

const numberFormatter = new Intl.NumberFormat('en-US');

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

const MEMBER_STATUS_TONE: Record<LibraryMemberStatus, 'positive' | 'critical' | 'neutral'> = {
  ACTIVE: 'positive',
  SUSPENDED: 'critical',
  EXPIRED: 'neutral',
};

export default function LibraryMembersPage() {
  const { tenant, currentBranchId } = useWorkspace();
  const queryClient = useQueryClient();

  const schoolId = tenant?.id ?? '';
  const branchId = currentBranchId && currentBranchId !== 'all' ? currentBranchId : 'all';

  const [viewMode, setViewMode] = useState<'members' | 'clearance'>('members');
  const [search, setSearch] = useState('');
  const [memberType, setMemberType] = useState<'all' | LibraryBorrowerType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | LibraryMemberStatus>('all');
  const [clearanceFilter, setClearanceFilter] = useState<'all' | 'cleared' | 'blocked'>('all');

  const membersQuery = useQuery({
    queryKey: ['library', 'members', schoolId, branchId, memberType, statusFilter, search],
    queryFn: () =>
      listLibraryMembers({
        schoolId,
        branchId,
        memberType,
        status: statusFilter,
        search,
      }),
    enabled: Boolean(schoolId),
  });

  const clearanceQuery = useQuery({
    queryKey: ['library', 'clearance', schoolId, branchId],
    queryFn: () => getLibraryClearance({ schoolId, branchId }),
    enabled: Boolean(schoolId),
  });

  const syncMutation = useMutation({
    mutationFn: () => syncLibraryMembers(schoolId),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      toast.success(
        res.syncedCount > 0
          ? `Synced ${res.syncedCount} new ${res.syncedCount === 1 ? 'member' : 'members'} from school roster.`
          : 'All students and staff already have library cards.'
      );
    },
    onError: (err) => toast.error(errorText(err, 'Unable to sync library members.')),
  });

  const statusMutation = useMutation({
    mutationFn: ({ member, status }: { member: LibraryMember; status: LibraryMemberStatus }) =>
      updateLibraryMemberStatus(schoolId, member, status),
    onSuccess: async (_data, vars) => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      toast.success(
        vars.status === 'SUSPENDED'
          ? `${vars.member.fullName} suspended from borrowing.`
          : `${vars.member.fullName} restored to active membership.`
      );
    },
    onError: (err) => toast.error(errorText(err, 'Unable to update member status.')),
  });

  const members = membersQuery.data?.members ?? [];
  const allClearances = useMemo(
    () => clearanceQuery.data?.clearances ?? [],
    [clearanceQuery.data?.clearances]
  );

  const filteredClearances = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allClearances
      .filter((c) => memberType === 'all' || c.memberType === memberType)
      .filter((c) => {
        if (clearanceFilter === 'cleared') return c.cleared;
        if (clearanceFilter === 'blocked') return !c.cleared;
        return true;
      })
      .filter((c) => !q || `${c.memberName} ${c.identifier} ${c.cardNo}`.toLowerCase().includes(q));
  }, [allClearances, clearanceFilter, memberType, search]);

  const clearedCount = allClearances.filter((c) => c.cleared).length;
  const blockedCount = allClearances.length - clearedCount;

  const handleExportClearance = () => {
    downloadCsv(
      `library-clearance-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        { header: 'Name', value: (r) => r.memberName },
        { header: 'Role', value: (r) => r.memberType },
        { header: 'Identifier', value: (r) => r.identifier },
        { header: 'Card No', value: (r) => r.cardNo },
        { header: 'Membership', value: (r) => r.memberStatus },
        { header: 'Active Loans', value: (r) => r.activeLoansCount },
        { header: 'Unpaid Fines (KSh)', value: (r) => r.unpaidFinesAmount },
        { header: 'Clearance', value: (r) => (r.cleared ? 'CLEARED' : 'BLOCKED') },
        { header: 'Blocking Reasons', value: (r) => r.blockingReasons.join('; ') },
      ],
      filteredClearances
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Library borrowers"
        title="Members & clearance"
        description="Manage student and staff library cards, borrowing eligibility, and term-end or exit clearance."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportClearance}
              disabled={filteredClearances.length === 0}
            >
              <Download className="size-4" />
              Export clearance CSV
            </Button>
            <Button
              size="sm"
              disabled={syncMutation.isPending}
              onClick={() => syncMutation.mutate()}
            >
              <RefreshCw className={cn('size-4', syncMutation.isPending && 'animate-spin')} />
              {syncMutation.isPending ? 'Syncing…' : 'Sync roster cards'}
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="paper-surface">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Registered members</p>
                <p className="mt-2 text-2xl font-semibold text-foreground tabular-nums">
                  {numberFormatter.format(allClearances.length)}
                </p>
              </div>
              <span className="flex size-9 items-center justify-center rounded-xl bg-mint-soft text-forest">
                <Users className="size-4" />
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">Students, teachers, and staff</p>
          </CardContent>
        </Card>

        <Card className="paper-surface">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Cleared for exit / term end</p>
                <p className="mt-2 text-2xl font-semibold text-forest tabular-nums">
                  {numberFormatter.format(clearedCount)}
                </p>
              </div>
              <span className="flex size-9 items-center justify-center rounded-xl bg-mint-soft text-forest">
                <CheckCircle2 className="size-4" />
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">Zero unreturned books or unpaid fines</p>
          </CardContent>
        </Card>

        <Card className="paper-surface">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Clearance blocked</p>
                <p
                  className={cn(
                    'mt-2 text-2xl font-semibold tabular-nums',
                    blockedCount > 0 ? 'text-error' : 'text-foreground'
                  )}
                >
                  {numberFormatter.format(blockedCount)}
                </p>
              </div>
              <span
                className={cn(
                  'flex size-9 items-center justify-center rounded-xl',
                  blockedCount > 0 ? 'bg-error-soft text-error' : 'bg-mint-soft text-forest'
                )}
              >
                <ShieldAlert className="size-4" />
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">Active loans, unpaid fines, or suspended</p>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Members view mode"
            className="inline-flex w-full items-center gap-1 rounded-xl bg-soft p-1 sm:w-auto"
          >
            {[
              { id: 'members' as const, label: 'Member cards' },
              { id: 'clearance' as const, label: 'Term-end & exit clearance' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={viewMode === tab.id}
                onClick={() => setViewMode(tab.id)}
                className={cn(
                  'h-8 flex-1 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors sm:flex-initial',
                  viewMode === tab.id
                    ? 'bg-surface text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid flex-1 gap-3 sm:grid-cols-3 lg:max-w-2xl">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search library members"
                placeholder="Name, ID, or card number..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            <select
              aria-label="Filter by member role"
              value={memberType}
              onChange={(e) => setMemberType(e.target.value as 'all' | LibraryBorrowerType)}
              className={selectClass}
            >
              <option value="all">All member roles</option>
              <option value="STUDENT">Students</option>
              <option value="TEACHER">Teachers</option>
              <option value="STAFF">Staff</option>
            </select>

            {viewMode === 'members' ? (
              <select
                aria-label="Filter by membership status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | LibraryMemberStatus)}
                className={selectClass}
              >
                <option value="all">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="EXPIRED">Expired</option>
              </select>
            ) : (
              <select
                aria-label="Filter by clearance status"
                value={clearanceFilter}
                onChange={(e) => setClearanceFilter(e.target.value as 'all' | 'cleared' | 'blocked')}
                className={selectClass}
              >
                <option value="all">All clearance states</option>
                <option value="blocked">Blocked only</option>
                <option value="cleared">Cleared only</option>
              </select>
            )}
          </div>
        </div>

        {viewMode === 'members' ? (
          membersQuery.isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Loading members…</p>
          ) : members.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No library members match your filter. Click &ldquo;Sync roster cards&rdquo; to populate cards from students and staff.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border/70 text-xs font-semibold text-muted-foreground">
                    <th className="py-2.5 pr-4">Member</th>
                    <th className="py-2.5 px-4">Card No.</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Active loans</th>
                    <th className="py-2.5 px-4 text-right">Unpaid fines</th>
                    <th className="py-2.5 px-4">Joined</th>
                    <th className="py-2.5 pl-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {members.map((member) => (
                    <tr key={member.id} className="transition-colors hover:bg-soft/60">
                      <td className="py-3.5 pr-4 align-middle">
                        <p className="font-semibold text-foreground">{member.fullName}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {member.memberType.toLowerCase()} · {member.identifier}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-middle font-mono text-xs font-medium text-foreground tabular-nums">
                        {member.cardNo}
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <StatusBadge
                          label={member.status}
                          tone={MEMBER_STATUS_TONE[member.status]}
                        />
                      </td>
                      <td className="px-4 py-3.5 align-middle text-right text-xs tabular-nums">
                        <span className="font-semibold text-foreground">{member.activeLoansCount}</span>
                        {member.overdueLoansCount > 0 ? (
                          <span className="ml-1 text-error">({member.overdueLoansCount} overdue)</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 align-middle text-right text-xs tabular-nums">
                        {member.unpaidFineAmount > 0 ? (
                          <span className="font-semibold text-error">
                            KSh {numberFormatter.format(member.unpaidFineAmount)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-middle text-xs text-muted-foreground tabular-nums">
                        {formatDate(member.joinedAt)}
                      </td>
                      <td className="py-3.5 pl-4 text-right align-middle">
                        {member.status === 'ACTIVE' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={statusMutation.isPending}
                            onClick={() => statusMutation.mutate({ member, status: 'SUSPENDED' })}
                          >
                            <UserX className="size-3.5" />
                            Suspend
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={statusMutation.isPending}
                            onClick={() => statusMutation.mutate({ member, status: 'ACTIVE' })}
                          >
                            <UserCheck className="size-3.5" />
                            Activate
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : clearanceQuery.isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Evaluating clearance records…</p>
        ) : filteredClearances.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No clearance records match your current filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border/70 text-xs font-semibold text-muted-foreground">
                  <th className="py-2.5 pr-4">Borrower</th>
                  <th className="py-2.5 px-4">Card No.</th>
                  <th className="py-2.5 px-4 text-right">Open loans</th>
                  <th className="py-2.5 px-4 text-right">Unpaid fines</th>
                  <th className="py-2.5 px-4">Clearance status</th>
                  <th className="py-2.5 pl-4">Blocking reasons</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredClearances.map((item) => (
                  <tr key={item.memberId} className="transition-colors hover:bg-soft/60">
                    <td className="py-3.5 pr-4 align-middle">
                      <p className="font-semibold text-foreground">{item.memberName}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.memberType.toLowerCase()} · {item.identifier}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-middle font-mono text-xs tabular-nums">
                      {item.cardNo}
                    </td>
                    <td className="px-4 py-3.5 align-middle text-right text-xs font-semibold tabular-nums">
                      {item.activeLoansCount}
                    </td>
                    <td className="px-4 py-3.5 align-middle text-right text-xs tabular-nums">
                      {item.unpaidFinesAmount > 0 ? (
                        <span className="font-semibold text-error">
                          KSh {numberFormatter.format(item.unpaidFinesAmount)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      <StatusBadge
                        label={item.cleared ? 'Cleared' : 'Blocked'}
                        tone={item.cleared ? 'positive' : 'critical'}
                      />
                    </td>
                    <td className="py-3.5 pl-4 align-middle text-xs text-muted-foreground">
                      {item.blockingReasons.length > 0
                        ? item.blockingReasons.join(' · ')
                        : 'Eligible for term-end / transfer clearance'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
