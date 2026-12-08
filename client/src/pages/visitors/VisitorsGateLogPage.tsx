import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Car,
  LayoutGrid,
  List,
  LogIn,
  LogOut,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { ExportButton } from '@/components/common/ExportButton';
import { StatusBadge, type BadgeTone } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { VisitorsWorkspaceShell } from '@/components/visitors/VisitorsWorkspaceShell';
import { useVisitorsWorkspace } from '@/components/visitors/useVisitorsWorkspace';
import { fetchStudents } from '@/lib/api';
import {
  createVisitorSignIn,
  deleteVisitorLog,
  formatClockTime,
  formatVisitDuration,
  isVisitorOverstaying,
  matchWatchlistEntry,
  signOutVisitor,
} from '@/lib/visitorsApi';
import type { Student, VisitorCategory, VisitorLog, VisitorLogStatus } from '@/types/types';

type StatusFilter = 'ALL' | 'CHECKED_IN' | 'OVERSTAYING' | 'FLAGGED' | 'CHECKED_OUT';

const CATEGORY_LABELS: Record<VisitorCategory, string> = {
  PARENT: 'Parent / Guardian',
  CONTRACTOR: 'Contractor',
  OFFICIAL: 'Ministry / Official',
  PROSPECTIVE: 'Prospective Parent',
  DELIVERY: 'Delivery / Dispatch',
  GUEST: 'General Guest',
};

const LOG_STATUS_TONE: Record<VisitorLogStatus, BadgeTone> = {
  CHECKED_IN: 'info',
  CHECKED_OUT: 'positive',
  FLAGGED: 'critical',
};

