import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardList, Plus, Power, Search, Trash2, UserCheck, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { ExportButton } from '@/components/common/ExportButton';
import type { ExportColumn } from '@/lib/export';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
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
import {
  createEnrollment,
  deleteEnrollment,
  fetchAcademicYears,
  fetchClassrooms,
  fetchEnrollments,
  fetchGradeLevels,
  fetchStudents,
  logAudit,
  updateEnrollment,
} from '@/lib/api';
import { formatDate } from '@/lib/format';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import type {
  AcademicYear,
  Classroom,
  Enrollment,
  GradeLevel,
  Student,
} from '@/types/types';

type StateFilter = 'all' | 'active' | 'inactive';

interface EnrollFormState {
  branch_id: string;
  student_id: string;
  academic_year_id: string;
  grade_level_id: string;
  classroom_id: string;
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

export default function EnrollmentsPage() {
  const { tenant, currentBranchId, scopedBranches, branchName } = useWorkspace();

  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState<string>(currentBranchId);
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [stateFilter, setStateFilter] = useState<StateFilter>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<EnrollFormState>({
    branch_id: '',
    student_id: '',
    academic_year_id: '',
    grade_level_id: '',
    classroom_id: '',
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Enrollment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextEnrollments, nextStudents, nextYears, nextGrades, nextRooms] = await Promise.all([
        fetchEnrollments(),
        fetchStudents(),
        fetchAcademicYears(),
        fetchGradeLevels(),
        fetchClassrooms(),
      ]);
      setEnrollments(nextEnrollments);
      setStudents(nextStudents);
      setAcademicYears(nextYears);
      setGradeLevels(nextGrades);
      setClassrooms(nextRooms);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load enrollment records.');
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

  const studentById = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach((student) => map.set(student.id, student));
    return map;
  }, [students]);

  const scopedEnrollments = useMemo(
    () => enrollments.filter((enrollment) => inScope(enrollment.branch_id, currentBranchId)),
    [enrollments, currentBranchId]
  );

  const branchScoped = useMemo(
    () =>
      scopedEnrollments.filter((enrollment) => {
        if (branchFilter !== ALL_BRANCHES && enrollment.branch_id !== branchFilter) return false;
        if (yearFilter !== 'all' && enrollment.academic_year_id !== yearFilter) return false;
        return true;
      }),
    [scopedEnrollments, branchFilter, yearFilter]
  );

