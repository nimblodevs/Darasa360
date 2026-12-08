import { useState, useEffect, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bus,
  Check,
  CheckCircle2,
  LayoutGrid,
  List,
  School,
  ShieldAlert,
  UserPlus,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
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
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  completeTrip,
  createAuthorizedPerson,
  createTransportIncident,
  getStudentTransportHistory,
  getTransportTrip,
  getTripPickupList,
  markAllBoardedAlightedAtSchool,
  startTrip,
  updateTripPassenger,
} from '@/lib/transportApi';
import type {
  IncidentSeverity,
  IncidentType,
  PassengerStatus,
  TransportAuthorizedPerson,
  TransportTrip,
  TripPassenger,
} from '@/types/types';

const DEFAULT_TENANT_ID = '10000001-0000-4000-8000-000000000001';

const PAX_TONE: Record<PassengerStatus, BadgeTone> = {
  PENDING: 'neutral',
  BOARDED: 'info',
  ALIGHTED: 'positive',
  ABSENT: 'caution',
  NOT_COLLECTED: 'critical',
  RETURNED_TO_SCHOOL: 'ink',
};

export default function TripManifestRunnerPage() {
  const { id } = useParams<{ id: string }>();
  const { tenant } = useWorkspace();
  const { profile } = useAuth();
  const tenantId = tenant?.id || DEFAULT_TENANT_ID;

  const [trip, setTrip] = useState<TransportTrip | null>(null);
  const [passengers, setPassengers] = useState<TripPassenger[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');

  const [odometerStart, setOdometerStart] = useState<string>('');
  const [odometerEnd, setOdometerEnd] = useState<string>('');

  // Handover dialog
  const [selectedPax, setSelectedPax] = useState<TripPassenger | null>(null);
  const [handoverModalOpen, setHandoverModalOpen] = useState(false);
  const [authorizedList, setAuthorizedList] = useState<TransportAuthorizedPerson[]>([]);
  const [addingGuardian, setAddingGuardian] = useState(false);
  const [newAuthName, setNewAuthName] = useState('');
  const [newAuthRel, setNewAuthRel] = useState('Parent');
  const [newAuthIdNum, setNewAuthIdNum] = useState('');
  const [newAuthPhone, setNewAuthPhone] = useState('');

  // Incident dialog
  const [incidentOpen, setIncidentOpen] = useState(false);
  const [incType, setIncType] = useState<IncidentType>('DELAY');
  const [incSeverity, setIncSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [incDesc, setIncDesc] = useState('');

  const loadData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const [t, p] = await Promise.all([
        getTransportTrip(id, tenantId),
        getTripPickupList(id, tenantId),
      ]);
      setTrip(t);
      setPassengers(p);
      if (t?.odometerStart !== null && t?.odometerStart !== undefined) {
        setOdometerStart(String(t.odometerStart));
        setOdometerEnd((prev) => prev || String(t.odometerStart! + 18));
      }
      if (t?.odometerEnd !== null && t?.odometerEnd !== undefined) {
        setOdometerEnd(String(t.odometerEnd));
      }
    } catch {
      toast.error('Could not load trip manifest.');
    } finally {
      setLoading(false);
    }
  }, [id, tenantId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleStartTrip() {
    if (!id) return;
    setSubmitting(true);
    try {
      const updated = await startTrip(
        id,
        odometerStart ? Number(odometerStart) : undefined,
        tenantId
      );
      setTrip(updated);
      if (updated.odometerStart && !odometerEnd) {
        setOdometerEnd(String(updated.odometerStart + 18));
      }
      toast.success('Trip started successfully.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to start trip.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(
    studentId: string,
    status: TripPassenger['status'],
    extra?: Partial<TripPassenger>
  ) {
    if (!id) return;
    try {
      const updated = await updateTripPassenger(
        id,
        studentId,
        { status, ...extra },
        tenantId
      );
      setPassengers((prev) => prev.map((p) => (p.studentId === studentId ? updated : p)));
      toast.success(`Passenger marked as ${status.replace('_', ' ').toLowerCase()}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update passenger status.');
    }
  }

  async function handleAlightAllAtSchool() {
    if (!id) return;
    setSubmitting(true);
    try {
      const updated = await markAllBoardedAlightedAtSchool(id, tenantId);
      setPassengers(updated);
      toast.success('All boarded students marked as arrived at school.');
    } catch {
      toast.error('Could not mark school arrival.');
    } finally {
      setSubmitting(false);
    }
  }

  async function openHandoverModal(pax: TripPassenger) {
    setSelectedPax(pax);
    setAddingGuardian(false);
    setHandoverModalOpen(true);
    try {
      const history = await getStudentTransportHistory(pax.studentId, tenantId);
      setAuthorizedList(history.authorizedPersons);
    } catch {
      setAuthorizedList([]);
    }
  }

  async function handleAddAuthorizedInline(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPax || !newAuthName.trim() || !newAuthIdNum.trim()) return;
    try {
      const created = await createAuthorizedPerson(
        selectedPax.studentId,
        {
          fullName: newAuthName.trim(),
          relationship: newAuthRel.trim() || 'Guardian',
          idNumber: newAuthIdNum.trim(),
          phone: newAuthPhone.trim() || '+2547',
          isPrimary: authorizedList.length === 0,
        },
        tenantId
      );
      setAuthorizedList((prev) => [...prev, created]);
      setAddingGuardian(false);
      setNewAuthName('');
      setNewAuthIdNum('');
      setNewAuthPhone('');
      toast.success('Authorized pickup person added.');
    } catch {
      toast.error('Could not add authorized person.');
    }
  }

  async function confirmAlight(authPerson?: TransportAuthorizedPerson, notCollected = false) {
    if (!id || !selectedPax) return;
    const status: PassengerStatus = notCollected ? 'NOT_COLLECTED' : 'ALIGHTED';
    try {
      const updated = await updateTripPassenger(
        id,
        selectedPax.studentId,
        {
          status,
          authorizedPersonId: authPerson?.id ?? null,
          receivedByName: authPerson
            ? authPerson.fullName
            : notCollected
            ? 'NOT COLLECTED'
            : 'Guardian',
          receivedByRelationship: authPerson ? authPerson.relationship : '',
        },
        tenantId
      );
      setPassengers((prev) =>
        prev.map((p) => (p.studentId === selectedPax.studentId ? updated : p))
      );
      setHandoverModalOpen(false);
      toast.success(
        notCollected
          ? 'Student flagged NOT COLLECTED and kept safely on bus.'
          : 'Alighting handover confirmed.'
      );
    } catch {
      toast.error('Failed to record alighting handover.');
    }
  }

  async function handleCompleteTrip() {
    if (!id) return;
    const parsedEnd = Number(odometerEnd);
    if (!odometerEnd || Number.isNaN(parsedEnd) || parsedEnd < 0) {
      toast.error('Enter a valid ending odometer reading (km) before completing.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await completeTrip(id, parsedEnd, tenantId);
      if (!res.success) {
        toast.error(res.message || 'Trip failed safeguarding reconciliation.');
        return;
      }
      setTrip(res.trip);
      toast.success('Trip completed and safeguarded.');
    } catch {
      toast.error('Could not complete trip.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReportIncident(e: React.FormEvent) {
    e.preventDefault();
    if (!trip || !incDesc.trim()) return;
    setSubmitting(true);
    try {
      await createTransportIncident(tenantId, {
        branch_id: trip.branch_id,
        tripId: trip.id,
        vehicleId: trip.vehicleId,
        reportedById: profile?.id || 'manifest-runner',
        reportedByName: profile
          ? `${profile.first_name} ${profile.last_name}`.trim()
          : trip.driverName || 'Trip Crew',
        severity: incSeverity,
        type: incType,
        description: incDesc.trim(),
      });
      setIncidentOpen(false);
      setIncDesc('');
      toast.success('Incident reported to transport dispatch.');
    } catch {
      toast.error('Failed to report incident.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading || !trip) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
        Loading trip manifest...
      </div>
    );
  }

  const boardedCount = passengers.filter((p) => p.status === 'BOARDED').length;
  const notCollectedCount = passengers.filter((p) => p.status === 'NOT_COLLECTED').length;
  const stillOnBusCount = boardedCount + notCollectedCount;
  const alightedCount = passengers.filter(
    (p) => p.status === 'ALIGHTED' || p.status === 'RETURNED_TO_SCHOOL'
  ).length;
  const reconciliationValid = stillOnBusCount === 0;
  const isCompleted = trip.status === 'COMPLETED' || trip.status === 'CANCELLED';

  return (
    <div className="space-y-6 pb-28">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/transport/trips">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Live Trips
          </Link>
        </Button>
        <Button size="sm" variant="outline" onClick={() => setIncidentOpen(true)}>
          <AlertTriangle className="mr-1.5 h-4 w-4 text-amber-600" /> Report Incident
        </Button>
      </div>

      <PageHeader
        eyebrow={`${trip.tripType} Trip Manifest`}
        title={trip.routeName || 'Route Manifest'}
        description={`${trip.tripDate} · Vehicle ${trip.vehicleReg || 'Unassigned'} · Driver ${
          trip.driverName || 'Unassigned'
        }${trip.attendantName ? ` · Attendant ${trip.attendantName}` : ''}`}
        actions={
          <StatusBadge
            label={trip.status.replace('_', ' ')}
            tone={
              trip.status === 'COMPLETED'
                ? 'positive'
                : trip.status === 'IN_PROGRESS'
                ? 'caution'
                : trip.status === 'CANCELLED'
                ? 'neutral'
                : 'info'
            }
          />
        }
      />

      {trip.status === 'SCHEDULED' ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <h4 className="font-semibold text-foreground">Ready to Start Trip?</h4>
              <p className="text-xs text-muted-foreground">
                Compliance checks are verified on start. Record starting odometer reading to dispatch.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Input
                aria-label="Start odometer"
                type="number"
                placeholder="Start Odometer (km)"
                value={odometerStart}
                onChange={(e) => setOdometerStart(e.target.value)}
                className="w-44 tabular-nums"
              />
              <Button onClick={() => void handleStartTrip()} disabled={submitting}>
                <Bus className="mr-1.5 h-4 w-4" /> Start Trip
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums text-muted-foreground">
          <span>
            Total: <strong className="text-foreground">{passengers.length}</strong>
          </span>
          <span>
            On Bus: <strong className="text-foreground">{stillOnBusCount}</strong>
          </span>
          <span>
            Alighted / Returned: <strong className="text-foreground">{alightedCount}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {trip.tripType === 'MORNING' && !isCompleted && boardedCount > 0 ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={submitting}
              onClick={() => void handleAlightAllAtSchool()}
              className="whitespace-nowrap shrink-0"
            >
              <School className="mr-1.5 h-4 w-4" /> Arrive at School — Alight All Boarded ({boardedCount})
            </Button>
          ) : null}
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
      </div>

      {viewMode === 'list' ? (
        <Card>
          <CardContent className="p-0">
            <div className="w-full max-w-full overflow-x-auto bg-card">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Stop #</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Student</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Stop &amp; Class</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Handover / Times</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {passengers.map((pax) => (
                    <tr
                      key={pax.id}
                      className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-muted-foreground">
                        #{pax.stopSequence}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-foreground">{pax.studentName}</span>
                          {pax.absentInClass ? (
                            <span className="inline-flex items-center gap-1 rounded bg-destructive/15 px-2 py-0.5 text-[11px] font-medium text-destructive">
                              <AlertTriangle className="h-3 w-3" /> Absent in Class
                            </span>
                          ) : null}
                        </div>
                        <div className="text-xs tabular-nums text-muted-foreground">
                          {pax.admissionNumber}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="font-medium text-foreground">{pax.stopName}</div>
                        {pax.gradeName ? (
                          <div className="text-xs text-muted-foreground">{pax.gradeName}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums text-muted-foreground">
                        {pax.timeBoarded ? <div>Boarded: {pax.timeBoarded}</div> : null}
                        {pax.timeAlighted ? <div>Alighted: {pax.timeAlighted}</div> : null}
                        {pax.receivedByName ? (
                          <div>
                            Handed to: {pax.receivedByName}
                            {pax.receivedByRelationship ? ` (${pax.receivedByRelationship})` : ''}
                          </div>
                        ) : !pax.timeBoarded && !pax.timeAlighted ? (
                          '—'
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge
                          label={pax.status.replace('_', ' ')}
                          tone={PAX_TONE[pax.status]}
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {!isCompleted ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {trip.tripType === 'MORNING' ? (
                              <>
                                <Button
                                  size="sm"
                                  variant={pax.status === 'BOARDED' ? 'default' : 'outline'}
                                  onClick={() => void handleStatusChange(pax.studentId, 'BOARDED')}
                                  className="whitespace-nowrap shrink-0"
                                >
                                  <Check className="mr-1 h-3.5 w-3.5" /> Boarded
                                </Button>
                                <Button
                                  size="sm"
                                  variant={pax.status === 'ABSENT' ? 'destructive' : 'outline'}
                                  onClick={() => void handleStatusChange(pax.studentId, 'ABSENT')}
                                  className="whitespace-nowrap shrink-0"
                                >
                                  <X className="mr-1 h-3.5 w-3.5" /> Absent
                                </Button>
                                {pax.status === 'BOARDED' ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      void handleStatusChange(pax.studentId, 'ALIGHTED', {
                                        receivedByName: 'School Gate Duty Staff',
                                        receivedByRelationship: 'School Reception',
                                      })
                                    }
                                    className="whitespace-nowrap shrink-0"
                                  >
                                    Alighted at School
                                  </Button>
                                ) : null}
                              </>
                            ) : (
                              <>
                                {pax.status === 'PENDING' ? (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => void handleStatusChange(pax.studentId, 'BOARDED')}
                                      className="whitespace-nowrap shrink-0"
                                    >
                                      <Check className="mr-1 h-3.5 w-3.5" /> Board at School
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => void handleStatusChange(pax.studentId, 'ABSENT')}
                                      className="whitespace-nowrap shrink-0"
                                    >
                                      <X className="mr-1 h-3.5 w-3.5" /> Absent
                                    </Button>
                                  </>
                                ) : null}
                                {pax.status === 'BOARDED' ? (
                                  <Button
                                    size="sm"
                                    onClick={() => void openHandoverModal(pax)}
                                    className="whitespace-nowrap shrink-0"
                                  >
                                    Alight / Handover
                                  </Button>
                                ) : null}
                                {pax.status === 'NOT_COLLECTED' ? (
                                  <>
                                    <Button
                                      size="sm"
                                      onClick={() => void openHandoverModal(pax)}
                                      className="whitespace-nowrap shrink-0"
                                    >
                                      Retry Handover
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      onClick={() =>
                                        void handleStatusChange(pax.studentId, 'RETURNED_TO_SCHOOL', {
                                          receivedByName: 'School Matron / Reception',
                                          receivedByRelationship: 'Safe Custody',
                                        })
                                      }
                                      className="whitespace-nowrap shrink-0"
                                    >
                                      Returned to School
                                    </Button>
                                  </>
                                ) : null}
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {passengers.map((pax) => (
            <Card key={pax.id}>
              <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold tabular-nums text-muted-foreground">
                    #{pax.stopSequence}
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-semibold text-foreground">{pax.studentName}</h4>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        ({pax.admissionNumber})
                      </span>
                      {pax.absentInClass ? (
                        <span className="inline-flex items-center gap-1 rounded bg-destructive/15 px-2 py-0.5 text-[11px] font-medium text-destructive">
                          <AlertTriangle className="h-3 w-3" /> Absent in Class
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Stop: <span className="font-medium text-foreground">{pax.stopName}</span>
                      {pax.gradeName ? ` · ${pax.gradeName}` : ''}
                      {pax.timeBoarded ? ` · Boarded ${pax.timeBoarded}` : ''}
                      {pax.timeAlighted ? ` · Alighted ${pax.timeAlighted}` : ''}
                      {pax.receivedByName
                        ? ` · Handed to ${pax.receivedByName}${
                            pax.receivedByRelationship ? ` (${pax.receivedByRelationship})` : ''
                          }`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge label={pax.status.replace('_', ' ')} tone={PAX_TONE[pax.status]} />

                  {!isCompleted ? (
                    trip.tripType === 'MORNING' ? (
                      <>
                        <Button
                          size="sm"
                          variant={pax.status === 'BOARDED' ? 'default' : 'outline'}
                          onClick={() => void handleStatusChange(pax.studentId, 'BOARDED')}
                        >
                          <Check className="mr-1 h-3.5 w-3.5" /> Boarded
                        </Button>
                        <Button
                          size="sm"
                          variant={pax.status === 'ABSENT' ? 'destructive' : 'outline'}
                          onClick={() => void handleStatusChange(pax.studentId, 'ABSENT')}
                        >
                          <X className="mr-1 h-3.5 w-3.5" /> Absent
                        </Button>
                        {pax.status === 'BOARDED' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void handleStatusChange(pax.studentId, 'ALIGHTED', {
                                receivedByName: 'School Gate Duty Staff',
                                receivedByRelationship: 'School Reception',
                              })
                            }
                          >
                            Alighted at School
                          </Button>
                        ) : null}
                      </>
                    ) : (
                      <>
                        {pax.status === 'PENDING' ? (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleStatusChange(pax.studentId, 'BOARDED')}
                            >
                              <Check className="mr-1 h-3.5 w-3.5" /> Board at School
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleStatusChange(pax.studentId, 'ABSENT')}
                            >
                              <X className="mr-1 h-3.5 w-3.5" /> Absent
                            </Button>
                          </>
                        ) : null}
                        {pax.status === 'BOARDED' ? (
                          <Button size="sm" onClick={() => void openHandoverModal(pax)}>
                            Alight / Handover
                          </Button>
                        ) : null}
                        {pax.status === 'NOT_COLLECTED' ? (
                          <>
                            <Button size="sm" onClick={() => void openHandoverModal(pax)}>
                              Retry Handover
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                void handleStatusChange(pax.studentId, 'RETURNED_TO_SCHOOL', {
                                  receivedByName: 'School Matron / Reception',
                                  receivedByRelationship: 'Safe Custody',
                                })
                              }
                            >
                              Returned to School
                            </Button>
                          </>
                        ) : null}
                      </>
                    )
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Bottom Reconciliation Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-card/95 p-4 shadow-lg backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm">
            {!reconciliationValid ? (
              <div className="flex items-center gap-2 font-semibold text-destructive">
                <ShieldAlert className="h-5 w-5 shrink-0" />
                <span>
                  Reconciliation check: {stillOnBusCount} child(ren) still boarded or uncollected on bus.
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span>All students safely alighted or returned to school.</span>
              </div>
            )}
          </div>

          {!isCompleted ? (
            <div className="flex items-center gap-2">
              <Input
                aria-label="End odometer"
                type="number"
                placeholder="End Odo (km)"
                value={odometerEnd}
                onChange={(e) => setOdometerEnd(e.target.value)}
                className="w-36 tabular-nums"
              />
              <Button
                onClick={() => void handleCompleteTrip()}
                disabled={!reconciliationValid || submitting}
              >
                Complete &amp; Reconcile
              </Button>
            </div>
          ) : (
            <span className="text-xs font-medium tabular-nums text-muted-foreground">
              Completed · Odo {trip.odometerStart ?? '-'} → {trip.odometerEnd ?? '-'} km
            </span>
          )}
        </div>
      </div>

      {/* Guardian Handover Modal */}
      <Dialog open={handoverModalOpen} onOpenChange={setHandoverModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Safeguarding Handover: {selectedPax?.studentName}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-xs text-muted-foreground">
              Verify an authorized pickup person before releasing the student at{' '}
              <span className="font-semibold text-foreground">{selectedPax?.stopName}</span>.
            </p>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Authorized Pickup Persons ({authorizedList.length})
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setAddingGuardian((v) => !v)}
                >
                  <UserPlus className="mr-1 h-3.5 w-3.5" />
                  {addingGuardian ? 'Hide Form' : 'Add Authorized Person'}
                </Button>
              </div>

              {addingGuardian ? (
                <form
                  onSubmit={handleAddAuthorizedInline}
                  className="space-y-2.5 rounded-lg border border-border bg-muted/20 p-3"
                >
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      placeholder="Full Name"
                      value={newAuthName}
                      onChange={(e) => setNewAuthName(e.target.value)}
                      required
                    />
                    <Input
                      placeholder="Relationship (e.g. Aunt)"
                      value={newAuthRel}
                      onChange={(e) => setNewAuthRel(e.target.value)}
                      required
                    />
                    <Input
                      placeholder="National ID / Passport"
                      value={newAuthIdNum}
                      onChange={(e) => setNewAuthIdNum(e.target.value)}
                      required
                    />
                    <Input
                      placeholder="Phone (+254...)"
                      value={newAuthPhone}
                      onChange={(e) => setNewAuthPhone(e.target.value)}
                    />
                  </div>
                  <Button type="submit" size="sm">
                    Save &amp; List Person
                  </Button>
                </form>
              ) : null}

              {authorizedList.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  No authorized pickup persons registered for this student yet. Add one above or keep child on bus if guardian is absent.
                </div>
              ) : (
                authorizedList.map((auth) => (
                  <div
                    key={auth.id}
                    className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-foreground">
                        {auth.fullName} ({auth.relationship})
                      </p>
                      <p className="text-xs tabular-nums text-muted-foreground">
                        ID: {auth.idNumber} · {auth.phone}
                      </p>
                    </div>
                    <Button size="sm" onClick={() => void confirmAlight(auth)}>
                      Release to Guardian
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
          <DialogFooter className="flex sm:justify-between">
            <Button
              variant="destructive"
              onClick={() => void confirmAlight(undefined, true)}
            >
              Not Collected (Keep on Bus)
            </Button>
            <Button variant="outline" onClick={() => setHandoverModalOpen(false)}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* In-Trip Incident Modal */}
      <Dialog open={incidentOpen} onOpenChange={setIncidentOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Report In-Trip Incident</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleReportIncident} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="trip-inc-type">Type</Label>
                <Select value={incType} onValueChange={(v) => setIncType(v as IncidentType)}>
                  <SelectTrigger id="trip-inc-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DELAY">Delay</SelectItem>
                    <SelectItem value="BREAKDOWN">Breakdown</SelectItem>
                    <SelectItem value="BEHAVIOUR">Behaviour</SelectItem>
                    <SelectItem value="LOST_CHILD">Lost Child</SelectItem>
                    <SelectItem value="ACCIDENT">Accident</SelectItem>
                    <SelectItem value="OTHER">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="trip-inc-sev">Severity</Label>
                <Select
                  value={incSeverity}
                  onValueChange={(v) => setIncSeverity(v as IncidentSeverity)}
                >
                  <SelectTrigger id="trip-inc-sev">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LOW">Low</SelectItem>
                    <SelectItem value="MEDIUM">Medium</SelectItem>
                    <SelectItem value="HIGH">High</SelectItem>
                    <SelectItem value="CRITICAL">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="trip-inc-desc">Details</Label>
              <Textarea
                id="trip-inc-desc"
                rows={4}
                placeholder="Describe what happened..."
                value={incDesc}
                onChange={(e) => setIncDesc(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIncidentOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                Submit Incident
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
