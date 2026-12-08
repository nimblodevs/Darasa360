import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DoorOpen,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { ExportButton } from '@/components/common/ExportButton';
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
import { Switch } from '@/components/ui/switch';
import { VisitorsWorkspaceShell } from '@/components/visitors/VisitorsWorkspaceShell';
import { useVisitorsWorkspace } from '@/components/visitors/useVisitorsWorkspace';
import { fetchStudents } from '@/lib/api';
import {
  createStudentPassout,
  deleteStudentPassout,
  formatClockTime,
  matchWatchlistEntry,
  updateStudentPassoutStatus,
} from '@/lib/visitorsApi';
import type { PassoutStatus, PassoutType, Student, StudentPassout } from '@/types/types';

const PASSOUT_TYPE_LABELS: Record<PassoutType, string> = {
  EARLY_PICKUP: 'Early Dismissal / Pickup',
  MEDICAL: 'Medical / Clinic Exeat',
  WEEKEND_EXEAT: 'Weekend Exeat (Boarding)',
  OFFICIAL_TRIP: 'Official / Academic Representation',
  OTHER: 'Other Gate Passout',
};

const PASSOUT_STATUS_TONE: Record<PassoutStatus, BadgeTone> = {
  PENDING_PICKUP: 'caution',
  RELEASED: 'info',
  RETURNED: 'positive',
  CANCELLED: 'neutral',
};

const PASSOUT_STATUS_LABELS: Record<PassoutStatus, string> = {
  PENDING_PICKUP: 'Pending Pickup',
  RELEASED: 'Released (Out)',
  RETURNED: 'Returned',
  CANCELLED: 'Cancelled',
};

