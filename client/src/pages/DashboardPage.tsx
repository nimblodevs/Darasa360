import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge, INVOICE_STATUS_TONE } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  fetchAuditLogs,
  fetchInvoices,
  fetchStudents,
} from '@/lib/api';
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  INVOICE_STATUS_LABEL,
  outstanding,
  STUDENT_STATUS_LABEL,
} from '@/lib/format';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import { SystemUserDashboardPage } from '@/pages/SystemUserDashboardPages';
import type {
  AuditLog,
  Invoice,
  InvoiceStatus,
  Student,
  StudentStatus,
} from '@/types/types';

const invoiceFilterSchema = z.object({
  search: z.string().trim().max(80, 'Search must be 80 characters or fewer.'),
  status: z.enum(['ALL', 'DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID']),
});

type InvoiceFilterValues = z.infer<typeof invoiceFilterSchema>;

const CHART_COLORS = [
  'var(--color-chart-1)',
  'var(--color-chart-2)',
  'var(--color-chart-3)',
  'var(--color-chart-4)',
  'var(--color-chart-5)',
  'var(--color-muted-foreground)',
];

const INVOICE_STATUSES: InvoiceStatus[] = [
  'DRAFT',
  'ISSUED',
  'PARTIALLY_PAID',
  'PAID',
  'OVERDUE',
  'VOID',
];

const STUDENT_STATUSES: StudentStatus[] = [
  'ACTIVE',
  'GRADUATED',
  'APPLICANT',
  'TRANSFERRED',
  'WITHDRAWN',
];

const STUDENT_STATUS_COLOR: Record<StudentStatus, string> = {
  ACTIVE: 'var(--color-chart-1)',
  GRADUATED: 'var(--color-chart-2)',
  APPLICANT: 'var(--color-chart-3)',
  TRANSFERRED: 'var(--color-chart-4)',
  WITHDRAWN: 'var(--color-muted-foreground)',
};

const EMPTY_STUDENTS: Student[] = [];
const EMPTY_INVOICES: Invoice[] = [];
const EMPTY_LOGS: AuditLog[] = [];

