import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { createExamSessionWithPapers } from '@/lib/teacherPortalApi';
import type { TeacherClassRoster } from '@/types/types';

interface ExamSessionWizardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schoolId: string;
  teacherId: string;
  rosters: TeacherClassRoster[];
  onCreated: () => Promise<void> | void;
}

const TEMPLATES = [
  { key: 'CAT', label: 'CAT', typeLabel: 'Continuous assessment test', total: 30, pass: 12 },
  { key: 'QUIZ', label: 'Quiz', typeLabel: 'Short quiz', total: 20, pass: 10 },
  { key: 'ASSIGNMENT', label: 'Assignment', typeLabel: 'Graded assignment', total: 30, pass: 15 },
  { key: 'PRACTICAL', label: 'Practical', typeLabel: 'Lab / practical', total: 40, pass: 16 },
  { key: 'PROJECT', label: 'Project', typeLabel: 'Term project', total: 50, pass: 20 },
  { key: 'MID_TERM', label: 'Mid-term', typeLabel: 'Mid-term examination', total: 50, pass: 20 },
  { key: 'END_OF_TERM', label: 'End of term', typeLabel: 'End-of-term exam', total: 100, pass: 40 },
  { key: 'MOCK', label: 'Mock exam', typeLabel: 'Mock examination', total: 100, pass: 40 },
  { key: 'KCSE_TRIAL', label: 'KCSE trial', typeLabel: 'National trial exam', total: 100, pass: 40 },
] as const;

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

interface DraftPaper {
  id: string;
  classroomId: string;
  classroomName: string;
  subjectId: string;
  subjectName: string;
  paperTitle: string;
  maxScore: number;
  weightPercent: number;
  examDate: string;
}

