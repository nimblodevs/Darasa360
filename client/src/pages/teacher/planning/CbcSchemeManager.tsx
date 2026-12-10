import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  copySchemeToNewDraft,
  createSchemeOfWork,
  generateLessonPlansFromScheme,
  getMondayIso,
  previewLessonPlansFromScheme,
  saveSchemeTopic,
  updateSchemeLifecycleStatus,
  updateSchemeStatus,
} from '@/lib/teacherPortalApi';
import type {
  SchemeOfWork,
  SchemeTopic,
  SchemeWeek,
  TeacherClassRoster,
  TopicDeliveryStatus,
} from '@/types/types';

export type EnrichedScheme = SchemeOfWork & {
  weeks: SchemeWeek[];
  topics: SchemeTopic[];
};

interface CbcSchemeManagerProps {
  schoolId: string;
  teacherId: string;
  canReviewSchemes: boolean;
  rosters: TeacherClassRoster[];
  gradeLevels: Array<{ id: string; name: string }>;
  schemes: EnrichedScheme[];
  selectedSchemeId: string;
  onSelectScheme: (id: string) => void;
  onRefresh: () => Promise<void>;
  onGeneratedPlans: () => void;
}

export function CbcSchemeManager({
  schoolId,
  teacherId,
  canReviewSchemes,
  rosters,
  gradeLevels,
  schemes,
  selectedSchemeId,
  onSelectScheme,
  onRefresh,
  onGeneratedPlans,
}: CbcSchemeManagerProps) {
  const [newTitle, setNewTitle] = useState('');
  const [newSubjectId, setNewSubjectId] = useState(rosters[0]?.subjects[0]?.subject_id ?? '');
  const [newGradeId, setNewGradeId] = useState(gradeLevels[0]?.id ?? '');
  const [expandedWeeks, setExpandedWeeks] = useState<Record<number, boolean>>({ 1: true, 2: true, 3: true });

  const [addTopicOpen, setAddTopicOpen] = useState(false);
  const [tWeekNo, setTWeekNo] = useState('1');
  const [tOrder, setTOrder] = useState('1');
  const [tLessons, setTLessons] = useState('1');
  const [tStrand, setTStrand] = useState('');
  const [tSubStrand, setTSubStrand] = useState('');
  const [tTopic, setTTopic] = useState('');
  const [tOutcomes, setTOutcomes] = useState('');
  const [tActivities, setTActivities] = useState('');
  const [tResources, setTResources] = useState('');
  const [tAssessment, setTAssessment] = useState('');
  const [tDeliveryStatus, setTDeliveryStatus] = useState<TopicDeliveryStatus>('PLANNED');
  const [tReason, setTReason] = useState('');
  const [savingTopic, setSavingTopic] = useState(false);

  const [termWeek1Date, setTermWeek1Date] = useState(getMondayIso(new Date().toISOString().slice(0, 10)));
  const [generating, setGenerating] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewSummary, setPreviewSummary] = useState<{
    toCreateCount: number;
    skippedCount: number;
    previewItems: Array<{ date: string; topic: string; classroomId: string }>;
  } | null>(null);

  const subjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    rosters.forEach((r) => r.subjects.forEach((s) => map.set(s.subject_id, s.subject_name)));
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [rosters]);

  const activeScheme = useMemo(
    () => schemes.find((s) => s.id === selectedSchemeId) ?? schemes[0] ?? null,
    [schemes, selectedSchemeId]
  );

  const schemeMetrics = useMemo(() => {
    if (!activeScheme) return { topics: 0, plannedLessons: 0, coveredLessons: 0, percent: 0 };
    const topics = activeScheme.topics.length;
    const plannedLessons = activeScheme.topics.reduce((s, t) => s + Number(t.lessons_allocated || 1), 0);
    const coveredLessons = activeScheme.topics
      .filter((t) => t.delivery_status === 'COVERED')
      .reduce((s, t) => s + Number(t.lessons_allocated || 1), 0);
    const percent = plannedLessons > 0 ? Math.round((coveredLessons / plannedLessons) * 100) : 0;
    return { topics, plannedLessons, coveredLessons, percent };
  }, [activeScheme]);

  const openAddTopicForWeek = (wk: number) => {
    const existingInWeek = activeScheme?.topics.filter((t) => t.week_no === wk).length ?? 0;
    setTWeekNo(String(wk));
    setTOrder(String(existingInWeek + 1));
    setTLessons('1');
    setTStrand('');
    setTSubStrand('');
    setTTopic('');
    setTOutcomes('');
    setTActivities('');
    setTResources('');
    setTAssessment('');
    setTDeliveryStatus('PLANNED');
    setTReason('');
    setAddTopicOpen(true);
  };

  const handleCreateScheme = async () => {
    if (!schoolId || !newTitle.trim() || !newSubjectId || !newGradeId) return;
    try {
      const created = await createSchemeOfWork({
        schoolId,
        teacherId,
        subjectId: newSubjectId,
        gradeLevelId: newGradeId,
        title: newTitle,
      });
      setNewTitle('');
      await onRefresh();
      onSelectScheme(created.id);
      toast.success('Scheme of work created');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create scheme');
    }
  };

  const handleSaveTopic = async () => {
    if (!activeScheme) return;
    setSavingTopic(true);
    try {
      await saveSchemeTopic({
        schoolId,
        schemeId: activeScheme.id,
        weekNo: Number(tWeekNo) || 1,
        orderInWeek: Number(tOrder) || 1,
        lessonsAllocated: Number(tLessons) || 1,
        strand: tStrand,
        subStrand: tSubStrand,
        topic: tTopic,
        specificLearningOutcomes: tOutcomes,
        suggestedActivities: tActivities,
        resources: tResources,
        assessmentMethod: tAssessment,
        deliveryStatus: tDeliveryStatus,
        statusReason: tReason,
      });
      setAddTopicOpen(false);
      await onRefresh();
      toast.success(`Saved topic to Week ${tWeekNo}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save topic');
    } finally {
      setSavingTopic(false);
    }
  };

  const handlePreviewGeneratePlans = async () => {
    if (!activeScheme) return;
    setPreviewing(true);
    try {
      const preview = await previewLessonPlansFromScheme({
        schoolId,
        teacherId,
        scheme: activeScheme,
        termStartMondayIso: termWeek1Date,
      });
      setPreviewSummary(preview);
      setPreviewOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to preview lesson plans');
    } finally {
      setPreviewing(false);
    }
  };

  const handleConfirmGeneratePlans = async () => {
    if (!activeScheme) return;
    setGenerating(true);
    try {
      const res = await generateLessonPlansFromScheme({
        schoolId,
        teacherId,
        scheme: activeScheme,
        termStartMondayIso: termWeek1Date,
      });
      setPreviewOpen(false);
      toast.success(
        `Generated ${res.createdCount} draft lesson plan(s) onto your timetable${
          res.skippedCount > 0 ? ` (${res.skippedCount} existing skipped)` : ''
        }.`
      );
      await onRefresh();
      onGeneratedPlans();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to generate lesson plans');
    } finally {
      setGenerating(false);
    }
  };

  const handleLifecycleChange = async (status: 'DRAFT' | 'APPROVED' | 'ARCHIVED') => {
    if (!activeScheme) return;
    try {
      await updateSchemeLifecycleStatus({
        schoolId,
        schemeId: activeScheme.id,
        actorId: teacherId,
        status,
      });
      await onRefresh();
      toast.success(`Scheme marked ${status === 'APPROVED' ? 'active' : status.toLowerCase()}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update lifecycle status');
    }
  };

  const maxWeeks = Math.max(
    12,
    ...(activeScheme?.topics.map((t) => t.week_no) ?? [1]),
    ...(activeScheme?.weeks.map((w) => w.week_no) ?? [1])
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Left rail: create + list */}
      <div className="space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="text-sm font-semibold text-foreground">New Scheme of Work</h2>
          <div className="mt-3 space-y-2.5">
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Form 2 Mathematics Term 3"
            />
            <Select value={newSubjectId} onValueChange={setNewSubjectId}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Subject" />
              </SelectTrigger>
              <SelectContent>
                {subjectOptions.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={newGradeId} onValueChange={setNewGradeId}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Grade / Form" />
              </SelectTrigger>
              <SelectContent>
                {gradeLevels.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleCreateScheme()}
              disabled={!newTitle.trim()}
              className="w-full"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Create scheme
            </Button>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="text-sm font-semibold text-foreground">Saved Schemes ({schemes.length})</h2>
          <div className="mt-3 space-y-2">
            {schemes.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => onSelectScheme(sc.id)}
                className={`w-full rounded-lg border p-3 text-left text-xs transition-colors ${
                  sc.id === activeScheme?.id
                    ? 'border-primary bg-primary/5'
                    : 'border-border bg-background hover:bg-muted/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">{sc.title}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {sc.status === 'APPROVED' ? 'ACTIVE' : sc.status}
                  </Badge>
                </div>
                <p className="mt-1 text-muted-foreground">
                  {sc.subject_name} · {sc.grade_level_name} · {sc.topics.length} topic(s)
                </p>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Right detail */}
      <section className="space-y-4 lg:col-span-2">
        {!activeScheme ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
            Select or create a scheme of work to map CBC topics across weeks.
          </div>
        ) : (
          <>
            {/* Top actions bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs text-muted-foreground">Week 1 Monday:</label>
                <Input
                  type="date"
                  value={termWeek1Date}
                  onChange={(e) => setTermWeek1Date(e.target.value)}
                  className="h-8 w-36 text-xs tabular-nums"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => window.print()}
                  className="h-8 px-2.5 text-xs"
                >
                  <Printer className="mr-1 h-3.5 w-3.5" />
                  Print
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handlePreviewGeneratePlans()}
                  disabled={previewing || generating || (activeScheme.topics.length === 0 && activeScheme.weeks.length === 0)}
                  className="h-8 px-2.5 text-xs"
                >
                  <Sparkles className="mr-1 h-3.5 w-3.5" />
                  {previewing ? 'Checking timetable…' : 'Generate lesson plans'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openAddTopicForWeek(1)}
                  className="h-8 px-3 text-xs"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Add topic
                </Button>
              </div>
            </div>

            {/* Scheme summary header */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Scheme of work
                  </p>
                  <h2 className="text-lg font-semibold text-foreground">{activeScheme.title}</h2>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    {activeScheme.grade_level_name} · {activeScheme.subject_name} · {schemeMetrics.topics}{' '}
                    topics · {schemeMetrics.plannedLessons} planned lessons ·{' '}
                    {schemeMetrics.coveredLessons} covered
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'DRAFT', label: 'Draft' },
                      { id: 'APPROVED', label: 'Active' },
                      { id: 'ARCHIVED', label: 'Archived' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => void handleLifecycleChange(st.id)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        activeScheme.status === st.id
                          ? 'bg-primary text-primary-foreground'
                          : 'border border-border bg-background text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                  <span>
                    {schemeMetrics.coveredLessons} of {schemeMetrics.plannedLessons} lessons delivered
                  </span>
                  <span>{schemeMetrics.percent}% of the scheme</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${schemeMetrics.percent}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const copied = await copySchemeToNewDraft({
                      schoolId,
                      sourceScheme: activeScheme,
                      teacherId,
                      newTitle: `${activeScheme.title} (Next Term Draft)`,
                    });
                    await onRefresh();
                    onSelectScheme(copied.id);
                    toast.success('Copied scheme to new draft');
                  }}
                  className="h-7 px-2.5 text-xs"
                >
                  <Copy className="mr-1 h-3 w-3" />
                  Copy to new draft
                </Button>
                {activeScheme.status === 'DRAFT' || activeScheme.status === 'RETURNED' ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={async () => {
                      await updateSchemeStatus({
                        schoolId,
                        schemeId: activeScheme.id,
                        actorId: teacherId,
                        status: 'SUBMITTED',
                      });
                      await onRefresh();
                      toast.success('Scheme submitted for HOD review');
                    }}
                    className="h-7 px-2.5 text-xs"
                  >
                    Submit for HOD review
                  </Button>
                ) : null}
                {canReviewSchemes && activeScheme.status === 'SUBMITTED' ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      onClick={async () => {
                        await updateSchemeStatus({
                          schoolId,
                          schemeId: activeScheme.id,
                          actorId: teacherId,
                          status: 'APPROVED',
                        });
                        await onRefresh();
                        toast.success('Scheme approved');
                      }}
                      className="h-7 px-2.5 text-xs"
                    >
                      <CheckCircle2 className="mr-1 h-3 w-3" />
                      Approve
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await updateSchemeStatus({
                          schoolId,
                          schemeId: activeScheme.id,
                          actorId: teacherId,
                          status: 'RETURNED',
                        });
                        await onRefresh();
                        toast.success('Scheme returned');
                      }}
                      className="h-7 px-2.5 text-xs"
                    >
                      <RotateCcw className="mr-1 h-3 w-3" />
                      Return
                    </Button>
                  </>
                ) : null}
              </div>
            </div>

            {/* Week W1..W12 Accordions */}
            <div className="space-y-3">
              {Array.from({ length: maxWeeks }, (_, idx) => idx + 1).map((wk) => {
                const wkTopics = activeScheme.topics.filter((t) => t.week_no === wk);
                const wkLessons = wkTopics.reduce((s, t) => s + Number(t.lessons_allocated || 1), 0);
                const wkCovered = wkTopics
                  .filter((t) => t.delivery_status === 'COVERED')
                  .reduce((s, t) => s + Number(t.lessons_allocated || 1), 0);
                const isOpen = expandedWeeks[wk] ?? wkTopics.length > 0;

                return (
                  <div key={wk} className="rounded-xl border border-border bg-card">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedWeeks((prev) => ({ ...prev, [wk]: !isOpen }))
                      }
                      className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-muted/20"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-bold tabular-nums text-foreground">
                          W{wk}
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            {wkTopics.length === 0
                              ? 'No topics planned'
                              : wkTopics.map((t) => t.topic).join(' · ')}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {wkTopics.length} topics · {wkCovered}/{wkLessons} lessons delivered
                          </p>
                        </div>
                      </div>
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      )}
                    </button>

                    {isOpen ? (
                      <div className="space-y-2.5 border-t border-border px-4 py-3">
                        {wkTopics.map((tp) => (
                          <div
                            key={tp.id}
                            className="rounded-lg border border-border bg-background p-3 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-xs font-medium text-muted-foreground">
                                  #{tp.order_in_week} · {tp.lessons_allocated} lesson(s)
                                  {tp.strand ? ` · ${tp.strand}` : ''}
                                  {tp.sub_strand ? ` / ${tp.sub_strand}` : ''}
                                </p>
                                <p className="text-sm font-semibold text-foreground">{tp.topic}</p>
                              </div>
                              <Badge variant="outline" className="text-[11px]">
                                {tp.delivery_status}
                              </Badge>
                            </div>
                            {tp.specific_learning_outcomes ? (
                              <p className="text-xs text-foreground/90">
                                Outcomes: {tp.specific_learning_outcomes}
                              </p>
                            ) : null}
                            {tp.suggested_activities || tp.resources ? (
                              <p className="text-xs text-muted-foreground">
                                {[
                                  tp.suggested_activities ? `Activities: ${tp.suggested_activities}` : null,
                                  tp.resources ? `Resources: ${tp.resources}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            ) : null}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => openAddTopicForWeek(wk)}
                          className="w-full rounded-lg border border-dashed border-border py-2.5 text-center text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                        >
                          + Add a topic to week {wk}
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Add Topic Modal */}
      <Dialog open={addTopicOpen} onOpenChange={setAddTopicOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add topic</DialogTitle>
            <DialogDescription>
              Topics map the curriculum to weeks. Lesson plans copy this information when you prepare them.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Week</label>
                <Select value={tWeekNo} onValueChange={setTWeekNo}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 14 }, (_, i) => String(i + 1)).map((w) => (
                      <SelectItem key={w} value={w}>
                        Week {w}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Order in week</label>
                <Input
                  type="number"
                  min={1}
                  value={tOrder}
                  onChange={(e) => setTOrder(e.target.value)}
                  className="h-9 tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Lessons</label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={tLessons}
                  onChange={(e) => setTLessons(e.target.value)}
                  className="h-9 tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Strand</label>
                <Input
                  value={tStrand}
                  onChange={(e) => setTStrand(e.target.value)}
                  placeholder="e.g. Numbers"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Sub-strand</label>
                <Input
                  value={tSubStrand}
                  onChange={(e) => setTSubStrand(e.target.value)}
                  placeholder="e.g. Fractions"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="topic-name-input" className="text-xs font-medium text-foreground">
                Topic *
              </label>
              <Input
                id="topic-name-input"
                value={tTopic}
                onChange={(e) => setTTopic(e.target.value)}
                placeholder="What is taught this week"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Specific learning outcomes
              </label>
              <Textarea
                rows={2}
                value={tOutcomes}
                onChange={(e) => setTOutcomes(e.target.value)}
                placeholder="By the end of the topic, learners should be able to…"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Suggested activities</label>
                <Textarea
                  rows={2}
                  value={tActivities}
                  onChange={(e) => setTActivities(e.target.value)}
                  placeholder="Group discussion, practice…"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Resources</label>
                <Textarea
                  rows={2}
                  value={tResources}
                  onChange={(e) => setTResources(e.target.value)}
                  placeholder="Textbooks, manipulatives…"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Assessment method</label>
              <Input
                value={tAssessment}
                onChange={(e) => setTAssessment(e.target.value)}
                placeholder="Observation, written exercise, project…"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Delivery status</label>
                <Select
                  value={tDeliveryStatus}
                  onValueChange={(v) => setTDeliveryStatus(v as TopicDeliveryStatus)}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PLANNED">Planned</SelectItem>
                    <SelectItem value="IN_PROGRESS">In progress</SelectItem>
                    <SelectItem value="COVERED">Covered</SelectItem>
                    <SelectItem value="MOVED">Moved</SelectItem>
                    <SelectItem value="SKIPPED">Skipped</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  Covered / in progress updates automatically from lesson records.
                </p>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">
                  Reason (if moved or skipped)
                </label>
                <Input
                  value={tReason}
                  onChange={(e) => setTReason(e.target.value)}
                  placeholder="e.g. Public holiday"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAddTopicOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleSaveTopic()}
              disabled={savingTopic || !tTopic.trim()}
            >
              {savingTopic ? 'Saving…' : 'Save topic'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Generation Preview Confirmation Modal */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Preview lesson plan generation</DialogTitle>
            <DialogDescription>
              Review how many draft lesson plans will be created onto your recurring timetable slots before saving.
            </DialogDescription>
          </DialogHeader>
          {previewSummary ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">New drafts</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-foreground">
                    {previewSummary.toCreateCount}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Already planned</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-muted-foreground">
                    {previewSummary.skippedCount}
                  </p>
                </div>
              </div>
              {previewSummary.previewItems.length > 0 ? (
                <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-border p-2.5">
                  {previewSummary.previewItems.slice(0, 8).map((item, idx) => (
                    <div key={`${item.date}-${idx}`} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-foreground">{item.topic}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">{item.date}</span>
                    </div>
                  ))}
                  {previewSummary.previewItems.length > 8 ? (
                    <p className="text-[11px] text-muted-foreground">
                      + {previewSummary.previewItems.length - 8} more scheduled lesson(s)
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
                  All matching timetable slots already have lesson plans for these dates.
                </p>
              )}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPreviewOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleConfirmGeneratePlans()}
              disabled={generating || !previewSummary || previewSummary.toCreateCount === 0}
            >
              {generating ? 'Generating…' : 'Confirm & generate'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
