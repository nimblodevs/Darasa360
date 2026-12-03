import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { FloatingInput } from '@/components/ui/floating-input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  createGradeLevel,
  deleteGradeLevel,
  fetchClassrooms,
  fetchCurricula,
  fetchGradeLevels,
  logAudit,
  updateGradeLevel,
} from '@/lib/api';
import { ALL_BRANCHES, useWorkspace } from '@/contexts/WorkspaceContext';
import type { Classroom, Curriculum, GradeLevel } from '@/types/types';

interface GradeLevelForm {
  branch_id: string;
  curriculum_id: string;
  name: string;
  sequence_order: string;
}

const EMPTY_FORM: GradeLevelForm = {
  branch_id: '',
  curriculum_id: '',
  name: '',
  sequence_order: '1',
};

export default function GradeLevelsPage() {
  const { tenant, scopedBranches, branchName, currentBranchId } = useWorkspace();

  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [curricula, setCurricula] = useState<Curriculum[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [branchFilter, setBranchFilter] = useState<string>(currentBranchId);
  const [curriculumFilter, setCurriculumFilter] = useState<string>('all');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<GradeLevel | null>(null);
  const [form, setForm] = useState<GradeLevelForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<GradeLevel | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextLevels, nextCurricula, nextClassrooms] = await Promise.all([
        fetchGradeLevels(),
        fetchCurricula(),
        fetchClassrooms(),
      ]);
      setGradeLevels(nextLevels);
      setCurricula(nextCurricula);
      setClassrooms(nextClassrooms);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load grade levels.');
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

  const classroomCounts = useMemo(() => {
    const map = new Map<string, number>();
    classrooms.forEach((classroom) => {
      map.set(classroom.grade_level_id, (map.get(classroom.grade_level_id) ?? 0) + 1);
    });
    return map;
  }, [classrooms]);

  const filteredLevels = useMemo(
    () =>
      gradeLevels.filter(
        (level) =>
          (branchFilter === ALL_BRANCHES || level.branch_id === branchFilter) &&
          (curriculumFilter === 'all' || level.curriculum_id === curriculumFilter)
      ),
    [gradeLevels, branchFilter, curriculumFilter]
  );

  const levelsPagination = usePagination(filteredLevels);

  const curriculumName = useCallback(
    (curriculumId: string) =>
      curricula.find((curriculum) => curriculum.id === curriculumId)?.name ?? 'Unknown curriculum',
    [curricula]
  );

  function nextSequence(branchId: string, curriculumId: string): number {
    const existing = gradeLevels.filter(
      (level) => level.branch_id === branchId && level.curriculum_id === curriculumId
    );
    if (existing.length === 0) return 1;
    return Math.max(...existing.map((level) => level.sequence_order)) + 1;
  }

  function openCreate() {
    const branchId =
      branchFilter !== ALL_BRANCHES ? branchFilter : scopedBranches[0]?.id ?? '';
    const curriculumId =
      curriculumFilter !== 'all' ? curriculumFilter : curricula[0]?.id ?? '';
    setEditing(null);
    setForm({
      branch_id: branchId,
      curriculum_id: curriculumId,
      name: '',
      sequence_order: String(nextSequence(branchId, curriculumId)),
    });
    setDialogOpen(true);
  }

  function openEdit(level: GradeLevel) {
    setEditing(level);
    setForm({
      branch_id: level.branch_id,
      curriculum_id: level.curriculum_id,
      name: level.name,
      sequence_order: String(level.sequence_order),
    });
    setDialogOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenant) {
      toast.error('No tenant workspace is available.');
      return;
    }
    const name = form.name.trim();
    if (!form.branch_id) {
      toast.error('Select a branch.');
      return;
    }
    if (!form.curriculum_id) {
      toast.error('Select a curriculum.');
      return;
    }
    if (!name) {
      toast.error('Enter a grade level name.');
      return;
    }
    const sequenceRaw = Number(form.sequence_order.trim());
    if (!Number.isFinite(sequenceRaw)) {
      toast.error('Sequence order must be a number.');
      return;
    }
    const sequenceOrder = Math.trunc(sequenceRaw);

    const duplicate = gradeLevels.some(
      (level) =>
        level.branch_id === form.branch_id &&
        level.curriculum_id === form.curriculum_id &&
        level.name.toLowerCase() === name.toLowerCase() &&
        level.id !== editing?.id
    );
    if (duplicate) {
      toast.error('A grade level with this name already exists for that branch and curriculum.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateGradeLevel(editing.id, {
          branch_id: form.branch_id,
          curriculum_id: form.curriculum_id,
          name,
          sequence_order: sequenceOrder,
        });
        await logAudit({
          action: 'UPDATE',
          entity_type: 'GradeLevel',
          entity_id: editing.id,
          branch_id: form.branch_id,
          old_values: {
            name: editing.name,
            branch_id: editing.branch_id,
            curriculum_id: editing.curriculum_id,
            sequence_order: editing.sequence_order,
          },
          new_values: {
            name,
            branch_id: form.branch_id,
            curriculum_id: form.curriculum_id,
            sequence_order: sequenceOrder,
          },
        });
        toast.success('Grade level updated.');
      } else {
        await createGradeLevel({
          tenant_id: tenant.id,
          branch_id: form.branch_id,
          curriculum_id: form.curriculum_id,
          name,
          sequence_order: sequenceOrder,
        });
        const next = await fetchGradeLevels();
        const created = next.find(
          (level) =>
            level.branch_id === form.branch_id &&
            level.curriculum_id === form.curriculum_id &&
            level.name === name
        );
        if (created) {
          await logAudit({
            action: 'CREATE',
            entity_type: 'GradeLevel',
            entity_id: created.id,
            branch_id: form.branch_id,
            new_values: {
              name,
              branch_id: form.branch_id,
              curriculum_id: form.curriculum_id,
              sequence_order: sequenceOrder,
            },
          });
        }
        toast.success('Grade level created.');
      }
      setDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save the grade level.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    const assigned = classroomCounts.get(deleteTarget.id) ?? 0;
    try {
      await deleteGradeLevel(deleteTarget.id);
      await logAudit({
        action: 'DELETE',
        entity_type: 'GradeLevel',
        entity_id: deleteTarget.id,
        branch_id: deleteTarget.branch_id,
        old_values: {
          name: deleteTarget.name,
          branch_id: deleteTarget.branch_id,
          curriculum_id: deleteTarget.curriculum_id,
          sequence_order: deleteTarget.sequence_order,
        },
      });
      toast.success('Grade level deleted.');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Unable to delete the grade level.';
      setDeleteError(
        assigned > 0
          ? `This grade level still has ${assigned} classroom${
              assigned === 1 ? '' : 's'
            } assigned. Reassign or remove those classrooms before deleting it. (${detail})`
          : detail
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Curriculum engine"
        title="Grade levels"
        description="Sequence the year groups offered per branch and curriculum, and see how many classrooms each one carries."
        actions={
          <Button size="sm" onClick={openCreate} disabled={scopedBranches.length === 0}>
            <Plus className="mr-1 h-4 w-4" />
            New grade level
          </Button>
        }
      />

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-end md:justify-between">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="filter-branch">Branch</Label>
              <Select value={branchFilter} onValueChange={setBranchFilter}>
                <SelectTrigger id="filter-branch" className="px-3 md:w-56">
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
            <div className="space-y-2">
              <Label htmlFor="filter-curriculum">Curriculum</Label>
              <Select value={curriculumFilter} onValueChange={setCurriculumFilter}>
                <SelectTrigger id="filter-curriculum" className="px-3 md:w-56">
                  <SelectValue placeholder="All curricula" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All curricula</SelectItem>
                  {curricula.map((curriculum) => (
                    <SelectItem key={curriculum.id} value={curriculum.id}>
                      {curriculum.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">
            {filteredLevels.length} grade level{filteredLevels.length === 1 ? '' : 's'} ·{' '}
            {filteredLevels.reduce(
              (sum, level) => sum + (classroomCounts.get(level.id) ?? 0),
              0
            )}{' '}
            classrooms
          </p>
        </CardContent>
      </Card>

      {loading ? <LoadingBlock label="Loading grade levels" /> : null}

      {!loading && error ? (
        <Card className="border-destructive/30">
          <CardContent className="flex flex-col items-start gap-3 p-5">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {!loading && !error && scopedBranches.length === 0 ? (
        <EmptyState
          title="No branches in scope"
          description="Your role does not grant access to any branch, so grade levels cannot be managed."
        />
      ) : null}

      {!loading && !error && scopedBranches.length > 0 && filteredLevels.length === 0 ? (
        <EmptyState
          title="No grade levels found"
          description={
            gradeLevels.length === 0
              ? 'Create the first grade level for a branch and curriculum.'
              : 'No grade levels match the selected branch and curriculum filters.'
          }
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="mr-1 h-4 w-4" />
              New grade level
            </Button>
          }
        />
      ) : null}

      {!loading && !error && filteredLevels.length > 0 ? (
        <Card>
          <CardContent className="p-0">
            <div className="w-full max-w-full overflow-x-auto bg-card">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Grade level</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Branch</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Curriculum</th>
                    <th className="whitespace-nowrap px-5 py-3 text-right font-medium">
                      Sequence
                    </th>
                    <th className="whitespace-nowrap px-5 py-3 text-right font-medium">
                      Classrooms
                    </th>
                    <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {levelsPagination.pageItems.map((level) => (
                    <tr key={level.id} className="border-b border-border/60 last:border-0">
                      <td className="whitespace-nowrap px-5 py-3 font-medium text-foreground">
                        {level.name}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                        {branchName(level.branch_id)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3">
                        {curriculumName(level.curriculum_id)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        {level.sequence_order}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        {classroomCounts.get(level.id) ?? 0}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            aria-label={`Edit ${level.name}`}
                            onClick={() => openEdit(level)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            aria-label={`Delete ${level.name}`}
                            onClick={() => {
                              setDeleteTarget(level);
                              setDeleteError(null);
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={levelsPagination.page}
              pageSize={levelsPagination.pageSize}
              totalItems={levelsPagination.totalItems}
              onPageChange={levelsPagination.setPage}
              onPageSizeChange={levelsPagination.setPageSize}
              itemLabel="grade levels"
            />
          </CardContent>
        </Card>
      ) : null}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit grade level' : 'New grade level'}</DialogTitle>
            <DialogDescription>
              Grade levels are scoped to a branch and a curriculum, and ordered by sequence.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <Label htmlFor="grade-level-branch">Branch</Label>
              <Select
                value={form.branch_id}
                onValueChange={(value) =>
                  setForm((prev) => ({
                    ...prev,
                    branch_id: value,
                    sequence_order: String(nextSequence(value, prev.curriculum_id)),
                  }))
                }
              >
                <SelectTrigger id="grade-level-branch" className="px-3">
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
              <Label htmlFor="grade-level-curriculum">Curriculum</Label>
              <Select
                value={form.curriculum_id}
                onValueChange={(value) =>
                  setForm((prev) => ({
                    ...prev,
                    curriculum_id: value,
                    sequence_order: String(nextSequence(prev.branch_id, value)),
                  }))
                }
              >
                <SelectTrigger id="grade-level-curriculum" className="px-3">
                  <SelectValue placeholder="Select a curriculum" />
                </SelectTrigger>
                <SelectContent>
                  {curricula.map((curriculum) => (
                    <SelectItem key={curriculum.id} value={curriculum.id}>
                      {curriculum.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <FloatingInput
              id="grade-level-name"
              label="Name"
              value={form.name}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, name: event.target.value }))
              }
              autoComplete="off"
            />
            <FloatingInput
              id="grade-level-sequence"
              label="Sequence order"
              type="number"
              step="1"
              value={form.sequence_order}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, sequence_order: event.target.value }))
              }
            />
            <DialogFooter className="gap-2">
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => setDialogOpen(false)}
                >
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Create grade level'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {deleteTarget ? (
        <ConfirmationDialog
          title="Delete grade level"
          description={`“${deleteTarget.name}” will be removed from ${branchName(
            deleteTarget.branch_id
          )}. This cannot be undone.`}
          confirmLabel={deleting ? 'Deleting…' : 'Delete grade level'}
          isPending={deleting}
          isDestructive
          onConfirm={() => void handleDelete()}
          onCancel={() => {
            setDeleteTarget(null);
            setDeleteError(null);
          }}
        >
          {deleteError ? (
            <p className="rounded-md border border-error-border bg-error-soft px-3 py-2 text-sm text-error">
              {deleteError}
            </p>
          ) : null}
        </ConfirmationDialog>
      ) : null}
    </div>
  );
}