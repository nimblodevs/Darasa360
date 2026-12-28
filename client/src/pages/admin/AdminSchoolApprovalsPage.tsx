import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  History,
  Link2,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import type { PreviewableDocument } from '@/components/common/DocumentPreviewDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { usePagination } from '@/hooks/use-pagination';
import { logAudit, updateTenant } from '@/lib/api';
import { DEMO_SPECIALISTS, listDemoRequests } from '@/lib/demo-requests';
import { formatDateTime } from '@/lib/format';
import {
  checkReviewerConflictOfInterest,
  computeApprovalPipelineMetrics,
  decideSchoolApproval,
  detectDuplicateSchools,
  isApprovedOrActiveStatus,
  issueRegistrationInvite,
  listApprovalCommunications,
  listApprovalEvents,
  listRegistrationInvites,
  listSchoolApprovals,
  logApprovalDocumentView,
  normalizeApprovalStatus,
  runSchoolProvisioning,
  SCHOOL_APPROVAL_STATUS_LABEL,
  SCHOOL_APPROVAL_STATUS_TONE,
  updateReviewerChecklist,
  verifySchoolDocument,
} from '@/lib/school-approvals';
import { schoolInitials } from '@/lib/school-profile';
import { cn } from '@/lib/utils';
import type {
  CanonicalSchoolApprovalStatus,
  ProvisioningStepKey,
  ReviewerRole,
  SchoolApprovalRecord,
  TenantStatus,
} from '@/types/types';

type StageFilter = CanonicalSchoolApprovalStatus | 'all' | 'CLOSED';
type ReviewModalTab = 'checklist' | 'provisioning' | 'audit';

const STAGE_FILTER_OPTIONS: Array<{ key: StageFilter; label: string }> = [
  { key: 'all', label: 'All stages' },
  { key: 'INVITED', label: 'Invited' },
  { key: 'REGISTERED', label: 'Registered' },
  { key: 'UNDER_REVIEW', label: 'Under review' },
  { key: 'INFO_REQUESTED', label: 'Info requested' },
  { key: 'RESUBMITTED', label: 'Resubmitted' },
  { key: 'RETURNED', label: 'Returned' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'PROVISIONED', label: 'Provisioned (trial)' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'CLOSED', label: 'Rejected / Expired / Suspended' },
];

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
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {label}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">{value}</p>
          <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{hint}</p>
        </div>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/50 text-primary">
          <Icon className="h-4 w-4" />
        </span>
      </CardContent>
    </Card>
  );
}

