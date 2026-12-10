import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileCheck2,
  Plus,
  RotateCcw,
  Save,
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
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { fetchTeacherClassRosters } from '@/lib/portalsApi';
import {
  createRemarkSnippet,
  getClassConsolidatedResults,
  getPortalSettings,
  getTeacherScope,
  listClassReportRemarks,
  listRemarkSnippets,
  renderRemarkSnippet,
  reviewReportRemark,
  saveReportRemark,
  submitClassRemarks,
  suggestRemarkCategory,
} from '@/lib/teacherPortalApi';
import type {
  PortalSettings,
  RemarkAuthorType,
  RemarkSnippet,
  RemarkSnippetCategory,
  ReportRemark,
  TeacherClassRoster,
  TeacherScope,
} from '@/types/types';
import { TeacherWorkspaceShell } from './TeacherWorkspaceShell';

const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'border-border bg-muted/40 text-foreground',
  SUBMITTED: 'border-sky-300 bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300',
  APPROVED: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
  RETURNED: 'border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
};

export default function TeacherRemarksPage() {
  const { tenant, activeTeacherId, isAdmin, isPlatformAdmin } = useWorkspace();
  const { profile } = useAuth();

  const [rosters, setRosters] = useState<TeacherClassRoster[]>([]);
  const [scope, setScope] = useState<TeacherScope | null>(null);
  const [settings, setSettings] = useState<PortalSettings | null>(null);
  const [classroomId, setClassroomId] = useState('');
  const [authorType, setAuthorType] = useState<RemarkAuthorType>('CLASS_TEACHER');
  const [subjectId, setSubjectId] = useState('');

  const [remarks, setRemarks] = useState<ReportRemark[]>([]);
  const [draftTexts, setDraftTexts] = useState<Record<string, string>>({});
  const [snippets, setSnippets] = useState<RemarkSnippet[]>([]);
  const [averagesByStudent, setAveragesByStudent] = useState<Record<string, number | null>>({});

  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [newSnippetCategory, setNewSnippetCategory] = useState<RemarkSnippetCategory>('GOOD');
  const [newSnippetBody, setNewSnippetBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const schoolId = tenant?.id ?? '';
  const teacherId = activeTeacherId ?? profile?.id ?? '';

  useEffect(() => {
    if (!schoolId || !teacherId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetchTeacherClassRosters({
        schoolId,
        teacherId,
        includeAllForAdmin: (isAdmin || isPlatformAdmin) && teacherId === profile?.id,
      }),
      getTeacherScope({ schoolId, staffId: teacherId, isAdmin: isAdmin || isPlatformAdmin }),
      getPortalSettings(schoolId),
      listRemarkSnippets(schoolId, teacherId),
    ])
      .then(([r, sc, ps, sn]) => {
        if (cancelled) return;
        setRosters(r);
        setScope(sc);
        setSettings(ps);
        setSnippets(sn);
        if (r.length > 0) {
          const preferred = r.find((c) => c.is_class_teacher) ?? r[0];
          setClassroomId((prev) => (prev && r.some((c) => c.classroom_id === prev) ? prev : preferred.classroom_id));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [schoolId, teacherId, isAdmin, isPlatformAdmin, profile?.id]);

  const activeRoster = useMemo(
    () => rosters.find((c) => c.classroom_id === classroomId) ?? rosters[0] ?? null,
    [rosters, classroomId]
  );

  useEffect(() => {
    if (!activeRoster) return;
    if (activeRoster.subjects.length > 0) {
      setSubjectId((prev) =>
        activeRoster.subjects.some((s) => s.subject_id === prev)
          ? prev
          : activeRoster.subjects[0].subject_id
      );
    }
    if (activeRoster.students.length > 0) {
      setSelectedStudentId((prev) =>
        activeRoster.students.some((s) => s.student_id === prev)
          ? prev
          : activeRoster.students[0].student_id
      );
    }
    if (!activeRoster.is_class_teacher && authorType === 'CLASS_TEACHER') {
      setAuthorType('SUBJECT_TEACHER');
    }
  }, [activeRoster, authorType]);

  const loadClassRemarks = async () => {
    if (!schoolId || !activeRoster) return;
    const [rows, consolidated] = await Promise.all([
      listClassReportRemarks({
        schoolId,
        classroomId: activeRoster.classroom_id,
        authorType,
        subjectId: authorType === 'SUBJECT_TEACHER' ? subjectId : null,
      }),
      getClassConsolidatedResults({
        schoolId,
        classroomId: activeRoster.classroom_id,
        students: activeRoster.students,
      }),
    ]);
    setRemarks(rows);
    const byStudent: Record<string, string> = {};
    for (const st of activeRoster.students) {
      const existing = rows.find((r) => r.student_id === st.student_id);
      byStudent[st.student_id] = existing?.text ?? '';
    }
    setDraftTexts(byStudent);
    const avgMap: Record<string, number | null> = {};
    consolidated.rows.forEach((r) => {
      avgMap[r.student_id] = r.overallPercent;
    });
    setAveragesByStudent(avgMap);
  };

  useEffect(() => {
    void loadClassRemarks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, activeRoster, authorType, subjectId]);

  const selectedStudent = useMemo(
    () => activeRoster?.students.find((s) => s.student_id === selectedStudentId) ?? activeRoster?.students[0] ?? null,
    [activeRoster, selectedStudentId]
  );

  const recommendedCategory = useMemo(() => {
    if (!selectedStudent) return 'GOOD' as RemarkSnippetCategory;
    return suggestRemarkCategory({
      averagePercent: averagesByStudent[selectedStudent.student_id] ?? null,
      attendanceRatePercent: null,
    });
  }, [selectedStudent, averagesByStudent]);

  const handleSaveStudentRemark = async (studentId: string) => {
    if (!schoolId || !activeRoster) return;
    try {
      await saveReportRemark({
        schoolId,
        classroomId: activeRoster.classroom_id,
        studentId,
        authorType,
        subjectId: authorType === 'SUBJECT_TEACHER' ? subjectId : null,
        authorStaffId: teacherId,
        text: draftTexts[studentId] ?? '',
      });
      await loadClassRemarks();
      toast.success('Report remark saved as draft');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save remark');
    }
  };

  const handleSubmitAll = async () => {
    if (!schoolId || !activeRoster) return;
    setSubmitting(true);
    try {
      const count = await submitClassRemarks({
        schoolId,
        classroomId: activeRoster.classroom_id,
        authorType,
        actorId: teacherId,
      });
      await loadClassRemarks();
      toast.success(`Submitted ${count} remark(s) for moderation`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit remarks');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (remarkId: string, decision: 'APPROVED' | 'RETURNED') => {
    if (!schoolId) return;
    try {
      await reviewReportRemark({
        schoolId,
        remarkId,
        reviewerId: teacherId,
        decision,
      });
      await loadClassRemarks();
      toast.success(decision === 'APPROVED' ? 'Remark approved' : 'Remark returned for revision');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to review remark');
    }
  };

  const handleApplySnippet = (snippet: RemarkSnippet) => {
    if (!selectedStudent || !activeRoster) return;
    const subjName =
      activeRoster.subjects.find((s) => s.subject_id === subjectId)?.subject_name ?? 'classwork';
    const rendered = renderRemarkSnippet(
      snippet.body,
      selectedStudent.first_name,
      subjName
    );
    setDraftTexts((prev) => ({
      ...prev,
      [selectedStudent.student_id]: prev[selectedStudent.student_id]
        ? `${prev[selectedStudent.student_id]} ${rendered}`
        : rendered,
    }));
  };

  const handleCreateSnippet = async () => {
    if (!schoolId || !newSnippetBody.trim()) return;
    try {
      const created = await createRemarkSnippet({
        schoolId,
        staffId: teacherId,
        category: newSnippetCategory,
        body: newSnippetBody,
      });
      setSnippets((prev) => [...prev, created]);
      setNewSnippetBody('');
      toast.success('Personal snippet saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save snippet');
    }
  };

  const canModerate = Boolean(
    isAdmin ||
      isPlatformAdmin ||
      scope?.roles.includes('HOD') ||
      scope?.roles.includes('EXAMS_OFFICER')
  );

  return (
    <TeacherWorkspaceShell
      title="Term Report Remarks & Comment Bank"
      description="Draft, template-fill, submit, and moderate class teacher and subject teacher end-of-term comments."
      actions={
        <Button
          type="button"
          size="sm"
          onClick={() => void handleSubmitAll()}
          disabled={submitting || !activeRoster}
          className="whitespace-nowrap shrink-0"
        >
          <FileCheck2 className="mr-1.5 h-3.5 w-3.5" />
          {submitting ? 'Submitting…' : 'Submit completed remarks'}
        </Button>
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-56 space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Class Stream</label>
            <Select value={activeRoster?.classroom_id ?? ''} onValueChange={setClassroomId}>
              <SelectTrigger className="h-9 bg-background">
                <SelectValue placeholder="Choose class" />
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
          <div className="w-48 space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Remark Role</label>
            <Select
              value={authorType}
              onValueChange={(v) => setAuthorType(v as RemarkAuthorType)}
            >
              <SelectTrigger className="h-9 bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CLASS_TEACHER">Class Teacher</SelectItem>
                <SelectItem value="SUBJECT_TEACHER">Subject Teacher</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {authorType === 'SUBJECT_TEACHER' && activeRoster ? (
            <div className="w-48 space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Subject</label>
              <Select value={subjectId} onValueChange={setSubjectId}>
                <SelectTrigger className="h-9 bg-background">
                  <SelectValue placeholder="Subject" />
                </SelectTrigger>
                <SelectContent>
                  {activeRoster.subjects.map((s) => (
                    <SelectItem key={s.subject_id} value={s.subject_id}>
                      {s.subject_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </div>
        <div className="text-xs text-muted-foreground tabular-nums">
          Window:{' '}
          {settings?.remarks_close_at
            ? `Closes ${new Date(settings.remarks_close_at).toLocaleDateString()}`
            : 'Open for term submissions'}
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading class remarks…
        </div>
      ) : !activeRoster ? (
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          No assigned classes available for report remarks.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-xl border border-border bg-card lg:col-span-2">
            <div className="border-b border-border px-5 py-4">
              <h2 className="text-base font-semibold text-foreground">
                {activeRoster.classroom_name} Remarks ({activeRoster.students.length} learners)
              </h2>
              <p className="text-xs text-muted-foreground">
                Click any learner row to target comment bank snippets on the right.
              </p>
            </div>
            <div className="divide-y divide-border">
              {activeRoster.students.map((st) => {
                const existing = remarks.find((r) => r.student_id === st.student_id);
                const status = existing?.status ?? 'DRAFT';
                const avg = averagesByStudent[st.student_id];
                const isSelected = selectedStudent?.student_id === st.student_id;
                return (
                  <div
                    key={st.student_id}
                    onClick={() => setSelectedStudentId(st.student_id)}
                    className={`space-y-2 p-4 transition-colors ${
                      isSelected ? 'bg-primary/5' : 'hover:bg-muted/20'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">
                          {st.admission_number}
                        </span>
                        <span className="ml-2 text-sm font-semibold text-foreground">
                          {st.first_name} {st.last_name}
                        </span>
                        {avg !== null && avg !== undefined ? (
                          <span className="ml-2 text-xs text-muted-foreground tabular-nums">
                            Avg {avg}%
                          </span>
                        ) : null}
                      </div>
                      <Badge variant="outline" className={`text-[11px] ${STATUS_BADGE[status] ?? ''}`}>
                        {status}
                      </Badge>
                    </div>
                    <Textarea
                      rows={2}
                      disabled={status === 'APPROVED'}
                      value={draftTexts[st.student_id] ?? ''}
                      onChange={(e) =>
                        setDraftTexts((prev) => ({ ...prev, [st.student_id]: e.target.value }))
                      }
                      placeholder="Write concise academic and pastoral feedback..."
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        {existing?.review_note ? `Review note: ${existing.review_note}` : 'Supports {firstName} & {subject} bank insertion'}
                      </span>
                      <div className="flex items-center gap-2">
                        {status !== 'APPROVED' ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleSaveStudentRemark(st.student_id);
                            }}
                            className="h-7 px-2.5 text-xs"
                          >
                            <Save className="mr-1 h-3 w-3" />
                            Save
                          </Button>
                        ) : null}
                        {canModerate && existing && existing.status === 'SUBMITTED' ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleReview(existing.id, 'APPROVED');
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
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleReview(existing.id, 'RETURNED');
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
                  </div>
                );
              })}
            </div>
          </section>

          <aside className="space-y-4">
            <section className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold text-foreground">Comment Snippet Bank</h2>
                </div>
                {selectedStudent ? (
                  <Badge variant="outline" className="text-[11px]">
                    Suggested: {recommendedCategory}
                  </Badge>
                ) : null}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Target learner:{' '}
                <span className="font-medium text-foreground">
                  {selectedStudent
                    ? `${selectedStudent.first_name} ${selectedStudent.last_name}`
                    : 'None'}
                </span>
              </p>
              <div className="mt-3 max-h-96 space-y-2 overflow-y-auto pr-1">
                {snippets.map((sn) => {
                  const isSuggested = sn.category === recommendedCategory;
                  return (
                    <button
                      key={sn.id}
                      type="button"
                      onClick={() => handleApplySnippet(sn)}
                      className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors hover:bg-muted/40 ${
                        isSuggested ? 'border-primary/60 bg-primary/5' : 'border-border bg-background'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{sn.category}</span>
                        {sn.owner_staff_id ? (
                          <span className="text-[10px] text-muted-foreground">Personal</span>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">School</span>
                        )}
                      </div>
                      <p className="mt-1 text-muted-foreground">{sn.body}</p>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-4">
              <h3 className="text-sm font-semibold text-foreground">Save Personal Snippet</h3>
              <div className="mt-3 space-y-2.5">
                <Select
                  value={newSnippetCategory}
                  onValueChange={(v) => setNewSnippetCategory(v as RemarkSnippetCategory)}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EXCELLENT">EXCELLENT</SelectItem>
                    <SelectItem value="GOOD">GOOD</SelectItem>
                    <SelectItem value="IMPROVING">IMPROVING</SelectItem>
                    <SelectItem value="DECLINING">DECLINING</SelectItem>
                    <SelectItem value="NEEDS_SUPPORT">NEEDS_SUPPORT</SelectItem>
                    <SelectItem value="BEHAVIOUR">BEHAVIOUR</SelectItem>
                    <SelectItem value="ATTENDANCE">ATTENDANCE</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  value={newSnippetBody}
                  onChange={(e) => setNewSnippetBody(e.target.value)}
                  placeholder="e.g. {firstName} shows strong initiative in {subject}."
                  className="text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCreateSnippet()}
                  disabled={!newSnippetBody.trim()}
                  className="w-full"
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add snippet
                </Button>
              </div>
            </section>
          </aside>
        </div>
      )}
    </TeacherWorkspaceShell>
  );
}
