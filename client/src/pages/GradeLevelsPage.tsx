import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  DoorOpen,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
  createClassroom,
  createGradeLevel,
  deleteClassroom,
  deleteGradeLevel,
  fetchBranchCurricula,
  fetchClassrooms,
  fetchCurricula,
  fetchEnrollments,
  fetchGradeLevels,
  logAudit,
  updateClassroom,
  updateGradeLevel,
} from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { ALL_BRANCHES, useWorkspace } from '@/contexts/WorkspaceContext';
import type {
  BranchCurriculum,
  Classroom,
  Curriculum,
  Enrollment,
  GradeLevel,
} from '@/types/types';

type StreamMode = 'single' | 'multi';
type StructureFilter = 'all' | 'single' | 'multi';

interface StreamDraft {
  key: string;
  id?: string;
  name: string;
  capacity: string;
}

interface GradeLevelForm {
  branch_id: string;
  curriculum_id: string;
  name: string;
  sequence_order: string;
  stream_mode: StreamMode;
  prefix_with_grade: boolean;
  streams: StreamDraft[];
}

const DEFAULT_CAPACITY = '30';

const STREAM_PRESETS: ReadonlyArray<{ label: string; names: readonly string[] }> = [
  { label: 'North / South', names: ['North', 'South'] },
  { label: 'East / West', names: ['East', 'West'] },
  { label: 'A / B / C', names: ['A', 'B', 'C'] },
  { label: 'Red / Blue / Green', names: ['Red', 'Blue', 'Green'] },
];

function makeDraftKey(seed: number): string {
  return `stream-draft-${seed}`;
}

function resolveStreamClassroomName(
  rawStreamName: string,
  gradeName: string,
  mode: StreamMode,
  prefixWithGrade: boolean
): string {
  const trimmedStream = rawStreamName.trim();
  if (!trimmedStream) return '';
  if (mode === 'single' || !prefixWithGrade) return trimmedStream;

  const trimmedGrade = gradeName.trim();
  if (!trimmedGrade) return trimmedStream;

  const normalizedStream = trimmedStream.toLowerCase();
  const normalizedGrade = trimmedGrade.toLowerCase();
  if (normalizedStream.startsWith(normalizedGrade)) {
    return trimmedStream;
  }

  const trailingDigits = trimmedGrade.match(/\b(\d+)$/)?.[1];
  if (trailingDigits && new RegExp(`^${trailingDigits}\\b`).test(normalizedStream)) {
    return trimmedStream;
  }

  return `${trimmedGrade} ${trimmedStream}`;
}

function stripGradePrefix(roomName: string, gradeName: string): string {
  const trimmedRoom = roomName.trim();
  const trimmedGrade = gradeName.trim();
  if (!trimmedGrade) return trimmedRoom;

  const lowerRoom = trimmedRoom.toLowerCase();
  const lowerGrade = trimmedGrade.toLowerCase();
  if (lowerRoom.startsWith(`${lowerGrade} `)) {
    return trimmedRoom.slice(trimmedGrade.length).trim();
  }
  return trimmedRoom;
}

