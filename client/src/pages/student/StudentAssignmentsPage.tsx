import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, LayoutGrid, List, Send } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { formatDate } from '@/lib/format';
import { fetchStudentPortalSnapshot, submitStudentAssignment } from '@/lib/portalsApi';
import type { ChildAssignmentItem, StudentPortalSnapshot, SubmissionStatus } from '@/types/types';
import { StudentWorkspaceShell } from './StudentWorkspaceShell';

export default function StudentAssignmentsPage() {
  const { tenant, student } = useWorkspace();
  const [snapshot, setSnapshot] = useState<StudentPortalSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [statusFilter, setStatusFilter] = useState<'ALL' | SubmissionStatus>('ALL');
  const [activeTask, setActiveTask] = useState<ChildAssignmentItem | null>(null);
  const [submissionNote, setSubmissionNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const schoolId = tenant?.id ?? student?.tenant_id ?? '';
  const studentId = student?.id ?? '';

  const loadSnapshot = async () => {
    if (!schoolId || !student) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetchStudentPortalSnapshot({ schoolId, student });
      setSnapshot(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, studentId]);

  const assignments = snapshot?.academics.assignments ?? [];
  const filteredAssignments = useMemo(
    () =>
      assignments.filter(
        (item) => statusFilter === 'ALL' || item.submission_status === statusFilter
      ),
    [assignments, statusFilter]
  );

  const openSubmitDialog = (task: ChildAssignmentItem) => {
    setActiveTask(task);
    setSubmissionNote(task.submission_note ?? '');
  };

  const handleSubmitWork = async () => {
    if (!activeTask || !student || !schoolId) return;
    if (!submissionNote.trim()) {
      toast.error('Please enter your response or submission summary before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      const saved = await submitStudentAssignment({
        schoolId,
        assignmentId: activeTask.assignment_id,
        studentId: student.id,
        submissionNote,
      });
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              academics: {
                ...prev.academics,
                assignments: prev.academics.assignments.map((a) =>
                  a.assignment_id === activeTask.assignment_id
                    ? {
                        ...a,
                        submission_status: saved.status,
                        submission_note: saved.submission_note,
                        submitted_at: saved.submitted_at,
                      }
                    : a
                ),
              },
            }
          : prev
      );
      toast.success(`Work submitted for "${activeTask.title}".`);
      setActiveTask(null);
      setSubmissionNote('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit assignment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StudentWorkspaceShell
      title="Assignments"
      description="View homework tasks assigned to your class, track due dates, and submit work summaries."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter assignments by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | SubmissionStatus)}
            className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground"
          >
            <option value="ALL">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="REVIEWED">Reviewed</option>
          </select>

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
        </div>
      }
    >
      {loading ? (
        <LoadingBlock label="Loading class assignments" />
      ) : filteredAssignments.length === 0 ? (
        <EmptyState
          title={assignments.length === 0 ? 'No assignments posted yet' : 'No matching assignments'}
          description={
            assignments.length === 0
              ? 'Assignments published by your subject teachers will appear here.'
              : 'Adjust the status filter above to see other tasks.'
          }
        />
      ) : viewMode === 'list' ? (
        <section className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Assignment</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Instructions</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredAssignments.map((task) => (
                  <tr key={task.assignment_id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-medium text-foreground">{task.title}</td>
                    <td className="px-4 py-3 text-muted-foreground">{task.subject_name}</td>
                    <td className="max-w-xs px-4 py-3 text-xs text-muted-foreground">
                      <p className="line-clamp-2">{task.instructions}</p>
                      {task.submission_note ? (
                        <p className="mt-1 text-[11px] text-foreground">
                          Your note: {task.submission_note}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">
                      {formatDate(task.due_date)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={task.submission_status}
                        tone={
                          task.submission_status === 'REVIEWED'
                            ? 'positive'
                            : task.submission_status === 'SUBMITTED'
                              ? 'neutral'
                              : 'caution'
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant={task.submission_status === 'PENDING' ? 'default' : 'outline'}
                        onClick={() => openSubmitDialog(task)}
                        className="whitespace-nowrap shrink-0"
                      >
                        {task.submission_status === 'PENDING' ? (
                          <>
                            <Send className="mr-1.5 h-3.5 w-3.5" />
                            Submit Work
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                            Update Note
                          </>
                        )}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredAssignments.map((task) => (
            <Card key={task.assignment_id} className="rounded-xl border border-border bg-card">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{task.title}</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {task.subject_name} · Due {formatDate(task.due_date)}
                    </p>
                  </div>
                  <StatusBadge
                    label={task.submission_status}
                    tone={
                      task.submission_status === 'REVIEWED'
                        ? 'positive'
                        : task.submission_status === 'SUBMITTED'
                          ? 'neutral'
                          : 'caution'
                    }
                  />
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="text-xs leading-relaxed text-muted-foreground">{task.instructions}</p>
                {task.submission_note ? (
                  <p className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-foreground">
                    Submitted note: {task.submission_note}
                  </p>
                ) : null}
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant={task.submission_status === 'PENDING' ? 'default' : 'outline'}
                    onClick={() => openSubmitDialog(task)}
                    className="whitespace-nowrap shrink-0"
                  >
                    {task.submission_status === 'PENDING' ? 'Submit Work' : 'Update Note'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(activeTask)}
        onOpenChange={(open) => {
          if (!open) setActiveTask(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit Assignment Work</DialogTitle>
            <DialogDescription>
              {activeTask
                ? `${activeTask.title} (${activeTask.subject_name}) · Due ${formatDate(activeTask.due_date)}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {activeTask?.instructions ? (
              <p className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                {activeTask.instructions}
              </p>
            ) : null}
            <div className="space-y-1.5">
              <label
                htmlFor="assignment-submission-note"
                className="text-xs font-medium text-foreground"
              >
                Your response / completion note
              </label>
              <Textarea
                id="assignment-submission-note"
                rows={4}
                placeholder="Summarize your completed work, key answers, or notebook reference…"
                value={submissionNote}
                onChange={(e) => setSubmissionNote(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setActiveTask(null)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="button" onClick={() => void handleSubmitWork()} disabled={submitting}>
              {submitting ? 'Submitting…' : 'Confirm Submission'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </StudentWorkspaceShell>
  );
}
