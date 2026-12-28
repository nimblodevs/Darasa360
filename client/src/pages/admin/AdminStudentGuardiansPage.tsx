import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, ShieldAlert, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge, STUDENT_STATUS_TONE } from '@/components/common/StatusBadge';
import { GuardianCard } from '@/components/parents/GuardianCard';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { WalletAccessDenied } from '@/components/wallets/WalletAccessDenied';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  fetchGuardiansForStudent,
  revokeGuardianLinkAccess,
  transferPrimaryGuardianRole,
  unlinkGuardianLink,
  updateGuardianLinkFlags,
} from '@/lib/api';
import { STUDENT_STATUS_LABEL } from '@/lib/format';
import { getParErrorMessage, PAR_ERROR_COPY } from '@/lib/par-errors';
import { parKeys } from '@/lib/par-keys';
import { hasParPermission } from '@/lib/par-permissions';
import type {
  GuardianVisibilityFlags,
  PrimaryGuardianRole,
  StudentGuardianLink,
} from '@/types/types';

export default function AdminStudentGuardiansPage() {
  const { studentId = '' } = useParams<{ studentId: string }>();
  const queryClient = useQueryClient();
  const { guardian, isPlatformAdmin, isAdmin, can, canPar, tenant } = useWorkspace();

  const checkPar = (perm: Parameters<typeof hasParPermission>[1]) =>
    canPar
      ? canPar(perm)
      : hasParPermission(
          { isPlatformAdmin, isAdmin, can, hasOwnProfile: Boolean(guardian) },
          perm
        );

  const canReadAll = checkPar('PAR_READ_ALL');
  const canLink = checkPar('PAR_LINK');
  const canEditFlags = checkPar('PAR_UPDATE_FLAGS');
  const canTransferPrimary = checkPar('PAR_TRANSFER_PRIMARY');
  const canRevoke = checkPar('PAR_REVOKE');
  const canHardUnlink = checkPar('PAR_HARD_UNLINK');
  const missingTenantContext = isPlatformAdmin && !tenant;

  const [transferTarget, setTransferTarget] = useState<{
    guardianId: string;
    guardianName: string;
    role: PrimaryGuardianRole;
  } | null>(null);

  const [revokeTarget, setRevokeTarget] = useState<StudentGuardianLink | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeConfirmName, setRevokeConfirmName] = useState('');
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const [unlinkTarget, setUnlinkTarget] = useState<StudentGuardianLink | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: parKeys.studentGuardians(studentId),
    queryFn: () => fetchGuardiansForStudent(studentId),
    enabled: canReadAll && !missingTenantContext && Boolean(studentId),
  });

  const invalidateGuardianCaches = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: parKeys.studentGuardians(studentId) }),
      queryClient.invalidateQueries({ queryKey: parKeys.myChildren() }),
      queryClient.invalidateQueries({ queryKey: parKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['wallet'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'wallets'] }),
    ]);
  };

  const flagsMutation = useMutation({
    mutationFn: ({ guardianId, flags }: { guardianId: string; flags: GuardianVisibilityFlags }) =>
      updateGuardianLinkFlags({ studentId, parentId: guardianId, flags }),
    onSuccess: async () => {
      await invalidateGuardianCaches();
      toast.success('Guardian permissions updated.');
    },
    onError: (err) => {
      toast.error(getParErrorMessage(err));
    },
  });

  const transferMutation = useMutation({
    mutationFn: ({ guardianId, role }: { guardianId: string; role: PrimaryGuardianRole }) =>
      transferPrimaryGuardianRole({ studentId, role, toParentId: guardianId }),
    onSuccess: async () => {
      await invalidateGuardianCaches();
      setTransferTarget(null);
      toast.success('Primary guardian role transferred.');
    },
    onError: (err) => {
      toast.error(getParErrorMessage(err));
    },
  });

  const revokeMutation = useMutation({
    mutationFn: ({ guardianId, reason }: { guardianId: string; reason: string }) =>
      revokeGuardianLinkAccess({ studentId, parentId: guardianId, reason }),
    onSuccess: async () => {
      await invalidateGuardianCaches();
      setRevokeTarget(null);
      setRevokeReason('');
      setRevokeConfirmName('');
      setRevokeError(null);
      toast.success('Guardian access revoked.');
    },
    onError: (err) => {
      setRevokeError(getParErrorMessage(err));
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: (guardianId: string) => unlinkGuardianLink({ studentId, parentId: guardianId }),
    onSuccess: async () => {
      await invalidateGuardianCaches();
      setUnlinkTarget(null);
      toast.success('Guardian link removed.');
    },
    onError: (err) => {
      toast.error(getParErrorMessage(err));
    },
  });

  if (!canReadAll) {
    return (
      <WalletAccessDenied
        message="You do not have permission to view or manage student guardians."
        fallbackTo="/"
        fallbackLabel="Back to dashboard"
      />
    );
  }

  if (missingTenantContext) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Students · Guardians"
          title="Student guardians"
          description="Select a school to manage parent and guardian links."
        />
        <EmptyState
          title="No school selected"
          description="Choose a school from the school switcher above or open School Directory to manage student guardians."
          action={
            <Button asChild size="sm">
              <Link to="/schools">Open School Directory</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <LoadingBlock label="Loading student guardians" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="space-y-6">
        <Link
          to={`/students/${studentId}`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to student
        </Link>
        <Card className="rounded-2xl border-border/80 bg-card">
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm text-destructive">
              {isError ? getParErrorMessage(error) : 'Unable to load student guardians.'}
            </p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { student, links, has_primary_fee_payer, has_primary_communication } = data;
  const studentFullName = `${student.first_name} ${student.last_name}`.trim();
  const activeLinks = links.filter((link) => !link.access_revoked_at);
  const revokedLinks = links.filter((link) => Boolean(link.access_revoked_at));
  const anyBusy =
    flagsMutation.isPending ||
    transferMutation.isPending ||
    revokeMutation.isPending ||
    unlinkMutation.isPending;

  const expectedRevokeName = revokeTarget
    ? `${revokeTarget.guardian.first_name} ${revokeTarget.guardian.last_name}`.trim()
    : '';
  const revokeNameMatches =
    expectedRevokeName.length > 0 &&
    revokeConfirmName.trim().toLowerCase() === expectedRevokeName.toLowerCase();

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          to={`/students/${studentId}`}
          className="inline-flex items-center gap-1 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {studentFullName}
        </Link>
        <PageHeader
          eyebrow={`Admission ${student.admission_number}`}
          title={`Guardians · ${studentFullName}`}
          description="Manage primary roles, portal visibility flags, and revoked access records for this student."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                label={STUDENT_STATUS_LABEL[student.status]}
                tone={STUDENT_STATUS_TONE[student.status]}
              />
              {canLink ? (
                <Button asChild size="sm">
                  <Link to={`/admin/students/${studentId}/guardians/link`}>
                    <UserPlus className="h-4 w-4" />
                    Link a guardian
                  </Link>
                </Button>
              ) : null}
            </div>
          }
        />
      </div>

      {!has_primary_fee_payer ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Primary fee payer missing</AlertTitle>
          <AlertDescription>{PAR_ERROR_COPY.PAR_NO_PRIMARY_FEE_PAYER}</AlertDescription>
        </Alert>
      ) : null}

      {!has_primary_communication ? (
        <Alert>
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Primary contact missing</AlertTitle>
          <AlertDescription>{PAR_ERROR_COPY.PAR_NO_PRIMARY_COMMUNICATION}</AlertDescription>
        </Alert>
      ) : null}

      {links.length === 0 ? (
        <EmptyState
          title="No guardians linked yet"
          description="Link a parent, sponsor, or legal guardian to designate a fee payer and portal permissions."
          action={
            canLink ? (
              <Button asChild size="sm">
                <Link to={`/admin/students/${studentId}/guardians/link`}>
                  <UserPlus className="h-4 w-4" />
                  Link a guardian
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {activeLinks.length > 0 ? (
            <div className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Active guardians ({activeLinks.length})
              </h2>
              <div className="space-y-4">
                {activeLinks.map((link) => (
                  <GuardianCard
                    key={link.id}
                    link={link}
                    canEditFlags={canEditFlags}
                    canTransferPrimary={canTransferPrimary}
                    canRevoke={canRevoke}
                    canHardUnlink={canHardUnlink}
                    busy={anyBusy}
                    onUpdateFlags={async (guardianId, flags) => {
                      await flagsMutation.mutateAsync({ guardianId, flags });
                    }}
                    onTransferPrimary={(guardianId, role) =>
                      setTransferTarget({
                        guardianId,
                        guardianName: `${link.guardian.first_name} ${link.guardian.last_name}`.trim(),
                        role,
                      })
                    }
                    onRevoke={(item) => {
                      setRevokeTarget(item);
                      setRevokeReason('');
                      setRevokeConfirmName('');
                      setRevokeError(null);
                    }}
                    onHardUnlink={(item) => setUnlinkTarget(item)}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {revokedLinks.length > 0 ? (
            <div className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Revoked history ({revokedLinks.length})
              </h2>
              <div className="space-y-4">
                {revokedLinks.map((link) => (
                  <GuardianCard
                    key={link.id}
                    link={link}
                    canEditFlags={false}
                    canTransferPrimary={false}
                    canRevoke={false}
                    canHardUnlink={canHardUnlink}
                    busy={anyBusy}
                    onUpdateFlags={() => undefined}
                    onTransferPrimary={() => undefined}
                    onRevoke={() => undefined}
                    onHardUnlink={(item) => setUnlinkTarget(item)}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Transfer primary role confirmation */}
      <Dialog
        open={Boolean(transferTarget)}
        onOpenChange={(open) => {
          if (!open) setTransferTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Transfer{' '}
              {transferTarget?.role === 'FEE_PAYER' ? 'primary fee payer' : 'primary contact'} role
            </DialogTitle>
            <DialogDescription>
              Assign the{' '}
              {transferTarget?.role === 'FEE_PAYER' ? 'primary fee payer' : 'primary communication'}{' '}
              designation for {studentFullName} to{' '}
              <span className="font-medium text-foreground">{transferTarget?.guardianName}</span>.
              The previous holder will remain linked as a standard guardian.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={transferMutation.isPending}
              onClick={() => setTransferTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={transferMutation.isPending}
              onClick={() => {
                if (!transferTarget) return;
                transferMutation.mutate({
                  guardianId: transferTarget.guardianId,
                  role: transferTarget.role,
                });
              }}
            >
              {transferMutation.isPending ? 'Transferring…' : 'Confirm transfer'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke access confirmation modal */}
      <Dialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRevokeTarget(null);
            setRevokeReason('');
            setRevokeConfirmName('');
            setRevokeError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Revoke guardian access</DialogTitle>
            <DialogDescription>
              Revoking access hides {studentFullName} from{' '}
              <span className="font-medium text-foreground">{expectedRevokeName}</span>&apos;s
              portal, turns off all visibility permissions, and preserves this link as an immutable
              audit record.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!revokeTarget) return;
              setRevokeError(null);
              revokeMutation.mutate({
                guardianId: revokeTarget.guardian_id,
                reason: revokeReason,
              });
            }}
            className="space-y-4"
          >
            {revokeError ? (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{revokeError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="revoke-reason">Revocation reason</Label>
              <Textarea
                id="revoke-reason"
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="e.g. Court custody update / parental request"
                rows={3}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="revoke-confirm-name">
                Type <span className="font-semibold">{expectedRevokeName}</span> to confirm
              </Label>
              <Input
                id="revoke-confirm-name"
                value={revokeConfirmName}
                onChange={(e) => setRevokeConfirmName(e.target.value)}
                placeholder={expectedRevokeName}
                autoComplete="off"
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={revokeMutation.isPending}
                onClick={() => setRevokeTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={
                  revokeMutation.isPending ||
                  revokeReason.trim().length === 0 ||
                  !revokeNameMatches
                }
              >
                {revokeMutation.isPending ? 'Revoking…' : 'Confirm revoke'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Platform admin hard unlink confirmation */}
      <Dialog
        open={Boolean(unlinkTarget)}
        onOpenChange={(open) => {
          if (!open) setUnlinkTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hard unlink guardian</DialogTitle>
            <DialogDescription>
              Permanently deletes the link between{' '}
              <span className="font-medium text-foreground">
                {unlinkTarget
                  ? `${unlinkTarget.guardian.first_name} ${unlinkTarget.guardian.last_name}`
                  : ''}
              </span>{' '}
              and {studentFullName}. Links with academic or financial history are blocked; revoke
              access instead.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={unlinkMutation.isPending}
              onClick={() => setUnlinkTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={unlinkMutation.isPending}
              onClick={() => {
                if (!unlinkTarget) return;
                unlinkMutation.mutate(unlinkTarget.guardian_id);
              }}
            >
              {unlinkMutation.isPending ? 'Removing…' : 'Hard unlink'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
