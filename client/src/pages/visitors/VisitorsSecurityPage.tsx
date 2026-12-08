import { useMemo, useState } from 'react';
import { LayoutGrid, List, Plus, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { StatusBadge, type BadgeTone } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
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
import { VisitorsWorkspaceShell } from '@/components/visitors/VisitorsWorkspaceShell';
import { useVisitorsWorkspace } from '@/components/visitors/useVisitorsWorkspace';
import {
  createWatchlistEntry,
  deleteWatchlistEntry,
  updateWatchlistEntry,
} from '@/lib/visitorsApi';
import type { VisitorWatchlistEntry, WatchlistAlertLevel } from '@/types/types';

const ALERT_TONE: Record<WatchlistAlertLevel, BadgeTone> = {
  BANNED: 'critical',
  RESTRICTED: 'caution',
  ESCORT_REQUIRED: 'info',
};

const ALERT_LABELS: Record<WatchlistAlertLevel, string> = {
  BANNED: 'Banned (Deny Entry)',
  RESTRICTED: 'Restricted (Principal Clearance)',
  ESCORT_REQUIRED: 'Escort Required',
};

export default function VisitorsSecurityPage() {
  const workspace = useVisitorsWorkspace();
  const { tenantId, watchlist, branchId, canManageVisitors, load } = workspace;

  const [searchQuery, setSearchQuery] = useState('');
  const [alertFilter, setAlertFilter] = useState<'ALL' | WatchlistAlertLevel>('ALL');
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [wlName, setWlName] = useState('');
  const [wlIdNumber, setWlIdNumber] = useState('');
  const [wlPhone, setWlPhone] = useState('');
  const [wlLevel, setWlLevel] = useState<WatchlistAlertLevel>('ESCORT_REQUIRED');
  const [wlReason, setWlReason] = useState('');
  const [wlInstructions, setWlInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filteredWatchlist = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return watchlist.filter((w) => {
      if (branchId && w.branch_id && w.branch_id !== branchId) return false;
      if (alertFilter !== 'ALL' && w.alertLevel !== alertFilter) return false;
      if (q) {
        const hay = [w.fullName, w.idNumber || '', w.phone || '', w.reason, w.instructions || '']
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [watchlist, branchId, alertFilter, searchQuery]);

  async function handleAddWatchlist(e: React.FormEvent) {
    e.preventDefault();
    if (!wlName.trim() || !wlReason.trim()) {
      toast.error('Person name and safeguarding reason are required.');
      return;
    }
    setSubmitting(true);
    try {
      await createWatchlistEntry(tenantId, {
        branch_id: branchId || null,
        fullName: wlName.trim(),
        idNumber: wlIdNumber.trim() || null,
        phone: wlPhone.trim() || null,
        alertLevel: wlLevel,
        reason: wlReason.trim(),
        instructions: wlInstructions.trim() || null,
        isActive: true,
      });
      toast.success('Safeguarding watchlist alert added.');
      setDialogOpen(false);
      setWlName('');
      setWlIdNumber('');
      setWlPhone('');
      setWlReason('');
      setWlInstructions('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add watchlist entry.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleWatchlistActive(entry: VisitorWatchlistEntry) {
    setSubmitting(true);
    try {
      await updateWatchlistEntry(tenantId, entry.id, { isActive: !entry.isActive });
      toast.success(
        entry.isActive
          ? `Paused alert for ${entry.fullName}.`
          : `Activated alert for ${entry.fullName}.`
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update watchlist entry.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteWatchlist(entry: VisitorWatchlistEntry) {
    setSubmitting(true);
    try {
      await deleteWatchlistEntry(tenantId, entry.id);
      toast.success(`Removed ${entry.fullName} from watchlist.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete watchlist entry.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <VisitorsWorkspaceShell
      workspace={workspace}
      title="Safeguarding Watchlist"
      description="Screen restricted individuals across visitor sign-ins and authorized student gate pickups."
      actions={
        canManageVisitors ? (
          <Button onClick={() => setDialogOpen(true)} className="whitespace-nowrap shrink-0">
            <Plus className="mr-1.5 h-4 w-4" /> Add Watchlist Alert
          </Button>
        ) : null
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search watchlist name, ID, or reason..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'BANNED', label: 'Banned' },
                  { id: 'RESTRICTED', label: 'Restricted' },
                  { id: 'ESCORT_REQUIRED', label: 'Escort Required' },
                ] as { id: 'ALL' | WatchlistAlertLevel; label: string }[]
              ).map((tab) => (
                <Button
                  key={tab.id}
                  type="button"
                  size="sm"
                  variant={alertFilter === tab.id ? 'default' : 'outline'}
                  onClick={() => setAlertFilter(tab.id)}
                  className="whitespace-nowrap"
                >
                  {tab.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="inline-flex items-center self-start rounded-md border border-border bg-muted/40 p-0.5 lg:self-auto">
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'list' ? 'default' : 'ghost'}
              className="h-7 px-2.5"
              onClick={() => setViewMode('list')}
              aria-label="List view"
            >
              <List className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'cards' ? 'default' : 'ghost'}
              className="h-7 px-2.5"
              onClick={() => setViewMode('cards')}
              aria-label="Card view"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {viewMode === 'list' ? (
          <Card>
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldAlert className="h-4 w-4 text-primary" />
                Safeguarding Watchlist ({filteredWatchlist.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {filteredWatchlist.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  No safeguarding watchlist alerts match your filter.
                </div>
              ) : (
                <div className="w-full max-w-full overflow-x-auto bg-card">
                  <table className="w-full min-w-max text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Person</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">ID / Phone</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Alert Level</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">
                          Reason &amp; Gate Instructions
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                        {canManageVisitors ? (
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                            Actions
                          </th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredWatchlist.map((w) => (
                        <tr
                          key={w.id}
                          className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-semibold text-foreground">
                            {w.fullName}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                            <p className="font-mono text-xs text-foreground">
                              {w.idNumber || 'No ID'}
                            </p>
                            <p className="text-xs text-muted-foreground">{w.phone || '—'}</p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <StatusBadge
                              label={w.alertLevel.replace('_', ' ')}
                              tone={ALERT_TONE[w.alertLevel]}
                            />
                          </td>
                          <td className="px-4 py-3">
                            <p className="max-w-md text-foreground">{w.reason}</p>
                            {w.instructions ? (
                              <p className="mt-0.5 max-w-md text-xs text-muted-foreground">
                                Action: {w.instructions}
                              </p>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <StatusBadge
                              label={w.isActive ? 'Active' : 'Paused'}
                              tone={w.isActive ? 'positive' : 'neutral'}
                            />
                          </td>
                          {canManageVisitors ? (
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={submitting}
                                  onClick={() => void handleToggleWatchlistActive(w)}
                                >
                                  {w.isActive ? 'Pause' : 'Activate'}
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  aria-label={`Delete ${w.fullName}`}
                                  className="text-destructive"
                                  disabled={submitting}
                                  onClick={() => void handleDeleteWatchlist(w)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredWatchlist.map((w) => (
              <Card key={w.id}>
                <CardContent className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">{w.fullName}</h3>
                      <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                        ID: {w.idNumber || '—'} · {w.phone || 'No phone'}
                      </p>
                    </div>
                    <StatusBadge
                      label={w.alertLevel.replace('_', ' ')}
                      tone={ALERT_TONE[w.alertLevel]}
                    />
                  </div>
                  <div className="space-y-1 border-t border-border/60 pt-2.5 text-xs">
                    <p className="text-foreground">{w.reason}</p>
                    {w.instructions ? (
                      <p className="text-muted-foreground">Action: {w.instructions}</p>
                    ) : null}
                  </div>
                  {canManageVisitors ? (
                    <div className="flex items-center justify-between border-t border-border/60 pt-2.5">
                      <StatusBadge
                        label={w.isActive ? 'Active' : 'Paused'}
                        tone={w.isActive ? 'positive' : 'neutral'}
                      />
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={submitting}
                          onClick={() => void handleToggleWatchlistActive(w)}
                        >
                          {w.isActive ? 'Pause' : 'Activate'}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          disabled={submitting}
                          onClick={() => void handleDeleteWatchlist(w)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Add Watchlist Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Safeguarding Watchlist Alert</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddWatchlist} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="wl-name">Person Full Name</Label>
                <Input
                  id="wl-name"
                  placeholder="Full legal name"
                  value={wlName}
                  onChange={(e) => setWlName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="wl-id">National ID / Passport</Label>
                <Input
                  id="wl-id"
                  placeholder="ID number for automatic match"
                  value={wlIdNumber}
                  onChange={(e) => setWlIdNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="wl-phone">Phone Number</Label>
                <Input
                  id="wl-phone"
                  placeholder="+2547..."
                  value={wlPhone}
                  onChange={(e) => setWlPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wl-level">Alert Severity Level</Label>
              <Select
                value={wlLevel}
                onValueChange={(v) => setWlLevel(v as WatchlistAlertLevel)}
              >
                <SelectTrigger id="wl-level">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(ALERT_LABELS) as WatchlistAlertLevel[]).map((lvl) => (
                    <SelectItem key={lvl} value={lvl}>
                      {ALERT_LABELS[lvl]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wl-reason">Safeguarding Reason</Label>
              <Input
                id="wl-reason"
                placeholder="e.g. Court custody restriction, suspended contractor"
                value={wlReason}
                onChange={(e) => setWlReason(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wl-instructions">Gate Security Instructions</Label>
              <Input
                id="wl-instructions"
                placeholder="e.g. Hold at Main Gate and notify Principal immediately"
                value={wlInstructions}
                onChange={(e) => setWlInstructions(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Adding Alert...' : 'Save Watchlist Alert'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </VisitorsWorkspaceShell>
  );
}
