import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Minus,
  Plus,
  Printer,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  buildDefaultFlowStages,
  listLessonPlanReviews,
  submitLessonPlanForReview,
  upsertGuidedLessonPlan,
} from '@/lib/teacherPortalApi';
import type {
  LessonFlowStage,
  LessonPlan,
  LessonPlanReview,
  SchemeOfWork,
  SchemeTopic,
  TeacherClassRoster,
  WeeklyLessonSlot,
  WorkCoveredEntry,
} from '@/types/types';

interface GuidedLessonPlanBuilderProps {
  schoolId: string;
  teacherId: string;
  rosters: TeacherClassRoster[];
  schemes: Array<SchemeOfWork & { topics: SchemeTopic[] }>;
  initialPlan: LessonPlan | null;
  initialSlot: WeeklyLessonSlot | null;
  deliveryRecord: WorkCoveredEntry | null;
  onBack: () => void;
  onSaved: (plan: LessonPlan) => Promise<void> | void;
  onOpenRecordModal: (plan: LessonPlan) => void;
}

const STAGE_COLOR_CLASSES: Record<LessonFlowStage['color'], { dot: string; bar: string; card: string }> = {
  sky: {
    dot: 'bg-sky-600 text-white',
    bar: 'bg-sky-500',
    card: 'border-sky-200 bg-sky-50/40 dark:border-sky-900/60 dark:bg-sky-950/20',
  },
  violet: {
    dot: 'bg-violet-600 text-white',
    bar: 'bg-violet-500',
    card: 'border-violet-200 bg-violet-50/40 dark:border-violet-900/60 dark:bg-violet-950/20',
  },
  emerald: {
    dot: 'bg-emerald-600 text-white',
    bar: 'bg-emerald-500',
    card: 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20',
  },
  amber: {
    dot: 'bg-amber-500 text-white',
    bar: 'bg-amber-500',
    card: 'border-amber-200 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/20',
  },
  slate: {
    dot: 'bg-slate-600 text-white',
    bar: 'bg-slate-500',
    card: 'border-slate-200 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-900/40',
  },
};

