import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookCheck, BookPlus, Check, LayoutGrid, List } from 'lucide-react';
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
import {
  createClassAssignment,
  fetchTeacherClassRosters,
  listAssignmentSubmissions,
  listClassAssignments,
  reviewAssignmentSubmission,
  updateClassAssignmentStatus,
} from '@/lib/portalsApi';
import type {
  AssignmentStatus,
  AssignmentSubmission,
  ClassAssignment,
  TeacherClassRoster,
} from '@/types/types';
import { TeacherWorkspaceShell } from './TeacherWorkspaceShell';

export default function TeacherAssignmentsPage() {
  const [searchParams] = useSearchParams();
  const { tenant, activeTeacherId, isAdmin, isPlatformAdmin } = useWorkspace();
  const { profile } = useAuth();

  const [rosters, setRosters] = useState<TeacherClassRoster[]>([]);
  const [classroomId, setClassroomId] = useState<string>(searchParams.get('classroom') ?? '');
  const [assignments, setAssignments] = useState<ClassAssignment[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>('');
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<'ALL' | AssignmentStatus>('ALL');
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [loading, setLoading] = useState(true);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);

  const [createAssignOpen, setCreateAssignOpen] = useState(false);
  const [assignTitle, setAssignTitle] = useState('');
  const [assignSubjectId, setAssignSubjectId] = useState('');
  const [assignInstructions, setAssignInstructions] = useState('');
  const [assignDueDate, setAssignDueDate] = useState(
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );

  const schoolId = tenant?.id ?? '';
  const teacherId = activeTeacherId ?? profile?.id ?? '';

  useEffect(() => {
    if (!schoolId || !teacherId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchTeacherClassRosters({
      schoolId,
      teacherId,
      includeAllForAdmin: (isAdmin || isPlatformAdmin) && teacherId === profile?.id,
    })
      .then((data) => {
        if (cancelled) return;
        setRosters(data);
        if (data.length > 0) {
          setClassroomId((prev) =>
            prev && data.some((c) => c.classroom_id === prev) ? prev : data[0].classroom_id
          );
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
    if (activeRoster && activeRoster.subjects.length > 0) {
      setAssignSubjectId((prev) =>
        activeRoster.subjects.some((s) => s.subject_id === prev)
          ? prev
          : activeRoster.subjects[0].subject_id
      );
    }
  }, [activeRoster]);

  useEffect(() => {
    if (!schoolId || !activeRoster) return;
    let cancelled = false;
    listClassAssignments({ schoolId, classroomId: activeRoster.classroom_id }).then((rows) => {
      if (cancelled) return;
      setAssignments(rows);
      setSelectedAssignmentId((prev) =>
        prev && rows.some((a) => a.id === prev) ? prev : rows[0]?.id ?? ''
      );
    });
    return () => {
      cancelled = true;
    };
  }, [schoolId, activeRoster]);

  const filteredAssignments = useMemo(() => {
    if (statusFilter === 'ALL') return assignments;
    return assignments.filter((a) => a.status === statusFilter);
  }, [assignments, statusFilter]);

  const activeAssignment = useMemo(
    () =>
      filteredAssignments.find((a) => a.id === selectedAssignmentId) ??
      assignments.find((a) => a.id === selectedAssignmentId) ??
      filteredAssignments[0] ??
      null,
    [filteredAssignments, assignments, selectedAssignmentId]
  );

  useEffect(() => {
    if (!schoolId || !activeAssignment) {
      setSubmissions([]);
      setFeedbackDrafts({});
      return;
    }
    let cancelled = false;
    listAssignmentSubmissions({ schoolId, assignmentId: activeAssignment.id }).then((rows) => {
      if (cancelled) return;
      setSubmissions(rows);
      const next: Record<string, string> = {};
      for (const row of rows) {
        next[row.student_id] = row.teacher_feedback ?? '';
      }
      setFeedbackDrafts(next);
    });
    return () => {
      cancelled = true;
    };
  }, [schoolId, activeAssignment]);

  const handleCreateAssignment = async () => {
    if (!schoolId || !activeRoster) return;
    try {
      const created = await createClassAssignment({
        schoolId,
        branchId: activeRoster.branch_id,
        classroomId: activeRoster.classroom_id,
        subjectId: assignSubjectId,
        title: assignTitle,
        instructions: assignInstructions,
        dueDate: assignDueDate,
        createdBy: teacherId,
      });
      const updated = await listClassAssignments({
        schoolId,
        classroomId: activeRoster.classroom_id,
      });
      setAssignments(updated);
      setSelectedAssignmentId(created.id);
      setCreateAssignOpen(false);
      setAssignTitle('');
      setAssignInstructions('');
      toast.success('Assignment published to learners and guardians');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to publish assignment');
    }
  };

  const handleToggleStatus = async (task: ClassAssignment) => {
    if (!schoolId || !activeRoster) return;
    const nextStatus: AssignmentStatus = task.status === 'ACTIVE' ? 'CLOSED' : 'ACTIVE';
    try {
      await updateClassAssignmentStatus({
        schoolId,
        assignmentId: task.id,
        status: nextStatus,
      });
      const updated = await listClassAssignments({
        schoolId,
        classroomId: activeRoster.classroom_id,
      });
      setAssignments(updated);
      toast.success(
        nextStatus === 'CLOSED' ? 'Assignment closed for submissions' : 'Assignment reopened'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update assignment status');
    }
  };

  const handleSaveFeedback = async (studentId: string) => {
    if (!schoolId || !activeAssignment) return;
    setSavingStudentId(studentId);
    try {
      await reviewAssignmentSubmission({
        schoolId,
        assignmentId: activeAssignment.id,
        studentId,
        teacherFeedback: feedbackDrafts[studentId] ?? '',
      });
      const refreshed = await listAssignmentSubmissions({
        schoolId,
        assignmentId: activeAssignment.id,
      });
      setSubmissions(refreshed);
      toast.success('Submission feedback saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save feedback');
    } finally {
      setSavingStudentId(null);
    }
  };

  const submissionByStudent = useMemo(
    () => new Map(submissions.map((s) => [s.student_id, s])),
    [submissions]
  );

  return (
    <TeacherWorkspaceShell
      title="Class Assignments"
      description="Publish homework tasks, manage submission deadlines, and review learner work separately from grading."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
            <Button
              type="button"
              variant={viewMode === 'list' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('list')}
              className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <List className="mr-1 h-3.5 w-3.5" />
              List
            </Button>
            <Button
              type="button"
              variant={viewMode === 'cards' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('cards')}
              className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="mr-1 h-3.5 w-3.5" />
              Cards
            </Button>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => setCreateAssignOpen(true)}
            disabled={!activeRoster}
            className="whitespace-nowrap shrink-0"
          >
            <BookPlus className="mr-1.5 h-3.5 w-3.5" />
            New assignment
          </Button>
        </div>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="w-64 space-y-1">
          <label className="text-xs font-medium text-muted-foreground">Class Stream</label>
          <Select
            value={activeRoster?.classroom_id ?? ''}
            onValueChange={setClassroomId}
            disabled={rosters.length === 0}
          >
            <SelectTrigger className="h-9 bg-background">
              <SelectValue placeholder="Select class" />
            </SelectTrigger>
            <SelectContent>
              {rosters.map((cls) => (
                <SelectItem key={cls.classroom_id} value={cls.classroom_id}>
                  {cls.classroom_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="inline-flex items-center rounded-lg border border-border bg-muted/30 p-0.5">
          {(['ALL', 'ACTIVE', 'CLOSED'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                statusFilter === status
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {status === 'ALL'
                ? `All (${assignments.length})`
                : status === 'ACTIVE'
                  ? `Active (${assignments.filter((a) => a.status === 'ACTIVE').length})`
                  : `Closed (${assignments.filter((a) => a.status === 'CLOSED').length})`}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading class assignments…
        </div>
      ) : !activeRoster ? (
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          No classes allocated to publish assignments.
        </div>
      ) : (
        <div className="space-y-6">
          {filteredAssignments.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center">
              <BookCheck className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium text-foreground">
                No assignments found for {activeRoster.classroom_name}
              </p>
              <Button
                type="button"
                size="sm"
                className="mt-3"
                onClick={() => setCreateAssignOpen(true)}
              >
                Publish first assignment
              </Button>
            </div>
          ) : viewMode === 'list' ? (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Assignment Title</th>
                    <th className="px-4 py-2.5">Subject</th>
                    <th className="px-4 py-2.5">Instructions</th>
                    <th className="px-4 py-2.5">Due Date</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredAssignments.map((task) => {
                    const active = task.id === activeAssignment?.id;
                    return (
                      <tr key={task.id} className={active ? 'bg-primary/5' : 'hover:bg-muted/20'}>
                        <td className="px-4 py-3 font-medium text-foreground">{task.title}</td>
                        <td className="px-4 py-3 text-muted-foreground">{task.subject_name}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground max-w-md truncate">
                          {task.instructions}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-foreground">{task.due_date}</td>
                        <td className="px-4 py-3 text-xs font-medium text-foreground">
                          {task.status}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant={active ? 'secondary' : 'outline'}
                              onClick={() => setSelectedAssignmentId(task.id)}
                              className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
                            >
                              {active ? 'Reviewing' : 'Submissions'}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleToggleStatus(task)}
                              className="h-7 px-2 text-xs whitespace-nowrap shrink-0"
                            >
                              {task.status === 'ACTIVE' ? 'Close' : 'Reopen'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredAssignments.map((task) => {
                const active = task.id === activeAssignment?.id;
                return (
                  <div
                    key={task.id}
                    className={`rounded-xl border bg-card p-4 ${
                      active ? 'border-primary' : 'border-border'
                    }`}
                  >
                    <p className="text-xs font-medium text-muted-foreground tabular-nums">
                      {task.subject_name} · Due {task.due_date} · {task.status}
                    </p>
                    <h3 className="mt-1 text-sm font-semibold text-foreground">{task.title}</h3>
                    <p className="mt-2 text-xs text-muted-foreground">{task.instructions}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={active ? 'secondary' : 'outline'}
                        onClick={() => setSelectedAssignmentId(task.id)}
                        className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
                      >
                        {active ? 'Reviewing' : 'View submissions'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleToggleStatus(task)}
                        className="h-7 px-2 text-xs whitespace-nowrap shrink-0"
                      >
                        {task.status === 'ACTIVE' ? 'Close' : 'Reopen'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeAssignment ? (
            <section className="rounded-xl border border-border bg-card">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Submissions &amp; Feedback: {activeAssignment.title}
                  </h2>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {activeAssignment.subject_name} · Due {activeAssignment.due_date} ·{' '}
                    {submissions.filter((s) => s.status !== 'PENDING').length} of{' '}
                    {activeRoster.students.length} submitted
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Admission #</th>
                      <th className="px-4 py-2.5">Learner</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Learner Response</th>
                      <th className="px-4 py-2.5">Teacher Feedback</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {activeRoster.students.map((st) => {
                      const sub = submissionByStudent.get(st.student_id);
                      const status = sub?.status ?? 'PENDING';
                      const draft = feedbackDrafts[st.student_id] ?? sub?.teacher_feedback ?? '';
                      return (
                        <tr key={st.student_id} className="hover:bg-muted/20">
                          <td className="px-4 py-3 font-mono text-xs text-muted-foreground tabular-nums">
                            {st.admission_number}
                          </td>
                          <td className="px-4 py-3 font-medium text-foreground">
                            {st.first_name} {st.last_name}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-foreground">
                            {status}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {sub?.submission_note ?? 'Not submitted yet'}
                          </td>
                          <td className="px-4 py-3">
                            <Input
                              value={draft}
                              onChange={(e) =>
                                setFeedbackDrafts((prev) => ({
                                  ...prev,
                                  [st.student_id]: e.target.value,
                                }))
                              }
                              className="h-8 text-xs"
                              placeholder="Feedback for learner and parent"
                            />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={savingStudentId === st.student_id}
                              onClick={() => void handleSaveFeedback(st.student_id)}
                              className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
                            >
                              <Check className="mr-1 h-3 w-3" />
                              {savingStudentId === st.student_id ? 'Saving…' : 'Save feedback'}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
      )}

      <Dialog open={createAssignOpen} onOpenChange={setCreateAssignOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Homework Assignment</DialogTitle>
            <DialogDescription>
              Publish a task visible to learners and guardians in {activeRoster?.classroom_name}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Subject</label>
              <Select value={assignSubjectId} onValueChange={setAssignSubjectId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose subject" />
                </SelectTrigger>
                <SelectContent>
                  {activeRoster?.subjects.map((s) => (
                    <SelectItem key={s.subject_id} value={s.subject_id}>
                      {s.subject_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label htmlFor="assign-title" className="text-xs font-medium text-foreground">
                Title
              </label>
              <Input
                id="assign-title"
                value={assignTitle}
                onChange={(e) => setAssignTitle(e.target.value)}
                placeholder="e.g. Trigonometry Practice Worksheet 5"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Due Date</label>
              <Input
                type="date"
                value={assignDueDate}
                onChange={(e) => setAssignDueDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Instructions</label>
              <Textarea
                rows={3}
                value={assignInstructions}
                onChange={(e) => setAssignInstructions(e.target.value)}
                placeholder="Describe expected work, submission notes, or reading chapters."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateAssignOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void handleCreateAssignment()}>Publish task</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TeacherWorkspaceShell>
  );
}