export default function GradeLevelsPage() {
  const { tenant, scopedBranches, branchName, currentBranchId } = useWorkspace();

  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [curricula, setCurricula] = useState<Curriculum[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [branchCurricula, setBranchCurricula] = useState<BranchCurriculum[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [branchFilter, setBranchFilter] = useState<string>(currentBranchId);
  const [curriculumFilter, setCurriculumFilter] = useState<string>('all');
  const [structureFilter, setStructureFilter] = useState<StructureFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<GradeLevel | null>(null);
  const [singleNameEdited, setSingleNameEdited] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [reorderingId, setReorderingId] = useState<string | null>(null);

  const draftCounterRef = useRef(1);
  const nextDraftKey = () => {
    const key = makeDraftKey(draftCounterRef.current);
    draftCounterRef.current += 1;
    return key;
  };

  const [form, setForm] = useState<GradeLevelForm>({
    branch_id: '',
    curriculum_id: '',
    name: '',
    sequence_order: '1',
    stream_mode: 'single',
    prefix_with_grade: true,
    streams: [{ key: 'stream-draft-0', name: '', capacity: DEFAULT_CAPACITY }],
  });

  const [deleteTarget, setDeleteTarget] = useState<GradeLevel | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextLevels, nextCurricula, nextClassrooms, nextBranchCurricula, nextEnrollments] =
        await Promise.all([
          fetchGradeLevels(),
          fetchCurricula(),
          fetchClassrooms(),
          fetchBranchCurricula().catch(() => [] as BranchCurriculum[]),
          fetchEnrollments().catch(() => [] as Enrollment[]),
        ]);
      setGradeLevels(nextLevels);
      setCurricula(nextCurricula);
      setClassrooms(nextClassrooms);
      setBranchCurricula(nextBranchCurricula);
      setEnrollments(nextEnrollments);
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

  const branchOrder = useMemo(() => {
    const map = new Map<string, number>();
    scopedBranches.forEach((branch, index) => map.set(branch.id, index));
    return map;
  }, [scopedBranches]);

  const classroomsByGrade = useMemo(() => {
    const map = new Map<string, Classroom[]>();
    classrooms.forEach((room) => {
      const list = map.get(room.grade_level_id) ?? [];
      list.push(room);
      map.set(room.grade_level_id, list);
    });
    map.forEach((list) => {
      list.sort((a, b) => a.name.localeCompare(b.name));
    });
    return map;
  }, [classrooms]);

  const enrolledByClassroom = useMemo(() => {
    const map = new Map<string, number>();
    enrollments.forEach((enrollment) => {
      if (!enrollment.is_active || !enrollment.classroom_id) return;
      map.set(enrollment.classroom_id, (map.get(enrollment.classroom_id) ?? 0) + 1);
    });
    return map;
  }, [enrollments]);

  const curriculumName = useCallback(
    (curriculumId: string) =>
      curricula.find((curriculum) => curriculum.id === curriculumId)?.name ?? 'Unknown curriculum',
    [curricula]
  );

  const sortedLevels = useMemo(() => {
    return [...gradeLevels].sort((a, b) => {
      const branchDiff =
        (branchOrder.get(a.branch_id) ?? Number.MAX_SAFE_INTEGER) -
        (branchOrder.get(b.branch_id) ?? Number.MAX_SAFE_INTEGER);
      if (branchDiff !== 0) return branchDiff;
      const curDiff = a.curriculum_id.localeCompare(b.curriculum_id);
      if (curDiff !== 0) return curDiff;
      if (a.sequence_order !== b.sequence_order) return a.sequence_order - b.sequence_order;
      return a.name.localeCompare(b.name);
    });
  }, [gradeLevels, branchOrder]);

  const filteredLevels = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return sortedLevels.filter((level) => {
      if (branchFilter !== ALL_BRANCHES && level.branch_id !== branchFilter) return false;
      if (curriculumFilter !== 'all' && level.curriculum_id !== curriculumFilter) return false;

      const rooms = classroomsByGrade.get(level.id) ?? [];
      if (structureFilter === 'single' && rooms.length > 1) return false;
      if (structureFilter === 'multi' && rooms.length < 2) return false;

      if (!needle) return true;
      const matchesGrade = level.name.toLowerCase().includes(needle);
      const matchesBranch = branchName(level.branch_id).toLowerCase().includes(needle);
      const matchesCurriculum = curriculumName(level.curriculum_id).toLowerCase().includes(needle);
      const matchesRoom = rooms.some((room) => room.name.toLowerCase().includes(needle));
      return matchesGrade || matchesBranch || matchesCurriculum || matchesRoom;
    });
  }, [
    sortedLevels,
    branchFilter,
    curriculumFilter,
    structureFilter,
    searchQuery,
    classroomsByGrade,
    branchName,
    curriculumName,
  ]);

  const levelsPagination = usePagination(filteredLevels);

  const summary = useMemo(() => {
    const scopedBranchSet = new Set(scopedBranches.map((b) => b.id));
    const filteredRooms = filteredLevels.flatMap((level) => classroomsByGrade.get(level.id) ?? []);
    const totalSeats = filteredRooms.reduce((sum, room) => sum + Number(room.capacity ?? 0), 0);
    const multiStreamCount = filteredLevels.filter(
      (level) => (classroomsByGrade.get(level.id)?.length ?? 0) >= 2
    ).length;
    const singleStreamCount = filteredLevels.filter(
      (level) => (classroomsByGrade.get(level.id)?.length ?? 0) === 1
    ).length;

    const scopedLinks = branchCurricula.filter((item) => scopedBranchSet.has(item.branch_id));
    const activeLinks = scopedLinks.filter((item) => item.is_active).length;

    return {
      gradeCount: filteredLevels.length,
      multiStreamCount,
      singleStreamCount,
      roomCount: filteredRooms.length,
      totalSeats,
      activeLinks,
      totalLinks: scopedLinks.length,
    };
  }, [filteredLevels, classroomsByGrade, scopedBranches, branchCurricula]);

  const siblingsByGroup = useMemo(() => {
    const map = new Map<string, GradeLevel[]>();
    sortedLevels.forEach((level) => {
      const key = `${level.branch_id}:${level.curriculum_id}`;
      const list = map.get(key) ?? [];
      list.push(level);
      map.set(key, list);
    });
    return map;
  }, [sortedLevels]);

  const nextSequence = useCallback(
    (branchId: string, curriculumId: string): number => {
      const existing = gradeLevels.filter(
        (level) => level.branch_id === branchId && level.curriculum_id === curriculumId
      );
      if (existing.length === 0) return 1;
      return Math.max(...existing.map((level) => level.sequence_order)) + 1;
    },
    [gradeLevels]
  );

  function openCreate() {
    const branchId = branchFilter !== ALL_BRANCHES ? branchFilter : scopedBranches[0]?.id ?? '';
    const curriculumId = curriculumFilter !== 'all' ? curriculumFilter : curricula[0]?.id ?? '';
    setEditing(null);
    setSingleNameEdited(false);
    setFormError(null);
    setForm({
      branch_id: branchId,
      curriculum_id: curriculumId,
      name: '',
      sequence_order: String(nextSequence(branchId, curriculumId)),
      stream_mode: 'single',
      prefix_with_grade: true,
      streams: [{ key: nextDraftKey(), name: '', capacity: DEFAULT_CAPACITY }],
    });
    setDialogOpen(true);
  }

  function openEdit(level: GradeLevel, initialMode?: StreamMode) {
    const existingRooms = classroomsByGrade.get(level.id) ?? [];
    const inferredMode: StreamMode =
      initialMode ?? (existingRooms.length > 1 ? 'multi' : 'single');

    let streams: StreamDraft[];
    let prefixWithGrade = false;

    if (existingRooms.length > 0) {
      if (inferredMode === 'multi') {
        const allStartWithGrade = existingRooms.every((room) =>
          room.name.toLowerCase().startsWith(`${level.name.trim().toLowerCase()} `)
        );
        prefixWithGrade = allStartWithGrade;
        streams = existingRooms.map((room) => ({
          key: nextDraftKey(),
          id: room.id,
          name: allStartWithGrade ? stripGradePrefix(room.name, level.name) : room.name,
          capacity: String(room.capacity),
        }));
        if (streams.length === 1) {
          streams.push({ key: nextDraftKey(), name: '', capacity: DEFAULT_CAPACITY });
        }
      } else {
        streams = existingRooms.map((room) => ({
          key: nextDraftKey(),
          id: room.id,
          name: room.name,
          capacity: String(room.capacity),
        }));
      }
    } else if (inferredMode === 'multi') {
      prefixWithGrade = true;
      streams = [
        { key: nextDraftKey(), name: 'North', capacity: DEFAULT_CAPACITY },
        { key: nextDraftKey(), name: 'South', capacity: DEFAULT_CAPACITY },
      ];
    } else {
      streams = [{ key: nextDraftKey(), name: level.name, capacity: DEFAULT_CAPACITY }];
    }

    setEditing(level);
    setSingleNameEdited(existingRooms.length > 0);
    setFormError(null);
    setForm({
      branch_id: level.branch_id,
      curriculum_id: level.curriculum_id,
      name: level.name,
      sequence_order: String(level.sequence_order),
      stream_mode: inferredMode,
      prefix_with_grade: prefixWithGrade,
      streams,
    });
    setDialogOpen(true);
  }

  function switchStreamMode(nextMode: StreamMode) {
    if (nextMode === form.stream_mode) return;
    setFormError(null);

    if (nextMode === 'single') {
      const enrolledStreams = form.streams.filter(
        (stream) => stream.id && (enrolledByClassroom.get(stream.id) ?? 0) > 0
      );
      if (enrolledStreams.length > 1) {
        setFormError(
          'Multiple streams have active student enrollments. Keep multi-stream mode or reassign students before merging to one classroom.'
        );
        return;
      }

      const preserved =
        enrolledStreams[0] ??
        form.streams[0] ?? { key: nextDraftKey(), name: form.name, capacity: DEFAULT_CAPACITY };
      const singleName = preserved.id
        ? resolveStreamClassroomName(
            preserved.name,
            form.name,
            form.stream_mode,
            form.prefix_with_grade
          )
        : form.name.trim() || preserved.name;

      setSingleNameEdited(Boolean(preserved.id));
      setForm((prev) => ({
        ...prev,
        stream_mode: 'single',
        streams: [{ ...preserved, name: singleName }],
      }));
      return;
    }

    const first = form.streams[0] ?? {
      key: nextDraftKey(),
      name: '',
      capacity: DEFAULT_CAPACITY,
    };
    const nextStreams: StreamDraft[] =
      form.streams.length >= 2
        ? form.streams
        : [
            {
              ...first,
              name: first.id
                ? stripGradePrefix(first.name, form.name)
                : first.name.trim().toLowerCase() === form.name.trim().toLowerCase()
                  ? 'North'
                  : first.name,
            },
            {
              key: nextDraftKey(),
              name: first.id ? '' : 'South',
              capacity: first.capacity || DEFAULT_CAPACITY,
            },
          ];

    setForm((prev) => ({
      ...prev,
      stream_mode: 'multi',
      prefix_with_grade: !first.id,
      streams: nextStreams,
    }));
  }

  function applyPreset(presetNames: readonly string[]) {
    setFormError(null);
    setForm((prev) => {
      const existingWithIds = prev.streams.filter((stream) => Boolean(stream.id));
      const baseCapacity = prev.streams[0]?.capacity || DEFAULT_CAPACITY;
      if (existingWithIds.length === 0) {
        return {
          ...prev,
          stream_mode: 'multi',
          prefix_with_grade: true,
          streams: presetNames.map((label) => ({
            key: nextDraftKey(),
            name: label,
            capacity: baseCapacity,
          })),
        };
      }
      const existingLabels = new Set(
        existingWithIds.map((item) =>
          resolveStreamClassroomName(
            item.name,
            prev.name,
            'multi',
            prev.prefix_with_grade
          ).toLowerCase()
        )
      );
      const additions = presetNames
        .filter((label) => {
          const full = resolveStreamClassroomName(
            label,
            prev.name,
            'multi',
            prev.prefix_with_grade
          ).toLowerCase();
          return !existingLabels.has(full);
        })
        .map((label) => ({
          key: nextDraftKey(),
          name: label,
          capacity: baseCapacity,
        }));
      return {
        ...prev,
        stream_mode: 'multi',
        streams: [...existingWithIds, ...additions],
      };
    });
  }

  function addStreamRow() {
    setFormError(null);
    setForm((prev) => ({
      ...prev,
      streams: [
        ...prev.streams,
        {
          key: nextDraftKey(),
          name: '',
          capacity: prev.streams[prev.streams.length - 1]?.capacity || DEFAULT_CAPACITY,
        },
      ],
    }));
  }

  function removeStreamRow(targetKey: string) {
    setFormError(null);
    setForm((prev) => {
      const target = prev.streams.find((stream) => stream.key === targetKey);
      if (target?.id && (enrolledByClassroom.get(target.id) ?? 0) > 0) {
        setFormError('This stream has active enrollments and cannot be removed here.');
        return prev;
      }
      const remaining = prev.streams.filter((stream) => stream.key !== targetKey);
      if (remaining.length === 0) {
        return {
          ...prev,
          stream_mode: 'single',
          streams: [{ key: nextDraftKey(), name: prev.name, capacity: DEFAULT_CAPACITY }],
        };
      }
      if (prev.stream_mode === 'multi' && remaining.length === 1) {
        return {
          ...prev,
          stream_mode: 'single',
          streams: remaining,
        };
      }
      return { ...prev, streams: remaining };
    });
  }

  async function handleReorder(level: GradeLevel, direction: -1 | 1) {
    const key = `${level.branch_id}:${level.curriculum_id}`;
    const siblings = siblingsByGroup.get(key) ?? [];
    const index = siblings.findIndex((item) => item.id === level.id);
    const swapTarget = siblings[index + direction];
    if (index === -1 || !swapTarget) return;

    setReorderingId(level.id);
    try {
      const currentOrder = level.sequence_order;
      const targetOrder = swapTarget.sequence_order;
      const resolvedForCurrent =
        targetOrder === currentOrder ? currentOrder + direction : targetOrder;
      const resolvedForSwap = currentOrder;

      await updateGradeLevel(level.id, { sequence_order: resolvedForCurrent });
      await updateGradeLevel(swapTarget.id, { sequence_order: resolvedForSwap });
      await logAudit({
        action: 'UPDATE',
        entity_type: 'GradeLevel',
        entity_id: level.id,
        branch_id: level.branch_id,
        old_values: { sequence_order: currentOrder },
        new_values: { sequence_order: resolvedForCurrent },
      });
      toast.success(`Updated order for ${level.name}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to reorder grade levels.');
    } finally {
      setReorderingId(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!tenant) {
      toast.error('No tenant workspace is available.');
      return;
    }
    const name = form.name.trim();
    if (!form.branch_id) {
      setFormError('Select a branch.');
      return;
    }
    if (!form.curriculum_id) {
      setFormError('Select a curriculum.');
      return;
    }
    if (!name) {
      setFormError('Enter a grade level name.');
      return;
    }

    const sequenceRaw = Number(form.sequence_order.trim());
    if (!Number.isFinite(sequenceRaw)) {
      setFormError('Sequence order must be a valid number.');
      return;
    }
    const sequenceOrder = Math.trunc(sequenceRaw);

    const duplicateGrade = gradeLevels.some(
      (level) =>
        level.branch_id === form.branch_id &&
        level.curriculum_id === form.curriculum_id &&
        level.name.toLowerCase() === name.toLowerCase() &&
        level.id !== editing?.id
    );
    if (duplicateGrade) {
      setFormError('A grade level with this name already exists for that branch and curriculum.');
      return;
    }

    if (form.stream_mode === 'multi' && form.streams.length < 2) {
      setFormError('Multiple streams mode requires at least 2 streams, or switch to Single classroom.');
      return;
    }

    const resolvedStreams: Array<{ id?: string; name: string; capacity: number }> = [];
    const seenNames = new Set<string>();
    const editingStreamIds = new Set(
      form.streams.map((stream) => stream.id).filter((id): id is string => Boolean(id))
    );

    for (let i = 0; i < form.streams.length; i += 1) {
      const draft = form.streams[i];
      const resolvedName = resolveStreamClassroomName(
        draft.name,
        name,
        form.stream_mode,
        form.prefix_with_grade
      );
      if (!resolvedName) {
        setFormError(
          form.stream_mode === 'single'
            ? 'Enter a classroom name for this grade level.'
            : `Enter a name for stream #${i + 1}.`
        );
        return;
      }

      const capNum = Number(draft.capacity);
      if (!Number.isFinite(capNum) || capNum < 1) {
        setFormError(`Capacity for "${resolvedName}" must be at least 1 seat.`);
        return;
      }
      const capacity = Math.round(capNum);

      if (draft.id) {
        const enrolled = enrolledByClassroom.get(draft.id) ?? 0;
        if (capacity < enrolled) {
          setFormError(
            `"${resolvedName}" currently holds ${enrolled} active student${enrolled === 1 ? '' : 's'}. Capacity must be at least ${enrolled}.`
          );
          return;
        }
      }

      const normalized = resolvedName.toLowerCase();
      if (seenNames.has(normalized)) {
        setFormError(`Duplicate stream name "${resolvedName}". Each stream must be unique.`);
        return;
      }
      seenNames.add(normalized);

      const branchCollision = classrooms.some(
        (room) =>
          room.branch_id === form.branch_id &&
          room.name.toLowerCase() === normalized &&
          !editingStreamIds.has(room.id) &&
          room.id !== draft.id
      );
      if (branchCollision) {
        setFormError(
          `A classroom named "${resolvedName}" already exists in this branch. Choose a distinct stream name.`
        );
        return;
      }

      resolvedStreams.push({ id: draft.id, name: resolvedName, capacity });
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

        const previousRooms = classroomsByGrade.get(editing.id) ?? [];
        const keptIds = new Set(
          resolvedStreams.map((stream) => stream.id).filter((id): id is string => Boolean(id))
        );

        for (const oldRoom of previousRooms) {
          if (!keptIds.has(oldRoom.id)) {
            await deleteClassroom(oldRoom.id);
          }
        }

        for (const stream of resolvedStreams) {
          if (stream.id) {
            const existingRoom = previousRooms.find((r) => r.id === stream.id);
            if (
              !existingRoom ||
              existingRoom.name !== stream.name ||
              existingRoom.capacity !== stream.capacity ||
              existingRoom.branch_id !== form.branch_id
            ) {
              await updateClassroom(stream.id, {
                branch_id: form.branch_id,
                grade_level_id: editing.id,
                name: stream.name,
                capacity: stream.capacity,
              });
            }
          } else {
            await createClassroom({
              tenant_id: tenant.id,
              branch_id: form.branch_id,
              grade_level_id: editing.id,
              name: stream.name,
              capacity: stream.capacity,
            });
          }
        }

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
            streams: resolvedStreams.map((s) => ({ name: s.name, capacity: s.capacity })),
          },
        });
        toast.success('Grade level and streams updated.');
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
          for (const stream of resolvedStreams) {
            await createClassroom({
              tenant_id: tenant.id,
              branch_id: form.branch_id,
              grade_level_id: created.id,
              name: stream.name,
              capacity: stream.capacity,
            });
          }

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
              streams: resolvedStreams.map((s) => ({ name: s.name, capacity: s.capacity })),
            },
          });
        }
        toast.success(
          resolvedStreams.length > 1
            ? `Grade level created with ${resolvedStreams.length} streams.`
            : 'Grade level and classroom created.'
        );
      }

      setDialogOpen(false);
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save the grade level.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    const assigned = classroomsByGrade.get(deleteTarget.id)?.length ?? 0;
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

  const resetFilters = () => {
    setBranchFilter(currentBranchId);
    setCurriculumFilter('all');
    setStructureFilter('all');
    setSearchQuery('');
  };

  const suggestedOrder = nextSequence(form.branch_id, form.curriculum_id);
  const resolvedPreviewNames = form.streams
    .map((stream) =>
      resolveStreamClassroomName(
        stream.name,
        form.name,
        form.stream_mode,
        form.prefix_with_grade
      )
    )
    .filter(Boolean);
  const formTotalSeats = form.streams.reduce((sum, stream) => {
    const cap = Number(stream.capacity);
    return sum + (Number.isFinite(cap) && cap > 0 ? Math.round(cap) : 0);
  }, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Curriculum engine"
        title="Grade levels"
        description="Sequence year groups per branch and curriculum, and configure single classrooms or multiple parallel streams."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/classrooms" className="whitespace-nowrap shrink-0">
                <DoorOpen className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Manage classrooms
              </Link>
            </Button>
            <Button
              size="sm"
              onClick={openCreate}
              disabled={scopedBranches.length === 0}
              className="whitespace-nowrap shrink-0"
            >
              <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
              New grade level
            </Button>
          </div>
        }
      />

      {!loading && !error && scopedBranches.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card className="paper-surface">
            <CardContent className="flex flex-col gap-1.5 p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  Grade levels
                </p>
                <Layers className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              </div>
              <p className="text-2xl font-semibold leading-none tabular-nums text-foreground">
                {formatNumber(summary.gradeCount)}
              </p>
              <p className="text-xs tabular-nums text-muted-foreground">
                {summary.multiStreamCount} multi-stream · {summary.singleStreamCount} single classroom
              </p>
            </CardContent>
          </Card>

          <Card className="paper-surface">
            <CardContent className="flex flex-col gap-1.5 p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  Streams & seat capacity
                </p>
                <DoorOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              </div>
              <p className="text-2xl font-semibold leading-none tabular-nums text-foreground">
                {formatNumber(summary.totalSeats)}
              </p>
              <p className="text-xs tabular-nums text-muted-foreground">
                {formatNumber(summary.roomCount)} classroom{summary.roomCount === 1 ? '' : 's'} across
                visible grades
              </p>
            </CardContent>
          </Card>

          <Card className="paper-surface">
            <CardContent className="flex flex-col gap-1.5 p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  Active branch curricula
                </p>
                <BookOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              </div>
              <p className="text-2xl font-semibold leading-none tabular-nums text-foreground">
                {summary.activeLinks} / {summary.totalLinks}
              </p>
              <p className="text-xs text-muted-foreground">
                Curricula linked across scoped campuses
              </p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1.2fr)_200px_200px_auto]">
            <div className="space-y-1.5">
              <Label htmlFor="search-grade-levels">Search</Label>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  id="search-grade-levels"
                  aria-label="Search grade levels"
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Grade, stream, or branch…"
                  className="flex h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm text-foreground shadow-xs transition-[color,box-shadow] outline-hidden placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-branch">Branch</Label>
              <Select value={branchFilter} onValueChange={setBranchFilter}>
                <SelectTrigger id="filter-branch" className="h-9 px-3">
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

            <div className="space-y-1.5">
              <Label htmlFor="filter-curriculum">Curriculum</Label>
              <Select value={curriculumFilter} onValueChange={setCurriculumFilter}>
                <SelectTrigger id="filter-curriculum" className="h-9 px-3">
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

            <div className="space-y-1.5">
              <span className="block text-sm font-medium leading-none">Stream setup</span>
              <div
                role="group"
                aria-label="Filter by stream setup"
                className="inline-flex h-9 items-center gap-1 rounded-lg bg-muted p-1"
              >
                {(
                  [
                    { value: 'all', label: 'All' },
                    { value: 'single', label: 'Single' },
                    { value: 'multi', label: 'Multi-stream' },
                  ] as const
                ).map((option) => {
                  const active = structureFilter === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setStructureFilter(option.value)}
                      className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                        active
                          ? 'bg-background text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <p className="whitespace-nowrap text-xs font-medium tabular-nums text-muted-foreground">
            {filteredLevels.length} of {gradeLevels.length} grade level
            {gradeLevels.length === 1 ? '' : 's'}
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

      {!loading && !error && scopedBranches.length > 0 && gradeLevels.length === 0 ? (
        <EmptyState
          title="No grade levels found"
          description="Create your first grade level and define whether it runs a single classroom or multiple streams."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
              New grade level
            </Button>
          }
        />
      ) : null}

      {!loading &&
      !error &&
      scopedBranches.length > 0 &&
      gradeLevels.length > 0 &&
      filteredLevels.length === 0 ? (
        <EmptyState
          title="No matching grade levels"
          description="No grade levels or streams match the active search or filter criteria."
          action={
            <Button variant="outline" size="sm" onClick={resetFilters}>
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Reset filters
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
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Streams & classrooms</th>
                    <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Seats</th>
                    <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Order</th>
                    <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {levelsPagination.pageItems.map((level) => {
                    const rooms = classroomsByGrade.get(level.id) ?? [];
                    const totalSeats = rooms.reduce(
                      (sum, room) => sum + Number(room.capacity ?? 0),
                      0
                    );
                    const groupKey = `${level.branch_id}:${level.curriculum_id}`;
                    const siblings = siblingsByGroup.get(groupKey) ?? [];
                    const indexInGroup = siblings.findIndex((item) => item.id === level.id);
                    const isFirst = indexInGroup <= 0;
                    const isLast = indexInGroup === -1 || indexInGroup >= siblings.length - 1;

                    return (
                      <tr
                        key={level.id}
                        className="border-b border-border/60 transition-colors hover:bg-muted/30 last:border-0"
                      >
                        <td className="whitespace-nowrap px-5 py-3.5 font-medium text-foreground">
                          {level.name}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-muted-foreground">
                          {branchName(level.branch_id)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <Link
                            to={`/curricula/${level.curriculum_id}`}
                            className="font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          >
                            {curriculumName(level.curriculum_id)}
                          </Link>
                        </td>
                        <td className="px-5 py-3.5">
                          {rooms.length === 0 ? (
                            <div className="flex items-center gap-3">
                              <span className="text-xs text-muted-foreground">
                                No streams configured
                              </span>
                              <button
                                type="button"
                                onClick={() => openEdit(level, 'multi')}
                                className="whitespace-nowrap text-xs font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                              >
                                + Add streams
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <span className="font-medium text-foreground">
                                  {rooms.length === 1
                                    ? 'Single classroom'
                                    : `${rooms.length} streams`}
                                </span>
                                <span aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  onClick={() => openEdit(level)}
                                  className="whitespace-nowrap font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                >
                                  Configure
                                </button>
                              </div>
                              <p className="text-xs tabular-nums text-muted-foreground">
                                {rooms.map((room) => room.name).join(', ')} ({formatNumber(totalSeats)}{' '}
                                {totalSeats === 1 ? 'seat' : 'seats'})
                              </p>
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-right font-medium tabular-nums text-foreground">
                          {totalSeats > 0 ? formatNumber(totalSeats) : '—'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-right tabular-nums">
                          <div className="inline-flex items-center justify-end gap-1">
                            <span className="mr-1 min-w-[2ch] text-xs font-medium text-muted-foreground">
                              #{level.sequence_order}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              disabled={isFirst || reorderingId !== null}
                              aria-label={`Move ${level.name} up`}
                              onClick={() => void handleReorder(level, -1)}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              disabled={isLast || reorderingId !== null}
                              aria-label={`Move ${level.name} down`}
                              onClick={() => void handleReorder(level, 1)}
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5">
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
                    );
                  })}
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

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setFormError(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit grade level' : 'New grade level'}</DialogTitle>
            <DialogDescription>
              Assign the branch, curriculum, and ordering, then set whether this grade operates as
              one classroom or multiple parallel streams.
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-5" onSubmit={handleSubmit}>
            {formError ? (
              <p
                role="alert"
                className="rounded-md border border-error-border bg-error-soft px-3.5 py-2.5 text-sm text-error"
              >
                {formError}
              </p>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="grade-level-branch">Branch</Label>
                <Select
                  value={form.branch_id}
                  onValueChange={(value) => {
                    setFormError(null);
                    setForm((prev) => ({
                      ...prev,
                      branch_id: value,
                      sequence_order: editing
                        ? prev.sequence_order
                        : String(nextSequence(value, prev.curriculum_id)),
                    }));
                  }}
                >
                  <SelectTrigger id="grade-level-branch" className="h-11 px-3">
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

              <div className="space-y-1.5">
                <Label htmlFor="grade-level-curriculum">Curriculum</Label>
                <Select
                  value={form.curriculum_id}
                  onValueChange={(value) => {
                    setFormError(null);
                    setForm((prev) => ({
                      ...prev,
                      curriculum_id: value,
                      sequence_order: editing
                        ? prev.sequence_order
                        : String(nextSequence(prev.branch_id, value)),
                    }));
                  }}
                >
                  <SelectTrigger id="grade-level-curriculum" className="h-11 px-3">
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
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_160px]">
                <FloatingInput
                  id="grade-level-name"
                  label="Name"
                  value={form.name}
                  onChange={(event) => {
                    const nextName = event.target.value;
                    setFormError(null);
                    setForm((prev) => {
                      if (prev.stream_mode === 'single' && !singleNameEdited && prev.streams[0]) {
                        return {
                          ...prev,
                          name: nextName,
                          streams: [{ ...prev.streams[0], name: nextName }],
                        };
                      }
                      return { ...prev, name: nextName };
                    });
                  }}
                  autoComplete="off"
                />
                <FloatingInput
                  id="grade-level-sequence"
                  label="Sequence order"
                  type="number"
                  step="1"
                  className="tabular-nums"
                  value={form.sequence_order}
                  onChange={(event) => {
                    setFormError(null);
                    setForm((prev) => ({ ...prev, sequence_order: event.target.value }));
                  }}
                />
              </div>
              {!editing ? (
                <p className="text-xs tabular-nums text-muted-foreground">
                  Next suggested order for this branch and curriculum: #{suggestedOrder}
                </p>
              ) : null}
            </div>

            <div className="space-y-4 border-t border-border pt-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Classroom &amp; stream structure
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Choose whether this grade has one shared classroom or multiple named streams.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Stream mode"
                  className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg bg-muted p-1"
                >
                  <button
                    type="button"
                    aria-pressed={form.stream_mode === 'single'}
                    onClick={() => switchStreamMode('single')}
                    className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                      form.stream_mode === 'single'
                        ? 'bg-background text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Single classroom
                  </button>
                  <button
                    type="button"
                    aria-pressed={form.stream_mode === 'multi'}
                    onClick={() => switchStreamMode('multi')}
                    className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                      form.stream_mode === 'multi'
                        ? 'bg-background text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Multiple streams
                  </button>
                </div>
              </div>

              {form.stream_mode === 'single' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
                  <FloatingInput
                    id="single-classroom-name"
                    label="Classroom name"
                    value={form.streams[0]?.name ?? ''}
                    onChange={(event) => {
                      setSingleNameEdited(true);
                      setFormError(null);
                      const nextRoomName = event.target.value;
                      setForm((prev) => ({
                        ...prev,
                        streams: [
                          {
                            ...(prev.streams[0] ?? {
                              key: nextDraftKey(),
                              capacity: DEFAULT_CAPACITY,
                            }),
                            name: nextRoomName,
                          },
                        ],
                      }));
                    }}
                    autoComplete="off"
                  />
                  <FloatingInput
                    id="single-classroom-capacity"
                    label="Seat capacity"
                    type="number"
                    min={1}
                    step={1}
                    className="tabular-nums"
                    value={form.streams[0]?.capacity ?? DEFAULT_CAPACITY}
                    onChange={(event) => {
                      setFormError(null);
                      const nextCap = event.target.value;
                      setForm((prev) => ({
                        ...prev,
                        streams: [
                          {
                            ...(prev.streams[0] ?? {
                              key: nextDraftKey(),
                              name: prev.name,
                            }),
                            capacity: nextCap,
                          },
                        ],
                      }));
                    }}
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs font-medium text-muted-foreground">
                        Quick presets:
                      </span>
                      {STREAM_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => applyPreset(preset.names)}
                          className="whitespace-nowrap rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground select-none">
                      <Checkbox
                        checked={form.prefix_with_grade}
                        onCheckedChange={(checked) =>
                          setForm((prev) => ({
                            ...prev,
                            prefix_with_grade: checked === true,
                          }))
                        }
                      />
                      <span>Prefix with grade name</span>
                    </label>
                  </div>

                  <div className="space-y-2.5">
                    {form.streams.map((stream, index) => {
                      const enrolled = stream.id ? enrolledByClassroom.get(stream.id) ?? 0 : 0;
                      return (
                        <div key={stream.key} className="space-y-1">
                          <div className="grid grid-cols-[1fr_116px_auto] items-center gap-2.5">
                            <FloatingInput
                              id={`stream-name-${index}`}
                              aria-label={`Stream ${index + 1} name`}
                              label={`Stream ${index + 1} name`}
                              value={stream.name}
                              onChange={(event) => {
                                setFormError(null);
                                const nextVal = event.target.value;
                                setForm((prev) => ({
                                  ...prev,
                                  streams: prev.streams.map((item) =>
                                    item.key === stream.key ? { ...item, name: nextVal } : item
                                  ),
                                }));
                              }}
                              autoComplete="off"
                            />
                            <FloatingInput
                              id={`stream-capacity-${index}`}
                              aria-label={`Stream ${index + 1} capacity`}
                              label="Seats"
                              type="number"
                              min={Math.max(1, enrolled)}
                              step={1}
                              className="tabular-nums"
                              value={stream.capacity}
                              onChange={(event) => {
                                setFormError(null);
                                const nextCap = event.target.value;
                                setForm((prev) => ({
                                  ...prev,
                                  streams: prev.streams.map((item) =>
                                    item.key === stream.key ? { ...item, capacity: nextCap } : item
                                  ),
                                }));
                              }}
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-10 w-10 shrink-0 text-muted-foreground hover:text-destructive"
                              aria-label={`Remove stream ${index + 1}`}
                              disabled={enrolled > 0}
                              title={
                                enrolled > 0
                                  ? `${enrolled} active enrollment(s) — reassign students before removing`
                                  : `Remove stream ${index + 1}`
                              }
                              onClick={() => removeStreamRow(stream.key)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                          {enrolled > 0 ? (
                            <p className="text-[11px] tabular-nums text-muted-foreground">
                              {enrolled} active student{enrolled === 1 ? '' : 's'} currently seated
                              in this stream
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addStreamRow}
                      className="whitespace-nowrap shrink-0"
                    >
                      <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Add stream
                    </Button>
                    <p className="text-xs font-medium tabular-nums text-muted-foreground">
                      {form.streams.length} stream{form.streams.length === 1 ? '' : 's'} ·{' '}
                      {formatNumber(formTotalSeats)} total seats
                    </p>
                  </div>

                  {resolvedPreviewNames.length > 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Classrooms:{' '}
                      <span className="font-medium text-foreground">
                        {resolvedPreviewNames.join(', ')}
                      </span>
                    </p>
                  ) : null}
                </div>
              )}
            </div>

            <DialogFooter className="gap-2 pt-2">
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