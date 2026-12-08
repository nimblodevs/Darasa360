import { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  LayoutGrid,
  List,
  LogIn,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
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
import { fetchStudents } from '@/lib/api';
import {
  checkInFromPreregistration,
  createVisitorPreregistration,
  deleteVisitorPreregistration,
  updateVisitorPreregistration,
} from '@/lib/visitorsApi';
import type {
  Student,
  VisitorCategory,
  VisitorPreregistration,
  VisitorPreregStatus,
} from '@/types/types';

type ExpectedFilter = 'ALL' | 'TODAY' | 'UPCOMING' | 'CHECKED_IN' | 'CANCELLED';

const PREREG_STATUS_TONE: Record<VisitorPreregStatus, BadgeTone> = {
  SCHEDULED: 'info',
  CHECKED_IN: 'positive',
  CANCELLED: 'neutral',
  NO_SHOW: 'caution',
};

const CATEGORY_LABELS: Record<VisitorCategory, string> = {
  PARENT: 'Parent / Guardian',
  CONTRACTOR: 'Contractor',
  OFFICIAL: 'Ministry / Official',
  PROSPECTIVE: 'Prospective Parent',
  DELIVERY: 'Delivery / Dispatch',
  GUEST: 'General Guest',
};

export default function VisitorsExpectedPage() {
  const workspace = useVisitorsWorkspace();
  const {
    tenantId,
    settings,
    preregistrations,
    branchId,
    branchName,
    scopedBranches,
    canManageVisitors,
    load,
  } = workspace;

  const [students, setStudents] = useState<Student[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<ExpectedFilter>('ALL');
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [submitting, setSubmitting] = useState(false);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [category, setCategory] = useState<VisitorCategory>('PARENT');
  const [company, setCompany] = useState('');
  const [hostName, setHostName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [purpose, setPurpose] = useState('');
  const [expectedDate, setExpectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [expectedTime, setExpectedTime] = useState('09:30');
  const [gateName, setGateName] = useState('Main Gate');
  const [preBranchId, setPreBranchId] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    fetchStudents()
      .then((list) => setStudents(list.filter((s) => s.status === 'ACTIVE')))
      .catch(() => setStudents([]));
  }, []);

  const gates = settings?.gateNames?.length ? settings.gateNames : ['Main Gate'];
  const todayIso = new Date().toISOString().slice(0, 10);

  const filteredPreregs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return preregistrations.filter((p) => {
      if (branchId && p.branch_id && p.branch_id !== branchId) return false;
      if (filter === 'TODAY' && !(p.expectedDate === todayIso && p.status === 'SCHEDULED')) {
        return false;
      }
      if (filter === 'UPCOMING' && !(p.expectedDate >= todayIso && p.status === 'SCHEDULED')) {
        return false;
      }
      if (filter === 'CHECKED_IN' && p.status !== 'CHECKED_IN') return false;
      if (
        filter === 'CANCELLED' &&
        p.status !== 'CANCELLED' &&
        p.status !== 'NO_SHOW'
      ) {
        return false;
      }
      if (q) {
        const hay = [
          p.fullName,
          p.phone,
          p.company || '',
          p.hostName,
          p.purpose,
          p.gateName,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [preregistrations, branchId, filter, todayIso, searchQuery]);

  function openScheduleDialog() {
    setFullName('');
    setPhone('');
    setIdNumber('');
    setCategory('PARENT');
    setCompany('');
    setHostName('');
    setStudentId('');
    setPurpose('');
    setExpectedDate(todayIso);
    setExpectedTime('09:30');
    setGateName(gates[0] || 'Main Gate');
    setPreBranchId(branchId || scopedBranches[0]?.id || '');
    setNotes('');
    setDialogOpen(true);
  }

  async function handleCreatePrereg(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim() || !purpose.trim()) {
      toast.error('Visitor name and purpose are required.');
      return;
    }
    setSubmitting(true);
    try {
      const matchedStudent = students.find((s) => s.id === studentId);
      await createVisitorPreregistration(tenantId, {
        branch_id: preBranchId || null,
        fullName: fullName.trim(),
        phone: phone.trim(),
        idNumber: idNumber.trim() || null,
        category,
        company: company.trim() || null,
        hostStaffId: null,
        hostName: hostName.trim() || 'Reception Desk',
        studentId: matchedStudent ? matchedStudent.id : null,
        studentName: matchedStudent
          ? `${matchedStudent.first_name} ${matchedStudent.last_name}`.trim()
          : null,
        purpose: purpose.trim(),
        expectedDate,
        expectedTime,
        gateName,
        notes: notes.trim() || null,
      });
      toast.success('Expected visit scheduled.');
      setDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not schedule visit.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCheckInNow(prereg: VisitorPreregistration) {
    setSubmitting(true);
    try {
      const res = await checkInFromPreregistration(tenantId, prereg);
      if (res.matchedWatchlist) {
        toast.warning(
          `Checked in with Safeguarding Flag (${res.log.badgeNumber}): ${res.matchedWatchlist.reason}`
        );
      } else {
        toast.success(`${prereg.fullName} checked in · Badge ${res.log.badgeNumber}.`);
      }
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not check in visitor.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelPrereg(prereg: VisitorPreregistration) {
    setSubmitting(true);
    try {
      await updateVisitorPreregistration(tenantId, prereg.id, { status: 'CANCELLED' });
      toast.success(`Cancelled visit for ${prereg.fullName}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel pre-registration.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeletePrereg(prereg: VisitorPreregistration) {
    setSubmitting(true);
    try {
      await deleteVisitorPreregistration(tenantId, prereg.id);
      toast.success('Removed pre-registration.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove pre-registration.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <VisitorsWorkspaceShell
      workspace={workspace}
      title="Expected Visits &amp; Pre-Registrations"
      description="Pre-register invited parents, QASO officials, contractors, and admissions tours for fast gate check-in."
      actions={
        canManageVisitors ? (
          <Button onClick={openScheduleDialog} className="whitespace-nowrap shrink-0">
            <CalendarPlus className="mr-1.5 h-4 w-4" /> Schedule Visit
          </Button>
        ) : null
      }
    >
      <div className="space-y-6">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search expected visitor, host, or gate..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'TODAY', label: 'Today' },
                  { id: 'UPCOMING', label: 'Upcoming' },
                  { id: 'CHECKED_IN', label: 'Checked In' },
                  { id: 'CANCELLED', label: 'Cancelled' },
                ] as { id: ExpectedFilter; label: string }[]
              ).map((tab) => (
                <Button
                  key={tab.id}
                  type="button"
                  size="sm"
                  variant={filter === tab.id ? 'default' : 'outline'}
                  onClick={() => setFilter(tab.id)}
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

        {/* Default List Table */}
        {viewMode === 'list' ? (
          <Card>
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base">
                Scheduled Pre-Registrations ({filteredPreregs.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {filteredPreregs.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  No expected visits match your filter.
                </div>
              ) : (
                <div className="w-full max-w-full overflow-x-auto bg-card">
                  <table className="w-full min-w-max text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Expected Arrival</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Visitor</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Category &amp; Phone</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Host &amp; Purpose</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Gate &amp; Branch</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                        {canManageVisitors ? (
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPreregs.map((p) => (
                        <tr
                          key={p.id}
                          className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                        >
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                            <p className="font-semibold text-foreground">{p.expectedDate}</p>
                            <p className="text-xs text-muted-foreground">{p.expectedTime}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-foreground">{p.fullName}</p>
                            {p.company ? (
                              <p className="text-xs text-muted-foreground">{p.company}</p>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <p className="text-xs font-medium text-foreground">
                              {CATEGORY_LABELS[p.category]}
                            </p>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {p.phone || '—'}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-foreground">
                              {p.hostName}
                              {p.studentName ? ` · Student: ${p.studentName}` : ''}
                            </p>
                            <p className="max-w-xs truncate text-xs text-muted-foreground">
                              {p.purpose}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <p className="text-xs font-medium text-foreground">{p.gateName}</p>
                            <p className="text-xs text-muted-foreground">
                              {branchName(p.branch_id)}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <StatusBadge
                              label={p.status.replace('_', ' ')}
                              tone={PREREG_STATUS_TONE[p.status]}
                            />
                          </td>
                          {canManageVisitors ? (
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                {p.status === 'SCHEDULED' ? (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={submitting}
                                      onClick={() => void handleCheckInNow(p)}
                                      className="whitespace-nowrap"
                                    >
                                      <LogIn className="mr-1.5 h-3.5 w-3.5" /> Check In Now
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      aria-label={`Cancel ${p.fullName}`}
                                      disabled={submitting}
                                      onClick={() => void handleCancelPrereg(p)}
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                ) : null}
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  aria-label={`Delete ${p.fullName}`}
                                  className="text-destructive"
                                  disabled={submitting}
                                  onClick={() => void handleDeletePrereg(p)}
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
            {filteredPreregs.length === 0 ? (
              <Card className="md:col-span-2 xl:col-span-3">
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  No expected visits match your filter.
                </CardContent>
              </Card>
            ) : (
              filteredPreregs.map((p) => (
                <Card key={p.id}>
                  <CardContent className="flex flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">{p.fullName}</h3>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {CATEGORY_LABELS[p.category]}
                          {p.company ? ` · ${p.company}` : ''}
                        </p>
                      </div>
                      <StatusBadge
                        label={p.status.replace('_', ' ')}
                        tone={PREREG_STATUS_TONE[p.status]}
                      />
                    </div>

                    <div className="space-y-1 border-t border-border/60 pt-2.5 text-xs">
                      <p className="font-medium tabular-nums text-foreground">
                        {p.expectedDate} at {p.expectedTime} · {p.gateName}
                      </p>
                      <p className="text-foreground">
                        <span className="text-muted-foreground">Host:</span> {p.hostName}
                      </p>
                      <p className="text-muted-foreground">{p.purpose}</p>
                    </div>

                    {canManageVisitors ? (
                      <div className="flex items-center justify-end gap-1.5 border-t border-border/60 pt-2.5">
                        {p.status === 'SCHEDULED' ? (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={submitting}
                              onClick={() => void handleCheckInNow(p)}
                            >
                              <LogIn className="mr-1.5 h-3.5 w-3.5" /> Check In Now
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={submitting}
                              onClick={() => void handleCancelPrereg(p)}
                            >
                              Cancel
                            </Button>
                          </>
                        ) : null}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          disabled={submitting}
                          onClick={() => void handleDeletePrereg(p)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        )}
      </div>

      {/* Schedule Visit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Schedule Expected Visit</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreatePrereg} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="pre-name">Visitor Full Name</Label>
                <Input
                  id="pre-name"
                  placeholder="e.g. Dr. Beatrice Muthoni"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pre-phone">Phone Number</Label>
                <Input
                  id="pre-phone"
                  placeholder="+2547..."
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pre-id">ID Number (Optional)</Label>
                <Input
                  id="pre-id"
                  placeholder="National ID / Passport"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pre-cat">Category</Label>
                <Select value={category} onValueChange={(v) => setCategory(v as VisitorCategory)}>
                  <SelectTrigger id="pre-cat">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(CATEGORY_LABELS) as VisitorCategory[]).map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pre-company">Organization / Company</Label>
                <Input
                  id="pre-company"
                  placeholder="Optional"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pre-host">Host Staff / Office</Label>
                <Input
                  id="pre-host"
                  placeholder="e.g. Admissions Registrar"
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pre-student">Student (Optional)</Label>
                <Select
                  value={studentId || 'none'}
                  onValueChange={(v) => setStudentId(v === 'none' ? '' : v)}
                >
                  <SelectTrigger id="pre-student">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {students.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.first_name} {s.last_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pre-purpose">Purpose of Visit</Label>
              <Input
                id="pre-purpose"
                placeholder="e.g. Admissions tour, inspection, maintenance"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="pre-date">Expected Date</Label>
                <Input
                  id="pre-date"
                  type="date"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pre-time">Expected Time</Label>
                <Input
                  id="pre-time"
                  type="time"
                  value={expectedTime}
                  onChange={(e) => setExpectedTime(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pre-gate">Gate Checkpoint</Label>
                <Select value={gateName} onValueChange={setGateName}>
                  <SelectTrigger id="pre-gate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {gates.map((g) => (
                      <SelectItem key={g} value={g}>
                        {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {scopedBranches.length > 1 ? (
              <div className="space-y-1.5">
                <Label htmlFor="pre-branch">Branch</Label>
                <Select
                  value={preBranchId || 'none'}
                  onValueChange={(v) => setPreBranchId(v === 'none' ? '' : v)}
                >
                  <SelectTrigger id="pre-branch">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">School-wide</SelectItem>
                    {scopedBranches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="pre-notes">Reception Notes</Label>
              <Input
                id="pre-notes"
                placeholder="Optional arrival instructions"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Scheduling...' : 'Save Expected Visit'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </VisitorsWorkspaceShell>
  );
}
