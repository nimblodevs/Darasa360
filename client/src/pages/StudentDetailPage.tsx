import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Pencil, RefreshCw, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge, STUDENT_STATUS_TONE, INVOICE_STATUS_TONE } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FloatingInput } from '@/components/ui/floating-input';
import { DatePicker } from '@/components/ui/date-picker';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  createEnrollment,
  fetchAcademicYears,
  fetchBranches,
  fetchClassrooms,
  fetchEnrollments,
  fetchGradeLevels,
  fetchGuardiansForStudent,
  fetchInvoices,
  fetchStudent,
  logAudit,
  updateStudent,
} from '@/lib/api';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  INVOICE_STATUS_LABEL,
  outstanding,
  RELATIONSHIP_LABEL,
  STUDENT_STATUS_LABEL,
} from '@/lib/format';
import { PAR_ERROR_COPY } from '@/lib/par-errors';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { StudentTransportSection } from '@/components/transport/StudentTransportSection';
import type {
  AcademicYear,
  Branch,
  Classroom,
  Enrollment,
  GradeLevel,
  Invoice,
  Student,
  StudentGuardiansResponse,
  StudentStatus,
} from '@/types/types';

const STATUS_OPTIONS: StudentStatus[] = [
  'APPLICANT',
  'ACTIVE',
  'TRANSFERRED',
  'GRADUATED',
  'WITHDRAWN',
];

const GENDER_OPTIONS = ['Female', 'Male', 'Other'];

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

interface StudentFormState {
  branch_id: string;
  admission_number: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: string;
  status: StudentStatus;
  blood_group: string;
}

interface EnrollFormState {
  academic_year_id: string;
  grade_level_id: string;
  classroom_id: string;
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-sm text-foreground">{value}</p>
    </div>
  );
}

