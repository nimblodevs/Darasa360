import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader, SectionHeading } from '@/components/common/PageHeader';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  createGradeBoundary,
  createGradingScale,
  createSubject,
  deleteGradeBoundary,
  deleteGradingScale,
  deleteSubject,
  fetchBranchCurricula,
  fetchBranches,
  fetchCurricula,
  fetchGradeBoundaries,
  fetchGradeLevels,
  fetchGradingScales,
  fetchSubjects,
  logAudit,
  setBranchCurriculum,
  updateGradeBoundary,
  updateGradingScale,
  updateSubject,
} from '@/lib/api';
import { GRADING_TYPE_LABEL } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import type {
  Branch,
  BranchCurriculum,
  Curriculum,
  GradeBoundary,
  GradeLevel,
  GradingScale,
  Subject,
} from '@/types/types';

const STRIP_TONES = [
  'bg-primary/15 text-primary',
  'bg-accent text-accent-foreground',
  'bg-secondary text-secondary-foreground',
  'bg-muted text-muted-foreground',
  'bg-primary/10 text-primary',
];

interface BoundaryForm {
  symbol: string;
  label: string;
  min_score: string;
  max_score: string;
  gpa_points: string;
  sort_order: string;
}

const EMPTY_BOUNDARY: BoundaryForm = {
  symbol: '',
  label: '',
  min_score: '',
  max_score: '',
  gpa_points: '',
  sort_order: '0',
};

interface SubjectForm {
  code: string;
  name: string;
  is_core: boolean;
}

const EMPTY_SUBJECT: SubjectForm = { code: '', name: '', is_core: true };

function scoreText(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  const numeric = Number(value);
  return Number.isFinite(numeric) ? String(numeric) : '—';
}

function parseScore(raw: string): { value: number | null; valid: boolean } {
  const trimmed = raw.trim();
  if (trimmed === '') return { value: null, valid: true };
  const numeric = Number(trimmed);
  return { value: Number.isFinite(numeric) ? numeric : null, valid: Number.isFinite(numeric) };
}

function metadataSummary(metadata: Record<string, unknown> | null | undefined): string {
  const entries = Object.entries(metadata ?? {});
  if (entries.length === 0) return '—';
  return entries
    .map(([key, value]) => {
      const rendered =
        value !== null && typeof value === 'object' ? JSON.stringify(value) : String(value);
      return `${key}: ${rendered}`;
    })
    .join(' · ');
}

