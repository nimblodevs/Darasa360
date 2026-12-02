import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BookOpen, Building2, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import type { BadgeTone } from '@/components/common/StatusBadge';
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
  createCurriculum,
  deleteCurriculum,
  fetchBranchCurricula,
  fetchCurricula,
  fetchGradeLevels,
  fetchSubjects,
  logAudit,
  updateCurriculum,
} from '@/lib/api';
import { GRADING_TYPE_LABEL } from '@/lib/format';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import type {
  BranchCurriculum,
  Curriculum,
  GradeLevel,
  GradingType,
  Subject,
} from '@/types/types';

const GRADING_TYPES: GradingType[] = ['PERCENTAGE', 'GPA', 'RUBRIC'];

const GRADING_TONE: Record<GradingType, BadgeTone> = {
  PERCENTAGE: 'ink',
  GPA: 'positive',
  RUBRIC: 'caution',
};

interface CurriculumForm {
  name: string;
  code: string;
  grading_type: GradingType;
}

const EMPTY_FORM: CurriculumForm = {
  name: '',
  code: '',
  grading_type: 'PERCENTAGE',
};

export default function CurriculaPage() {
  const { tenant } = useWorkspace();

  const [curricula, setCurricula] = useState<Curriculum[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [branchCurricula, setBranchCurricula] = useState<BranchCurriculum[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Curriculum | null>(null);
  const [form, setForm] = useState<CurriculumForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Curriculum | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextCurricula, nextSubjects, nextGradeLevels, nextBranchCurricula] = await Promise.all([
        fetchCurricula(),
        fetchSubjects(),
        fetchGradeLevels(),
        fetchBranchCurricula(),
      ]);
      setCurricula(nextCurricula);
      setSubjects(nextSubjects);
      setGradeLevels(nextGradeLevels);
      setBranchCurricula(nextBranchCurricula);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load curricula.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const map = new Map<string, { subjects: number; gradeLevels: number; branches: number }>();
    curricula.forEach((curriculum) => {
      map.set(curriculum.id, {
        subjects: subjects.filter((s) => s.curriculum_id === curriculum.id).length,
        gradeLevels: gradeLevels.filter((g) => g.curriculum_id === curriculum.id).length,
        branches: branchCurricula.filter(
          (bc) => bc.curriculum_id === curriculum.id && bc.is_active
        ).length,
      });
    });
    return map;
  }, [curricula, subjects, gradeLevels, branchCurricula]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  }

  function openEdit(curriculum: Curriculum) {
    setEditing(curriculum);
    setForm({
      name: curriculum.name,
      code: curriculum.code,
      grading_type: curriculum.grading_type,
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
    const code = form.code.trim().toUpperCase();
    if (!name) {
      toast.error('Enter a curriculum name.');
      return;
    }
    if (!code) {
      toast.error('Enter a curriculum code.');
      return;
    }
    const duplicate = curricula.some(
      (c) => c.code.toUpperCase() === code && c.id !== editing?.id
    );
    if (duplicate) {
      toast.error(`Code ${code} is already used by another curriculum.`);
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateCurriculum(editing.id, {
          name,
          code,
          grading_type: form.grading_type,
        });
        await logAudit({
          action: 'UPDATE',
          entity_type: 'Curriculum',
          entity_id: editing.id,
          old_values: {
            name: editing.name,
            code: editing.code,
            grading_type: editing.grading_type,
          },
          new_values: { name, code, grading_type: form.grading_type },
        });
        toast.success('Curriculum updated.');
      } else {
        await createCurriculum({
          tenant_id: tenant.id,
          name,
          code,
          grading_type: form.grading_type,
          config: {},
        });
        const next = await fetchCurricula();
        const created = next.find((c) => c.code.toUpperCase() === code);
        if (created) {
          await logAudit({
            action: 'CREATE',
            entity_type: 'Curriculum',
            entity_id: created.id,
            new_values: { name, code, grading_type: form.grading_type },
          });
        }
        toast.success('Curriculum created.');
      }
      setDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save the curriculum.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteCurriculum(deleteTarget.id);
      await logAudit({
        action: 'DELETE',
        entity_type: 'Curriculum',
        entity_id: deleteTarget.id,
        old_values: {
          name: deleteTarget.name,
          code: deleteTarget.code,
          grading_type: deleteTarget.grading_type,
        },
      });
      toast.success('Curriculum deleted.');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete the curriculum.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Curriculum engine"
        title="Curricula"
        description="Define the academic frameworks offered across the group, each with its own grading model, subjects and grade ladder."
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="mr-1 h-4 w-4" />
            New curriculum
          </Button>
        }
      />

      {loading ? <LoadingBlock label="Loading curricula" /> : null}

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

      {!loading && !error && curricula.length === 0 ? (
        <EmptyState
          title="No curricula defined"
          description="Create the first curriculum to start configuring grading scales, subjects and grade levels."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="mr-1 h-4 w-4" />
              New curriculum
            </Button>
          }
        />
      ) : null}

      {!loading && !error && curricula.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {curricula.map((curriculum) => {
            const stat = counts.get(curriculum.id) ?? {
              subjects: 0,
              gradeLevels: 0,
              branches: 0,
            };
            return (
              <Card key={curriculum.id} className="paper-surface flex h-full flex-col">
                <CardContent className="flex h-full flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">
                        {curriculum.code}
                      </p>
                      <h2 className="mt-1 truncate text-base font-semibold text-foreground">
                        {curriculum.name}
                      </h2>
                    </div>
                    <StatusBadge
                      label={GRADING_TYPE_LABEL[curriculum.grading_type] ?? curriculum.grading_type}
                      tone={GRADING_TONE[curriculum.grading_type] ?? 'neutral'}
                    />
                  </div>

                  <div className="ink-divider" />

                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-sm border border-border/70 bg-muted/40 px-2 py-2 text-center">
                      <BookOpen className="mx-auto h-3.5 w-3.5 text-primary" strokeWidth={1.6} />
                      <p className="mt-1 text-base font-semibold leading-none text-foreground">
                        {stat.subjects}
                      </p>
                      <p className="mt-1 text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
                        Subjects
                      </p>
                    </div>
                    <div className="rounded-sm border border-border/70 bg-muted/40 px-2 py-2 text-center">
                      <Layers className="mx-auto h-3.5 w-3.5 text-primary" strokeWidth={1.6} />
                      <p className="mt-1 text-base font-semibold leading-none text-foreground">
                        {stat.gradeLevels}
                      </p>
                      <p className="mt-1 text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
                        Grade levels
                      </p>
                    </div>
                    <div className="rounded-sm border border-border/70 bg-muted/40 px-2 py-2 text-center">
                      <Building2 className="mx-auto h-3.5 w-3.5 text-primary" strokeWidth={1.6} />
                      <p className="mt-1 text-base font-semibold leading-none text-foreground">
                        {stat.branches}
                      </p>
                      <p className="mt-1 text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
                        Branches
                      </p>
                    </div>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                    <Button asChild variant="ghost" size="sm" className="px-2">
                      <Link to={`/curricula/${curriculum.id}`}>
                        Open curriculum
                        <ArrowUpRight className="ml-1 h-4 w-4" />
                      </Link>
                    </Button>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Edit ${curriculum.name}`}
                        onClick={() => openEdit(curriculum)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Delete ${curriculum.name}`}
                        onClick={() => {
                          setDeleteTarget(curriculum);
                          setDeleteError(null);
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : null}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit curriculum' : 'New curriculum'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Update the framework name, code or grading model.'
                : 'Register a curriculum framework for this tenant.'}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <Label htmlFor="curriculum-name">Name</Label>
              <Input
                id="curriculum-name"
                className="px-3"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="e.g. Cambridge IGCSE"
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="curriculum-code">Code</Label>
              <Input
                id="curriculum-code"
                className="px-3 uppercase"
                value={form.code}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))
                }
                placeholder="e.g. IGCSE"
                autoComplete="off"
              />
              <p className="text-xs text-muted-foreground">
                Codes are stored in uppercase and must be unique within the tenant.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="curriculum-grading">Grading type</Label>
              <Select
                value={form.grading_type}
                onValueChange={(value) =>
                  setForm((prev) => ({ ...prev, grading_type: value as GradingType }))
                }
              >
                <SelectTrigger id="curriculum-grading" className="px-3">
                  <SelectValue placeholder="Select a grading type" />
                </SelectTrigger>
                <SelectContent>
                  {GRADING_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {GRADING_TYPE_LABEL[type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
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
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Create curriculum'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {deleteTarget ? (
        <ConfirmationDialog
          title="Delete curriculum"
          description={`“${deleteTarget.name}” and its grading scales, boundaries and subjects will be removed. This cannot be undone.`}
          confirmLabel={deleting ? 'Deleting…' : 'Delete curriculum'}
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