export function GuidedLessonPlanBuilder({
  schoolId,
  teacherId,
  rosters,
  schemes,
  initialPlan,
  initialSlot,
  deliveryRecord,
  onBack,
  onSaved,
  onOpenRecordModal,
}: GuidedLessonPlanBuilderProps) {
  const [planId, setPlanId] = useState<string | undefined>(initialPlan?.id || undefined);
  const [planStatus, setPlanStatus] = useState<string>(initialPlan?.status ?? 'DRAFT');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(initialPlan?.updated_at ?? null);
  const [classroomId, setClassroomId] = useState(
    initialPlan?.classroom_id ?? initialSlot?.classroom_id ?? rosters[0]?.classroom_id ?? ''
  );
  const [subjectId, setSubjectId] = useState(
    initialPlan?.subject_id ?? initialSlot?.subject_id ?? rosters[0]?.subjects[0]?.subject_id ?? ''
  );
  const [schemeTopicId, setSchemeTopicId] = useState(initialPlan?.scheme_topic_id ?? '');
  const [planDate, setPlanDate] = useState(
    initialPlan?.plan_date ?? initialSlot?.date ?? new Date().toISOString().slice(0, 10)
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(
    initialPlan?.duration_minutes ?? initialSlot?.duration_minutes ?? 40
  );
  const [title, setTitle] = useState(initialPlan?.title ?? initialPlan?.content.topic ?? '');
  const [strand, setStrand] = useState(initialPlan?.content.strand ?? '');
  const [subStrand, setSubStrand] = useState(initialPlan?.content.sub_strand ?? '');
  const [specificFocus, setSpecificFocus] = useState(initialPlan?.content.specific_focus ?? '');
  const [objectives, setObjectives] = useState(initialPlan?.content.objectives ?? '');
  const [keyInquiryQuestion, setKeyInquiryQuestion] = useState(
    initialPlan?.content.key_inquiry_question ?? ''
  );
  const [resources, setResources] = useState(initialPlan?.content.resources ?? '');
  const [assessment, setAssessment] = useState(initialPlan?.content.assessment ?? '');
  const [differentiation, setDifferentiation] = useState(initialPlan?.content.differentiation ?? '');
  const [homework, setHomework] = useState(initialPlan?.content.homework ?? '');
  const [stages, setStages] = useState<LessonFlowStage[]>(
    initialPlan?.content.flow_stages && initialPlan.content.flow_stages.length > 0
      ? initialPlan.content.flow_stages
      : buildDefaultFlowStages(initialPlan?.duration_minutes ?? initialSlot?.duration_minutes ?? 40)
  );
  const [reviews, setReviews] = useState<LessonPlanReview[]>([]);
  const [saving, setSaving] = useState(false);
  const [autoSaving, setAutoSaving] = useState(false);
  const [autoSavedLabel, setAutoSavedLabel] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!schoolId || !planId) {
      setReviews([]);
      return;
    }
    listLessonPlanReviews(schoolId, planId)
      .then(setReviews)
      .catch(() => setReviews([]));
  }, [schoolId, planId]);

  const subjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    rosters.forEach((r) => r.subjects.forEach((s) => map.set(s.subject_id, s.subject_name)));
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [rosters]);

  const topicOptions = useMemo(() => {
    const list: Array<{ id: string; label: string; topic: SchemeTopic }> = [];
    for (const sc of schemes) {
      if (subjectId && sc.subject_id !== subjectId) continue;
      for (const tp of sc.topics) {
        list.push({
          id: tp.id,
          label: `W${tp.week_no}: ${tp.topic}${tp.strand ? ` (${tp.strand})` : ''}`,
          topic: tp,
        });
      }
    }
    return list;
  }, [schemes, subjectId]);

  const totalFlowMinutes = useMemo(
    () => stages.reduce((sum, st) => sum + Math.max(0, Number(st.minutes) || 0), 0),
    [stages]
  );

  const flowDiff = durationMinutes - totalFlowMinutes;

  const stepStatus = useMemo(() => {
    const s1 = Boolean(title.trim() && classroomId && subjectId && planDate);
    const s2 = Boolean(strand.trim() && objectives.trim());
    const s3 = stages.length > 0 && flowDiff === 0;
    const s4 = Boolean(resources.trim() || assessment.trim());
    const s5 = Boolean(deliveryRecord);
    const s6 = planStatus === 'SUBMITTED' || planStatus === 'APPROVED';
    return [s1, s2, s3, s4, s5, s6];
  }, [title, classroomId, subjectId, planDate, strand, objectives, stages.length, flowDiff, resources, assessment, deliveryRecord, planStatus]);

  const readinessPercent = useMemo(() => {
    const core = [
      Boolean(title.trim()),
      Boolean(objectives.trim()),
      Boolean(strand.trim()),
      stages.length > 0 && flowDiff === 0,
      Boolean(resources.trim()),
      Boolean(assessment.trim()),
    ];
    return Math.round((core.filter(Boolean).length / core.length) * 100);
  }, [title, objectives, strand, stages.length, flowDiff, resources, assessment]);

  const handleCopyFromTopic = (topicId: string) => {
    setSchemeTopicId(topicId);
    const found = topicOptions.find((t) => t.id === topicId)?.topic;
    if (!found) return;
    if (!title.trim()) setTitle(found.topic);
    if (!strand.trim() && found.strand) setStrand(found.strand);
    if (!subStrand.trim() && found.sub_strand) setSubStrand(found.sub_strand);
    if (!objectives.trim() && found.specific_learning_outcomes) {
      setObjectives(found.specific_learning_outcomes);
    }
    if (!resources.trim() && found.resources) setResources(found.resources);
    if (!assessment.trim() && found.assessment_method) setAssessment(found.assessment_method);
    if (found.suggested_activities && stages[1] && !stages[1].notes.trim()) {
      setStages((prev) =>
        prev.map((st, idx) => (idx === 1 ? { ...st, notes: found.suggested_activities ?? '' } : st))
      );
    }
    toast.success('Copied curriculum fields from scheme topic');
  };

  const draftContent = useMemo(
    () => ({
      strand,
      sub_strand: subStrand,
      topic: title,
      specific_focus: specificFocus,
      objectives,
      key_inquiry_question: keyInquiryQuestion,
      resources,
      assessment,
      differentiation,
      homework,
      activities: stages.map((s) => `${s.label} (${s.minutes}m): ${s.notes}`).join('\n'),
      flow_stages: stages,
    }),
    [
      strand,
      subStrand,
      title,
      specificFocus,
      objectives,
      keyInquiryQuestion,
      resources,
      assessment,
      differentiation,
      homework,
      stages,
    ]
  );

  const draftSignature = useMemo(
    () =>
      JSON.stringify({
        classroomId,
        subjectId,
        schemeTopicId,
        planDate,
        durationMinutes,
        title,
        draftContent,
      }),
    [classroomId, subjectId, schemeTopicId, planDate, durationMinutes, title, draftContent]
  );

  const lastSavedSignatureRef = useRef<string>(draftSignature);

  useEffect(() => {
    if (!schoolId || !teacherId || !title.trim()) return;
    if (planStatus !== 'DRAFT' && planStatus !== 'RETURNED') return;
    if (saving || submitting) return;
    if (draftSignature === lastSavedSignatureRef.current) return;

    const timer = window.setTimeout(async () => {
      setAutoSaving(true);
      try {
        const saved = await upsertGuidedLessonPlan({
          schoolId,
          planId,
          teacherId,
          classroomId: classroomId || null,
          subjectId: subjectId || null,
          timetableEntryId: initialSlot?.timetable_entry_id ?? initialPlan?.timetable_entry_id ?? null,
          schemeTopicId: schemeTopicId || null,
          planDate,
          durationMinutes,
          title,
          content: draftContent,
        });
        lastSavedSignatureRef.current = draftSignature;
        setPlanId(saved.id);
        setPlanStatus(saved.status ?? 'DRAFT');
        setLastSavedAt(saved.updated_at);
        setAutoSavedLabel(true);
        await onSaved(saved);
      } catch {
        // Silent auto-save failure; manual Save draft surfaces toast errors
      } finally {
        setAutoSaving(false);
      }
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [
    schoolId,
    teacherId,
    planId,
    planStatus,
    classroomId,
    subjectId,
    schemeTopicId,
    planDate,
    durationMinutes,
    title,
    draftContent,
    draftSignature,
    saving,
    submitting,
    initialSlot,
    initialPlan,
    onSaved,
  ]);

  const handleSaveDraft = async (): Promise<LessonPlan | null> => {
    if (!schoolId || !teacherId) return null;
    setSaving(true);
    try {
      const saved = await upsertGuidedLessonPlan({
        schoolId,
        planId,
        teacherId,
        classroomId: classroomId || null,
        subjectId: subjectId || null,
        timetableEntryId: initialSlot?.timetable_entry_id ?? initialPlan?.timetable_entry_id ?? null,
        schemeTopicId: schemeTopicId || null,
        planDate,
        durationMinutes,
        title,
        content: draftContent,
      });
      lastSavedSignatureRef.current = draftSignature;
      setPlanId(saved.id);
      setPlanStatus(saved.status ?? 'DRAFT');
      setLastSavedAt(saved.updated_at);
      setAutoSavedLabel(false);
      const rev = await listLessonPlanReviews(schoolId, saved.id).catch(() => []);
      setReviews(rev);
      await onSaved(saved);
      toast.success('Lesson plan saved');
      return saved;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save lesson plan');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForReview = async () => {
    setSubmitting(true);
    try {
      const saved = await handleSaveDraft();
      const targetId = saved?.id ?? planId;
      if (!targetId) return;
      const updated = await submitLessonPlanForReview({
        schoolId,
        lessonPlanId: targetId,
        actorId: teacherId,
      });
      setPlanStatus(updated.status ?? 'SUBMITTED');
      const rev = await listLessonPlanReviews(schoolId, targetId).catch(() => []);
      setReviews(rev);
      await onSaved(updated);
      toast.success('Lesson plan submitted for HOD review');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit lesson plan');
    } finally {
      setSubmitting(false);
    }
  };

  const moveStage = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= stages.length) return;
    setStages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const addCustomStage = () => {
    setStages((prev) => [
      ...prev,
      {
        id: `stage-${Date.now()}`,
        label: 'Custom activity',
        minutes: Math.max(5, flowDiff > 0 ? flowDiff : 5),
        notes: '',
        color: 'slate',
      },
    ]);
  };

  const activeClassName = rosters.find((r) => r.classroom_id === classroomId)?.classroom_name ?? 'Class';
  const activeSubjectName = subjectOptions.find((s) => s.id === subjectId)?.name ?? 'Subject';

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex items-center gap-3">
          <Button type="button" size="sm" variant="ghost" onClick={onBack} className="h-8 px-2 text-xs">
            <ArrowLeft className="mr-1 h-3.5 w-3.5" />
            Back to weekly workspace
          </Button>
          <span className="text-xs text-muted-foreground tabular-nums">
            {autoSaving
              ? 'Auto-saving…'
              : lastSavedAt
                ? `${autoSavedLabel ? 'Auto-saved' : 'Saved'} ${new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                : 'Unsaved draft'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="text-[11px]">
            {planStatus}
          </Badge>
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
            onClick={() => void handleSaveDraft()}
            disabled={saving || !title.trim()}
            className="h-8 px-3 text-xs"
          >
            <Save className="mr-1 h-3.5 w-3.5" />
            {saving ? 'Saving…' : 'Save draft'}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleSubmitForReview()}
            disabled={submitting || saving || !title.trim()}
            className="h-8 px-3 text-xs"
          >
            <Send className="mr-1 h-3.5 w-3.5" />
            {submitting ? 'Submitting…' : 'Submit for review'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Left Sticky Lesson Journey Rail */}
        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Lesson journey
            </p>
            <ol className="mt-3 space-y-2.5">
              {[
                { label: 'Lesson details', anchor: '#lp-step-1' },
                { label: 'Curriculum alignment', anchor: '#lp-step-2' },
                { label: 'Lesson flow', anchor: '#lp-step-3' },
                { label: 'Assessment & resources', anchor: '#lp-step-4' },
                { label: 'Post-lesson reflection', anchor: '#lp-step-5' },
                { label: 'Review history', anchor: '#lp-step-6' },
              ].map((st, idx) => (
                <li key={st.label}>
                  <a
                    href={st.anchor}
                    className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium text-foreground hover:bg-muted/40"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                          stepStatus[idx]
                            ? 'bg-emerald-600 text-white'
                            : 'border border-border bg-background text-muted-foreground'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      {st.label}
                    </span>
                    {stepStatus[idx] ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : null}
                  </a>
                </li>
              ))}
            </ol>

            {/* Readiness Ring */}
            <div className="mt-5 flex items-center gap-3 border-t border-border pt-4">
              <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
                <svg className="h-12 w-12 -rotate-90" viewBox="0 0 36 36">
                  <circle
                    cx="18"
                    cy="18"
                    r="15.915"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    className="text-muted/30"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r="15.915"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeDasharray={`${readinessPercent}, 100`}
                    className="text-primary"
                  />
                </svg>
                <span className="absolute text-[11px] font-bold tabular-nums text-foreground">
                  {readinessPercent}%
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-foreground">Plan readiness</p>
                <p className="text-[11px] text-muted-foreground">
                  {readinessPercent === 100 ? 'Ready for HOD review' : 'Complete core steps'}
                </p>
              </div>
            </div>
          </div>
        </aside>

        {/* Main 6-Step Content */}
        <div className="space-y-6 lg:col-span-3">
          {/* Forest Header Banner + Duration Stepper */}
          <div className="rounded-xl bg-[#146343] p-5 text-white">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wider text-emerald-100/80">
                  {activeSubjectName} · {activeClassName} · {planDate}
                  {initialSlot ? ` · ${initialSlot.period_name} (${initialSlot.start_time}–${initialSlot.end_time})` : ''}
                </p>
                <h2 className="text-xl font-semibold">
                  {title.trim() || 'Untitled Lesson Plan'}
                </h2>
              </div>
              <div className="flex flex-col items-end gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5">
                  <Clock className="h-3.5 w-3.5 text-emerald-100" />
                  <button
                    type="button"
                    aria-label="Decrease duration"
                    onClick={() => setDurationMinutes((d) => Math.max(15, d - 5))}
                    className="rounded p-0.5 hover:bg-white/20"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-1.5 text-sm font-semibold tabular-nums">
                    {durationMinutes} min
                  </span>
                  <button
                    type="button"
                    aria-label="Increase duration"
                    onClick={() => setDurationMinutes((d) => Math.min(180, d + 5))}
                    className="rounded p-0.5 hover:bg-white/20"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  {[30, 35, 40, 60, 80].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDurationMinutes(preset)}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors ${
                        durationMinutes === preset
                          ? 'bg-white text-[#146343]'
                          : 'bg-white/10 text-emerald-50 hover:bg-white/20'
                      }`}
                    >
                      {preset}&apos;
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Step 1: Lesson details */}
          <section id="lp-step-1" className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                Step 1 {stepStatus[0] ? '· Done' : ''}
              </p>
              <h3 className="text-base font-semibold text-foreground">Lesson details</h3>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Class stream</label>
                <Select value={classroomId} onValueChange={setClassroomId}>
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Choose stream" />
                  </SelectTrigger>
                  <SelectContent>
                    {rosters.map((r) => (
                      <SelectItem key={r.classroom_id} value={r.classroom_id}>
                        {r.classroom_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Subject</label>
                <Select value={subjectId} onValueChange={setSubjectId}>
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Choose subject" />
                  </SelectTrigger>
                  <SelectContent>
                    {subjectOptions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Lesson date</label>
                <Input
                  type="date"
                  value={planDate}
                  onChange={(e) => setPlanDate(e.target.value)}
                  className="h-9 tabular-nums"
                />
              </div>
            </div>
            {topicOptions.length > 0 ? (
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">
                  Link & copy from Scheme of Work topic (optional)
                </label>
                <Select value={schemeTopicId || 'NONE'} onValueChange={(v) => v !== 'NONE' && handleCopyFromTopic(v)}>
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Choose a scheme topic to prefill…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Manual entry (unlinked)</SelectItem>
                    {topicOptions.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className="space-y-1">
              <label htmlFor="guided-lp-title" className="text-xs font-medium text-foreground">
                Lesson topic / title *
              </label>
              <Input
                id="guided-lp-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Solving Quadratic Equations by Factorization"
              />
            </div>
          </section>

          {/* Step 2: Curriculum alignment */}
          <section id="lp-step-2" className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                Step 2 {stepStatus[1] ? '· Done' : ''}
              </p>
              <h3 className="text-base font-semibold text-foreground">Curriculum alignment</h3>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Strand</label>
                <Input
                  value={strand}
                  onChange={(e) => setStrand(e.target.value)}
                  placeholder="e.g. Algebra"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Sub-strand</label>
                <Input
                  value={subStrand}
                  onChange={(e) => setSubStrand(e.target.value)}
                  placeholder="e.g. Quadratic expressions"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Specific focus</label>
                <Input
                  value={specificFocus}
                  onChange={(e) => setSpecificFocus(e.target.value)}
                  placeholder="e.g. Factoring monic quadratics"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Specific learning outcomes
              </label>
              <Textarea
                rows={2}
                value={objectives}
                onChange={(e) => setObjectives(e.target.value)}
                placeholder="By the end of the lesson, the learner should be able to…"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Key inquiry question</label>
              <Input
                value={keyInquiryQuestion}
                onChange={(e) => setKeyInquiryQuestion(e.target.value)}
                placeholder="How do we verify the roots of a quadratic expression?"
              />
            </div>
          </section>

          {/* Step 3: Lesson flow */}
          <section id="lp-step-3" className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Step 3 {stepStatus[2] ? '· Done' : ''}
                </p>
                <h3 className="text-base font-semibold text-foreground">Lesson flow</h3>
                <p className="text-xs text-muted-foreground">How the lesson unfolds, minute by minute.</p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={addCustomStage} className="h-8 text-xs">
                <Plus className="mr-1 h-3.5 w-3.5" />
                Custom activity
              </Button>
            </div>

            {/* Proportional stacked timing bar */}
            <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-2">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                {stages.map((st) => {
                  const pct = durationMinutes > 0 ? Math.max(4, (st.minutes / durationMinutes) * 100) : 25;
                  return (
                    <div
                      key={st.id}
                      style={{ width: `${pct}%` }}
                      className={`h-full border-r border-background last:border-r-0 ${STAGE_COLOR_CLASSES[st.color].bar}`}
                      title={`${st.label}: ${st.minutes} min`}
                    />
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span
                  className={
                    flowDiff === 0
                      ? 'font-medium text-emerald-700 dark:text-emerald-300'
                      : 'font-medium text-amber-700 dark:text-amber-300'
                  }
                >
                  {flowDiff === 0
                    ? 'Perfectly timed'
                    : flowDiff > 0
                      ? `${flowDiff} min unallocated`
                      : `${Math.abs(flowDiff)} min over scheduled duration`}
                </span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {totalFlowMinutes} / {durationMinutes} min
                </span>
              </div>
            </div>

            {/* Editable stage rows */}
            <div className="space-y-3">
              {stages.map((st, idx) => {
                const startMin = stages
                  .slice(0, idx)
                  .reduce((sum, prev) => sum + Math.max(0, Number(prev.minutes) || 0), 0);
                const endMin = startMin + Math.max(0, Number(st.minutes) || 0);
                const palette = STAGE_COLOR_CLASSES[st.color];

                return (
                  <div key={st.id} className={`rounded-xl border p-4 space-y-2.5 ${palette.card}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${palette.dot}`}
                        >
                          {idx + 1}
                        </span>
                        <Input
                          value={st.label}
                          onChange={(e) =>
                            setStages((prev) =>
                              prev.map((item) =>
                                item.id === st.id ? { ...item, label: e.target.value } : item
                              )
                            )
                          }
                          className="h-8 w-52 bg-background text-sm font-semibold"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5">
                          <Input
                            type="number"
                            min={1}
                            max={180}
                            value={st.minutes}
                            onChange={(e) => {
                              const nextVal = Math.max(1, Number(e.target.value) || 0);
                              setStages((prev) =>
                                prev.map((item) =>
                                  item.id === st.id ? { ...item, minutes: nextVal } : item
                                )
                              );
                            }}
                            className="h-6 w-14 border-0 p-0 text-center text-xs font-semibold tabular-nums shadow-none focus-visible:ring-0"
                          />
                          <span className="text-[11px] text-muted-foreground">min</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => moveStage(idx, -1)}
                          disabled={idx === 0}
                          className="rounded p-1 text-muted-foreground hover:bg-background disabled:opacity-40"
                          aria-label={`Move ${st.label} up`}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveStage(idx, 1)}
                          disabled={idx === stages.length - 1}
                          className="rounded p-1 text-muted-foreground hover:bg-background disabled:opacity-40"
                          aria-label={`Move ${st.label} down`}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        {stages.length > 1 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setStages((prev) => prev.filter((item) => item.id !== st.id))
                            }
                            className="rounded p-1 text-muted-foreground hover:bg-background hover:text-red-600"
                            aria-label={`Remove ${st.label}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <Textarea
                      rows={2}
                      value={st.notes}
                      onChange={(e) =>
                        setStages((prev) =>
                          prev.map((item) =>
                            item.id === st.id ? { ...item, notes: e.target.value } : item
                          )
                        )
                      }
                      placeholder="What the teacher and learners do…"
                      className="bg-background text-xs"
                    />
                    <p className="text-[11px] font-mono uppercase tracking-wide text-muted-foreground tabular-nums">
                      Minute {startMin} → {endMin}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Step 4: Assessment & resources */}
          <section id="lp-step-4" className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                Step 4 {stepStatus[3] ? '· Done' : ''}
              </p>
              <h3 className="text-base font-semibold text-foreground">Assessment & resources</h3>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Teaching resources</label>
                <Textarea
                  rows={2}
                  value={resources}
                  onChange={(e) => setResources(e.target.value)}
                  placeholder="Textbooks, apparatus, manila charts, worked sheets…"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Assessment</label>
                <Textarea
                  rows={2}
                  value={assessment}
                  onChange={(e) => setAssessment(e.target.value)}
                  placeholder="Oral questioning, exit ticket, written exercise…"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Differentiation / support</label>
                <Textarea
                  rows={2}
                  value={differentiation}
                  onChange={(e) => setDifferentiation(e.target.value)}
                  placeholder="Support for emerging learners and extension tasks…"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Homework / extension</label>
                <Textarea
                  rows={2}
                  value={homework}
                  onChange={(e) => setHomework(e.target.value)}
                  placeholder="Exercises or reading assigned after the lesson…"
                />
              </div>
            </div>
          </section>

          {/* Step 5: Post-lesson reflection */}
          <section id="lp-step-5" className="rounded-xl border border-border bg-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Step 5 {stepStatus[4] ? '· Recorded' : ''}
                </p>
                <h3 className="text-base font-semibold text-foreground">Post-lesson reflection</h3>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  const saved = planId ? initialPlan : await handleSaveDraft();
                  const target: LessonPlan = saved ?? {
                    id: planId ?? 'draft',
                    tenant_id: schoolId,
                    teacher_id: teacherId,
                    classroom_id: classroomId,
                    subject_id: subjectId,
                    scheme_week_id: null,
                    scheme_topic_id: schemeTopicId || null,
                    timetable_entry_id: initialSlot?.timetable_entry_id ?? null,
                    plan_date: planDate,
                    duration_minutes: durationMinutes,
                    status: 'DRAFT',
                    title,
                    content: { objectives },
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                  };
                  onOpenRecordModal(target);
                }}
              >
                <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
                Record lesson
              </Button>
            </div>
            {deliveryRecord ? (
              <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs space-y-1">
                <p className="font-semibold text-foreground">
                  Outcome: {deliveryRecord.outcome_status ?? 'TAUGHT'} ·{' '}
                  {deliveryRecord.covered_date}
                  {deliveryRecord.carry_forward ? ' · Carry-forward flagged' : ''}
                </p>
                <p className="text-foreground">{deliveryRecord.topic_covered}</p>
                {deliveryRecord.challenges ? (
                  <p className="text-muted-foreground">Challenges: {deliveryRecord.challenges}</p>
                ) : null}
                {deliveryRecord.follow_up ? (
                  <p className="text-muted-foreground">Follow-up: {deliveryRecord.follow_up}</p>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                After teaching this period, record attendance present, achieved outcomes, and any unfinished topics to carry forward.
              </p>
            )}
          </section>

          {/* Step 6: Review history */}
          <section id="lp-step-6" className="rounded-xl border border-border bg-card p-5 space-y-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                Step 6 · Audit trail
              </p>
              <h3 className="text-base font-semibold text-foreground">Review history</h3>
            </div>
            {reviews.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Save or submit this lesson plan to log preparation and HOD review milestones.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {reviews.map((rev) => (
                  <li key={rev.id} className="flex items-start justify-between gap-3 py-2 text-xs">
                    <div>
                      <span className="font-semibold text-foreground">{rev.actor_name}</span>{' '}
                      <span className="text-muted-foreground">
                        {rev.action.toLowerCase()} this plan
                      </span>
                      {rev.comment ? (
                        <p className="mt-0.5 text-foreground/90">{rev.comment}</p>
                      ) : null}
                    </div>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {new Date(rev.created_at).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
