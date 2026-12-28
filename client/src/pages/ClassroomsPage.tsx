import { DoorOpen, Pencil, Plus, Trash2, Users } from 'lucide-react';
import type { FormEvent } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader, SectionHeading } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FloatingInput } from '@/components/ui/floating-input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ALL_BRANCHES, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  createClassroom,
  deleteClassroom,
  fetchClassrooms,
  fetchEnrollments,
  fetchGradeLevels,
  logAudit,
  updateClassroom,
} from '@/lib/api';
import { formatNumber } from '@/lib/format';
import type { Classroom, Enrollment, GradeLevel } from '@/types/types';

interface ClassroomForm {
  branch_id: string;
  grade_level_id: string;
  name: string;
  capacity: string;
}

const EMPTY_FORM: ClassroomForm = { branch_id: '', grade_level_id: '', name: '', capacity: '30' };

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function utilisationTone(percent: number): string {
  if (percent > 100) return 'bg-destructive';
  return 'bg-primary';
}

export default function ClassroomsPage() {
  const { tenant, scopedBranches, currentBranchId, branchName } = useWorkspace();

  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [branchFilter, setBranchFilter] = useState<string>(currentBranchId);
  const [gradeFilter, setGradeFilter] = useState<string>('all');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Classroom | null>(null);
  const [form, setForm] = useState<ClassroomForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Classroom | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [nextClassrooms, nextGradeLevels, nextEnrollments] = await Promise.all([
        fetchClassrooms(),
        fetchGradeLevels(),
        fetchEnrollments(),
      ]);
      setClassrooms(nextClassrooms);
      setGradeLevels(nextGradeLevels);
      setEnrollments(nextEnrollments);
    } catch (error) {
      setLoadError(errorMessage(error, 'Unable to load classrooms.'));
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

  const gradeLevelById = useMemo(() => {
    const map = new Map<string, GradeLevel>();
    gradeLevels.forEach((level) => map.set(level.id, level));
    return map;
  }, [gradeLevels]);

  const enrolledByClassroom = useMemo(() => {
    const map = new Map<string, number>();
    enrollments.forEach((enrollment) => {
      if (!enrollment.is_active || !enrollment.classroom_id) return;
      map.set(enrollment.classroom_id, (map.get(enrollment.classroom_id) ?? 0) + 1);
    });
    return map;
  }, [enrollments]);

  const scopedClassrooms = useMemo(
    () => classrooms.filter((room) => scopedBranches.some((branch) => branch.id === room.branch_id)),
    [classrooms, scopedBranches]
  );

  const gradeOptions = useMemo(() => {
    const pool =
      branchFilter === ALL_BRANCHES
        ? gradeLevels
        : gradeLevels.filter((level) => level.branch_id === branchFilter);
    return [...pool].sort((a, b) => a.sequence_order - b.sequence_order);
  }, [gradeLevels, branchFilter]);

  const filtered = useMemo(
    () =>
      scopedClassrooms.filter((room) => {
        if (branchFilter !== ALL_BRANCHES && room.branch_id !== branchFilter) return false;
        if (gradeFilter !== 'all' && room.grade_level_id !== gradeFilter) return false;
        return true;
      }),
    [scopedClassrooms, branchFilter, gradeFilter]
  );

  const classroomsPagination = usePagination(filtered);

  const summary = useMemo(() => {
    const seats = filtered.reduce((sum, room) => sum + Number(room.capacity ?? 0), 0);
    const enrolled = filtered.reduce(
      (sum, room) => sum + (enrolledByClassroom.get(room.id) ?? 0),
      0
    );
    return {
      classrooms: filtered.length,
      seats,
      enrolled,
      average: seats > 0 ? Math.round((enrolled / seats) * 100) : 0,
    };
  }, [filtered, enrolledByClassroom]);

  const formGradeOptions = useMemo(
    () => gradeLevels.filter((level) => level.branch_id === form.branch_id),
    [gradeLevels, form.branch_id]
  );

  /* --------------------------------- dialog -------------------------------- */

  const openCreate = () => {
    const defaultBranch =
      branchFilter !== ALL_BRANCHES ? branchFilter : scopedBranches[0]?.id ?? '';
    setEditing(null);
    setForm({ ...EMPTY_FORM, branch_id: defaultBranch });
    setDialogOpen(true);
  };

  const openEdit = (room: Classroom) => {
    setEditing(room);
    setForm({
      branch_id: room.branch_id,
      grade_level_id: room.grade_level_id,
      name: room.name,
      capacity: String(room.capacity),
    });
    setDialogOpen(true);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = form.name.trim();
    const capacity = Number(form.capacity);

    if (!form.branch_id) {
      toast.error('Select the branch this classroom belongs to.');
      return;
    }
    if (!form.grade_level_id) {
      toast.error('Select a grade level for this classroom.');
      return;
    }
    if (!name) {
      toast.error('Enter a name for the classroom.');
      return;
    }
    if (!Number.isFinite(capacity) || capacity < 1) {
      toast.error('Capacity must be a whole number of at least 1.');
      return;
    }
    if (!tenant?.id) {
      toast.error('No tenant is available for this session.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateClassroom(editing.id, {
          branch_id: form.branch_id,
          grade_level_id: form.grade_level_id,
          name,
          capacity: Math.round(capacity),
        });
        await logAudit({
          action: 'UPDATE',
          entity_type: 'Classroom',
          entity_id: editing.id,
          branch_id: form.branch_id,
          old_values: {
            branch_id: editing.branch_id,
            grade_level_id: editing.grade_level_id,
            name: editing.name,
            capacity: editing.capacity,
          },
          new_values: {
            branch_id: form.branch_id,
            grade_level_id: form.grade_level_id,
            name,
            capacity: Math.round(capacity),
          },
        });
        toast.success('Classroom updated.');
      } else {
        await createClassroom({
          tenant_id: tenant.id,
          branch_id: form.branch_id,
          grade_level_id: form.grade_level_id,
          name,
          capacity: Math.round(capacity),
        });
        const refreshed = await fetchClassrooms();
        const created = refreshed.find(
          (room) =>
            room.branch_id === form.branch_id &&
            room.grade_level_id === form.grade_level_id &&
            room.name === name
        );
        await logAudit({
          action: 'CREATE',
          entity_type: 'Classroom',
          entity_id: created?.id ?? name,
          branch_id: form.branch_id,
          new_values: {
            branch_id: form.branch_id,
            grade_level_id: form.grade_level_id,
            name,
            capacity: Math.round(capacity),
          },
        });
        toast.success('Classroom created.');
      }
      setDialogOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      await load();
    } catch (error) {
      toast.error(errorMessage(error, 'Unable to save the classroom.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const enrolled = enrolledByClassroom.get(deleteTarget.id) ?? 0;
    if (enrolled > 0) {
      toast.error(
        `"${deleteTarget.name}" still holds ${enrolled} active enrollment${
          enrolled === 1 ? '' : 's'
        }. Move those students to another classroom first.`
      );
      setDeleteTarget(null);
      return;
    }
    setDeleting(true);
    try {
      await deleteClassroom(deleteTarget.id);
      await logAudit({
        action: 'DELETE',
        entity_type: 'Classroom',
        entity_id: deleteTarget.id,
        branch_id: deleteTarget.branch_id,
        old_values: {
          branch_id: deleteTarget.branch_id,
          grade_level_id: deleteTarget.grade_level_id,
          name: deleteTarget.name,
          capacity: deleteTarget.capacity,
        },
      });
      toast.success('Classroom deleted.');
      setDeleteTarget(null);
      await load();
    } catch (error) {
      toast.error(
        errorMessage(
          error,
          'This classroom is still referenced by enrollments and cannot be deleted.'
        )
      );
    } finally {
      setDeleting(false);
    }
  };

  /* --------------------------------- render -------------------------------- */

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Classrooms"
          title="Classroom management"
          description="Loading classrooms and capacity data."
        />
        <LoadingBlock label="Loading classrooms" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Classrooms"
        title="Classroom management"
        description="Track teaching rooms, seat capacity and live utilisation across the branches in your scope."
        actions={
          <Button size="sm" onClick={openCreate} disabled={scopedBranches.length === 0}>
            <Plus className="h-4 w-4" />
            New classroom
          </Button>
        }
      />

      {loadError ? (
        <div className="flex flex-col gap-3 rounded-sm border border-destructive/30 bg-destructive/10 px-4 py-3 md:flex-row md:items-center md:justify-between">
          <p className="text-sm text-destructive">{loadError}</p>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="paper-surface">
          <CardContent className="flex flex-col gap-2 p-5">
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Classrooms</p>
              <DoorOpen className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.6} />
            </div>
            <p className="text-2xl font-semibold leading-none text-foreground">
              {formatNumber(summary.classrooms)}
            </p>
            <p className="text-xs text-muted-foreground">Rooms in the current filter</p>
          </CardContent>
        </Card>
        <Card className="paper-surface">
          <CardContent className="flex flex-col gap-2 p-5">
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Total seats</p>
              <DoorOpen className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.6} />
            </div>
            <p className="text-2xl font-semibold leading-none text-foreground">
              {formatNumber(summary.seats)}
            </p>
            <p className="text-xs text-muted-foreground">Configured capacity</p>
          </CardContent>
        </Card>
        <Card className="paper-surface">
          <CardContent className="flex flex-col gap-2 p-5">
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Enrolled</p>
              <Users className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.6} />
            </div>
            <p className="text-2xl font-semibold leading-none text-foreground">
              {formatNumber(summary.enrolled)}
            </p>
            <p className="text-xs text-muted-foreground">Active enrollments seated</p>
          </CardContent>
        </Card>
        <Card className="paper-surface">
          <CardContent className="flex flex-col gap-2 p-5">
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                Average utilisation
              </p>
              <span className="text-xs font-medium text-primary">
                {formatNumber(summary.enrolled)} / {formatNumber(summary.seats)}
              </span>
            </div>
            <p className="text-2xl font-semibold leading-none text-foreground">{summary.average}%</p>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-muted">
              <div
                className={`h-full ${utilisationTone(summary.average)}`}
                style={{ width: `${Math.min(100, Math.max(0, summary.average))}%` }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <SectionHeading
            title="Classrooms"
            description="Utilisation compares active enrollments against each room's configured capacity."
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={branchFilter}
                  onValueChange={(value) => {
                    setBranchFilter(value);
                    setGradeFilter('all');
                  }}
                >
                  <SelectTrigger className="h-8 w-[180px] px-3 text-xs">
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
                <Select value={gradeFilter} onValueChange={setGradeFilter}>
                  <SelectTrigger className="h-8 w-[180px] px-3 text-xs">
                    <SelectValue placeholder="All grade levels" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All grade levels</SelectItem>
                    {gradeOptions.map((level) => (
                      <SelectItem key={level.id} value={level.id}>
                        {level.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" onClick={openCreate} disabled={scopedBranches.length === 0}>
                  <Plus className="h-4 w-4" />
                  New classroom
                </Button>
              </div>
            }
          />
        </CardHeader>
        <CardContent className="p-0">
          {scopedClassrooms.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No classrooms yet"
                description="Create a classroom to start seating students and tracking capacity."
                action={
                  <Button size="sm" onClick={openCreate} disabled={scopedBranches.length === 0}>
                    <Plus className="h-4 w-4" />
                    New classroom
                  </Button>
                }
              />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No classrooms match these filters"
                description="Try another branch or grade level to see the rooms in scope."
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setBranchFilter(currentBranchId);
                      setGradeFilter('all');
                    }}
                  >
                    Reset filters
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
                      <th className="whitespace-nowrap px-5 py-3 font-medium">Classroom</th>
                      <th className="whitespace-nowrap px-5 py-3 font-medium">Branch</th>
                      <th className="whitespace-nowrap px-5 py-3 font-medium">Grade level</th>
                      <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Capacity</th>
                      <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Enrolled</th>
                      <th className="whitespace-nowrap px-5 py-3 font-medium">Utilisation</th>
                      <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classroomsPagination.pageItems.map((room) => {
                    const enrolled = enrolledByClassroom.get(room.id) ?? 0;
                    const capacity = Number(room.capacity ?? 0);
                    const percent = capacity > 0 ? Math.round((enrolled / capacity) * 100) : 0;
                    const over = enrolled > capacity;
                    return (
                      <tr key={room.id} className="border-b border-border/60 last:border-0">
                        <td className="whitespace-nowrap px-5 py-3 font-medium text-foreground">
                          <span className="inline-flex items-center gap-2">
                            <DoorOpen className="h-4 w-4 text-primary" strokeWidth={1.6} />
                            {room.name}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                          {branchName(room.branch_id)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                          {gradeLevelById.get(room.grade_level_id)?.name ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right text-muted-foreground">
                          {formatNumber(capacity)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right font-medium text-foreground">
                          {formatNumber(enrolled)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-1.5 w-24 overflow-hidden rounded-sm bg-muted">
                              <div
                                className={`h-full ${utilisationTone(percent)}`}
                                style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
                              />
                            </div>
                            <span className="w-10 text-xs tabular-nums text-muted-foreground">
                              {percent}%
                            </span>
                            {over ? <StatusBadge label="Over capacity" tone="critical" /> : null}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="sm" onClick={() => openEdit(room)}>
                              <Pencil className="h-4 w-4" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(room)}
                            >
                              <Trash2 className="h-4 w-4" />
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
                page={classroomsPagination.page}
                pageSize={classroomsPagination.pageSize}
                totalItems={classroomsPagination.totalItems}
                onPageChange={classroomsPagination.setPage}
                onPageSizeChange={classroomsPagination.setPageSize}
                itemLabel="classrooms"
              />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditing(null);
        }}
      >
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit classroom' : 'New classroom'}</DialogTitle>
            <DialogDescription>
              Classrooms belong to a branch and a grade level, and carry the seat capacity used for
              utilisation reporting.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="room-branch">Branch</Label>
              <Select
                value={form.branch_id}
                onValueChange={(value) =>
                  setForm((prev) => ({ ...prev, branch_id: value, grade_level_id: '' }))
                }
              >
                <SelectTrigger id="room-branch" className="px-3">
                  <SelectValue placeholder="Select a branch" />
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
            <div className="space-y-2">
              <Label htmlFor="room-grade">Grade level</Label>
              <Select
                value={form.grade_level_id}
                onValueChange={(value) => setForm((prev) => ({ ...prev, grade_level_id: value }))}
                disabled={!form.branch_id || formGradeOptions.length === 0}
              >
                <SelectTrigger id="room-grade" className="px-3">
                  <SelectValue
                    placeholder={
                      formGradeOptions.length === 0
                        ? 'No grade levels for this branch'
                        : 'Select a grade level'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {formGradeOptions.map((level) => (
                    <SelectItem key={level.id} value={level.id}>
                      {level.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FloatingInput
                id="room-name"
                label="Name"
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              />
              <FloatingInput
                id="room-capacity"
                label="Capacity"
                type="number"
                min={1}
                step={1}
                value={form.capacity}
                onChange={(event) => setForm((prev) => ({ ...prev, capacity: event.target.value }))}
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDialogOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Create classroom'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {deleteTarget !== null ? (
        <ConfirmationDialog
          title="Delete classroom?"
          description={`"${deleteTarget.name}" will be removed permanently. Classrooms that still hold active enrollments cannot be deleted.`}
          confirmLabel={deleting ? 'Deleting…' : 'Delete'}
          isPending={deleting}
          isDestructive
          onConfirm={() => void confirmDelete()}
          onCancel={() => setDeleteTarget(null)}
        />
      ) : null}
    </div>
  );
}