export default function DashboardPage() {
  const {
    currentBranchId,
    scopedBranches,
    tenant,
    permissions,
    guardian,
    student,
    portalPersona,
    isAdmin,
    isPlatformAdmin,
    can,
  } = useWorkspace();
  const [sorting, setSorting] = useState<SortingState>([{ id: 'created_at', desc: true }]);
  const filters = useForm<InvoiceFilterValues>({
    resolver: zodResolver(invoiceFilterSchema),
    defaultValues: { search: '', status: 'ALL' },
    mode: 'onChange',
  });
  const filterValues = useWatch({ control: filters.control });
  const search = filterValues.search ?? '';
  const statusFilter = filterValues.status ?? 'ALL';

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard-overview', tenant?.id ?? 'none'],
    queryFn: async () => {
      const [students, invoices, logs] = await Promise.all([
        fetchStudents().catch(() => EMPTY_STUDENTS),
        fetchInvoices().catch(() => EMPTY_INVOICES),
        fetchAuditLogs(12).catch(() => EMPTY_LOGS),
      ]);
      return { students, invoices, logs };
    },
  });

  const students = data?.students ?? EMPTY_STUDENTS;
  const invoices = data?.invoices ?? EMPTY_INVOICES;
  const logs = data?.logs ?? EMPTY_LOGS;

  const scopedStudents = useMemo(
    () =>
      students.filter(
        (s) => (!tenant?.id || s.tenant_id === tenant.id) && inScope(s.branch_id, currentBranchId)
      ),
    [students, tenant?.id, currentBranchId]
  );
  const scopedInvoices = useMemo(
    () =>
      invoices.filter(
        (i) => (!tenant?.id || i.tenant_id === tenant.id) && inScope(i.branch_id, currentBranchId)
      ),
    [invoices, tenant?.id, currentBranchId]
  );
  const scopedLogs = useMemo(
    () =>
      logs
        .filter(
          (l) => (!tenant?.id || l.tenant_id === tenant.id) && inScope(l.branch_id, currentBranchId)
        )
        .slice(0, 6),
    [logs, tenant?.id, currentBranchId]
  );

  const filteredInvoices = useMemo(() => {
    const term = search.trim().toLowerCase();
    return scopedInvoices.filter((invoice) => {
      if (statusFilter !== 'ALL' && invoice.status !== statusFilter) return false;
      return !term || invoice.invoice_number.toLowerCase().includes(term);
    });
  }, [scopedInvoices, search, statusFilter]);

  const columns = useMemo<ColumnDef<Invoice>[]>(
    () => [
      {
        accessorKey: 'invoice_number',
        header: 'Invoice',
        cell: ({ getValue }) => <span className="font-medium">{getValue<string>()}</span>,
      },
      {
        accessorKey: 'created_at',
        header: 'Issued',
        cell: ({ getValue }) => formatDateTime(getValue<string>()),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ getValue }) => {
          const status = getValue<InvoiceStatus>();
          return (
            <StatusBadge
              label={INVOICE_STATUS_LABEL[status]}
              tone={INVOICE_STATUS_TONE[status]}
            />
          );
        },
      },
      {
        accessorKey: 'total_amount',
        header: 'Total',
        cell: ({ row }) => formatCurrency(row.original.total_amount, row.original.currency),
      },
      {
        accessorKey: 'paid_amount',
        header: 'Paid',
        cell: ({ row }) => formatCurrency(row.original.paid_amount, row.original.currency),
      },
      {
        id: 'balance',
        accessorFn: (invoice) => outstanding(invoice.total_amount, invoice.paid_amount),
        header: 'Balance',
        cell: ({ row }) =>
          formatCurrency(
            outstanding(row.original.total_amount, row.original.paid_amount),
            row.original.currency
          ),
      },
    ],
    []
  );
  const table = useReactTable({
    data: filteredInvoices,
    columns,
    state: { sorting },
    initialState: { pagination: { pageSize: 25 } },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const displayCurrency = useMemo(() => {
    if (currentBranchId !== ALL_BRANCHES) {
      return (
        scopedBranches.find((b) => b.id === currentBranchId)?.currency ??
        scopedInvoices[0]?.currency ??
        'KES'
      );
    }
    return scopedBranches[0]?.currency ?? scopedInvoices[0]?.currency ?? 'KES';
  }, [currentBranchId, scopedBranches, scopedInvoices]);

  const liveInvoices = useMemo(
    () => scopedInvoices.filter((i) => i.status !== 'VOID'),
    [scopedInvoices]
  );
  const billed = liveInvoices.reduce((sum, i) => sum + Number(i.total_amount), 0);
  const collected = liveInvoices.reduce((sum, i) => sum + Number(i.paid_amount), 0);
  const receivable = liveInvoices.reduce(
    (sum, i) => sum + outstanding(i.total_amount, i.paid_amount),
    0
  );

  const chartData = useMemo(() => {
    const order: Invoice['status'][] = ['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID'];
    return order
      .map((status) => ({
        status: INVOICE_STATUS_LABEL[status],
        amount: scopedInvoices
          .filter((i) => i.status === status)
          .reduce((sum, i) => sum + Number(i.total_amount), 0),
      }))
      .filter((row) => row.amount > 0);
  }, [scopedInvoices]);

  const studentStatusData = useMemo(
    () =>
      STUDENT_STATUSES.map((status) => {
        const count = scopedStudents.filter((student) => student.status === status).length;
        const share =
          scopedStudents.length > 0 ? Math.round((count / scopedStudents.length) * 100) : 0;
        return {
          key: status,
          status: STUDENT_STATUS_LABEL[status],
          count,
          share,
          color: STUDENT_STATUS_COLOR[status],
        };
      }).filter(
        (row) => row.key === 'ACTIVE' || row.key === 'GRADUATED' || row.count > 0
      ),
    [scopedStudents]
  );
  const collectionData = [
    { status: 'Collected', amount: collected },
    { status: 'Outstanding', amount: receivable },
  ].filter((row) => row.amount > 0);

  const collectionRate = billed > 0 ? Math.round((collected / billed) * 100) : 0;

  if (permissions.length === 0 && (student || portalPersona === 'STUDENT')) {
    return <SystemUserDashboardPage role="STUDENT" />;
  }

  if (permissions.length === 0 && guardian) {
    return <SystemUserDashboardPage role="PARENT" />;
  }

  if (portalPersona === 'TEACHER' && !isAdmin && !isPlatformAdmin) {
    return <SystemUserDashboardPage role="TEACHER" />;
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="School dashboard" description="Loading your school overview." />
        <LoadingBlock label="Assembling dashboard" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <PageHeader title="School dashboard" description="Unable to load dashboard data." />
        <Card className="album-card">
          <CardContent className="flex flex-col items-start gap-3 p-5">
            <p className="text-sm text-destructive">
              {error instanceof Error ? error.message : 'Unable to load dashboard data.'}
            </p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const showStudentAnalytics = can('students');
  const showInvoiceAnalytics = can('invoices');
  const showAuditFeed = can('audit');

  const analyticsSection =
    showStudentAnalytics || showInvoiceAnalytics || showAuditFeed ? (
      <div className="space-y-5">
        {(showStudentAnalytics || showInvoiceAnalytics) && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {showStudentAnalytics ? (
        <Link
          to="/students"
          className="group block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 xl:col-span-3"
        >
          <Card className="album-card flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border-border/70 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-lg">
            <CardHeader className="p-5 pb-2">
              <CardTitle className="text-base">Student counts</CardTitle>
              <p className="text-sm text-muted-foreground">Enrollment status across this school.</p>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col px-5 pb-5">
              {scopedStudents.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  No students recorded for this scope yet.
                </p>
              ) : (
                <div className="flex flex-1 flex-col">
                  <div className="relative">
                    <ResponsiveContainer width="100%" height={128}>
                      <PieChart>
                        <Pie
                          data={studentStatusData.filter((entry) => entry.count > 0)}
                          dataKey="count"
                          nameKey="status"
                          innerRadius={42}
                          outerRadius={56}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {studentStatusData
                            .filter((entry) => entry.count > 0)
                            .map((entry) => (
                              <Cell key={entry.key} fill={entry.color} />
                            ))}
                        </Pie>
                        <Tooltip
                          formatter={(value) => [
                            typeof value === 'number' ? formatNumber(value) : '0',
                            'Students',
                          ]}
                          contentStyle={{
                            background: 'var(--color-popover)',
                            border: '1px solid var(--color-border)',
                            borderRadius: 8,
                            fontSize: 12,
                            color: 'var(--color-popover-foreground)',
                          }}
                          itemStyle={{ color: 'var(--color-popover-foreground)' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="tabular tabular-nums text-xl font-bold text-foreground">
                        {formatNumber(scopedStudents.length)}
                      </span>
                      <span className="text-xs text-muted-foreground">Total students</span>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-1 flex-col divide-y divide-border/60">
                    {studentStatusData.map((entry) => (
                      <div
                        key={entry.key}
                        className="flex items-center justify-between gap-3 py-2.5 first:pt-1.5 last:pb-0"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="h-3 w-1 shrink-0 rounded-full"
                            style={{ backgroundColor: entry.color }}
                          />
                          <span className="truncate text-xs font-medium text-foreground">
                            {entry.status}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-baseline gap-2.5">
                          <span className="tabular tabular-nums text-xs text-muted-foreground">
                            {entry.share}%
                          </span>
                          <span className="tabular tabular-nums text-sm font-semibold text-foreground">
                            {formatNumber(entry.count)}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                
                </div>
              )}
            </CardContent>
          </Card>
        </Link>
            ) : null}

            {showInvoiceAnalytics ? (
              <>
                <Card
                  className={`album-card overflow-hidden rounded-2xl border-border/70 ${
                    showStudentAnalytics ? 'xl:col-span-6' : 'xl:col-span-8'
                  }`}
                >
          <CardHeader className="p-5 pb-2">
            <CardTitle className="text-base">Billing by invoice status</CardTitle>
            <p className="text-sm text-muted-foreground">
              Total invoiced value grouped by current settlement state.
            </p>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            {chartData.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                No invoices recorded for this scope yet.
              </p>
            ) : (
              <div className="w-full min-w-0 overflow-hidden">
                <ResponsiveContainer width="100%" height={230}>
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                    <XAxis
                      dataKey="status"
                      tick={{ fontSize: 12, fill: 'var(--color-muted-foreground)' }}
                      tickLine={false}
                      axisLine={{ stroke: 'var(--color-border)' }}
                      interval={0}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: 'var(--color-muted-foreground)' }}
                      tickLine={false}
                      axisLine={false}
                      width={64}
                      tickFormatter={(value: number) => `${Math.round(value / 1000)}k`}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--color-soft)', opacity: 0.5 }}
                      formatter={(value) =>
                        formatCurrency(
                          typeof value === 'number' || typeof value === 'string' ? value : 0,
                          displayCurrency
                        )
                      }
                      contentStyle={{
                        background: 'var(--color-popover)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 8,
                        fontSize: 12,
                        color: 'var(--color-popover-foreground)',
                      }}
                      itemStyle={{ color: 'var(--color-popover-foreground)' }}
                      labelStyle={{ color: 'var(--color-popover-foreground)' }}
                    />
                    <Bar dataKey="amount" radius={[6, 6, 0, 0]} maxBarSize={56}>
                      {chartData.map((entry, index) => (
                        <Cell key={entry.status} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

                <Link
                  to="/finance/payments"
                  className={`group block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                    showStudentAnalytics ? 'xl:col-span-3' : 'xl:col-span-4'
                  }`}
                >
          <Card className="album-card flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border-border/70 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-lg">
            <CardHeader className="p-5 pb-2">
              <CardTitle className="text-base">Fee collection</CardTitle>
              <p className="text-sm text-muted-foreground">Collected against outstanding balances.</p>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col px-5 pb-5">
              {collectionData.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  No fee activity recorded for this scope yet.
                </p>
              ) : (
                <div className="flex flex-1 flex-col">
                  <div className="relative">
                    <ResponsiveContainer width="100%" height={128}>
                      <PieChart>
                        <Pie
                          data={collectionData}
                          dataKey="amount"
                          nameKey="status"
                          innerRadius={42}
                          outerRadius={56}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {collectionData.map((entry) => (
                            <Cell
                              key={entry.status}
                              fill={entry.status === 'Collected' ? CHART_COLORS[0] : CHART_COLORS[1]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value) =>
                            formatCurrency(
                              typeof value === 'number' || typeof value === 'string' ? value : 0,
                              displayCurrency
                            )
                          }
                          contentStyle={{
                            background: 'var(--color-popover)',
                            border: '1px solid var(--color-border)',
                            borderRadius: 8,
                            fontSize: 12,
                            color: 'var(--color-popover-foreground)',
                          }}
                          itemStyle={{ color: 'var(--color-popover-foreground)' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="tabular text-xl font-bold text-foreground">
                        {collectionRate}%
                      </span>
                      <span className="text-xs text-muted-foreground">Collected</span>
                    </div>
                  </div>
                  <div className="flex-1 space-y-2.5">
                    {[
                      { label: 'Collected', value: collected, color: CHART_COLORS[0] },
                      { label: 'Outstanding', value: receivable, color: CHART_COLORS[1] },
                      { label: 'Total billed', value: billed, color: null },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className={
                          item.color === null
                            ? 'flex items-center justify-between gap-3 border-t border-border/60 pt-2.5 text-xs'
                            : 'flex items-center justify-between gap-3 text-xs'
                        }
                      >
                        <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                          <span
                            aria-hidden="true"
                            className={
                              item.color
                                ? 'h-2 w-2 shrink-0 rounded-full'
                                : 'h-2 w-2 shrink-0 rounded-full bg-transparent'
                            }
                            style={item.color ? { backgroundColor: item.color } : undefined}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="tabular tabular-nums shrink-0 whitespace-nowrap text-right font-semibold text-foreground">
                          {formatCurrency(item.value, displayCurrency)}
                        </span>
                      </div>
                    ))}
                  </div>
                  
                </div>
              )}
            </CardContent>
          </Card>
        </Link>
              </>
            ) : null}
          </div>
        )}

        {showAuditFeed ? (
          <Card className="album-card">
        <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
          <div>
            <CardTitle className="text-base">Recent activity</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Latest audited operations in scope.
            </p>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link to="/audit-logs">
              View all
              <ArrowUpRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {scopedLogs.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No audit entries yet.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {scopedLogs.slice(0, 4).map((log) => (
                <div
                  key={log.id}
                  className="flex min-w-0 items-start gap-3 rounded-lg bg-muted/40 p-3"
                >
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-foreground">
                      <span className="font-medium">{log.action}</span> · {log.entity_type}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDateTime(log.created_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
          </Card>
        ) : null}

        {showInvoiceAnalytics ? (
          <Card className="album-card">
        <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
          <div>
            <CardTitle className="text-base">Settlement snapshot</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Outstanding balances by invoice, most recent first.
            </p>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link to="/invoices">
              View all
              <ArrowUpRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <form
            className="flex flex-col gap-3 border-b border-border/60 p-4 sm:flex-row sm:items-center"
            onSubmit={filters.handleSubmit(() => undefined)}
          >
            <Input
              aria-label="Search invoices"
              placeholder="Search invoice number"
              maxLength={80}
              className="sm:max-w-xs"
              {...filters.register('search')}
            />
            <select
              aria-label="Filter invoices by status"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
              {...filters.register('status')}
            >
              <option value="ALL">All statuses</option>
              {INVOICE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {INVOICE_STATUS_LABEL[status]}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {filteredInvoices.length} {filteredInvoices.length === 1 ? 'invoice' : 'invoices'}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="sm:ml-auto"
              onClick={() => filters.reset({ search: '', status: 'ALL' })}
            >
              Clear filters
            </Button>
          </form>
          {filters.formState.errors.search ? (
            <p className="px-4 pt-2 text-sm text-destructive" role="alert">
              {filters.formState.errors.search.message}
            </p>
          ) : null}
          <div className="w-full max-w-full overflow-x-auto bg-card">
            <table className="w-full min-w-max text-sm">
              <thead>
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr
                    key={headerGroup.id}
                    className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground"
                  >
                    {headerGroup.headers.map((header) => {
                      const sorted = header.column.getIsSorted();
                      const SortIcon =
                        sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown;
                      return (
                        <th key={header.id} className="whitespace-nowrap px-5 py-3 font-medium">
                          {header.isPlaceholder ? null : (
                            <button
                              type="button"
                              className="inline-flex items-center gap-1.5"
                              onClick={header.column.getToggleSortingHandler()}
                              aria-label={`Sort by ${String(header.column.columnDef.header)}`}
                            >
                              {flexRender(header.column.columnDef.header, header.getContext())}
                              <SortIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="border-b border-border/60 last:border-0">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="whitespace-nowrap px-5 py-3">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length} className="px-5 py-10 text-center text-sm text-muted-foreground">
                      {scopedInvoices.length === 0
                        ? 'No invoices in this scope.'
                        : 'No invoices match these filters.'}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={table.getState().pagination.pageIndex + 1}
            pageSize={table.getState().pagination.pageSize}
            totalItems={filteredInvoices.length}
            onPageChange={(nextPage) => table.setPageIndex(Math.max(0, nextPage - 1))}
            onPageSizeChange={(nextSize) => {
              table.setPageSize(nextSize);
              table.setPageIndex(0);
            }}
            itemLabel="invoices"
          />
        </CardContent>
          </Card>
        ) : null}
      </div>
    ) : null;

  return <SystemUserDashboardPage analyticsSection={analyticsSection} />;
}