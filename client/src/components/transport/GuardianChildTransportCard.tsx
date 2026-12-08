import { useCallback, useEffect, useState } from 'react';
import { Bus, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  createTransportChangeRequest,
  getParentChildTransport,
  listRouteStops,
  listTransportRoutes,
} from '@/lib/transportApi';
import type {
  ChangeRequestType,
  Route,
  RouteStop,
  TransportAuthorizedPerson,
  TransportEnrolment,
} from '@/types/types';

interface GuardianChildTransportCardProps {
  studentId: string;
  studentName: string;
  tenantId: string;
  guardianId: string;
  guardianName: string;
}

export function GuardianChildTransportCard({
  studentId,
  studentName,
  tenantId,
  guardianId,
  guardianName,
}: GuardianChildTransportCardProps) {
  const [enrolment, setEnrolment] = useState<TransportEnrolment | null>(null);
  const [tripStatus, setTripStatus] = useState('No active trip today');
  const [authorizedPersons, setAuthorizedPersons] = useState<TransportAuthorizedPerson[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [stops, setStops] = useState<RouteStop[]>([]);
  const [loading, setLoading] = useState(true);

  const [requestOpen, setRequestOpen] = useState(false);
  const [reqType, setReqType] = useState<ChangeRequestType>('STOP_CHANGE');
  const [targetRouteId, setTargetRouteId] = useState('');
  const [targetStopId, setTargetStopId] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [childTransport, routeList] = await Promise.all([
        getParentChildTransport(studentId, tenantId),
        listTransportRoutes(tenantId),
      ]);
      setEnrolment(childTransport.enrolment);
      setTripStatus(childTransport.tripStatus);
      setAuthorizedPersons(childTransport.authorizedPersons);
      setRoutes(routeList.filter((r) => r.is_active));
      setTargetRouteId(childTransport.enrolment?.routeId || routeList[0]?.id || '');
    } catch {
      // silent fallback when module not enabled
    } finally {
      setLoading(false);
    }
  }, [studentId, tenantId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!targetRouteId) {
      setStops([]);
      setTargetStopId('');
      return;
    }
    let active = true;
    listRouteStops(targetRouteId, tenantId)
      .then((sList) => {
        if (!active) return;
        setStops(sList);
        setTargetStopId(sList[0]?.id ?? '');
      })
      .catch(() => {
        if (active) setStops([]);
      });
    return () => {
      active = false;
    };
  }, [targetRouteId, tenantId]);

  async function handleSubmitChange(e: React.FormEvent) {
    e.preventDefault();
    if (!reason.trim()) return;
    const selectedRoute = routes.find((r) => r.id === targetRouteId);
    const selectedStop = stops.find((s) => s.id === targetStopId);
    const requestedDetails =
      reqType === 'CANCELLATION'
        ? 'Cancel Transport Enrolment'
        : `${selectedRoute?.name || 'Route'}${selectedStop ? ` · ${selectedStop.name}` : ''}`;

    setSubmitting(true);
    try {
      await createTransportChangeRequest(tenantId, {
        studentId,
        studentName,
        requestedById: guardianId,
        requestedByName: guardianName,
        type: reqType,
        currentDetails: enrolment
          ? `${enrolment.routeName} · ${enrolment.stopName}`
          : 'Not enrolled',
        requestedDetails,
        targetRouteId: reqType === 'CANCELLATION' ? null : targetRouteId || null,
        targetStopId: reqType === 'CANCELLATION' ? null : targetStopId || null,
        reason: reason.trim(),
      });
      toast.success('Transport change request sent to school dispatch.');
      setRequestOpen(false);
      setReason('');
    } catch {
      toast.error('Failed to submit transport request.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card id="transport" className="rounded-2xl border-border/80 bg-card shadow-xs">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border/60 px-5 py-4">
        <div className="flex items-center gap-2">
          <Bus className="h-4 w-4 text-primary" />
          <CardTitle className="text-base">School transport</CardTitle>
        </div>
        <Button size="sm" variant="outline" onClick={() => setRequestOpen(true)}>
          {enrolment ? 'Request route / stop change' : 'Request transport enrolment'}
        </Button>
      </CardHeader>

      <CardContent className="space-y-4 p-5">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading school transport status...</p>
        ) : enrolment ? (
          <>
            <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">{enrolment.routeName}</p>
                <p className="text-xs text-muted-foreground">
                  Assigned Stop:{' '}
                  <span className="font-medium text-foreground">{enrolment.stopName}</span>
                </p>
                <p className="text-xs text-primary">Today&apos;s Status: {tripStatus}</p>
              </div>
              <StatusBadge
                label={enrolment.status.replace('_', ' ')}
                tone={enrolment.status === 'ACTIVE' ? 'positive' : 'caution'}
              />
            </div>

            {authorizedPersons.length > 0 ? (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  Authorized Afternoon Pickup Guardians
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {authorizedPersons.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-lg border border-border/70 bg-muted/15 px-3 py-2 text-xs"
                    >
                      <p className="font-medium text-foreground">
                        {p.fullName} ({p.relationship})
                      </p>
                      <p className="tabular-nums text-muted-foreground">
                        ID {p.idNumber} · {p.phone}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {studentName} is not currently enrolled on a school bus route. Use the button above to request enrolment.
          </p>
        )}
      </CardContent>

      <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Request School Transport Change</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmitChange} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="par-tr-type">Request Type</Label>
              <Select value={reqType} onValueChange={(v) => setReqType(v as ChangeRequestType)}>
                <SelectTrigger id="par-tr-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {enrolment ? (
                    <>
                      <SelectItem value="STOP_CHANGE">Change Boarding / Dropoff Stop</SelectItem>
                      <SelectItem value="ROUTE_CHANGE">Switch Route</SelectItem>
                      <SelectItem value="CANCELLATION">Cancel Transport Service</SelectItem>
                    </>
                  ) : (
                    <SelectItem value="NEW_ENROLMENT">New Transport Enrolment</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            {reqType !== 'CANCELLATION' ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="par-tr-route">Route</Label>
                  <Select value={targetRouteId} onValueChange={setTargetRouteId}>
                    <SelectTrigger id="par-tr-route">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {routes.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="par-tr-stop">Stop</Label>
                  <Select value={targetStopId} onValueChange={setTargetStopId}>
                    <SelectTrigger id="par-tr-stop">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {stops.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name} ({s.pickupTime})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="par-tr-reason">Reason</Label>
              <Textarea
                id="par-tr-reason"
                rows={3}
                placeholder="Share pickup details or reason for change..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRequestOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Sending...' : 'Submit Request'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
