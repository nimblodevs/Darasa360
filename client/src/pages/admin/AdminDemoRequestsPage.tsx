import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  PhoneCall,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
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
import { usePagination } from '@/hooks/use-pagination';
import { logAudit } from '@/lib/api';
import {
  canTransitionDemoStage,
  DEMO_PIPELINE_STAGES,
  DEMO_REQUEST_STATUS_LABEL,
  DEMO_REQUEST_STATUS_TONE,
  DEMO_SPECIALISTS,
  DEMO_STAGE_ORDER,
  isDemoSchoolActive,
  listDemoRequests,
  NEXT_DEMO_STAGE,
  updateDemoRequest,
} from '@/lib/demo-requests';
import { formatDateTime } from '@/lib/format';
import { listSchoolApprovals } from '@/lib/school-approvals';
import { schoolInitials } from '@/lib/school-profile';
import { cn } from '@/lib/utils';
import type { DemoRequest, DemoRequestStatus, SchoolApprovalRecord } from '@/types/types';

type StatusFilter = DemoRequestStatus | 'all';

interface DeclineDraft {
  request: DemoRequest;
  assignedSpecialist: string;
  scheduledFor: string;
  reviewNotes: string;
  contactedNotes: string;
}

interface ReturnDraft {
  request: DemoRequest;
  assignedSpecialist: string;
  reviewNotes: string;
  contactedNotes: string;
}

interface ModalFormErrors {
  assignedSpecialist?: string;
  scheduledFor?: string;
  reviewNotes?: string;
  contactedNotes?: string;
}

const STAGE_META: Record<
  DemoRequestStatus,
  {
    code: string;
    hint: string;
    icon: typeof Clock;
    stepIndex: number;
  }
> = {
  PENDING: {
    code: 'Stage 01',
    hint: 'Awaiting initial triage',
    icon: Clock,
    stepIndex: 0,
  },
  DEMO_SCHEDULED: {
    code: 'Stage 02',
    hint: 'Walkthrough slot booked',
    icon: CalendarClock,
    stepIndex: 1,
  },
  CONTACTED: {
    code: 'Stage 03',
    hint: 'Follow-up call logged',
    icon: PhoneCall,
    stepIndex: 2,
  },
  APPROVED: {
    code: 'Stage 04',
    hint: 'Cleared for onboarding',
    icon: CheckCircle2,
    stepIndex: 3,
  },
  REJECTED: {
    code: 'Closed',
    hint: 'Declined with feedback',
    icon: XCircle,
    stepIndex: -1,
  },
};

