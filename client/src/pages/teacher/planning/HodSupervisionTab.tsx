import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileWarning,
  RefreshCw,
  RotateCcw,
  Users,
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
import {
  addDaysIso,
  getHodSupervisionDashboard,
  getMondayIso,
  reviewLessonPlan,
} from '@/lib/teacherPortalApi';
import type { HodSupervisionDashboard } from '@/types/types';

interface HodSupervisionTabProps {
  schoolId: string;
  currentTeacherId: string;
  branches?: Array<{ id: string; name: string }>;
  defaultBranchId?: string | null;
  onReviewed?: () => Promise<void> | void;
}

export function HodSupervisionTab({
  schoolId,
  currentTeacherId,
  branches = [],
  defaultBranchId = null,
  onReviewed,
}: HodSupervisionTabProps) {
  const [weekStart, setWeekStart] = useState(() => getMondayIso(new Date().toISOString().slice(0, 10)));
  const [filterTeacherId, setFilterTeacherId] = useState<string>('ALL');
  const [filterBranchId, setFilterBranchId] = useState<string>(defaultBranchId || 'ALL');
  const [subTab, setSubTab] = useState<'teachers' | 'queue' | 'coverage'>('teachers');
  const [dashboard, setDashboard] = useState<HodSupervisionDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [reviewComments, setReviewComments] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    if (!schoolId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await getHodSupervisionDashboard({
        schoolId,
        weekStartIso: weekStart,
        filterTeacherId: filterTeacherId === 'ALL' ? null : filterTeacherId,
        branchId: filterBranchId === 'ALL' ? null : filterBranchId,
      });
      setDashboard(data);
    } finally {
      setLoading(false);
    }
  }, [schoolId, weekStart, filterTeacherId, filterBranchId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleReview = async (planId: string, decision: 'APPROVED' | 'RETURNED') => {
    try {
      await reviewLessonPlan({
        schoolId,
        lessonPlanId: planId,
        reviewerId: currentTeacherId,
        decision,
        comment: reviewComments[planId] ?? '',
      });
      setReviewComments((prev) => ({ ...prev, [planId]: '' }));
      await loadData();
      if (onReviewed) await onReviewed();
      toast.success(`Lesson plan ${decision.toLowerCase()}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to review lesson plan');
    }
  };

  const weekLabel = dashboard
    ? `${dashboard.week_start} – ${dashboard.week_end}`
    : `${weekStart} – ${addDaysIso(weekStart, 4)}`;

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Academics · HOD Supervision
          </p>
          <h2 className="text-base font-semibold text-foreground">
            Supervision across teachers, classes and learning areas
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-border bg-background px-1 py-0.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setWeekStart((w) => addDaysIso(w, -7))}
              className="h-7 w-7 p-0"
              aria-label="Previous week"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-2.5 text-xs font-medium tabular-nums text-foreground">
              {weekLabel}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setWeekStart((w) => addDaysIso(w, 7))}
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
            onClick={() => setWeekStart(getMondayIso(new Date().toISOString().slice(0, 10)))}
            className="h-8 text-xs"
          >
            This week
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void loadData()}
            className="h-8 text-xs"
          >
            <RefreshCw className="mr-1 h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>
      </div>

      {/* 4 KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Plans prepared"
          value={`${dashboard?.prepared_percent ?? 0}%`}
          hint={`${dashboard?.total_prepared ?? 0} of ${dashboard?.total_scheduled ?? 0} scheduled lessons`}
          icon={BookOpen}
        />
        <StatCard
          label="Awaiting review"
          value={dashboard?.awaiting_review_count ?? 0}
          hint="Submitted plans"
          icon={ClipboardCheck}
        />
        <StatCard
          label="Lessons not recorded"
          value={dashboard?.not_recorded_count ?? 0}
          hint="Past scheduled periods"
          icon={FileWarning}
        />
        <StatCard
          label="Coverage behind plan"
          value={dashboard?.coverage_behind_count ?? 0}
          hint="Class–subject combinations"
          icon={AlertTriangle}
        />
      </div>

      {/* Sub-tabs + Teacher Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
          {[
            { id: 'teachers' as const, label: `Teachers (${dashboard?.teachers.length ?? 0})` },
            { id: 'queue' as const, label: `Review queue (${dashboard?.review_queue.length ?? 0})` },
            { id: 'coverage' as const, label: `Coverage (${dashboard?.coverage_gaps.length ?? 0})` },
          ].map((item) => (
            <Button
              key={item.id}
              type="button"
              size="sm"
              variant={subTab === item.id ? 'secondary' : 'ghost'}
              onClick={() => setSubTab(item.id)}
              className="h-7 px-3 text-xs whitespace-nowrap shrink-0"
            >
              {item.label}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {branches.length > 0 ? (
            <div className="w-48">
              <Select value={filterBranchId} onValueChange={setFilterBranchId}>
                <SelectTrigger aria-label="Filter supervision by campus" className="h-8 text-xs bg-card">
                  <SelectValue placeholder="All campuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All campuses</SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="w-56">
            <Select value={filterTeacherId} onValueChange={setFilterTeacherId}>
              <SelectTrigger className="h-8 text-xs bg-card">
                <SelectValue placeholder="All teachers" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All teachers</SelectItem>
                {dashboard?.teachers.map((t) => (
                  <SelectItem key={t.teacher_id} value={t.teacher_id}>
                    {t.teacher_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading supervision metrics…
        </div>
      ) : subTab === 'teachers' ? (
        <div className="rounded-xl border border-border bg-card">
          <div className="flex items-center gap-2 border-b border-border px-5 py-3.5">
            <Users className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">
              Preparation and delivery by teacher
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Teacher</th>
                  <th className="px-4 py-2.5 text-right">Scheduled</th>
                  <th className="px-4 py-2.5 text-right">Plans</th>
                  <th className="px-4 py-2.5 text-right">Prepared</th>
                  <th className="px-4 py-2.5 text-right">Recorded</th>
                  <th className="px-4 py-2.5 text-right">Not recorded</th>
                  <th className="px-4 py-2.5 text-right">Review</th>
                  <th className="px-4 py-2.5 text-right">Behind plan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(dashboard?.teachers ?? []).map((row) => (
                  <tr key={row.teacher_id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">{row.teacher_name}</p>
                      <p className="text-xs text-muted-foreground">{row.teacher_email}</p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.scheduled}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.plans}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                      {row.prepared_percent}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.recorded}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-amber-700 dark:text-amber-300">
                      {row.not_recorded}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.awaiting_review || '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.behind_plan || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-border">
            <div className="flex items-center justify-between bg-muted/20 px-5 py-2.5 text-xs font-medium text-muted-foreground">
              <span>LATEST PLANS</span>
              <span>{dashboard?.latest_plans.length ?? 0} plans</span>
            </div>
            {(dashboard?.latest_plans.length ?? 0) === 0 ? (
              <p className="p-5 text-xs text-muted-foreground">
                No lesson plans yet for this selection.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {dashboard?.latest_plans.map((lp) => (
                  <li key={lp.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                    <div>
                      <p className="font-semibold text-foreground">{lp.title}</p>
                      <p className="text-muted-foreground">
                        {lp.teacher_name} · {lp.classroom_name} · {lp.subject_name} ·{' '}
                        <span className="tabular-nums">{lp.plan_date}</span>
                      </p>
                    </div>
                    <Badge variant="outline" className="text-[11px]">
                      {lp.status ?? 'DRAFT'}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : subTab === 'queue' ? (
        <div className="rounded-xl border border-border bg-card">
          <div className="border-b border-border px-5 py-3.5">
            <h3 className="text-sm font-semibold text-foreground">Submitted Lesson Plan Queue</h3>
          </div>
          {(dashboard?.review_queue.length ?? 0) === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              No submitted lesson plans awaiting review right now.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {dashboard?.review_queue.map((lp) => {
                const isOwn = lp.teacher_id === currentTeacherId;
                return (
                  <div key={lp.id} className="space-y-2.5 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-foreground">{lp.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {lp.teacher_name} · {lp.classroom_name} · {lp.subject_name} ·{' '}
                          <span className="tabular-nums">{lp.plan_date}</span>
                        </p>
                        {lp.content.objectives ? (
                          <p className="mt-1 text-xs text-foreground/90">
                            Outcomes: {lp.content.objectives}
                          </p>
                        ) : null}
                      </div>

                      {isOwn ? (
                        <Badge variant="outline" className="text-xs">
                          Self-review blocked (SoD)
                        </Badge>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            value={reviewComments[lp.id] ?? ''}
                            onChange={(e) =>
                              setReviewComments((prev) => ({ ...prev, [lp.id]: e.target.value }))
                            }
                            placeholder="Review note / feedback…"
                            className="h-8 w-56 text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void handleReview(lp.id, 'APPROVED')}
                            className="h-8 text-xs"
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                            Approve
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handleReview(lp.id, 'RETURNED')}
                            className="h-8 text-xs"
                          >
                            <RotateCcw className="mr-1 h-3.5 w-3.5" />
                            Return
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card">
          <div className="border-b border-border px-5 py-3.5">
            <h3 className="text-sm font-semibold text-foreground">
              Scheme Syllabus Coverage Behind Plan
            </h3>
          </div>
          {(dashboard?.coverage_gaps.length ?? 0) === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              All tracked class–subject combinations are on schedule.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Class Stream</th>
                    <th className="px-4 py-2.5">Subject</th>
                    <th className="px-4 py-2.5">Teacher</th>
                    <th className="px-4 py-2.5 text-right">Planned Lessons</th>
                    <th className="px-4 py-2.5 text-right">Delivered</th>
                    <th className="px-4 py-2.5 text-right">Behind By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {dashboard?.coverage_gaps.map((g) => (
                    <tr key={`${g.classroom_id}-${g.subject_id}`}>
                      <td className="px-4 py-3 font-medium text-foreground">{g.classroom_name}</td>
                      <td className="px-4 py-3 text-muted-foreground">{g.subject_name}</td>
                      <td className="px-4 py-3 text-foreground">{g.teacher_name}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{g.planned_lessons}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{g.delivered_lessons}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                        {g.behind_by}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <p className="rounded-xl border border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
        Preparation, delivery and coverage are reported separately on purpose. A teacher with complete paperwork can still need support with learner understanding, and a teacher with missing forms may be teaching well.
      </p>
    </div>
  );
}
