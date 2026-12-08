import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Bus,
  Calendar,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  XCircle,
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
import { useAuth } from '@/contexts/AuthContext';
import {
  cancelTrip,
  createTransportTrip,
  generateTransportTrips,
  listTransportTrips,
  upsertStaffTransportCrew,
} from '@/lib/transportApi';
import type { TransportTrip, TripStatus } from '@/types/types';

const TRIP_STATUS_TONE: Record<TripStatus, BadgeTone> = {
  SCHEDULED: 'info',
  IN_PROGRESS: 'caution',
  COMPLETED: 'positive',
  CANCELLED: 'neutral',
};

export default function TransportTripsPage() {
  const workspace = useTransportWorkspace();
  const {
    tenantId,
    routes,
    vehicles,
    crew,
    staffProfiles,
    branchId,
    canManageTransport,
    load,
  } = workspace;
  const { profile } = useAuth();

  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [statusFilter, setStatusFilter] = useState<'ALL' | TripStatus>('ALL');
  const [myTripsOnly, setMyTripsOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [trips, setTrips] = useState<TransportTrip[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Ad-hoc trip dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [tripRouteId, setTripRouteId] = useState('');
  const [tripType, setTripType] = useState<'MORNING' | 'AFTERNOON'>('MORNING');
  const [tripVehicleId, setTripVehicleId] = useState('');
  const [tripDriverId, setTripDriverId] = useState('');
  const [tripAttendantId, setTripAttendantId] = useState('');

  const loadTrips = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listTransportTrips(tenantId, { date, status: statusFilter });
      setTrips(data);
    } catch {
      toast.error('Could not load trips.');
    } finally {
      setLoading(false);
    }
  }, [tenantId, date, statusFilter]);

  useEffect(() => {
    void loadTrips();
  }, [loadTrips]);

  const profileId = profile?.id;
  const myCrewIds = useMemo(() => {
    const ids = new Set<string>();
    if (profileId) {
      ids.add(profileId);
      crew.filter((c) => c.staffId === profileId).forEach((c) => ids.add(c.id));
    }
    return ids;
  }, [crew, profileId]);

  const myAssignedCount = useMemo(
    () =>
      trips.filter(
        (t) =>
          (!branchId || !t.branch_id || t.branch_id === branchId) &&
          (myCrewIds.has(t.driverId) || (t.attendantId ? myCrewIds.has(t.attendantId) : false))
      ).length,
    [trips, branchId, myCrewIds]
  );

  // Default drivers/attendants to "My Assigned Trips" when they don't manage fleet dispatch
  useEffect(() => {
    if (!canManageTransport && myAssignedCount > 0) {
      setMyTripsOnly(true);
    }
  }, [canManageTransport, myAssignedCount]);

  const filteredTrips = useMemo(
    () =>
      trips.filter((t) => {
        if (branchId && t.branch_id && t.branch_id !== branchId) return false;
        if (
          myTripsOnly &&
          !myCrewIds.has(t.driverId) &&
          !(t.attendantId && myCrewIds.has(t.attendantId))
        ) {
          return false;
        }
        return true;
      }),
    [trips, branchId, myTripsOnly, myCrewIds]
  );

  const driverOptions = useMemo(() => {
    const existingDrivers = crew
      .filter((c) => c.role === 'DRIVER')
      .map((c) => ({ value: c.id, label: c.name, staffId: c.staffId }));
    const linkedStaffIds = new Set(existingDrivers.map((d) => d.staffId).filter(Boolean));
    const extraStaff = staffProfiles
      .filter((s) => !linkedStaffIds.has(s.id))
      .map((s) => ({
        value: `staff:${s.id}`,
        label: `${s.first_name} ${s.last_name} (Staff)`,
        staffId: s.id,
      }));
    return [...existingDrivers, ...extraStaff];
  }, [crew, staffProfiles]);

  const attendantOptions = useMemo(() => {
    const existingAttendants = crew
      .filter((c) => c.role === 'ATTENDANT' || c.role === 'CONDUCTOR')
      .map((c) => ({ value: c.id, label: `${c.name} (${c.role})`, staffId: c.staffId }));
    const linkedStaffIds = new Set(existingAttendants.map((a) => a.staffId).filter(Boolean));
    const extraStaff = staffProfiles
      .filter((s) => !linkedStaffIds.has(s.id))
      .map((s) => ({
        value: `staff:${s.id}`,
        label: `${s.first_name} ${s.last_name} (Staff)`,
        staffId: s.id,
      }));
    return [...existingAttendants, ...extraStaff];
  }, [crew, staffProfiles]);

  async function resolveCrewSelection(
    selectedVal: string,
    role: 'DRIVER' | 'ATTENDANT'
  ): Promise<{ id: string; name: string } | null> {
    if (!selectedVal || selectedVal === 'none') return null;
    if (selectedVal.startsWith('staff:')) {
      const staffId = selectedVal.replace('staff:', '');
      const staff = staffProfiles.find((s) => s.id === staffId);
      if (!staff) return null;
      const fullName = `${staff.first_name} ${staff.last_name}`.trim();
      const ensured = await upsertStaffTransportCrew(tenantId, {
        branch_id: branchId || null,
        staffId: staff.id,
        name: fullName,
        phone: '',
        role,
        licenceNo: null,
        licenceClass: null,
        licenceExpiry: null,
        psvBadgeNo: null,
        psvExpiry: null,
        goodConductExpiry: null,
        status: 'ACTIVE',
      });
      return { id: ensured.id, name: ensured.name };
    }
    const member = crew.find((c) => c.id === selectedVal);
    return member ? { id: member.id, name: member.name } : null;
  }

  async function handleGenerate() {
    setSubmitting(true);
    try {
      const res = await generateTransportTrips(tenantId, date);
      toast.success(
        res.generatedCount > 0
          ? `Generated ${res.generatedCount} trips for ${date}.`
          : `All scheduled trips for ${date} already exist.`
      );
      await Promise.all([loadTrips(), load()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate trips.');
    } finally {
      setSubmitting(false);
    }
  }

  function openAdhocDialog() {
    const firstRoute = routes.find((r) => r.is_active) || routes[0];
    setTripRouteId(firstRoute?.id ?? '');
    setTripType('MORNING');
    setTripVehicleId(firstRoute?.defaultVehicleId || vehicles[0]?.id || '');
    setTripDriverId(firstRoute?.defaultDriverId || driverOptions[0]?.value || '');
    setTripAttendantId(firstRoute?.defaultAttendantId || '');
    setCreateOpen(true);
  }

  async function handleCreateTrip(e: React.FormEvent) {
    e.preventDefault();
    if (!tripRouteId || !tripVehicleId || !tripDriverId) {
      toast.error('Select a route, vehicle, and driver.');
      return;
    }
    setSubmitting(true);
    try {
      const selectedRoute = routes.find((r) => r.id === tripRouteId);
      const selectedVehicle = vehicles.find((v) => v.id === tripVehicleId);
      const resolvedDriver = await resolveCrewSelection(tripDriverId, 'DRIVER');
      const resolvedAttendant = await resolveCrewSelection(tripAttendantId, 'ATTENDANT');
      if (!resolvedDriver) {
        toast.error('Select a valid driver.');
        return;
      }
      await createTransportTrip(tenantId, {
        branch_id: selectedRoute?.branch_id ?? null,
        routeId: tripRouteId,
        routeName: selectedRoute?.name,
        tripDate: date,
        tripType,
        vehicleId: tripVehicleId,
        vehicleReg: selectedVehicle?.registrationNumber,
        driverId: resolvedDriver.id,
        driverName: resolvedDriver.name,
        attendantId: resolvedAttendant?.id ?? null,
        attendantName: resolvedAttendant?.name ?? null,
        status: 'SCHEDULED',
        odometerStart: null,
        odometerEnd: null,
      });
      setCreateOpen(false);
      toast.success('Ad-hoc trip scheduled.');
      await Promise.all([loadTrips(), load()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not schedule trip.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelTrip(tripId: string) {
    setSubmitting(true);
    try {
      await cancelTrip(tripId, tenantId);
      toast.success('Trip cancelled.');
      await loadTrips();
    } catch {
      toast.error('Could not cancel trip.');
    } finally {
      setSubmitting(false);
    }
  }

  const filters: Array<'ALL' | TripStatus> = [
    'ALL',
    'SCHEDULED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
  ];

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Live Trips &amp; Boarding"
      description="Generate daily morning and afternoon runs, filter driver assignments, and launch live boarding manifests."
      actions={
        canManageTransport ? (
          <Button variant="outline" onClick={openAdhocDialog} className="whitespace-nowrap shrink-0">
            <Plus className="mr-1.5 h-4 w-4" /> New Trip
          </Button>
        ) : null
      }
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Calendar className="h-5 w-5 text-primary" />
            <div className="space-y-1">
              <Label htmlFor="trip-date" className="text-xs font-medium text-muted-foreground">
                Dispatch Date
              </Label>
              <Input
                id="trip-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-auto"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => void loadTrips()} disabled={loading}>
              <RefreshCw className="mr-1.5 h-4 w-4" /> Refresh
            </Button>
            {canManageTransport ? (
              <Button onClick={() => void handleGenerate()} disabled={submitting}>
                <Bus className="mr-1.5 h-4 w-4" /> Generate Trips for Date
              </Button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {filters.map((f) => (
              <Button
                key={f}
                type="button"
                size="sm"
                variant={statusFilter === f ? 'default' : 'outline'}
                onClick={() => setStatusFilter(f)}
                className="whitespace-nowrap shrink-0"
              >
                {f.replace('_', ' ')}
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              variant={myTripsOnly ? 'default' : 'outline'}
              onClick={() => setMyTripsOnly((prev) => !prev)}
              aria-pressed={myTripsOnly}
              className="whitespace-nowrap shrink-0"
            >
              <UserCheck className="mr-1.5 h-3.5 w-3.5" />
              My Assigned Trips{myAssignedCount > 0 ? ` (${myAssignedCount})` : ''}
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

        {loading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Loading trip manifests...
          </div>
        ) : filteredTrips.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center p-12 text-center">
              <Bus className="mb-3 h-10 w-10 text-muted-foreground/50" />
              <h3 className="font-semibold text-foreground">No trips found for {date}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Click &ldquo;Generate Trips for Date&rdquo; to initialize scheduled morning and afternoon runs.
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
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Direction</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Route</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Vehicle</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Driver &amp; Attendant</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Compliance</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Passengers</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTrips.map((trip) => {
                      const veh = vehicles.find((v) => v.id === trip.vehicleId);
                      const isNonCompliant = veh?.complianceStatus === 'EXPIRED';
                      return (
                        <tr
                          key={trip.id}
                          className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                        >
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="text-xs font-semibold uppercase tracking-wider text-primary">
                              {trip.tripType}
                            </div>
                            <div className="text-xs tabular-nums text-muted-foreground">
                              {trip.tripDate}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-semibold text-foreground">
                            {trip.routeName}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-foreground">
                            {trip.vehicleReg || 'Unassigned'}
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-foreground">{trip.driverName || 'Unassigned'}</div>
                            <div className="text-xs text-muted-foreground">
                              Attendant: {trip.attendantName || 'None'}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            {isNonCompliant ? (
                              <StatusBadge label="EXPIRED DOCS" tone="critical" />
                            ) : (
                              <StatusBadge label="COMPLIANT" tone="positive" />
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-foreground">
                            {trip.passengerCount} students
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <StatusBadge
                              label={trip.status.replace('_', ' ')}
                              tone={TRIP_STATUS_TONE[trip.status]}
                            />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {canManageTransport && trip.status === 'SCHEDULED' ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="whitespace-nowrap shrink-0 text-muted-foreground hover:text-destructive"
                                  onClick={() => void handleCancelTrip(trip.id)}
                                >
                                  <XCircle className="mr-1 h-3.5 w-3.5" /> Cancel
                                </Button>
                              ) : null}
                              <Button asChild size="sm" className="whitespace-nowrap shrink-0">
                                <Link to={`/transport/trips/${trip.id}`}>Open Manifest</Link>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTrips.map((trip) => {
              const veh = vehicles.find((v) => v.id === trip.vehicleId);
              const isNonCompliant = veh?.complianceStatus === 'EXPIRED';
              return (
                <Card key={trip.id} className="transition-colors hover:border-primary/40">
                  <CardContent className="space-y-4 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                          {trip.tripType} · {trip.tripDate}
                        </p>
                        <h3 className="mt-0.5 font-semibold text-foreground">{trip.routeName}</h3>
                      </div>
                      <StatusBadge
                        label={trip.status.replace('_', ' ')}
                        tone={TRIP_STATUS_TONE[trip.status]}
                      />
                    </div>

                    {isNonCompliant ? (
                      <div className="flex items-center gap-2 rounded-md bg-destructive/10 px-2.5 py-1.5 text-xs font-medium text-destructive">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                        <span>Assigned vehicle has expired compliance docs</span>
                      </div>
                    ) : null}

                    <div className="space-y-1 text-xs text-muted-foreground">
                      <p>
                        Vehicle:{' '}
                        <span className="font-medium text-foreground">
                          {trip.vehicleReg || 'Unassigned'}
                        </span>
                      </p>
                      <p>
                        Driver:{' '}
                        <span className="font-medium text-foreground">
                          {trip.driverName || 'Unassigned'}
                        </span>
                      </p>
                      <p>
                        Attendant:{' '}
                        <span className="font-medium text-foreground">
                          {trip.attendantName || 'None'}
                        </span>
                      </p>
                      <p className="tabular-nums">
                        Manifest:{' '}
                        <span className="font-medium text-foreground">
                          {trip.passengerCount} students
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                      {canManageTransport && trip.status === 'SCHEDULED' ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => void handleCancelTrip(trip.id)}
                        >
                          <XCircle className="mr-1 h-3.5 w-3.5" /> Cancel
                        </Button>
                      ) : (
                        <span />
                      )}
                      <Button asChild size="sm">
                        <Link to={`/transport/trips/${trip.id}`}>Open Manifest</Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Ad-hoc Trip ({date})</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateTrip} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="adhoc-route">Route</Label>
                <Select
                  value={tripRouteId}
                  onValueChange={(val) => {
                    setTripRouteId(val);
                    const rte = routes.find((r) => r.id === val);
                    if (rte?.defaultVehicleId) setTripVehicleId(rte.defaultVehicleId);
                    if (rte?.defaultDriverId) setTripDriverId(rte.defaultDriverId);
                    if (rte?.defaultAttendantId) setTripAttendantId(rte.defaultAttendantId);
                  }}
                >
                  <SelectTrigger id="adhoc-route">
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
                <Label htmlFor="adhoc-type">Trip Direction</Label>
                <Select
                  value={tripType}
                  onValueChange={(v) => setTripType(v as 'MORNING' | 'AFTERNOON')}
                >
                  <SelectTrigger id="adhoc-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MORNING">Morning Pickup</SelectItem>
                    <SelectItem value="AFTERNOON">Afternoon Dropoff</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="adhoc-veh">Vehicle</Label>
                <Select value={tripVehicleId} onValueChange={setTripVehicleId}>
                  <SelectTrigger id="adhoc-veh">
                    <SelectValue placeholder="Select bus" />
                  </SelectTrigger>
                  <SelectContent>
                    {vehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.registrationNumber} ({v.complianceStatus})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="adhoc-drv">Driver (Staff)</Label>
                <Select value={tripDriverId} onValueChange={setTripDriverId}>
                  <SelectTrigger id="adhoc-drv">
                    <SelectValue placeholder="Select driver" />
                  </SelectTrigger>
                  <SelectContent>
                    {driverOptions.map((d) => (
                      <SelectItem key={d.value} value={d.value}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adhoc-att">Bus Attendant (Staff, Optional)</Label>
              <Select
                value={tripAttendantId || 'none'}
                onValueChange={(v) => setTripAttendantId(v === 'none' ? '' : v)}
              >
                <SelectTrigger id="adhoc-att">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {attendantOptions.map((a) => (
                    <SelectItem key={a.value} value={a.value}>
                      {a.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                Schedule Trip
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </TransportWorkspaceShell>
  );
}
