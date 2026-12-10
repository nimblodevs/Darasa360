import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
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
import { Textarea } from '@/components/ui/textarea';
import {
  getAttendancePresentCountForClass,
  getClassroomActiveEnrollmentCount,
  recordLessonDelivery,
} from '@/lib/teacherPortalApi';
import type { LessonDeliveryOutcome } from '@/types/types';

export interface RecordLessonTarget {
  classroomId: string;
  classroomName: string;
  subjectId: string;
  subjectName: string;
  date: string;
  timetableEntryId?: string | null;
  lessonPlanId?: string | null;
  schemeWeekId?: string | null;
  schemeTopicId?: string | null;
  defaultTopic?: string;
  carriedFromId?: string | null;
}

interface RecordLessonModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schoolId: string;
  teacherId: string;
  target: RecordLessonTarget | null;
  onSaved: () => Promise<void> | void;
}

export function RecordLessonModal({
  open,
  onOpenChange,
  schoolId,
  teacherId,
  target,
  onSaved,
}: RecordLessonModalProps) {
  const [outcomeStatus, setOutcomeStatus] = useState<LessonDeliveryOutcome>('TAUGHT');
  const [topicCovered, setTopicCovered] = useState('');
  const [learnersPresent, setLearnersPresent] = useState('');
  const [learnersAchieved, setLearnersAchieved] = useState('');
  const [challenges, setChallenges] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [carryForward, setCarryForward] = useState(false);
  const [enrolledCount, setEnrolledCount] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !target) return;
    setOutcomeStatus('TAUGHT');
    setTopicCovered(target.defaultTopic ?? '');
    setLearnersAchieved('');
    setChallenges('');
    setFollowUp('');
    setCarryForward(false);
    setEnrolledCount(null);

    Promise.all([
      getAttendancePresentCountForClass({
        schoolId,
        classroomId: target.classroomId,
        date: target.date,
      }).catch(() => null),
      getClassroomActiveEnrollmentCount({
        schoolId,
        classroomId: target.classroomId,
      }).catch(() => null),
    ]).then(([presentCount, enrolled]) => {
      setLearnersPresent(presentCount !== null ? String(presentCount) : '');
      setEnrolledCount(enrolled);
    });
  }, [open, target, schoolId]);

  const presentNum = learnersPresent.trim() ? Number(learnersPresent) : null;
  const achievedNum = learnersAchieved.trim() ? Number(learnersAchieved) : null;
  const overEnrolled =
    enrolledCount !== null &&
    enrolledCount > 0 &&
    presentNum !== null &&
    Number.isFinite(presentNum) &&
    presentNum > enrolledCount;
  const achievedExceedsPresent =
    presentNum !== null &&
    achievedNum !== null &&
    Number.isFinite(presentNum) &&
    Number.isFinite(achievedNum) &&
    achievedNum > presentNum;

  const handleSave = async () => {
    if (!target) return;
    setSaving(true);
    try {
      await recordLessonDelivery({
        schoolId,
        teacherId,
        classroomId: target.classroomId,
        subjectId: target.subjectId,
        timetableEntryId: target.timetableEntryId ?? null,
        lessonPlanId: target.lessonPlanId ?? null,
        schemeWeekId: target.schemeWeekId ?? null,
        schemeTopicId: target.schemeTopicId ?? null,
        coveredDate: target.date,
        outcomeStatus,
        topicCovered,
        learnersPresent: learnersPresent.trim() ? Number(learnersPresent) : null,
        learnersAchieved: learnersAchieved.trim() ? Number(learnersAchieved) : null,
        challenges,
        followUp,
        carryForward: outcomeStatus === 'TAUGHT' ? false : carryForward,
        carriedFromId: target.carriedFromId ?? null,
      });
      await onSaved();
      onOpenChange(false);
      toast.success('Lesson delivery recorded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to record lesson delivery');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Record lesson</DialogTitle>
          <DialogDescription>
            {target
              ? `${target.subjectName} · ${target.classroomName} · ${target.date}`
              : 'Log what was taught and whether unfinished work should carry forward.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">What happened?</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                {
                  id: 'TAUGHT' as const,
                  title: 'Taught',
                  sub: 'Planned content was covered',
                },
                {
                  id: 'PARTLY_TAUGHT' as const,
                  title: 'Partly taught',
                  sub: 'Some content still to cover',
                },
                {
                  id: 'NOT_TAUGHT' as const,
                  title: 'Not taught',
                  sub: 'Missed — record the reason',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setOutcomeStatus(opt.id);
                    if (opt.id !== 'TAUGHT') setCarryForward(true);
                  }}
                  className={`rounded-xl border p-2.5 text-left transition-colors ${
                    outcomeStatus === opt.id
                      ? 'border-primary bg-primary/5'
                      : 'border-border bg-background hover:bg-muted/20'
                  }`}
                >
                  <p className="text-xs font-semibold text-foreground">{opt.title}</p>
                  <p className="mt-0.5 text-[11px] leading-tight text-muted-foreground">{opt.sub}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="rec-covered" className="text-xs font-medium text-foreground">
              What was actually covered?
            </label>
            <Textarea
              id="rec-covered"
              rows={3}
              value={topicCovered}
              onChange={(e) => setTopicCovered(e.target.value)}
              placeholder="Content covered, activities completed, where you stopped…"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="rec-present" className="text-xs font-medium text-foreground">
                  Learners present
                </label>
                {enrolledCount !== null ? (
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    Enrolled: {enrolledCount}
                  </span>
                ) : null}
              </div>
              <Input
                id="rec-present"
                type="number"
                min={0}
                value={learnersPresent}
                onChange={(e) => setLearnersPresent(e.target.value)}
                placeholder="e.g. 34"
                className="tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="rec-achieved" className="text-xs font-medium text-foreground">
                Achieved the outcomes
              </label>
              <Input
                id="rec-achieved"
                type="number"
                min={0}
                value={learnersAchieved}
                onChange={(e) => setLearnersAchieved(e.target.value)}
                placeholder="e.g. 29"
                className="tabular-nums"
              />
            </div>
          </div>

          {overEnrolled || achievedExceedsPresent ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div className="space-y-0.5">
                {overEnrolled ? (
                  <p>
                    Entered present count ({presentNum}) exceeds active class enrollment ({enrolledCount}). Please double-check before saving.
                  </p>
                ) : null}
                {achievedExceedsPresent ? (
                  <p>
                    Learners achieving outcomes ({achievedNum}) exceeds learners present ({presentNum}).
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="space-y-1">
            <label htmlFor="rec-challenges" className="text-xs font-medium text-foreground">
              Challenges
            </label>
            <Textarea
              id="rec-challenges"
              rows={2}
              value={challenges}
              onChange={(e) => setChallenges(e.target.value)}
              placeholder="Time, resources, learner understanding…"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="rec-followup" className="text-xs font-medium text-foreground">
              Follow-up / reteaching
            </label>
            <Textarea
              id="rec-followup"
              rows={2}
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
              placeholder="What needs to happen next lesson?"
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/20 p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={carryForward}
              onChange={(e) => setCarryForward(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-primary"
            />
            <span>
              <span className="block font-semibold text-foreground">
                Carry unfinished content forward
              </span>
              <span className="text-muted-foreground">
                The next lesson will pick this up instead of marking the topic complete.
              </span>
            </span>
          </label>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Saving…' : 'Save record'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
