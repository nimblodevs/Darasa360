import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  BedDouble,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CreditCard,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { INVOICE_STATUS_TONE, StatusBadge, STUDENT_STATUS_TONE } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import { GuardianChildTransportCard } from '@/components/transport/GuardianChildTransportCard';
import { WalletAccessDenied } from '@/components/wallets/WalletAccessDenied';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { usePagination } from '@/hooks/use-pagination';
import { fetchMyChildDetail } from '@/lib/api';
import {
  formatCurrency,
  formatDate,
  INVOICE_STATUS_LABEL,
  outstanding,
  RELATIONSHIP_LABEL,
  STUDENT_STATUS_LABEL,
} from '@/lib/format';
import { getParErrorMessage } from '@/lib/par-errors';
import { parKeys } from '@/lib/par-keys';
import { hasParPermission } from '@/lib/par-permissions';
import { fetchChildAcademicSnapshot } from '@/lib/portalsApi';
import { getParentChildTimetable } from '@/lib/timetableApi';
import type {
  Invoice,
  ParentChildAcademicSnapshot,
  ParentChildTimetableResponse,
} from '@/types/types';

type ChildInvoice = Pick<
  Invoice,
  'id' | 'invoice_number' | 'total_amount' | 'paid_amount' | 'currency' | 'status' | 'due_date' | 'created_at'
>;

