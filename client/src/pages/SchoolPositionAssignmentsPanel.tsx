import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Building2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  createSchoolPositionAssignment,
  fetchClassrooms,
  fetchEnrollments,
  deleteSchoolPositionAssignment,
  fetchSchoolPositionAssignments,
  fetchStudents,
  logAudit,
  updateSchoolPositionAssignment,
} from '@/lib/api';
import {
  getSchoolPosition,
  SCHOOL_POSITIONS,
  validateSchoolPositionAssignment,
  type SchoolPositionCategory,
} from '@/lib/school-positions';
import { ALL_BRANCHES, useWorkspace } from '@/contexts/WorkspaceContext';
import type {
  Classroom,
  Enrollment,
  Profile,
  SchoolPositionAssignment,
  SchoolPositionAssignmentInput,
  SchoolPositionAssigneeType,
  SchoolPositionKey,
  Student,
} from '@/types/types';

type AssignmentStatusFilter = 'active' | 'ended' | 'all';
type CategoryFilter = SchoolPositionCategory | 'all';

interface AssignmentForm {
  position_key: SchoolPositionKey;
  assignee_id: string;
  start_date: string;
  notes: string;
}

interface SchoolPositionAssignmentsPanelProps {
  assigneeType: SchoolPositionAssigneeType;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function fullName(person: Pick<Profile | Student, 'first_name' | 'last_name'>): string {
  return `${person.first_name} ${person.last_name}`.trim();
}

export default function SchoolPositionAssignmentsPanel({
  assigneeType,
}: SchoolPositionAssignmentsPanelProps) {
  const {
    tenant,
    profiles,
    assignments: accessAssignments,
    currentBranchId,
    isAdmin,
    branchName,
  } = useWorkspace();
  const activeType = assigneeType;
  const [positionAssignments, setPositionAssignments] = useState<SchoolPositionAssignment[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<AssignmentStatusFilter>('active');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolPositionAssignment | null>(null);
  const [form, setForm] = useState<AssignmentForm>({
    position_key: 'principal',
    assignee_id: '',
    start_date: today(),
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SchoolPositionAssignment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const tenantId = tenant?.id;

  const loadData = useCallback(async () => {
    if (!tenantId || !isAdmin) {
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [nextAssignments, nextClassrooms, nextStudents, nextEnrollments] =
        await Promise.all([
          fetchSchoolPositionAssignments(tenantId),
          fetchClassrooms(),
          fetchStudents(),
          fetchEnrollments(),
        ]);
      setPositionAssignments(nextAssignments);
      setClassrooms(nextClassrooms.filter((classroom) => classroom.tenant_id === tenantId));
      setStudents(
        nextStudents.filter(
          (student) => student.tenant_id === tenantId && student.status === 'ACTIVE'
        )
      );
      setEnrollments(nextEnrollments.filter((enrollment) => enrollment.tenant_id === tenantId));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load school positions.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, tenantId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const staffProfiles = useMemo(() => {
    const assignedProfileIds = new Set(accessAssignments.map((assignment) => assignment.user_id));
    return profiles.filter(
      (profile) =>
        profile.is_active &&
        (profile.role === 'admin' || assignedProfileIds.has(profile.id))
    );
  }, [accessAssignments, profiles]);

  const availablePositions = useMemo(
    () => SCHOOL_POSITIONS.filter((position) => position.assigneeType === activeType),
    [activeType]
  );
  const currentPosition = getSchoolPosition(form.position_key);

  const filteredAssignments = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return positionAssignments.filter((assignment) => {
      if (assignment.assignee_type !== activeType) return false;
      if (statusFilter === 'active' && !assignment.is_active) return false;
      if (statusFilter === 'ended' && assignment.is_active) return false;
      if (
        currentBranchId !== ALL_BRANCHES &&
        assignment.branch_id !== null &&
        assignment.branch_id !== currentBranchId
      ) {
        return false;
      }

      const position = SCHOOL_POSITIONS.find((item) => item.key === assignment.position_key);
      if (categoryFilter !== 'all' && position?.category !== categoryFilter) return false;

      const profile = assignment.profile_id
        ? profiles.find((item) => item.id === assignment.profile_id)
        : undefined;
      const student = assignment.student_id
        ? students.find((item) => item.id === assignment.student_id)
        : undefined;
      const assigneeName = profile ? fullName(profile) : student ? fullName(student) : '';
      const haystack = [
        position?.label ?? assignment.position_key,
        assigneeName,
        profile?.email,
        student?.admission_number,
        branchName(assignment.branch_id),
      ]
        .join(' ')
        .toLowerCase();
      return !needle || haystack.includes(needle);
    });
  }, [
    activeType,
    branchName,
    categoryFilter,
    currentBranchId,
    positionAssignments,
    profiles,
    query,
    statusFilter,
    students,
  ]);
  const assignmentsPagination = usePagination(filteredAssignments);

  const categories = useMemo(
    () => Array.from(new Set(availablePositions.map((position) => position.category))),
    [availablePositions]
  );

  const studentEnrollmentIds = useMemo(
    () =>
      new Set(
        enrollments
          .filter((enrollment) => enrollment.is_active)
          .map((enrollment) => enrollment.student_id)
      ),
    [enrollments]
  );
  const studentOptions = students.filter(
    (student) => studentEnrollmentIds.has(student.id) || student.id === form.assignee_id
  );
  const selectedStudent = students.find((student) => student.id === form.assignee_id);
  const selectedStudentEnrollment = enrollments
    .filter(
      (enrollment) => enrollment.is_active && enrollment.student_id === form.assignee_id
    )
    .sort((left, right) => right.enrolled_at.localeCompare(left.enrolled_at))[0];
  const selectedClassroom = classrooms.find(
    (classroom) => classroom.id === selectedStudentEnrollment?.classroom_id
  );
  const staffBranchIds = new Set(
    accessAssignments
      .filter((assignment) => assignment.user_id === form.assignee_id)
      .map((assignment) => assignment.branch_id)
      .filter((branchId): branchId is string => branchId !== null)
  );

  function openCreate(type: SchoolPositionAssigneeType = activeType) {
    const firstPosition = SCHOOL_POSITIONS.find((position) => position.assigneeType === type);
    if (!firstPosition) return;
    setEditing(null);
    setForm({
      position_key: firstPosition.key,
      assignee_id: '',
      start_date: today(),
      notes: '',
    });
    setDialogOpen(true);
  }

  function openEdit(assignment: SchoolPositionAssignment) {
    setEditing(assignment);
    setForm({
      position_key: assignment.position_key,
      assignee_id: assignment.profile_id ?? assignment.student_id ?? '',
      start_date: assignment.start_date,
      notes: assignment.notes ?? '',
    });
    setDialogOpen(true);
  }

  function buildPayload(): SchoolPositionAssignmentInput | null {
    if (!tenantId) return null;
    const profileId = activeType === 'STAFF' ? form.assignee_id : null;
    const studentId = activeType === 'STUDENT' ? form.assignee_id : null;
    const branchId =
      currentPosition.scope === 'TENANT'
        ? null
        : activeType === 'STUDENT'
          ? selectedStudent?.branch_id ?? null
          : currentBranchId !== ALL_BRANCHES && staffBranchIds.has(currentBranchId)
            ? currentBranchId
            : staffBranchIds.size === 1
              ? Array.from(staffBranchIds)[0]
              : editing?.branch_id ?? null;

    return {
      tenant_id: tenantId,
      position_key: form.position_key,
      assignee_type: activeType,
      profile_id: profileId,
      student_id: studentId,
      branch_id: branchId,
      classroom_id:
        currentPosition.scope === 'CLASS'
          ? selectedClassroom?.id ?? (activeType === 'STAFF' ? editing?.classroom_id ?? null : null)
          : null,
      academic_year_id: null,
      start_date: form.start_date,
      end_date: editing?.end_date ?? null,
      is_active: editing?.is_active ?? true,
      notes: form.notes.trim() || null,
    };
  }

  async function submitAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = buildPayload();
    if (!payload) {
      toast.error('Select a school before managing positions.');
      return;
    }

    if (activeType === 'STUDENT') {
      const hasCurrentEnrollment = enrollments.some(
        (enrollment) =>
          enrollment.is_active &&
          enrollment.student_id === payload.student_id &&
          (currentPosition.scope !== 'CLASS' ||
            (payload.classroom_id !== null &&
              enrollment.classroom_id === payload.classroom_id))
      );
      if (!hasCurrentEnrollment) {
        toast.error(
          currentPosition.scope === 'CLASS'
            ? 'Choose a student with an active classroom assignment.'
            : 'Choose a student with an active enrollment.'
        );
        return;
      }
    }

    const validationError = validateSchoolPositionAssignment(
      payload,
      positionAssignments,
      editing?.id
    );
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateSchoolPositionAssignment(editing.id, payload);
        await logAudit({
          action: 'UPDATE',
          entity_type: 'SchoolPositionAssignment',
          entity_id: editing.id,
          old_values: {
            position_key: editing.position_key,
            profile_id: editing.profile_id,
            student_id: editing.student_id,
            branch_id: editing.branch_id,
            classroom_id: editing.classroom_id,
            academic_year_id: editing.academic_year_id,
          },
          new_values: payload,
        });
        toast.success('School position assignment updated.');
      } else {
        const created = await createSchoolPositionAssignment(payload);
        await logAudit({
          action: 'CREATE',
          entity_type: 'SchoolPositionAssignment',
          entity_id: created.id,
          new_values: payload,
        });
        toast.success('School position assigned.');
      }
      setDialogOpen(false);
      setEditing(null);
      await loadData();
    } catch (saveError) {
      toast.error(
        saveError instanceof Error ? saveError.message : 'Could not save the position assignment.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteAssignment() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSchoolPositionAssignment(deleteTarget.id);
      await logAudit({
        action: 'DELETE',
        entity_type: 'SchoolPositionAssignment',
        entity_id: deleteTarget.id,
        old_values: {
          position_key: deleteTarget.position_key,
          profile_id: deleteTarget.profile_id,
          student_id: deleteTarget.student_id,
          branch_id: deleteTarget.branch_id,
          classroom_id: deleteTarget.classroom_id,
          is_active: deleteTarget.is_active,
        },
      });
      setDeleteTarget(null);
      await loadData();
      toast.success('Position assignment deleted.');
    } catch (deleteError) {
      toast.error(
        deleteError instanceof Error
          ? deleteError.message
          : 'Could not delete the position assignment.'
      );
    } finally {
      setDeleting(false);
    }
  }

  if (!isAdmin) {
    return (
      <EmptyState
        title="Administrator access required"
        description="Only school administrators can view or change position assignments."
      />
    );
  }

  if (!tenant) {
    return (
      <EmptyState
        title="Select a school"
        description="Choose a school workspace before managing its position assignments."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            {activeType === 'STAFF' ? 'Staff positions' : 'Student leadership'}
          </h2>
          <p className="text-sm text-muted-foreground">
            These assignments describe responsibilities and do not grant application permissions.
          </p>
        </div>
        <div>
          <Button size="sm" onClick={() => openCreate()}>
            <Plus />
            New assignment
          </Button>
        </div>
      </div>

      {loading ? (
        <LoadingBlock label="Loading school position assignments" />
      ) : error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-sm text-destructive">{error}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void loadData()}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
              <Card>
                <CardHeader className="flex flex-col gap-3 pb-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <CardTitle className="text-base">
                      {activeType === 'STAFF' ? 'Staff positions' : 'Student leadership'}
                    </CardTitle>
                    <p className="text-sm text-muted-foreground">
                      {positionAssignments.filter((item) => item.assignee_type === activeType).length}{' '}
                      assignments recorded
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative w-full sm:w-64">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        aria-label="Search position assignments"
                        className="h-9 pl-9"
                        placeholder="Search role or person"
                        value={query}
                        onChange={(event) => {
                          setQuery(event.target.value);
                          assignmentsPagination.setPage(1);
                        }}
                      />
                    </div>
                    <Select
                      value={categoryFilter}
                      onValueChange={(value) => {
                        setCategoryFilter(value as CategoryFilter);
                        assignmentsPagination.setPage(1);
                      }}
                    >
                      <SelectTrigger aria-label="Filter by position category" className="h-9 sm:w-56">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All categories</SelectItem>
                        {categories.map((category) => (
                          <SelectItem key={category} value={category}>
                            {category}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={statusFilter}
                      onValueChange={(value) => {
                        setStatusFilter(value as AssignmentStatusFilter);
                        assignmentsPagination.setPage(1);
                      }}
                    >
                      <SelectTrigger aria-label="Filter by assignment status" className="h-9 sm:w-40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="ended">Ended</SelectItem>
                        <SelectItem value="all">All statuses</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {filteredAssignments.length === 0 ? (
                    <div className="p-5">
                      <EmptyState
                        title={
                          positionAssignments.some((item) => item.assignee_type === activeType)
                            ? 'No assignments match'
                            : activeType === 'STAFF'
                              ? 'No staff positions assigned'
                              : 'No student leaders assigned'
                        }
                        description={
                          activeType === 'STAFF'
                            ? 'Assign a school position to a staff member, such as a Head Teacher, Bursar, or Classroom Teacher.'
                            : 'Assign a leadership position to an actively enrolled student.'
                        }
                        action={
                          <Button size="sm" onClick={() => openCreate(activeType)}>
                            <Plus />
                            New assignment
                          </Button>
                        }
                      />
                    </div>
                  ) : (
                    <>
                      <div className="w-full overflow-x-auto">
                        <table className="w-full min-w-[760px] text-sm">
                          <thead>
                            <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                              <th className="px-5 py-3 font-medium">Position</th>
                              <th className="px-5 py-3 font-medium">Assigned to</th>
                              <th className="px-5 py-3 font-medium">Campus / classroom</th>
                              <th className="px-5 py-3 font-medium">Status</th>
                              <th className="px-5 py-3 text-right font-medium">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {assignmentsPagination.pageItems.map((assignment) => {
                              const position = SCHOOL_POSITIONS.find(
                                (item) => item.key === assignment.position_key
                              );
                              const profile = assignment.profile_id
                                ? profiles.find((item) => item.id === assignment.profile_id)
                                : undefined;
                              const student = assignment.student_id
                                ? students.find((item) => item.id === assignment.student_id)
                                : undefined;
                              const classroom = classrooms.find(
                                (item) => item.id === assignment.classroom_id
                              );
                              return (
                                <tr
                                  key={assignment.id}
                                  className="border-b border-border/60 last:border-0"
                                >
                                  <td className="px-5 py-3">
                                    <p className="font-medium text-foreground">
                                      {position?.label ?? assignment.position_key}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      {position?.category ?? 'Other'}
                                    </p>
                                  </td>
                                  <td className="px-5 py-3">
                                    <p className="font-medium text-foreground">
                                      {profile
                                        ? fullName(profile)
                                        : student
                                          ? fullName(student)
                                          : 'Unknown person'}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      {profile?.email ?? student?.admission_number ?? ''}
                                    </p>
                                  </td>
                                  <td className="px-5 py-3 text-muted-foreground">
                                    <span className="inline-flex items-center gap-1.5">
                                      {classroom ? (
                                        <>
                                          <Building2 className="h-3.5 w-3.5" />
                                          {branchName(assignment.branch_id)} · {classroom.name}
                                        </>
                                      ) : (
                                        branchName(assignment.branch_id)
                                      )}
                                    </span>
                                  </td>
                                  <td className="px-5 py-3">
                                    <StatusBadge
                                      label={assignment.is_active ? 'Active' : 'Ended'}
                                      tone={assignment.is_active ? 'positive' : 'neutral'}
                                    />
                                  </td>
                                  <td className="px-5 py-3">
                                    <div className="flex justify-end gap-1">
                                      {assignment.is_active ? (
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="sm"
                                          aria-label={`Edit ${position?.label ?? assignment.position_key} assignment`}
                                          onClick={() => openEdit(assignment)}
                                        >
                                          <Pencil />
                                          Edit
                                        </Button>
                                      ) : null}
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="text-destructive hover:text-destructive"
                                        aria-label={`Delete ${position?.label ?? assignment.position_key} assignment`}
                                        onClick={() => setDeleteTarget(assignment)}
                                      >
                                        <Trash2 />
                                        Delete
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
                        page={assignmentsPagination.page}
                        pageSize={assignmentsPagination.pageSize}
                        totalItems={assignmentsPagination.totalItems}
                        onPageChange={assignmentsPagination.setPage}
                        onPageSizeChange={assignmentsPagination.setPageSize}
                        itemLabel="assignments"
                      />
                    </>
                  )}
                </CardContent>
              </Card>
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditing(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit position assignment' : 'New position assignment'}</DialogTitle>
            <DialogDescription>
              School positions describe responsibilities. They do not change app access permissions.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void submitAssignment(event)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="position-key">Position</Label>
              <Select
                value={form.position_key}
                onValueChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    position_key: value as SchoolPositionKey,
                  }))
                }
              >
                <SelectTrigger id="position-key">
                  <SelectValue placeholder="Choose a position" />
                </SelectTrigger>
                <SelectContent>
                  {availablePositions.map((position) => (
                    <SelectItem key={position.key} value={position.key}>
                      {position.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="position-assignee">
                {activeType === 'STAFF' ? 'Staff member' : 'Student'}
              </Label>
              <Select
                value={form.assignee_id}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, assignee_id: value }))
                }
              >
                <SelectTrigger id="position-assignee">
                  <SelectValue
                    placeholder={activeType === 'STAFF' ? 'Choose a staff member' : 'Choose a student'}
                  />
                </SelectTrigger>
                <SelectContent>
                  {activeType === 'STAFF'
                    ? staffProfiles.map((profile) => (
                        <SelectItem key={profile.id} value={profile.id}>
                          {fullName(profile)} · {profile.email}
                        </SelectItem>
                      ))
                    : studentOptions.map((student) => (
                        <SelectItem key={student.id} value={student.id}>
                          {fullName(student)} · {student.admission_number}
                        </SelectItem>
                      ))}
                </SelectContent>
              </Select>
              {activeType === 'STUDENT' && studentOptions.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No active students are enrolled.
                </p>
              ) : null}
            </div>

            {activeType === 'STUDENT' && selectedStudent ? (
              <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
                Assignment location: {branchName(selectedStudent.branch_id)}
                {currentPosition.scope === 'CLASS' && selectedClassroom
                  ? ` · ${selectedClassroom.name}`
                  : ''}
              </p>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="position-start-date">Start date</Label>
              <Input
                id="position-start-date"
                type="date"
                value={form.start_date}
                onChange={(event) =>
                  setForm((current) => ({ ...current, start_date: event.target.value }))
                }
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="position-notes">Notes (optional)</Label>
              <Input
                id="position-notes"
                value={form.notes}
                onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                placeholder="Add a short note"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Assign position'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {deleteTarget ? (
        <ConfirmationDialog
          title="Delete this position assignment?"
          description={`"${SCHOOL_POSITIONS.find((item) => item.key === deleteTarget.position_key)?.label ?? deleteTarget.position_key}" and its assignment record will be permanently deleted.`}
          confirmLabel={deleting ? 'Deleting…' : 'Delete assignment'}
          isPending={deleting}
          isDestructive
          onConfirm={() => void confirmDeleteAssignment()}
          onCancel={() => setDeleteTarget(null)}
        />
      ) : null}
    </div>
  );
}
