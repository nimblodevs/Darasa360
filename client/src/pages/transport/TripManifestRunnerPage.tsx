import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Check, X, ShieldAlert, Bus, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageContainer } from '@/components/common/PageContainer';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  getTransportTrip,
  getTripPickupList,
  startTrip,
  updateTripPassenger,
  completeTrip,
} from '@/lib/transportApi';
import type { TransportTrip, TripPassenger, TransportAuthorizedPerson } from '@/types/types';

export default function TripManifestRunnerPage() {
  const { id } = useParams<{ id: string }>();
  const [trip, setTrip] = useState<TransportTrip | null>(null);
  const [passengers, setPassengers] = useState<TripPassenger[]>([]);
  const [loading, setLoading] = useState(true);
  const [odometer, setOdometer] = useState<string>('');
  const [selectedPax, setSelectedPax] = useState<TripPassenger | null>(null);
  const [handoverModalOpen, setHandoverModalOpen] = useState(false);
  const [authorizedList, setAuthorizedList] = useState<TransportAuthorizedPerson[]>([]);

  const loadData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const t = await getTransportTrip(id);
      const p = await getTripPickupList(id);
      setTrip(t);
      setPassengers(p);
      if (t?.odometerStart) setOdometer(String(t.odometerStart));
    } catch {
      toast.error('Could not load trip manifest.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleStartTrip() {
    if (!id) return;
    try {
      const updated = await startTrip(id, odometer ? Number(odometer) : undefined);
      setTrip(updated);
      toast.success('Trip started successfully.');
    } catch {
      toast.error('Failed to start trip.');
    }
  }

  async function handleStatusChange(studentId: string, status: TripPassenger['status']) {
    if (!id) return;
    try {
      const updated = await updateTripPassenger(id, studentId, { status });
      setPassengers((prev) => prev.map((p) => (p.studentId === studentId ? updated : p)));
      toast.success(`Passenger marked as ${status.toLowerCase()}`);
    } catch {
      toast.error('Could not update passenger status.');
    }
  }

  function openHandoverModal(pax: TripPassenger) {
    setSelectedPax(pax);
    setAuthorizedList([
      {
        id: 'auth-1',
        tenant_id: 'tenant-1',
        studentId: pax.studentId,
        fullName: 'David Kamau',
        relationship: 'Father',
        idNumber: '28192831',
        phone: '+254722112233',
        isPrimary: true,
      },
      {
        id: 'auth-2',
        tenant_id: 'tenant-1',
        studentId: pax.studentId,
        fullName: 'Sarah Kamau',
        relationship: 'Mother',
        idNumber: '29381920',
        phone: '+254733445566',
        isPrimary: false,
      },
    ]);
    setHandoverModalOpen(true);
  }

  async function confirmAlight(authPerson?: TransportAuthorizedPerson, notCollected = false) {
    if (!id || !selectedPax) return;
    const status = notCollected ? 'NOT_COLLECTED' : 'ALIGHTED';
    try {
      const updated = await updateTripPassenger(id, selectedPax.studentId, {
        status,
        receivedByName: authPerson ? authPerson.fullName : notCollected ? 'NOT COLLECTED' : 'Self',
        receivedByRelationship: authPerson ? authPerson.relationship : '',
      });
      setPassengers((prev) => prev.map((p) => (p.studentId === selectedPax.studentId ? updated : p)));
      setHandoverModalOpen(false);
      toast.success(notCollected ? 'Student marked not collected (Kept on bus)' : 'Alighting handover confirmed.');
    } catch {
      toast.error('Failed to record alighting handover.');
    }
  }

  async function handleCompleteTrip() {
    if (!id) return;
    const endOdo = Number(odometer) + 25;
    try {
      const res = await completeTrip(id, endOdo);
      if (!res.success) {
        toast.error(res.message);
        return;
      }
      setTrip(res.trip);
      toast.success('Trip completed and reconciled successfully.');
    } catch {
      toast.error('Could not complete trip.');
    }
  }

  if (loading || !trip) {
    return (
      <PageContainer>
        <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">Loading trip manifest...</div>
      </PageContainer>
    );
  }

  const boardedCount = passengers.filter((p) => p.status === 'BOARDED').length;
  const accountedCount = passengers.filter((p) => p.status === 'ALIGHTED' || p.status === 'RETURNED_TO_SCHOOL').length;
  const reconciliationValid = boardedCount === accountedCount;

  return (
    <PageContainer>
      <div className="space-y-6 pb-24">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/transport/trips">
              <ArrowLeft className="mr-2 h-4 w-4" /> Back to Trips
            </Link>
          </Button>
        </div>

        <PageHeader
          title={`Trip Manifest: ${trip.routeName}`}
          description={`${trip.tripType} trip on ${trip.tripDate} · Vehicle: ${trip.vehicleReg || 'Unassigned'}`}
          actions={
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                  trip.status === 'COMPLETED'
                    ? 'bg-emerald-500/10 text-emerald-600'
                    : 'bg-amber-500/10 text-amber-600'
                }`}
              >
                {trip.status}
              </span>
            </div>
          }
        />

        {trip.status === 'SCHEDULED' && (
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <h4 className="font-semibold text-foreground">Ready to Start Trip?</h4>
                <p className="text-xs text-muted-foreground">Record starting odometer reading to begin live tracking and passenger check-in.</p>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  placeholder="Start Odometer (km)"
                  value={odometer}
                  onChange={(e) => setOdometer(e.target.value)}
                  className="w-44"
                />
                <Button onClick={() => void handleStartTrip()}>
                  <Bus className="mr-2 h-4 w-4" /> Start Trip
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="space-y-4">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Passenger Stops Sequence</h3>
          {passengers.map((pax) => (
            <Card key={pax.id} className="border-border">
              <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted font-bold text-muted-foreground text-xs">
                    #{pax.stopSequence}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-foreground">{pax.studentName}</h4>
                      <span className="text-xs text-muted-foreground">({pax.admissionNumber})</span>
                      {pax.absentInClass && (
                        <span className="inline-flex items-center gap-1 rounded bg-destructive/15 px-2 py-0.5 text-[10px] font-medium text-destructive">
                          <AlertTriangle className="h-3 w-3" /> Absent in Class — Do Not Expect
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">Stop: <span className="font-medium text-foreground">{pax.stopName}</span> · Grade: {pax.gradeName || 'Standard'}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      pax.status === 'BOARDED'
                        ? 'bg-blue-500/10 text-blue-600 font-semibold'
                        : pax.status === 'ALIGHTED'
                        ? 'bg-emerald-500/10 text-emerald-600'
                        : pax.status === 'ABSENT' || pax.status === 'NOT_COLLECTED'
                        ? 'bg-destructive/10 text-destructive'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {pax.status.replace('_', ' ')}
                  </span>

                  {trip.tripType === 'MORNING' ? (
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
                    </>
                  ) : (
                    <>
                      {pax.status === 'BOARDED' && (
                        <Button size="sm" onClick={() => openHandoverModal(pax)}>
                          Alight / Handover
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-card/95 backdrop-blur-md p-4 shadow-lg">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              {!reconciliationValid ? (
                <div className="flex items-center gap-2 text-destructive font-semibold text-xs sm:text-sm">
                  <ShieldAlert className="h-5 w-5 shrink-0" />
                  <span>Reconciliation Warning: {boardidCountDiff(boardedCount, accountedCount)} child(ren) still boarded on bus.</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-emerald-600 font-medium text-xs sm:text-sm">
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  <span>Reconciliation complete: All boarded children successfully accounted for.</span>
                </div>
              )}
            </div>

            {trip.status !== 'COMPLETED' && (
              <Button onClick={() => void handleCompleteTrip()} disabled={!reconciliationValid}>
                Complete Trip & Reconcile
              </Button>
            )}
          </div>
        </div>

        <Dialog open={handoverModalOpen} onOpenChange={setHandoverModalOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Safeguarding Alighting Handover: {selectedPax?.studentName}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <p className="text-xs text-muted-foreground">
                Verify authorised pickup person before releasing student at <span className="font-semibold text-foreground">{selectedPax?.stopName}</span>.
              </p>

              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Authorised Guardians & Persons</label>
                {authorizedList.map((auth) => (
                  <div key={auth.id} className="flex items-center justify-between rounded-lg border border-border p-3 bg-muted/20">
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-foreground">{auth.fullName} ({auth.relationship})</p>
                      <p className="text-xs text-muted-foreground">ID No: {auth.idNumber} · Phone: {auth.phone}</p>
                    </div>
                    <Button size="sm" onClick={() => void confirmAlight(auth)}>
                      Release to Guardian
                    </Button>
                  </div>
                ))}
              </div>
            </div>
            <DialogFooter className="flex sm:justify-between">
              <Button variant="destructive" onClick={() => void confirmAlight(undefined, true)}>
                Not Collected (Keep on Bus)
              </Button>
              <Button variant="outline" onClick={() => setHandoverModalOpen(false)}>
                Cancel
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </PageContainer>
  );
}

function boardidCountDiff(boarded: number, accounted: number): number {
  return Math.max(0, boarded - accounted);
}