export default function CurriculumDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { tenant } = useWorkspace();

  const [curricula, setCurricula] = useState<Curriculum[]>([]);
  const [scales, setScales] = useState<GradingScale[]>([]);
  const [boundaries, setBoundaries] = useState<GradeBoundary[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchCurricula, setBranchCurricula] = useState<BranchCurriculum[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState('scales');
  const [selectedScaleId, setSelectedScaleId] = useState<string | null>(null);
  const [subjectSearch, setSubjectSearch] = useState('');
  const [subjectTypeFilter, setSubjectTypeFilter] = useState<'ALL' | 'CORE' | 'ELECTIVE'>('ALL');

  const [scaleDialogOpen, setScaleDialogOpen] = useState(false);
  const [scaleName, setScaleName] = useState('');
  const [scaleDefault, setScaleDefault] = useState(false);
  const [scaleSaving, setScaleSaving] = useState(false);
  const [scaleDeleteTarget, setScaleDeleteTarget] = useState<GradingScale | null>(null);
  const [scaleDeleteError, setScaleDeleteError] = useState<string | null>(null);
  const [scaleDeleting, setScaleDeleting] = useState(false);

  const [boundaryDialogOpen, setBoundaryDialogOpen] = useState(false);
  const [editingBoundary, setEditingBoundary] = useState<GradeBoundary | null>(null);
  const [boundaryForm, setBoundaryForm] = useState<BoundaryForm>(EMPTY_BOUNDARY);
  const [boundarySaving, setBoundarySaving] = useState(false);
  const [boundaryDeleteTarget, setBoundaryDeleteTarget] = useState<GradeBoundary | null>(null);
  const [boundaryDeleteError, setBoundaryDeleteError] = useState<string | null>(null);
  const [boundaryDeleting, setBoundaryDeleting] = useState(false);

  const [subjectDialogOpen, setSubjectDialogOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subjectForm, setSubjectForm] = useState<SubjectForm>(EMPTY_SUBJECT);
  const [subjectSaving, setSubjectSaving] = useState(false);
  const [subjectDeleteTarget, setSubjectDeleteTarget] = useState<Subject | null>(null);
  const [subjectDeleteError, setSubjectDeleteError] = useState<string | null>(null);
  const [subjectDeleting, setSubjectDeleting] = useState(false);

  const [togglingBranchId, setTogglingBranchId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextCurricula, nextScales, nextBoundaries, nextSubjects, nextBranches, nextBranchCurricula, nextGradeLevels] =
        await Promise.all([
          fetchCurricula(),
          fetchGradingScales(),
          fetchGradeBoundaries(),
          fetchSubjects(),
          fetchBranches(),
          fetchBranchCurricula(),
          fetchGradeLevels(),
        ]);
      setCurricula(nextCurricula);
      setScales(nextScales);
      setBoundaries(nextBoundaries);
      setSubjects(nextSubjects);
      setBranches(nextBranches);
      setBranchCurricula(nextBranchCurricula);
      setGradeLevels(nextGradeLevels);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load the curriculum.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const curriculum = useMemo(
    () => curricula.find((item) => item.id === id) ?? null,
    [curricula, id]
  );

  const curriculumScales = useMemo(
    () => scales.filter((scale) => scale.curriculum_id === id),
    [scales, id]
  );

  const selectedScale = useMemo(() => {
    if (selectedScaleId) {
      const found = curriculumScales.find((scale) => scale.id === selectedScaleId);
      if (found) return found;
    }
    return curriculumScales.find((scale) => scale.is_default) ?? curriculumScales[0] ?? null;
  }, [curriculumScales, selectedScaleId]);

  const scaleBoundaries = useMemo(
    () =>
      boundaries
        .filter((boundary) => boundary.grading_scale_id === selectedScale?.id)
        .sort((a, b) => {
          if (a.min_score === null) return b.min_score === null ? a.sort_order - b.sort_order : -1;
          if (b.min_score === null) return 1;
          return Number(a.min_score) - Number(b.min_score) || a.sort_order - b.sort_order;
        }),
    [boundaries, selectedScale?.id]
  );

  const curriculumSubjects = useMemo(
    () => subjects.filter((subject) => subject.curriculum_id === id),
    [subjects, id]
  );

  const filteredSubjects = useMemo(() => {
    const query = subjectSearch.trim().toLowerCase();
    return curriculumSubjects.filter((subject) => {
      const matchesQuery =
        !query ||
        subject.code.toLowerCase().includes(query) ||
        subject.name.toLowerCase().includes(query);
      const matchesType =
        subjectTypeFilter === 'ALL' ||
        (subjectTypeFilter === 'CORE' ? subject.is_core : !subject.is_core);
      return matchesQuery && matchesType;
    });
  }, [curriculumSubjects, subjectSearch, subjectTypeFilter]);

  const curriculumGradeLevels = useMemo(
    () => gradeLevels.filter((level) => level.curriculum_id === id),
    [gradeLevels, id]
  );

  const enablement = useMemo(() => {
    const map = new Map<string, BranchCurriculum>();
    branchCurricula
      .filter((row) => row.curriculum_id === id)
      .forEach((row) => map.set(row.branch_id, row));
    return map;
  }, [branchCurricula, id]);

  const boundariesPagination = usePagination(scaleBoundaries);
  const subjectsPagination = usePagination(filteredSubjects);
  const branchesPagination = usePagination(branches);

  const stripSegments = useMemo(() => {
    const ranged = scaleBoundaries.filter(
      (boundary) =>
        boundary.min_score !== null &&
        boundary.max_score !== null &&
        Number(boundary.max_score) > Number(boundary.min_score)
    );
    const total = ranged.reduce(
      (sum, boundary) => sum + (Number(boundary.max_score) - Number(boundary.min_score)),
      0
    );
    return ranged.map((boundary) => ({
      id: boundary.id,
      symbol: boundary.symbol,
      min: Number(boundary.min_score),
      max: Number(boundary.max_score),
      width:
        total > 0
          ? ((Number(boundary.max_score) - Number(boundary.min_score)) / total) * 100
          : 100 / ranged.length,
    }));
  }, [scaleBoundaries]);

  const stripRange = useMemo(() => {
    if (stripSegments.length === 0) return null;
    return {
      min: Math.min(...stripSegments.map((segment) => segment.min)),
      max: Math.max(...stripSegments.map((segment) => segment.max)),
    };
  }, [stripSegments]);

  function openScaleDialog() {
    setScaleName('');
    setScaleDefault(curriculumScales.length === 0);
    setScaleDialogOpen(true);
  }

  async function handleSaveScale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenant || !curriculum) return;
    const name = scaleName.trim();
    if (!name) {
      toast.error('Enter a scale name.');
      return;
    }
    setScaleSaving(true);
    try {
      await createGradingScale({
        tenant_id: tenant.id,
        curriculum_id: curriculum.id,
        name,
        is_default: scaleDefault,
      });
      const next = await fetchGradingScales();
      const created = next
        .filter((scale) => scale.curriculum_id === curriculum.id)
        .find((scale) => scale.name === name);
      if (created) {
        if (scaleDefault) {
          const others = next.filter(
            (scale) =>
              scale.curriculum_id === curriculum.id && scale.id !== created.id && scale.is_default
          );
          for (const other of others) {
            await updateGradingScale(other.id, { is_default: false });
            await logAudit({
              action: 'UPDATE',
              entity_type: 'GradingScale',
              entity_id: other.id,
              old_values: { is_default: true },
              new_values: { is_default: false },
            });
          }
        }
        await logAudit({
          action: 'CREATE',
          entity_type: 'GradingScale',
          entity_id: created.id,
          new_values: {
            name,
            is_default: scaleDefault,
            curriculum_id: curriculum.id,
          },
        });
        setSelectedScaleId(created.id);
      }
      toast.success('Grading scale added.');
      setScaleDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add the grading scale.');
    } finally {
      setScaleSaving(false);
    }
  }

  async function handleSetDefaultScale(scale: GradingScale) {
    if (scale.is_default) return;

    try {
      const currentDefault = curriculumScales.find((item) => item.is_default);
      if (currentDefault) {
        await updateGradingScale(currentDefault.id, { is_default: false });
        await logAudit({
          action: 'UPDATE',
          entity_type: 'GradingScale',
          entity_id: currentDefault.id,
          old_values: { is_default: true },
          new_values: { is_default: false },
        });
      }

      await updateGradingScale(scale.id, { is_default: true });
      await logAudit({
        action: 'UPDATE',
        entity_type: 'GradingScale',
        entity_id: scale.id,
        old_values: { is_default: false },
        new_values: { is_default: true },
      });
      setSelectedScaleId(scale.id);
      toast.success('Default grading scale updated.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update the default grading scale.');
    }
  }

  async function handleDeleteScale() {
    if (!scaleDeleteTarget) return;
    setScaleDeleting(true);
    setScaleDeleteError(null);
    try {
      await deleteGradingScale(scaleDeleteTarget.id);
      await logAudit({
        action: 'DELETE',
        entity_type: 'GradingScale',
        entity_id: scaleDeleteTarget.id,
        old_values: {
          name: scaleDeleteTarget.name,
          curriculum_id: scaleDeleteTarget.curriculum_id,
        },
      });
      if (selectedScaleId === scaleDeleteTarget.id) setSelectedScaleId(null);
      toast.success('Grading scale deleted.');
      setScaleDeleteTarget(null);
      await load();
    } catch (err) {
      setScaleDeleteError(
        err instanceof Error ? err.message : 'Unable to delete the grading scale.'
      );
    } finally {
      setScaleDeleting(false);
    }
  }

  function openBoundaryCreate() {
    if (!selectedScale) {
      toast.error('Select a grading scale first.');
      return;
    }
    setEditingBoundary(null);
    setBoundaryForm({ ...EMPTY_BOUNDARY, sort_order: String(scaleBoundaries.length) });
    setBoundaryDialogOpen(true);
  }

  function openBoundaryEdit(boundary: GradeBoundary) {
    setEditingBoundary(boundary);
    setBoundaryForm({
      symbol: boundary.symbol,
      label: boundary.label,
      min_score: boundary.min_score === null ? '' : String(boundary.min_score),
      max_score: boundary.max_score === null ? '' : String(boundary.max_score),
      gpa_points: boundary.gpa_points === null ? '' : String(boundary.gpa_points),
      sort_order: String(boundary.sort_order),
    });
    setBoundaryDialogOpen(true);
  }

  async function handleSaveBoundary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenant || !selectedScale) return;
    const symbol = boundaryForm.symbol.trim();
    const label = boundaryForm.label.trim();
    if (!symbol) {
      toast.error('Enter a grade symbol.');
      return;
    }
    if (!label) {
      toast.error('Enter a grade label.');
      return;
    }
    const min = parseScore(boundaryForm.min_score);
    const max = parseScore(boundaryForm.max_score);
    const gpa = parseScore(boundaryForm.gpa_points);
    if (!min.valid) {
      toast.error('Minimum score must be a number.');
      return;
    }
    if (!max.valid) {
      toast.error('Maximum score must be a number.');
      return;
    }
    if (!gpa.valid) {
      toast.error('GPA points must be a number.');
      return;
    }
    if (min.value !== null && max.value !== null && min.value > max.value) {
      toast.error('Minimum score cannot be greater than maximum score.');
      return;
    }
    const sortOrderRaw = Number(boundaryForm.sort_order.trim());
    const sortOrder = Number.isFinite(sortOrderRaw) ? Math.trunc(sortOrderRaw) : 0;

    const payload = {
      tenant_id: tenant.id,
      grading_scale_id: selectedScale.id,
      symbol,
      label,
      min_score: min.value,
      max_score: max.value,
      gpa_points: gpa.value,
      sort_order: sortOrder,
    };

    setBoundarySaving(true);
    try {
      if (editingBoundary) {
        await updateGradeBoundary(editingBoundary.id, payload);
        await logAudit({
          action: 'UPDATE',
          entity_type: 'GradeBoundary',
          entity_id: editingBoundary.id,
          old_values: {
            symbol: editingBoundary.symbol,
            label: editingBoundary.label,
            min_score: editingBoundary.min_score,
            max_score: editingBoundary.max_score,
            gpa_points: editingBoundary.gpa_points,
            sort_order: editingBoundary.sort_order,
          },
          new_values: payload,
        });
        toast.success('Grade boundary updated.');
      } else {
        await createGradeBoundary(payload);
        const next = await fetchGradeBoundaries();
        const created = next
          .filter((boundary) => boundary.grading_scale_id === selectedScale.id)
          .find((boundary) => boundary.symbol === symbol && boundary.sort_order === sortOrder);
        if (created) {
          await logAudit({
            action: 'CREATE',
            entity_type: 'GradeBoundary',
            entity_id: created.id,
            new_values: payload,
          });
        }
        toast.success('Grade boundary added.');
      }
      setBoundaryDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save the grade boundary.');
    } finally {
      setBoundarySaving(false);
    }
  }

  async function handleDeleteBoundary() {
    if (!boundaryDeleteTarget) return;
    setBoundaryDeleting(true);
    setBoundaryDeleteError(null);
    try {
      await deleteGradeBoundary(boundaryDeleteTarget.id);
      await logAudit({
        action: 'DELETE',
        entity_type: 'GradeBoundary',
        entity_id: boundaryDeleteTarget.id,
        old_values: {
          symbol: boundaryDeleteTarget.symbol,
          label: boundaryDeleteTarget.label,
          min_score: boundaryDeleteTarget.min_score,
          max_score: boundaryDeleteTarget.max_score,
          gpa_points: boundaryDeleteTarget.gpa_points,
          sort_order: boundaryDeleteTarget.sort_order,
        },
      });
      toast.success('Grade boundary deleted.');
      setBoundaryDeleteTarget(null);
      await load();
    } catch (err) {
      setBoundaryDeleteError(
        err instanceof Error ? err.message : 'Unable to delete the grade boundary.'
      );
    } finally {
      setBoundaryDeleting(false);
    }
  }

  function openSubjectCreate() {
    setEditingSubject(null);
    setSubjectForm(EMPTY_SUBJECT);
    setSubjectDialogOpen(true);
  }

  function openSubjectEdit(subject: Subject) {
    setEditingSubject(subject);
    setSubjectForm({ code: subject.code, name: subject.name, is_core: subject.is_core });
    setSubjectDialogOpen(true);
  }

  async function handleSaveSubject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenant || !curriculum) return;
    const code = subjectForm.code.trim().toUpperCase();
    const name = subjectForm.name.trim();
    if (!code) {
      toast.error('Enter a subject code.');
      return;
    }
    if (!name) {
      toast.error('Enter a subject name.');
      return;
    }
    const duplicate = curriculumSubjects.some(
      (subject) => subject.code.toUpperCase() === code && subject.id !== editingSubject?.id
    );
    if (duplicate) {
      toast.error(`Subject code ${code} already exists in this curriculum.`);
      return;
    }

    setSubjectSaving(true);
    try {
      if (editingSubject) {
        await updateSubject(editingSubject.id, {
          code,
          name,
          is_core: subjectForm.is_core,
        });
        await logAudit({
          action: 'UPDATE',
          entity_type: 'Subject',
          entity_id: editingSubject.id,
          old_values: {
            code: editingSubject.code,
            name: editingSubject.name,
            is_core: editingSubject.is_core,
          },
          new_values: { code, name, is_core: subjectForm.is_core },
        });
        toast.success('Subject updated.');
      } else {
        await createSubject({
          tenant_id: tenant.id,
          curriculum_id: curriculum.id,
          code,
          name,
          is_core: subjectForm.is_core,
          metadata: {},
        });
        const next = await fetchSubjects();
        const created = next
          .filter((subject) => subject.curriculum_id === curriculum.id)
          .find((subject) => subject.code.toUpperCase() === code);
        if (created) {
          await logAudit({
            action: 'CREATE',
            entity_type: 'Subject',
            entity_id: created.id,
            new_values: {
              code,
              name,
              is_core: subjectForm.is_core,
              curriculum_id: curriculum.id,
            },
          });
        }
        toast.success('Subject added.');
      }
      setSubjectDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save the subject.');
    } finally {
      setSubjectSaving(false);
    }
  }

  async function handleDeleteSubject() {
    if (!subjectDeleteTarget) return;
    setSubjectDeleting(true);
    setSubjectDeleteError(null);
    try {
      await deleteSubject(subjectDeleteTarget.id);
      await logAudit({
        action: 'DELETE',
        entity_type: 'Subject',
        entity_id: subjectDeleteTarget.id,
        old_values: {
          code: subjectDeleteTarget.code,
          name: subjectDeleteTarget.name,
          is_core: subjectDeleteTarget.is_core,
        },
      });
      toast.success('Subject deleted.');
      setSubjectDeleteTarget(null);
      await load();
    } catch (err) {
      setSubjectDeleteError(err instanceof Error ? err.message : 'Unable to delete the subject.');
    } finally {
      setSubjectDeleting(false);
    }
  }

  async function handleToggleBranch(branch: Branch, nextActive: boolean) {
    if (!tenant || !curriculum) return;
    setTogglingBranchId(branch.id);
    try {
      await setBranchCurriculum(tenant.id, branch.id, curriculum.id, nextActive);
      const next = await fetchBranchCurricula();
      setBranchCurricula(next);
      const row = next.find(
        (item) => item.branch_id === branch.id && item.curriculum_id === curriculum.id
      );
      if (row) {
        await logAudit({
          action: nextActive ? 'ENABLE' : 'DISABLE',
          entity_type: 'BranchCurriculum',
          entity_id: row.id,
          branch_id: branch.id,
          old_values: { is_active: !nextActive },
          new_values: { is_active: nextActive },
        });
      }
      toast.success(
        nextActive
          ? `${curriculum.name} enabled for ${branch.name}.`
          : `${curriculum.name} disabled for ${branch.name}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update branch enablement.');
    } finally {
      setTogglingBranchId(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Curriculum" description="Loading curriculum configuration." />
        <LoadingBlock label="Loading curriculum" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Curriculum"
          description="The curriculum configuration could not be loaded."
          actions={
            <Button asChild variant="outline" size="sm">
              <Link to="/curricula">
                <ArrowLeft className="mr-1 h-4 w-4" />
                All curricula
              </Link>
            </Button>
          }
        />
        <Card className="border-destructive/30">
          <CardContent className="flex flex-col items-start gap-3 p-5">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!curriculum) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Curriculum"
          description="This curriculum is not available in the current tenant."
          actions={
            <Button asChild variant="outline" size="sm">
              <Link to="/curricula">
                <ArrowLeft className="mr-1 h-4 w-4" />
                All curricula
              </Link>
            </Button>
          }
        />
        <EmptyState
          title="Curriculum not found"
          description="The record may have been deleted, or it belongs to another tenant."
          action={
            <Button asChild size="sm">
              <Link to="/curricula">Back to curricula</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Curriculum engine"
        title={curriculum.name}
        description={`${curriculum.code} · ${
          GRADING_TYPE_LABEL[curriculum.grading_type] ?? curriculum.grading_type
        } grading · ${curriculumSubjects.length} subjects · ${curriculumGradeLevels.length} grade levels`}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/curricula">
              <ArrowLeft className="mr-1 h-4 w-4" />
              All curricula
            </Link>
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-1 gap-1 md:h-9 md:w-auto md:grid-cols-3">
          <TabsTrigger value="scales">Grading scales</TabsTrigger>
          <TabsTrigger value="subjects">Subjects</TabsTrigger>
          <TabsTrigger value="branches">Branch enablement</TabsTrigger>
        </TabsList>

        <TabsContent value="scales" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <SectionHeading
                title="Grading scales"
                description="Each scale holds the grade boundaries used to translate scores into symbols."
                actions={
                  <Button size="sm" onClick={openScaleDialog}>
                    <Plus className="mr-1 h-4 w-4" />
                    Add scale
                  </Button>
                }
              />
            </CardHeader>
            <CardContent>
              {curriculumScales.length === 0 ? (
                <EmptyState
                  title="No grading scales yet"
                  description="Add a scale such as A*–G or a GPA ladder to begin defining boundaries."
                  action={
                    <Button size="sm" onClick={openScaleDialog}>
                      <Plus className="mr-1 h-4 w-4" />
                      Add scale
                    </Button>
                  }
                />
              ) : (
                <div className="flex flex-col gap-2">
                  {curriculumScales.map((scale) => {
                    const isSelected = selectedScale?.id === scale.id;
                    return (
                      <div
                        key={scale.id}
                        className={cn(
                          'flex flex-col gap-2 rounded-sm border px-3 py-2 md:flex-row md:items-center md:justify-between',
                          isSelected
                            ? 'border-primary/40 bg-primary/5'
                            : 'border-border bg-muted/30'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedScaleId(scale.id);
                            boundariesPagination.setPage(1);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span className="truncate text-sm font-medium text-foreground">
                            {scale.name}
                          </span>
                          {scale.is_default ? (
                            <StatusBadge label="Default" tone="positive" />
                          ) : null}
                          {isSelected ? (
                            <span className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                              Viewing
                            </span>
                          ) : null}
                        </button>
                        <div className="flex items-center gap-1">
                          {!scale.is_default ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8"
                              onClick={() => void handleSetDefaultScale(scale)}
                            >
                              Set default
                            </Button>
                          ) : null}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8"
                            onClick={() => {
                              setSelectedScaleId(scale.id);
                              boundariesPagination.setPage(1);
                            }}
                          >
                            View boundaries
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            aria-label={`Delete ${scale.name}`}
                            onClick={() => {
                              setScaleDeleteTarget(scale);
                              setScaleDeleteError(null);
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <SectionHeading
                title={
                  selectedScale ? `Grade boundaries · ${selectedScale.name}` : 'Grade boundaries'
                }
                description="Boundaries are ordered by sort order; the ladder shows each band's share of the score range."
                actions={
                  <Button size="sm" onClick={openBoundaryCreate} disabled={!selectedScale}>
                    <Plus className="mr-1 h-4 w-4" />
                    Add boundary
                  </Button>
                }
              />
            </CardHeader>
            <CardContent className="space-y-4">
              {!selectedScale ? (
                <p className="rounded-sm border border-dashed border-border bg-muted/40 px-3 py-6 text-center text-sm text-muted-foreground">
                  Select a grading scale to review its boundaries.
                </p>
              ) : (
                <>
                  {stripSegments.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex h-11 w-full overflow-hidden rounded-sm border border-border">
                        {stripSegments.map((segment, index) => (
                          <div
                            key={segment.id}
                            className={cn(
                              'flex min-w-0 items-center justify-center border-r border-border/60 last:border-r-0',
                              STRIP_TONES[index % STRIP_TONES.length]
                            )}
                            style={{ width: `${segment.width}%` }}
                            title={`${segment.symbol} · ${segment.min}–${segment.max}`}
                          >
                            <span className="truncate px-1 text-xs font-semibold tracking-wide">
                              {segment.symbol}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>{stripRange ? stripRange.min : '—'}</span>
                        <span className="uppercase tracking-[0.18em]">Score ladder</span>
                        <span>{stripRange ? stripRange.max : '—'}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="rounded-sm border border-dashed border-border bg-muted/40 px-3 py-4 text-center text-sm text-muted-foreground">
                      Add boundaries with a minimum and maximum score to render the ladder.
                    </p>
                  )}

                  <div className="w-full max-w-full overflow-x-auto bg-card">
                    <table className="w-full min-w-max text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Symbol</th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Label</th>
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                            Min score
                          </th>
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                            Max score
                          </th>
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                            GPA points
                          </th>
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                            Sort order
                          </th>
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {boundariesPagination.pageItems.map((boundary) => (
                          <tr
                            key={boundary.id}
                            className="border-b border-border/60 last:border-0"
                          >
                            <td className="whitespace-nowrap px-4 py-3 font-semibold text-foreground">
                              {boundary.symbol}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">{boundary.label}</td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              {scoreText(boundary.min_score)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              {scoreText(boundary.max_score)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              {scoreText(boundary.gpa_points)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              {boundary.sort_order}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  aria-label={`Edit ${boundary.symbol}`}
                                  onClick={() => openBoundaryEdit(boundary)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  aria-label={`Delete ${boundary.symbol}`}
                                  onClick={() => {
                                    setBoundaryDeleteTarget(boundary);
                                    setBoundaryDeleteError(null);
                                  }}
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {scaleBoundaries.length === 0 ? (
                          <tr>
                            <td
                              colSpan={7}
                              className="px-4 py-10 text-center text-sm text-muted-foreground"
                            >
                              No boundaries defined for this scale yet.
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                  <TablePagination
                    page={boundariesPagination.page}
                    pageSize={boundariesPagination.pageSize}
                    totalItems={boundariesPagination.totalItems}
                    onPageChange={boundariesPagination.setPage}
                    onPageSizeChange={boundariesPagination.setPageSize}
                    itemLabel="boundaries"
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="subjects" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <SectionHeading
                title="Subjects"
                description="Core subjects are compulsory; elective subjects are chosen by students."
                actions={
                  <Button size="sm" onClick={openSubjectCreate}>
                    <Plus className="mr-1 h-4 w-4" />
                    Add subject
                  </Button>
                }
              />
            </CardHeader>
            <CardContent className="p-0">
              {curriculumSubjects.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    title="No subjects yet"
                    description="Add the subjects taught under this curriculum."
                    action={
                      <Button size="sm" onClick={openSubjectCreate}>
                        <Plus className="mr-1 h-4 w-4" />
                        Add subject
                      </Button>
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <Input
                      type="search"
                      aria-label="Search subjects"
                      placeholder="Search code or name"
                      value={subjectSearch}
                      onChange={(event) => {
                        setSubjectSearch(event.target.value);
                        subjectsPagination.setPage(1);
                      }}
                      className="sm:max-w-xs"
                    />
                    <div className="flex gap-2" role="group" aria-label="Filter subjects by type">
                      {(['ALL', 'CORE', 'ELECTIVE'] as const).map((filter) => {
                        const label =
                          filter === 'ALL' ? 'All' : filter === 'CORE' ? 'Core' : 'Elective';
                        return (
                          <Button
                            key={filter}
                            type="button"
                            size="sm"
                            variant={subjectTypeFilter === filter ? 'default' : 'outline'}
                            aria-pressed={subjectTypeFilter === filter}
                            onClick={() => {
                              setSubjectTypeFilter(filter);
                              subjectsPagination.setPage(1);
                            }}
                          >
                            {label}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="w-full max-w-full overflow-x-auto bg-card">
                    <table className="w-full min-w-max text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                          <th className="whitespace-nowrap px-5 py-3 font-medium">Code</th>
                          <th className="whitespace-nowrap px-5 py-3 font-medium">Name</th>
                          <th className="whitespace-nowrap px-5 py-3 font-medium">Type</th>
                          <th className="whitespace-nowrap px-5 py-3 font-medium">Metadata</th>
                          <th className="whitespace-nowrap px-5 py-3 text-right font-medium">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {subjectsPagination.pageItems.map((subject) => (
                          <tr key={subject.id} className="border-b border-border/60 last:border-0">
                            <td className="whitespace-nowrap px-5 py-3 font-medium text-foreground">
                              {subject.code}
                            </td>
                            <td className="whitespace-nowrap px-5 py-3">{subject.name}</td>
                            <td className="whitespace-nowrap px-5 py-3">
                              <StatusBadge
                                label={subject.is_core ? 'Core' : 'Elective'}
                                tone={subject.is_core ? 'ink' : 'neutral'}
                              />
                            </td>
                            <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                              <span className="inline-block max-w-[18rem] truncate align-middle">
                                {metadataSummary(subject.metadata)}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-5 py-3">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  aria-label={`Edit ${subject.name}`}
                                  onClick={() => openSubjectEdit(subject)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  aria-label={`Delete ${subject.name}`}
                                  onClick={() => {
                                    setSubjectDeleteTarget(subject);
                                    setSubjectDeleteError(null);
                                  }}
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {subjectsPagination.pageItems.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="px-5 py-8 text-center text-sm text-muted-foreground"
                            >
                              No subjects match these filters.
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                  <TablePagination
                    page={subjectsPagination.page}
                    pageSize={subjectsPagination.pageSize}
                    totalItems={subjectsPagination.totalItems}
                    onPageChange={subjectsPagination.setPage}
                    onPageSizeChange={subjectsPagination.setPageSize}
                    itemLabel="subjects"
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="branches" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <SectionHeading
                title="Branch enablement"
                description="Toggle which branches offer this curriculum. Disabled branches keep their historical records."
              />
            </CardHeader>
            <CardContent className="p-0">
              {branches.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    title="No branches configured"
                    description="Create a branch before enabling curricula."
                  />
                </div>
              ) : (
                <>
                  <div className="w-full max-w-full overflow-x-auto bg-card">
                    <table className="w-full min-w-max text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                          <th className="whitespace-nowrap px-5 py-3 font-medium">Branch</th>
                          <th className="whitespace-nowrap px-5 py-3 font-medium">Code</th>
                          <th className="whitespace-nowrap px-5 py-3 font-medium">State</th>
                          <th className="whitespace-nowrap px-5 py-3 font-medium">Enabled</th>
                        </tr>
                      </thead>
                      <tbody>
                        {branchesPagination.pageItems.map((branch) => {
                          const row = enablement.get(branch.id);
                          const active = row?.is_active ?? false;
                          const saving = togglingBranchId === branch.id;
                          return (
                            <tr key={branch.id} className="border-b border-border/60 last:border-0">
                              <td className="whitespace-nowrap px-5 py-3 font-medium text-foreground">
                                {branch.name}
                              </td>
                              <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                                {branch.code}
                              </td>
                              <td className="whitespace-nowrap px-5 py-3">
                                <StatusBadge
                                  label={active ? 'Enabled' : 'Not enabled'}
                                  tone={active ? 'positive' : 'neutral'}
                                />
                              </td>
                              <td className="whitespace-nowrap px-5 py-3">
                                <div className="flex items-center gap-2">
                                  <Switch
                                    checked={active}
                                    disabled={saving}
                                    onCheckedChange={(checked) =>
                                      void handleToggleBranch(branch, checked)
                                    }
                                    aria-label={`Enable ${curriculum.name} for ${branch.name}`}
                                  />
                                  <span className="text-xs text-muted-foreground">
                                    {saving ? 'Saving…' : active ? 'Active' : 'Inactive'}
                                  </span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <TablePagination
                    page={branchesPagination.page}
                    pageSize={branchesPagination.pageSize}
                    totalItems={branchesPagination.totalItems}
                    onPageChange={branchesPagination.setPage}
                    onPageSizeChange={branchesPagination.setPageSize}
                    itemLabel="branches"
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={scaleDialogOpen} onOpenChange={setScaleDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add grading scale</DialogTitle>
            <DialogDescription>
              Scales group the grade boundaries used to convert scores into symbols.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleSaveScale}>
            <FloatingInput
              id="scale-name"
              label="Name"
              value={scaleName}
              onChange={(event) => setScaleName(event.target.value)}
              autoComplete="off"
            />
            <div className="flex items-center justify-between gap-3 rounded-sm border border-border bg-muted/40 px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Default scale</p>
                <p className="text-xs text-muted-foreground">
                  Applied when no scale is chosen explicitly.
                </p>
              </div>
              <Switch checked={scaleDefault} onCheckedChange={setScaleDefault} />
            </div>
            <DialogFooter className="gap-2">
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={scaleSaving}
                  onClick={() => setScaleDialogOpen(false)}
                >
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" size="sm" disabled={scaleSaving}>
                {scaleSaving ? 'Saving…' : 'Add scale'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={boundaryDialogOpen} onOpenChange={setBoundaryDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingBoundary ? 'Edit grade boundary' : 'Add grade boundary'}</DialogTitle>
            <DialogDescription>
              {selectedScale
                ? `Boundary for ${selectedScale.name}. Minimum score must not exceed the maximum.`
                : 'Define a grade band for the selected scale.'}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleSaveBoundary}>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <FloatingInput
                id="boundary-symbol"
                label="Symbol"
                value={boundaryForm.symbol}
                onChange={(event) =>
                  setBoundaryForm((prev) => ({ ...prev, symbol: event.target.value }))
                }
                autoComplete="off"
              />
              <FloatingInput
                id="boundary-label"
                label="Label"
                value={boundaryForm.label}
                onChange={(event) =>
                  setBoundaryForm((prev) => ({ ...prev, label: event.target.value }))
                }
                autoComplete="off"
              />
              <FloatingInput
                id="boundary-min"
                label="Min score"
                type="number"
                step="0.01"
                value={boundaryForm.min_score}
                onChange={(event) =>
                  setBoundaryForm((prev) => ({ ...prev, min_score: event.target.value }))
                }
              />
              <FloatingInput
                id="boundary-max"
                label="Max score"
                type="number"
                step="0.01"
                value={boundaryForm.max_score}
                onChange={(event) =>
                  setBoundaryForm((prev) => ({ ...prev, max_score: event.target.value }))
                }
              />
              <FloatingInput
                id="boundary-gpa"
                label="GPA points"
                type="number"
                step="0.01"
                value={boundaryForm.gpa_points}
                onChange={(event) =>
                  setBoundaryForm((prev) => ({ ...prev, gpa_points: event.target.value }))
                }
              />
              <FloatingInput
                id="boundary-order"
                label="Sort order"
                type="number"
                step="1"
                value={boundaryForm.sort_order}
                onChange={(event) =>
                  setBoundaryForm((prev) => ({ ...prev, sort_order: event.target.value }))
                }
              />
            </div>
            <DialogFooter className="gap-2">
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={boundarySaving}
                  onClick={() => setBoundaryDialogOpen(false)}
                >
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" size="sm" disabled={boundarySaving}>
                {boundarySaving ? 'Saving…' : editingBoundary ? 'Save changes' : 'Add boundary'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={subjectDialogOpen} onOpenChange={setSubjectDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingSubject ? 'Edit subject' : 'Add subject'}</DialogTitle>
            <DialogDescription>
              Subjects belong to this curriculum and are marked as core or elective.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleSaveSubject}>
            <FloatingInput
              id="subject-code"
              label="Code"
              className="uppercase"
              value={subjectForm.code}
              onChange={(event) =>
                setSubjectForm((prev) => ({ ...prev, code: event.target.value.toUpperCase() }))
              }
              autoComplete="off"
            />
            <FloatingInput
              id="subject-name"
              label="Name"
              value={subjectForm.name}
              onChange={(event) =>
                setSubjectForm((prev) => ({ ...prev, name: event.target.value }))
              }
              autoComplete="off"
            />
            <div className="flex items-center justify-between gap-3 rounded-sm border border-border bg-muted/40 px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Core subject</p>
                <p className="text-xs text-muted-foreground">
                  Core subjects are compulsory for every student.
                </p>
              </div>
              <Switch
                checked={subjectForm.is_core}
                onCheckedChange={(checked) =>
                  setSubjectForm((prev) => ({ ...prev, is_core: checked }))
                }
              />
            </div>
            <DialogFooter className="gap-2">
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={subjectSaving}
                  onClick={() => setSubjectDialogOpen(false)}
                >
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" size="sm" disabled={subjectSaving}>
                {subjectSaving ? 'Saving…' : editingSubject ? 'Save changes' : 'Add subject'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {scaleDeleteTarget ? (
        <ConfirmationDialog
          title="Delete grading scale"
          description={`“${scaleDeleteTarget.name}” and all of its grade boundaries will be removed.`}
          confirmLabel={scaleDeleting ? 'Deleting…' : 'Delete scale'}
          isPending={scaleDeleting}
          isDestructive
          onConfirm={() => void handleDeleteScale()}
          onCancel={() => {
            setScaleDeleteTarget(null);
            setScaleDeleteError(null);
          }}
        >
          {scaleDeleteError ? (
            <p className="rounded-md border border-error-border bg-error-soft px-3 py-2 text-sm text-error">
              {scaleDeleteError}
            </p>
          ) : null}
        </ConfirmationDialog>
      ) : null}

      {boundaryDeleteTarget ? (
        <ConfirmationDialog
          title="Delete grade boundary"
          description={`Grade ${boundaryDeleteTarget.symbol} (${boundaryDeleteTarget.label}) will be removed from this scale.`}
          confirmLabel={boundaryDeleting ? 'Deleting…' : 'Delete boundary'}
          isPending={boundaryDeleting}
          isDestructive
          onConfirm={() => void handleDeleteBoundary()}
          onCancel={() => {
            setBoundaryDeleteTarget(null);
            setBoundaryDeleteError(null);
          }}
        >
          {boundaryDeleteError ? (
            <p className="rounded-md border border-error-border bg-error-soft px-3 py-2 text-sm text-error">
              {boundaryDeleteError}
            </p>
          ) : null}
        </ConfirmationDialog>
      ) : null}

      {subjectDeleteTarget ? (
        <ConfirmationDialog
          title="Delete subject"
          description={`“${subjectDeleteTarget.name}” (${subjectDeleteTarget.code}) will be removed from this curriculum.`}
          confirmLabel={subjectDeleting ? 'Deleting…' : 'Delete subject'}
          isPending={subjectDeleting}
          isDestructive
          onConfirm={() => void handleDeleteSubject()}
          onCancel={() => {
            setSubjectDeleteTarget(null);
            setSubjectDeleteError(null);
          }}
        >
          {subjectDeleteError ? (
            <p className="rounded-md border border-error-border bg-error-soft px-3 py-2 text-sm text-error">
              {subjectDeleteError}
            </p>
          ) : null}
        </ConfirmationDialog>
      ) : null}
    </div>
  );
}