export function ExamSessionWizardModal({
  open,
  onOpenChange,
  schoolId,
  teacherId,
  rosters,
  onCreated,
}: ExamSessionWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState('End of Term Examination');
  const [templateKey, setTemplateKey] = useState<string>('END_OF_TERM');
  const [totalMarks, setTotalMarks] = useState('100');
  const [passMark, setPassMark] = useState('40');
  const [gradingScale, setGradingScale] = useState('KCSE');

  const today = new Date().toISOString().slice(0, 10);
  const nextWeek = new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(nextWeek);
  const [dailyStartTime, setDailyStartTime] = useState('08:00');
  const [dailyEndTime, setDailyEndTime] = useState('16:00');
  const [examDays, setExamDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);

  const [selectedClassroomIds, setSelectedClassroomIds] = useState<string[]>([]);
  const [papers, setPapers] = useState<DraftPaper[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setSelectedClassroomIds(rosters.map((r) => r.classroom_id));
  }, [open, rosters]);

  const activeTemplate = useMemo(
    () => TEMPLATES.find((t) => t.key === templateKey) ?? TEMPLATES[6],
    [templateKey]
  );

  const groupedGrades = useMemo(() => {
    const map = new Map<string, TeacherClassRoster[]>();
    for (const r of rosters) {
      const label = r.grade_level_name || 'Grade';
      const arr = map.get(label) ?? [];
      arr.push(r);
      map.set(label, arr);
    }
    return Array.from(map.entries());
  }, [rosters]);

  const step1Valid = useMemo(() => {
    const tNum = Number(totalMarks);
    const pNum = Number(passMark);
    return (
      Boolean(title.trim()) &&
      Boolean(startDate) &&
      Boolean(endDate) &&
      endDate >= startDate &&
      Number.isFinite(tNum) &&
      tNum > 0 &&
      Number.isFinite(pNum) &&
      pNum >= 0 &&
      pNum <= tNum
    );
  }, [title, startDate, endDate, totalMarks, passMark]);

  const buildPapersFromClasses = (clsIds: string[]) => {
    const maxVal = Number(totalMarks) || 100;
    const generated: DraftPaper[] = [];
    for (const cid of clsIds) {
      const cls = rosters.find((r) => r.classroom_id === cid);
      if (!cls) continue;
      for (const s of cls.subjects) {
        generated.push({
          id: `${cid}::${s.subject_id}`,
          classroomId: cid,
          classroomName: cls.classroom_name,
          subjectId: s.subject_id,
          subjectName: s.subject_name,
          paperTitle: `${s.subject_name} Paper 1`,
          maxScore: maxVal,
          weightPercent: 100,
          examDate: startDate,
        });
      }
    }
    setPapers(generated);
  };

  const handleSelectTemplate = (tplKey: string) => {
    setTemplateKey(tplKey);
    const found = TEMPLATES.find((t) => t.key === tplKey);
    if (found) {
      setTotalMarks(String(found.total));
      setPassMark(String(found.pass));
    }
  };

  const toggleDay = (day: string) => {
    setExamDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const toggleClass = (cid: string) => {
    setSelectedClassroomIds((prev) =>
      prev.includes(cid) ? prev.filter((id) => id !== cid) : [...prev, cid]
    );
  };

  const handleCreateSession = async () => {
    if (!schoolId || !teacherId) return;
    setSubmitting(true);
    try {
      const result = await createExamSessionWithPapers({
        schoolId,
        branchId: rosters[0]?.branch_id ?? null,
        createdBy: teacherId,
        title,
        templateKey,
        totalMarks: Number(totalMarks) || 100,
        passMark: Number(passMark) || 40,
        gradingScaleId: gradingScale,
        startDate,
        endDate,
        dailyStartTime,
        dailyEndTime,
        examDays,
        classroomIds: selectedClassroomIds,
        papers: papers.map((p) => ({
          classroomId: p.classroomId,
          subjectId: p.subjectId,
          paperTitle: p.paperTitle,
          maxScore: p.maxScore,
          weightPercent: p.weightPercent,
          examDate: p.examDate,
        })),
      });
      await onCreated();
      onOpenChange(false);
      toast.success(
        `Created "${result.session.title}" with ${result.createdAssessmentCount} assessment mark sheet(s)`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create exam session');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New exam session</DialogTitle>
          <DialogDescription>
            Candidates, timetable, marks and results under one session.
          </DialogDescription>
        </DialogHeader>

        {/* 3-Step Indicator */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
          {[
            { num: 1 as const, label: 'Details', icon: Sparkles },
            { num: 2 as const, label: 'Classes', icon: GraduationCap },
            { num: 3 as const, label: 'Papers', icon: BookOpen },
          ].map((s, idx) => {
            const Icon = s.icon;
            const active = step === s.num;
            const completed = step > s.num;
            return (
              <div key={s.num} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (s.num === 1) setStep(1);
                    if (s.num === 2 && step1Valid) setStep(2);
                    if (s.num === 3 && step1Valid && selectedClassroomIds.length > 0) {
                      if (papers.length === 0) buildPapersFromClasses(selectedClassroomIds);
                      setStep(3);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#141d19] text-white dark:bg-primary dark:text-primary-foreground'
                      : completed
                        ? 'bg-primary/10 text-primary'
                        : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {completed ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                  {s.label}
                </button>
                {idx < 2 ? <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" /> : null}
              </div>
            );
          })}
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="exam-session-name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Exam name
              </label>
              <Input
                id="exam-session-name"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Term 1 End of Term Examination 2027"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Quick start template
              </p>
              <div className="grid grid-cols-3 gap-2">
                {TEMPLATES.map((tpl) => {
                  const selected = templateKey === tpl.key;
                  return (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => handleSelectTemplate(tpl.key)}
                      className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                        selected
                          ? 'border-[#141d19] bg-[#141d19] text-white dark:border-primary dark:bg-primary dark:text-primary-foreground'
                          : 'border-border bg-background text-foreground hover:bg-muted/30'
                      }`}
                    >
                      {tpl.label}
                    </button>
                  );
                })}
              </div>
              <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-foreground">
                <strong className="text-primary">{activeTemplate.label}</strong> · Type:{' '}
                {activeTemplate.typeLabel} · {totalMarks || activeTemplate.total} marks · pass{' '}
                {passMark || activeTemplate.pass}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Total marks
                </label>
                <Input
                  type="number"
                  min={1}
                  value={totalMarks}
                  onChange={(e) => setTotalMarks(e.target.value)}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Pass mark
                </label>
                <Input
                  type="number"
                  min={0}
                  value={passMark}
                  onChange={(e) => setPassMark(e.target.value)}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Grading
                </label>
                <Select value={gradingScale} onValueChange={setGradingScale}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="KCSE">Kenyan KCSE (A–E letter scale)</SelectItem>
                    <SelectItem value="PERCENT">Percentage (%)</SelectItem>
                    <SelectItem value="CBC_RUBRIC">CBC 4-level Rubric</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Calendar className="h-3.5 w-3.5 text-primary" />
                Exam period
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Start date *</label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="tabular-nums bg-background"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">End date *</label>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="tabular-nums bg-background"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Daily start time</label>
                  <Input
                    type="time"
                    value={dailyStartTime}
                    onChange={(e) => setDailyStartTime(e.target.value)}
                    className="tabular-nums bg-background"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Daily end time</label>
                  <Input
                    type="time"
                    value={dailyEndTime}
                    onChange={(e) => setDailyEndTime(e.target.value)}
                    className="tabular-nums bg-background"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <p className="text-xs font-medium text-muted-foreground">Quick select</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    {
                      label: 'Mon–Fri',
                      sub: 'Weekdays only',
                      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
                    },
                    {
                      label: 'Mon–Sat',
                      sub: 'Include Saturday',
                      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
                    },
                    {
                      label: 'All week',
                      sub: 'Monday through Sunday',
                      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
                    },
                  ].map((preset) => {
                    const active =
                      preset.days.length === examDays.length &&
                      preset.days.every((d) => examDays.includes(d));
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setExamDays(preset.days)}
                        className={`rounded-lg border p-2 text-left transition-colors ${
                          active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background text-foreground hover:bg-muted/30'
                        }`}
                      >
                        <p className="text-xs font-semibold">{preset.label}</p>
                        <p className={`text-[11px] ${active ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                          {preset.sub}
                        </p>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ALL_DAYS.map((day) => {
                    const checked = examDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                          checked
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-background text-muted-foreground'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : step === 2 ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground tabular-nums">
                {selectedClassroomIds.length} of {rosters.length} stream(s) selected
              </p>
              <div className="flex items-center gap-3 text-xs font-medium text-primary">
                <button
                  type="button"
                  onClick={() => setSelectedClassroomIds(rosters.map((r) => r.classroom_id))}
                  className="hover:underline"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedClassroomIds([])}
                  className="hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {groupedGrades.map(([gradeName, streams]) => (
                <div key={gradeName} className="rounded-xl border border-border bg-background p-3 space-y-2">
                  <p className="text-xs font-semibold text-foreground">{gradeName}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {streams.length} stream(s)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {streams.map((st) => {
                      const selected = selectedClassroomIds.includes(st.classroom_id);
                      return (
                        <button
                          key={st.classroom_id}
                          type="button"
                          onClick={() => toggleClass(st.classroom_id)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                            selected
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border bg-card text-foreground'
                          }`}
                        >
                          {st.classroom_name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground tabular-nums">
                {papers.length} subject assessment paper(s) ready to publish
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const first = rosters.find((r) => selectedClassroomIds.includes(r.classroom_id));
                  if (!first || first.subjects.length === 0) return;
                  const sub = first.subjects[0];
                  setPapers((prev) => [
                    ...prev,
                    {
                      id: `custom-${Date.now()}`,
                      classroomId: first.classroom_id,
                      classroomName: first.classroom_name,
                      subjectId: sub.subject_id,
                      subjectName: sub.subject_name,
                      paperTitle: `${sub.subject_name} Paper ${prev.length + 1}`,
                      maxScore: Number(totalMarks) || 100,
                      weightPercent: 100,
                      examDate: startDate,
                    },
                  ]);
                }}
                className="h-7 px-2.5 text-xs"
              >
                <Plus className="mr-1 h-3 w-3" />
                Add paper
              </Button>
            </div>

            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {papers.map((p, idx) => (
                <div
                  key={p.id}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-background p-3 sm:grid-cols-12 sm:items-center"
                >
                  <div className="sm:col-span-4">
                    <p className="text-[11px] text-muted-foreground">
                      {p.classroomName} · {p.subjectName}
                    </p>
                    <Input
                      value={p.paperTitle}
                      onChange={(e) =>
                        setPapers((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, paperTitle: e.target.value } : item
                          )
                        )
                      }
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[10px] text-muted-foreground">Max</label>
                    <Input
                      type="number"
                      min={1}
                      value={p.maxScore}
                      onChange={(e) =>
                        setPapers((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, maxScore: Number(e.target.value) || 1 } : item
                          )
                        )
                      }
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[10px] text-muted-foreground">Weight %</label>
                    <Input
                      type="number"
                      min={1}
                      max={100}
                      value={p.weightPercent}
                      onChange={(e) =>
                        setPapers((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, weightPercent: Number(e.target.value) || 1 }
                              : item
                          )
                        )
                      }
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="text-[10px] text-muted-foreground">Date</label>
                    <Input
                      type="date"
                      value={p.examDate}
                      onChange={(e) =>
                        setPapers((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, examDate: e.target.value } : item
                          )
                        )
                      }
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                  <div className="flex justify-end sm:col-span-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setPapers((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-red-600"
                      aria-label={`Remove ${p.paperTitle}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={step === 1}
            onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
            className="text-xs"
          >
            <ChevronLeft className="mr-1 h-3.5 w-3.5" />
            Back
          </Button>
          <p className="text-xs text-muted-foreground tabular-nums">
            Step {step} of 3 · {step === 1 ? 'Details' : step === 2 ? 'Classes' : 'Papers'}
          </p>
          {step === 1 ? (
            <Button
              type="button"
              size="sm"
              disabled={!step1Valid}
              onClick={() => setStep(2)}
              className="text-xs"
            >
              Continue
              <ChevronRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          ) : step === 2 ? (
            <Button
              type="button"
              size="sm"
              disabled={selectedClassroomIds.length === 0}
              onClick={() => {
                buildPapersFromClasses(selectedClassroomIds);
                setStep(3);
              }}
              className="text-xs"
            >
              Continue
              <ChevronRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={submitting || papers.length === 0}
              onClick={() => void handleCreateSession()}
              className="text-xs"
            >
              {submitting ? 'Creating…' : 'Create exam session'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