export default function StudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { tenant, branchName, can, canPar, canManageTenantModule, isAdmin, isPlatformAdmin } =
    useWorkspace();

  const [student, setStudent] = useState<Student | null>(null);
  const [guardiansInfo, setGuardiansInfo] = useState<StudentGuardiansResponse | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<StudentFormState>({
    branch_id: '',
    admission_number: '',
    first_name: '',
    last_name: '',
    date_of_birth: '',
    gender: '',
    status: 'ACTIVE',
    blood_group: '',
  });
  const [saving, setSaving] = useState(false);

  const [statusOpen, setStatusOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState<StudentStatus>('ACTIVE');
  const [statusSaving, setStatusSaving] = useState(false);

  const [enrollOpen, setEnrollOpen] = useState(false);
  const [enrollForm, setEnrollForm] = useState<EnrollFormState>({
    academic_year_id: '',
    grade_level_id: '',
    classroom_id: '',
  });
  const [enrollSaving, setEnrollSaving] = useState(false);

  const load = useCallback(async () => {
    if (!id) {
      setLoading(false);
      setError('No student was selected.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [
        nextStudent,
        nextEnrollments,
        nextInvoices,
        nextYears,
        nextGrades,
        nextRooms,
        nextBranches,
        nextGuardians,
      ] = await Promise.all([
        fetchStudent(id),
        fetchEnrollments(),
        fetchInvoices(),
        fetchAcademicYears(),
        fetchGradeLevels(),
        fetchClassrooms(),
        fetchBranches(),
        canPar('PAR_READ_ALL') ? fetchGuardiansForStudent(id).catch(() => null) : Promise.resolve(null),
      ]);
      setStudent(nextStudent);
      setEnrollments(nextEnrollments);
      setInvoices(nextInvoices);
      setAcademicYears(nextYears);
      setGradeLevels(nextGrades);
      setClassrooms(nextRooms);
      setBranches(nextBranches);
      setGuardiansInfo(nextGuardians);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load the student record.');
    } finally {
      setLoading(false);
    }
  }, [id, canPar]);

  useEffect(() => {
    void load();
  }, [load]);

  const studentEnrollments = useMemo(
    () =>
      enrollments
        .filter((enrollment) => enrollment.student_id === student?.id)
        .sort((a, b) => (a.enrolled_at < b.enrolled_at ? 1 : -1)),
    [enrollments, student?.id]
  );

  const studentInvoices = useMemo(
    () => invoices.filter((invoice) => invoice.student_id === student?.id),
    [invoices, student?.id]
  );

  const enrollmentsPagination = usePagination(studentEnrollments);
  const invoicesPagination = usePagination(studentInvoices);

  const currency =
    studentInvoices[0]?.currency ??
    branches.find((branch) => branch.id === student?.branch_id)?.currency ??
    'KES';

  const totals = useMemo(() => {
    const billable = studentInvoices.filter((invoice) => invoice.status !== 'VOID');
    return {
      billed: billable.reduce((sum, invoice) => sum + Number(invoice.total_amount), 0),
      paid: billable.reduce((sum, invoice) => sum + Number(invoice.paid_amount), 0),
      balance: billable.reduce(
        (sum, invoice) => sum + outstanding(invoice.total_amount, invoice.paid_amount),
        0
      ),
    };
  }, [studentInvoices]);

  const branchGradeLevels = useMemo(
    () => gradeLevels.filter((grade) => grade.branch_id === student?.branch_id),
    [gradeLevels, student?.branch_id]
  );

  const enrollClassrooms = useMemo(
    () => classrooms.filter((room) => room.grade_level_id === enrollForm.grade_level_id),
    [classrooms, enrollForm.grade_level_id]
  );

  const existingEnrollment = useMemo(
    () =>
      enrollments.find(
        (enrollment) =>
          enrollment.student_id === student?.id &&
          enrollment.academic_year_id === enrollForm.academic_year_id
      ),
    [enrollments, student?.id, enrollForm.academic_year_id]
  );

  const selectedClassroom = classrooms.find((room) => room.id === enrollForm.classroom_id);
  const classroomOccupancy = enrollments.filter(
    (enrollment) => enrollment.classroom_id === enrollForm.classroom_id && enrollment.is_active
  ).length;
  const classroomAtCapacity = selectedClassroom
    ? classroomOccupancy >= selectedClassroom.capacity
    : false;

  function openEdit() {
    if (!student) return;
    setForm({
      branch_id: student.branch_id,
      admission_number: student.admission_number,
      first_name: student.first_name,
      last_name: student.last_name,
      date_of_birth: student.date_of_birth,
      gender: student.gender,
      status: student.status,
      blood_group: String(student.sensitive_data?.blood_group ?? ''),
    });
    setEditOpen(true);
  }

  function openStatus() {
    if (!student) return;
    setNextStatus(student.status);
    setStatusOpen(true);
  }

  function openEnroll() {
    setEnrollForm({
      academic_year_id: academicYears.find((year) => year.is_current)?.id ?? academicYears[0]?.id ?? '',
      grade_level_id: '',
      classroom_id: '',
    });
    setEnrollOpen(true);
  }

  async function handleEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!student || !tenant) {
      toast.error('Workspace is not ready yet. Please try again.');
      return;
    }
    if (
      !form.branch_id ||
      !form.admission_number.trim() ||
      !form.first_name.trim() ||
      !form.last_name.trim() ||
      !form.date_of_birth ||
      !form.gender
    ) {
      toast.error('Branch, admission number, names, date of birth and gender are required.');
      return;
    }

    const payload = {
      branch_id: form.branch_id,
      admission_number: form.admission_number.trim(),
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      date_of_birth: form.date_of_birth,
      gender: form.gender,
      status: form.status,
      sensitive_data: {
        ...(student.sensitive_data ?? {}),
        blood_group: form.blood_group.trim(),
      },
    };

    setSaving(true);
    try {
      await updateStudent(student.id, payload);
      await logAudit({
        action: 'UPDATE',
        entity_type: 'Student',
        entity_id: student.id,
        branch_id: form.branch_id,
        old_values: {
          admission_number: student.admission_number,
          first_name: student.first_name,
          last_name: student.last_name,
          date_of_birth: student.date_of_birth,
          gender: student.gender,
          status: student.status,
          sensitive_data: student.sensitive_data,
        },
        new_values: payload,
      });
      toast.success('Student record updated.');
      setEditOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update the student record.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange() {
    if (!student) return;
    if (nextStatus === student.status) {
      toast.error('Select a different status to continue.');
      return;
    }
    setStatusSaving(true);
    try {
      await updateStudent(student.id, { status: nextStatus });
      await logAudit({
        action: 'STATUS_CHANGE',
        entity_type: 'Student',
        entity_id: student.id,
        branch_id: student.branch_id,
        old_values: { status: student.status },
        new_values: { status: nextStatus },
      });
      toast.success(`Status changed to ${STUDENT_STATUS_LABEL[nextStatus]}.`);
      setStatusOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to change the student status.');
    } finally {
      setStatusSaving(false);
    }
  }

  async function handleEnroll(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!student || !tenant) {
      toast.error('Workspace is not ready yet. Please try again.');
      return;
    }
    if (!enrollForm.academic_year_id || !enrollForm.grade_level_id) {
      toast.error('Academic year and grade level are required.');
      return;
    }
    if (existingEnrollment) {
      toast.error('This student already has an enrollment for the selected academic year.');
      return;
    }

    const enrollmentId = crypto.randomUUID();
    const payload = {
      id: enrollmentId,
      tenant_id: tenant.id,
      branch_id: student.branch_id,
      student_id: student.id,
      academic_year_id: enrollForm.academic_year_id,
      grade_level_id: enrollForm.grade_level_id,
      classroom_id: enrollForm.classroom_id || null,
      enrolled_at: new Date().toISOString(),
      is_active: true,
    };

    setEnrollSaving(true);
    try {
      await createEnrollment(payload);
      await logAudit({
        action: 'CREATE',
        entity_type: 'Enrollment',
        entity_id: enrollmentId,
        branch_id: student.branch_id,
        new_values: payload,
      });
      toast.success('Student enrolled successfully.');
      setEnrollOpen(false);
      await load();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create the enrollment.';
      if (message.toLowerCase().includes('unique')) {
        toast.error('This student already has an enrollment for the selected academic year.');
      } else {
        toast.error(message);
      }
    } finally {
      setEnrollSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <LoadingBlock label="Loading student record" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <Link
          to="/students"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to students
        </Link>
        <Card>
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm font-medium text-destructive">Could not load this student</p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!student) {
    return (
      <div className="space-y-6">
        <Link
          to="/students"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to students
        </Link>
        <EmptyState
          title="Student not found"
          description="This record may have been removed or falls outside your branch scope."
          action={
            <Button asChild size="sm" variant="outline">
              <Link to="/students">Return to the register</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const fullName = `${student.first_name} ${student.last_name}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-border pb-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0 flex-1">
          <Link
            to="/students"
            className="mb-2 inline-flex items-center gap-1 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Students
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-balance text-xl font-semibold leading-tight text-foreground md:text-2xl">
              {fullName}
            </h1>
            <StatusBadge
              label={STUDENT_STATUS_LABEL[student.status]}
              tone={STUDENT_STATUS_TONE[student.status]}
            />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Admission {student.admission_number} · {branchName(student.branch_id)}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={openEdit}>
            <Pencil className="h-4 w-4" />
            Edit
          </Button>
          <Button variant="outline" size="sm" onClick={openStatus}>
            <RefreshCw className="h-4 w-4" />
            Change status
          </Button>
          <Button size="sm" onClick={openEnroll}>
            <UserPlus className="h-4 w-4" />
            Enroll student
          </Button>
        </div>
      </div>

      <Card className="paper-surface">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Profile</CardTitle>
          <p className="text-sm text-muted-foreground">
            Personal details held on the student register.
          </p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Field label="Date of birth" value={formatDate(student.date_of_birth)} />
          <Field label="Gender" value={student.gender} />
          <Field
            label="Blood group"
            value={String(student.sensitive_data?.blood_group ?? '') || 'Not recorded'}
          />
          <Field label="Record created" value={formatDate(student.created_at)} />
          <Field label="Last updated" value={formatDateTime(student.updated_at)} />
          <Field label="Branch" value={branchName(student.branch_id)} />
        </CardContent>
      </Card>

      {canPar('PAR_READ_ALL') ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
            <div>
              <CardTitle className="text-base">Parents & guardians</CardTitle>
              <p className="text-sm text-muted-foreground">
                Linked fee payers, primary contacts, and guardian portal permissions.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link to={`/admin/students/${student.id}/guardians`}>
                  <Users className="h-4 w-4" />
                  Manage guardians
                </Link>
              </Button>
              {canPar('PAR_LINK') ? (
                <Button asChild size="sm">
                  <Link to={`/admin/students/${student.id}/guardians/link`}>
                    <UserPlus className="h-4 w-4" />
                    Link guardian
                  </Link>
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {guardiansInfo && !guardiansInfo.has_primary_fee_payer ? (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{PAR_ERROR_COPY.PAR_NO_PRIMARY_FEE_PAYER}</AlertDescription>
              </Alert>
            ) : null}

            {!guardiansInfo || guardiansInfo.links.filter((l) => !l.access_revoked_at).length === 0 ? (
              <EmptyState
                title="No active guardians linked"
                description="Link a parent or guardian to manage fee billing and portal access."
                action={
                  canPar('PAR_LINK') ? (
                    <Button asChild size="sm" variant="outline">
                      <Link to={`/admin/students/${student.id}/guardians/link`}>Link guardian</Link>
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {guardiansInfo.links
                  .filter((link) => !link.access_revoked_at)
                  .map((link) => (
                    <div
                      key={link.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-border/80 bg-muted/20 p-3.5"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            to={`/admin/parents/${link.guardian_id}`}
                            className="text-sm font-semibold text-foreground underline-offset-2 hover:text-primary hover:underline"
                          >
                            {link.guardian.first_name} {link.guardian.last_name}
                          </Link>
                          <Badge variant="outline" className="text-[11px]">
                            {RELATIONSHIP_LABEL[link.relationship] ?? link.relationship}
                          </Badge>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {link.guardian.phone} · {link.guardian.email}
                        </p>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {link.is_primary_fee_payer ? (
                            <Badge className="border-blue-500/30 bg-blue-500/15 text-[11px] text-blue-700 dark:text-blue-300">
                              Fee payer
                            </Badge>
                          ) : null}
                          {link.is_primary_communication ? (
                            <Badge className="border-purple-500/30 bg-purple-500/15 text-[11px] text-purple-700 dark:text-purple-300">
                              Primary contact
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {can('transport') && tenant ? (
        <StudentTransportSection
          studentId={student.id}
          studentName={fullName}
          tenantId={tenant.id}
          canManage={canManageTenantModule('transport') || isAdmin || isPlatformAdmin}
        />
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Enrollment history</CardTitle>
          <p className="text-sm text-muted-foreground">
            Academic placements recorded for this student.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          {studentEnrollments.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No enrollments yet"
                description="Place this student in a grade level and classroom for an academic year."
                action={
                  <Button size="sm" variant="outline" onClick={openEnroll}>
                    <UserPlus className="h-4 w-4" />
                    Enroll student
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <div className="w-full max-w-full overflow-x-auto bg-card">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Academic year</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Grade level</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Classroom</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Enrolled</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {enrollmentsPagination.pageItems.map((enrollment) => (
                      <tr
                        key={enrollment.id}
                        className="border-b border-border/60 last:border-0"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                          {academicYears.find((year) => year.id === enrollment.academic_year_id)?.name ??
                            '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                          {gradeLevels.find((grade) => grade.id === enrollment.grade_level_id)?.name ??
                            '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                          {classrooms.find((room) => room.id === enrollment.classroom_id)?.name ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                          {formatDate(enrollment.enrolled_at)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge
                            label={enrollment.is_active ? 'Active' : 'Inactive'}
                            tone={enrollment.is_active ? 'positive' : 'neutral'}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TablePagination
                page={enrollmentsPagination.page}
                pageSize={enrollmentsPagination.pageSize}
                totalItems={enrollmentsPagination.totalItems}
                onPageChange={enrollmentsPagination.setPage}
                onPageSizeChange={enrollmentsPagination.setPageSize}
                itemLabel="enrollments"
              />
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Fee statement</CardTitle>
          <p className="text-sm text-muted-foreground">
            Invoices raised against this student and their settlement position.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-sm border border-border bg-muted/40 px-4 py-3">
              <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Billed</p>
              <p className="mt-1 text-lg font-semibold text-foreground">
                {formatCurrency(totals.billed, currency)}
              </p>
            </div>
            <div className="rounded-sm border border-border bg-muted/40 px-4 py-3">
              <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Paid</p>
              <p className="mt-1 text-lg font-semibold text-foreground">
                {formatCurrency(totals.paid, currency)}
              </p>
            </div>
            <div className="rounded-sm border border-border bg-muted/40 px-4 py-3">
              <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">
                Outstanding
              </p>
              <p className="mt-1 text-lg font-semibold text-destructive">
                {formatCurrency(totals.balance, currency)}
              </p>
            </div>
          </div>

          {studentInvoices.length === 0 ? (
            <EmptyState
              title="No invoices on record"
              description="Fee invoices raised for this student will appear here."
            />
          ) : (
            <>
              <div className="w-full max-w-full overflow-x-auto bg-card">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Invoice</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Total</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Paid</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Balance</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Due date</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoicesPagination.pageItems.map((invoice) => (
                      <tr key={invoice.id} className="border-b border-border/60 last:border-0">
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                          <Link
                            to={`/invoices/${invoice.id}`}
                            className="font-mono hover:text-forest hover:underline underline-offset-4"
                          >
                            {invoice.invoice_number}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-muted-foreground">
                          {formatCurrency(invoice.total_amount, invoice.currency)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-muted-foreground">
                          {formatCurrency(invoice.paid_amount, invoice.currency)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-foreground">
                          {formatCurrency(
                            outstanding(invoice.total_amount, invoice.paid_amount),
                            invoice.currency
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                          {formatDate(invoice.due_date)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge
                            label={INVOICE_STATUS_LABEL[invoice.status]}
                            tone={INVOICE_STATUS_TONE[invoice.status]}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TablePagination
                className="px-0"
                page={invoicesPagination.page}
                pageSize={invoicesPagination.pageSize}
                totalItems={invoicesPagination.totalItems}
                onPageChange={invoicesPagination.setPage}
                onPageSizeChange={invoicesPagination.setPageSize}
                itemLabel="invoices"
              />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit student record</DialogTitle>
            <DialogDescription>
              Update the register entry. Changes are recorded in the audit trail.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEdit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="detail-branch">Branch</Label>
                <Select
                  value={form.branch_id}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, branch_id: value }))}
                >
                  <SelectTrigger id="detail-branch" className="h-9 w-full px-3">
                    <SelectValue placeholder="Select branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((branch) => (
                      <SelectItem key={branch.id} value={branch.id}>
                        {branch.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <FloatingInput
                id="detail-admission"
                label="Admission number"
                value={form.admission_number}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, admission_number: event.target.value }))
                }
              />
              <FloatingInput
                id="detail-first"
                label="First name"
                value={form.first_name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, first_name: event.target.value }))
                }
              />
              <FloatingInput
                id="detail-last"
                label="Last name"
                value={form.last_name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, last_name: event.target.value }))
                }
              />
              <DatePicker
                label="Date of birth"
                value={form.date_of_birth}
                onChange={(value) => setForm((prev) => ({ ...prev, date_of_birth: value }))}
                maxDate={new Date().toISOString().slice(0, 10)}
                compact
                floatingLabel
              />
              <div className="space-y-1.5">
                <Label htmlFor="detail-gender">Gender</Label>
                <Select
                  value={form.gender}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, gender: value }))}
                >
                  <SelectTrigger id="detail-gender" className="h-9 w-full px-3">
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    {GENDER_OPTIONS.map((gender) => (
                      <SelectItem key={gender} value={gender}>
                        {gender}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-status">Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(value) =>
                    setForm((prev) => ({ ...prev, status: value as StudentStatus }))
                  }
                >
                  <SelectTrigger id="detail-status" className="h-9 w-full px-3">
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((status) => (
                      <SelectItem key={status} value={status}>
                        {STUDENT_STATUS_LABEL[status]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-blood">Blood group</Label>
                <Select
                  value={form.blood_group || 'unknown'}
                  onValueChange={(value) =>
                    setForm((prev) => ({
                      ...prev,
                      blood_group: value === 'unknown' ? '' : value,
                    }))
                  }
                >
                  <SelectTrigger id="detail-blood" className="h-9 w-full px-3">
                    <SelectValue placeholder="Not recorded" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unknown">Not recorded</SelectItem>
                    {BLOOD_GROUPS.map((group) => (
                      <SelectItem key={group} value={group}>
                        {group}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={statusOpen} onOpenChange={setStatusOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <DialogHeader>
            <DialogTitle>Change student status</DialogTitle>
            <DialogDescription>
              Current status is {STUDENT_STATUS_LABEL[student.status]}. The change is written to the
              audit trail.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="status-select">New status</Label>
              <Select
                value={nextStatus}
                onValueChange={(value) => setNextStatus(value as StudentStatus)}
              >
                <SelectTrigger id="status-select" className="h-9 w-full px-3">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((status) => (
                    <SelectItem key={status} value={status}>
                      {STUDENT_STATUS_LABEL[status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStatusOpen(false)}
                disabled={statusSaving}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => void handleStatusChange()}
                disabled={statusSaving}
              >
                {statusSaving ? 'Updating…' : 'Update status'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={enrollOpen} onOpenChange={setEnrollOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <DialogHeader>
            <DialogTitle>Enroll student</DialogTitle>
            <DialogDescription>
              Place {fullName} in a grade level for an academic year. A student may hold only one
              enrollment per academic year.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEnroll} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="enroll-year">Academic year</Label>
              <Select
                value={enrollForm.academic_year_id}
                onValueChange={(value) =>
                  setEnrollForm((prev) => ({ ...prev, academic_year_id: value }))
                }
              >
                <SelectTrigger id="enroll-year" className="h-9 w-full px-3">
                  <SelectValue placeholder="Select academic year" />
                </SelectTrigger>
                <SelectContent>
                  {academicYears.map((year) => (
                    <SelectItem key={year.id} value={year.id}>
                      {year.name}
                      {year.is_current ? ' · current' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="enroll-grade">Grade level</Label>
              <Select
                value={enrollForm.grade_level_id}
                onValueChange={(value) =>
                  setEnrollForm((prev) => ({ ...prev, grade_level_id: value, classroom_id: '' }))
                }
              >
                <SelectTrigger id="enroll-grade" className="h-9 w-full px-3">
                  <SelectValue placeholder="Select grade level" />
                </SelectTrigger>
                <SelectContent>
                  {branchGradeLevels.map((grade) => (
                    <SelectItem key={grade.id} value={grade.id}>
                      {grade.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {branchGradeLevels.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No grade levels are configured for this branch yet.
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="enroll-classroom">Classroom</Label>
              <Select
                value={enrollForm.classroom_id || 'none'}
                onValueChange={(value) =>
                  setEnrollForm((prev) => ({
                    ...prev,
                    classroom_id: value === 'none' ? '' : value,
                  }))
                }
                disabled={!enrollForm.grade_level_id}
              >
                <SelectTrigger id="enroll-classroom" className="h-9 w-full px-3">
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {enrollClassrooms.map((room) => (
                    <SelectItem key={room.id} value={room.id}>
                      {room.name} · {room.capacity} seats
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {existingEnrollment ? (
              <div className="rounded-sm border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                This student already has an {existingEnrollment.is_active ? 'active' : 'inactive'}{' '}
                enrollment for the selected academic year. Remove or reactivate that record instead.
              </div>
            ) : null}

            {classroomAtCapacity && selectedClassroom ? (
              <div className="rounded-sm border border-secondary-foreground/25 bg-secondary px-3 py-2 text-sm text-secondary-foreground">
                {selectedClassroom.name} is at or above capacity ({classroomOccupancy} of{' '}
                {selectedClassroom.capacity} seats filled). You can still enroll, but the class will
                be oversubscribed.
              </div>
            ) : null}

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEnrollOpen(false)}
                disabled={enrollSaving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={enrollSaving || Boolean(existingEnrollment)}>
                {enrollSaving ? 'Enrolling…' : 'Enroll student'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}