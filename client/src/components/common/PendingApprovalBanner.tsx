import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  FileUp,
  Lock,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageContainer } from '@/components/common/PageContainer';
import { StatusBadge } from '@/components/common/StatusBadge';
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { formatDateTime } from '@/lib/format';
import {
  getTenantApprovalGate,
  normalizeApprovalStatus,
  RESTRICTED_ACTION_META,
  resubmitSchoolApproval,
  SCHOOL_APPROVAL_STATUS_LABEL,
  SCHOOL_APPROVAL_STATUS_TONE,
} from '@/lib/school-approvals';
import { cn } from '@/lib/utils';
import type { RestrictedOperationalAction, SchoolDocumentType } from '@/types/types';

export const APPROVALS_UPDATED_EVENT = 'darasa360:approvals-updated';

export function emitApprovalsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(APPROVALS_UPDATED_EVENT));
  }
}

export function PendingApprovalGuardNotice({
  action,
  className,
}: {
  action: RestrictedOperationalAction;
  className?: string;
}) {
  const { tenant } = useWorkspace();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const onUpdate = () => setVersion((v) => v + 1);
    window.addEventListener(APPROVALS_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(APPROVALS_UPDATED_EVENT, onUpdate);
  }, []);

  const gate = useMemo(() => {
    void version;
    return getTenantApprovalGate(tenant);
  }, [tenant, version]);

  if (!gate.isPendingApproval) return null;

  const meta = RESTRICTED_ACTION_META[action];
  const statusLabel = gate.status ? SCHOOL_APPROVAL_STATUS_LABEL[gate.status] : 'Pending approval';

  return (
    <div
      role="status"
      className={cn(
        'flex flex-col gap-2 rounded-xl border border-amber-500/35 bg-amber-500/8 p-4 text-sm sm:flex-row sm:items-center sm:justify-between',
        className
      )}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300">
          <Lock className="h-4 w-4" />
        </span>
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-foreground">{meta.title}</p>
            {gate.status ? (
              <StatusBadge
                label={statusLabel}
                tone={SCHOOL_APPROVAL_STATUS_TONE[gate.status]}
              />
            ) : null}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">{meta.reason}</p>
          <p className="text-xs font-medium text-foreground">{meta.allowedInstead}</p>
        </div>
      </div>

      <Button variant="outline" size="sm" asChild className="shrink-0 self-start sm:self-center">
        <Link to="/school-profile">Complete school setup</Link>
      </Button>
    </div>
  );
}