export default function VisitorsPassoutsPage() {
  const workspace = useVisitorsWorkspace();
  const {
    tenantId,
    settings,
    passouts,
    watchlist,
    branchId,
    scopedBranches,
    canManageVisitors,
    load,
  } = workspace;

  const [students, setStudents] = useState<Student[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PassoutStatus>('ALL');
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [submitting, setSubmitting] = useState(false);

  // Create Passout Dialog State
  const [dialogOpen, setDialogOpen] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [customStudentName, setCustomStudentName] = useState('');
  const [passoutType, setPassoutType] = useState<PassoutType>('EARLY_PICKUP');
  const [reason, setReason] = useState('');
  const [collectorName, setCollectorName] = useState('');
  const [collectorIdNumber, setCollectorIdNumber] = useState('');
  const [collectorPhone, setCollectorPhone] = useState('');
  const [relationship, setRelationship] = useState('Mother');
  const [approvedByName, setApprovedByName] = useState('Deputy Principal');
  const [gateName, setGateName] = useState('Main Gate');
  const [expectedReturnAt, setExpectedReturnAt] = useState('');
  const [releaseImmediately, setReleaseImmediately] = useState(false);
  const [passoutBranchId, setPassoutBranchId] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    fetchStudents()
      .then((list) => setStudents(list.filter((s) => s.status === 'ACTIVE')))
      .catch(() => setStudents([]));
  }, []);

  const gates = settings?.gateNames?.length ? settings.gateNames : ['Main Gate'];

  const branchPassouts = useMemo(() => {
    return passouts.filter((p) => !branchId || !p.branch_id || p.branch_id === branchId);
  }, [passouts, branchId]);

  const stats = useMemo(() => {
    return {
      pendingPickup: branchPassouts.filter((p) => p.status === 'PENDING_PICKUP').length,
      currentlyOut: branchPassouts.filter((p) => p.status === 'RELEASED').length,
      returned: branchPassouts.filter((p) => p.status === 'RETURNED').length,
      total: branchPassouts.length,
    };
  }, [branchPassouts]);

  const filteredPassouts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return branchPassouts.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (q) {
        const hay = [
          p.passoutCode,
          p.studentName,
          p.admissionNumber,
          p.collectorName,
          p.collectorIdNumber,
          p.collectorPhone,
          p.approvedByName,
          p.reason,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [branchPassouts, statusFilter, searchQuery]);

  const collectorWatchlistMatch = useMemo(() => {
    if (!collectorName.trim() && !collectorIdNumber.trim() && !collectorPhone.trim()) return null;
    return matchWatchlistEntry(watchlist, {
      fullName: collectorName,
      idNumber: collectorIdNumber,
      phone: collectorPhone,
    });
  }, [watchlist, collectorName, collectorIdNumber, collectorPhone]);

  function openNewPassoutDialog() {
    setStudentId(students[0]?.id || '');
    setCustomStudentName('');
    setPassoutType('EARLY_PICKUP');
    setReason('');
    setCollectorName('');
    setCollectorIdNumber('');
    setCollectorPhone('');
    setRelationship('Mother');
    setApprovedByName('Deputy Principal');
    setGateName(gates[0] || 'Main Gate');
    setExpectedReturnAt('');
    setReleaseImmediately(false);
    setPassoutBranchId(branchId || scopedBranches[0]?.id || '');
    setNotes('');
    setDialogOpen(true);
  }

  async function handleCreatePassout(e: React.FormEvent) {
    e.preventDefault();
    const matchedStudent = students.find((s) => s.id === studentId);
    const resolvedStudentName = matchedStudent
      ? `${matchedStudent.first_name} ${matchedStudent.last_name}`.trim()
      : customStudentName.trim();

    if (!resolvedStudentName || !collectorName.trim() || !reason.trim()) {
      toast.error('Student, authorized collector, and reason are required.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await createStudentPassout(tenantId, {
        branch_id: passoutBranchId || null,
        studentId: matchedStudent ? matchedStudent.id : null,
        studentName: resolvedStudentName,
        admissionNumber: matchedStudent?.admission_number || '',
        passoutType,
        reason: reason.trim(),
        collectorName: collectorName.trim(),
        collectorIdNumber: collectorIdNumber.trim(),
        collectorPhone: collectorPhone.trim(),
        relationship,
        approvedByName: approvedByName.trim() || 'Deputy Principal',
        gateName,
        expectedReturnAt: expectedReturnAt ? new Date(expectedReturnAt).toISOString() : null,
        releaseImmediately,
        notes: notes.trim() || null,
      });

      if (result.matchedWatchlist) {
        toast.warning(
          `Passout ${result.passout.passoutCode} issued with Safeguarding Alert: ${result.matchedWatchlist.reason}`
        );
      } else {
        toast.success(
          `Gate passout ${result.passout.passoutCode} created for ${result.passout.studentName}.`
        );
      }
      setDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not issue student passout.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusUpdate(passout: StudentPassout, nextStatus: PassoutStatus) {
    setSubmitting(true);
    try {
      await updateStudentPassoutStatus(tenantId, passout.id, nextStatus);
      toast.success(`${passout.passoutCode} marked ${PASSOUT_STATUS_LABELS[nextStatus]}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update passout status.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeletePassout(passout: StudentPassout) {
    setSubmitting(true);
    try {
      await deleteStudentPassout(tenantId, passout.id);
      toast.success(`Deleted passout ${passout.passoutCode}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete passout.');
    } finally {
      setSubmitting(false);
    }
  }

  const exportColumns = [
    { header: 'Passout Code', value: (row: StudentPassout) => row.passoutCode },
    { header: 'Student', value: (row: StudentPassout) => row.studentName },
    { header: 'Admission No.', value: (row: StudentPassout) => row.admissionNumber },
    { header: 'Passout Type', value: (row: StudentPassout) => PASSOUT_TYPE_LABELS[row.passoutType] },
    { header: 'Collector', value: (row: StudentPassout) => row.collectorName },
    { header: 'Collector ID', value: (row: StudentPassout) => row.collectorIdNumber },
    { header: 'Collector Phone', value: (row: StudentPassout) => row.collectorPhone },
    { header: 'Relationship', value: (row: StudentPassout) => row.relationship },
    { header: 'Approved By', value: (row: StudentPassout) => row.approvedByName },
    { header: 'Gate', value: (row: StudentPassout) => row.gateName },
    { header: 'Released At', value: (row: StudentPassout) => formatClockTime(row.releasedAt) },
    { header: 'Returned At', value: (row: StudentPassout) => formatClockTime(row.returnedAt) },
    { header: 'Status', value: (row: StudentPassout) => PASSOUT_STATUS_LABELS[row.status] },
  ];

  return (
    <VisitorsWorkspaceShell
      workspace={workspace}
      title="Student Gate Passouts &amp; Authorized Pickups"
      description="Authorize early dismissals, medical exeats, and boarding pickups with guardian ID verification and gate release tracking."
      actions={
        canManageVisitors ? (
          <Button onClick={openNewPassoutDialog} className="whitespace-nowrap shrink-0">
            <Plus className="mr-1.5 h-4 w-4" /> Issue Passout
          </Button>
        ) : null
      }
    >
      <div className="space-y-6">
        {/* KPI Strip */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Awaiting Gate Release
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {stats.pendingPickup}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">Approved for pickup</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Students Out on Exeat
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {stats.currentlyOut}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">Released &amp; awaiting return</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Returned to Campus
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {stats.returned}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">Signed back in at gate</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Total Passouts
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {stats.total}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">All gate passout records</p>
            </CardContent>
          </Card>
        </div>

        {/* Toolbar */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student, passout code, or collector..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'PENDING_PICKUP', label: 'Pending Pickup' },
                  { id: 'RELEASED', label: 'Released' },
                  { id: 'RETURNED', label: 'Returned' },
                  { id: 'CANCELLED', label: 'Cancelled' },
                ] as { id: 'ALL' | PassoutStatus; label: string }[]
              ).map((tab) => (
                <Button
                  key={tab.id}
                  type="button"
                  size="sm"
                  variant={statusFilter === tab.id ? 'default' : 'outline'}
                  onClick={() => setStatusFilter(tab.id)}
                  className="whitespace-nowrap"
                >
                  {tab.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ExportButton
              filename="student-gate-passouts"
              sheetName="Student Passouts"
              columns={exportColumns}
              rows={filteredPassouts}
            />

            <div className="inline-flex items-center rounded-md border border-border bg-muted/40 p-0.5">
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
        </div>

        {/* Default List Table */}
        {viewMode === 'list' ? (
          <Card>
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base">
                Student Passouts &amp; Exeats ({filteredPassouts.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {filteredPassouts.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  No student passouts match your filters.
                </div>
              ) : (
                <div className="w-full max-w-full overflow-x-auto bg-card">
                  <table className="w-full min-w-max text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Passout &amp; Student</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Type &amp; Reason</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Authorized Collector</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Approval &amp; Gate</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Gate Times</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                        {canManageVisitors ? (
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPassouts.map((p) => (
                        <tr
                          key={p.id}
                          className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-primary">
                                {p.passoutCode}
                              </span>
                              <span className="font-semibold text-foreground">{p.studentName}</span>
                            </div>
                            <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                              {p.admissionNumber || 'Active Learner'}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-xs font-medium text-foreground">
                              {PASSOUT_TYPE_LABELS[p.passoutType]}
                            </p>
                            <p className="max-w-xs truncate text-xs text-muted-foreground">
                              {p.reason}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-foreground">
                              {p.collectorName} ({p.relationship})
                            </p>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              ID: {p.collectorIdNumber || '—'} · {p.collectorPhone || 'No phone'}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <p className="text-xs font-medium text-foreground">{p.approvedByName}</p>
                            <p className="text-xs text-muted-foreground">{p.gateName}</p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums text-xs">
                            <p className="text-foreground">
                              Out: {formatClockTime(p.releasedAt)}
                            </p>
                            <p className="text-muted-foreground">
                              {p.returnedAt
                                ? `In: ${formatClockTime(p.returnedAt)}`
                                : p.expectedReturnAt
                                  ? `Due: ${new Date(p.expectedReturnAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} ${formatClockTime(p.expectedReturnAt)}`
                                  : 'No return required'}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge
                                label={PASSOUT_STATUS_LABELS[p.status]}
                                tone={PASSOUT_STATUS_TONE[p.status]}
                              />
                              {p.watchlistFlagged ? (
                                <StatusBadge label="Flagged" tone="critical" />
                              ) : null}
                            </div>
                          </td>
                          {canManageVisitors ? (
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {p.status === 'PENDING_PICKUP' ? (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={submitting}
                                      onClick={() => void handleStatusUpdate(p, 'RELEASED')}
                                      className="whitespace-nowrap"
                                    >
                                      <DoorOpen className="mr-1.5 h-3.5 w-3.5" /> Release at Gate
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      aria-label={`Cancel ${p.passoutCode}`}
                                      disabled={submitting}
                                      onClick={() => void handleStatusUpdate(p, 'CANCELLED')}
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                ) : null}
                                {p.status === 'RELEASED' ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={submitting}
                                    onClick={() => void handleStatusUpdate(p, 'RETURNED')}
                                    className="whitespace-nowrap"
                                  >
                                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Mark Returned
                                  </Button>
                                ) : null}
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  aria-label={`Delete ${p.passoutCode}`}
                                  className="text-destructive"
                                  disabled={submitting}
                                  onClick={() => void handleDeletePassout(p)}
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
            {filteredPassouts.map((p) => (
              <Card key={p.id}>
                <CardContent className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary">
                          {p.passoutCode}
                        </span>
                        <h3 className="text-sm font-semibold text-foreground">{p.studentName}</h3>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {PASSOUT_TYPE_LABELS[p.passoutType]}
                      </p>
                    </div>
                    <StatusBadge
                      label={PASSOUT_STATUS_LABELS[p.status]}
                      tone={PASSOUT_STATUS_TONE[p.status]}
                    />
                  </div>
                  <div className="space-y-1 border-t border-border/60 pt-2.5 text-xs">
                    <p className="text-foreground">
                      <span className="text-muted-foreground">Collector:</span> {p.collectorName} (
                      {p.relationship})
                    </p>
                    <p className="text-muted-foreground">{p.reason}</p>
                    <p className="text-muted-foreground tabular-nums">
                      Approved by {p.approvedByName} · {p.gateName}
                    </p>
                  </div>
                  {canManageVisitors ? (
                    <div className="flex items-center justify-end gap-1.5 border-t border-border/60 pt-2.5">
                      {p.status === 'PENDING_PICKUP' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={submitting}
                          onClick={() => void handleStatusUpdate(p, 'RELEASED')}
                        >
                          <DoorOpen className="mr-1.5 h-3.5 w-3.5" /> Release at Gate
                        </Button>
                      ) : null}
                      {p.status === 'RELEASED' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={submitting}
                          onClick={() => void handleStatusUpdate(p, 'RETURNED')}
                        >
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Mark Returned
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        disabled={submitting}
                        onClick={() => void handleDeletePassout(p)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Issue Student Gate Passout Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Issue Student Gate Passout</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreatePassout} className="space-y-4">
            {collectorWatchlistMatch ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-error-border bg-error-soft p-3 text-xs text-error"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">
                    Collector Safeguarding Alert: {collectorWatchlistMatch.alertLevel.replace('_', ' ')}
                  </p>
                  <p className="mt-0.5">{collectorWatchlistMatch.reason}</p>
                </div>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pas-student">Student</Label>
                {students.length > 0 ? (
                  <Select value={studentId} onValueChange={setStudentId}>
                    <SelectTrigger id="pas-student">
                      <SelectValue placeholder="Select student" />
                    </SelectTrigger>
                    <SelectContent>
                      {students.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.first_name} {s.last_name} ({s.admission_number})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="pas-student"
                    placeholder="Student full name"
                    value={customStudentName}
                    onChange={(e) => setCustomStudentName(e.target.value)}
                    required
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pas-type">Passout Type</Label>
                <Select
                  value={passoutType}
                  onValueChange={(v) => setPassoutType(v as PassoutType)}
                >
                  <SelectTrigger id="pas-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(PASSOUT_TYPE_LABELS) as PassoutType[]).map((t) => (
                      <SelectItem key={t} value={t}>
                        {PASSOUT_TYPE_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pas-reason">Reason / Authorization Note</Label>
              <Input
                id="pas-reason"
                placeholder="e.g. Dental clinic appointment, family emergency, weekend exeat"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pas-collector">Authorized Collector Name</Label>
                <Input
                  id="pas-collector"
                  placeholder="Full name on National ID"
                  value={collectorName}
                  onChange={(e) => setCollectorName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pas-relationship">Relationship</Label>
                <Select value={relationship} onValueChange={setRelationship}>
                  <SelectTrigger id="pas-relationship">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Mother">Mother</SelectItem>
                    <SelectItem value="Father">Father</SelectItem>
                    <SelectItem value="Legal Guardian">Legal Guardian</SelectItem>
                    <SelectItem value="Authorized Pickup">Authorized Pickup</SelectItem>
                    <SelectItem value="School Escort / Nurse">School Escort / Nurse</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pas-collector-id">Collector ID / Passport</Label>
                <Input
                  id="pas-collector-id"
                  placeholder="e.g. 25678901"
                  value={collectorIdNumber}
                  onChange={(e) => setCollectorIdNumber(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pas-collector-phone">Collector Phone</Label>
                <Input
                  id="pas-collector-phone"
                  placeholder="+2547..."
                  value={collectorPhone}
                  onChange={(e) => setCollectorPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="pas-approver">Approved By</Label>
                <Input
                  id="pas-approver"
                  value={approvedByName}
                  onChange={(e) => setApprovedByName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pas-gate">Exit Gate</Label>
                <Select value={gateName} onValueChange={setGateName}>
                  <SelectTrigger id="pas-gate">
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

              <div className="space-y-1.5">
                <Label htmlFor="pas-return">Expected Return</Label>
                <Input
                  id="pas-return"
                  type="datetime-local"
                  value={expectedReturnAt}
                  onChange={(e) => setExpectedReturnAt(e.target.value)}
                />
              </div>
            </div>

            {scopedBranches.length > 1 ? (
              <div className="space-y-1.5">
                <Label htmlFor="pas-branch">Branch</Label>
                <Select
                  value={passoutBranchId || 'none'}
                  onValueChange={(v) => setPassoutBranchId(v === 'none' ? '' : v)}
                >
                  <SelectTrigger id="pas-branch">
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

            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <Label htmlFor="pas-release-now" className="text-sm font-medium">
                  Release at Gate Immediately
                </Label>
                <p className="text-xs text-muted-foreground">
                  Collector is already present at the gate with verified ID
                </p>
              </div>
              <Switch
                id="pas-release-now"
                checked={releaseImmediately}
                onCheckedChange={setReleaseImmediately}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Issuing...' : 'Issue Gate Passout'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </VisitorsWorkspaceShell>
  );
}
