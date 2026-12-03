import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileCheck2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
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
import { logAudit, updateTenant } from '@/lib/api';
import { formatDateTime, TENANT_STATUS_LABEL } from '@/lib/format';
import {
  listSchoolApprovals,
  SCHOOL_APPROVAL_STATUS_LABEL,
  SCHOOL_APPROVAL_STATUS_TONE,
  updateSchoolApproval,
} from '@/lib/school-approvals';
import { schoolInitials } from '@/lib/school-profile';
import type { SchoolApprovalRecord, SchoolApprovalStatus, TenantStatus } from '@/types/types';

type StatusFilter = SchoolApprovalStatus | 'all';

interface RejectDraft {
  record: SchoolApprovalRecord;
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
  icon: typeof ShieldCheck;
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

export default function AdminSchoolApprovalsPage() {
  const { profile } = useAuth();
  const { isPlatformAdmin, schools, tenant, switchSchool, refresh } = useWorkspace();

  const [records, setRecords] = useState<SchoolApprovalRecord[]>(() => listSchoolApprovals());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [reviewTarget, setReviewTarget] = useState<SchoolApprovalRecord | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');

  const [rejectDraft, setRejectDraft] = useState<RejectDraft | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reviewerName = useMemo(() => {
    if (!profile) return 'Platform Admin';
    const full = `${profile.first_name} ${profile.last_name}`.trim();
    return full || profile.email;
  }, [profile]);

  const directoryIds = useMemo(
    () => new Set(schools.map((entry) => entry.school_id)),
    [schools]
  );

  const reloadRecords = useCallback(() => {
    setRecords(listSchoolApprovals());
  }, []);

  const totals = useMemo(
    () => ({
      total: records.length,
      pending: records.filter((item) => item.status === 'PENDING_APPROVAL').length,
      inProgress: records.filter(
        (item) => item.status === 'UNDER_REVIEW' || item.status === 'CHANGES_REQUESTED'
      ).length,
      approved: records.filter((item) => item.status === 'APPROVED').length,
    }),
    [records]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return records.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!term) return true;
      return `${item.school_name} ${item.school_code} ${item.school_slug} ${item.admin_name} ${item.admin_email} ${item.county}`
        .toLowerCase()
        .includes(term);
    });
  }, [records, search, statusFilter]);

  const pagination = usePagination(filtered);

  function openReviewDialog(record: SchoolApprovalRecord) {
    setReviewTarget(record);
    setReviewNotes(record.review_notes ?? '');
  }

  function openRejectPrompt(record: SchoolApprovalRecord, fromDialog: boolean) {
    if (fromDialog) {
      setReviewTarget(null);
      setRejectDraft({ record, reviewNotes });
    } else {
      setRejectDraft({ record, reviewNotes: record.review_notes ?? '' });
    }
    setRejectionReason(record.rejection_reason ?? '');
  }

  async function syncTenantStatusIfPresent(
    record: SchoolApprovalRecord,
    nextStatus: SchoolApprovalStatus
  ) {
    if (!directoryIds.has(record.tenant_id)) return;

    const nextTenantStatus: TenantStatus =
      nextStatus === 'APPROVED'
        ? record.requested_status === 'TRIAL'
          ? 'TRIAL'
          : 'ACTIVE'
        : 'SUSPENDED';

    try {
      if (tenant?.id !== record.tenant_id) {
        await switchSchool(record.tenant_id);
      }
      await updateTenant(record.tenant_id, { status: nextTenantStatus });
      await refresh();
    } catch {
      // Keep approval workflow resilient even if tenant switching is unavailable
    }
  }

  async function recordAuditSafe(
    previous: SchoolApprovalRecord,
    updated: SchoolApprovalRecord,
    actionLabel: string
  ) {
    try {
      await logAudit({
        action: actionLabel,
        entity_type: 'SchoolOnboardingApproval',
        entity_id: updated.tenant_id,
        old_values: { status: previous.status },
        new_values: { status: updated.status, reviewer: updated.reviewer_name },
      });
    } catch {
      // Non-blocking audit logging
    }
  }

  async function handleTransition(
    target: SchoolApprovalRecord,
    nextStatus: 'UNDER_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED',
    notes?: string
  ) {
    const trimmedNotes = (notes ?? target.review_notes ?? '').trim();
    if (nextStatus === 'CHANGES_REQUESTED' && !trimmedNotes) {
      toast.error('Add review notes explaining the requested changes.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = updateSchoolApproval(target.id, {
        status: nextStatus,
        reviewer_name: reviewerName,
        review_notes: trimmedNotes || null,
        rejection_reason: nextStatus === 'CHANGES_REQUESTED' ? trimmedNotes : null,
      });

      await syncTenantStatusIfPresent(target, nextStatus);
      await recordAuditSafe(
        target,
        updated,
        nextStatus === 'APPROVED' ? 'APPROVE' : 'UPDATE'
      );

      reloadRecords();
      setReviewTarget(null);

      if (nextStatus === 'APPROVED') {
        toast.success(`${updated.school_name} approved and activated.`);
      } else if (nextStatus === 'CHANGES_REQUESTED') {
        toast.success(`Requested onboarding changes for ${updated.school_name}.`);
      } else {
        toast.success(`Marked ${updated.school_name} as under review.`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update approval status.');
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmReject() {
    if (!rejectDraft) return;
    const reason = rejectionReason.trim();
    if (!reason) {
      toast.error('Provide a rejection reason before rejecting this onboarding submission.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = updateSchoolApproval(rejectDraft.record.id, {
        status: 'REJECTED',
        reviewer_name: reviewerName,
        review_notes: rejectDraft.reviewNotes.trim() || null,
        rejection_reason: reason,
      });

      await syncTenantStatusIfPresent(rejectDraft.record, 'REJECTED');
      await recordAuditSafe(rejectDraft.record, updated, 'REJECT');

      reloadRecords();
      setRejectDraft(null);
      setRejectionReason('');
      toast.success(`Rejected onboarding submission for ${updated.school_name}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not reject onboarding submission.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!isPlatformAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Platform" title="School onboarding approvals" />
        <EmptyState
          title="Platform administrator access required"
          description="Only platform super administrators can review, approve, or reject school onboarding submissions."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform"
        title="School onboarding approvals"
        description="Verify compliance documents, review institutional details, and approve or return newly onboarded schools before activation."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                reloadRecords();
                toast.success('School approval queue refreshed.');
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
          label="Total onboardings"
          value={String(totals.total)}
          hint="Submitted through onboarding"
          icon={Building2}
        />
        <MetricCard
          label="Pending approval"
          value={String(totals.pending)}
          hint="Awaiting initial review"
          icon={Clock}
        />
        <MetricCard
          label="In review"
          value={String(totals.inProgress)}
          hint="Under verification or changes"
          icon={AlertCircle}
        />
        <MetricCard
          label="Approved"
          value={String(totals.approved)}
          hint="Activated workspaces"
          icon={CheckCircle2}
        />
      </div>

      <Card className="paper-surface min-w-0">
        <CardContent className="p-0">
          <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center">
            <div className="relative w-full md:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search school onboarding approvals"
                className="pl-8 pr-2"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by school, code, admin, or county"
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as StatusFilter)}
            >
              <SelectTrigger aria-label="Filter approval status" className="h-9 w-full px-3 md:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="PENDING_APPROVAL">Pending approval</SelectItem>
                <SelectItem value="UNDER_REVIEW">Under review</SelectItem>
                <SelectItem value="CHANGES_REQUESTED">Changes requested</SelectItem>
                <SelectItem value="APPROVED">Approved</SelectItem>
                <SelectItem value="REJECTED">Rejected</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs tabular-nums text-muted-foreground md:ml-auto">
              {filtered.length} of {records.length} submissions
            </p>
          </div>

          {filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No onboarding submissions match"
                description="Adjust the search or status filter, or onboard a new school to start an approval workflow."
              />
            </div>
          ) : (
            <>
            <div className="w-full max-w-full overflow-x-auto">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-[0.16em] text-muted-foreground">
                    <th className="whitespace-nowrap px-4 py-3 font-medium">School</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Primary Admin</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Verification</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Submitted</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Approval Status</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagination.pageItems.map((record) => {
                    const hasDirectoryEntry = directoryIds.has(record.tenant_id);
                    return (
                      <tr
                        key={record.id}
                        className="border-b border-border/60 last:border-0 hover:bg-page/40"
                      >
                        <td className="whitespace-nowrap px-4 py-3 align-top">
                          <div className="flex items-start gap-3">
                            <span className="seal-stamp h-8 w-8 shrink-0 text-[11px]">
                              {schoolInitials(record.school_name)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-medium text-foreground">{record.school_name}</p>
                              <p className="text-xs text-muted-foreground">
                                <span className="font-mono">{record.school_code}</span> ·{' '}
                                {record.school_type === 'MULTI_BRANCH'
                                  ? `Multi-branch (${record.branch_count})`
                                  : 'Standalone'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 align-top">
                          <p className="font-medium text-foreground">{record.admin_name}</p>
                          <p className="text-xs text-muted-foreground">{record.admin_email}</p>
                          <p className="text-xs text-muted-foreground">{record.official_phone}</p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 align-top">
                          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                            <FileCheck2 className="h-3.5 w-3.5 text-forest" />
                            {record.documents_count} compliance{' '}
                            {record.documents_count === 1 ? 'doc' : 'docs'}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {record.county} · Target: {TENANT_STATUS_LABEL[record.requested_status]}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 align-top">
                          <p className="text-xs tabular-nums text-foreground">
                            {formatDateTime(record.submitted_at)}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {record.reviewer_name
                              ? `Reviewer: ${record.reviewer_name}`
                              : 'Unassigned'}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 align-top">
                          <StatusBadge
                            label={SCHOOL_APPROVAL_STATUS_LABEL[record.status]}
                            tone={SCHOOL_APPROVAL_STATUS_TONE[record.status]}
                          />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right align-top">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 gap-1.5"
                              onClick={() => openReviewDialog(record)}
                            >
                              <ClipboardCheck className="h-3.5 w-3.5" />
                              Review
                            </Button>
                            {record.status !== 'APPROVED' ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground hover:text-forest"
                                aria-label={`Approve ${record.school_name}`}
                                title="Approve and activate school"
                                disabled={submitting}
                                onClick={() => void handleTransition(record, 'APPROVED')}
                              >
                                <Check className="h-4 w-4" />
                              </Button>
                            ) : null}
                            {record.status !== 'REJECTED' ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                aria-label={`Reject ${record.school_name}`}
                                title="Reject onboarding"
                                disabled={submitting}
                                onClick={() => openRejectPrompt(record, false)}
                              >
                                <XCircle className="h-4 w-4" />
                              </Button>
                            ) : null}
                            {hasDirectoryEntry ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground"
                                aria-label={`Open profile for ${record.school_name}`}
                                title="Open school profile"
                                asChild
                              >
                                <Link
                                  to={`/school-profile?schoolId=${encodeURIComponent(record.tenant_id)}`}
                                >
                                  <ExternalLink className="h-4 w-4" />
                                </Link>
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={pagination.page}
              pageSize={pagination.pageSize}
              totalItems={pagination.totalItems}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
              itemLabel="submissions"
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
                    {reviewTarget.school_code}
                  </span>
                  <StatusBadge
                    label={SCHOOL_APPROVAL_STATUS_LABEL[reviewTarget.status]}
                    tone={SCHOOL_APPROVAL_STATUS_TONE[reviewTarget.status]}
                  />
                </div>
                <DialogTitle className="pt-1">{reviewTarget.school_name}</DialogTitle>
                <DialogDescription>
                  Slug <span className="font-mono">{reviewTarget.school_slug}</span> ·{' '}
                  {reviewTarget.county} ·{' '}
                  {reviewTarget.school_type === 'MULTI_BRANCH'
                    ? `Multi-branch (${reviewTarget.branch_count} branches)`
                    : 'Standalone school'}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                {reviewTarget.rejection_reason ? (
                  <div className="rounded-md border border-error-border bg-error-soft p-3 text-xs text-error">
                    <p className="font-semibold">Recorded feedback / rejection reason</p>
                    <p className="mt-1 leading-relaxed">{reviewTarget.rejection_reason}</p>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-muted/30 p-3.5 text-xs sm:grid-cols-2">
                  <div>
                    <p className="font-semibold uppercase tracking-wide text-muted-foreground">
                      Primary school admin
                    </p>
                    <p className="mt-1 font-medium text-foreground">{reviewTarget.admin_name}</p>
                    <p className="text-muted-foreground">{reviewTarget.admin_email}</p>
                  </div>
                  <div>
                    <p className="font-semibold uppercase tracking-wide text-muted-foreground">
                      Institutional contact
                    </p>
                    <p className="mt-1 font-medium text-foreground">{reviewTarget.school_email}</p>
                    <p className="text-muted-foreground">{reviewTarget.official_phone}</p>
                  </div>
                  <div>
                    <p className="font-semibold uppercase tracking-wide text-muted-foreground">
                      Target post-approval status
                    </p>
                    <p className="mt-1 font-medium text-foreground">
                      {TENANT_STATUS_LABEL[reviewTarget.requested_status]}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold uppercase tracking-wide text-muted-foreground">
                      Submitted
                    </p>
                    <p className="mt-1 font-medium text-foreground">
                      {formatDateTime(reviewTarget.submitted_at)}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Uploaded compliance documents ({reviewTarget.documents_count})
                  </Label>
                  {reviewTarget.document_names.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {reviewTarget.document_names.map((docName) => (
                        <span
                          key={docName}
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-page px-2.5 py-1 text-xs text-foreground"
                        >
                          <FileCheck2 className="h-3 w-3 text-forest" />
                          {docName}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">No compliance document filenames listed.</p>
                  )}
                </div>

                {reviewTarget.reviewer_name ? (
                  <p className="text-xs text-muted-foreground">
                    Last reviewed by{' '}
                    <span className="font-medium text-foreground">{reviewTarget.reviewer_name}</span>
                    {reviewTarget.reviewed_at
                      ? ` on ${formatDateTime(reviewTarget.reviewed_at)}`
                      : ''}
                    .
                  </p>
                ) : null}

                <div className="space-y-1.5">
                  <Label htmlFor="school-approval-notes">Verification & approval notes</Label>
                  <Textarea
                    id="school-approval-notes"
                    rows={3}
                    value={reviewNotes}
                    onChange={(event) => setReviewNotes(event.target.value)}
                    placeholder="Record compliance certificate checks, requested corrections, or activation notes..."
                  />
                </div>
              </div>

              <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="border-error-border text-error hover:bg-error-soft hover:text-error"
                    disabled={submitting}
                    onClick={() => openRejectPrompt(reviewTarget, true)}
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() =>
                      void handleTransition(reviewTarget, 'CHANGES_REQUESTED', reviewNotes)
                    }
                  >
                    Request changes
                  </Button>
                </div>

                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() =>
                      void handleTransition(reviewTarget, 'UNDER_REVIEW', reviewNotes)
                    }
                  >
                    Mark under review
                  </Button>
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleTransition(reviewTarget, 'APPROVED', reviewNotes)}
                  >
                    <Check className="h-4 w-4" />
                    Approve & activate
                  </Button>
                </div>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {rejectDraft ? (
        <ConfirmationDialog
          title={`Reject ${rejectDraft.record.school_name}?`}
          description="Rejecting this onboarding submission keeps the school workspace suspended and logs the reason below."
          confirmLabel="Reject onboarding"
          confirmDisabled={!rejectionReason.trim()}
          isDestructive
          isPending={submitting}
          onConfirm={() => void confirmReject()}
          onCancel={() => {
            setRejectDraft(null);
            setRejectionReason('');
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="school-rejection-reason">Rejection reason</Label>
            <Textarea
              id="school-rejection-reason"
              rows={3}
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              placeholder="Explain why this school onboarding submission was rejected (e.g., invalid registration certificate)."
            />
          </div>
        </ConfirmationDialog>
      ) : null}
    </div>
  );
}
