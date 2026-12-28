import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  ArrowUpRight,
  GraduationCap,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { PendingApprovalGuardNotice } from '@/components/common/PendingApprovalBanner';
import { ExportButton } from '@/components/common/ExportButton';
import type { ExportColumn } from '@/lib/export';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge, STUDENT_STATUS_TONE } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { FloatingInput } from '@/components/ui/floating-input';
import { DatePicker } from '@/components/ui/date-picker';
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
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { createStudent, deleteStudent, fetchStudents, logAudit, updateStudent } from '@/lib/api';
import { formatDate, STUDENT_STATUS_LABEL } from '@/lib/format';
import { getTenantApprovalGate } from '@/lib/school-approvals';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import type { Student, StudentStatus } from '@/types/types';
import SchoolPositionAssignmentsPanel from './SchoolPositionAssignmentsPanel';

const STATUS_OPTIONS: StudentStatus[] = [
  'APPLICANT',
  'ACTIVE',
  'TRANSFERRED',
  'GRADUATED',
  'WITHDRAWN',
];

const GENDER_OPTIONS = ['Female', 'Male', 'Other'];

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const studentFormSchema = z.object({
  branch_id: z.string().min(1, 'Branch is required.'),
  admission_number: z.string().trim().min(1, 'Admission number is required.'),
  first_name: z.string().trim().min(1, 'First name is required.'),
  last_name: z.string().trim().min(1, 'Last name is required.'),
  date_of_birth: z.string().min(1, 'Date of birth is required.'),
  gender: z.string().min(1, 'Gender is required.'),
  status: z.enum(['APPLICANT', 'ACTIVE', 'TRANSFERRED', 'GRADUATED', 'WITHDRAWN']),
  blood_group: z.string(),
});

type StudentFormValues = z.infer<typeof studentFormSchema>;

function blankForm(branchId: string): StudentFormValues {
  return {
    branch_id: branchId,
    admission_number: '',
    first_name: '',
    last_name: '',
    date_of_birth: '',
    gender: '',
    status: 'ACTIVE',
    blood_group: '',
  };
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
      <CardContent className="flex h-full items-start justify-between gap-3 p-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="mt-2 tabular text-2xl font-bold tracking-tight text-foreground">{value}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>
        </div>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" strokeWidth={1.75} />
        </span>
      </CardContent>
    </Card>
  );
}

