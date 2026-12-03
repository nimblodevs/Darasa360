import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Inbox,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { logAudit } from '@/lib/api';
import {
  DEMO_REQUEST_STATUS_LABEL,
  DEMO_REQUEST_STATUS_TONE,
  DEMO_SPECIALISTS,
  listDemoRequests,
  updateDemoRequest,
} from '@/lib/demo-requests';
import { formatDateTime } from '@/lib/format';
import { schoolInitials } from '@/lib/school-profile';
import type { DemoRequest, DemoRequestStatus } from '@/types/types';

type StatusFilter = DemoRequestStatus | 'all';

interface DeclineDraft {
  request: DemoRequest;
  assignedSpecialist: string;
  scheduledFor: string;
  reviewNotes: string;
}

function MetricCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: typeof Inbox;
}) {
  return (
    <Card className="paper-surface">
      <CardContent className="flex items-start justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">{value}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
        </div>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-border bg-muted/60 text-primary">
          <Icon className="h-4 w-4" />
        </span>
      </CardContent>
    </Card>
  );
}

export default function AdminDemoRequestsPage() {
  const { profile } = useAuth();
  const { isPlatformAdmin } = useWorkspace();

  const [requests, setRequests] = useState<DemoRequest[]>(() => listDemoRequests());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [reviewTarget, setReviewTarget] = useState<DemoRequest | null>(null);
  const [assignedSpecialist, setAssignedSpecialist] = useState<string>(DEMO_SPECIALISTS[0]);
  const [scheduledFor, setScheduledFor] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');

  const [declineDraft, setDeclineDraft] = useState<DeclineDraft | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reviewerName = useMemo(() => {
    if (!profile) return 'Platform Admin';
    const full = `${profile.first_name} ${profile.last_name}`.trim();
    return full || profile.email;
  }, [profile]);

  const reloadRequests = useCallback(() => {
    setRequests(listDemoRequests());
  }, []);

  const totals = useMemo(
    () => ({
      total: requests.length,
      pending: requests.filter((item) => item.status === 'PENDING').length,
      underReview: requests.filter((item) => item.status === 'UNDER_REVIEW').length,
      approved: requests.filter((item) => item.status === 'APPROVED').length,
    }),
    [requests]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return requests.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!term) return true;
      return `${item.reference_code} ${item.school_name} ${item.first_name} ${item.last_name} ${item.email} ${item.role_title} ${item.assigned_specialist ?? ''}`
        .toLowerCase()
        .includes(term);
    });
  }, [requests, search, statusFilter]);

  const pagination = usePagination(filtered);

  function openReviewDialog(req: DemoRequest) {
    setReviewTarget(req);
    setAssignedSpecialist(req.assigned_specialist || DEMO_SPECIALISTS[0]);
    setScheduledFor(req.scheduled_for ? req.scheduled_for.slice(0, 16) : '');
    setReviewNotes(req.review_notes ?? '');
  }

  function openDeclinePrompt(req: DemoRequest, fromDialog: boolean) {
    if (fromDialog) {
      setReviewTarget(null);
      setDeclineDraft({
        request: req,
        assignedSpecialist,
        scheduledFor,
        reviewNotes,
      });
    } else {
      setDeclineDraft({
        request: req,
        assignedSpecialist: req.assigned_specialist || DEMO_SPECIALISTS[0],
        scheduledFor: req.scheduled_for ? req.scheduled_for.slice(0, 16) : '',
        reviewNotes: req.review_notes ?? '',
      });
    }
    setRejectionReason(req.rejection_reason ?? '');
  }

  async function recordAuditSafe(
    previous: DemoRequest,
    updated: DemoRequest,
    actionLabel: string
  ) {
    try {
      await logAudit({
        action: actionLabel,
        entity_type: 'DemoRequest',
        entity_id: updated.id,
        old_values: {
          status: previous.status,
          assigned_specialist: previous.assigned_specialist,
          scheduled_for: previous.scheduled_for,
        },
        new_values: {
          status: updated.status,
          assigned_specialist: updated.assigned_specialist,
          scheduled_for: updated.scheduled_for,
        },
      });
    } catch {
      // Non-blocking audit logging
    }
  }

  async function handleProcessAction(
    target: DemoRequest,
    nextStatus: 'UNDER_REVIEW' | 'APPROVED',
    draft?: { specialist: string; scheduled: string; notes: string }
  ) {
    setSubmitting(true);
    try {
      const specialist = draft?.specialist ?? target.assigned_specialist ?? DEMO_SPECIALISTS[0];
      const scheduled = draft ? draft.scheduled.trim() || null : target.scheduled_for;
      const notes = draft ? draft.notes.trim() || null : target.review_notes;

      const updated = updateDemoRequest(target.id, {
        status: nextStatus,
        assigned_specialist: specialist,
        scheduled_for: scheduled,
        review_notes: notes,
        reviewed_by: reviewerName,
      });

      await recordAuditSafe(
        target,
        updated,
        nextStatus === 'APPROVED' ? 'APPROVE' : 'UPDATE'
      );

      reloadRequests();
      setReviewTarget(null);
      toast.success(
        nextStatus === 'APPROVED'
          ? `Approved demo request for ${updated.school_name}.`
          : `Saved processing update for ${updated.school_name}.`
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update demo request.');
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmDecline() {
    if (!declineDraft) return;
    const reason = rejectionReason.trim();
    if (!reason) {
      toast.error('Provide a clear reason before declining this demo request.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = updateDemoRequest(declineDraft.request.id, {
        status: 'REJECTED',
        assigned_specialist: declineDraft.assignedSpecialist || null,
        scheduled_for: null,
        review_notes: declineDraft.reviewNotes.trim() || null,
        rejection_reason: reason,
        reviewed_by: reviewerName,
      });

      await recordAuditSafe(declineDraft.request, updated, 'REJECT');

      reloadRequests();
      setDeclineDraft(null);
      setRejectionReason('');
      toast.success(`Declined demo request for ${updated.school_name}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not decline demo request.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!isPlatformAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Platform" title="Demo requests" />
        <EmptyState
          title="Platform administrator access required"
          description="Demo request review, processing, and approvals are restricted to platform super administrators."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform"
        title="Demo requests"
        description="Review incoming school demo bookings, assign specialists, schedule walkthroughs, and approve or decline access."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                reloadRequests();
                toast.success('Demo request queue refreshed.');
              }}
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button size="sm" asChild>
              <Link to="/onboard">
                <Plus className="h-4 w-4" />
                Onboard school
              </Link>
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <MetricCard
          label="Total requests"
          value={String(totals.total)}
          hint="All school demo submissions"
          icon={Inbox}
        />
        <MetricCard
          label="Pending review"
          value={String(totals.pending)}
          hint="Awaiting super admin triage"
          icon={Clock}
        />
        <MetricCard
          label="In review"
          value={String(totals.underReview)}
          hint="Assigned & being processed"
          icon={UserCheck}
        />
        <MetricCard
          label="Approved"
          value={String(totals.approved)}
          hint="Cleared for live walkthrough"
          icon={CheckCircle2}
        />
      </div>

      <Card className="paper-surface min-w-0">
        <CardContent className="p-0">
          <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center">
            <div className="relative w-full md:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search demo requests"
                className="pl-8 pr-2"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by school, applicant, email, or ref"
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as StatusFilter)}
            >
              <SelectTrigger aria-label="Filter by status" className="h-9 w-full px-3 md:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="PENDING">Pending review</SelectItem>
                <SelectItem value="UNDER_REVIEW">In review</SelectItem>
                <SelectItem value="APPROVED">Approved</SelectItem>
                <SelectItem value="REJECTED">Declined</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs tabular-nums text-muted-foreground md:ml-auto">
              {filtered.length} of {requests.length} requests
            </p>
          </div>

          {filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No demo requests match"
                description="Adjust your search term or status filter to view other submissions."
              />
            </div>
          ) : (
            <>
            <div className="w-full max-w-full overflow-x-auto">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-[0.16em] text-muted-foreground">
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Reference</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">School & Applicant</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Specialist</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Walkthrough</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagination.pageItems.map((req) => (
                    <tr
                      key={req.id}
                      className="border-b border-border/60 last:border-0 hover:bg-page/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3 align-top">
                        <p className="font-mono text-xs font-semibold text-foreground">
                          {req.reference_code}
                        </p>
                        <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                          {formatDateTime(req.created_at)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 align-top">
                        <div className="flex items-start gap-3">
                          <span className="seal-stamp h-8 w-8 shrink-0 text-[11px]">
                            {schoolInitials(req.school_name)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium text-foreground">{req.school_name}</p>
                            <p className="text-xs text-muted-foreground">
                              {req.first_name} {req.last_name} · {req.role_title}
                            </p>
                            <p className="text-xs text-muted-foreground">{req.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 align-top text-foreground">
                        {req.assigned_specialist ?? (
                          <span className="text-muted-foreground">Unassigned</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 align-top tabular-nums">
                        {req.scheduled_for ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-foreground">
                            <CalendarClock className="h-3.5 w-3.5 text-forest" />
                            {formatDateTime(req.scheduled_for)}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">Not scheduled</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 align-top">
                        <StatusBadge
                          label={DEMO_REQUEST_STATUS_LABEL[req.status]}
                          tone={DEMO_REQUEST_STATUS_TONE[req.status]}
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right align-top">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5"
                            onClick={() => openReviewDialog(req)}
                          >
                            <ClipboardCheck className="h-3.5 w-3.5" />
                            Review
                          </Button>
                          {req.status !== 'APPROVED' ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-forest"
                              aria-label={`Approve ${req.school_name}`}
                              title="Quick approve"
                              disabled={submitting}
                              onClick={() => void handleProcessAction(req, 'APPROVED')}
                            >
                              <Check className="h-4 w-4" />
                            </Button>
                          ) : null}
                          {req.status !== 'REJECTED' ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-destructive"
                              aria-label={`Decline ${req.school_name}`}
                              title="Decline request"
                              disabled={submitting}
                              onClick={() => openDeclinePrompt(req, false)}
                            >
                              <XCircle className="h-4 w-4" />
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground"
                            aria-label={`Open status page for ${req.school_name}`}
                            title="Preview applicant status page"
                            asChild
                          >
                            <Link
                              to="/demo/status"
                              state={{ requestId: req.id, email: req.email }}
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Link>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={pagination.page}
              pageSize={pagination.pageSize}
              totalItems={pagination.totalItems}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
              itemLabel="requests"
            />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => {
          if (!open && !submitting) setReviewTarget(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          {reviewTarget ? (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    {reviewTarget.reference_code}
                  </span>
                  <StatusBadge
                    label={DEMO_REQUEST_STATUS_LABEL[reviewTarget.status]}
                    tone={DEMO_REQUEST_STATUS_TONE[reviewTarget.status]}
                  />
                </div>
                <DialogTitle className="pt-1">{reviewTarget.school_name}</DialogTitle>
                <DialogDescription>
                  Submitted {formatDateTime(reviewTarget.created_at)} by {reviewTarget.first_name}{' '}
                  {reviewTarget.last_name} ({reviewTarget.role_title}) · {reviewTarget.email}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                {reviewTarget.status === 'REJECTED' && reviewTarget.rejection_reason ? (
                  <div className="rounded-md border border-error-border bg-error-soft p-3 text-xs text-error">
                    <p className="font-semibold">Recorded decline reason</p>
                    <p className="mt-1 leading-relaxed">{reviewTarget.rejection_reason}</p>
                  </div>
                ) : null}

                {reviewTarget.reviewed_by ? (
                  <p className="text-xs text-muted-foreground">
                    Last updated by <span className="font-medium text-foreground">{reviewTarget.reviewed_by}</span>
                    {reviewTarget.reviewed_at ? ` on ${formatDateTime(reviewTarget.reviewed_at)}` : ''}.
                  </p>
                ) : null}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="demo-specialist">Assigned specialist</Label>
                    <Select
                      value={assignedSpecialist}
                      onValueChange={setAssignedSpecialist}
                    >
                      <SelectTrigger id="demo-specialist">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DEMO_SPECIALISTS.map((specialist) => (
                          <SelectItem key={specialist} value={specialist}>
                            {specialist}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="demo-schedule">Walkthrough date & time</Label>
                    <Input
                      id="demo-schedule"
                      type="datetime-local"
                      value={scheduledFor}
                      onChange={(event) => setScheduledFor(event.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="demo-review-notes">Internal & applicant review notes</Label>
                  <Textarea
                    id="demo-review-notes"
                    rows={3}
                    value={reviewNotes}
                    onChange={(event) => setReviewNotes(event.target.value)}
                    placeholder="Add walkthrough agenda, campus scope, or follow-up notes..."
                  />
                </div>

                {reviewTarget.status === 'APPROVED' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 p-3 text-xs">
                    <span className="text-muted-foreground">
                      Ready to provision this school workspace?
                    </span>
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/onboard">
                        <Plus className="h-3.5 w-3.5" />
                        Proceed to school onboarding
                      </Link>
                    </Button>
                  </div>
                ) : null}
              </div>

              <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="border-error-border text-error hover:bg-error-soft hover:text-error"
                    disabled={submitting}
                    onClick={() => openDeclinePrompt(reviewTarget, true)}
                  >
                    <XCircle className="h-4 w-4" />
                    Decline
                  </Button>
                  <Button type="button" variant="ghost" size="sm" asChild>
                    <Link
                      to="/demo/status"
                      state={{ requestId: reviewTarget.id, email: reviewTarget.email }}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Status page
                    </Link>
                  </Button>
                </div>

                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() =>
                      void handleProcessAction(reviewTarget, 'UNDER_REVIEW', {
                        specialist: assignedSpecialist,
                        scheduled: scheduledFor,
                        notes: reviewNotes,
                      })
                    }
                  >
                    Save as in review
                  </Button>
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      void handleProcessAction(reviewTarget, 'APPROVED', {
                        specialist: assignedSpecialist,
                        scheduled: scheduledFor,
                        notes: reviewNotes,
                      })
                    }
                  >
                    <Check className="h-4 w-4" />
                    Approve request
                  </Button>
                </div>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {declineDraft ? (
        <ConfirmationDialog
          title={`Decline ${declineDraft.request.school_name}?`}
          description="This marks the demo request as declined and shows the feedback below on the applicant's status page."
          confirmLabel="Decline request"
          confirmDisabled={!rejectionReason.trim()}
          isDestructive
          isPending={submitting}
          onConfirm={() => void confirmDecline()}
          onCancel={() => {
            setDeclineDraft(null);
            setRejectionReason('');
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="demo-rejection-reason">Reason for declining</Label>
            <Textarea
              id="demo-rejection-reason"
              rows={3}
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              placeholder="Explain why this demo request cannot be approved yet (e.g., institutional email required)."
            />
          </div>
        </ConfirmationDialog>
      ) : null}
    </div>
  );
}