function defaultWalkthroughSlot(): string {
  const next = new Date(Date.now() + 1000 * 60 * 60 * 24);
  next.setHours(10, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T10:00`;
}

function RequiredAsterisk() {
  return (
    <span className="ml-0.5 text-destructive" aria-hidden="true">
      *
    </span>
  );
}

function StageProgressBar({
  status,
  resubmissionRequested,
}: {
  status: DemoRequestStatus;
  resubmissionRequested?: boolean;
}) {
  if (status === 'REJECTED') {
    return (
      <div className="mt-2 flex items-center gap-1.5" aria-label="Pipeline status: Declined">
        <span className="h-1.5 w-16 rounded-full bg-rose-500/70" />
        <span className="text-[11px] font-medium text-rose-700 dark:text-rose-400">
          Closed · Declined
        </span>
      </div>
    );
  }

  const activeIndex = STAGE_META[status].stepIndex;

  return (
    <div className="mt-2 space-y-1">
      <div className="grid max-w-[190px] grid-cols-4 gap-1" aria-hidden="true">
        {DEMO_PIPELINE_STAGES.map((stage, index) => {
          const completed = index <= activeIndex;
          return (
            <span
              key={stage}
              className={cn(
                'h-1.5 rounded-full transition-colors',
                completed
                  ? status === 'APPROVED'
                    ? 'bg-emerald-500'
                    : 'bg-forest'
                  : 'bg-border'
              )}
            />
          );
        })}
      </div>
      <p className="text-[11px] tabular-nums text-muted-foreground">
        Step {activeIndex + 1} of {DEMO_PIPELINE_STAGES.length} ·{' '}
        {status === 'PENDING' && resubmissionRequested
          ? 'Returned for resubmission review'
          : STAGE_META[status].hint}
      </p>
    </div>
  );
}

export default function AdminDemoRequestsPage() {
  const { profile } = useAuth();
  const { isPlatformAdmin, schools = [] } = useWorkspace();

  const [requests, setRequests] = useState<DemoRequest[]>(() => listDemoRequests());
  const [schoolApprovals, setSchoolApprovals] = useState<SchoolApprovalRecord[]>(() =>
    listSchoolApprovals()
  );
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [reviewTarget, setReviewTarget] = useState<DemoRequest | null>(null);
  const [viewTarget, setViewTarget] = useState<DemoRequest | null>(null);
  const [targetStage, setTargetStage] = useState<Exclude<DemoRequestStatus, 'REJECTED'>>(
    'DEMO_SCHEDULED'
  );
  const [assignedSpecialist, setAssignedSpecialist] = useState<string>(DEMO_SPECIALISTS[0]);
  const [scheduledFor, setScheduledFor] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [contactedNotes, setContactedNotes] = useState('');
  const [formErrors, setFormErrors] = useState<ModalFormErrors>({});

  const [declineDraft, setDeclineDraft] = useState<DeclineDraft | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const [returnDraft, setReturnDraft] = useState<ReturnDraft | null>(null);
  const [returnReason, setReturnReason] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const reviewerName = useMemo(() => {
    if (!profile) return 'Platform Admin';
    const full = `${profile.first_name} ${profile.last_name}`.trim();
    return full || profile.email;
  }, [profile]);

  const reloadRequests = useCallback(() => {
    setRequests(listDemoRequests());
    setSchoolApprovals(listSchoolApprovals());
  }, []);

  const stageCounts = useMemo(
    () => ({
      all: requests.length,
      PENDING: requests.filter((item) => item.status === 'PENDING').length,
      DEMO_SCHEDULED: requests.filter((item) => item.status === 'DEMO_SCHEDULED').length,
      CONTACTED: requests.filter((item) => item.status === 'CONTACTED').length,
      APPROVED: requests.filter((item) => item.status === 'APPROVED').length,
      REJECTED: requests.filter((item) => item.status === 'REJECTED').length,
    }),
    [requests]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return requests.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!term) return true;
      return `${item.reference_code} ${item.school_name} ${item.first_name} ${item.last_name} ${item.email} ${item.role_title} ${item.assigned_specialist ?? ''} ${item.review_notes ?? ''} ${item.contacted_notes ?? ''}`
        .toLowerCase()
        .includes(term);
    });
  }, [requests, search, statusFilter]);

  const pagination = usePagination(filtered);

  function openWorkflowModal(req: DemoRequest) {
    const nextStage = NEXT_DEMO_STAGE[req.status];
    setReviewTarget(req);
    setTargetStage(nextStage);
    setAssignedSpecialist(req.assigned_specialist || DEMO_SPECIALISTS[0]);
    setScheduledFor(
      req.scheduled_for
        ? req.scheduled_for.slice(0, 16)
        : nextStage === 'DEMO_SCHEDULED'
          ? defaultWalkthroughSlot()
          : ''
    );
    setReviewNotes(req.review_notes ?? '');
    setContactedNotes(req.contacted_notes ?? '');
    setFormErrors({});
  }

  function openDeclinePrompt(req: DemoRequest, fromDialog: boolean) {
    if (fromDialog) {
      setReviewTarget(null);
      setDeclineDraft({
        request: req,
        assignedSpecialist,
        scheduledFor,
        reviewNotes,
        contactedNotes,
      });
    } else {
      setDeclineDraft({
        request: req,
        assignedSpecialist: req.assigned_specialist || DEMO_SPECIALISTS[0],
        scheduledFor: req.scheduled_for ? req.scheduled_for.slice(0, 16) : '',
        reviewNotes: req.review_notes ?? '',
        contactedNotes: req.contacted_notes ?? '',
      });
    }
    setRejectionReason(req.rejection_reason ?? '');
  }

  function openReturnPrompt(req: DemoRequest, fromDialog: boolean) {
    if (fromDialog) {
      setReviewTarget(null);
      setReturnDraft({
        request: req,
        assignedSpecialist,
        reviewNotes,
        contactedNotes,
      });
    } else {
      setReturnDraft({
        request: req,
        assignedSpecialist: req.assigned_specialist || DEMO_SPECIALISTS[0],
        reviewNotes: req.review_notes ?? '',
        contactedNotes: req.contacted_notes ?? '',
      });
    }
    setReturnReason(req.return_reason ?? '');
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
          contacted_at: previous.contacted_at ?? null,
        },
        new_values: {
          status: updated.status,
          assigned_specialist: updated.assigned_specialist,
          scheduled_for: updated.scheduled_for,
          contacted_at: updated.contacted_at ?? null,
          resubmission_requested: updated.resubmission_requested ?? false,
        },
      });
    } catch {
      // Non-blocking audit logging
    }
  }

  function validateModalForm(stage: Exclude<DemoRequestStatus, 'REJECTED'>): ModalFormErrors {
    const errors: ModalFormErrors = {};
    if (!assignedSpecialist.trim()) {
      errors.assignedSpecialist = 'Select an assigned specialist.';
    }
    if (stage === 'DEMO_SCHEDULED') {
      if (!scheduledFor.trim()) {
        errors.scheduledFor = 'Select a walkthrough date and time.';
      }
      if (!reviewNotes.trim()) {
        errors.reviewNotes = 'Provide walkthrough agenda or triage notes.';
      }
    } else if (stage === 'CONTACTED') {
      if (!contactedNotes.trim()) {
        errors.contactedNotes = 'Record outreach and call follow-up notes.';
      }
    } else if (stage === 'APPROVED') {
      if (!reviewNotes.trim()) {
        errors.reviewNotes = 'Walkthrough or review summary is required before approval.';
      }
      if (!contactedNotes.trim()) {
        errors.contactedNotes = 'Confirm outreach & stakeholder contact log before approval.';
      }
    }
    return errors;
  }

  async function handleModalSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reviewTarget || submitting) return;

    if (!canTransitionDemoStage(reviewTarget.status, targetStage)) {
      toast.error('Cannot move backward to an already completed workflow stage.');
      return;
    }

    const errors = validateModalForm(targetStage);
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const updated = updateDemoRequest(reviewTarget.id, {
        status: targetStage,
        assigned_specialist: assignedSpecialist.trim(),
        scheduled_for: scheduledFor.trim() || null,
        review_notes: reviewNotes.trim() || null,
        contacted_notes: contactedNotes.trim() || null,
        reviewed_by: reviewerName,
      });

      const auditAction =
        targetStage === 'APPROVED'
          ? 'APPROVE'
          : targetStage === 'DEMO_SCHEDULED'
            ? 'SCHEDULE_DEMO'
            : 'MARK_CONTACTED';

      await recordAuditSafe(reviewTarget, updated, auditAction);

      reloadRequests();
      setReviewTarget(null);
      setFormErrors({});

      const toastCopy: Record<Exclude<DemoRequestStatus, 'REJECTED'>, string> = {
        PENDING: `Returned ${updated.school_name} to Pending resubmission review.`,
        DEMO_SCHEDULED: `Demo scheduled for ${updated.school_name}.`,
        CONTACTED: `Marked ${updated.school_name} as contacted.`,
        APPROVED: `Approved demo request for ${updated.school_name}.`,
      };
      toast.success(toastCopy[targetStage]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update demo request.');
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmReturnToResubmission() {
    if (!returnDraft) return;
    const reason = returnReason.trim();
    if (!reason) {
      toast.error('Provide a reason before returning this request for resubmission review.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = updateDemoRequest(returnDraft.request.id, {
        status: 'PENDING',
        is_return_action: true,
        return_reason: reason,
        assigned_specialist: returnDraft.assignedSpecialist || null,
        review_notes: returnDraft.reviewNotes.trim() || null,
        contacted_notes: returnDraft.contactedNotes.trim() || null,
        reviewed_by: reviewerName,
      });

      await recordAuditSafe(returnDraft.request, updated, 'RETURN_TO_PENDING');

      reloadRequests();
      setReturnDraft(null);
      setReturnReason('');
      toast.success(`Returned ${updated.school_name} to pending resubmission review.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not return demo request.');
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
        contacted_notes: declineDraft.contactedNotes.trim() || null,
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
          description="Demo request review, scheduling, outreach tracking, and approvals are restricted to platform super administrators."
        />
      </div>
    );
  }

  const pipelineCards: DemoRequestStatus[] = [
    'PENDING',
    'DEMO_SCHEDULED',
    'CONTACTED',
    'APPROVED',
    'REJECTED',
  ];

  const primaryModalButtonLabel: Record<Exclude<DemoRequestStatus, 'REJECTED'>, string> = {
    PENDING: 'Save as Pending review',
    DEMO_SCHEDULED: 'Save & schedule demo',
    CONTACTED: 'Mark as contacted',
    APPROVED: 'Approve request',
  };

  const reviewRequired = targetStage === 'DEMO_SCHEDULED' || targetStage === 'APPROVED';
  const contactRequired = targetStage === 'CONTACTED' || targetStage === 'APPROVED';
  const scheduleRequired = targetStage === 'DEMO_SCHEDULED';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform pipeline"
        title="Demo requests"
        description="Guide incoming schools forward from triage through demo scheduling, specialist follow-up, and final approval or decline."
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

      {/* Interactive Pipeline Summary Strip */}
      <div
        className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5"
        role="region"
        aria-label="Demo approval pipeline stages"
      >
        {pipelineCards.map((stage) => {
          const meta = STAGE_META[stage];
          const Icon = meta.icon;
          const isActive = statusFilter === stage;
          return (
            <button
              key={stage}
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === stage ? 'all' : stage))}
              aria-pressed={isActive}
              className={cn(
                'paper-surface group flex flex-col justify-between rounded-xl border p-4 text-left transition-all hover:border-forest/50',
                isActive
                  ? 'border-forest bg-mint-soft/40 ring-1 ring-forest/25 dark:bg-forest/15'
                  : 'border-border bg-card'
              )}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  {meta.code}
                </span>
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors',
                    isActive
                      ? 'border-forest/30 bg-forest text-on-forest'
                      : 'border-border bg-muted/60 text-primary group-hover:border-forest/30'
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">
                    {DEMO_REQUEST_STATUS_LABEL[stage]}
                  </p>
                  <span className="text-2xl font-bold tabular-nums text-foreground">
                    {stageCounts[stage]}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{meta.hint}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Queue Card */}
      <Card className="paper-surface min-w-0">
        <CardContent className="p-0">
          <div className="flex flex-col gap-3 border-b border-border p-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-1 flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative w-full lg:max-w-sm">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label="Search demo requests"
                  className="pl-8 pr-2"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search school, applicant, email, specialist, or ref"
                />
              </div>

              <Select
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value as StatusFilter)}
              >
                <SelectTrigger
                  aria-label="Filter by status"
                  className="h-9 w-full px-3 lg:w-56"
                >
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses ({stageCounts.all})</SelectItem>
                  {pipelineCards.map((stage) => (
                    <SelectItem key={stage} value={stage}>
                      {DEMO_REQUEST_STATUS_LABEL[stage]} ({stageCounts[stage]})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <p className="shrink-0 text-xs tabular-nums text-muted-foreground">
              Showing {filtered.length} of {requests.length} requests
            </p>
          </div>

          {filtered.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No demo requests match"
                description="Adjust your search query or stage filter to view other school demo inquiries."
              />
            </div>
          ) : (
            <>
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-[1060px] text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/25 text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="w-[15%] whitespace-nowrap px-5 py-3.5 font-medium">
                        Application
                      </th>
                      <th className="w-[19%] whitespace-nowrap px-4 py-3.5 font-medium">School Name</th>
                      <th className="w-[19%] whitespace-nowrap px-4 py-3.5 font-medium">Applicant Details</th>
                      <th className="w-[16%] whitespace-nowrap px-4 py-3.5 font-medium">
                        Application Stage
                      </th>
                      <th className="w-[17%] whitespace-nowrap px-4 py-3.5 font-medium">
                        Specialist &amp; Walkthrough
                      </th>
                      <th className="w-[14%] whitespace-nowrap px-5 py-3.5 text-right font-medium">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagination.pageItems.map((req) => {
                      const schoolActive = isDemoSchoolActive(req, schoolApprovals, schools);
                      const statusLabel =
                        req.status === 'PENDING' && req.resubmission_requested
                          ? 'Pending resubmission review'
                          : DEMO_REQUEST_STATUS_LABEL[req.status];

                      return (
                        <tr
                          key={req.id}
                          className="border-b border-border/60 transition-colors last:border-0 hover:bg-page/45"
                        >
                          {/* Application No. & Date */}
                          <td className="px-5 py-4 align-top">
                            <p className="font-mono text-xs font-semibold tabular-nums text-foreground">
                              {req.reference_code}
                            </p>
                            <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                              {formatDateTime(req.created_at)}
                            </p>
                          </td>

                          {/* School */}
                          <td className="px-4 py-4 align-top">
                            <div className="flex items-start gap-3">
                              <span className="seal-stamp mt-0.5 h-8 w-8 shrink-0 text-[11px]">
                                {schoolInitials(req.school_name)}
                              </span>
                              <p className="min-w-0 font-semibold leading-snug text-foreground">
                                {req.school_name}
                              </p>
                            </div>
                          </td>

                          {/* Applicant */}
                          <td className="px-4 py-4 align-top">
                            <div className="min-w-0 space-y-0.5">
                              <p className="font-medium text-foreground">
                                {req.first_name} {req.last_name}
                              </p>
                              <p className="text-xs text-muted-foreground">{req.role_title}</p>
                              <p className="text-xs text-muted-foreground">{req.email}</p>
                            </div>
                          </td>

                          {/* Pipeline Stage & Progress */}
                          <td className="px-4 py-4 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge
                                label={statusLabel}
                                tone={DEMO_REQUEST_STATUS_TONE[req.status]}
                              />
                              {schoolActive ? (
                                <StatusBadge label="School active" tone="positive" />
                              ) : null}
                              {req.converted_at ? (
                                <StatusBadge label="Converted" tone="info" />
                              ) : null}
                            </div>
                            <StageProgressBar
                              status={req.status}
                              resubmissionRequested={req.resubmission_requested}
                            />
                            {req.status === 'REJECTED' && req.rejection_reason ? (
                              <p className="mt-1.5 line-clamp-1 max-w-[260px] text-xs text-rose-700 dark:text-rose-400">
                                {req.rejection_reason}
                              </p>
                            ) : req.status === 'PENDING' && req.return_reason ? (
                              <p className="mt-1.5 line-clamp-1 max-w-[260px] text-xs text-amber-700 dark:text-amber-400">
                                Return note: {req.return_reason}
                              </p>
                            ) : null}
                          </td>

                          {/* Specialist, Walkthrough & Follow-up */}
                          <td className="px-4 py-4 align-top">
                            <div className="space-y-1.5">
                              <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                                <UserCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
                                {req.assigned_specialist ?? (
                                  <span className="font-normal text-muted-foreground">
                                    Unassigned specialist
                                  </span>
                                )}
                              </p>
                              <p className="flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
                                <CalendarClock className="h-3.5 w-3.5 shrink-0 text-forest" />
                                {req.scheduled_for
                                  ? formatDateTime(req.scheduled_for)
                                  : 'Walkthrough not scheduled'}
                              </p>
                              {req.contacted_at ? (
                                <p className="flex items-center gap-1.5 text-[11px] tabular-nums text-muted-foreground">
                                  <PhoneCall className="h-3 w-3 shrink-0 text-primary" />
                                  Contacted {formatDateTime(req.contacted_at)}
                                </p>
                              ) : null}
                              {(req.contacted_notes || req.review_notes) ? (
                                <p className="line-clamp-1 max-w-[300px] text-xs text-muted-foreground">
                                  {req.contacted_notes || req.review_notes}
                                </p>
                              ) : null}
                            </div>
                          </td>

                          {/* Actions Column */}
                          <td className="px-5 py-4 text-right align-middle">
                            <div className="inline-flex flex-nowrap items-center justify-end gap-2">
                              {schoolActive ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-8 whitespace-nowrap shrink-0 gap-1.5"
                                  onClick={() => setViewTarget(req)}
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  View
                                </Button>
                              ) : req.status === 'APPROVED' ? (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-8 whitespace-nowrap shrink-0 gap-1.5 border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
                                    asChild
                                  >
                                    <Link
                                      to={`/onboard?demoRequestId=${encodeURIComponent(req.id)}`}
                                      state={{
                                        demoRequest: {
                                          id: req.id,
                                          referenceCode: req.reference_code,
                                          schoolName: req.school_name,
                                          adminName: `${req.first_name} ${req.last_name}`.trim(),
                                          adminEmail: req.email,
                                        },
                                      }}
                                    >
                                      <ArrowRight className="h-3.5 w-3.5" />
                                      Onboard school
                                    </Link>
                                  </Button>

                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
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
                                </>
                              ) : (
                                <>
                                  {req.status === 'PENDING' ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      className="h-8 whitespace-nowrap shrink-0 gap-1.5 bg-forest text-on-forest hover:bg-forest-dark"
                                      disabled={submitting}
                                      onClick={() => openWorkflowModal(req)}
                                    >
                                      <CalendarClock className="h-3.5 w-3.5" />
                                      Schedule demo
                                    </Button>
                                  ) : req.status === 'DEMO_SCHEDULED' ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      className="h-8 whitespace-nowrap shrink-0 gap-1.5 bg-forest text-on-forest hover:bg-forest-dark"
                                      disabled={submitting}
                                      onClick={() => openWorkflowModal(req)}
                                    >
                                      <PhoneCall className="h-3.5 w-3.5" />
                                      Mark contacted
                                    </Button>
                                  ) : req.status === 'CONTACTED' ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      className="h-8 whitespace-nowrap shrink-0 gap-1.5 bg-forest text-on-forest hover:bg-forest-dark"
                                      disabled={submitting}
                                      onClick={() => openWorkflowModal(req)}
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                      Approve
                                    </Button>
                                  ) : (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-8 whitespace-nowrap shrink-0 gap-1.5"
                                      disabled={submitting}
                                      onClick={() => openReturnPrompt(req, false)}
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" />
                                      Return to review
                                    </Button>
                                  )}

                                  {req.status !== 'REJECTED' ? (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 whitespace-nowrap shrink-0 gap-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                      aria-label={`Decline ${req.school_name}`}
                                      disabled={submitting}
                                      onClick={() => openDeclinePrompt(req, false)}
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                      Decline
                                    </Button>
                                  ) : null}

                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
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
                                </>
                              )}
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
                itemLabel="requests"
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* Forward-Only Workflow Progression Modal */}
      <Dialog
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => {
          if (!open && !submitting) {
            setReviewTarget(null);
            setFormErrors({});
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          {reviewTarget ? (
            <form onSubmit={(event) => void handleModalSubmit(event)} noValidate>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    {reviewTarget.reference_code}
                  </span>
                  <StatusBadge
                    label={
                      reviewTarget.status === 'PENDING' && reviewTarget.resubmission_requested
                        ? 'Pending resubmission review'
                        : DEMO_REQUEST_STATUS_LABEL[reviewTarget.status]
                    }
                    tone={DEMO_REQUEST_STATUS_TONE[reviewTarget.status]}
                  />
                </div>
                <DialogTitle className="pt-1">{reviewTarget.school_name}</DialogTitle>
                <DialogDescription>
                  Submitted {formatDateTime(reviewTarget.created_at)} by {reviewTarget.first_name}{' '}
                  {reviewTarget.last_name} ({reviewTarget.role_title}) · {reviewTarget.email}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5 py-4">
                {/* Forward-Only Action / Status Dropdown */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="demo-next-status">
                      Next action / status <RequiredAsterisk />
                    </Label>
                    <span className="text-xs text-muted-foreground">
                      Completed stages are locked · Use Return for resubmission review
                    </span>
                  </div>
                  <Select
                    value={targetStage}
                    onValueChange={(value) => {
                      const stage = value as Exclude<DemoRequestStatus, 'REJECTED'>;
                      if (DEMO_STAGE_ORDER[stage] <= DEMO_STAGE_ORDER[reviewTarget.status]) {
                        return;
                      }
                      setTargetStage(stage);
                      setFormErrors({});
                      if (stage === 'DEMO_SCHEDULED' && !scheduledFor) {
                        setScheduledFor(defaultWalkthroughSlot());
                      }
                    }}
                  >
                    <SelectTrigger id="demo-next-status" aria-required="true">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DEMO_PIPELINE_STAGES.map((stage, idx) => {
                        const currentOrder = DEMO_STAGE_ORDER[reviewTarget.status];
                        const stageOrder = DEMO_STAGE_ORDER[stage];
                        const isDoneOrCurrent = stageOrder <= currentOrder;
                        const isCurrent = stage === reviewTarget.status;
                        const isNextRecommended = NEXT_DEMO_STAGE[reviewTarget.status] === stage;
                        const suffix = isCurrent
                          ? ' (Current)'
                          : isDoneOrCurrent
                            ? ' (Completed)'
                            : isNextRecommended
                              ? ' (Next)'
                              : '';

                        return (
                          <SelectItem
                            key={stage}
                            value={stage}
                            disabled={isDoneOrCurrent}
                          >
                            0{idx + 1} · {DEMO_REQUEST_STATUS_LABEL[stage]}
                            {suffix}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                {reviewTarget.status === 'PENDING' && reviewTarget.return_reason ? (
                  <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                    <p className="font-semibold">Returned for resubmission review</p>
                    <p className="mt-1 leading-relaxed">{reviewTarget.return_reason}</p>
                  </div>
                ) : null}

                {reviewTarget.reviewed_by || reviewTarget.contacted_at ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {reviewTarget.reviewed_by ? (
                      <span>
                        Last updated by{' '}
                        <span className="font-medium text-foreground">
                          {reviewTarget.reviewed_by}
                        </span>
                        {reviewTarget.reviewed_at
                          ? ` on ${formatDateTime(reviewTarget.reviewed_at)}`
                          : ''}
                      </span>
                    ) : null}
                    {reviewTarget.contacted_at ? (
                      <span>Contacted {formatDateTime(reviewTarget.contacted_at)}</span>
                    ) : null}
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="demo-specialist">
                      Assigned specialist <RequiredAsterisk />
                    </Label>
                    <Select
                      value={assignedSpecialist}
                      onValueChange={(value) => {
                        setAssignedSpecialist(value);
                        if (formErrors.assignedSpecialist) {
                          setFormErrors((prev) => ({ ...prev, assignedSpecialist: undefined }));
                        }
                      }}
                    >
                      <SelectTrigger
                        id="demo-specialist"
                        aria-required="true"
                        aria-invalid={Boolean(formErrors.assignedSpecialist)}
                      >
                        <SelectValue placeholder="Select specialist" />
                      </SelectTrigger>
                      <SelectContent>
                        {DEMO_SPECIALISTS.map((specialist) => (
                          <SelectItem key={specialist} value={specialist}>
                            {specialist}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {formErrors.assignedSpecialist ? (
                      <p role="alert" className="text-xs text-destructive">
                        {formErrors.assignedSpecialist}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="demo-schedule">
                      Walkthrough date & time
                      {scheduleRequired ? <RequiredAsterisk /> : null}
                    </Label>
                    <Input
                      id="demo-schedule"
                      type="datetime-local"
                      required={scheduleRequired}
                      aria-required={scheduleRequired}
                      aria-invalid={Boolean(formErrors.scheduledFor)}
                      className={cn(formErrors.scheduledFor && 'border-destructive')}
                      value={scheduledFor}
                      onChange={(event) => {
                        setScheduledFor(event.target.value);
                        if (formErrors.scheduledFor) {
                          setFormErrors((prev) => ({ ...prev, scheduledFor: undefined }));
                        }
                      }}
                    />
                    {formErrors.scheduledFor ? (
                      <p role="alert" className="text-xs text-destructive">
                        {formErrors.scheduledFor}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="demo-review-notes">
                      Walkthrough & triage notes
                      {reviewRequired ? <RequiredAsterisk /> : null}
                    </Label>
                    <Textarea
                      id="demo-review-notes"
                      rows={3}
                      required={reviewRequired}
                      aria-required={reviewRequired}
                      aria-invalid={Boolean(formErrors.reviewNotes)}
                      className={cn(formErrors.reviewNotes && 'border-destructive')}
                      value={reviewNotes}
                      onChange={(event) => {
                        setReviewNotes(event.target.value);
                        if (formErrors.reviewNotes) {
                          setFormErrors((prev) => ({ ...prev, reviewNotes: undefined }));
                        }
                      }}
                      placeholder="Add campus scope, agenda, or specialist briefing notes..."
                    />
                    {formErrors.reviewNotes ? (
                      <p role="alert" className="text-xs text-destructive">
                        {formErrors.reviewNotes}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="demo-contact-notes">
                      Outreach & contact log
                      {contactRequired ? <RequiredAsterisk /> : null}
                    </Label>
                    <Textarea
                      id="demo-contact-notes"
                      rows={3}
                      required={contactRequired}
                      aria-required={contactRequired}
                      aria-invalid={Boolean(formErrors.contactedNotes)}
                      className={cn(formErrors.contactedNotes && 'border-destructive')}
                      value={contactedNotes}
                      onChange={(event) => {
                        setContactedNotes(event.target.value);
                        if (formErrors.contactedNotes) {
                          setFormErrors((prev) => ({ ...prev, contactedNotes: undefined }));
                        }
                      }}
                      placeholder="Record call outcomes, stakeholder feedback, or next follow-up..."
                    />
                    {formErrors.contactedNotes ? (
                      <p role="alert" className="text-xs text-destructive">
                        {formErrors.contactedNotes}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              <DialogFooter className="flex-col gap-2 border-t border-border/70 pt-4 sm:flex-row sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  {reviewTarget.status === 'DEMO_SCHEDULED' ||
                  reviewTarget.status === 'CONTACTED' ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={submitting}
                      onClick={() => openReturnPrompt(reviewTarget, true)}
                    >
                      <RotateCcw className="h-4 w-4" />
                      Return for resubmission
                    </Button>
                  ) : null}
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
                    onClick={() => {
                      setReviewTarget(null);
                      setFormErrors({});
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    className="bg-forest text-on-forest hover:bg-forest-dark"
                    disabled={submitting}
                  >
                    <Check className="h-4 w-4" />
                    {primaryModalButtonLabel[targetStage]}
                  </Button>
                </div>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Read-Only Demo Request Info Modal (Active Schools) */}
      <Dialog
        open={Boolean(viewTarget)}
        onOpenChange={(open) => {
          if (!open) setViewTarget(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          {viewTarget ? (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    {viewTarget.reference_code}
                  </span>
                  <StatusBadge
                    label={DEMO_REQUEST_STATUS_LABEL[viewTarget.status]}
                    tone={DEMO_REQUEST_STATUS_TONE[viewTarget.status]}
                  />
                  <StatusBadge label="School active" tone="positive" />
                </div>
                <DialogTitle className="pt-1">{viewTarget.school_name}</DialogTitle>
                <DialogDescription>
                  Completed demo request details for an approved and active school workspace.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2 text-sm">
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-muted/25 p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      Applicant
                    </p>
                    <p className="mt-1 font-medium text-foreground">
                      {viewTarget.first_name} {viewTarget.last_name}
                    </p>
                    <p className="text-xs text-muted-foreground">{viewTarget.role_title}</p>
                    <p className="text-xs text-muted-foreground">{viewTarget.email}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      Assigned Specialist
                    </p>
                    <p className="mt-1 font-medium text-foreground">
                      {viewTarget.assigned_specialist ?? 'Unassigned'}
                    </p>
                    <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      Submitted
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-foreground">
                      {formatDateTime(viewTarget.created_at)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      Walkthrough Schedule
                    </p>
                    <p className="mt-1 text-xs tabular-nums text-foreground">
                      {viewTarget.scheduled_for
                        ? formatDateTime(viewTarget.scheduled_for)
                        : 'Not scheduled'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      Contacted
                    </p>
                    <p className="mt-1 text-xs tabular-nums text-foreground">
                      {viewTarget.contacted_at
                        ? formatDateTime(viewTarget.contacted_at)
                        : 'Not recorded'}
                    </p>
                  </div>
                </div>

                {viewTarget.review_notes ? (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-foreground">Walkthrough & triage notes</p>
                    <p className="rounded-lg border border-border bg-muted/20 p-3 text-xs leading-relaxed text-muted-foreground">
                      {viewTarget.review_notes}
                    </p>
                  </div>
                ) : null}

                {viewTarget.contacted_notes ? (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-foreground">Outreach & contact log</p>
                    <p className="rounded-lg border border-border bg-muted/20 p-3 text-xs leading-relaxed text-muted-foreground">
                      {viewTarget.contacted_notes}
                    </p>
                  </div>
                ) : null}

                {viewTarget.reviewed_by ? (
                  <p className="text-xs text-muted-foreground">
                    Approved by{' '}
                    <span className="font-medium text-foreground">{viewTarget.reviewed_by}</span>
                    {viewTarget.reviewed_at ? ` on ${formatDateTime(viewTarget.reviewed_at)}` : ''}.
                  </p>
                ) : null}
              </div>

              <DialogFooter className="flex-col gap-2 border-t border-border/70 pt-4 sm:flex-row sm:justify-between">
                <Button type="button" variant="ghost" size="sm" asChild>
                  <Link
                    to="/demo/status"
                    state={{ requestId: viewTarget.id, email: viewTarget.email }}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Status page
                  </Link>
                </Button>
                <Button type="button" variant="outline" onClick={() => setViewTarget(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Return to Pending Resubmission Review Confirmation */}
      {returnDraft ? (
        <ConfirmationDialog
          title={`Return ${returnDraft.request.school_name} for resubmission review?`}
          description="Only the Return action moves a request back to Pending resubmission review. Provide instructions explaining what needs to be re-verified."
          confirmLabel="Return to pending review"
          confirmDisabled={!returnReason.trim()}
          isPending={submitting}
          onConfirm={() => void confirmReturnToResubmission()}
          onCancel={() => {
            setReturnDraft(null);
            setReturnReason('');
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="demo-return-reason">
              Resubmission review note <RequiredAsterisk />
            </Label>
            <Textarea
              id="demo-return-reason"
              rows={3}
              required
              aria-required="true"
              value={returnReason}
              onChange={(event) => setReturnReason(event.target.value)}
              placeholder="Explain why this request is returning to pending resubmission review (e.g., applicant updated institutional email)."
            />
          </div>
        </ConfirmationDialog>
      ) : null}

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
            <Label htmlFor="demo-rejection-reason">
              Reason for declining <RequiredAsterisk />
            </Label>
            <Textarea
              id="demo-rejection-reason"
              rows={3}
              required
              aria-required="true"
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
