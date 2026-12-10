import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Send,
  ShieldCheck,
  Sparkles,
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
import { StatCard } from '@/components/common/StatCard';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { fetchTeacherClassRosters } from '@/lib/portalsApi';
import { supabase } from '@/lib/supabase';
import {
  addDaysIso,
  getMondayIso,
  getTeacherScope,
  getWeeklyLessonSlots,
  listLessonPlans,
  listSchemesWithTopics,
  listWorkCovered,
  recordWorkCovered,
  saveLessonPlan,
} from '@/lib/teacherPortalApi';
import type {
  LessonPlan,
  TeacherClassRoster,
  TeacherScope,
  WeeklyLessonSlot,
  WorkCoveredEntry,
} from '@/types/types';
import { TeacherWorkspaceShell } from './TeacherWorkspaceShell';
import { CbcSchemeManager, type EnrichedScheme } from './planning/CbcSchemeManager';
import { GuidedLessonPlanBuilder } from './planning/GuidedLessonPlanBuilder';
import { HodSupervisionTab } from './planning/HodSupervisionTab';
import { RecordLessonModal, type RecordLessonTarget } from './planning/RecordLessonModal';

type PlanningTab = 'this-week' | 'schemes' | 'lessons' | 'covered' | 'supervision';

export default function TeacherPlanningPage() {
  const {
    tenant,
    branches,
    scopedBranches,
    currentBranchId,
    activeTeacherId,
    isAdmin,
    isPlatformAdmin,
  } = useWorkspace();
  const { profile } = useAuth();
  const supervisionBranches = useMemo(
    () => (scopedBranches && scopedBranches.length > 0 ? scopedBranches : branches ?? []),
    [scopedBranches, branches]
  );

  const [tab, setTab] = useState<PlanningTab>('this-week');
  const [weekStartIso, setWeekStartIso] = useState(() =>
    getMondayIso(new Date().toISOString().slice(0, 10))
  );
  const [selectedDay, setSelectedDay] = useState<string>('ALL');

  const [rosters, setRosters] = useState<TeacherClassRoster[]>([]);
  const [scope, setScope] = useState<TeacherScope | null>(null);
  const [gradeLevels, setGradeLevels] = useState<Array<{ id: string; name: string }>>([]);
  const [schemes, setSchemes] = useState<EnrichedScheme[]>([]);
  const [selectedSchemeId, setSelectedSchemeId] = useState('');
  const [lessonPlans, setLessonPlans] = useState<LessonPlan[]>([]);
  const [weeklySlots, setWeeklySlots] = useState<WeeklyLessonSlot[]>([]);
  const [workCovered, setWorkCovered] = useState<WorkCoveredEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingGuided, setEditingGuided] = useState<{
    plan: LessonPlan | null;
    slot: WeeklyLessonSlot | null;
  } | null>(null);

  const [recordTarget, setRecordTarget] = useState<RecordLessonTarget | null>(null);
  const [recordOpen, setRecordOpen] = useState(false);

  const [lpClassroomId, setLpClassroomId] = useState('');
  const [lpSubjectId, setLpSubjectId] = useState('');
  const [lpDate, setLpDate] = useState(new Date().toISOString().slice(0, 10));
  const [lpTitle, setLpTitle] = useState('');
  const [lpObjectives, setLpObjectives] = useState('');
  const [lpActivities, setLpActivities] = useState('');

  const [wcClassroomId, setWcClassroomId] = useState('');
  const [wcSubjectId, setWcSubjectId] = useState('');
  const [wcDate, setWcDate] = useState(new Date().toISOString().slice(0, 10));
  const [wcTopic, setWcTopic] = useState('');
  const [wcNotes, setWcNotes] = useState('');

  const schoolId = tenant?.id ?? '';
  const teacherId = activeTeacherId ?? profile?.id ?? '';

  const loadAll = useCallback(async () => {
    if (!schoolId || !teacherId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [r, sc, glRes, schList, lpList, wcList, weekData] = await Promise.all([
        fetchTeacherClassRosters({
          schoolId,
          teacherId,
          includeAllForAdmin: (isAdmin || isPlatformAdmin) && teacherId === profile?.id,
        }),
        getTeacherScope({ schoolId, staffId: teacherId, isAdmin: isAdmin || isPlatformAdmin }),
        supabase.from('grade_levels').select('id, name').eq('tenant_id', schoolId),
        listSchemesWithTopics(schoolId),
        listLessonPlans(schoolId, teacherId),
        listWorkCovered(schoolId),
        getWeeklyLessonSlots({ schoolId, teacherId, weekStartIso }),
      ]);
      setRosters(r);
      setScope(sc);
      const gls = (glRes.data ?? []) as Array<{ id: string; name: string }>;
      setGradeLevels(gls);
      setSchemes(schList);
      setLessonPlans(lpList);
      setWorkCovered(wcList);
      setWeeklySlots(weekData.slots);

      if (schList.length > 0) {
        setSelectedSchemeId((prev) =>
          prev && schList.some((s) => s.id === prev) ? prev : schList[0].id
        );
      }
      if (r.length > 0) {
        setLpClassroomId((prev) => prev || r[0].classroom_id);
        setWcClassroomId((prev) => prev || r[0].classroom_id);
        const firstSubj = r[0].subjects[0]?.subject_id ?? '';
        setLpSubjectId((prev) => prev || firstSubj);
        setWcSubjectId((prev) => prev || firstSubj);
      }
    } finally {
      setLoading(false);
    }
  }, [schoolId, teacherId, isAdmin, isPlatformAdmin, profile?.id, weekStartIso]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const subjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    rosters.forEach((r) => r.subjects.forEach((s) => map.set(s.subject_id, s.subject_name)));
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [rosters]);

  const canSupervise = Boolean(
    isAdmin ||
      isPlatformAdmin ||
      scope?.roles.includes('HOD') ||
      scope?.roles.includes('EXAMS_OFFICER')
  );

  const weeklyStats = useMemo(() => {
    const scheduled = weeklySlots.length;
    const prepared = weeklySlots.filter((s) => Boolean(s.plan)).length;
    const preparedPct = scheduled > 0 ? Math.round((prepared / scheduled) * 100) : 0;
    const toRecord = weeklySlots.filter((s) => s.is_past_unrecorded).length;
    const inReview = weeklySlots.filter((s) => s.plan?.status === 'SUBMITTED').length;
    return { scheduled, prepared, preparedPct, toRecord, inReview };
  }, [weeklySlots]);

  const dayTabs = useMemo(() => {
    const days = [
      { key: 'MONDAY', label: 'Mon', offset: 0 },
      { key: 'TUESDAY', label: 'Tue', offset: 1 },
      { key: 'WEDNESDAY', label: 'Wed', offset: 2 },
      { key: 'THURSDAY', label: 'Thu', offset: 3 },
      { key: 'FRIDAY', label: 'Fri', offset: 4 },
    ];
    return days.map((d) => {
      const date = addDaysIso(weekStartIso, d.offset);
      const daySlots = weeklySlots.filter((s) => s.day_of_week === d.key);
      return {
        ...d,
        date,
        total: daySlots.length,
        prepared: daySlots.filter((s) => Boolean(s.plan)).length,
        recorded: daySlots.filter((s) => Boolean(s.delivery)).length,
      };
    });
  }, [weekStartIso, weeklySlots]);

  const visibleWeeklySlots = useMemo(
    () =>
      selectedDay === 'ALL'
        ? weeklySlots
        : weeklySlots.filter((s) => s.day_of_week === selectedDay),
    [weeklySlots, selectedDay]
  );

  const handleSaveLessonPlan = async () => {
    if (!schoolId || !lpTitle.trim()) return;
    try {
      await saveLessonPlan({
        schoolId,
        teacherId,
        classroomId: lpClassroomId || null,
        subjectId: lpSubjectId || null,
        planDate: lpDate,
        title: lpTitle,
        content: {
          objectives: lpObjectives,
          activities: lpActivities,
        },
      });
      setLpTitle('');
      setLpObjectives('');
      setLpActivities('');
      await loadAll();
      toast.success('Lesson plan saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save lesson plan');
    }
  };

  const handleRecordWorkCovered = async () => {
    if (!schoolId || !wcClassroomId || !wcSubjectId || !wcTopic.trim()) return;
    try {
      await recordWorkCovered({
        schoolId,
        teacherId,
        classroomId: wcClassroomId,
        subjectId: wcSubjectId,
        coveredDate: wcDate,
        topicCovered: wcTopic,
        notes: wcNotes,
      });
      setWcTopic('');
      setWcNotes('');
      await loadAll();
      toast.success('Record of work covered logged');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to log work covered');
    }
  };

  const openBuilderForSlot = (slot: WeeklyLessonSlot) => {
    const prefillPlan: LessonPlan | null = slot.plan
      ? slot.plan
      : slot.carried_forward_prompt
        ? {
            id: '',
            tenant_id: schoolId,
            teacher_id: teacherId,
            classroom_id: slot.classroom_id,
            subject_id: slot.subject_id,
            scheme_week_id: null,
            scheme_topic_id: null,
            timetable_entry_id: slot.timetable_entry_id,
            plan_date: slot.date,
            duration_minutes: slot.duration_minutes,
            status: 'DRAFT',
            title: `Continue: ${slot.carried_forward_prompt.topic_covered}`,
            content: {
              topic: `Continue: ${slot.carried_forward_prompt.topic_covered}`,
              objectives: slot.carried_forward_prompt.follow_up ?? '',
            },
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }
        : null;

    setEditingGuided({
      plan: prefillPlan,
      slot,
    });
  };

  const openRecordModalForSlot = (slot: WeeklyLessonSlot) => {
    setRecordTarget({
      classroomId: slot.classroom_id,
      classroomName: slot.classroom_name,
      subjectId: slot.subject_id,
      subjectName: slot.subject_name,
      date: slot.date,
      timetableEntryId: slot.timetable_entry_id,
      lessonPlanId: slot.plan?.id ?? null,
      schemeWeekId: slot.plan?.scheme_week_id ?? null,
      schemeTopicId: slot.plan?.scheme_topic_id ?? null,
      defaultTopic: slot.plan?.title ?? slot.carried_forward_prompt?.topic_covered ?? '',
      carriedFromId: slot.carried_forward_prompt?.work_covered_id ?? null,
    });
    setRecordOpen(true);
  };

  const tabItems: Array<{ id: PlanningTab; label: string; icon: typeof ClipboardList }> = [
    { id: 'this-week', label: 'This Week', icon: CalendarDays },
    { id: 'schemes', label: 'Schemes of Work', icon: ClipboardList },
    { id: 'lessons', label: 'Lesson Plans', icon: FileText },
    { id: 'covered', label: 'Work Covered', icon: BookOpenCheck },
    ...(canSupervise
      ? [{ id: 'supervision' as const, label: 'Supervision', icon: ShieldCheck }]
      : []),
  ];

  return (
    <TeacherWorkspaceShell
      title="Planning: Schemes, Lesson Plans & Work Covered"
      description="Prepare timetable-linked weekly lesson plans, map CBC scheme topics, record delivery with carry-forward, and review department plans."
      actions={
        <div className="inline-flex flex-wrap items-center rounded-lg border border-border bg-card p-0.5">
          {tabItems.map((item) => {
            const Icon = item.icon;
            return (
              <Button
                key={item.id}
                type="button"
                size="sm"
                variant={tab === item.id && !editingGuided ? 'secondary' : 'ghost'}
                onClick={() => {
                  setEditingGuided(null);
                  setTab(item.id);
                }}
                className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
              >
                <Icon className="mr-1 h-3.5 w-3.5" />
                {item.label}
              </Button>
            );
          })}
        </div>
      }
    >
      {loading ? (
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading teaching planning workspace…
        </div>
      ) : editingGuided ? (
        <GuidedLessonPlanBuilder
          schoolId={schoolId}
          teacherId={teacherId}
          rosters={rosters}
          schemes={schemes}
          initialPlan={editingGuided.plan}
          initialSlot={editingGuided.slot}
          deliveryRecord={editingGuided.slot?.delivery ?? null}
          onBack={() => setEditingGuided(null)}
          onSaved={async () => {
            await loadAll();
          }}
          onOpenRecordModal={(plan) => {
            const clsName =
              rosters.find((r) => r.classroom_id === plan.classroom_id)?.classroom_name ?? 'Class';
            const subName =
              subjectOptions.find((s) => s.id === plan.subject_id)?.name ?? 'Subject';
            setRecordTarget({
              classroomId: plan.classroom_id ?? rosters[0]?.classroom_id ?? '',
              classroomName: clsName,
              subjectId: plan.subject_id ?? subjectOptions[0]?.id ?? '',
              subjectName: subName,
              date: plan.plan_date,
              timetableEntryId: plan.timetable_entry_id ?? null,
              lessonPlanId: plan.id !== 'draft' ? plan.id : null,
              schemeWeekId: plan.scheme_week_id ?? null,
              schemeTopicId: plan.scheme_topic_id ?? null,
              defaultTopic: plan.title,
            });
            setRecordOpen(true);
          }}
        />
      ) : tab === 'this-week' ? (
        <div className="space-y-6">
          {/* Week Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Weekly timetable hub
              </p>
              <h2 className="text-base font-semibold text-foreground tabular-nums">
                {weekStartIso} – {addDaysIso(weekStartIso, 4)}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-lg border border-border bg-background px-1 py-0.5">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setWeekStartIso((w) => addDaysIso(w, -7))}
                  className="h-7 w-7 p-0"
                  aria-label="Previous week"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="px-2.5 text-xs font-medium tabular-nums text-foreground">
                  Wk of {weekStartIso}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setWeekStartIso((w) => addDaysIso(w, 7))}
                  className="h-7 w-7 p-0"
                  aria-label="Next week"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setWeekStartIso(getMondayIso(new Date().toISOString().slice(0, 10)))}
                className="h-8 text-xs"
              >
                Today
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setEditingGuided({ plan: null, slot: null })}
                className="h-8 text-xs"
              >
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                Guided lesson builder
              </Button>
            </div>
          </div>

          {/* 4 KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Scheduled"
              value={weeklyStats.scheduled}
              hint="Timetable lessons this week"
              icon={CalendarDays}
            />
            <StatCard
              label="Prepared"
              value={`${weeklyStats.preparedPct}%`}
              hint={`${weeklyStats.prepared} of ${weeklyStats.scheduled} periods planned`}
              icon={BookOpen}
            />
            <StatCard
              label="To Record"
              value={weeklyStats.toRecord}
              hint="Past periods needing reflection"
              icon={ClipboardCheck}
            />
            <StatCard
              label="In Review"
              value={weeklyStats.inReview}
              hint="Awaiting HOD approval"
              icon={Send}
            />
          </div>

          {/* Day filter pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDay('ALL')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                selectedDay === 'ALL'
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-foreground hover:bg-muted/30'
              }`}
            >
              All week ({weeklySlots.length})
            </button>
            {dayTabs.map((d) => (
              <button
                key={d.key}
                type="button"
                onClick={() => setSelectedDay(d.key)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                  selectedDay === d.key
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-foreground hover:bg-muted/30'
                }`}
              >
                {d.label} · {d.date.slice(5)} ({d.prepared}/{d.total})
              </button>
            ))}
          </div>

          {/* Timetable Slot List */}
          <div className="rounded-xl border border-border bg-card">
            {visibleWeeklySlots.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm font-medium text-foreground">
                  No scheduled lessons found for this selection.
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Use the Guided lesson builder or Scheme of Work generator to create plans.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {visibleWeeklySlots.map((slot) => (
                  <div key={slot.slot_key} className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs tabular-nums text-muted-foreground">
                            {slot.date} · {slot.start_time}–{slot.end_time} ({slot.duration_minutes}m)
                          </span>
                          {slot.is_cover ? (
                            <Badge variant="outline" className="text-[10px]">
                              Cover
                            </Badge>
                          ) : null}
                          {slot.plan ? (
                            <Badge variant="outline" className="text-[10px]">
                              Plan: {slot.plan.status ?? 'DRAFT'}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] text-amber-700">
                              Unplanned
                            </Badge>
                          )}
                          {slot.delivery ? (
                            <Badge variant="secondary" className="text-[10px]">
                              Recorded ({slot.delivery.outcome_status ?? 'TAUGHT'})
                            </Badge>
                          ) : slot.is_past_unrecorded ? (
                            <Badge variant="outline" className="text-[10px] text-amber-700">
                              Needs record
                            </Badge>
                          ) : null}
                        </div>

                        <p className="text-sm font-semibold text-foreground">
                          {slot.subject_name} · {slot.classroom_name}
                          {slot.plan ? ` — ${slot.plan.title}` : ''}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {slot.period_name} · {slot.room_name ?? 'Classroom'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant={slot.plan ? 'outline' : 'default'}
                          onClick={() => openBuilderForSlot(slot)}
                          className="h-8 px-3 text-xs whitespace-nowrap shrink-0"
                        >
                          {slot.plan ? 'Open plan' : 'Prepare'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openRecordModalForSlot(slot)}
                          className="h-8 px-3 text-xs whitespace-nowrap shrink-0"
                        >
                          <ClipboardCheck className="mr-1 h-3.5 w-3.5" />
                          {slot.delivery ? 'Log follow-up' : 'Record'}
                        </Button>
                      </div>
                    </div>

                    {slot.carried_forward_prompt ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300/70 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                        <span className="flex items-center gap-1.5">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          Carried from {slot.carried_forward_prompt.from_date}:{' '}
                          <strong>{slot.carried_forward_prompt.topic_covered}</strong>
                          {slot.carried_forward_prompt.follow_up
                            ? ` — ${slot.carried_forward_prompt.follow_up}`
                            : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => openBuilderForSlot(slot)}
                          className="font-semibold underline whitespace-nowrap"
                        >
                          Prepare continuation
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : tab === 'schemes' ? (
        <CbcSchemeManager
          schoolId={schoolId}
          teacherId={teacherId}
          canReviewSchemes={canSupervise}
          rosters={rosters}
          gradeLevels={gradeLevels}
          schemes={schemes}
          selectedSchemeId={selectedSchemeId}
          onSelectScheme={setSelectedSchemeId}
          onRefresh={loadAll}
          onGeneratedPlans={() => setTab('this-week')}
        />
      ) : tab === 'lessons' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-foreground">Create Lesson Plan</h2>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setEditingGuided({ plan: null, slot: null })}
                className="h-7 px-2 text-xs"
              >
                <Sparkles className="mr-1 h-3 w-3" />
                Guided builder
              </Button>
            </div>
            <div className="mt-4 space-y-3">
              <Select value={lpClassroomId} onValueChange={setLpClassroomId}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Class stream" />
                </SelectTrigger>
                <SelectContent>
                  {rosters.map((r) => (
                    <SelectItem key={r.classroom_id} value={r.classroom_id}>
                      {r.classroom_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={lpSubjectId} onValueChange={setLpSubjectId}>
                <SelectTrigger className="h-9">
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
              <Input
                type="date"
                value={lpDate}
                onChange={(e) => setLpDate(e.target.value)}
                className="tabular-nums"
              />
              <Input
                value={lpTitle}
                onChange={(e) => setLpTitle(e.target.value)}
                placeholder="Lesson title"
              />
              <Textarea
                rows={2}
                value={lpObjectives}
                onChange={(e) => setLpObjectives(e.target.value)}
                placeholder="Learning objectives..."
              />
              <Textarea
                rows={2}
                value={lpActivities}
                onChange={(e) => setLpActivities(e.target.value)}
                placeholder="Classroom activities & recap..."
              />
              <Button
                type="button"
                size="sm"
                onClick={() => void handleSaveLessonPlan()}
                disabled={!lpTitle.trim()}
              >
                Save lesson plan
              </Button>
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card lg:col-span-2">
            <div className="border-b border-border px-5 py-4">
              <h2 className="text-base font-semibold text-foreground">
                My Lesson Plans ({lessonPlans.length})
              </h2>
            </div>
            {lessonPlans.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No lesson plans saved yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {lessonPlans.map((lp) => (
                  <div key={lp.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-foreground">{lp.title}</p>
                        <Badge variant="outline" className="text-[10px]">
                          {lp.status ?? 'DRAFT'}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {lp.classroom_name} · {lp.subject_name} · {lp.plan_date} ·{' '}
                        {lp.duration_minutes ?? 40} min
                      </p>
                      {lp.content.objectives ? (
                        <p className="text-xs text-foreground">
                          Objectives: {lp.content.objectives}
                        </p>
                      ) : null}
                      {lp.review_note ? (
                        <p className="text-xs text-amber-700 dark:text-amber-300">
                          Review note: {lp.review_note}
                        </p>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingGuided({ plan: lp, slot: null })}
                      className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
                    >
                      Open 6-step builder
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : tab === 'covered' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="text-base font-semibold text-foreground">Log Work Covered</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Two-tap daily syllabus tracking for your classes and HOD review.
            </p>
            <div className="mt-4 space-y-3">
              <Select value={wcClassroomId} onValueChange={setWcClassroomId}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Class stream" />
                </SelectTrigger>
                <SelectContent>
                  {rosters.map((r) => (
                    <SelectItem key={r.classroom_id} value={r.classroom_id}>
                      {r.classroom_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={wcSubjectId} onValueChange={setWcSubjectId}>
                <SelectTrigger className="h-9">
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
              <Input
                type="date"
                value={wcDate}
                onChange={(e) => setWcDate(e.target.value)}
                className="tabular-nums"
              />
              <Input
                value={wcTopic}
                onChange={(e) => setWcTopic(e.target.value)}
                placeholder="Topic taught today"
              />
              <Textarea
                rows={2}
                value={wcNotes}
                onChange={(e) => setWcNotes(e.target.value)}
                placeholder="Notes or follow-up homework..."
              />
              <Button
                type="button"
                size="sm"
                onClick={() => void handleRecordWorkCovered()}
                disabled={!wcTopic.trim()}
              >
                Record work covered
              </Button>
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card lg:col-span-2">
            <div className="border-b border-border px-5 py-4">
              <h2 className="text-base font-semibold text-foreground">
                Record of Work Covered ({workCovered.length})
              </h2>
            </div>
            {workCovered.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No entries recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Class · Subject</th>
                      <th className="px-4 py-2.5">Topic Covered</th>
                      <th className="px-4 py-2.5">Outcome</th>
                      <th className="px-4 py-2.5">Notes / Follow-up</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {workCovered.map((w) => (
                      <tr key={w.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3 tabular-nums text-foreground">
                          {w.covered_date}
                        </td>
                        <td className="px-4 py-3 text-foreground">
                          {w.classroom_name} · {w.subject_name}
                        </td>
                        <td className="px-4 py-3 font-medium text-foreground">{w.topic_covered}</td>
                        <td className="px-4 py-3 text-xs">
                          <Badge variant="outline" className="text-[10px]">
                            {w.outcome_status ?? 'TAUGHT'}
                          </Badge>
                          {w.carry_forward ? (
                            <span className="ml-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                              Carry forward
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {w.follow_up ?? w.challenges ?? w.notes ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        <HodSupervisionTab
          schoolId={schoolId}
          currentTeacherId={teacherId}
          branches={supervisionBranches}
          defaultBranchId={
            currentBranchId && currentBranchId !== 'ALL' ? currentBranchId : null
          }
          onReviewed={loadAll}
        />
      )}

      <RecordLessonModal
        open={recordOpen}
        onOpenChange={setRecordOpen}
        schoolId={schoolId}
        teacherId={teacherId}
        target={recordTarget}
        onSaved={loadAll}
      />
    </TeacherWorkspaceShell>
  );
}

