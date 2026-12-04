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
  PauseCircle,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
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
  ONBOARDING_CHECKLIST_ITEMS,
  PLAN_MODULE_OPTIONS,
  runSchoolProvisioning,
  SCHOOL_APPROVAL_STATUS_LABEL,
  SCHOOL_APPROVAL_STATUS_TONE,
  sendInviteReminder,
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
type PageViewTab = 'queue' | 'invites';
type ReviewModalTab = 'checklist' | 'provisioning' | 'audit';

const STAGE_FILTER_OPTIONS: Array<{ key: StageFilter; label: string }> = [
  { key: 'all', label: 'All' },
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
  const [invites, setInvites] = useState(() => listRegistrationInvites());
  const [demoRequests, setDemoRequests] = useState(() => listDemoRequests());

  const [viewTab, setViewTab] = useState<PageViewTab>('queue');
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
  const [canReapply, setCanReapply] = useState(true);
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
    setInvites(listRegistrationInvites());
    setDemoRequests(listDemoRequests());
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
    if (!directoryIds.has(record.tenant_id)) return;

    const nextTenantStatus: TenantStatus = isApprovedOrActiveStatus(nextStatus)
      ? normalizeApprovalStatus(nextStatus) === 'ACTIVE'
        ? 'ACTIVE'
        : record.requested_status === 'TRIAL'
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
      size: doc.size,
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
        canReapply,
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

  function handleRetryProvisioning() {
    if (!reviewTarget) return;
    setSubmitting(true);
    try {
      const updated = runSchoolProvisioning(reviewTarget.id, {
        actor: actingReviewer,
        actorRole: reviewerRole,
        simulateFailureStepKey: null,
      });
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs">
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

      {/* Main Queue vs Invites Switcher */}
      <Tabs value={viewTab} onValueChange={(v) => setViewTab(v as PageViewTab)} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="queue">
              Approval Queue ({records.length})
            </TabsTrigger>
            <TabsTrigger value="invites">
              Registration Invites ({invites.length})
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="queue" className="space-y-4">
          <Card className="paper-surface min-w-0">
            <CardContent className="p-0">
              <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center">
                <div className="relative w-full md:max-w-sm">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Search school approval queue"
                    className="pl-8 pr-2"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search school, MOE no., code, admin, county, or lead owner"
                  />
                </div>
                <Select
                  value={stageFilter}
                  onValueChange={(value) => setStageFilter(value as StageFilter)}
                >
                  <SelectTrigger
                    aria-label="Filter pipeline stage"
                    className="h-9 w-full px-3 md:w-56"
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
                <p className="text-xs tabular-nums text-muted-foreground md:ml-auto">
                  {filtered.length} of {records.length} schools
                </p>
              </div>

              {filtered.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="No schools match this pipeline stage"
                    description="Adjust the stage filter or issue a new single-use registration invite."
                  />
                </div>
              ) : (
                <>
                  <div className="w-full max-w-full overflow-x-auto">
                    <table className="w-full min-w-max text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                          <th className="whitespace-nowrap px-4 py-3 font-medium">School</th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">
                            Contact & Verification
                          </th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">
                            Lead & Reviewer
                          </th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">
                            Pipeline Stage
                          </th>
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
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
                              className="border-b border-border/60 last:border-0 hover:bg-page/40"
                            >
                              <td className="whitespace-nowrap px-4 py-3.5 align-top">
                                <div className="flex items-start gap-3">
                                  <span className="seal-stamp h-8 w-8 shrink-0 text-[11px]">
                                    {schoolInitials(record.school_name)}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-medium text-foreground">
                                      {record.school_name}
                                    </p>
                                    <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                                      <span className="font-mono">{record.school_code}</span> ·{' '}
                                      {record.moe_registration_no || 'MOE no. pending'} ·{' '}
                                      {record.county}
                                    </p>
                                  </div>
                                </div>
                              </td>

                              <td className="whitespace-nowrap px-4 py-3.5 align-top">
                                <p className="font-medium text-foreground">{record.admin_name}</p>
                                <p className="text-xs text-muted-foreground">{record.admin_email}</p>
                                <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                                  OTP: {record.email_verified ? 'Email' : 'No email'} ·{' '}
                                  {record.phone_verified ? 'Phone' : 'No phone'} · Docs{' '}
                                  {docsVerifiedCount}/{totalDocs}
                                </p>
                              </td>

                              <td className="whitespace-nowrap px-4 py-3.5 align-top">
                                <p className="text-xs text-foreground">
                                  Lead: {record.sales_owner || record.submitted_by || 'Direct'}
                                </p>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                  Reviewer: {record.reviewer_name || 'Unassigned'}
                                </p>
                                {rowConflict.hasConflict ? (
                                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                    <ShieldAlert className="h-3 w-3 shrink-0" />
                                    {reviewerRole === 'PLATFORM_ADMIN'
                                      ? 'Admin override needed'
                                      : 'Self-approval blocked'}
                                  </p>
                                ) : null}
                              </td>

                              <td className="whitespace-nowrap px-4 py-3.5 align-top">
                                <StatusBadge
                                  label={SCHOOL_APPROVAL_STATUS_LABEL[record.status]}
                                  tone={SCHOOL_APPROVAL_STATUS_TONE[record.status]}
                                />
                                <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                                  {norm === 'INFO_REQUESTED'
                                    ? 'SLA clock paused · 7d reply'
                                    : formatDateTime(record.updated_at)}
                                </p>
                              </td>

                              <td className="whitespace-nowrap px-4 py-3.5 text-right align-top">
                                <div className="flex items-center justify-end gap-1.5">
                                  {norm === 'INVITED' && linkedInvite && !linkedInvite.usedAt ? (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 gap-1 whitespace-nowrap text-xs"
                                      onClick={() => {
                                        const link = `${window.location.origin}/register?token=${linkedInvite.token}`;
                                        void navigator.clipboard?.writeText(link);
                                        toast.success(`Copied invite link (${linkedInvite.token}).`);
                                      }}
                                    >
                                      <Copy className="h-3.5 w-3.5" />
                                      Copy invite
                                    </Button>
                                  ) : null}
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 gap-1.5 whitespace-nowrap"
                                    onClick={() => openReviewModal(record)}
                                  >
                                    <ClipboardCheck className="h-3.5 w-3.5" />
                                    Open review
                                  </Button>
                                  {hasDirectoryEntry ? (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-muted-foreground"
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
        </TabsContent>

        <TabsContent value="invites">
          <Card className="paper-surface">
            <CardContent className="p-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Single-use expiring registration invites (30-day expiry)
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Track Day 3 and Day 7 reminder dispatches and link redemption status.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setSelectedDemoIdForInvite(invitableDemos[0]?.id ?? '');
                    setInviteDialogOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  New invite
                </Button>
              </div>
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="px-4 py-3 font-medium">School & Token</th>
                      <th className="px-4 py-3 font-medium">Recipient</th>
                      <th className="px-4 py-3 font-medium">Expiry & Reminders</th>
                      <th className="px-4 py-3 font-medium">State</th>
                      <th className="px-4 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invites.map((invite) => {
                      const isUsed = Boolean(invite.usedAt);
                      const isExpired =
                        !isUsed &&
                        (Boolean(invite.expiredAt) ||
                          new Date(invite.expiresAt).getTime() < Date.now());
                      return (
                        <tr
                          key={invite.id}
                          className="border-b border-border/60 last:border-0 hover:bg-page/40"
                        >
                          <td className="px-4 py-3">
                            <p className="font-medium text-foreground">{invite.schoolName}</p>
                            <p className="font-mono text-xs text-muted-foreground">{invite.token}</p>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <p className="font-medium text-foreground">{invite.recipientName}</p>
                            <p className="text-muted-foreground">{invite.recipientEmail}</p>
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums text-muted-foreground">
                            <p>Expires: {formatDateTime(invite.expiresAt)}</p>
                            <p className="mt-0.5">
                              Reminders sent:{' '}
                              {invite.remindersSent.length > 0
                                ? invite.remindersSent
                                    .map((r) => `Day ${r.dayMilestone} (${r.channel})`)
                                    .join(', ')
                                : 'None yet'}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              label={isUsed ? 'Redeemed' : isExpired ? 'Expired' : 'Active'}
                              tone={isUsed ? 'positive' : isExpired ? 'neutral' : 'info'}
                            />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {!isUsed && !isExpired ? (
                                <>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 text-xs"
                                    onClick={() => {
                                      sendInviteReminder(invite.id, 3, 'EMAIL', actingReviewer);
                                      reloadAll();
                                      toast.success(`Sent Day 3 reminder to ${invite.recipientEmail}.`);
                                    }}
                                  >
                                    Day 3 email
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 text-xs"
                                    onClick={() => {
                                      sendInviteReminder(invite.id, 7, 'WHATSAPP', actingReviewer);
                                      reloadAll();
                                      toast.success(
                                        `Sent Day 7 WhatsApp reminder for ${invite.schoolName}.`
                                      );
                                    }}
                                  >
                                    Day 7 WhatsApp
                                  </Button>
                                  <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" asChild>
                                    <Link to={`/register?token=${encodeURIComponent(invite.token)}`}>
                                      Open /register
                                    </Link>
                                  </Button>
                                </>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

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
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="checklist">6-Point Checklist & Decision</TabsTrigger>
                    <TabsTrigger value="provisioning">Provisioning Job</TabsTrigger>
                    <TabsTrigger value="audit">
                      Audit & Comms ({reviewEvents.length})
                    </TabsTrigger>
                  </TabsList>

                {/* TAB 1: CHECKLIST & DECISION */}
                <TabsContent value="checklist" className="space-y-4">
                  {/* 1. School Identity */}
                  <div className="rounded-xl border border-border bg-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-foreground">
                        1. School identity & MOE / NEMIS verification
                      </h3>
                      <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                        <Checkbox
                          checked={Boolean(reviewTarget.checklist?.identityVerified)}
                          onCheckedChange={(val) =>
                            handleChecklistToggle({ identityVerified: Boolean(val) })
                          }
                        />
                        Identity verified
                      </label>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                      <div>
                        <span className="text-muted-foreground">MOE / NEMIS No.</span>
                        <p className="mt-0.5 font-mono font-medium text-foreground">
                          {reviewTarget.moe_registration_no || 'Not supplied'}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Type & Level</span>
                        <p className="mt-0.5 font-medium text-foreground">
                          {reviewTarget.school_type === 'MULTI_BRANCH'
                            ? `Multi-branch (${reviewTarget.branch_count})`
                            : 'Standalone'}{' '}
                          · {reviewTarget.school_level || 'K-12'}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Address & County</span>
                        <p className="mt-0.5 font-medium text-foreground">
                          {reviewTarget.physical_address || reviewTarget.county}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 2. Compliance Documents */}
                  <div className="rounded-xl border border-border bg-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-foreground">
                        2. Documents (Registration cert + Proof of registrant)
                      </h3>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {(reviewTarget.documents ?? []).filter((d) => d.status === 'VERIFIED').length}{' '}
                        of {(reviewTarget.documents ?? []).length} verified
                      </span>
                    </div>

                    <div className="mt-3 space-y-2.5">
                      {(reviewTarget.documents ?? []).length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          Waiting for school to upload compliance documents via registration link.
                        </p>
                      ) : (
                        (reviewTarget.documents ?? []).map((doc) => (
                          <div
                            key={doc.id}
                            className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-page/50 p-3 text-xs sm:flex-row sm:items-center"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-medium text-foreground">{doc.fileName}</span>
                                <StatusBadge
                                  label={doc.status}
                                  tone={
                                    doc.status === 'VERIFIED'
                                      ? 'positive'
                                      : doc.status === 'REJECTED'
                                        ? 'critical'
                                        : 'caution'
                                  }
                                />
                              </div>
                              <p className="text-muted-foreground">
                                {doc.label}
                                {doc.verifiedBy ? ` · Checked by ${doc.verifiedBy}` : ''}
                              </p>
                              {doc.rejectionNote ? (
                                <p className="text-destructive">{doc.rejectionNote}</p>
                              ) : null}
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2.5 text-xs"
                                onClick={() => handlePreviewDocument(doc)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Preview
                              </Button>
                              {doc.status !== 'VERIFIED' ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-7 px-2.5 text-xs"
                                  onClick={() => handleVerifyDocument(doc.id, 'VERIFIED')}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Verify
                                </Button>
                              ) : null}
                              {doc.status !== 'REJECTED' ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2.5 text-xs text-destructive hover:text-destructive"
                                  onClick={() => {
                                    setDocRejectTargetId(doc.id);
                                    setDocRejectNote('');
                                  }}
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Reject doc
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        ))
                      )}

                      {docRejectTargetId ? (
                        <div className="flex flex-wrap items-end gap-2 rounded-lg border border-error-border bg-error-soft p-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <Label htmlFor="doc-reject-note" className="text-xs text-error">
                              Document rejection reason
                            </Label>
                            <Input
                              id="doc-reject-note"
                              value={docRejectNote}
                              onChange={(e) => setDocRejectNote(e.target.value)}
                              placeholder="e.g., Signature cut off / expired permit"
                              className="h-8 bg-background text-xs"
                            />
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            className="h-8 text-xs"
                            onClick={() =>
                              handleVerifyDocument(docRejectTargetId, 'REJECTED', docRejectNote)
                            }
                          >
                            Confirm doc reject
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 text-xs"
                            onClick={() => setDocRejectTargetId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* 3. Duplicate Detection & 4. Contact Verification */}
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-border bg-card p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-foreground">
                          3. Duplicate detection
                        </h3>
                        <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                          <Checkbox
                            checked={Boolean(reviewTarget.checklist?.duplicatesChecked)}
                            onCheckedChange={(val) =>
                              handleChecklistToggle({ duplicatesChecked: Boolean(val) })
                            }
                          />
                          Checked
                        </label>
                      </div>
                      {duplicateMatches.length === 0 ? (
                        <p className="mt-2.5 flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          No duplicate school name+county, phone, email domain, or MOE matches.
                        </p>
                      ) : (
                        <ul className="mt-2.5 space-y-1.5 text-xs text-amber-700 dark:text-amber-400">
                          {duplicateMatches.map((m) => (
                            <li key={m.matchId}>
                              <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                              {m.schoolName} ({m.county}): {m.reasons.join(', ')}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="rounded-xl border border-border bg-card p-4">
                      <h3 className="text-sm font-semibold text-foreground">
                        4. Contact & high-risk verification
                      </h3>
                      <div className="mt-2.5 space-y-2 text-xs">
                        <p className="text-muted-foreground">
                          Email OTP:{' '}
                          <span className="font-medium text-foreground">
                            {reviewTarget.email_verified ? 'Verified' : 'Unverified'}
                          </span>{' '}
                          · Phone OTP:{' '}
                          <span className="font-medium text-foreground">
                            {reviewTarget.phone_verified ? 'Verified' : 'Unverified'}
                          </span>
                        </p>
                        <label className="flex items-center gap-2 text-foreground">
                          <Checkbox
                            checked={Boolean(reviewTarget.checklist?.highRiskPhoneCallCompleted)}
                            onCheckedChange={(val) =>
                              handleChecklistToggle({ highRiskPhoneCallCompleted: Boolean(val) })
                            }
                          />
                          Called school&apos;s published phone number (high-risk check)
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* 5. Consistency & 6. Terms + DPA */}
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-border bg-card p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-foreground">
                          5. Demo consistency
                        </h3>
                        <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                          <Checkbox
                            checked={Boolean(reviewTarget.checklist?.consistencyVerified)}
                            onCheckedChange={(val) =>
                              handleChecklistToggle({ consistencyVerified: Boolean(val) })
                            }
                          />
                          Consistent
                        </label>
                      </div>
                      {linkedDemo ? (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Demo lead: {linkedDemo.school_name} · {linkedDemo.first_name}{' '}
                          {linkedDemo.last_name} ({linkedDemo.email})
                        </p>
                      ) : (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Direct onboarding submission (no linked demo request).
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl border border-border bg-card p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-foreground">
                          6. Terms & Children&apos;s DPA
                        </h3>
                        <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                          <Checkbox
                            checked={Boolean(reviewTarget.checklist?.termsDpaVerified)}
                            onCheckedChange={(val) =>
                              handleChecklistToggle({ termsDpaVerified: Boolean(val) })
                            }
                          />
                          Logged
                        </label>
                      </div>
                      {reviewTarget.terms_acceptance ? (
                        <p className="mt-2 text-xs tabular-nums text-muted-foreground">
                          Terms v{reviewTarget.terms_acceptance.termsVersion} · DPA{' '}
                          {reviewTarget.terms_acceptance.dpaVersion} accepted by{' '}
                          {reviewTarget.terms_acceptance.acceptedByName} at{' '}
                          {formatDateTime(reviewTarget.terms_acceptance.acceptedAt)}
                        </p>
                      ) : (
                        <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
                          Awaiting school acceptance of Terms & DPA.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Decision Console */}
                  <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
                    <h3 className="text-sm font-semibold text-foreground">Decision & Governance</h3>

                    {conflictCheck.hasConflict && reviewerRole === 'PLATFORM_ADMIN' ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="admin-override-reason" className="text-xs">
                          Platform Admin override justification (required for own lead)
                        </Label>
                        <Input
                          id="admin-override-reason"
                          value={adminOverrideReason}
                          onChange={(e) => setAdminOverrideReason(e.target.value)}
                          placeholder="e.g., Secondary reviewer unavailable; verified MOE certificate independently."
                        />
                      </div>
                    ) : null}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="review-decision-reason" className="text-xs">
                          Decision reason (required for Request Info / Return / Reject / Suspend)
                        </Label>
                        <Textarea
                          id="review-decision-reason"
                          rows={2}
                          value={decisionReason}
                          onChange={(e) => setDecisionReason(e.target.value)}
                          placeholder="Specify exact missing document, correction, or non-approval rationale..."
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="review-internal-notes" className="text-xs">
                          Internal reviewer notes
                        </Label>
                        <Textarea
                          id="review-internal-notes"
                          rows={2}
                          value={decisionNotes}
                          onChange={(e) => setDecisionNotes(e.target.value)}
                          placeholder="Audit observations, phone verification notes..."
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Checkbox
                          checked={canReapply}
                          onCheckedChange={(val) => setCanReapply(Boolean(val))}
                        />
                        Allow school to re-apply if rejected
                      </label>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={submitting}
                          onClick={() => void handleDecision('START_REVIEW')}
                        >
                          Under review
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={submitting}
                          onClick={() => void handleDecision('REQUEST_INFO')}
                        >
                          <PauseCircle className="h-3.5 w-3.5" />
                          Request info
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={submitting}
                          onClick={() => void handleDecision('RETURN')}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Return
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          disabled={submitting}
                          onClick={() => void handleDecision('REJECT')}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                        {reviewerRole === 'PLATFORM_ADMIN' ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            disabled={submitting}
                            onClick={() => void handleDecision('SUSPEND')}
                          >
                            Suspend
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          disabled={submitting || !conflictCheck.allowed}
                          onClick={() => void handleDecision('APPROVE')}
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve & provision
                        </Button>
                      </div>
                    </div>
                  </div>
                </TabsContent>

                {/* TAB 2: IDEMPOTENT PROVISIONING JOB */}
                <TabsContent value="provisioning" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        Idempotent tenant provisioning engine
                      </p>
                      <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                        {reviewTarget.provisioning_job
                          ? `Job status: ${reviewTarget.provisioning_job.status} · Attempts: ${reviewTarget.provisioning_job.attempts} · Last run: ${formatDateTime(reviewTarget.provisioning_job.lastRunAt)}`
                          : 'Runs automatically on approval and records each step so partial failures can be safely retried.'}
                      </p>
                      {reviewTarget.trial_starts_at && reviewTarget.trial_ends_at ? (
                        <p className="mt-1 text-xs tabular-nums text-foreground">
                          Trial window: {formatDateTime(reviewTarget.trial_starts_at)} →{' '}
                          {formatDateTime(reviewTarget.trial_ends_at)}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!reviewTarget.provisioning_job &&
                      !isApprovedOrActiveStatus(reviewTarget.status) ? (
                        <Select
                          value={simulateFailureStep}
                          onValueChange={(v) =>
                            setSimulateFailureStep(v as ProvisioningStepKey | 'none')
                          }
                        >
                          <SelectTrigger className="h-8 w-52 text-xs">
                            <SelectValue placeholder="Fault injection test" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Normal provisioning run</SelectItem>
                            <SelectItem value="SEED_DEFAULTS">
                              Test partial fail: Seed defaults
                            </SelectItem>
                            <SelectItem value="SEND_WELCOME_CHECKLIST">
                              Test partial fail: Welcome email
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      ) : null}
                      {reviewTarget.provisioning_job ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={submitting}
                          onClick={handleRetryProvisioning}
                        >
                          <Play className="h-3.5 w-3.5" />
                          Re-run provisioning
                        </Button>
                      ) : null}
                      {normalizeApprovalStatus(reviewTarget.status) === 'PROVISIONED' ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={submitting}
                          onClick={() => void handleDecision('MARK_ACTIVE')}
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Mark Active
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {/* Step checklist */}
                  <div className="space-y-2 rounded-xl border border-border bg-card p-4">
                    <h3 className="text-sm font-semibold text-foreground">Provisioning steps</h3>
                    {(reviewTarget.provisioning_job?.steps ?? []).length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No provisioning job started yet. Click &quot;Approve & provision&quot; from the checklist tab to start automatic provisioning.
                      </p>
                    ) : (
                      <div className="space-y-2 pt-1">
                        {reviewTarget.provisioning_job!.steps.map((step, index) => (
                          <div
                            key={step.key}
                            className="flex items-start justify-between gap-3 rounded-lg border border-border bg-page/40 p-3 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-foreground">
                                {index + 1}. {step.label}
                              </p>
                              <p className="mt-0.5 text-muted-foreground">{step.description}</p>
                              {step.error ? (
                                <p className="mt-1 font-medium text-destructive">{step.error}</p>
                              ) : null}
                            </div>
                            <StatusBadge
                              label={step.status}
                              tone={
                                step.status === 'COMPLETED'
                                  ? 'positive'
                                  : step.status === 'FAILED'
                                    ? 'critical'
                                    : 'neutral'
                              }
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Plan Modules & Onboarding Checklist */}
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-border bg-card p-4 text-xs">
                      <h3 className="text-sm font-semibold text-foreground">Enabled modules</h3>
                      <ul className="mt-2.5 space-y-1.5">
                        {PLAN_MODULE_OPTIONS.map((mod) => {
                          const enabled = (reviewTarget.selected_modules ?? []).includes(mod.key);
                          return (
                            <li key={mod.key} className="flex items-center justify-between">
                              <span className={enabled ? 'text-foreground' : 'text-muted-foreground'}>
                                {mod.label}
                              </span>
                              <span
                                className={cn(
                                  'font-medium',
                                  enabled ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground'
                                )}
                              >
                                {enabled ? 'Enabled' : 'Off'}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-border bg-card p-4 text-xs">
                      <h3 className="text-sm font-semibold text-foreground">
                        Post-approval onboarding checklist
                      </h3>
                      <ul className="mt-2.5 space-y-1.5">
                        {ONBOARDING_CHECKLIST_ITEMS.map((item) => {
                          const done = (
                            reviewTarget.onboarding_checklist_completed ?? []
                          ).includes(item.key);
                          return (
                            <li key={item.key} className="flex items-center gap-2">
                              <CheckCircle2
                                className={cn(
                                  'h-3.5 w-3.5 shrink-0',
                                  done ? 'text-emerald-600' : 'text-muted-foreground/40'
                                )}
                              />
                              <span className={done ? 'text-foreground' : 'text-muted-foreground'}>
                                {item.label}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>
                </TabsContent>

                {/* TAB 3: AUDIT TRAIL & COMMUNICATIONS */}
                <TabsContent value="audit" className="space-y-4">
                  <div className="rounded-xl border border-border bg-card p-4">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <History className="h-4 w-4 text-forest" />
                      Immutable audit trail ({reviewEvents.length})
                    </h3>
                    <div className="mt-3 space-y-2.5">
                      {reviewEvents.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No events logged yet.</p>
                      ) : (
                        reviewEvents.map((evt) => (
                          <div
                            key={evt.id}
                            className="flex flex-col justify-between gap-1 rounded-lg border border-border bg-page/40 p-3 text-xs sm:flex-row sm:items-center"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="font-medium text-foreground">
                                {evt.action}{' '}
                                {evt.fromStatus && evt.toStatus && evt.fromStatus !== evt.toStatus
                                  ? `(${SCHOOL_APPROVAL_STATUS_LABEL[evt.fromStatus]} → ${SCHOOL_APPROVAL_STATUS_LABEL[evt.toStatus]})`
                                  : ''}
                              </p>
                              <p className="text-muted-foreground">{evt.note}</p>
                            </div>
                            <div className="shrink-0 text-right tabular-nums text-muted-foreground">
                              <p className="font-medium text-foreground">{evt.actor}</p>
                              <p>{formatDateTime(evt.at)}</p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-card p-4">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <MessageSquare className="h-4 w-4 text-forest" />
                      Multi-channel communications ({reviewComms.length})
                    </h3>
                    <div className="mt-3 space-y-2.5">
                      {reviewComms.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          No emails, SMS, or WhatsApp notices sent yet.
                        </p>
                      ) : (
                        reviewComms.map((comm) => (
                          <div
                            key={comm.id}
                            className="flex flex-col justify-between gap-1 rounded-lg border border-border bg-page/40 p-3 text-xs sm:flex-row sm:items-center"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="flex items-center gap-1.5 font-medium text-foreground">
                                <Mail className="h-3.5 w-3.5 text-forest" />
                                [{comm.channel}] {comm.template}
                              </p>
                              <p className="text-muted-foreground">{comm.summary}</p>
                            </div>
                            <div className="shrink-0 text-right tabular-nums text-muted-foreground">
                              <p className="font-medium text-foreground">{comm.recipient}</p>
                              <p>{formatDateTime(comm.sentAt)}</p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </TabsContent>
              </Tabs>
            )}
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
