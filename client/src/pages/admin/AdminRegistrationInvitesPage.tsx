import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  Smartphone,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { usePagination } from '@/hooks/use-pagination';
import { listDemoRequests } from '@/lib/demo-requests';
import { formatDateTime } from '@/lib/format';
import {
  issueRegistrationInvite,
  listRegistrationInvites,
  sendInviteReminder,
} from '@/lib/school-approvals';
import type { RegistrationInvite } from '@/types/types';

export default function AdminRegistrationInvitesPage() {
  const { profile } = useAuth();
  const { isPlatformAdmin } = useWorkspace();

  const defaultReviewerName = useMemo(() => {
    if (!profile) return 'Amara Wanjiku';
    const full = `${profile.first_name} ${profile.last_name}`.trim();
    return full || profile.email;
  }, [profile]);

  const [invites, setInvites] = useState<RegistrationInvite[]>(() => listRegistrationInvites());
  const [demoRequests, setDemoRequests] = useState(() => listDemoRequests());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ACTIVE' | 'REDEEMED' | 'EXPIRED'>('all');
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [selectedDemoIdForInvite, setSelectedDemoIdForInvite] = useState('');

  const reloadInvites = () => {
    setInvites(listRegistrationInvites());
    setDemoRequests(listDemoRequests());
  };

  const invitableDemos = useMemo(
    () => demoRequests.filter((d) => d.status === 'APPROVED' && !d.converted_at),
    [demoRequests]
  );

  const metrics = useMemo(() => {
    let active = 0;
    let redeemed = 0;
    let expired = 0;
    for (const inv of invites) {
      if (inv.usedAt) {
        redeemed++;
      } else if (
        Boolean(inv.expiredAt) ||
        new Date(inv.expiresAt).getTime() < Date.now()
      ) {
        expired++;
      } else {
        active++;
      }
    }
    return { total: invites.length, active, redeemed, expired };
  }, [invites]);

  const filteredInvites = useMemo(() => {
    const term = search.trim().toLowerCase();
    return invites.filter((inv) => {
      const isUsed = Boolean(inv.usedAt);
      const isExp =
        !isUsed &&
        (Boolean(inv.expiredAt) || new Date(inv.expiresAt).getTime() < Date.now());
      const currentStatus = isUsed ? 'REDEEMED' : isExp ? 'EXPIRED' : 'ACTIVE';

      if (statusFilter !== 'all' && currentStatus !== statusFilter) return false;
      if (!term) return true;

      return `${inv.schoolName} ${inv.token} ${inv.recipientName} ${inv.recipientEmail} ${inv.salesOwner}`
        .toLowerCase()
        .includes(term);
    });
  }, [invites, search, statusFilter]);

  const pagination = usePagination(filteredInvites);

  function handleIssueInvite() {
    const targetId = selectedDemoIdForInvite || invitableDemos[0]?.id;
    if (!targetId) {
      toast.error('No approved demo requests available to invite.');
      return;
    }
    try {
      const { invite } = issueRegistrationInvite({
        demoRequestId: targetId,
        actor: defaultReviewerName,
        actorRole: 'PLATFORM_ADMIN',
      });
      reloadInvites();
      setInviteDialogOpen(false);
      toast.success(`Issued single-use invite token (${invite.token}) for ${invite.schoolName}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to issue registration invite.');
    }
  }

  if (!isPlatformAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Platform" title="Registration Invites" />
        <EmptyState
          title="Platform administrator access required"
          description="Only platform administrators can manage registration invite tokens and dispatch reminder sequences."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild className="gap-1.5 text-xs">
          <Link to="/admin/school-approvals">
            <ArrowLeft className="h-4 w-4" />
            Back to School Approvals
          </Link>
        </Button>
      </div>

      <PageHeader
        eyebrow="Platform · Secure Access Tokens"
        title="School Registration Invites"
        description="Issue single-use 30-day registration invitation tokens tied to approved demo pipeline leads, monitor reminder dispatch history, and track link redemption."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                reloadInvites();
                toast.success('Registration invites refreshed.');
              }}
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setSelectedDemoIdForInvite(invitableDemos[0]?.id ?? '');
                setInviteDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Issue new invite
            </Button>
          </div>
        }
      />

      {/* Overview Metric Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <Card className="paper-surface">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                Total Invites
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {metrics.total}
              </p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-muted/50 text-primary">
              <Mail className="h-4 w-4" />
            </span>
          </CardContent>
        </Card>
        <Card className="paper-surface">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                Active & Pending
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {metrics.active}
              </p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-muted/50 text-emerald-600">
              <Clock className="h-4 w-4" />
            </span>
          </CardContent>
        </Card>
        <Card className="paper-surface">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                Redeemed
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {metrics.redeemed}
              </p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-muted/50 text-blue-600">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </CardContent>
        </Card>
        <Card className="paper-surface">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                Expired
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {metrics.expired}
              </p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-muted/50 text-amber-600">
              <Calendar className="h-4 w-4" />
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Main Invites Table Card */}
      <Card className="paper-surface">
        <CardContent className="p-0">
          <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center">
            <div className="relative w-full md:max-w-sm">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search registration invites"
                className="pl-8 pr-2"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search school name, token, email, or sales owner"
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(val) => setStatusFilter(val as 'all' | 'ACTIVE' | 'REDEEMED' | 'EXPIRED')}
            >
              <SelectTrigger aria-label="Filter status" className="h-9 w-full md:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="REDEEMED">Redeemed</SelectItem>
                <SelectItem value="EXPIRED">Expired</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs tabular-nums text-muted-foreground md:ml-auto">
              Showing {filteredInvites.length} of {invites.length} invites
            </p>
          </div>

          {filteredInvites.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No registration invites found"
                description="Try adjusting your search criteria or issue a new invite from an approved demo request."
              />
            </div>
          ) : (
            <>
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="px-4 py-3 font-medium">School & Secure Token</th>
                      <th className="px-4 py-3 font-medium">Recipient Contact</th>
                      <th className="px-4 py-3 font-medium">Expiry & Reminder Timeline</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagination.pageItems.map((invite) => {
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
                          <td className="px-4 py-3.5 align-top">
                            <p className="font-semibold text-foreground">{invite.schoolName}</p>
                            <div className="mt-1 flex items-center gap-1.5">
                              <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs font-medium text-foreground">
                                {invite.token}
                              </span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                title="Copy invite link"
                                onClick={() => {
                                  const link = `${window.location.origin}/register?token=${invite.token}`;
                                  void navigator.clipboard?.writeText(link);
                                  toast.success(`Copied invite link (${invite.token}).`);
                                }}
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-top text-xs">
                            <p className="font-medium text-foreground">{invite.recipientName}</p>
                            <p className="text-muted-foreground">{invite.recipientEmail}</p>
                            <p className="mt-0.5 text-muted-foreground">
                              Owner: {invite.salesOwner}
                            </p>
                          </td>

                          <td className="px-4 py-3.5 align-top text-xs tabular-nums text-muted-foreground">
                            <p className="font-medium text-foreground">
                              Expires: {formatDateTime(invite.expiresAt)}
                            </p>
                            <p className="mt-0.5">
                              Reminders: {invite.remindersSent.length > 0 ? invite.remindersSent.map(r => `Day ${r.dayMilestone} (${r.channel})`).join(', ') : 'None dispatched'}
                            </p>
                            {invite.usedAt ? (
                              <p className="mt-0.5 text-emerald-600 dark:text-emerald-400">
                                Redeemed at: {formatDateTime(invite.usedAt)}
                              </p>
                            ) : null}
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <StatusBadge
                              label={isUsed ? 'Redeemed' : isExpired ? 'Expired' : 'Active'}
                              tone={isUsed ? 'positive' : isExpired ? 'neutral' : 'info'}
                            />
                          </td>

                          <td className="px-4 py-3.5 text-right align-top">
                            <div className="flex items-center justify-end gap-1.5">
                              {!isUsed && !isExpired ? (
                                <>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 gap-1 text-xs"
                                    onClick={() => {
                                      sendInviteReminder(invite.id, 3, 'EMAIL', defaultReviewerName);
                                      reloadInvites();
                                      toast.success(`Sent Day 3 reminder to ${invite.recipientEmail}.`);
                                    }}
                                  >
                                    <Mail className="h-3 w-3" />
                                    Day 3 email
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 gap-1 text-xs"
                                    onClick={() => {
                                      sendInviteReminder(invite.id, 7, 'WHATSAPP', defaultReviewerName);
                                      reloadInvites();
                                      toast.success(`Sent Day 7 WhatsApp reminder for ${invite.schoolName}.`);
                                    }}
                                  >
                                    <Smartphone className="h-3 w-3" />
                                    Day 7 WA
                                  </Button>
                                  <Button type="button" size="sm" variant="ghost" className="h-8 gap-1 text-xs" asChild>
                                    <Link to={`/register?token=${encodeURIComponent(invite.token)}`}>
                                      <ExternalLink className="h-3 w-3" />
                                      /register
                                    </Link>
                                  </Button>
                                </>
                              ) : (
                                <Button type="button" variant="ghost" size="sm" className="h-8 text-xs text-muted-foreground" disabled>
                                  {isUsed ? 'Completed' : 'Expired'}
                                </Button>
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
                itemLabel="invites"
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
              Select an approved demo request lead to generate a secure 30-day expiring registration token.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {invitableDemos.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No unconverted approved demo requests available. Approve a demo request first.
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
    </div>
  );
}