export default function AdminSchoolApprovalsPage() {
  const { profile } = useAuth();
  const { isPlatformAdmin, schools = [], tenant, switchSchool, refresh } = useWorkspace();

  const defaultReviewerName = useMemo(() => {
    if (!profile) return 'Amara Wanjiku';
    const full = `${profile.first_name} ${profile.last_name}`.trim();
    return full || profile.email;
  }, [profile]);

  const [records, setRecords] = useState<SchoolApprovalRecord[]>(() => listSchoolApprovals());
  const [invites] = useState(() => listRegistrationInvites());
  const [demoRequests] = useState(() => listDemoRequests());

  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');

  // Role & Separation-of-duties controls
  const [reviewerRole, setReviewerRole] = useState<ReviewerRole>('PLATFORM_ADMIN');
  const [actingReviewer, setActingReviewer] = useState<string>(defaultReviewerName);

  // Issue Invite Dialog
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [selectedDemoIdForInvite, setSelectedDemoIdForInvite] = useState<string>('');

  // Review Drawer / Modal state
  const [reviewTargetId, setReviewTargetId] = useState<string | null>(null);
  const [modalTab, setModalTab] = useState<ReviewModalTab>('checklist');
  const [decisionNotes, setDecisionNotes] = useState('');
  const [decisionReason, setDecisionReason] = useState('');
  const [adminOverrideReason, setAdminOverrideReason] = useState('');
  const [docRejectTargetId, setDocRejectTargetId] = useState<string | null>(null);
  const [docRejectNote, setDocRejectNote] = useState('');
  const [simulateFailureStep, setSimulateFailureStep] = useState<ProvisioningStepKey | 'none'>('none');
  const [previewDoc, setPreviewDoc] = useState<PreviewableDocument | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const reviewerChoices = useMemo(
    () => Array.from(new Set([defaultReviewerName, ...DEMO_SPECIALISTS])),
    [defaultReviewerName]
  );

  const directoryIds = useMemo(
    () => new Set(schools.map((entry) => entry.school_id)),
    [schools]
  );

  const reloadAll = useCallback(() => {
    setRecords(listSchoolApprovals());
  }, []);

  const reviewTarget = useMemo(
    () => (reviewTargetId ? records.find((r) => r.id === reviewTargetId) ?? null : null),
    [records, reviewTargetId]
  );

  const metrics = useMemo(
    () => computeApprovalPipelineMetrics(records, demoRequests),
    [records, demoRequests]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return records.filter((item) => {
      const norm = normalizeApprovalStatus(item.status);
      if (stageFilter === 'CLOSED') {
        if (!['REJECTED', 'EXPIRED', 'SUSPENDED'].includes(norm)) return false;
      } else if (stageFilter !== 'all' && norm !== stageFilter) {
        return false;
      }

      if (!term) return true;
      return `${item.school_name} ${item.school_code} ${item.moe_registration_no ?? ''} ${item.admin_name} ${item.admin_email} ${item.county} ${item.sales_owner ?? ''}`
        .toLowerCase()
        .includes(term);
    });
  }, [records, search, stageFilter]);

  const pagination = usePagination(filtered);

  const reviewEvents = useMemo(
    () => (reviewTarget ? listApprovalEvents(reviewTarget.id) : []),
    [reviewTarget]
  );

  const reviewComms = useMemo(
    () => (reviewTarget ? listApprovalCommunications(reviewTarget.id) : []),
    [reviewTarget]
  );

  const duplicateMatches = useMemo(
    () => (reviewTarget ? detectDuplicateSchools(reviewTarget, records, schools) : []),
    [reviewTarget, records, schools]
  );

  const linkedDemo = useMemo(() => {
    if (!reviewTarget?.demo_request_id) return null;
    return demoRequests.find((d) => d.id === reviewTarget.demo_request_id) ?? null;
  }, [reviewTarget, demoRequests]);

  const conflictCheck = useMemo(() => {
    if (!reviewTarget) {
      return { hasConflict: false, allowed: true, message: null };
    }
    return checkReviewerConflictOfInterest(
      reviewTarget,
      actingReviewer,
      reviewerRole,
      adminOverrideReason
    );
  }, [reviewTarget, actingReviewer, reviewerRole, adminOverrideReason]);

  const invitableDemos = useMemo(
    () => demoRequests.filter((d) => d.status === 'APPROVED' && !d.converted_at),
    [demoRequests]
  );

  async function syncTenantStatusIfPresent(
    record: SchoolApprovalRecord,
    nextStatus: SchoolApprovalRecord['status']
  ) {
    const nextTenantStatus: TenantStatus = isApprovedOrActiveStatus(nextStatus)
      ? 'ACTIVE'
      : 'SUSPENDED';

    try {
      if (directoryIds.has(record.tenant_id)) {
        if (tenant?.id !== record.tenant_id) {
          await switchSchool(record.tenant_id);
        }
        await updateTenant(record.tenant_id, { status: nextTenantStatus });
      }
      await refresh();
    } catch {
      // Keep approval workflow resilient even if tenant switching is unavailable
    }
  }

  async function recordAuditSafe(
    entityId: string,
    actionLabel: string,
    oldStatus: string,
    newStatus: string
  ) {
    try {
      await logAudit({
        action: actionLabel,
        entity_type: 'SchoolOnboardingApproval',
        entity_id: entityId,
        old_values: { status: oldStatus },
        new_values: { status: newStatus, reviewer: actingReviewer, role: reviewerRole },
      });
    } catch {
      // Non-blocking audit logging
    }
  }

  function openReviewModal(record: SchoolApprovalRecord, initialTab: ReviewModalTab = 'checklist') {
    setReviewTargetId(record.id);
    setModalTab(initialTab);
    setDecisionNotes(record.review_notes ?? '');
    setDecisionReason('');
    setAdminOverrideReason('');
    setDocRejectTargetId(null);
    setDocRejectNote('');
    setSimulateFailureStep('none');
  }

  function handleIssueInvite() {
    const targetId = selectedDemoIdForInvite || invitableDemos[0]?.id;
    if (!targetId) {
      toast.error('No approved demo requests available to invite.');
      return;
    }
    try {
      const { invite } = issueRegistrationInvite({
        demoRequestId: targetId,
        actor: actingReviewer,
        actorRole: reviewerRole,
      });
      reloadAll();
      setInviteDialogOpen(false);
      toast.success(`Issued single-use invite ${invite.token} for ${invite.schoolName}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to issue registration invite.');
    }
  }

  function handleChecklistToggle(patch: Partial<NonNullable<SchoolApprovalRecord['checklist']>>) {
    if (!reviewTarget) return;
    try {
      updateReviewerChecklist(reviewTarget.id, patch, actingReviewer, reviewerRole);
      reloadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save checklist item.');
    }
  }

  function handleVerifyDocument(docId: string, status: 'VERIFIED' | 'REJECTED', note?: string) {
    if (!reviewTarget) return;
    try {
      verifySchoolDocument(reviewTarget.id, docId, status, actingReviewer, reviewerRole, note);
      setDocRejectTargetId(null);
      setDocRejectNote('');
      reloadAll();
      toast.success(status === 'VERIFIED' ? 'Document verified.' : 'Document rejected and logged.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update document verification.');
    }
  }

  function handlePreviewDocument(doc: NonNullable<SchoolApprovalRecord['documents']>[number]) {
    if (!reviewTarget) return;
    logApprovalDocumentView(reviewTarget.id, doc.fileName, actingReviewer, reviewerRole);
    reloadAll();
    setPreviewDoc({
      id: doc.id,
      label: doc.label,
      originalName: doc.fileName,
      contentType: doc.mimeType ?? 'image/png',
      size: doc.size ?? 0,
      url: doc.fileUrl,
    });
  }

  async function handleDecision(
    decision:
      | 'START_REVIEW'
      | 'APPROVE'
      | 'REQUEST_INFO'
      | 'RETURN'
      | 'REJECT'
      | 'SUSPEND'
      | 'EXPIRE'
      | 'MARK_ACTIVE'
  ) {
    if (!reviewTarget) return;
    setSubmitting(true);
    try {
      const updated = decideSchoolApproval(reviewTarget.id, {
        decision,
        reviewerName: actingReviewer,
        reviewerRole,
        reason: decisionReason,
        notes: decisionNotes,
        canReapply: true,
        adminOverrideReason,
        simulateProvisionFailureStepKey:
          simulateFailureStep !== 'none' ? simulateFailureStep : null,
      });

      await syncTenantStatusIfPresent(reviewTarget, updated.status);
      await recordAuditSafe(reviewTarget.tenant_id, decision, reviewTarget.status, updated.status);

      reloadAll();

      if (decision === 'APPROVE') {
        if (updated.provisioning_job?.status === 'PARTIAL_FAILURE') {
          toast.warning(
            `${updated.school_name} approved, but provisioning had a partial step failure. Re-run provisioning to complete.`
          );
          setModalTab('provisioning');
        } else {
          toast.success(`${updated.school_name} approved and automatically provisioned for trial.`);
          setModalTab('provisioning');
        }
      } else if (decision === 'START_REVIEW') {
        toast.success(`${updated.school_name} moved to Under review.`);
      } else if (decision === 'MARK_ACTIVE') {
        toast.success(`${updated.school_name} marked Active.`);
      } else {
        toast.success(
          `${updated.school_name} updated to ${SCHOOL_APPROVAL_STATUS_LABEL[updated.status]}.`
        );
        setDecisionReason('');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update school approval.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetryProvisioning() {
    if (!reviewTarget) return;
    setSubmitting(true);
    try {
      const updated = runSchoolProvisioning(reviewTarget.id, {
        actor: actingReviewer,
        actorRole: reviewerRole,
        simulateFailureStepKey: null,
      });
      await syncTenantStatusIfPresent(updated, updated.status);
      reloadAll();
      toast.success(
        updated.provisioning_job?.status === 'COMPLETED'
          ? `Provisioning completed safely (attempt #${updated.provisioning_job.attempts}).`
          : 'Provisioning re-run finished.'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Provisioning re-run failed.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!isPlatformAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Platform" title="School approval workflow" />
        <EmptyState
          title="Platform administrator access required"
          description="Only platform reviewers and super administrators can review, verify, and provision school registrations."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform · Gate, Not a Wall"
        title="School approvals & provisioning"
        description="Verify school identity, documents, duplicate checks, OTP contacts, and DPA compliance, then automatically provision workspaces."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="whitespace-nowrap"
              onClick={() => {
                reloadAll();
                toast.success('Approval pipeline refreshed.');
              }}
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="whitespace-nowrap"
              asChild
            >
              <Link to="/admin/registration-invites">
                <Mail className="h-4 w-4" />
                Registration invites ({invites.length})
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="whitespace-nowrap"
              onClick={() => {
                setSelectedDemoIdForInvite(invitableDemos[0]?.id ?? '');
                setInviteDialogOpen(true);
              }}
            >
              <Link2 className="h-4 w-4" />
              Issue invite link
            </Button>
            <Button size="sm" asChild className="whitespace-nowrap">
              <Link to="/onboard">
                <Plus className="h-4 w-4" />
                Onboard school
              </Link>
            </Button>
          </div>
        }
      />

      {/* Reviewer Role & Governance Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Label htmlFor="reviewer-identity" className="text-xs text-muted-foreground">
              Acting reviewer
            </Label>
            <Select value={actingReviewer} onValueChange={setActingReviewer}>
              <SelectTrigger id="reviewer-identity" className="h-8 w-44 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {reviewerChoices.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="reviewer-role" className="text-xs text-muted-foreground">
              Governance role
            </Label>
            <Select
              value={reviewerRole}
              onValueChange={(val) => setReviewerRole(val as ReviewerRole)}
            >
              <SelectTrigger id="reviewer-role" className="h-8 w-44 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PLATFORM_REVIEWER">Platform reviewer</SelectItem>
                <SelectItem value="PLATFORM_ADMIN">Platform admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Separation of duties active: sales/lead owners cannot self-approve deals without Platform Admin override.
        </p>
      </div>

      {/* Real Pipeline Metrics */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Review Queue"
          value={String(metrics.counts.registeredQueue)}
          hint={`${metrics.counts.invited} invited · ${metrics.counts.infoRequested} info requested`}
          icon={ClipboardCheck}
        />
        <MetricCard
          label="Demo → Registration"
          value={metrics.avgDemoToRegHours !== null ? `${metrics.avgDemoToRegHours}h` : '—'}
          hint="Target: register within 7 days"
          icon={Clock}
        />
        <MetricCard
          label="Reg → Approval SLA"
          value={metrics.avgRegToApprovalHours !== null ? `${metrics.avgRegToApprovalHours}h` : '—'}
          hint="Target: 1–2 business days (pauses on info req)"
          icon={ShieldCheck}
        />
        <MetricCard
          label="Provisioned & Active"
          value={String(metrics.counts.approvedProvisioned + metrics.counts.active)}
          hint={
            metrics.avgApprovalToFirstActivityHours !== null
              ? `${metrics.counts.active} active · First activity ${metrics.avgApprovalToFirstActivityHours}h`
              : `${metrics.counts.active} active · ${metrics.counts.closedOrSuspended} closed/suspended`
          }
          icon={Building2}
        />
      </div>

      {metrics.topNonApprovalReasons.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-muted/25 px-4 py-2.5 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Top non-approval reasons:</span>
          {metrics.topNonApprovalReasons.map((item, idx) => (
            <span key={item.reason} className="tabular-nums">
              {idx > 0 ? '· ' : ''}
              {item.reason} ({item.count})
            </span>
          ))}
        </div>
      ) : null}

      {/* Redesigned School Approvals Table Section */}
      <Card className="paper-surface overflow-hidden shadow-sm">
        <CardContent className="p-0">
          <div className="flex flex-col gap-3 border-b border-border bg-muted/20 p-4 md:flex-row md:items-center">
            <div className="relative w-full md:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search school approval queue"
                className="pl-9 pr-3 h-9 text-sm bg-card"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by school name, MOE no., code, admin, county, or lead owner..."
              />
            </div>
            <Select
              value={stageFilter}
              onValueChange={(value) => setStageFilter(value as StageFilter)}
            >
              <SelectTrigger
                aria-label="Filter pipeline stage"
                className="h-9 w-full px-3 md:w-60 bg-card"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STAGE_FILTER_OPTIONS.map((opt) => (
                  <SelectItem key={opt.key} value={opt.key}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2 md:ml-auto">
              <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary tabular-nums">
                {filtered.length} of {records.length} schools
              </span>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="p-12 text-center">
              <EmptyState
                title="No schools match this pipeline stage"
                description="Adjust the search query or stage filter, or issue a new single-use registration invite."
              />
            </div>
          ) : (
            <>
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/10 text-left text-xs uppercase tracking-[0.14em] text-muted-foreground font-semibold">
                      <th className="px-5 py-3.5">School Identity</th>
                      <th className="px-5 py-3.5">Administrator & Verification</th>
                      <th className="px-5 py-3.5">Lead & Reviewer</th>
                      <th className="px-5 py-3.5">Pipeline Stage & SLA</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {pagination.pageItems.map((record) => {
                      const norm = normalizeApprovalStatus(record.status);
                      const docsVerifiedCount = (record.documents ?? []).filter(
                        (d) => d.status === 'VERIFIED'
                      ).length;
                      const totalDocs = (record.documents ?? []).length;
                      const rowConflict = checkReviewerConflictOfInterest(
                        record,
                        actingReviewer,
                        reviewerRole
                      );
                      const hasDirectoryEntry = directoryIds.has(record.tenant_id);
                      const linkedInvite = record.invite_id
                        ? invites.find((i) => i.id === record.invite_id)
                        : null;

                      return (
                        <tr
                          key={record.id}
                          className="group transition-colors hover:bg-muted/30"
                        >
                          <td className="px-5 py-4 align-top">
                            <div className="flex items-start gap-3.5">
                              <div className="seal-stamp flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest/10 text-xs font-bold text-forest shadow-xs">
                                {schoolInitials(record.school_name)}
                              </div>
                              <div className="min-w-0 space-y-0.5">
                                <p className="font-semibold text-foreground tracking-tight">
                                  {record.school_name}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                  <span className="font-mono font-medium text-foreground/80">
                                    {record.school_code}
                                  </span>
                                  <span>·</span>
                                  <span>{record.moe_registration_no || 'MOE pending'}</span>
                                  <span>·</span>
                                  <span className="font-medium text-foreground/90">{record.county}</span>
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-5 py-4 align-top">
                            <div className="space-y-1">
                              <p className="font-medium text-foreground">{record.admin_name}</p>
                              <p className="text-xs text-muted-foreground">{record.admin_email}</p>
                              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-muted-foreground">
                                <span className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium', record.email_verified ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-700')}>
                                  Email OTP {record.email_verified ? '✓' : '—'}
                                </span>
                                <span className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium', record.phone_verified ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-700')}>
                                  Phone OTP {record.phone_verified ? '✓' : '—'}
                                </span>
                                <span className="rounded bg-muted px-1.5 py-0.5 font-medium text-foreground">
                                  Docs: {docsVerifiedCount}/{totalDocs} verified
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="px-5 py-4 align-top">
                            <div className="space-y-1">
                              <p className="text-xs text-foreground">
                                <span className="text-muted-foreground">Lead:</span>{' '}
                                <span className="font-medium">{record.sales_owner || record.submitted_by || 'Direct'}</span>
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Reviewer: <span className="font-medium text-foreground">{record.reviewer_name || 'Unassigned'}</span>
                              </p>
                              {rowConflict.hasConflict ? (
                                <div className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                  <ShieldAlert className="h-3 w-3 shrink-0" />
                                  {reviewerRole === 'PLATFORM_ADMIN'
                                    ? 'Admin override required'
                                    : 'Self-approval restricted'}
                                </div>
                              ) : null}
                            </div>
                          </td>

                          <td className="px-5 py-4 align-top">
                            <div className="space-y-1.5">
                              <StatusBadge
                                label={SCHOOL_APPROVAL_STATUS_LABEL[record.status]}
                                tone={SCHOOL_APPROVAL_STATUS_TONE[record.status]}
                              />
                              <p className="text-[11px] tabular-nums text-muted-foreground">
                                {norm === 'INFO_REQUESTED'
                                  ? 'SLA paused · 7d awaiting info'
                                  : formatDateTime(record.updated_at)}
                              </p>
                            </div>
                          </td>

                          <td className="px-5 py-4 text-right align-top">
                            <div className="flex items-center justify-end gap-2">
                              {norm === 'INVITED' && linkedInvite && !linkedInvite.usedAt ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-8 gap-1.5 text-xs bg-card"
                                  onClick={() => {
                                    const link = `${window.location.origin}/register?token=${linkedInvite.token}`;
                                    void navigator.clipboard?.writeText(link);
                                    toast.success(`Copied invite link (${linkedInvite.token}).`);
                                  }}
                                >
                                  <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                                  Copy link
                                </Button>
                              ) : null}
                              <Button
                                type="button"
                                size="sm"
                                className="h-8 gap-1.5 text-xs shadow-xs"
                                aria-label={`Open review for ${record.school_name}`}
                                onClick={() => openReviewModal(record)}
                              >
                                <ClipboardCheck className="h-3.5 w-3.5" />
                                Review
                              </Button>
                              {hasDirectoryEntry ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                  aria-label={`Open profile for ${record.school_name}`}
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
                itemLabel="schools"
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* Issue Invite Dialog */}
      <Dialog open={inviteDialogOpen} onOpenChange={setInviteDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Issue single-use registration invite</DialogTitle>
            <DialogDescription>
              Generates a single-use, 30-day expiring registration token tied to an approved demo request.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {invitableDemos.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No unconverted approved demo requests available. Approve a lead in Demo Requests first.
              </p>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="invite-demo-select">Approved demo request</Label>
                <Select
                  value={selectedDemoIdForInvite || invitableDemos[0]?.id}
                  onValueChange={setSelectedDemoIdForInvite}
                >
                  <SelectTrigger id="invite-demo-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {invitableDemos.map((demo) => (
                      <SelectItem key={demo.id} value={demo.id}>
                        {demo.school_name} ({demo.reference_code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setInviteDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={invitableDemos.length === 0}
              onClick={handleIssueInvite}
            >
              <Send className="h-4 w-4" />
              Issue 30-day invite
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Comprehensive Review, Provisioning & Audit Modal */}
      <Dialog
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => {
          if (!open && !submitting) setReviewTargetId(null);
        }}
      >
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-4xl">
          {reviewTarget ? (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={SCHOOL_APPROVAL_STATUS_LABEL[reviewTarget.status]}
                    tone={SCHOOL_APPROVAL_STATUS_TONE[reviewTarget.status]}
                  />
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {reviewTarget.school_code}
                  </span>
                  {linkedDemo ? (
                    <span className="text-xs text-muted-foreground">
                      · Source demo: {linkedDemo.reference_code}
                    </span>
                  ) : null}
                </div>
                <DialogTitle className="pt-1 text-xl">{reviewTarget.school_name}</DialogTitle>
                <DialogDescription>
                  {reviewTarget.county} · {reviewTarget.school_level || 'K-12'} · Lead owner:{' '}
                  <strong className="font-medium text-foreground">
                    {reviewTarget.sales_owner || reviewTarget.submitted_by || 'Direct'}
                  </strong>
                </DialogDescription>
              </DialogHeader>

              {conflictCheck.hasConflict ? (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-foreground">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div className="space-y-1">
                    <p className="font-semibold">Separation-of-duties control triggered</p>
                    <p className="text-muted-foreground">
                      Acting reviewer <strong className="text-foreground">{actingReviewer}</strong>{' '}
                      is recorded as the lead/submission owner.
                      {reviewerRole === 'PLATFORM_REVIEWER'
                        ? ' Switch reviewer or escalate to Platform Admin before approving.'
                        : ' As Platform Admin, record an explicit override justification below if approving.'}
                    </p>
                  </div>
                </div>
              ) : null}

              {reviewTarget.rejection_reason ? (
                <div className="rounded-lg border border-error-border bg-error-soft p-3 text-xs text-error">
                  <p className="font-semibold">Recorded non-approval reason</p>
                  <p className="mt-1">{reviewTarget.rejection_reason}</p>
                </div>
              ) : null}

              {previewDoc ? (
                <div className="space-y-4 rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between border-b border-border pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-mint text-forest">
                        <Eye className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-forest">
                          Document preview
                        </p>
                        <h3 className="text-sm font-semibold text-foreground">
                          {previewDoc.originalName || previewDoc.label}
                        </h3>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPreviewDoc(null)}
                      className="h-8 gap-1.5 text-xs"
                    >
                      <X className="h-3.5 w-3.5" />
                      Close preview & return to step
                    </Button>
                  </div>

                  <div className="relative flex h-96 w-full items-center justify-center rounded-xl border border-border bg-page p-4 overflow-auto">
                    {previewDoc.url ? (
                      <img
                        src={previewDoc.url}
                        alt={previewDoc.originalName || 'Document preview'}
                        className="max-h-full max-w-full rounded-lg object-contain shadow-sm"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <p className="text-xs text-muted-foreground">Preview unavailable</p>
                    )}
                  </div>
                </div>
              ) : (
                <Tabs
                  value={modalTab}
                  onValueChange={(v) => setModalTab(v as ReviewModalTab)}
                  className="space-y-4"
                >
                  <TabsList>
                    <TabsTrigger value="checklist">6-Point Checklist</TabsTrigger>
                    <TabsTrigger value="provisioning">Provisioning Job</TabsTrigger>
                    <TabsTrigger value="audit">Audit & Comms</TabsTrigger>
                  </TabsList>

                  <TabsContent value="checklist" className="space-y-5">
                    {/* 6-Point Reviewer Verification Checklist */}
                    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                      <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                        6-Point Verification Checklist
                      </h4>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {[
                          {
                            key: 'identityVerified' as const,
                            label: '1. School identity & MOE/NEMIS registration',
                            hint: reviewTarget.checklist?.moeNumber || 'Confirm MOE/NEMIS record',
                          },
                          {
                            key: 'documentsVerified' as const,
                            label: '2. Supporting compliance documents verified',
                            hint: `${(reviewTarget.documents ?? []).filter((d) => d.status === 'VERIFIED').length} of ${(reviewTarget.documents ?? []).length} verified`,
                          },
                          {
                            key: 'duplicatesChecked' as const,
                            label: '3. Duplicate school & domain check cleared',
                            hint:
                              duplicateMatches.length > 0
                                ? `${duplicateMatches.length} potential match(es)`
                                : 'No duplicate records found',
                          },
                          {
                            key: 'consistencyVerified' as const,
                            label: '4. Campus address, branch & admin consistency',
                            hint: reviewTarget.checklist?.physicalAddress || reviewTarget.county,
                          },
                          {
                            key: 'emailOtpVerified' as const,
                            label: '5. Registrant Email & Phone OTP verified',
                            hint: `Email ${reviewTarget.email_verified ? 'verified' : 'pending'} · Phone ${reviewTarget.phone_verified ? 'verified' : 'pending'}`,
                          },
                          {
                            key: 'termsDpaVerified' as const,
                            label: '6. Terms of Service & DPA consent recorded',
                            hint: reviewTarget.terms_acceptance
                              ? `DPA ${reviewTarget.terms_acceptance.dpaVersion}`
                              : 'Consent verification pending',
                          },
                        ].map((item) => {
                          const checked = Boolean(reviewTarget.checklist?.[item.key]);
                          return (
                            <label
                              key={item.key}
                              className={cn(
                                'flex items-start gap-3 rounded-lg border p-2.5 text-xs transition-colors cursor-pointer',
                                checked
                                  ? 'border-primary/40 bg-primary/5'
                                  : 'border-border bg-page/40 hover:bg-page'
                              )}
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(val) =>
                                  handleChecklistToggle({
                                    [item.key]: Boolean(val),
                                    ...(item.key === 'emailOtpVerified'
                                      ? { phoneOtpVerified: Boolean(val) }
                                      : {}),
                                  })
                                }
                                className="mt-0.5"
                              />
                              <div className="space-y-0.5">
                                <p className="font-medium text-foreground">{item.label}</p>
                                <p className="text-[11px] text-muted-foreground">{item.hint}</p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Documents verification */}
                    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                          Uploaded Verification Documents ({reviewTarget.documents?.length ?? 0})
                        </h4>
                        <span className="text-xs text-muted-foreground">
                          Min 2 required (Ministry Licence & Proprietor ID)
                        </span>
                      </div>

                      {(!reviewTarget.documents || reviewTarget.documents.length === 0) ? (
                        <p className="text-xs text-muted-foreground py-2">No documents uploaded yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {reviewTarget.documents.map((doc) => (
                            <div
                              key={doc.id}
                              className="flex flex-col gap-2 rounded-lg border border-border bg-page/40 p-3 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <p className="text-xs font-semibold text-foreground">{doc.label}</p>
                                  <StatusBadge
                                    label={doc.status}
                                    tone={doc.status === 'VERIFIED' ? 'positive' : doc.status === 'REJECTED' ? 'critical' : 'info'}
                                  />
                                </div>
                                <p className="font-mono text-[11px] text-muted-foreground">
                                  {doc.fileName} · {Math.round((doc.size ?? 0) / 1024)} KB
                                  {doc.verifiedBy ? ` · Verified by ${doc.verifiedBy}` : ''}
                                </p>
                                {doc.rejectionNote ? (
                                  <p className="text-[11px] text-error">Note: {doc.rejectionNote}</p>
                                ) : null}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-8 gap-1 text-xs"
                                  onClick={() => handlePreviewDocument(doc)}
                                >
                                  <Eye className="h-3 w-3" />
                                  Preview
                                </Button>
                                {doc.status !== 'VERIFIED' ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="h-8 gap-1 bg-emerald-600 text-white hover:bg-emerald-700 text-xs"
                                    onClick={() => handleVerifyDocument(doc.id, 'VERIFIED')}
                                  >
                                    <Check className="h-3 w-3" />
                                    Verify
                                  </Button>
                                ) : null}
                                {doc.status !== 'REJECTED' ? (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 gap-1 text-xs text-error border-error-border hover:bg-error-soft"
                                    onClick={() => {
                                      setDocRejectTargetId(doc.id);
                                      setDocRejectNote('Document does not match Ministry guidelines or is illegible.');
                                    }}
                                  >
                                    <X className="h-3 w-3" />
                                    Reject
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {docRejectTargetId ? (
                        <div className="space-y-2 rounded-lg border border-error-border bg-error-soft p-3">
                          <Label htmlFor="doc-reject-note" className="text-xs text-error font-medium">
                            Rejection reason for document
                          </Label>
                          <Input
                            id="doc-reject-note"
                            className="bg-card text-xs"
                            value={docRejectNote}
                            onChange={(e) => setDocRejectNote(e.target.value)}
                            placeholder="Specify why document is rejected..."
                          />
                          <div className="flex justify-end gap-2 pt-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 text-xs"
                              onClick={() => setDocRejectTargetId(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 bg-error text-white hover:bg-error/90 text-xs"
                              onClick={() => handleVerifyDocument(docRejectTargetId, 'REJECTED', docRejectNote)}
                            >
                              Confirm Rejection
                            </Button>
                          </div>
                        </div>
                      ) : null}
                    </div>

                    {/* Duplicate detection warning */}
                    {duplicateMatches.length > 0 ? (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
                        <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <h4 className="text-xs font-semibold uppercase tracking-wider">
                            Potential Duplicate Schools Detected ({duplicateMatches.length})
                          </h4>
                        </div>
                        <ul className="space-y-1 text-xs text-foreground">
                          {duplicateMatches.map((m) => (
                            <li key={m.matchId} className="flex items-center justify-between">
                              <span>
                                <strong>{m.schoolName}</strong> ({m.reasons.join(', ')})
                              </span>
                              <span className="font-mono text-muted-foreground">{m.county}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {/* Decision Notes & Reason */}
                    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                      <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                        Review Notes & Decision Justification
                      </h4>
                      <div className="space-y-1.5">
                        <Label htmlFor="decision-notes" className="text-xs">Internal reviewer notes</Label>
                        <Textarea
                          id="decision-notes"
                          className="min-h-[70px] text-xs"
                          value={decisionNotes}
                          onChange={(e) => setDecisionNotes(e.target.value)}
                          placeholder="Record findings, interview notes, or verification details..."
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="decision-reason" className="text-xs">Decision reason</Label>
                        <Input
                          id="decision-reason"
                          className="text-xs"
                          value={decisionReason}
                          onChange={(e) => setDecisionReason(e.target.value)}
                          placeholder="Required for Request info, Return, Reject, Suspend, or Expire..."
                        />
                      </div>

                      {conflictCheck.hasConflict && reviewerRole === 'PLATFORM_ADMIN' ? (
                        <div className="space-y-1.5">
                          <Label htmlFor="admin-override" className="text-xs font-semibold text-amber-700">
                            Platform Admin override justification
                          </Label>
                          <Input
                            id="admin-override"
                            className="text-xs border-amber-500/50"
                            value={adminOverrideReason}
                            onChange={(e) => setAdminOverrideReason(e.target.value)}
                            placeholder="Explain why you are overriding self-approval separation of duties..."
                          />
                        </div>
                      ) : null}
                    </div>
                  </TabsContent>

                  <TabsContent value="provisioning" className="space-y-4">
                    <div className="rounded-xl border border-border bg-card p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                        <div>
                          <h4 className="text-sm font-semibold text-foreground">
                            Automated Workspace Provisioning Pipeline
                          </h4>
                          <p className="text-xs text-muted-foreground">
                            Provisions tenant access, seeded curriculum & charts of accounts, trial window, and fee defaults.
                          </p>
                        </div>
                        {reviewTarget.provisioning_job ? (
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-foreground">
                              Job status: {reviewTarget.provisioning_job.status}
                            </span>
                            <StatusBadge
                              label={`Attempt #${reviewTarget.provisioning_job.attempts}`}
                              tone={
                                reviewTarget.provisioning_job.status === 'COMPLETED'
                                  ? 'positive'
                                  : reviewTarget.provisioning_job.status === 'PARTIAL_FAILURE'
                                    ? 'critical'
                                    : 'info'
                              }
                            />
                          </div>
                        ) : null}
                      </div>

                      {reviewTarget.provisioning_job?.steps ? (
                        <div className="space-y-2">
                          {reviewTarget.provisioning_job.steps.map((step) => (
                            <div
                              key={step.key}
                              className="flex items-center justify-between rounded-lg border border-border bg-page/40 p-3 text-xs"
                            >
                              <div className="flex items-center gap-2.5">
                                {step.status === 'COMPLETED' ? (
                                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                ) : step.status === 'FAILED' ? (
                                  <XCircle className="h-4 w-4 text-error" />
                                ) : (
                                  <Clock className="h-4 w-4 text-amber-500" />
                                )}
                                <div>
                                  <p className="font-medium text-foreground">{step.label}</p>
                                  {step.error ? (
                                    <p className="text-error text-[11px]">{step.error}</p>
                                  ) : null}
                                </div>
                              </div>
                              <span className="font-mono text-[11px] text-muted-foreground uppercase">
                                {step.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground py-4 text-center">
                          Provisioning pipeline runs automatically upon approval.
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <div className="flex items-center gap-2">
                          <Label htmlFor="simulate-fail" className="text-xs text-muted-foreground">
                            Simulate step failure for test:
                          </Label>
                          <Select
                            value={simulateFailureStep}
                            onValueChange={(val) =>
                              setSimulateFailureStep(val as ProvisioningStepKey | 'none')
                            }
                          >
                            <SelectTrigger id="simulate-fail" className="h-8 w-56 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">None (Success)</SelectItem>
                              <SelectItem value="SEED_DEFAULTS">
                                Test partial fail: Seed defaults
                              </SelectItem>
                              <SelectItem value="ENABLE_PLAN_MODULES">
                                Test partial fail: Enable modules
                              </SelectItem>
                              <SelectItem value="LIFT_RESTRICTIONS">
                                Test partial fail: Lift restrictions
                              </SelectItem>
                              <SelectItem value="SEND_WELCOME_CHECKLIST">
                                Test partial fail: Welcome checklist
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 gap-1.5 text-xs"
                          disabled={submitting}
                          onClick={() => void handleRetryProvisioning()}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Re-run provisioning
                        </Button>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="audit" className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                        <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5" />
                          Audit Timeline ({reviewEvents.length})
                        </h4>
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                          {reviewEvents.map((evt) => (
                            <div key={evt.id} className="border-l-2 border-primary/40 pl-3 py-1 space-y-0.5 text-xs">
                              <p className="font-medium text-foreground">{evt.action}</p>
                              <p className="text-[11px] text-muted-foreground">
                                By {evt.actor} ({evt.actorRole}) · {formatDateTime(evt.at)}
                              </p>
                              {evt.note ? <p className="text-xs text-foreground/80">{evt.note}</p> : null}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                        <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground flex items-center gap-1.5">
                          <MessageSquare className="h-3.5 w-3.5" />
                          Communication Log ({reviewComms.length})
                        </h4>
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                          {reviewComms.map((comm) => (
                            <div key={comm.id} className="rounded-lg border border-border bg-page/40 p-2.5 space-y-1 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-foreground">{comm.template}</span>
                                <span className="uppercase text-[10px] text-muted-foreground">{comm.channel}</span>
                              </div>
                              <p className="text-muted-foreground">{comm.summary}</p>
                              <p className="text-[10px] text-muted-foreground">Sent {formatDateTime(comm.sentAt)}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </TabsContent>
                </Tabs>
              )}

              <DialogFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  {['REGISTERED', 'RESUBMITTED'].includes(normalizeApprovalStatus(reviewTarget.status)) ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={submitting}
                      onClick={() => void handleDecision('START_REVIEW')}
                    >
                      Start Review
                    </Button>
                  ) : null}

                  {[
                    'INVITED',
                    'REGISTERED',
                    'UNDER_REVIEW',
                    'INFO_REQUESTED',
                    'RESUBMITTED',
                    'RETURNED',
                  ].includes(normalizeApprovalStatus(reviewTarget.status)) ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={submitting}
                        onClick={() => void handleDecision('REQUEST_INFO')}
                      >
                        Request Info
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={submitting}
                        onClick={() => void handleDecision('RETURN')}
                      >
                        Return to School
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-error border-error-border hover:bg-error-soft"
                        disabled={submitting}
                        onClick={() => void handleDecision('REJECT')}
                      >
                        Reject
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={submitting}
                        onClick={() => void handleDecision('EXPIRE')}
                      >
                        Expire
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                        disabled={submitting || !conflictCheck.allowed}
                        onClick={() => void handleDecision('APPROVE')}
                      >
                        <Check className="h-4 w-4" />
                        Approve & Provision
                      </Button>
                    </>
                  ) : null}

                  {['APPROVED', 'PROVISIONED'].includes(normalizeApprovalStatus(reviewTarget.status)) ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={submitting}
                      onClick={() => void handleDecision('MARK_ACTIVE')}
                    >
                      Mark Active (Full Go-Live)
                    </Button>
                  ) : null}

                  {['APPROVED', 'PROVISIONED', 'ACTIVE'].includes(normalizeApprovalStatus(reviewTarget.status)) ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-error border-error-border hover:bg-error-soft"
                      disabled={submitting || reviewerRole !== 'PLATFORM_ADMIN'}
                      onClick={() => void handleDecision('SUSPEND')}
                    >
                      Suspend
                    </Button>
                  ) : null}
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setReviewTargetId(null)}
                >
                  Close
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
