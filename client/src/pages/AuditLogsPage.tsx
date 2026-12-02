import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, ChevronDown, ChevronRight, Layers, ScrollText } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import type { BadgeTone } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { fetchAuditLogs } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import type { AuditLog } from '@/types/types';

const PAGE_SIZE = 20;

const ENTITY_TYPES = [
  'Student',
  'Enrollment',
  'Invoice',
  'Curriculum',
  'GradingScale',
  'GradeBoundary',
  'Subject',
  'GradeLevel',
  'Classroom',
  'AcademicYear',
  'AcademicTerm',
  'Role',
  'User',
  'Branch',
  'Tenant',
];

const ACTIONS = ['CREATE', 'UPDATE', 'DELETE'];

const ACTION_TONE: Record<string, BadgeTone> = {
  CREATE: 'positive',
  UPDATE: 'ink',
  DELETE: 'critical',
};

function localDateKey(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatJson(value: Record<string, unknown> | null): string {
  if (!value) return '';
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function SummaryCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
}) {
  return (
    <Card className="paper-surface h-full">
      <CardContent className="flex h-full items-start justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-semibold leading-none text-foreground">{value}</p>
          <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
        </div>
        <Icon className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.5} />
      </CardContent>
    </Card>
  );
}

export default function AuditLogsPage() {
  const { currentBranchId, scopedBranches, branchName, profiles } = useWorkspace();

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [actorFilter, setActorFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>(currentBranchId);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAuditLogs(500);
      setLogs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load the audit trail.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setBranchFilter(currentBranchId);
  }, [currentBranchId]);

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const scopedLogs = useMemo(
    () => logs.filter((log) => inScope(log.branch_id, currentBranchId)),
    [logs, currentBranchId]
  );

  const filteredLogs = useMemo(() => {
    const from = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    const to = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;
    return scopedLogs.filter((log) => {
      if (entityFilter !== 'all' && log.entity_type !== entityFilter) return false;
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (actorFilter !== 'all' && log.actor_id !== actorFilter) return false;
      if (branchFilter !== ALL_BRANCHES && log.branch_id !== branchFilter) return false;
      const stamp = new Date(log.created_at).getTime();
      if (from !== null && (Number.isNaN(stamp) || stamp < from)) return false;
      if (to !== null && (Number.isNaN(stamp) || stamp > to)) return false;
      return true;
    });
  }, [scopedLogs, entityFilter, actionFilter, actorFilter, branchFilter, fromDate, toDate]);

  useEffect(() => {
    setPage(1);
  }, [entityFilter, actionFilter, actorFilter, branchFilter, fromDate, toDate]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pagedLogs = filteredLogs.slice(pageStart, pageStart + PAGE_SIZE);
  const rangeEnd = Math.min(pageStart + PAGE_SIZE, filteredLogs.length);

  const summary = useMemo(() => {
    const todayKey = localDateKey(new Date());
    return {
      total: scopedLogs.length,
      today: scopedLogs.filter((log) => localDateKey(log.created_at) === todayKey).length,
      entityTypes: new Set(scopedLogs.map((log) => log.entity_type)).size,
    };
  }, [scopedLogs]);

  function actorName(actorId: string | null): string {
    if (!actorId) return 'System';
    const profile = profileMap.get(actorId);
    if (!profile) return 'System';
    return `${profile.first_name} ${profile.last_name}`.trim() || profile.email;
  }

  function toggleExpanded(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function resetFilters() {
    setEntityFilter('all');
    setActionFilter('all');
    setActorFilter('all');
    setBranchFilter(currentBranchId);
    setFromDate('');
    setToDate('');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Governance"
        title="Audit trail"
        description={`Immutable record of every write operation for ${branchName(
          currentBranchId === ALL_BRANCHES ? null : currentBranchId
        )}.`}
      />

      {loading ? (
        <LoadingBlock label="Loading audit entries" />
      ) : error ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm font-medium text-destructive">Could not load the audit trail</p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <SummaryCard
              label="Entries in scope"
              value={String(summary.total)}
              hint="All recorded operations"
              icon={ScrollText}
            />
            <SummaryCard
              label="Entries today"
              value={String(summary.today)}
              hint="Operations logged since midnight"
              icon={CalendarClock}
            />
            <SummaryCard
              label="Entity types touched"
              value={String(summary.entityTypes)}
              hint="Distinct record families"
              icon={Layers}
            />
          </div>

          <Card>
            <CardContent className="flex flex-col gap-3 p-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <Select value={entityFilter} onValueChange={setEntityFilter}>
                  <SelectTrigger className="h-9 w-full px-3" aria-label="Filter by entity type">
                    <SelectValue placeholder="All entity types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All entity types</SelectItem>
                    {ENTITY_TYPES.map((entity) => (
                      <SelectItem key={entity} value={entity}>
                        {entity}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={actionFilter} onValueChange={setActionFilter}>
                  <SelectTrigger className="h-9 w-full px-3" aria-label="Filter by action">
                    <SelectValue placeholder="All actions" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All actions</SelectItem>
                    {ACTIONS.map((action) => (
                      <SelectItem key={action} value={action}>
                        {action}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={actorFilter} onValueChange={setActorFilter}>
                  <SelectTrigger className="h-9 w-full px-3" aria-label="Filter by actor">
                    <SelectValue placeholder="All actors" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All actors</SelectItem>
                    {profiles.map((profile) => (
                      <SelectItem key={profile.id} value={profile.id}>
                        {`${profile.first_name} ${profile.last_name}`.trim() || profile.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={branchFilter} onValueChange={setBranchFilter}>
                  <SelectTrigger className="h-9 w-full px-3" aria-label="Filter by branch">
                    <SelectValue placeholder="All branches" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_BRANCHES}>All branches</SelectItem>
                    {scopedBranches.map((branch) => (
                      <SelectItem key={branch.id} value={branch.id}>
                        {branch.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-3 md:flex-row md:items-end">
                <div className="md:w-48">
                  <DatePicker
                    label="From"
                    value={fromDate}
                    onChange={setFromDate}
                    maxDate={toDate || undefined}
                    compact
                  />
                </div>
                <div className="md:w-48">
                  <DatePicker
                    label="To"
                    value={toDate}
                    onChange={setToDate}
                    minDate={fromDate || undefined}
                    compact
                    calendarAlignment="right"
                  />
                </div>
                <Button variant="outline" size="sm" className="h-10" onClick={resetFilters}>
                  Reset filters
                </Button>
              </div>
            </CardContent>
          </Card>

          {filteredLogs.length === 0 ? (
            <EmptyState
              title="No audit entries match these filters"
              description="Widen the date range or clear the entity, action and actor filters."
              action={
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  Reset filters
                </Button>
              }
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <div className="w-full max-w-full overflow-x-auto bg-card">
                  <table className="w-full min-w-max text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Timestamp</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Actor</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Action</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Entity type</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Entity ID</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Branch</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">IP address</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Detail</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedLogs.map((log) => {
                        const isOpen = expanded.has(log.id);
                        return (
                          <Fragment key={log.id}>
                            <tr
                              className="border-b border-border/60 transition-colors last:border-0 hover:bg-muted/50"
                            >
                              <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                {formatDateTime(log.created_at)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-foreground">
                                {actorName(log.actor_id)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <StatusBadge
                                  label={log.action}
                                  tone={ACTION_TONE[log.action] ?? 'neutral'}
                                />
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-foreground">
                                {log.entity_type}
                              </td>
                              <td
                                className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground"
                                title={log.entity_id}
                              >
                                {log.entity_id.length > 12
                                  ? `${log.entity_id.slice(0, 12)}…`
                                  : log.entity_id}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                {branchName(log.branch_id)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">
                                {log.ip_address ?? '—'}
                              </td>
                              <td className="whitespace-nowrap px-4 py-2 text-right">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  aria-expanded={isOpen}
                                  aria-label={
                                    isOpen ? 'Collapse audit entry' : 'Expand audit entry'
                                  }
                                  onClick={() => toggleExpanded(log.id)}
                                >
                                  {isOpen ? (
                                    <ChevronDown className="h-4 w-4" />
                                  ) : (
                                    <ChevronRight className="h-4 w-4" />
                                  )}
                                </Button>
                              </td>
                            </tr>
                            {isOpen ? (
                              <tr className="border-b border-border/60 bg-muted/30">
                                <td colSpan={8} className="whitespace-nowrap px-4 py-4">
                                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <div className="min-w-0">
                                      <p className="mb-2 text-xs uppercase tracking-[0.16em] text-muted-foreground">
                                        Previous values
                                      </p>
                                      {log.old_values ? (
                                        <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-sm border border-border bg-card p-3 font-mono text-xs leading-relaxed text-foreground">
                                          {formatJson(log.old_values)}
                                        </pre>
                                      ) : (
                                        <p className="rounded-sm border border-dashed border-border bg-card px-3 py-6 text-center text-xs text-muted-foreground">
                                          No previous values
                                        </p>
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="mb-2 text-xs uppercase tracking-[0.16em] text-muted-foreground">
                                        New values
                                      </p>
                                      {log.new_values ? (
                                        <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-sm border border-border bg-card p-3 font-mono text-xs leading-relaxed text-foreground">
                                          {formatJson(log.new_values)}
                                        </pre>
                                      ) : (
                                        <p className="rounded-sm border border-dashed border-border bg-card px-3 py-6 text-center text-xs text-muted-foreground">
                                          No new values
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            ) : null}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-col gap-3 border-t border-border px-4 py-3 md:flex-row md:items-center md:justify-between">
                  <p className="text-xs text-muted-foreground">
                    Showing {filteredLogs.length === 0 ? 0 : pageStart + 1}–{rangeEnd} of{' '}
                    {filteredLogs.length} entries
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9"
                      disabled={safePage <= 1}
                      onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                    >
                      Previous
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      Page {safePage} of {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}