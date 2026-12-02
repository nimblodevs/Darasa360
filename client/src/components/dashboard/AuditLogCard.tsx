import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { StatusBadge, type BadgeTone } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateTime } from '@/lib/format';
import type { AuditLog, Profile } from '@/types/types';

export interface AuditLogCardProps {
  logs: AuditLog[];
  profiles: Profile[];
  branchName: (id: string | null | undefined) => string;
  isAdmin?: boolean;
  pageSize?: number;
}

const SYSTEM_ACTOR_KEY = 'SYSTEM';

const ACTION_TONE: Record<string, BadgeTone> = {
  CREATE: 'positive',
  POST: 'positive',
  ALLOCATE: 'positive',
  ASSIGN: 'positive',
  UPDATE: 'ink',
  RECORD_PAYMENT: 'ink',
  ASSIGN_BED: 'ink',
  DELETE: 'critical',
  REVERSE: 'critical',
  END: 'caution',
};

function getActionTone(action: string): BadgeTone {
  return ACTION_TONE[action.toUpperCase()] ?? 'neutral';
}

function formatJson(value: Record<string, unknown> | null): string {
  if (!value) return '';
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function resolveAuditActorLabel(
  actorId: string | null,
  profileMap: Map<string, Profile>
): string {
  if (!actorId) return 'System';
  const profile = profileMap.get(actorId);
  if (!profile) return actorId;
  return `${profile.first_name} ${profile.last_name}`.trim() || profile.email;
}

export function AuditLogCard({
  logs,
  profiles,
  branchName,
  isAdmin = true,
  pageSize = 6,
}: AuditLogCardProps) {
  const [userFilter, setUserFilter] = useState<string>('ALL');
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'created_at', desc: true }]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  const profileMap = useMemo(
    () => new Map(profiles.map((profile) => [profile.id, profile])),
    [profiles]
  );

  const userOptions = useMemo(() => {
    const map = new Map<string, string>();
    profiles.forEach((profile) => {
      const name = `${profile.first_name} ${profile.last_name}`.trim() || profile.email;
      map.set(profile.id, name);
    });

    let hasSystemActor = false;
    logs.forEach((log) => {
      if (!log.actor_id) {
        hasSystemActor = true;
        return;
      }
      if (!map.has(log.actor_id)) {
        map.set(log.actor_id, log.actor_id);
      }
    });

    const entries = Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));

    if (hasSystemActor) {
      entries.push({ value: SYSTEM_ACTOR_KEY, label: 'System' });
    }
    return entries;
  }, [logs, profiles]);

  const actionOptions = useMemo(
    () => Array.from(new Set(logs.map((log) => log.action))).sort((a, b) => a.localeCompare(b)),
    [logs]
  );

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (userFilter !== 'ALL') {
        if (userFilter === SYSTEM_ACTOR_KEY) {
          if (log.actor_id !== null) return false;
        } else if (log.actor_id !== userFilter) {
          return false;
        }
      }
      if (actionFilter !== 'ALL' && log.action !== actionFilter) {
        return false;
      }
      return true;
    });
  }, [logs, userFilter, actionFilter]);

  const columns = useMemo<ColumnDef<AuditLog>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: 'Timestamp',
        cell: ({ getValue }) => (
          <span className="tabular text-xs text-muted-foreground">
            {formatDateTime(getValue<string>())}
          </span>
        ),
      },
      {
        id: 'actor',
        accessorFn: (row) => resolveAuditActorLabel(row.actor_id, profileMap),
        header: 'User',
        cell: ({ row }) => {
          const actorId = row.original.actor_id;
          const label = resolveAuditActorLabel(actorId, profileMap);
          const profile = actorId ? profileMap.get(actorId) : undefined;
          return (
            <div className="min-w-0">
              <p className="font-medium text-foreground">{label}</p>
              {profile?.email ? (
                <p className="text-xs text-muted-foreground">{profile.email}</p>
              ) : !actorId ? (
                <p className="text-xs text-muted-foreground">Automated</p>
              ) : null}
            </div>
          );
        },
      },
      {
        accessorKey: 'action',
        header: 'Action',
        cell: ({ getValue }) => {
          const action = getValue<string>();
          return <StatusBadge label={action} tone={getActionTone(action)} />;
        },
      },
      {
        accessorKey: 'entity_type',
        header: 'Target',
        cell: ({ row }) => (
          <div className="min-w-0">
            <span className="font-medium text-foreground">{row.original.entity_type}</span>
            {row.original.entity_id ? (
              <span className="ml-1.5 font-mono text-xs text-muted-foreground">
                #{row.original.entity_id.slice(0, 8)}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'branch',
        accessorFn: (row) => branchName(row.branch_id),
        header: 'Branch',
        cell: ({ getValue }) => (
          <span className="text-muted-foreground">{getValue<string>()}</span>
        ),
      },
      {
        id: 'details',
        header: 'Details',
        enableSorting: false,
        cell: ({ row }) => {
          const log = row.original;
          const hasPayload = Boolean(log.old_values || log.new_values);
          if (!hasPayload) {
            return <span className="text-xs text-muted-foreground">—</span>;
          }
          const isOpen = expanded.has(log.id);
          return (
            <button
              type="button"
              onClick={() => {
                setExpanded((prev) => {
                  const next = new Set(prev);
                  if (next.has(log.id)) next.delete(log.id);
                  else next.add(log.id);
                  return next;
                });
              }}
              aria-expanded={isOpen}
              aria-label={`${isOpen ? 'Hide' : 'Inspect'} details for ${log.action} ${log.entity_type}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              {isOpen ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isOpen ? 'Hide' : 'Inspect'}
            </button>
          );
        },
      },
    ],
    [branchName, expanded, profileMap]
  );

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: filteredLogs,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    initialState: { pagination: { pageIndex: 0, pageSize } },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  if (!isAdmin) {
    return null;
  }

  const hasActiveFilters = userFilter !== 'ALL' || actionFilter !== 'ALL';
  const pageIndex = table.getState().pagination.pageIndex;
  const currentPageSize = table.getState().pagination.pageSize;

  return (
    <Card className="album-card">
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
        <div>
          <CardTitle className="text-base">Audit Log</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            Recent administrative and operational actions across the workspace.
          </p>
        </div>
        <Button asChild variant="ghost" size="sm" className="shrink-0 whitespace-nowrap">
          <Link to="/audit-logs">
            View all
            <ArrowUpRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <div className="w-full max-w-full overflow-x-auto bg-card">
          <table className="w-full min-w-max text-sm">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr
                  key={headerGroup.id}
                  className="border-y border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground"
                >
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    const SortIcon =
                      sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown;
                    return (
                      <th key={header.id} className="whitespace-nowrap px-5 py-3 font-medium">
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1.5"
                            onClick={header.column.getToggleSortingHandler()}
                            aria-label={`Sort by ${String(header.column.columnDef.header)}`}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            <SortIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
              <tr className="border-b border-border/60 bg-muted/30">
                <th className="whitespace-nowrap px-5 py-2 text-left font-normal">
                  <span
                    className="tabular text-xs text-muted-foreground"
                    aria-live="polite"
                  >
                    {filteredLogs.length} {filteredLogs.length === 1 ? 'entry' : 'entries'}
                  </span>
                </th>
                <th className="whitespace-nowrap px-5 py-2 text-left font-normal">
                  <select
                    aria-label="Filter by user"
                    value={userFilter}
                    onChange={(event) => {
                      setUserFilter(event.target.value);
                      table.setPageIndex(0);
                    }}
                    className="h-8 min-w-[160px] rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                  >
                    <option value="ALL">All users</option>
                    {userOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </th>
                <th className="whitespace-nowrap px-5 py-2 text-left font-normal">
                  <select
                    aria-label="Filter by action type"
                    value={actionFilter}
                    onChange={(event) => {
                      setActionFilter(event.target.value);
                      table.setPageIndex(0);
                    }}
                    className="h-8 min-w-[150px] rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                  >
                    <option value="ALL">All actions</option>
                    {actionOptions.map((action) => (
                      <option key={action} value={action}>
                        {action}
                      </option>
                    ))}
                  </select>
                </th>
                <th colSpan={3} className="whitespace-nowrap px-5 py-2 text-right font-normal">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!hasActiveFilters}
                    onClick={() => {
                      setUserFilter('ALL');
                      setActionFilter('ALL');
                      table.setPageIndex(0);
                    }}
                  >
                    Reset filters
                  </Button>
                </th>
              </tr>
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => {
                const log = row.original;
                const isOpen = expanded.has(log.id);
                return (
                  <Fragment key={row.id}>
                    <tr className="border-b border-border/60 last:border-0 hover:bg-muted/20">
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="whitespace-nowrap px-5 py-3">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                    {isOpen ? (
                      <tr className="border-b border-border/60 bg-muted/20">
                        <td colSpan={columns.length} className="px-5 py-3">
                          <div className="grid gap-3 md:grid-cols-2">
                            {log.old_values ? (
                              <div>
                                <p className="mb-1 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
                                  Previous values
                                </p>
                                <pre className="overflow-x-auto rounded-md border border-border/60 bg-background p-2.5 font-mono text-xs text-foreground">
                                  {formatJson(log.old_values)}
                                </pre>
                              </div>
                            ) : null}
                            {log.new_values ? (
                              <div>
                                <p className="mb-1 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
                                  Updated values
                                </p>
                                <pre className="overflow-x-auto rounded-md border border-border/60 bg-background p-2.5 font-mono text-xs text-foreground">
                                  {formatJson(log.new_values)}
                                </pre>
                              </div>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
              {filteredLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="px-5 py-10 text-center text-sm text-muted-foreground"
                  >
                    {logs.length === 0
                      ? 'No audit entries yet.'
                      : 'No audit entries match these filters.'}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {filteredLogs.length > 0 ? (
          <div className="flex items-center justify-between gap-3 border-t border-border/60 px-4 py-3">
            <p className="tabular text-xs text-muted-foreground">
              Showing {pageIndex * currentPageSize + 1}
              {'–'}
              {Math.min((pageIndex + 1) * currentPageSize, filteredLogs.length)} of{' '}
              {filteredLogs.length}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