export default function VisitorsGateLogPage() {
  const workspace = useVisitorsWorkspace();
  const {
    tenantId,
    settings,
    logs,
    preregistrations,
    watchlist,
    branchId,
    scopedBranches,
    canManageVisitors,
    load,
  } = workspace;

  const [students, setStudents] = useState<Student[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | VisitorCategory>('ALL');
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [submitting, setSubmitting] = useState(false);

  // Sign-in Sheet State
  const [sheetOpen, setSheetOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState<VisitorCategory>('PARENT');
  const [company, setCompany] = useState('');
  const [hostName, setHostName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [relationship, setRelationship] = useState('Parent / Guardian');
  const [tradeArea, setTradeArea] = useState('');
  const [workArea, setWorkArea] = useState('');
  const [officialRef, setOfficialRef] = useState('');
  const [prospectiveGrade, setProspectiveGrade] = useState('');
  const [partySize, setPartySize] = useState('1');
  const [waybillNumber, setWaybillNumber] = useState('');
  const [packageSummary, setPackageSummary] = useState('');
  const [purpose, setPurpose] = useState('');
  const [gateName, setGateName] = useState('Main Gate');
  const [vehicleReg, setVehicleReg] = useState('');
  const [expectedDuration, setExpectedDuration] = useState(45);
  const [signInBranchId, setSignInBranchId] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    fetchStudents()
      .then((list) => setStudents(list.filter((s) => s.status === 'ACTIVE')))
      .catch(() => setStudents([]));
  }, []);

  const overstayMinutes = settings?.overstayThresholdMinutes ?? 120;
  const gates = settings?.gateNames?.length ? settings.gateNames : ['Main Gate'];
  const todayIso = new Date().toISOString().slice(0, 10);

  const branchLogs = useMemo(() => {
    return logs.filter((l) => !branchId || !l.branch_id || l.branch_id === branchId);
  }, [logs, branchId]);

  const branchExpectedToday = useMemo(() => {
    return preregistrations.filter(
      (p) =>
        p.status === 'SCHEDULED' &&
        p.expectedDate === todayIso &&
        (!branchId || !p.branch_id || p.branch_id === branchId)
    );
  }, [preregistrations, branchId, todayIso]);

  const stats = useMemo(() => {
    const active = branchLogs.filter(
      (l) => l.status === 'CHECKED_IN' || l.status === 'FLAGGED'
    );
    const today = branchLogs.filter((l) => l.checkInAt.slice(0, 10) === todayIso);
    const overstay = active.filter((l) => isVisitorOverstaying(l, overstayMinutes));
    return {
      signedInNow: active.length,
      visitsToday: today.length,
      overstaying: overstay.length,
      expectedToday: branchExpectedToday.length,
    };
  }, [branchLogs, branchExpectedToday, overstayMinutes, todayIso]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return branchLogs.filter((l) => {
      const overstay = isVisitorOverstaying(l, overstayMinutes);
      if (statusFilter === 'OVERSTAYING' && !overstay) return false;
      if (
        statusFilter !== 'ALL' &&
        statusFilter !== 'OVERSTAYING' &&
        l.status !== statusFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'ALL' && l.category !== categoryFilter) return false;
      if (q) {
        const haystack = [
          l.fullName,
          l.badgeNumber,
          l.idNumber,
          l.phone,
          l.hostName,
          l.company || '',
          l.studentName || '',
          l.vehicleReg || '',
          l.purpose,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [branchLogs, statusFilter, categoryFilter, searchQuery, overstayMinutes]);

  const liveWatchlistMatch = useMemo(() => {
    if (!fullName.trim() && !idNumber.trim() && !phone.trim()) return null;
    return matchWatchlistEntry(watchlist, { fullName, idNumber, phone });
  }, [watchlist, fullName, idNumber, phone]);

  function handleCategoryChange(nextCategory: VisitorCategory) {
    setCategory(nextCategory);
    setCompany('');
    setStudentId('');
    setRelationship('Parent / Guardian');
    setTradeArea('');
    setWorkArea('');
    setOfficialRef('');
    setProspectiveGrade('');
    setPartySize('1');
    setWaybillNumber('');
    setPackageSummary('');

    if (nextCategory === 'PARENT') setExpectedDuration(45);
    else if (nextCategory === 'CONTRACTOR') setExpectedDuration(120);
    else if (nextCategory === 'OFFICIAL') setExpectedDuration(90);
    else if (nextCategory === 'PROSPECTIVE') setExpectedDuration(60);
    else if (nextCategory === 'DELIVERY') setExpectedDuration(30);
    else setExpectedDuration(60);
  }

  function openSignInSheet() {
    setFullName('');
    setIdNumber('');
    setPhone('');
    handleCategoryChange('PARENT');
    setHostName('');
    setPurpose('');
    setGateName(gates[0] || 'Main Gate');
    setVehicleReg('');
    setSignInBranchId(branchId || scopedBranches[0]?.id || '');
    setNotes('');
    setSheetOpen(true);
  }

  function buildCategoryDetails(): Record<string, string> | null {
    const details: Record<string, string> = {};
    if (category === 'PARENT' && relationship.trim()) {
      details.Relationship = relationship.trim();
    } else if (category === 'CONTRACTOR') {
      if (tradeArea.trim()) details.Trade = tradeArea.trim();
      if (workArea.trim()) details['Work Area'] = workArea.trim();
    } else if (category === 'OFFICIAL') {
      if (officialRef.trim()) details['Ref No.'] = officialRef.trim();
    } else if (category === 'PROSPECTIVE') {
      if (prospectiveGrade.trim()) details['Target Grade'] = prospectiveGrade.trim();
      if (partySize.trim()) details.Guests = partySize.trim();
    } else if (category === 'DELIVERY') {
      if (waybillNumber.trim()) details.Waybill = waybillNumber.trim();
      if (packageSummary.trim()) details.Items = packageSummary.trim();
    }
    return Object.keys(details).length > 0 ? details : null;
  }

  function formatCategoryDetailsSummary(log: VisitorLog): string | null {
    if (!log.categoryDetails) return null;
    const entries = Object.entries(log.categoryDetails).filter(([, val]) => Boolean(val));
    if (entries.length === 0) return null;
    return entries.map(([key, val]) => `${key}: ${val}`).join(' · ');
  }

  async function handleSignInSubmit(e: React.FormEvent) {
    e.preventDefault();
    const resolvedPurpose =
      purpose.trim() ||
      (category === 'DELIVERY' && packageSummary.trim()
        ? `Delivery: ${packageSummary.trim()}`
        : '');

    if (!fullName.trim() || !resolvedPurpose) {
      toast.error('Visitor full name and purpose are required.');
      return;
    }
    setSubmitting(true);
    try {
      const matchedStudent = category === 'PARENT' ? students.find((s) => s.id === studentId) : undefined;
      const result = await createVisitorSignIn(tenantId, {
        branch_id: signInBranchId || null,
        fullName: fullName.trim(),
        idNumber: idNumber.trim(),
        phone: phone.trim(),
        category,
        company: category === 'PARENT' || category === 'PROSPECTIVE' ? null : company.trim() || null,
        hostName: hostName.trim() || 'Reception Desk',
        studentId: matchedStudent ? matchedStudent.id : null,
        studentName: matchedStudent
          ? `${matchedStudent.first_name} ${matchedStudent.last_name}`.trim()
          : null,
        purpose: resolvedPurpose,
        gateName,
        vehicleReg: vehicleReg.trim() || null,
        expectedDurationMinutes: Number(expectedDuration) || 60,
        categoryDetails: buildCategoryDetails(),
        notes: notes.trim() || null,
      });

      if (result.matchedWatchlist) {
        toast.warning(
          `Signed in with Safeguarding Flag (${result.log.badgeNumber}): ${result.matchedWatchlist.instructions || result.matchedWatchlist.reason}`
        );
      } else {
        toast.success(`Visitor signed in · Badge ${result.log.badgeNumber} issued.`);
      }
      setSheetOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not sign in visitor.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut(log: VisitorLog) {
    setSubmitting(true);
    try {
      await signOutVisitor(tenantId, log.id);
      toast.success(`${log.fullName} signed out (${log.badgeNumber}).`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not sign out visitor.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteLog(log: VisitorLog) {
    setSubmitting(true);
    try {
      await deleteVisitorLog(tenantId, log.id);
      toast.success(`Deleted gate record ${log.badgeNumber}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete gate record.');
    } finally {
      setSubmitting(false);
    }
  }

  const exportColumns = [
    { header: 'Badge', value: (row: VisitorLog) => row.badgeNumber },
    { header: 'Visitor Name', value: (row: VisitorLog) => row.fullName },
    { header: 'Category', value: (row: VisitorLog) => CATEGORY_LABELS[row.category] },
    { header: 'ID Number', value: (row: VisitorLog) => row.idNumber },
    { header: 'Phone', value: (row: VisitorLog) => row.phone },
    { header: 'Company / Agency', value: (row: VisitorLog) => row.company || '' },
    { header: 'Category Details', value: (row: VisitorLog) => formatCategoryDetailsSummary(row) || '' },
    { header: 'Host / Office', value: (row: VisitorLog) => row.hostName },
    { header: 'Student', value: (row: VisitorLog) => row.studentName || '' },
    { header: 'Purpose', value: (row: VisitorLog) => row.purpose },
    { header: 'Gate', value: (row: VisitorLog) => row.gateName },
    { header: 'Vehicle Reg', value: (row: VisitorLog) => row.vehicleReg || '' },
    { header: 'Check In', value: (row: VisitorLog) => formatClockTime(row.checkInAt) },
    { header: 'Check Out', value: (row: VisitorLog) => formatClockTime(row.checkOutAt) },
    { header: 'Status', value: (row: VisitorLog) => row.status },
  ];

  return (
    <VisitorsWorkspaceShell
      workspace={workspace}
      title="Visitor Gate Log"
      description="Issue visitor badges, verify identification, link visits to hosts or students, and track campus sign-outs."
      actions={
        canManageVisitors ? (
          <Button onClick={openSignInSheet} className="whitespace-nowrap shrink-0">
            <LogIn className="mr-1.5 h-4 w-4" /> Sign In Visitor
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
                Signed In Now
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {stats.signedInNow}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">Active badges on campus</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Visits Today
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {stats.visitsToday}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">Total gate sign-ins today</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Overstaying
              </p>
              <p
                className={`mt-1 text-2xl font-semibold tabular-nums ${
                  stats.overstaying > 0 ? 'text-warning' : 'text-foreground'
                }`}
              >
                {stats.overstaying}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Exceeding {overstayMinutes}m / expected window
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Expected Today
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {stats.expectedToday}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">Scheduled arrivals awaiting gate</p>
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
                placeholder="Search visitor, badge, ID, host, or plate..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'CHECKED_IN', label: 'Signed In' },
                  { id: 'OVERSTAYING', label: 'Overstaying' },
                  { id: 'FLAGGED', label: 'Flagged' },
                  { id: 'CHECKED_OUT', label: 'Signed Out' },
                ] as { id: StatusFilter; label: string }[]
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
            <Select
              value={categoryFilter}
              onValueChange={(v) => setCategoryFilter(v as 'ALL' | VisitorCategory)}
            >
              <SelectTrigger className="w-44" aria-label="Filter by visitor category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Categories</SelectItem>
                {(Object.keys(CATEGORY_LABELS) as VisitorCategory[]).map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <ExportButton
              filename="visitor-gate-log"
              sheetName="Visitor Gate Log"
              columns={exportColumns}
              rows={filteredLogs}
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

        {/* List View (Default) */}
        {viewMode === 'list' ? (
          <Card>
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base">
                Campus Gate Register ({filteredLogs.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {filteredLogs.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  No visitor records match the current filters.
                </div>
              ) : (
                <div className="w-full max-w-full overflow-x-auto bg-card">
                  <table className="w-full min-w-max text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Badge &amp; Visitor</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Category &amp; ID</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Host &amp; Purpose</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Gate &amp; Vehicle</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Check-In / Duration</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                        {canManageVisitors ? (
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLogs.map((log) => {
                        const overstay = isVisitorOverstaying(log, overstayMinutes);
                        const isActive = log.status === 'CHECKED_IN' || log.status === 'FLAGGED';
                        return (
                          <tr
                            key={log.id}
                            className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-semibold text-primary">
                                  {log.badgeNumber}
                                </span>
                                <span className="font-semibold text-foreground">{log.fullName}</span>
                              </div>
                              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                                {log.phone || 'No phone'}
                                {log.company ? ` · ${log.company}` : ''}
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <p className="text-xs font-medium text-foreground">
                                {CATEGORY_LABELS[log.category]}
                              </p>
                              <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                                ID: {log.idNumber || '—'}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-foreground">
                                {log.hostName}
                                {log.studentName ? ` · Student: ${log.studentName}` : ''}
                              </p>
                              <p className="max-w-xs truncate text-xs text-muted-foreground">
                                {log.purpose}
                              </p>
                              {formatCategoryDetailsSummary(log) ? (
                                <p className="max-w-xs truncate text-xs text-muted-foreground">
                                  {formatCategoryDetailsSummary(log)}
                                </p>
                              ) : null}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <p className="text-xs font-medium text-foreground">{log.gateName}</p>
                              <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                                {log.vehicleReg || 'Pedestrian'}
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                              <p className="text-xs font-medium text-foreground">
                                In: {formatClockTime(log.checkInAt)}
                                {log.checkOutAt ? ` · Out: ${formatClockTime(log.checkOutAt)}` : ''}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                Duration: {formatVisitDuration(log.checkInAt, log.checkOutAt)}
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <StatusBadge
                                  label={
                                    log.status === 'CHECKED_IN'
                                      ? 'Signed In'
                                      : log.status === 'CHECKED_OUT'
                                        ? 'Signed Out'
                                        : 'Flagged'
                                  }
                                  tone={LOG_STATUS_TONE[log.status]}
                                />
                                {overstay ? (
                                  <StatusBadge label="Overstay" tone="caution" />
                                ) : null}
                              </div>
                            </td>
                            {canManageVisitors ? (
                              <td className="whitespace-nowrap px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {isActive ? (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={submitting}
                                      onClick={() => void handleSignOut(log)}
                                      className="whitespace-nowrap"
                                    >
                                      <LogOut className="mr-1.5 h-3.5 w-3.5" /> Sign Out
                                    </Button>
                                  ) : null}
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    aria-label={`Delete ${log.badgeNumber}`}
                                    className="text-destructive"
                                    disabled={submitting}
                                    onClick={() => void handleDeleteLog(log)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </td>
                            ) : null}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          /* Card View */
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredLogs.length === 0 ? (
              <Card className="md:col-span-2 xl:col-span-3">
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  No visitor records match the current filters.
                </CardContent>
              </Card>
            ) : (
              filteredLogs.map((log) => {
                const overstay = isVisitorOverstaying(log, overstayMinutes);
                const isActive = log.status === 'CHECKED_IN' || log.status === 'FLAGGED';
                return (
                  <Card key={log.id}>
                    <CardContent className="flex flex-col gap-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-primary">
                              {log.badgeNumber}
                            </span>
                            <h3 className="text-sm font-semibold text-foreground">{log.fullName}</h3>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {CATEGORY_LABELS[log.category]} · ID {log.idNumber || '—'}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <StatusBadge
                            label={
                              log.status === 'CHECKED_IN'
                                ? 'Signed In'
                                : log.status === 'CHECKED_OUT'
                                  ? 'Signed Out'
                                  : 'Flagged'
                            }
                            tone={LOG_STATUS_TONE[log.status]}
                          />
                          {overstay ? <StatusBadge label="Overstay" tone="caution" /> : null}
                        </div>
                      </div>

                      <div className="space-y-1 border-t border-border/60 pt-2.5 text-xs">
                        <p className="text-foreground">
                          <span className="text-muted-foreground">Host:</span> {log.hostName}
                          {log.studentName ? ` (${log.studentName})` : ''}
                        </p>
                        <p className="text-muted-foreground">{log.purpose}</p>
                        {formatCategoryDetailsSummary(log) ? (
                          <p className="text-muted-foreground">{formatCategoryDetailsSummary(log)}</p>
                        ) : null}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 tabular-nums text-muted-foreground">
                          <span>{log.gateName}</span>
                          {log.vehicleReg ? (
                            <span className="inline-flex items-center gap-1 font-mono text-foreground">
                              <Car className="h-3 w-3" /> {log.vehicleReg}
                            </span>
                          ) : null}
                          <span>
                            In {formatClockTime(log.checkInAt)} ({formatVisitDuration(log.checkInAt, log.checkOutAt)})
                          </span>
                        </div>
                      </div>

                      {canManageVisitors ? (
                        <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-2.5">
                          {isActive ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={submitting}
                              onClick={() => void handleSignOut(log)}
                            >
                              <LogOut className="mr-1.5 h-3.5 w-3.5" /> Sign Out
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            disabled={submitting}
                            onClick={() => void handleDeleteLog(log)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Sign In Visitor Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Sign In Visitor</SheetTitle>
            <SheetDescription>
              Verify visitor identification, link to staff host or student, and issue a gate badge.
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleSignInSubmit} className="mt-5 space-y-4">
            {liveWatchlistMatch ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-error-border bg-error-soft p-3 text-xs text-error"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">
                    Safeguarding Watchlist Match: {liveWatchlistMatch.alertLevel.replace('_', ' ')}
                  </p>
                  <p className="mt-0.5">{liveWatchlistMatch.reason}</p>
                  {liveWatchlistMatch.instructions ? (
                    <p className="mt-1 font-medium">{liveWatchlistMatch.instructions}</p>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="vis-fullname">Full Name</Label>
                <Input
                  id="vis-fullname"
                  placeholder="e.g. Mary Wanjiku"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="vis-id">
                  National ID / Passport
                  {settings?.requireIdVerification ? ' *' : ''}
                </Label>
                <Input
                  id="vis-id"
                  placeholder="e.g. 28401922"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                  required={Boolean(settings?.requireIdVerification)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="vis-phone">Phone Number</Label>
                <Input
                  id="vis-phone"
                  placeholder="+2547..."
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vis-category">Visitor Category</Label>
              <Select
                value={category}
                onValueChange={(v) => handleCategoryChange(v as VisitorCategory)}
              >
                <SelectTrigger id="vis-category">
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

            {/* Category-Specific Inputs */}
            <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {CATEGORY_LABELS[category]} Details
              </p>

              {category === 'PARENT' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="vis-student">Student Visited</Label>
                    <Select
                      value={studentId || 'none'}
                      onValueChange={(v) => setStudentId(v === 'none' ? '' : v)}
                    >
                      <SelectTrigger id="vis-student">
                        <SelectValue placeholder="Select student" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">General Inquiry / None</SelectItem>
                        {students.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.first_name} {s.last_name} ({s.admission_number})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="vis-relationship">Relationship to Student</Label>
                    <Select value={relationship} onValueChange={setRelationship}>
                      <SelectTrigger id="vis-relationship">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Parent / Guardian">Parent / Guardian</SelectItem>
                        <SelectItem value="Mother">Mother</SelectItem>
                        <SelectItem value="Father">Father</SelectItem>
                        <SelectItem value="Authorized Pickup">Authorized Pickup</SelectItem>
                        <SelectItem value="Sibling / Relative">Sibling / Relative</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ) : null}

              {category === 'CONTRACTOR' ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="vis-company">Contracting Company / Firm</Label>
                    <Input
                      id="vis-company"
                      placeholder="e.g. Rift Valley Water Works"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      required
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="vis-trade">Trade / Work Permit</Label>
                      <Input
                        id="vis-trade"
                        placeholder="e.g. Plumbing, Electrical, Solar"
                        value={tradeArea}
                        onChange={(e) => setTradeArea(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="vis-work-area">Campus Block / Site</Label>
                      <Input
                        id="vis-work-area"
                        placeholder="e.g. Science Block / Borehole"
                        value={workArea}
                        onChange={(e) => setWorkArea(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              {category === 'OFFICIAL' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="vis-company">Ministry / Agency</Label>
                    <Input
                      id="vis-company"
                      placeholder="e.g. Ministry of Education (QASO)"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="vis-official-ref">Official Reference / Letter No.</Label>
                    <Input
                      id="vis-official-ref"
                      placeholder="e.g. MOE/QASO/2026/14"
                      value={officialRef}
                      onChange={(e) => setOfficialRef(e.target.value)}
                    />
                  </div>
                </div>
              ) : null}

              {category === 'PROSPECTIVE' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="vis-prospective-grade">Target Grade / Form</Label>
                    <Input
                      id="vis-prospective-grade"
                      placeholder="e.g. Grade 4, Form 1, PP2"
                      value={prospectiveGrade}
                      onChange={(e) => setProspectiveGrade(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="vis-party-size">Accompanying Visitors</Label>
                    <Input
                      id="vis-party-size"
                      type="number"
                      min={1}
                      max={15}
                      value={partySize}
                      onChange={(e) => setPartySize(e.target.value)}
                    />
                  </div>
                </div>
              ) : null}

              {category === 'DELIVERY' ? (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="vis-company">Courier / Supplier Company</Label>
                      <Input
                        id="vis-company"
                        placeholder="e.g. TextBook Centre Dispatch"
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="vis-waybill">Waybill / Delivery Note No.</Label>
                      <Input
                        id="vis-waybill"
                        placeholder="e.g. DN-40921"
                        value={waybillNumber}
                        onChange={(e) => setWaybillNumber(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="vis-packages">Packages / Items Delivered</Label>
                    <Input
                      id="vis-packages"
                      placeholder="e.g. 4 cartons Grade 6 science workbooks"
                      value={packageSummary}
                      onChange={(e) => setPackageSummary(e.target.value)}
                      required
                    />
                  </div>
                </div>
              ) : null}

              {category === 'GUEST' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="vis-company">Organization / Affiliation (Optional)</Label>
                  <Input
                    id="vis-company"
                    placeholder="e.g. Alumni Association, Guest Speaker"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                  />
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="vis-host">
                    {category === 'CONTRACTOR'
                      ? 'Site Supervisor / Staff Host'
                      : category === 'DELIVERY'
                        ? 'Receiving Staff / Store'
                        : category === 'PROSPECTIVE'
                          ? 'Admissions Host'
                          : 'Staff Host / Office'}
                  </Label>
                  <Input
                    id="vis-host"
                    placeholder={
                      category === 'PARENT'
                        ? 'e.g. Bursar Office / Class Teacher'
                        : category === 'CONTRACTOR'
                          ? 'e.g. Estate & Facilities Manager'
                          : category === 'OFFICIAL'
                            ? 'e.g. School Principal'
                            : category === 'PROSPECTIVE'
                              ? 'e.g. Admissions Registrar'
                              : category === 'DELIVERY'
                                ? 'e.g. Chief Librarian / Storekeeper'
                                : 'e.g. Administration Reception'
                    }
                    value={hostName}
                    onChange={(e) => setHostName(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="vis-purpose">Purpose of Visit</Label>
                  <Input
                    id="vis-purpose"
                    placeholder={
                      category === 'PARENT'
                        ? 'e.g. Term fee clearance, student consultation'
                        : category === 'CONTRACTOR'
                          ? 'e.g. Borehole pump servicing'
                          : category === 'OFFICIAL'
                            ? 'e.g. Curriculum compliance inspection'
                            : category === 'PROSPECTIVE'
                              ? 'e.g. Campus tour & admissions inquiry'
                              : category === 'DELIVERY'
                                ? 'e.g. Textbooks / supplies drop-off'
                                : 'e.g. Scheduled meeting'
                    }
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    required={category !== 'DELIVERY'}
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="vis-gate">Gate Checkpoint</Label>
                <Select value={gateName} onValueChange={setGateName}>
                  <SelectTrigger id="vis-gate">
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
                <Label htmlFor="vis-vehicle">Vehicle Reg</Label>
                <Input
                  id="vis-vehicle"
                  placeholder="e.g. KDK 120A"
                  value={vehicleReg}
                  onChange={(e) => setVehicleReg(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="vis-duration">Duration (min)</Label>
                <Input
                  id="vis-duration"
                  type="number"
                  min={15}
                  max={480}
                  value={expectedDuration}
                  onChange={(e) => setExpectedDuration(Number(e.target.value))}
                />
              </div>
            </div>

            {scopedBranches.length > 1 ? (
              <div className="space-y-1.5">
                <Label htmlFor="vis-branch">Campus Branch</Label>
                <Select
                  value={signInBranchId || 'none'}
                  onValueChange={(v) => setSignInBranchId(v === 'none' ? '' : v)}
                >
                  <SelectTrigger id="vis-branch">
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
              <Label htmlFor="vis-notes">Gate Notes (Optional)</Label>
              <Input
                id="vis-notes"
                placeholder="Any pass or parcel instructions"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3">
              <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Signing In...' : 'Issue Badge & Sign In'}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </VisitorsWorkspaceShell>
  );
}
