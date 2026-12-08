import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  AlertCircle,
  Check,
  LayoutGrid,
  List,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
import { StatusBadge, type BadgeTone } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { fetchStudents } from '@/lib/api';
import {
  approveChangeRequest,
  createTransportChangeRequest,
  createTransportEnrolment,
  deleteTransportEnrolment,
  listRouteStops,
  listTransportChangeRequests,
  listTransportEnrolments,
  rejectChangeRequest,
  updateTransportEnrolment,
} from '@/lib/transportApi';
import type {
  ChangeRequestStatus,
  ChangeRequestType,
  EnrolmentStatus,
  RouteStop,
  Student,
  TransportChangeRequest,
  TransportEnrolment,
} from '@/types/types';

const ENROLMENT_TONE: Record<EnrolmentStatus, BadgeTone> = {
  ACTIVE: 'positive',
  WAITING_LIST: 'caution',
  SUSPENDED: 'neutral',
  ENDED: 'critical',
};

const REQ_TONE: Record<ChangeRequestStatus, BadgeTone> = {
  PENDING: 'caution',
  APPROVED: 'positive',
  REJECTED: 'critical',
};

export default function TransportEnrolmentsPage() {
  const workspace = useTransportWorkspace();
  const { tenantId, routes, vehicles, settings, branchId, canManageTransport, load } = workspace;
  const { profile } = useAuth();

  const [activeTab, setActiveTab] = useState<'roster' | 'requests'>('roster');
  const [enrolments, setEnrolments] = useState<TransportEnrolment[]>([]);
  const [requests, setRequests] = useState<TransportChangeRequest[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [routeStops, setRouteStops] = useState<RouteStop[]>([]);
  const [filter, setFilter] = useState<'ALL' | EnrolmentStatus>('ACTIVE');
  const [reqFilter, setReqFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>('PENDING');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Enrol drawer state
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedRouteId, setSelectedRouteId] = useState('');
  const [selectedStopId, setSelectedStopId] = useState('');
  const [notes, setNotes] = useState('');

  // Submit change request dialog state
  const [reqDialogOpen, setReqDialogOpen] = useState(false);
  const [reqStudentId, setReqStudentId] = useState('');
  const [reqType, setReqType] = useState<ChangeRequestType>('STOP_CHANGE');
  const [reqTargetRouteId, setReqTargetRouteId] = useState('');
  const [reqTargetStopId, setReqTargetStopId] = useState('');
  const [reqTargetStops, setReqTargetStops] = useState<RouteStop[]>([]);
  const [reqReason, setReqReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [enrList, reqList, studentList] = await Promise.all([
        listTransportEnrolments(tenantId),
        listTransportChangeRequests(tenantId),
        fetchStudents().catch(() => [] as Student[]),
      ]);
      setEnrolments(enrList);
      setRequests(reqList);
      setStudents(studentList);
    } catch {
      toast.error('Could not load transport enrolments.');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedRouteId) {
      setRouteStops([]);
      setSelectedStopId('');
      return;
    }
    let active = true;
    listRouteStops(selectedRouteId, tenantId)
      .then((stops) => {
        if (!active) return;
        setRouteStops(stops);
        setSelectedStopId(stops[0]?.id ?? '');
      })
      .catch(() => {
        if (active) setRouteStops([]);
      });
    return () => {
      active = false;
    };
  }, [selectedRouteId, tenantId]);

  useEffect(() => {
    if (!reqTargetRouteId) {
      setReqTargetStops([]);
      setReqTargetStopId('');
      return;
    }
    let active = true;
    listRouteStops(reqTargetRouteId, tenantId)
      .then((stops) => {
        if (!active) return;
        setReqTargetStops(stops);
        setReqTargetStopId(stops[0]?.id ?? '');
      })
      .catch(() => {
        if (active) setReqTargetStops([]);
      });
    return () => {
      active = false;
    };
  }, [reqTargetRouteId, tenantId]);

  const activeStudents = useMemo(
    () =>
      students.filter(
        (s) => s.status === 'ACTIVE' && (!branchId || s.branch_id === branchId)
      ),
    [students, branchId]
  );

  const selectedRoute = routes.find((r) => r.id === selectedRouteId);
  const selectedStop = routeStops.find((s) => s.id === selectedStopId);
  const selectedStudent = students.find((s) => s.id === selectedStudentId);
  const assignedCount = enrolments.filter(
    (e) => e.routeId === selectedRouteId && e.status === 'ACTIVE'
  ).length;
  const targetVehicle = vehicles.find((v) => v.id === selectedRoute?.defaultVehicleId);
  const baseCapacity = targetVehicle?.capacity || 30;
  const maxCapacity = baseCapacity + (settings?.defaultSeatBuffer ?? 2);
  const isRouteFull = Boolean(selectedRouteId && assignedCount >= maxCapacity);

  const pendingRequestsCount = requests.filter((r) => r.status === 'PENDING').length;

  async function handleEnrol(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent || !selectedRoute || !selectedStop) {
      toast.error('Select a student, route, and boarding stop.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await createTransportEnrolment(tenantId, {
        branch_id: selectedStudent.branch_id || selectedRoute.branch_id || null,
        studentId: selectedStudent.id,
        studentName: `${selectedStudent.first_name} ${selectedStudent.last_name}`,
        admissionNumber: selectedStudent.admission_number,
        routeId: selectedRoute.id,
        routeName: selectedRoute.name,
        stopId: selectedStop.id,
        stopName: selectedStop.name,
        status: isRouteFull ? 'WAITING_LIST' : 'ACTIVE',
        enrolmentDate: new Date().toISOString().slice(0, 10),
        endDate: null,
        notes: notes.trim() || null,
      });
      toast.success(
        created.status === 'WAITING_LIST'
          ? 'Route is at capacity. Student added to Waiting List.'
          : 'Student enrolled in school transport.'
      );
      setDrawerOpen(false);
      setSelectedStudentId('');
      setNotes('');
      await Promise.all([loadData(), load()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create enrolment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusUpdate(enr: TransportEnrolment, status: EnrolmentStatus) {
    setSubmitting(true);
    try {
      await updateTransportEnrolment(tenantId, enr.id, {
        status,
        endDate: status === 'ENDED' ? new Date().toISOString().slice(0, 10) : null,
      });
      toast.success(`Enrolment updated to ${status.replace('_', ' ').toLowerCase()}.`);
      await Promise.all([loadData(), load()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update enrolment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(enr: TransportEnrolment) {
    setSubmitting(true);
    try {
      await deleteTransportEnrolment(tenantId, enr.id);
      toast.success('Enrolment record deleted.');
      await Promise.all([loadData(), load()]);
    } catch {
      toast.error('Failed to delete enrolment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitChangeRequest(e: React.FormEvent) {
    e.preventDefault();
    const stu = activeStudents.find((s) => s.id === reqStudentId);
    if (!stu || !reqReason.trim()) {
      toast.error('Select a student and provide a reason.');
      return;
    }
    const currentEnr = enrolments.find(
      (enr) => enr.studentId === stu.id && enr.status === 'ACTIVE'
    );
    const targetRoute = routes.find((r) => r.id === reqTargetRouteId);
    const targetStop = reqTargetStops.find((s) => s.id === reqTargetStopId);

    const requestedDetails =
      reqType === 'CANCELLATION'
        ? 'Cancel Transport Enrolment'
        : `${targetRoute?.name || 'Route'}${targetStop ? ` · ${targetStop.name}` : ''}`;

    setSubmitting(true);
    try {
      await createTransportChangeRequest(tenantId, {
        studentId: stu.id,
        studentName: `${stu.first_name} ${stu.last_name}`,
        requestedById: profile?.id || 'staff',
        requestedByName: profile
          ? `${profile.first_name} ${profile.last_name}`.trim()
          : 'Transport Desk',
        type: reqType,
        currentDetails: currentEnr
          ? `${currentEnr.routeName} · ${currentEnr.stopName}`
          : 'Not currently enrolled',
        requestedDetails,
        targetRouteId: reqType === 'CANCELLATION' ? null : reqTargetRouteId || null,
        targetStopId: reqType === 'CANCELLATION' ? null : reqTargetStopId || null,
        reason: reqReason.trim(),
      });
      setReqDialogOpen(false);
      setReqReason('');
      toast.success('Change request submitted for approval.');
      await loadData();
    } catch {
      toast.error('Failed to submit change request.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleApproveRequest(id: string) {
    setSubmitting(true);
    try {
      await approveChangeRequest(tenantId, id, profile?.id || 'admin');
      toast.success('Change request approved and student enrolment updated.');
      await Promise.all([loadData(), load()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to approve request.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRejectRequest(id: string) {
    setSubmitting(true);
    try {
      await rejectChangeRequest(tenantId, id, profile?.id || 'admin');
      toast.success('Change request rejected.');
      await loadData();
    } catch {
      toast.error('Failed to reject request.');
    } finally {
      setSubmitting(false);
    }
  }

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrolments.filter((e) => {
      if (branchId && e.branch_id && e.branch_id !== branchId) return false;
      if (filter !== 'ALL' && e.status !== filter) return false;
      if (
        q &&
        !(e.studentName || '').toLowerCase().includes(q) &&
        !(e.admissionNumber || '').toLowerCase().includes(q) &&
        !(e.routeName || '').toLowerCase().includes(q) &&
        !(e.stopName || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [enrolments, branchId, filter, searchQuery]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (reqFilter !== 'ALL' && r.status !== reqFilter) return false;
      if (
        q &&
        !(r.studentName || '').toLowerCase().includes(q) &&
        !(r.requestedDetails || '').toLowerCase().includes(q) &&
        !(r.reason || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [requests, reqFilter, searchQuery]);

  const filters: Array<'ACTIVE' | 'WAITING_LIST' | 'SUSPENDED' | 'ENDED' | 'ALL'> = [
    'ACTIVE',
    'WAITING_LIST',
    'SUSPENDED',
    'ENDED',
    'ALL',
  ];
  const reqFilters: Array<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'> = [
    'PENDING',
    'APPROVED',
    'REJECTED',
    'ALL',
  ];

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Student Transport Enrolments"
      description="Assign students to routes and stops, manage waiting lists, and approve route or stop change requests."
      actions={
        activeTab === 'roster' ? (
          canManageTransport ? (
            <Button
              onClick={() => {
                setSelectedStudentId(activeStudents[0]?.id ?? '');
                setSelectedRouteId(routes[0]?.id ?? '');
                setDrawerOpen(true);
              }}
              className="whitespace-nowrap shrink-0"
            >
              <Plus className="mr-1.5 h-4 w-4" /> Enrol Student
            </Button>
          ) : null
        ) : (
          <Button
            onClick={() => {
              setReqStudentId(activeStudents[0]?.id ?? '');
              setReqTargetRouteId(routes[0]?.id ?? '');
              setReqDialogOpen(true);
            }}
            className="whitespace-nowrap shrink-0"
          >
            <Plus className="mr-1.5 h-4 w-4" /> Submit Request
          </Button>
        )
      }
    >
      <div className="space-y-6">
        {/* Workspace View Switcher: Enrolment Roster vs Change Requests */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={activeTab === 'roster' ? 'default' : 'outline'}
              onClick={() => setActiveTab('roster')}
              className="whitespace-nowrap shrink-0"
            >
              <Users className="mr-1.5 h-3.5 w-3.5" /> Enrolment Roster ({enrolments.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === 'requests' ? 'default' : 'outline'}
              onClick={() => setActiveTab('requests')}
              className="whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="mr-1.5 h-3.5 w-3.5" /> Change Requests
              {pendingRequestsCount > 0 ? ` (${pendingRequestsCount})` : ''}
            </Button>
          </div>
          <div className="inline-flex items-center rounded-md border border-border bg-muted/40 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'list' ? 'secondary' : 'ghost'}
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <List className="mr-1 h-3.5 w-3.5" /> List
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'cards' ? 'secondary' : 'ghost'}
              onClick={() => setViewMode('cards')}
              aria-label="Card view"
              className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="mr-1 h-3.5 w-3.5" /> Cards
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-xs flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search enrolments"
              placeholder={
                activeTab === 'roster'
                  ? 'Search student, route, or stop...'
                  : 'Search student or request reason...'
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          {activeTab === 'roster' ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {filters.map((f) => (
                <Button
                  key={f}
                  type="button"
                  size="sm"
                  variant={filter === f ? 'default' : 'outline'}
                  onClick={() => setFilter(f)}
                  className="whitespace-nowrap shrink-0"
                >
                  {f.replace('_', ' ')}
                </Button>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {reqFilters.map((f) => (
                <Button
                  key={f}
                  type="button"
                  size="sm"
                  variant={reqFilter === f ? 'default' : 'outline'}
                  onClick={() => setReqFilter(f)}
                  className="whitespace-nowrap shrink-0"
                >
                  {f}
                </Button>
              ))}
            </div>
          )}
        </div>

        {activeTab === 'roster' ? (
          loading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading enrolments...
            </div>
          ) : filtered.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center p-12 text-center">
                <Users className="mb-3 h-10 w-10 text-muted-foreground/50" />
                <h3 className="font-semibold text-foreground">No student enrolments found</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Use &ldquo;Enrol Student&rdquo; to assign an active student to a transport route and stop.
                </p>
              </CardContent>
            </Card>
          ) : viewMode === 'list' ? (
            <Card>
              <CardContent className="p-0">
                <div className="w-full max-w-full overflow-x-auto bg-card">
                  <table className="w-full min-w-max text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Student</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Admission No.</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Route</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Assigned Stop</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Enrolled Date</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                        {canManageTransport ? (
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((enr) => (
                        <tr
                          key={enr.id}
                          className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                        >
                          <td className="px-4 py-3">
                            <div className="font-semibold text-foreground">{enr.studentName}</div>
                            {enr.notes ? (
                              <div className="max-w-xs truncate text-xs italic text-muted-foreground">
                                {enr.notes}
                              </div>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted-foreground">
                            {enr.admissionNumber || '—'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-foreground">
                            {enr.routeName}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                            {enr.stopName}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted-foreground">
                            {enr.enrolmentDate}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <StatusBadge
                              label={enr.status.replace('_', ' ')}
                              tone={ENROLMENT_TONE[enr.status]}
                            />
                          </td>
                          {canManageTransport ? (
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {enr.status === 'WAITING_LIST' ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={submitting}
                                    onClick={() => void handleStatusUpdate(enr, 'ACTIVE')}
                                    className="whitespace-nowrap shrink-0"
                                  >
                                    Promote to Active
                                  </Button>
                                ) : null}
                                {enr.status === 'ACTIVE' ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={submitting}
                                    onClick={() => void handleStatusUpdate(enr, 'SUSPENDED')}
                                    className="whitespace-nowrap shrink-0"
                                  >
                                    Suspend
                                  </Button>
                                ) : null}
                                {enr.status === 'SUSPENDED' ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={submitting}
                                    onClick={() => void handleStatusUpdate(enr, 'ACTIVE')}
                                    className="whitespace-nowrap shrink-0"
                                  >
                                    Reactivate
                                  </Button>
                                ) : null}
                                {enr.status !== 'ENDED' ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={submitting}
                                    onClick={() => void handleStatusUpdate(enr, 'ENDED')}
                                    className="whitespace-nowrap shrink-0"
                                  >
                                    End
                                  </Button>
                                ) : null}
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  aria-label={`Delete enrolment for ${enr.studentName}`}
                                  className="h-8 w-8 text-destructive"
                                  disabled={submitting}
                                  onClick={() => void handleDelete(enr)}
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
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((enr) => (
                <Card key={enr.id}>
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-foreground">{enr.studentName}</h3>
                        <p className="text-xs tabular-nums text-muted-foreground">
                          {enr.admissionNumber ? `${enr.admissionNumber} · ` : ''}
                          {enr.routeName}
                        </p>
                      </div>
                      <StatusBadge
                        label={enr.status.replace('_', ' ')}
                        tone={ENROLMENT_TONE[enr.status]}
                      />
                    </div>

                    <div className="space-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
                      <p>
                        Stop: <span className="font-medium text-foreground">{enr.stopName}</span>
                      </p>
                      <p className="tabular-nums">
                        Enrolled: <span className="font-medium text-foreground">{enr.enrolmentDate}</span>
                      </p>
                      {enr.notes ? <p className="italic">{enr.notes}</p> : null}
                    </div>

                    {canManageTransport ? (
                      <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-border pt-3">
                        {enr.status === 'WAITING_LIST' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={submitting}
                            onClick={() => void handleStatusUpdate(enr, 'ACTIVE')}
                          >
                            Promote to Active
                          </Button>
                        ) : null}
                        {enr.status === 'ACTIVE' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={submitting}
                            onClick={() => void handleStatusUpdate(enr, 'SUSPENDED')}
                          >
                            Suspend
                          </Button>
                        ) : null}
                        {enr.status === 'SUSPENDED' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={submitting}
                            onClick={() => void handleStatusUpdate(enr, 'ACTIVE')}
                          >
                            Reactivate
                          </Button>
                        ) : null}
                        {enr.status !== 'ENDED' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={submitting}
                            onClick={() => void handleStatusUpdate(enr, 'ENDED')}
                          >
                            End
                          </Button>
                        ) : null}
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Delete enrolment for ${enr.studentName}`}
                          className="h-8 w-8 text-destructive"
                          disabled={submitting}
                          onClick={() => void handleDelete(enr)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          )
        ) : loading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Loading change requests...
          </div>
        ) : filteredRequests.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center p-12 text-center">
              <ShieldCheck className="mb-3 h-10 w-10 text-muted-foreground/50" />
              <h3 className="font-semibold text-foreground">No change requests found</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Parent and office transport modification requests appear here for approval.
              </p>
            </CardContent>
          </Card>
        ) : viewMode === 'list' ? (
          <Card>
            <CardContent className="p-0">
              <div className="w-full max-w-full overflow-x-auto bg-card">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Student</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Request Type</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Requested By</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Current → Requested</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Reason</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                      {canManageTransport ? (
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRequests.map((req) => (
                      <tr
                        key={req.id}
                        className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-foreground">
                          {req.studentName}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wider text-primary">
                          {req.type.replace('_', ' ')}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                          {req.requestedByName}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className="text-muted-foreground">{req.currentDetails}</span>
                          <span className="mx-1.5 text-muted-foreground">→</span>
                          <span className="font-medium text-foreground">{req.requestedDetails}</span>
                        </td>
                        <td className="max-w-xs truncate px-4 py-3 text-xs italic text-muted-foreground">
                          &ldquo;{req.reason}&rdquo;
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge label={req.status} tone={REQ_TONE[req.status]} />
                        </td>
                        {canManageTransport ? (
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {req.status === 'PENDING' ? (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  disabled={submitting}
                                  onClick={() => void handleApproveRequest(req.id)}
                                  className="whitespace-nowrap shrink-0"
                                >
                                  <Check className="mr-1 h-3.5 w-3.5" /> Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  disabled={submitting}
                                  onClick={() => void handleRejectRequest(req.id)}
                                  className="whitespace-nowrap shrink-0"
                                >
                                  <X className="mr-1 h-3.5 w-3.5" /> Reject
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredRequests.map((req) => (
              <Card key={req.id}>
                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                        {req.type.replace('_', ' ')}
                      </span>
                      <span className="text-muted-foreground">·</span>
                      <h4 className="font-semibold text-foreground">{req.studentName}</h4>
                      <span className="text-xs text-muted-foreground">
                        Requested by {req.requestedByName}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Current: <span className="font-medium text-foreground">{req.currentDetails}</span>{' '}
                      → Requested:{' '}
                      <span className="font-medium text-foreground">{req.requestedDetails}</span>
                    </p>
                    <p className="mt-1 text-xs italic text-muted-foreground">
                      Reason: &ldquo;{req.reason}&rdquo;
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge label={req.status} tone={REQ_TONE[req.status]} />

                    {canManageTransport && req.status === 'PENDING' ? (
                      <>
                        <Button
                          size="sm"
                          disabled={submitting}
                          onClick={() => void handleApproveRequest(req.id)}
                        >
                          <Check className="mr-1 h-3.5 w-3.5" /> Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={submitting}
                          onClick={() => void handleRejectRequest(req.id)}
                        >
                          <X className="mr-1 h-3.5 w-3.5" /> Reject
                        </Button>
                      </>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Enrol Student Drawer */}
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
            <SheetHeader>
              <SheetTitle>Enrol Student in Transport</SheetTitle>
            </SheetHeader>
            <form onSubmit={handleEnrol} className="space-y-4 py-6">
              <div className="space-y-2">
                <Label htmlFor="enrol-student">Select Student</Label>
                <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
                  <SelectTrigger id="enrol-student">
                    <SelectValue placeholder="Choose enrolled student..." />
                  </SelectTrigger>
                  <SelectContent>
                    {activeStudents.map((st) => (
                      <SelectItem key={st.id} value={st.id}>
                        {st.first_name} {st.last_name} ({st.admission_number})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="enrol-route">Select Route</Label>
                <Select value={selectedRouteId} onValueChange={setSelectedRouteId}>
                  <SelectTrigger id="enrol-route">
                    <SelectValue placeholder="Choose route..." />
                  </SelectTrigger>
                  <SelectContent>
                    {routes
                      .filter((r) => r.is_active)
                      .map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name} ({r.code})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="enrol-stop">Select Boarding / Dropoff Stop</Label>
                <Select
                  value={selectedStopId}
                  onValueChange={setSelectedStopId}
                  disabled={routeStops.length === 0}
                >
                  <SelectTrigger id="enrol-stop">
                    <SelectValue
                      placeholder={
                        routeStops.length === 0 ? 'No stops configured on route' : 'Choose stop...'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {routeStops.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        #{s.sequenceOrder} {s.name} ({s.pickupTime})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedRouteId ? (
                <div
                  className={`flex items-start gap-2 rounded-lg p-3 text-xs ${
                    isRouteFull
                      ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="tabular-nums">
                    Capacity: {assignedCount} / {maxCapacity} seats filled ({baseCapacity} bus +{' '}
                    {settings?.defaultSeatBuffer ?? 2} buffer).{' '}
                    <strong>
                      {isRouteFull
                        ? 'Route is full. Student will be placed on the Waiting List.'
                        : 'Seats available.'}
                    </strong>
                  </span>
                </div>
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="enrol-notes">Special Notes / Safeguarding Instructions</Label>
                <Input
                  id="enrol-notes"
                  placeholder="e.g. Morning pick up only / sibling escort"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <SheetFooter className="pt-4">
                <Button
                  type="submit"
                  className="w-full"
                  disabled={submitting || !selectedStudentId || !selectedRouteId || !selectedStopId}
                >
                  {submitting
                    ? 'Saving...'
                    : isRouteFull
                    ? 'Add to Waiting List'
                    : 'Confirm Enrolment'}
                </Button>
              </SheetFooter>
            </form>
          </SheetContent>
        </Sheet>

        {/* Submit Change Request Dialog */}
        <Dialog open={reqDialogOpen} onOpenChange={setReqDialogOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>New Transport Change Request</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmitChangeRequest} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cr-student">Student</Label>
                  <Select value={reqStudentId} onValueChange={setReqStudentId}>
                    <SelectTrigger id="cr-student">
                      <SelectValue placeholder="Choose student" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeStudents.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.first_name} {s.last_name} ({s.admission_number})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cr-type">Request Type</Label>
                  <Select value={reqType} onValueChange={(v) => setReqType(v as ChangeRequestType)}>
                    <SelectTrigger id="cr-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="STOP_CHANGE">Stop Change</SelectItem>
                      <SelectItem value="ROUTE_CHANGE">Route Transfer</SelectItem>
                      <SelectItem value="NEW_ENROLMENT">New Enrolment</SelectItem>
                      <SelectItem value="CANCELLATION">Cancellation</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {reqType !== 'CANCELLATION' ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="cr-route">Target Route</Label>
                    <Select value={reqTargetRouteId} onValueChange={setReqTargetRouteId}>
                      <SelectTrigger id="cr-route">
                        <SelectValue placeholder="Choose route" />
                      </SelectTrigger>
                      <SelectContent>
                        {routes.map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            {r.name} ({r.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cr-stop">Target Stop</Label>
                    <Select
                      value={reqTargetStopId}
                      onValueChange={setReqTargetStopId}
                      disabled={reqTargetStops.length === 0}
                    >
                      <SelectTrigger id="cr-stop">
                        <SelectValue placeholder="Choose stop" />
                      </SelectTrigger>
                      <SelectContent>
                        {reqTargetStops.map((st) => (
                          <SelectItem key={st.id} value={st.id}>
                            {st.name} ({st.pickupTime})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ) : (
                <Input readOnly value="Will end active transport enrolment once approved." />
              )}

              <div className="space-y-1.5">
                <Label htmlFor="cr-reason">Reason</Label>
                <Textarea
                  id="cr-reason"
                  rows={3}
                  placeholder="Explain parent/guardian change request..."
                  value={reqReason}
                  onChange={(e) => setReqReason(e.target.value)}
                  required
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setReqDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting || !reqStudentId}>
                  Submit Request
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </TransportWorkspaceShell>
  );
}