  const filteredEnrollments = useMemo(() => {
    const term = search.trim().toLowerCase();
    return branchScoped.filter((enrollment) => {
      if (stateFilter === 'active' && !enrollment.is_active) return false;
      if (stateFilter === 'inactive' && enrollment.is_active) return false;
      if (!term) return true;
      const student = studentById.get(enrollment.student_id);
      if (!student) return false;
      const haystack =
        `${student.first_name} ${student.last_name} ${student.admission_number}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [branchScoped, stateFilter, search, studentById]);

  const enrollmentsPagination = usePagination(filteredEnrollments);

  const exportColumns = useMemo<ExportColumn<Enrollment>[]>(() => {
    const yearById = new Map(academicYears.map((year) => [year.id, year.name]));
    const gradeById = new Map(gradeLevels.map((level) => [level.id, level.name]));
    const roomById = new Map(classrooms.map((room) => [room.id, room.name]));
    return [
      {
        header: 'Student',
        value: (enrollment) => {
          const student = studentById.get(enrollment.student_id);
          return student ? `${student.first_name} ${student.last_name}` : '';
        },
        width: 26,
      },
      {
        header: 'Admission number',
        value: (enrollment) => studentById.get(enrollment.student_id)?.admission_number ?? '',
        width: 18,
      },
      { header: 'Branch', value: (enrollment) => branchName(enrollment.branch_id), width: 26 },
      {
        header: 'Academic year',
        value: (enrollment) => yearById.get(enrollment.academic_year_id) ?? '',
        width: 16,
      },
      {
        header: 'Grade level',
        value: (enrollment) => gradeById.get(enrollment.grade_level_id) ?? '',
        width: 16,
      },
      {
        header: 'Classroom',
        value: (enrollment) =>
          enrollment.classroom_id ? roomById.get(enrollment.classroom_id) ?? '' : '',
        width: 18,
      },
      {
        header: 'Enrolled on',
        value: (enrollment) => formatDate(enrollment.enrolled_at),
        width: 14,
      },
      {
        header: 'State',
        value: (enrollment) => (enrollment.is_active ? 'Active' : 'Inactive'),
        width: 12,
      },
    ];
  }, [academicYears, gradeLevels, classrooms, studentById, branchName]);

  const counts = useMemo(
    () => ({
      total: branchScoped.length,
      active: branchScoped.filter((enrollment) => enrollment.is_active).length,
      students: new Set(branchScoped.map((enrollment) => enrollment.student_id)).size,
    }),
    [branchScoped]
  );

  const formStudents = useMemo(
    () =>
      students
        .filter((student) => student.branch_id === form.branch_id)
        .sort((a, b) =>
          `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`)
        ),
    [students, form.branch_id]
  );

  const formGradeLevels = useMemo(
    () => gradeLevels.filter((grade) => grade.branch_id === form.branch_id),
    [gradeLevels, form.branch_id]
  );

  const formClassrooms = useMemo(
    () => classrooms.filter((room) => room.grade_level_id === form.grade_level_id),
    [classrooms, form.grade_level_id]
  );

  const existingEnrollment = useMemo(
    () =>
      enrollments.find(
        (enrollment) =>
          enrollment.student_id === form.student_id &&
          enrollment.academic_year_id === form.academic_year_id
      ),
    [enrollments, form.student_id, form.academic_year_id]
  );

  const selectedClassroom = classrooms.find((room) => room.id === form.classroom_id);
  const classroomOccupancy = enrollments.filter(
    (enrollment) => enrollment.classroom_id === form.classroom_id && enrollment.is_active
  ).length;
  const classroomAtCapacity = selectedClassroom
    ? classroomOccupancy >= selectedClassroom.capacity
    : false;

  function openCreate() {
    const branchId = branchFilter !== ALL_BRANCHES ? branchFilter : scopedBranches[0]?.id ?? '';
    setForm({
      branch_id: branchId,
      student_id: '',
      academic_year_id:
        academicYears.find((year) => year.is_current)?.id ?? academicYears[0]?.id ?? '',
      grade_level_id: '',
      classroom_id: '',
    });
    setFormOpen(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenant) {
      toast.error('Workspace is not ready yet. Please try again.');
      return;
    }
    if (!form.branch_id || !form.student_id || !form.academic_year_id || !form.grade_level_id) {
      toast.error('Branch, student, academic year and grade level are required.');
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
      branch_id: form.branch_id,
      student_id: form.student_id,
      academic_year_id: form.academic_year_id,
      grade_level_id: form.grade_level_id,
      classroom_id: form.classroom_id || null,
      enrolled_at: new Date().toISOString(),
      is_active: true,
    };

    setSaving(true);
    try {
      await createEnrollment(payload);
      await logAudit({
        action: 'CREATE',
        entity_type: 'Enrollment',
        entity_id: enrollmentId,
        branch_id: form.branch_id,
        new_values: payload,
      });
      toast.success('Enrollment created.');
      setFormOpen(false);
      await load();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create the enrollment.';
      if (message.toLowerCase().includes('unique')) {
        toast.error('This student already has an enrollment for the selected academic year.');
      } else {
        toast.error(message);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(enrollment: Enrollment) {
    setTogglingId(enrollment.id);
    try {
      await updateEnrollment(enrollment.id, { is_active: !enrollment.is_active });
      await logAudit({
        action: enrollment.is_active ? 'DEACTIVATE' : 'ACTIVATE',
        entity_type: 'Enrollment',
        entity_id: enrollment.id,
        branch_id: enrollment.branch_id,
        old_values: { is_active: enrollment.is_active },
        new_values: { is_active: !enrollment.is_active },
      });
      toast.success(enrollment.is_active ? 'Enrollment deactivated.' : 'Enrollment reactivated.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update the enrollment.');
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteEnrollment(deleteTarget.id);
      await logAudit({
        action: 'DELETE',
        entity_type: 'Enrollment',
        entity_id: deleteTarget.id,
        branch_id: deleteTarget.branch_id,
        old_values: {
          student_id: deleteTarget.student_id,
          academic_year_id: deleteTarget.academic_year_id,
          grade_level_id: deleteTarget.grade_level_id,
          classroom_id: deleteTarget.classroom_id,
          is_active: deleteTarget.is_active,
        },
      });
      toast.success('Enrollment deleted.');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete the enrollment.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Student information system"
        title="Enrollments"
        description={`Academic placements for ${branchName(
          currentBranchId === ALL_BRANCHES ? null : currentBranchId
        )}. One enrollment per student per academic year.`}
        actions={
          <>
            <ExportButton
              filename="enrollments"
              sheetName="Enrollments"
              columns={exportColumns}
              rows={filteredEnrollments}
              disabled={loading}
            />
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              New enrollment
            </Button>
          </>
        }
      />

      {loading ? (
        <LoadingBlock label="Loading enrollments" />
      ) : error ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm font-medium text-destructive">Could not load enrollments</p>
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
              label="Enrollments"
              value={String(counts.total)}
              hint="Records in current scope"
              icon={ClipboardList}
            />
            <SummaryCard
              label="Active"
              value={String(counts.active)}
              hint="Currently attending"
              icon={UserCheck}
            />
            <SummaryCard
              label="Students enrolled"
              value={String(counts.students)}
              hint="Distinct students placed"
              icon={Users}
            />
          </div>

          <Card>
            <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by student name or admission number"
                  className="h-9 px-3 pl-9"
                  aria-label="Search enrollments"
                />
              </div>
              <Select value={branchFilter} onValueChange={setBranchFilter}>
                <SelectTrigger className="h-9 w-full px-3 md:w-48" aria-label="Filter by branch">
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
              <Select value={yearFilter} onValueChange={setYearFilter}>
                <SelectTrigger className="h-9 w-full px-3 md:w-44" aria-label="Filter by year">
                  <SelectValue placeholder="All years" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All years</SelectItem>
                  {academicYears.map((year) => (
                    <SelectItem key={year.id} value={year.id}>
                      {year.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ToggleGroup
                type="single"
                value={stateFilter}
                onValueChange={(value) => {
                  if (value) setStateFilter(value as StateFilter);
                }}
                className="justify-start"
                aria-label="Filter by enrollment state"
              >
                <ToggleGroupItem value="all" className="h-9 px-3 text-xs">
                  All
                </ToggleGroupItem>
                <ToggleGroupItem value="active" className="h-9 px-3 text-xs">
                  Active
                </ToggleGroupItem>
                <ToggleGroupItem value="inactive" className="h-9 px-3 text-xs">
                  Inactive
                </ToggleGroupItem>
              </ToggleGroup>
            </CardContent>
          </Card>

          {filteredEnrollments.length === 0 ? (
            <EmptyState
              title="No enrollments match these filters"
              description="Adjust the branch, year or state filters, or create a new enrollment."
              action={
                <Button size="sm" variant="outline" onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  New enrollment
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
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Student</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Branch</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Academic year</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Grade level</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Classroom</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Enrolled</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">State</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {enrollmentsPagination.pageItems.map((enrollment) => {
                        const student = studentById.get(enrollment.student_id);
                        return (
                          <tr
                            key={enrollment.id}
                            className="border-b border-border/60 last:border-0 hover:bg-muted/40"
                          >
                            <td className="whitespace-nowrap px-4 py-3">
                              <p className="font-medium text-foreground">
                                {student
                                  ? `${student.first_name} ${student.last_name}`
                                  : 'Unknown student'}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {student?.admission_number ?? '—'}
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                              {branchName(enrollment.branch_id)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                              {academicYears.find((year) => year.id === enrollment.academic_year_id)
                                ?.name ?? '—'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                              {gradeLevels.find((grade) => grade.id === enrollment.grade_level_id)
                                ?.name ?? '—'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                              {classrooms.find((room) => room.id === enrollment.classroom_id)?.name ??
                                'Unassigned'}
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
                            <td className="whitespace-nowrap px-4 py-2 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  aria-label={
                                    enrollment.is_active
                                      ? 'Deactivate enrollment'
                                      : 'Reactivate enrollment'
                                  }
                                  disabled={togglingId === enrollment.id}
                                  onClick={() => void handleToggle(enrollment)}
                                >
                                  <Power className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-destructive hover:text-destructive"
                                  aria-label="Delete enrollment"
                                  onClick={() => setDeleteTarget(enrollment)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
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
              </CardContent>
            </Card>
          )}
        </>
      )}

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
        }}
      >
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <DialogHeader>
            <DialogTitle>New enrollment</DialogTitle>
            <DialogDescription>
              Place a student in a grade level for an academic year. A student may hold only one
              enrollment per academic year.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-branch">Branch</Label>
              <Select
                value={form.branch_id}
                onValueChange={(value) =>
                  setForm((prev) => ({
                    ...prev,
                    branch_id: value,
                    student_id: '',
                    grade_level_id: '',
                    classroom_id: '',
                  }))
                }
              >
                <SelectTrigger id="new-branch" className="h-9 w-full px-3">
                  <SelectValue placeholder="Select branch" />
                </SelectTrigger>
                <SelectContent>
                  {scopedBranches.map((branch) => (
                    <SelectItem key={branch.id} value={branch.id}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-student">Student</Label>
              <Select
                value={form.student_id}
                onValueChange={(value) => setForm((prev) => ({ ...prev, student_id: value }))}
                disabled={!form.branch_id}
              >
                <SelectTrigger id="new-student" className="h-9 w-full px-3">
                  <SelectValue placeholder="Select student" />
                </SelectTrigger>
                <SelectContent>
                  {formStudents.map((student) => (
                    <SelectItem key={student.id} value={student.id}>
                      {student.last_name}, {student.first_name} · {student.admission_number}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.branch_id && formStudents.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No students are registered at this branch yet.
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-year">Academic year</Label>
              <Select
                value={form.academic_year_id}
                onValueChange={(value) =>
                  setForm((prev) => ({ ...prev, academic_year_id: value }))
                }
              >
                <SelectTrigger id="new-year" className="h-9 w-full px-3">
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
              <Label htmlFor="new-grade">Grade level</Label>
              <Select
                value={form.grade_level_id}
                onValueChange={(value) =>
                  setForm((prev) => ({ ...prev, grade_level_id: value, classroom_id: '' }))
                }
                disabled={!form.branch_id}
              >
                <SelectTrigger id="new-grade" className="h-9 w-full px-3">
                  <SelectValue placeholder="Select grade level" />
                </SelectTrigger>
                <SelectContent>
                  {formGradeLevels.map((grade) => (
                    <SelectItem key={grade.id} value={grade.id}>
                      {grade.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.branch_id && formGradeLevels.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No grade levels are configured for this branch yet.
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-classroom">Classroom</Label>
              <Select
                value={form.classroom_id || 'none'}
                onValueChange={(value) =>
                  setForm((prev) => ({
                    ...prev,
                    classroom_id: value === 'none' ? '' : value,
                  }))
                }
                disabled={!form.grade_level_id}
              >
                <SelectTrigger id="new-classroom" className="h-9 w-full px-3">
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {formClassrooms.map((room) => (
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
                enrollment for the selected academic year. Only one enrollment per academic year is
                allowed — remove or reactivate the existing record instead.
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
                onClick={() => setFormOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving || Boolean(existingEnrollment)}>
                {saving ? 'Creating…' : 'Create enrollment'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {deleteTarget ? (
        <ConfirmationDialog
          title="Delete enrollment"
          description={`The enrollment for ${
            studentById.get(deleteTarget.student_id)
              ? `${studentById.get(deleteTarget.student_id)?.first_name} ${
                  studentById.get(deleteTarget.student_id)?.last_name
                }`
              : 'this student'
          } will be permanently removed. This action cannot be undone.`}
          confirmLabel={deleting ? 'Deleting…' : 'Delete enrollment'}
          isPending={deleting}
          isDestructive
          onConfirm={() => void handleDelete()}
          onCancel={() => setDeleteTarget(null)}
        />
      ) : null}
    </div>
  );
}