export function PendingApprovalBanner() {
  const { profile } = useAuth();
  const { tenant } = useWorkspace();
  const [version, setVersion] = useState(0);
  const [resubmitOpen, setResubmitOpen] = useState(false);
  const [note, setNote] = useState('');
  const [docType, setDocType] = useState<SchoolDocumentType>('REGISTRANT_AUTHORIZATION');
  const [docFileName, setDocFileName] = useState('');
  const [docFileUrl, setDocFileUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onUpdate = () => setVersion((v) => v + 1);
    window.addEventListener(APPROVALS_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(APPROVALS_UPDATED_EVENT, onUpdate);
  }, []);

  const gate = useMemo(() => {
    void version;
    return getTenantApprovalGate(tenant);
  }, [tenant, version]);

  if (!gate.isPendingApproval || !tenant) {
    return null;
  }

  const approval = gate.approval;
  const effectiveStatus = gate.status ?? 'REGISTERED';
  const normStatus = normalizeApprovalStatus(effectiveStatus);
  const needsInfo = normStatus === 'INFO_REQUESTED' || normStatus === 'RETURNED';
  const reviewerNote = approval?.rejection_reason || approval?.reason;

  const actorName = profile
    ? `${profile.first_name} ${profile.last_name}`.trim() || profile.email
    : approval?.admin_name || 'School Admin';

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    setDocFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDocFileUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResubmitSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!approval) return;
    if (!note.trim()) {
      toast.error('Provide a brief response explaining the updates made.');
      return;
    }

    setSubmitting(true);
    try {
      resubmitSchoolApproval(approval.id, {
        note: note.trim(),
        actor: actorName,
        updatedDocuments: docFileName.trim()
          ? [
              {
                type: docType,
                label:
                  docType === 'REGISTRANT_AUTHORIZATION'
                    ? 'Updated Registrant Authorization Letter'
                    : 'Updated School Registration Certificate',
                fileName: docFileName.trim(),
                fileUrl: docFileUrl,
                mimeType: 'image/png',
              },
            ]
          : undefined,
      });
      emitApprovalsUpdated();
      setVersion((v) => v + 1);
      setResubmitOpen(false);
      setNote('');
      setDocFileName('');
      setDocFileUrl('');
      toast.success('Resubmission sent. Your verification SLA clock has resumed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit clarifications.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div
        role="region"
        aria-label="Pending school approval mode"
        className="border-b border-amber-500/30 bg-amber-500/8 px-3 py-2.5 text-xs text-foreground sm:px-4 md:px-5 print:hidden"
      >
        <PageContainer
          width="wide"
          className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="flex items-start gap-2.5">
            {needsInfo ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
            ) : (
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
            )}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">Pending-approval mode</span>
                <StatusBadge
                  label={SCHOOL_APPROVAL_STATUS_LABEL[effectiveStatus]}
                  tone={SCHOOL_APPROVAL_STATUS_TONE[effectiveStatus]}
                />
                {approval?.info_reply_due_at && needsInfo ? (
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    SLA clock paused · Reply due {formatDateTime(approval.info_reply_due_at)}
                  </span>
                ) : (
                  <span className="text-[11px] text-muted-foreground">
                    Verification target: 1–2 business days
                  </span>
                )}
              </div>

              <p className="leading-relaxed text-muted-foreground">
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Unlocked now:
                </span>{' '}
                School profile, grade levels &amp; classes, academic calendar, staff accounts, and fee
                plan drafts.{' '}
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <Lock className="h-3 w-3 text-amber-700 dark:text-amber-300" />
                  Held until approval:
                </span>{' '}
                Parent SMS/email broadcasts, M-Pesa/Stripe payments, live invoices, student imports,
                and parent logins.
              </p>

              {needsInfo && reviewerNote ? (
                <p className="rounded-md border border-amber-500/30 bg-card/80 px-2.5 py-1.5 text-xs text-foreground">
                  <span className="font-semibold">Reviewer note:</span> {reviewerNote}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pl-6 lg:shrink-0 lg:pl-0">
            <Button variant="outline" size="sm" asChild className="h-7 px-2.5 text-xs">
              <Link to="/school-profile">School setup</Link>
            </Button>
            {needsInfo && approval ? (
              <Button
                type="button"
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setResubmitOpen(true)}
              >
                <Send className="mr-1 h-3 w-3" />
                Resubmit for review
              </Button>
            ) : null}
          </div>
        </PageContainer>
      </div>

      <Dialog open={resubmitOpen} onOpenChange={setResubmitOpen}>
        <DialogContent className="sm:max-w-lg">
          <form onSubmit={handleResubmitSubmit}>
            <DialogHeader>
              <DialogTitle>Resubmit verification packet</DialogTitle>
              <DialogDescription>
                Respond to the onboarding reviewer and optionally attach a replacement certificate or
                authorization letter.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              {reviewerNote ? (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
                  <p className="font-semibold text-foreground">Reviewer request</p>
                  <p className="mt-1 text-muted-foreground">{reviewerNote}</p>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="resubmit-doc-type">Replacement document type (optional)</Label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={docType === 'REGISTRANT_AUTHORIZATION' ? 'default' : 'outline'}
                    onClick={() => setDocType('REGISTRANT_AUTHORIZATION')}
                  >
                    Authorization letter / ID
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={docType === 'SCHOOL_REGISTRATION_CERT' ? 'default' : 'outline'}
                    onClick={() => setDocType('SCHOOL_REGISTRATION_CERT')}
                  >
                    Registration certificate
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="resubmit-doc-file">Upload replacement document</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="resubmit-doc-file"
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(event) => handleFileChange(event.target.files?.[0])}
                  />
                  <FileUp className="h-4 w-4 shrink-0 text-muted-foreground" />
                </div>
                {docFileName ? (
                  <p className="text-xs text-muted-foreground">Attached: {docFileName}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="resubmit-note">Clarification note for reviewer</Label>
                <Textarea
                  id="resubmit-note"
                  rows={3}
                  required
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Describe the updated document or confirm the official contact details."
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setResubmitOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Submitting…' : 'Submit & resume review'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