export default function GuardianChildDetailPage() {
  const { studentId = '' } = useParams<{ studentId: string }>();
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const { tenant, guardian, isPlatformAdmin, isAdmin, can, canPar } = useWorkspace();
  const [payingInvoice, setPayingInvoice] = useState<ChildInvoice | null>(null);
  const [snapshot, setSnapshot] = useState<ParentChildAcademicSnapshot | null>(null);
  const [timetable, setTimetable] = useState<ParentChildTimetableResponse | null>(null);

  const canReadOwn = canPar
    ? canPar('PAR_READ_OWN')
    : hasParPermission(
        { isPlatformAdmin, isAdmin, can, hasOwnProfile: Boolean(guardian) },
        'PAR_READ_OWN'
      );

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: parKeys.child(studentId),
    queryFn: () => fetchMyChildDetail(studentId),
    enabled: canReadOwn && Boolean(studentId) && (Boolean(guardian) || !isPlatformAdmin),
  });

  const schoolId = tenant?.id ?? '';

  useEffect(() => {
    if (!schoolId || !data) return;
    let cancelled = false;
    Promise.all([
      fetchChildAcademicSnapshot({
        schoolId,
        studentId: data.student.id,
        canViewGrades: data.link.can_view_grades,
        canViewAttendance: data.link.can_view_attendance,
        canViewBehavior: data.link.can_view_behavior,
      }),
      getParentChildTimetable(data.student.id, { schoolId }).catch(() => null),
    ]).then(([acad, tt]) => {
      if (cancelled) return;
      setSnapshot(acad);
      setTimetable(tt);
    });
    return () => {
      cancelled = true;
    };
  }, [schoolId, data]);

  const enrollmentsList = useMemo(() => data?.enrollments ?? [], [data?.enrollments]);
  const invoicesList = useMemo(() => data?.invoices ?? [], [data?.invoices]);
  const enrollmentsPagination = usePagination(enrollmentsList);
  const invoicesPagination = usePagination(invoicesList);

  if (!canReadOwn) {
    return (
      <WalletAccessDenied
        message="You do not have permission to view this student record."
        fallbackTo="/"
        fallbackLabel="Back to dashboard"
      />
    );
  }

  if (isPlatformAdmin && !guardian) {
    return (
      <div className="space-y-6">
        <Link
          to="/profile/children"
          className="inline-flex items-center gap-1 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          My children
        </Link>
        <EmptyState
          title="No guardian profile attached"
          description="Open the student's guardian page in the administration portal to review linked parents and permissions."
          action={
            <Button asChild size="sm">
              <Link to={`/admin/students/${studentId}/guardians`}>Manage student guardians</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <LoadingBlock label="Loading student summary" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="space-y-6">
        <Link
          to="/profile/children"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to my children
        </Link>
        <Card className="rounded-xl border border-border bg-card">
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm text-destructive">
              {isError ? getParErrorMessage(error) : 'Student link could not be loaded.'}
            </p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { student, link, enrollments, invoices } = data;
  const fullName = `${student.first_name} ${student.last_name}`.trim();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-border pb-5 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <Link
            to="/profile/children"
            className="inline-flex items-center gap-1 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            My children
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold text-foreground md:text-2xl">{fullName}</h1>
            <StatusBadge
              label={STUDENT_STATUS_LABEL[student.status]}
              tone={STUDENT_STATUS_TONE[student.status]}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="tabular-nums">
              Admission {student.admission_number} · {student.branch_name}
            </span>
            <Badge variant="outline">{RELATIONSHIP_LABEL[link.relationship] ?? link.relationship}</Badge>
            {link.is_primary_fee_payer ? (
              <Badge className="border-blue-500/30 bg-blue-500/15 text-blue-700 dark:text-blue-300">
                Fee payer
              </Badge>
            ) : null}
          </div>
        </div>

        {link.can_view_finance && link.is_financial_guardian ? (
          <Button asChild size="sm">
            <Link to="/wallet/settle">
              <Wallet className="mr-1.5 h-4 w-4" />
              Settle from wallet
            </Link>
          </Button>
        ) : null}
      </div>

      <Card className="rounded-xl border border-border bg-card">
        <CardHeader className="border-b border-border px-5 py-4">
          <CardTitle className="text-base">Student profile & enrollment</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Date of birth</p>
              <p className="mt-1 text-sm font-medium tabular-nums text-foreground">
                {formatDate(student.date_of_birth)}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Gender</p>
              <p className="mt-1 text-sm font-medium text-foreground">{student.gender || '—'}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Campus</p>
              <p className="mt-1 text-sm font-medium text-foreground">{student.branch_name}</p>
            </div>
          </div>

          {enrollments.length > 0 ? (
            <div className="overflow-hidden rounded-lg border border-border">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Academic year</TableHead>
                      <TableHead>Grade level</TableHead>
                      <TableHead>Classroom</TableHead>
                      <TableHead>State</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {enrollmentsPagination.pageItems.map((enr) => (
                      <TableRow key={enr.id}>
                        <TableCell className="font-medium">{enr.academic_year}</TableCell>
                        <TableCell>{enr.grade_level}</TableCell>
                        <TableCell>{enr.classroom ?? 'Unassigned'}</TableCell>
                        <TableCell>
                          <StatusBadge
                            label={enr.is_active ? 'Active' : 'Past'}
                            tone={enr.is_active ? 'positive' : 'neutral'}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <TablePagination
                page={enrollmentsPagination.page}
                pageSize={enrollmentsPagination.pageSize}
                totalItems={enrollmentsPagination.totalItems}
                onPageChange={enrollmentsPagination.setPage}
                onPageSizeChange={enrollmentsPagination.setPageSize}
                itemLabel="enrollments"
              />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {link.can_view_attendance ? (
        <Card id="attendance" className="rounded-xl border border-border bg-card">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
            <div className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-emerald-600" />
              <CardTitle className="text-base">Attendance summary</CardTitle>
            </div>
            {snapshot ? (
              <span className="text-xs font-medium tabular-nums text-muted-foreground">
                Rate:{' '}
                <strong className="text-foreground">
                  {snapshot.attendanceSummary.attendanceRatePercent !== null
                    ? `${snapshot.attendanceSummary.attendanceRatePercent}%`
                    : '—'}
                </strong>{' '}
                · Present {snapshot.attendanceSummary.presentDays} · Late{' '}
                {snapshot.attendanceSummary.lateDays} · Excused{' '}
                {snapshot.attendanceSummary.excusedDays} · Absent{' '}
                {snapshot.attendanceSummary.absentDays}
              </span>
            ) : null}
          </CardHeader>
          <CardContent className="p-0">
            {!snapshot || snapshot.attendanceRecords.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">
                No daily roll-call entries have been recorded for {fullName} yet this term.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Classroom</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Teacher Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {snapshot.attendanceRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3 tabular-nums text-foreground">
                          {rec.attendance_date}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {rec.classroom_name ?? 'Class'}
                        </td>
                        <td className="px-4 py-3 font-medium text-foreground">{rec.status}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {rec.remarks || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {link.can_view_grades ? (
        <Card id="grades" className="rounded-xl border border-border bg-card">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-blue-600" />
              <CardTitle className="text-base">Academic grades & reports</CardTitle>
            </div>
            {snapshot?.averageScorePercent !== null && snapshot?.averageScorePercent !== undefined ? (
              <span className="text-xs font-medium tabular-nums text-foreground">
                Term Average: {snapshot.averageScorePercent}%
              </span>
            ) : null}
          </CardHeader>
          <CardContent className="p-0">
            {!snapshot || snapshot.grades.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">
                Published assessment marks and term report cards for {fullName} appear here once released.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Subject</th>
                      <th className="px-4 py-2.5">Assessment</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5 text-right">Score</th>
                      <th className="px-4 py-2.5 text-right">%</th>
                      <th className="px-4 py-2.5">Grade</th>
                      <th className="px-4 py-2.5">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {snapshot.grades.map((g) => (
                      <tr key={g.assessment_id} className="hover:bg-muted/20">
                        <td className="px-4 py-3 font-medium text-foreground">{g.subject_name}</td>
                        <td className="px-4 py-3 text-foreground">{g.title}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{g.type}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-foreground">
                          {g.score !== null ? `${g.score} / ${g.max_score}` : 'Pending'}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium text-foreground">
                          {g.percent !== null ? `${g.percent}%` : '—'}
                        </td>
                        <td className="px-4 py-3 font-semibold text-primary">
                          {g.grade_symbol ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {g.remarks || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="rounded-xl border border-border bg-card">
          <CardHeader className="flex flex-row items-center gap-2 border-b border-border px-5 py-4">
            <CalendarClock className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">
              Class Timetable {timetable?.stream ? `· ${timetable.stream.label}` : ''}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {!timetable || timetable.entries.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">
                No weekly lessons published for this class yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Day</th>
                      <th className="px-4 py-2.5">Time</th>
                      <th className="px-4 py-2.5">Subject · Teacher</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {timetable.entries.slice(0, 8).map((entry) => (
                      <tr key={entry.id} className="hover:bg-muted/20">
                        <td className="px-4 py-2.5 font-medium text-foreground">
                          {entry.dayOfWeek}
                        </td>
                        <td className="px-4 py-2.5 text-xs tabular-nums text-muted-foreground">
                          {entry.startTime}–{entry.endTime}
                        </td>
                        <td className="px-4 py-2.5 text-foreground">
                          {entry.subjectName}{' '}
                          <span className="text-xs text-muted-foreground">
                            · {entry.teacherName}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-border bg-card">
          <CardHeader className="flex flex-row items-center gap-2 border-b border-border px-5 py-4">
            <BookOpen className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">Homework & Class Assignments</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {!snapshot || snapshot.assignments.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">
                No active homework tasks posted for {fullName}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Subject · Task</th>
                      <th className="px-4 py-2.5">Due</th>
                      <th className="px-4 py-2.5">Submission</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {snapshot.assignments.map((task) => (
                      <tr key={task.assignment_id} className="hover:bg-muted/20">
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-foreground">{task.title}</p>
                          <p className="text-xs text-muted-foreground">{task.subject_name}</p>
                        </td>
                        <td className="px-4 py-2.5 text-xs tabular-nums text-muted-foreground">
                          {task.due_date}
                        </td>
                        <td className="px-4 py-2.5 text-xs font-medium text-foreground">
                          {task.submission_status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {link.can_view_behavior ? (
        <Card id="behavior" className="rounded-xl border border-border bg-card">
          <CardHeader className="flex flex-row items-center gap-2 border-b border-border px-5 py-4">
            <ShieldAlert className="h-4 w-4 text-purple-600" />
            <CardTitle className="text-base">Conduct & behaviour</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {!snapshot || snapshot.behaviorNotes.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">
                No conduct incidents or pastoral notes on record for {fullName}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Title & Details</th>
                      <th className="px-4 py-2.5">Recorded By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {snapshot.behaviorNotes.map((note) => (
                      <tr key={note.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3 text-xs tabular-nums text-muted-foreground">
                          {note.incident_date}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-foreground">
                          {note.category}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-foreground">{note.title}</p>
                          <p className="text-xs text-muted-foreground">{note.notes}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {note.recorded_by_name ?? 'Faculty'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="rounded-xl border border-border bg-card">
          <CardHeader className="flex flex-row items-center gap-2 border-b border-border px-5 py-4">
            <BedDouble className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">Boarding Allocation</CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            {snapshot?.boarding ? (
              <div className="grid grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Hostel</p>
                  <p className="mt-1 font-medium text-foreground">{snapshot.boarding.hostelName}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Room</p>
                  <p className="mt-1 font-medium text-foreground">
                    {snapshot.boarding.roomNumber ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Bed</p>
                  <p className="mt-1 font-medium text-foreground">
                    {snapshot.boarding.bedLabel ?? '—'}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Day scholar (no active boarding bed assigned).</p>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border px-5 py-4">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">Library Books</CardTitle>
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">
              {snapshot?.librarySummary.activeLoansCount ?? 0} borrowed ·{' '}
              {snapshot?.librarySummary.overdueLoansCount ?? 0} overdue
            </span>
          </CardHeader>
          <CardContent className="p-5">
            {!snapshot || snapshot.librarySummary.loans.length === 0 ? (
              <p className="text-sm text-muted-foreground">No library loans currently on record.</p>
            ) : (
              <div className="space-y-2 text-sm">
                {snapshot.librarySummary.loans.slice(0, 4).map((loan) => (
                  <div
                    key={loan.id}
                    className="flex items-center justify-between border-b border-border pb-2 last:border-b-0 last:pb-0"
                  >
                    <div>
                      <p className="font-medium text-foreground">{loan.bookTitle}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Due {loan.dueDate} · {loan.accessionNumber}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-foreground">{loan.status}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {tenant ? (
        <GuardianChildTransportCard
          studentId={student.id}
          studentName={fullName}
          tenantId={tenant.id}
          guardianId={guardian?.id || profile?.id || 'guardian'}
          guardianName={
            guardian
              ? `${guardian.first_name} ${guardian.last_name}`.trim()
              : profile
                ? `${profile.first_name} ${profile.last_name}`.trim()
                : 'Parent / Guardian'
          }
        />
      ) : null}

      {link.can_view_finance ? (
        <Card id="finance" className="overflow-hidden rounded-xl border border-border bg-card">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-amber-600" />
              <CardTitle className="text-base">Fee invoices</CardTitle>
            </div>
            {link.is_financial_guardian ? (
              <Button asChild size="sm" variant="outline">
                <Link to="/wallet/settle">
                  <Wallet className="mr-1.5 h-3.5 w-3.5" />
                  Pay from wallet
                </Link>
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-4 p-5">
            {!link.is_financial_guardian ? (
              <Alert>
                <AlertDescription>
                  View-only financial access is enabled. Only guardians designated as a financial
                  guardian can settle invoices or debit the family wallet.
                </AlertDescription>
              </Alert>
            ) : null}

            {invoices.length === 0 ? (
              <EmptyState
                title="No invoices on record"
                description="Fee invoices issued for this student will appear here."
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Invoice</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead className="text-right">Paid</TableHead>
                        <TableHead className="text-right">Outstanding</TableHead>
                        <TableHead>Due date</TableHead>
                        <TableHead>Status</TableHead>
                        {link.is_financial_guardian ? (
                          <TableHead className="text-right">Action</TableHead>
                        ) : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {invoicesPagination.pageItems.map((inv) => {
                        const invBalance = outstanding(inv.total_amount, inv.paid_amount);
                        const canPayOnline =
                          inv.status !== 'VOID' && inv.status !== 'PAID' && invBalance > 0;
                        return (
                          <TableRow key={inv.id}>
                            <TableCell className="font-medium">{inv.invoice_number}</TableCell>
                            <TableCell className="tabular-nums text-right">
                              {formatCurrency(inv.total_amount, inv.currency)}
                            </TableCell>
                            <TableCell className="tabular-nums text-right text-muted-foreground">
                              {formatCurrency(inv.paid_amount, inv.currency)}
                            </TableCell>
                            <TableCell className="tabular-nums text-right font-semibold">
                              {formatCurrency(invBalance, inv.currency)}
                            </TableCell>
                            <TableCell className="tabular-nums text-muted-foreground">
                              {formatDate(inv.due_date)}
                            </TableCell>
                            <TableCell>
                              <StatusBadge
                                label={INVOICE_STATUS_LABEL[inv.status]}
                                tone={INVOICE_STATUS_TONE[inv.status]}
                              />
                            </TableCell>
                            {link.is_financial_guardian ? (
                              <TableCell className="text-right">
                                {canPayOnline ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setPayingInvoice(inv)}
                                  >
                                    <CreditCard className="mr-1.5 h-3.5 w-3.5" />
                                    Pay online
                                  </Button>
                                ) : (
                                  <span className="text-xs text-muted-foreground">Settled</span>
                                )}
                              </TableCell>
                            ) : null}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                <TablePagination
                  page={invoicesPagination.page}
                  pageSize={invoicesPagination.pageSize}
                  totalItems={invoicesPagination.totalItems}
                  onPageChange={invoicesPagination.setPage}
                  onPageSizeChange={invoicesPagination.setPageSize}
                  itemLabel="invoices"
                  className="rounded-lg border border-border px-3"
                />
              </>
            )}
          </CardContent>
        </Card>
      ) : null}

      {payingInvoice && tenant ? (
        <StripeCheckoutDialog
          open={Boolean(payingInvoice)}
          onOpenChange={(open) => {
            if (!open) setPayingInvoice(null);
          }}
          tenantId={tenant.id}
          purpose="INVOICE"
          invoiceId={payingInvoice.id}
          amountCents={Math.round(
            outstanding(payingInvoice.total_amount, payingInvoice.paid_amount) * 100
          )}
          email={profile?.email ?? undefined}
          title={`Pay ${payingInvoice.invoice_number}`}
          description={`Tuition payment for ${fullName} via Link or card.`}
          onSuccess={() => {
            void queryClient.invalidateQueries({ queryKey: ['wallet'] });
            void refetch();
          }}
        />
      ) : null}
    </div>
  );
}