export default function StudentsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { tenant, currentBranchId, scopedBranches, branchName, isAdmin } = useWorkspace();
  const approvalGate = useMemo(() => getTenantApprovalGate(tenant), [tenant]);
  const studentImportBlocked = !approvalGate.canPerform('IMPORT_REAL_STUDENTS');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StudentStatus>('all');
  const [branchFilter, setBranchFilter] = useState<string>(currentBranchId);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);

  const form = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: blankForm(''),
  });

  const {
    data: students = [],
    isLoading: loading,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: ['students', tenant?.id ?? 'none'],
    queryFn: fetchStudents,
  });

  const error = queryError instanceof Error ? queryError.message : queryError ? 'Unable to load student records.' : null;

  useEffect(() => {
    setBranchFilter(currentBranchId);
  }, [currentBranchId]);

  const scopedStudents = useMemo(
    () => students.filter((s) => inScope(s.branch_id, currentBranchId)),
    [students, currentBranchId]
  );

  const filteredStudents = useMemo(() => {
    const term = search.trim().toLowerCase();
    return scopedStudents.filter((student) => {
      if (branchFilter !== ALL_BRANCHES && student.branch_id !== branchFilter) return false;
      if (statusFilter !== 'all' && student.status !== statusFilter) return false;
      if (!term) return true;
      const haystack =
        `${student.first_name} ${student.last_name} ${student.admission_number}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [scopedStudents, branchFilter, statusFilter, search]);

  const studentsPagination = usePagination(filteredStudents);

  const exportColumns = useMemo<ExportColumn<Student>[]>(
    () => [
      { header: 'Admission number', value: (student) => student.admission_number, width: 18 },
      { header: 'First name', value: (student) => student.first_name, width: 18 },
      { header: 'Last name', value: (student) => student.last_name, width: 18 },
      { header: 'Gender', value: (student) => student.gender, width: 10 },
      { header: 'Date of birth', value: (student) => formatDate(student.date_of_birth), width: 14 },
      { header: 'Branch', value: (student) => branchName(student.branch_id), width: 26 },
      { header: 'Status', value: (student) => STUDENT_STATUS_LABEL[student.status], width: 14 },
      {
        header: 'Blood group',
        value: (student) => String(student.sensitive_data?.blood_group ?? ''),
        width: 12,
      },
      { header: 'Created', value: (student) => formatDate(student.created_at), width: 14 },
    ],
    [branchName]
  );

  const counts = useMemo(
    () => ({
      total: scopedStudents.length,
      active: scopedStudents.filter((s) => s.status === 'ACTIVE').length,
      applicants: scopedStudents.filter((s) => s.status === 'APPLICANT').length,
      graduated: scopedStudents.filter((s) => s.status === 'GRADUATED').length,
    }),
    [scopedStudents]
  );

  const defaultBranchId =
    branchFilter !== ALL_BRANCHES ? branchFilter : scopedBranches[0]?.id ?? '';

  function openCreate() {
    setEditing(null);
    form.reset(blankForm(defaultBranchId));
    setFormOpen(true);
  }

  function openEdit(student: Student) {
    setEditing(student);
    form.reset({
      branch_id: student.branch_id,
      admission_number: student.admission_number,
      first_name: student.first_name,
      last_name: student.last_name,
      date_of_birth: student.date_of_birth,
      gender: student.gender,
      status: student.status,
      blood_group: String(student.sensitive_data?.blood_group ?? ''),
    });
    setFormOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: async (values: StudentFormValues) => {
      if (!tenant) {
        throw new Error('Workspace is not ready yet. Please try again.');
      }
      const sensitiveData = {
        ...(editing?.sensitive_data ?? {}),
        blood_group: values.blood_group.trim(),
      };
      const payload = {
        tenant_id: tenant.id,
        branch_id: values.branch_id,
        admission_number: values.admission_number.trim(),
        first_name: values.first_name.trim(),
        last_name: values.last_name.trim(),
        date_of_birth: values.date_of_birth,
        gender: values.gender,
        status: values.status,
        sensitive_data: sensitiveData,
      };
      if (editing) {
        await updateStudent(editing.id, payload);
        await logAudit({
          action: 'UPDATE',
          entity_type: 'Student',
          entity_id: editing.id,
          branch_id: values.branch_id,
          old_values: {
            admission_number: editing.admission_number,
            first_name: editing.first_name,
            last_name: editing.last_name,
            date_of_birth: editing.date_of_birth,
            gender: editing.gender,
            status: editing.status,
            sensitive_data: editing.sensitive_data,
          },
          new_values: payload,
        });
        return 'updated' as const;
      }
      if (!editing && studentImportBlocked) {
        throw new Error(
          approvalGate.blockReason('IMPORT_REAL_STUDENTS') ??
            'Adding or importing real students is disabled until school verification is approved.'
        );
      }
      const id = crypto.randomUUID();
      await createStudent({ id, ...payload });
      await logAudit({
        action: 'CREATE',
        entity_type: 'Student',
        entity_id: id,
        branch_id: values.branch_id,
        new_values: payload,
      });
      return 'created' as const;
    },
    onSuccess: async (mode) => {
      toast.success(mode === 'updated' ? 'Student record updated.' : 'Student record created.');
      setFormOpen(false);
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: ['students'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard-overview'] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Unable to save the student record.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (target: Student) => {
      await deleteStudent(target.id);
      await logAudit({
        action: 'DELETE',
        entity_type: 'Student',
        entity_id: target.id,
        branch_id: target.branch_id,
        old_values: {
          admission_number: target.admission_number,
          first_name: target.first_name,
          last_name: target.last_name,
          status: target.status,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Student record deleted.');
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['students'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard-overview'] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Unable to delete the student record.');
    },
  });

  const saving = saveMutation.isPending;
  const deleting = deleteMutation.isPending;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Student information system"
        title="Students"
        description={`Admissions, personal records and status for ${branchName(
          currentBranchId === ALL_BRANCHES ? null : currentBranchId
        )}.`}
        actions={
          <>
            <ExportButton
              filename="students"
              sheetName="Students"
              columns={exportColumns}
              rows={filteredStudents}
              disabled={loading}
            />
            <Button size="sm" onClick={openCreate} disabled={studentImportBlocked}>
              <Plus className="h-4 w-4" />
              New student
            </Button>
          </>
        }
      />

      <PendingApprovalGuardNotice action="IMPORT_REAL_STUDENTS" />

      <Tabs defaultValue="students" className="space-y-4">
        <TabsList>
          <TabsTrigger value="students">Students</TabsTrigger>
          {isAdmin ? <TabsTrigger value="leadership">Student leadership</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="students" className="mt-0 space-y-4">
          {loading ? (
            <LoadingBlock label="Loading student records" />
          ) : error ? (
            <Card>
              <CardContent className="flex flex-col items-start gap-3 p-6">
                <p className="text-sm font-medium text-destructive">Could not load students</p>
                <p className="text-sm text-muted-foreground">{error}</p>
                <Button variant="outline" size="sm" onClick={() => void refetch()}>
                  Try again
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <SummaryCard
              label="Students"
              value={String(counts.total)}
              hint="Records in current scope"
              icon={Users}
            />
            <SummaryCard
              label="Active"
              value={String(counts.active)}
              hint="Currently on roll"
              icon={UserCheck}
            />
            <SummaryCard
              label="Applicants"
              value={String(counts.applicants)}
              hint="Awaiting admission"
              icon={UserPlus}
            />
            <SummaryCard
              label="Graduated"
              value={String(counts.graduated)}
              hint="Completed their studies"
              icon={GraduationCap}
            />
          </div>

          <Card>
            <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by name or admission number"
                  className="h-9 px-3 pl-9"
                  aria-label="Search students"
                />
              </div>
              <Select
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value as 'all' | StudentStatus)}
              >
                <SelectTrigger className="h-9 w-full px-3 md:w-44" aria-label="Filter by status">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {STATUS_OPTIONS.map((status) => (
                    <SelectItem key={status} value={status}>
                      {STUDENT_STATUS_LABEL[status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={branchFilter} onValueChange={setBranchFilter}>
                <SelectTrigger className="h-9 w-full px-3 md:w-52" aria-label="Filter by branch">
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
            </CardContent>
          </Card>

          {filteredStudents.length === 0 ? (
            <EmptyState
              title="No students match these filters"
              description="Adjust the search or branch scope, or add a new student record to the register."
              action={
                <Button size="sm" variant="outline" onClick={openCreate} disabled={studentImportBlocked}>
                  <Plus className="h-4 w-4" />
                  New student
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
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Admission no.</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Student</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Gender</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Date of birth</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Branch</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studentsPagination.pageItems.map((student) => (
                        <tr
                          key={student.id}
                          className="cursor-pointer border-b border-border/60 transition-colors last:border-0 hover:bg-muted/50"
                          onClick={() => navigate(`/students/${student.id}`)}
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                            {student.admission_number}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-foreground">
                            {student.first_name} {student.last_name}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                            {student.gender}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                            {formatDate(student.date_of_birth)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                            {branchName(student.branch_id)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <StatusBadge
                              label={STUDENT_STATUS_LABEL[student.status]}
                              tone={STUDENT_STATUS_TONE[student.status]}
                            />
                          </td>
                          <td
                            className="whitespace-nowrap px-4 py-2 text-right"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                aria-label={`Open record for ${student.first_name} ${student.last_name}`}
                                onClick={() => navigate(`/students/${student.id}`)}
                              >
                                <ArrowUpRight className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                aria-label={`Edit ${student.first_name} ${student.last_name}`}
                                onClick={() => openEdit(student)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                aria-label={`Delete ${student.first_name} ${student.last_name}`}
                                onClick={() => setDeleteTarget(student)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  page={studentsPagination.page}
                  pageSize={studentsPagination.pageSize}
                  totalItems={studentsPagination.totalItems}
                  onPageChange={studentsPagination.setPage}
                  onPageSizeChange={studentsPagination.setPageSize}
                  itemLabel="students"
                />
              </CardContent>
            </Card>
          )}
            </>
          )}
        </TabsContent>

        {isAdmin ? (
          <TabsContent value="leadership" className="mt-0">
            <SchoolPositionAssignmentsPanel assigneeType="STUDENT" />
          </TabsContent>
        ) : null}
      </Tabs>

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditing(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit student record' : 'New student'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Update the register entry. Changes are recorded in the audit trail.'
                : 'Add a student to the register. Blood group is stored as sensitive data.'}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit((values) => saveMutation.mutate(values))}
              className="space-y-4"
              noValidate
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <FormField
                  control={form.control}
                  name="branch_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Branch</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="h-9 w-full px-3">
                            <SelectValue placeholder="Select branch" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {scopedBranches.map((branch) => (
                            <SelectItem key={branch.id} value={branch.id}>
                              {branch.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="admission_number"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <FloatingInput label="Admission number" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="first_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <FloatingInput label="First name" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="last_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <FloatingInput label="Last name" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="date_of_birth"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <DatePicker
                          label="Date of birth"
                          value={field.value}
                          onChange={field.onChange}
                          maxDate={new Date().toISOString().slice(0, 10)}
                          compact
                          floatingLabel
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="gender"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Gender</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="h-9 w-full px-3">
                            <SelectValue placeholder="Select gender" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {GENDER_OPTIONS.map((gender) => (
                            <SelectItem key={gender} value={gender}>
                              {gender}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={(value) => field.onChange(value as StudentStatus)}
                      >
                        <FormControl>
                          <SelectTrigger className="h-9 w-full px-3">
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {STATUS_OPTIONS.map((status) => (
                            <SelectItem key={status} value={status}>
                              {STUDENT_STATUS_LABEL[status]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="blood_group"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Blood group</FormLabel>
                      <Select
                        value={field.value || 'unknown'}
                        onValueChange={(value) => field.onChange(value === 'unknown' ? '' : value)}
                      >
                        <FormControl>
                          <SelectTrigger className="h-9 w-full px-3">
                            <SelectValue placeholder="Not recorded" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="unknown">Not recorded</SelectItem>
                          {BLOOD_GROUPS.map((group) => (
                            <SelectItem key={group} value={group}>
                              {group}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFormOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : editing ? 'Save changes' : 'Create student'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {deleteTarget ? (
        <ConfirmationDialog
          title="Delete student record"
          description={`${deleteTarget.first_name} ${deleteTarget.last_name} (${deleteTarget.admission_number}) will be permanently removed from the register. Linked enrollments and invoices must be removed first.`}
          confirmLabel={deleting ? 'Deleting…' : 'Delete student'}
          isPending={deleting}
          isDestructive
          onConfirm={() => deleteMutation.mutate(deleteTarget)}
          onCancel={() => setDeleteTarget(null)}
        />
      ) : null}
    </div>
  );
}