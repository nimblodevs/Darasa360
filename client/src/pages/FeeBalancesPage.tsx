import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  MessageSquareText,
  Search,
  Users,
} from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { ExportButton } from '@/components/common/ExportButton';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FinanceCycleHeader } from '@/components/finance/FinanceCycleHeader';
import { FinanceAccessDenied } from '@/components/finance/FinanceShared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  fetchClassrooms,
  fetchEnrollments,
  fetchFeePayments,
  fetchFinanceSettings,
  fetchGradeLevels,
  fetchInvoices,
  fetchStudents,
} from '@/lib/api';
import type { ExportColumn } from '@/lib/export';
import { extractFeePlansState } from '@/lib/fee-plans';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  Classroom,
  Enrollment,
  FeePayment,
  FinanceSettings,
  GradeLevel,
  Invoice,
  Student,
} from '@/types/types';

type CollectionsSubTab = 'balances' | 'reports';
type BalanceStatusFilter = 'all' | 'owing' | 'cleared';

export default function FeeBalancesPage() {
  const {
    tenant,
    can,
    currentBranchId,
    scopedBranches,
    branchName,
  } = useWorkspace();
  const hasAccess = can('finance') || can('invoices');

  const [collectionsSubTab, setCollectionsSubTab] = useState<CollectionsSubTab>('balances');
  const [balanceStatusFilter, setBalanceStatusFilter] = useState<BalanceStatusFilter>('all');

  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [feePayments, setFeePayments] = useState<FeePayment[]>([]);
  const [financeSettings, setFinanceSettings] = useState<FinanceSettings | null>(null);

  const [balanceSearch, setBalanceSearch] = useState('');
  const [balanceClassFilter, setBalanceClassFilter] = useState<string>('ALL');

  const { feePlans } = useMemo(() => extractFeePlansState(tenant), [tenant]);

  const loadData = useCallback(async () => {
    if (!hasAccess) return;
    try {
      const [
        nextGrades,
        nextClassrooms,
        nextEnrollments,
        nextStudents,
        nextInvoices,
        nextPayments,
        nextSettings,
      ] = await Promise.all([
        fetchGradeLevels(),
        fetchClassrooms(),
        fetchEnrollments(),
        fetchStudents(),
        fetchInvoices(),
        fetchFeePayments(),
        fetchFinanceSettings(),
      ]);
      setGradeLevels(nextGrades);
      setClassrooms(nextClassrooms);
      setEnrollments(nextEnrollments);
      setStudents(nextStudents);
      setInvoices(nextInvoices);
      setFeePayments(nextPayments);
      setFinanceSettings(nextSettings);
    } catch {
      // ignore
    }
  }, [hasAccess]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const currency = useMemo(() => {
    if (currentBranchId !== ALL_BRANCHES) {
      return scopedBranches.find((b) => b.id === currentBranchId)?.currency ?? 'KES';
    }
    return financeSettings?.base_currency ?? scopedBranches[0]?.currency ?? 'KES';
  }, [currentBranchId, scopedBranches, financeSettings]);

  const scopedClassrooms = useMemo(
    () => classrooms.filter((c) => inScope(c.branch_id, currentBranchId)),
    [classrooms, currentBranchId]
  );

  const scopedInvoices = useMemo(
    () => invoices.filter((inv) => inScope(inv.branch_id, currentBranchId)),
    [invoices, currentBranchId]
  );

  const scopedStudents = useMemo(
    () => students.filter((s) => inScope(s.branch_id, currentBranchId)),
    [students, currentBranchId]
  );

  const scopedPayments = useMemo(
    () => feePayments.filter((p) => inScope(p.branch_id, currentBranchId)),
    [feePayments, currentBranchId]
  );

  const activePlans = useMemo(() => feePlans.filter((p) => p.status === 'ACTIVE'), [feePlans]);
  const invoiceTotals = useMemo(() => {
    const live = scopedInvoices.filter((i) => i.status !== 'VOID');
    return { count: live.length };
  }, [scopedInvoices]);

  const gradeMap = useMemo(() => new Map(gradeLevels.map((g) => [g.id, g])), [gradeLevels]);
  const classroomMap = useMemo(() => new Map(classrooms.map((c) => [c.id, c])), [classrooms]);

  const studentBalanceRows = useMemo(() => {
    const invByStudent = new Map<string, { billed: number; paid: number; count: number }>();
    for (const inv of scopedInvoices) {
      if (inv.status === 'VOID') continue;
      const cur = invByStudent.get(inv.student_id) ?? { billed: 0, paid: 0, count: 0 };
      cur.billed += Number(inv.total_amount ?? 0);
      cur.paid += Number(inv.paid_amount ?? 0);
      cur.count += 1;
      invByStudent.set(inv.student_id, cur);
    }

    const enrollmentByStudent = new Map<string, Enrollment>();
    for (const enr of enrollments) {
      if (enr.is_active && !enrollmentByStudent.has(enr.student_id)) {
        enrollmentByStudent.set(enr.student_id, enr);
      }
    }

    return scopedStudents
      .filter((s) => s.status === 'ACTIVE' || s.status === 'APPLICANT')
      .map((student) => {
        const enr = enrollmentByStudent.get(student.id);
        const cls = enr?.classroom_id ? classroomMap.get(enr.classroom_id) : undefined;
        const grade = enr?.grade_level_id ? gradeMap.get(enr.grade_level_id) : undefined;
        const agg = invByStudent.get(student.id) ?? { billed: 0, paid: 0, count: 0 };
        const balance = Math.max(0, agg.billed - agg.paid);
        return {
          id: student.id,
          admissionNumber: student.admission_number,
          name: `${student.first_name} ${student.last_name}`,
          classroomId: cls?.id ?? '',
          classroomName: cls?.name ?? 'Unassigned',
          gradeName: grade?.name ?? '—',
          billed: agg.billed,
          paid: agg.paid,
          balance,
          invoiceCount: agg.count,
        };
      });
  }, [scopedStudents, scopedInvoices, enrollments, classroomMap, gradeMap]);

  const filteredBalanceRows = useMemo(() => {
    const q = balanceSearch.trim().toLowerCase();
    return studentBalanceRows.filter((row) => {
      if (balanceClassFilter !== 'ALL' && row.classroomId !== balanceClassFilter) return false;
      if (balanceStatusFilter === 'owing' && row.balance <= 0) return false;
      if (balanceStatusFilter === 'cleared' && !(row.billed > 0 && row.balance === 0)) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.admissionNumber.toLowerCase().includes(q) ||
        row.classroomName.toLowerCase().includes(q)
      );
    });
  }, [studentBalanceRows, balanceClassFilter, balanceStatusFilter, balanceSearch]);

  const classReportRows = useMemo(() => {
    return scopedClassrooms.map((cls) => {
      const grade = gradeMap.get(cls.grade_level_id);
      const rows = studentBalanceRows.filter((r) => r.classroomId === cls.id);
      const billed = rows.reduce((s, r) => s + r.billed, 0);
      const paid = rows.reduce((s, r) => s + r.paid, 0);
      const balance = rows.reduce((s, r) => s + r.balance, 0);
      const rate = billed > 0 ? Math.round((paid / billed) * 100) : 0;
      return {
        id: cls.id,
        className: cls.name,
        gradeName: grade?.name ?? '—',
        studentsCount: rows.length,
        billed,
        paid,
        balance,
        rate,
      };
    });
  }, [scopedClassrooms, gradeMap, studentBalanceRows]);

  const reportExportColumns: ExportColumn<(typeof classReportRows)[number]>[] = [
    { header: 'Class', value: (r) => r.className, width: 22 },
    { header: 'Grade', value: (r) => r.gradeName, width: 16 },
    { header: 'Students', value: (r) => r.studentsCount, width: 12 },
    { header: 'Total Billed', value: (r) => r.billed, width: 16 },
    { header: 'Collected', value: (r) => r.paid, width: 16 },
    { header: 'Balance', value: (r) => r.balance, width: 16 },
    { header: 'Collection %', value: (r) => `${r.rate}%`, width: 14 },
  ];

  if (!hasAccess) {
    return <FinanceAccessDenied title="Student Balances &amp; Reports" />;
  }

  return (
    <div className="space-y-5">
      <FinanceCycleHeader
        stage="plans"
        title="Student Balances & Reports"
        description="Inspect student fee balances, collection rates, and class performance reports."
        scopeLabel={branchName(currentBranchId === ALL_BRANCHES ? null : currentBranchId)}
        counts={{
          plans: activePlans.length,
          invoices: invoiceTotals.count,
          payments: scopedPayments.length,
        }}
      />

      <div className="space-y-4">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1"
          role="tablist"
          aria-label="Balances and reports sub-tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={collectionsSubTab === 'balances'}
            onClick={() => setCollectionsSubTab('balances')}
            className={cn(
              'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
              collectionsSubTab === 'balances'
                ? 'bg-forest text-on-forest'
                : 'text-muted-foreground hover:bg-soft hover:text-foreground'
            )}
          >
            <Users className="h-3.5 w-3.5" />
            Student balances
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={collectionsSubTab === 'reports'}
            onClick={() => setCollectionsSubTab('reports')}
            className={cn(
              'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
              collectionsSubTab === 'reports'
                ? 'bg-forest text-on-forest'
                : 'text-muted-foreground hover:bg-soft hover:text-foreground'
            )}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Class collection report
          </button>
        </div>

        {collectionsSubTab === 'balances' ? (
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base font-semibold">Student fee balances</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Live billed, collected, and outstanding balances across enrolled students.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/communications/sms?audience=OVERDUE_FEES">
                      <MessageSquareText className="mr-1.5 h-3.5 w-3.5" />
                      Send fee reminder SMS
                    </Link>
                  </Button>
                  <Button size="sm" asChild>
                    <Link to="/invoices">Manage invoices</Link>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-page p-1">
                  {(
                    [
                      { key: 'all', label: 'All students' },
                      { key: 'owing', label: 'Owing / Partial' },
                      { key: 'cleared', label: 'Cleared' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setBalanceStatusFilter(item.key)}
                      className={cn(
                        'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                        balanceStatusFilter === item.key
                          ? 'bg-card font-semibold text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Search student name, admission no., or class…"
                    value={balanceSearch}
                    onChange={(e) => setBalanceSearch(e.target.value)}
                    className="h-9 pl-9 text-sm"
                  />
                </div>
                <Select value={balanceClassFilter} onValueChange={setBalanceClassFilter}>
                  <SelectTrigger className="h-9 w-full sm:w-52">
                    <SelectValue placeholder="All classes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All classes</SelectItem>
                    {scopedClassrooms.map((cls) => (
                      <SelectItem key={cls.id} value={cls.id}>
                        {cls.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {filteredBalanceRows.length === 0 ? (
                <EmptyState
                  title="No students match this filter"
                  description="Clear the search or select another class to inspect balances."
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full min-w-[600px] text-sm">
                    <thead>
                      <tr className="border-b border-border bg-page/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
                        <th className="px-4 py-3 font-medium">Student</th>
                        <th className="px-4 py-3 font-medium">Class</th>
                        <th className="px-4 py-3 text-right font-medium">Billed</th>
                        <th className="px-4 py-3 text-right font-medium">Paid</th>
                        <th className="px-4 py-3 text-right font-medium">Balance</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {filteredBalanceRows.map((row) => (
                        <tr key={row.id} className="hover:bg-muted/40">
                          <td className="px-4 py-3">
                            <div className="font-medium text-foreground">{row.name}</div>
                            <div className="text-xs text-muted-foreground">
                              {row.admissionNumber}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {row.classroomName}
                            {row.gradeName !== '—' ? ` · ${row.gradeName}` : ''}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {formatCurrency(row.billed, currency)}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                            {formatCurrency(row.paid, currency)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums">
                            {formatCurrency(row.balance, currency)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              label={
                                row.billed === 0
                                  ? 'Not billed'
                                  : row.balance === 0
                                    ? 'Cleared'
                                    : row.paid > 0
                                      ? 'Partial'
                                      : 'Owing'
                              }
                              tone={
                                row.billed === 0
                                  ? 'neutral'
                                  : row.balance === 0
                                    ? 'positive'
                                    : row.paid > 0
                                      ? 'caution'
                                      : 'critical'
                              }
                            />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button variant="outline" size="sm" asChild className="whitespace-nowrap">
                              <Link
                                to={`/invoices?search=${encodeURIComponent(row.admissionNumber)}`}
                              >
                                {row.balance > 0 ? 'Collect / Invoices' : 'Invoices'}
                              </Link>
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold">
                    Class fee collection report
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Collection performance grouped by classroom across active students.
                  </p>
                </div>
                <ExportButton
                  filename="class-fee-collection-report"
                  sheetName="Class Collection"
                  columns={reportExportColumns}
                  rows={classReportRows}
                  disabled={classReportRows.length === 0}
                />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {classReportRows.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="No classrooms available for reporting"
                    description="Add classrooms and generate term invoices to view class collection performance."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                        <th className="px-4 py-3 font-medium">Class</th>
                        <th className="px-4 py-3 font-medium">Grade</th>
                        <th className="px-4 py-3 text-right font-medium">Students</th>
                        <th className="px-4 py-3 text-right font-medium">Billed</th>
                        <th className="px-4 py-3 text-right font-medium">Collected</th>
                        <th className="px-4 py-3 text-right font-medium">Balance</th>
                        <th className="px-4 py-3 text-right font-medium">Collection rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {classReportRows.map((row) => (
                        <tr key={row.id} className="hover:bg-muted/40">
                          <td className="px-4 py-3 font-medium text-foreground">{row.className}</td>
                          <td className="px-4 py-3 text-muted-foreground">{row.gradeName}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{row.studentsCount}</td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {formatCurrency(row.billed, currency)}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-forest">
                            {formatCurrency(row.paid, currency)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums">
                            {formatCurrency(row.balance, currency)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums">
                            {row.rate}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
