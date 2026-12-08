import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowDown,
  ArrowUp,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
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
import {
  createRoute,
  createRouteSchedule,
  createRouteStop,
  deleteRoute,
  deleteRouteSchedule,
  deleteRouteStop,
  listRouteSchedules,
  listRouteStops,
  reorderRouteStops,
  updateRoute,
  updateRouteStop,
  upsertStaffTransportCrew,
} from '@/lib/transportApi';
import type { Route, RouteSchedule, RouteStop, TripType } from '@/types/types';

const WEEKDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;

export default function TransportRoutesPage() {
  const workspace = useTransportWorkspace();
  const {
    tenantId,
    routes,
    vehicles,
    crew,
    staffProfiles,
    scopedBranches,
    branchId,
    branchName,
    canManageTransport,
    load,
  } = workspace;

  const [selectedRouteId, setSelectedRouteId] = useState<string>('');
  const [stops, setStops] = useState<RouteStop[]>([]);
  const [schedules, setSchedules] = useState<RouteSchedule[]>([]);
  const [loadingStops, setLoadingStops] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Add Stop quick form state
  const [stopName, setStopName] = useState('');
  const [landmark, setLandmark] = useState('');
  const [pickupTime, setPickupTime] = useState('07:00');
  const [dropoffTime, setDropoffTime] = useState('16:00');

  // Edit Stop dialog state
  const [editingStop, setEditingStop] = useState<RouteStop | null>(null);
  const [editStopName, setEditStopName] = useState('');
  const [editStopLandmark, setEditStopLandmark] = useState('');
  const [editPickupTime, setEditPickupTime] = useState('07:00');
  const [editDropoffTime, setEditDropoffTime] = useState('16:00');

  // Route dialog state
  const [routeDialogOpen, setRouteDialogOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState<Route | null>(null);
  const [routeName, setRouteName] = useState('');
  const [routeCode, setRouteCode] = useState('');
  const [routeDesc, setRouteDesc] = useState('');
  const [routeBranchId, setRouteBranchId] = useState('');
  const [routeVehicleId, setRouteVehicleId] = useState('');
  const [routeDriverId, setRouteDriverId] = useState('');
  const [routeAttendantId, setRouteAttendantId] = useState('');
  const [routeActive, setRouteActive] = useState(true);

  // Schedule dialog state
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [schTripType, setSchTripType] = useState<TripType>('MORNING');
  const [schDeparture, setSchDeparture] = useState('06:30');
  const [schDays, setSchDays] = useState<string[]>([
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
  ]);

  const filteredRoutes = useMemo(() => {
    return routes.filter((r) => !branchId || !r.branch_id || r.branch_id === branchId);
  }, [routes, branchId]);

  useEffect(() => {
    if (filteredRoutes.length === 0) {
      setSelectedRouteId('');
      return;
    }
    if (!filteredRoutes.some((r) => r.id === selectedRouteId)) {
      setSelectedRouteId(filteredRoutes[0].id);
    }
  }, [filteredRoutes, selectedRouteId]);

  const loadDetails = useCallback(
    async (routeId: string) => {
      if (!routeId) return;
      setLoadingStops(true);
      try {
        const [sList, schList] = await Promise.all([
          listRouteStops(routeId, tenantId),
          listRouteSchedules(routeId, tenantId),
        ]);
        setStops(sList);
        setSchedules(schList);
      } catch {
        toast.error('Could not load route stops and schedules.');
      } finally {
        setLoadingStops(false);
      }
    },
    [tenantId]
  );

  useEffect(() => {
    if (selectedRouteId) {
      void loadDetails(selectedRouteId);
    } else {
      setStops([]);
      setSchedules([]);
    }
  }, [selectedRouteId, loadDetails]);

  const selectedRoute = filteredRoutes.find((r) => r.id === selectedRouteId) ?? null;

  const driverOptions = useMemo(() => {
    const existingDrivers = crew
      .filter((c) => c.role === 'DRIVER' && c.status === 'ACTIVE')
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
      .filter((c) => (c.role === 'ATTENDANT' || c.role === 'CONDUCTOR') && c.status === 'ACTIVE')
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

  async function resolveRouteCrewId(
    selectedVal: string,
    role: 'DRIVER' | 'ATTENDANT'
  ): Promise<string | null> {
    if (!selectedVal || selectedVal === 'none') return null;
    if (selectedVal.startsWith('staff:')) {
      const staffId = selectedVal.replace('staff:', '');
      const staff = staffProfiles.find((s) => s.id === staffId);
      if (!staff) return null;
      const ensured = await upsertStaffTransportCrew(tenantId, {
        branch_id: routeBranchId || null,
        staffId: staff.id,
        name: `${staff.first_name} ${staff.last_name}`.trim(),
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
      return ensured.id;
    }
    return selectedVal;
  }

  function resolveCrewName(id: string | null): string | null {
    if (!id) return null;
    const foundCrew = crew.find((c) => c.id === id || c.staffId === id);
    if (foundCrew) return foundCrew.name;
    const foundStaff = staffProfiles.find((s) => s.id === id);
    return foundStaff ? `${foundStaff.first_name} ${foundStaff.last_name}`.trim() : null;
  }

  function openNewRouteDialog() {
    setEditingRoute(null);
    setRouteName('');
    setRouteCode('');
    setRouteDesc('');
    setRouteBranchId(branchId || scopedBranches[0]?.id || '');
    setRouteVehicleId(vehicles[0]?.id || '');
    setRouteDriverId(driverOptions[0]?.value || '');
    setRouteAttendantId(attendantOptions[0]?.value || '');
    setRouteActive(true);
    setRouteDialogOpen(true);
  }

  function openEditRouteDialog(route: Route) {
    setEditingRoute(route);
    setRouteName(route.name);
    setRouteCode(route.code);
    setRouteDesc(route.description);
    setRouteBranchId(route.branch_id || '');
    setRouteVehicleId(route.defaultVehicleId || '');
    setRouteDriverId(route.defaultDriverId || '');
    setRouteAttendantId(route.defaultAttendantId || '');
    setRouteActive(route.is_active);
    setRouteDialogOpen(true);
  }

  async function handleSaveRoute(e: React.FormEvent) {
    e.preventDefault();
    if (!routeName.trim() || !routeCode.trim()) {
      toast.error('Route name and code are required.');
      return;
    }
    setSubmitting(true);
    try {
      const [resolvedDriverId, resolvedAttendantId] = await Promise.all([
        resolveRouteCrewId(routeDriverId, 'DRIVER'),
        resolveRouteCrewId(routeAttendantId, 'ATTENDANT'),
      ]);
      const payload = {
        name: routeName.trim(),
        code: routeCode.trim().toUpperCase(),
        description: routeDesc.trim(),
        branch_id: routeBranchId || null,
        defaultVehicleId: routeVehicleId || null,
        defaultDriverId: resolvedDriverId,
        defaultAttendantId: resolvedAttendantId,
        is_active: routeActive,
      };
      if (editingRoute) {
        await updateRoute(tenantId, editingRoute.id, payload);
        toast.success('Route updated.');
      } else {
        const created = await createRoute(tenantId, payload);
        setSelectedRouteId(created.id);
        toast.success('Route created.');
      }
      setRouteDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save route.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteRoute(route: Route) {
    setSubmitting(true);
    try {
      await deleteRoute(tenantId, route.id);
      toast.success(`Route ${route.code} deleted.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete route.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddStop(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRouteId || !stopName.trim()) return;
    setSubmitting(true);
    try {
      await createRouteStop(
        selectedRouteId,
        {
          name: stopName.trim(),
          landmark: landmark.trim(),
          sequenceOrder: stops.length + 1,
          pickupTime,
          dropoffTime,
          lat: null,
          lng: null,
        },
        tenantId
      );
      toast.success('Stop added to route timeline.');
      setStopName('');
      setLandmark('');
      await loadDetails(selectedRouteId);
    } catch {
      toast.error('Failed to add route stop.');
    } finally {
      setSubmitting(false);
    }
  }

  function openEditStopDialog(stop: RouteStop) {
    setEditingStop(stop);
    setEditStopName(stop.name);
    setEditStopLandmark(stop.landmark);
    setEditPickupTime(stop.pickupTime);
    setEditDropoffTime(stop.dropoffTime);
  }

  async function handleSaveStopEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRouteId || !editingStop || !editStopName.trim()) return;
    setSubmitting(true);
    try {
      await updateRouteStop(
        selectedRouteId,
        editingStop.id,
        {
          name: editStopName.trim(),
          landmark: editStopLandmark.trim(),
          pickupTime: editPickupTime,
          dropoffTime: editDropoffTime,
        },
        tenantId
      );
      setEditingStop(null);
      toast.success('Stop updated.');
      await loadDetails(selectedRouteId);
    } catch {
      toast.error('Failed to update stop.');
    } finally {
      setSubmitting(false);
    }
  }

  async function moveStop(index: number, direction: 'up' | 'down') {
    const newStops = [...stops];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= newStops.length) return;
    const temp = newStops[index];
    newStops[index] = newStops[targetIdx];
    newStops[targetIdx] = temp;
    const ids = newStops.map((s) => s.id);
    try {
      const updated = await reorderRouteStops(selectedRouteId, ids, tenantId);
      setStops(updated);
      toast.success('Stop sequence reordered.');
    } catch {
      toast.error('Could not reorder stops.');
    }
  }

  async function handleDeleteStop(stopId: string) {
    try {
      await deleteRouteStop(selectedRouteId, stopId, tenantId);
      toast.success('Stop removed.');
      await loadDetails(selectedRouteId);
    } catch {
      toast.error('Failed to remove stop.');
    }
  }

  function toggleDay(day: string) {
    setSchDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  }

  async function handleAddSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRouteId || schDays.length === 0) {
      toast.error('Select at least one operating weekday.');
      return;
    }
    setSubmitting(true);
    try {
      await createRouteSchedule(
        selectedRouteId,
        {
          tripType: schTripType,
          departureTime: schDeparture,
          days: schDays,
        },
        tenantId
      );
      setScheduleDialogOpen(false);
      toast.success('Schedule added.');
      await loadDetails(selectedRouteId);
    } catch {
      toast.error('Could not save schedule.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteSchedule(scheduleId: string) {
    try {
      await deleteRouteSchedule(selectedRouteId, scheduleId, tenantId);
      toast.success('Schedule removed.');
      await loadDetails(selectedRouteId);
    } catch {
      toast.error('Failed to delete schedule.');
    }
  }

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Routes &amp; Ordered Stops"
      description="Configure school trunk routes, default fleet/crew assignments, ordered stops, and departure schedules."
      actions={
        canManageTransport ? (
          <Button onClick={openNewRouteDialog} className="whitespace-nowrap shrink-0">
            <Plus className="mr-1.5 h-4 w-4" /> New Route
          </Button>
        ) : null
      }
    >
      <div className="space-y-6">
        {/* Routes Table List View */}
        <Card>
          <CardHeader className="border-b border-border pb-3">
            <CardTitle className="text-base">Configured Routes ({filteredRoutes.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {filteredRoutes.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No transport routes configured for this branch yet.
              </div>
            ) : (
              <div className="w-full max-w-full overflow-x-auto bg-card">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Code</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Route Name</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Branch</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Default Bus</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Driver</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                      {canManageTransport ? (
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRoutes.map((route) => {
                      const active = route.id === selectedRouteId;
                      const defaultVeh = vehicles.find((v) => v.id === route.defaultVehicleId);
                      const driverDisplay = resolveCrewName(route.defaultDriverId);
                      return (
                        <tr
                          key={route.id}
                          onClick={() => setSelectedRouteId(route.id)}
                          className={`cursor-pointer border-b border-border/60 last:border-0 transition-colors ${
                            active ? 'bg-primary/5' : 'hover:bg-muted/40'
                          }`}
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-primary">
                            {route.code}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-foreground">{route.name}</p>
                            {route.description ? (
                              <p className="max-w-md truncate text-xs text-muted-foreground">
                                {route.description}
                              </p>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                            {branchName(route.branch_id)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums text-foreground">
                            {defaultVeh
                              ? `${defaultVeh.registrationNumber} (${defaultVeh.capacity})`
                              : 'Unassigned'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                            {driverDisplay || 'Unassigned'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <StatusBadge
                              label={route.is_active ? 'Active' : 'Inactive'}
                              tone={route.is_active ? 'positive' : 'neutral'}
                            />
                          </td>
                          {canManageTransport ? (
                            <td
                              className="whitespace-nowrap px-4 py-3 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => openEditRouteDialog(route)}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive"
                                  disabled={submitting}
                                  onClick={() => void handleDeleteRoute(route)}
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

        {selectedRoute ? (
          <div className="space-y-6">
            <Card>
              <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      {selectedRoute.name} ({selectedRoute.code})
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Bus:{' '}
                      {vehicles.find((v) => v.id === selectedRoute.defaultVehicleId)
                        ?.registrationNumber || 'Unassigned'}{' '}
                      · Driver: {resolveCrewName(selectedRoute.defaultDriverId) || 'Unassigned'} ·
                      Attendant: {resolveCrewName(selectedRoute.defaultAttendantId) || 'None'}
                    </p>
                  </div>
                </div>
                {canManageTransport ? (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEditRouteDialog(selectedRoute)}
                    >
                      <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit Route
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive hover:bg-destructive/10"
                      disabled={submitting}
                      onClick={() => void handleDeleteRoute(selectedRoute)}
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {/* Ordered Stops Table List View */}
            <Card>
              <CardHeader className="border-b border-border pb-4">
                <CardTitle className="text-base">Ordered Stops List ({stops.length})</CardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Set morning pickup times, afternoon dropoff times, and exact stop order.
                </p>
              </CardHeader>
              <CardContent className="p-0">
                {loadingStops ? (
                  <div className="py-8 text-center text-sm text-muted-foreground">
                    Loading stop timeline...
                  </div>
                ) : (
                  <>
                    {stops.length === 0 ? (
                      <div className="py-6 text-center text-sm text-muted-foreground">
                        No stops added yet. Add the first pickup/dropoff stop below.
                      </div>
                    ) : (
                      <div className="w-full max-w-full overflow-x-auto bg-card">
                        <table className="w-full min-w-max text-sm">
                          <thead>
                            <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                              <th className="whitespace-nowrap px-4 py-3 font-medium">Order</th>
                              <th className="whitespace-nowrap px-4 py-3 font-medium">Stop Name</th>
                              <th className="whitespace-nowrap px-4 py-3 font-medium">Landmark</th>
                              <th className="whitespace-nowrap px-4 py-3 font-medium">Morning Pickup</th>
                              <th className="whitespace-nowrap px-4 py-3 font-medium">Afternoon Dropoff</th>
                              {canManageTransport ? (
                                <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                              ) : null}
                            </tr>
                          </thead>
                          <tbody>
                            {stops.map((stop, idx) => (
                              <tr
                                key={stop.id}
                                className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                              >
                                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold tabular-nums text-primary">
                                  #{stop.sequenceOrder}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 font-semibold text-foreground">
                                  {stop.name}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                  {stop.landmark || '—'}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-foreground">
                                  {stop.pickupTime}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-foreground">
                                  {stop.dropoffTime}
                                </td>
                                {canManageTransport ? (
                                  <td className="whitespace-nowrap px-4 py-3 text-right">
                                    <div className="inline-flex items-center gap-1">
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        aria-label={`Edit ${stop.name}`}
                                        onClick={() => openEditStopDialog(stop)}
                                      >
                                        <Pencil className="h-4 w-4" />
                                      </Button>
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        aria-label={`Move ${stop.name} up`}
                                        onClick={() => void moveStop(idx, 'up')}
                                        disabled={idx === 0}
                                      >
                                        <ArrowUp className="h-4 w-4" />
                                      </Button>
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        aria-label={`Move ${stop.name} down`}
                                        onClick={() => void moveStop(idx, 'down')}
                                        disabled={idx === stops.length - 1}
                                      >
                                        <ArrowDown className="h-4 w-4" />
                                      </Button>
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        aria-label={`Delete ${stop.name}`}
                                        className="text-destructive"
                                        onClick={() => void handleDeleteStop(stop.id)}
                                      >
                                        <Trash2 className="h-4 w-4" />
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

                    {canManageTransport ? (
                      <form
                        onSubmit={handleAddStop}
                        className="grid gap-3 border-t border-border p-4 sm:grid-cols-12"
                      >
                        <div className="sm:col-span-4">
                          <Label htmlFor="stop-name" className="sr-only">
                            Stop Name
                          </Label>
                          <Input
                            id="stop-name"
                            placeholder="Stop Name"
                            value={stopName}
                            onChange={(e) => setStopName(e.target.value)}
                            required
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <Label htmlFor="stop-landmark" className="sr-only">
                            Landmark
                          </Label>
                          <Input
                            id="stop-landmark"
                            placeholder="Landmark"
                            value={landmark}
                            onChange={(e) => setLandmark(e.target.value)}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <Label htmlFor="stop-pickup" className="sr-only">
                            Pickup Time
                          </Label>
                          <Input
                            id="stop-pickup"
                            type="time"
                            aria-label="Pickup time"
                            value={pickupTime}
                            onChange={(e) => setPickupTime(e.target.value)}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <Label htmlFor="stop-dropoff" className="sr-only">
                            Dropoff Time
                          </Label>
                          <Input
                            id="stop-dropoff"
                            type="time"
                            aria-label="Dropoff time"
                            value={dropoffTime}
                            onChange={(e) => setDropoffTime(e.target.value)}
                          />
                        </div>
                        <div className="sm:col-span-1">
                          <Button
                            type="submit"
                            disabled={submitting}
                            className="w-full whitespace-nowrap"
                            title="Add Stop"
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                      </form>
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>

            {/* Schedules Table List View */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
                <CardTitle className="text-base">Morning &amp; Afternoon Schedules</CardTitle>
                {canManageTransport ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSchTripType('MORNING');
                      setSchDeparture('06:30');
                      setScheduleDialogOpen(true);
                    }}
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Schedule
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent className="p-0">
                {schedules.length === 0 ? (
                  <div className="py-6 text-center text-sm text-muted-foreground">
                    No operating schedules added for this route.
                  </div>
                ) : (
                  <div className="w-full max-w-full overflow-x-auto bg-card">
                    <table className="w-full min-w-max text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Direction</th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Departure Time</th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Operating Days</th>
                          {canManageTransport ? (
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                          ) : null}
                        </tr>
                      </thead>
                      <tbody>
                        {schedules.map((sch) => (
                          <tr
                            key={sch.id}
                            className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                          >
                            <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                              {sch.tripType}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 tabular-nums text-foreground">
                              {sch.departureTime}
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {sch.days.join(', ')}
                            </td>
                            {canManageTransport ? (
                              <td className="whitespace-nowrap px-4 py-3 text-right">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 text-destructive"
                                  onClick={() => void handleDeleteSchedule(sch.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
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
          </div>
        ) : null}
      </div>

      {/* Add / Edit Route Dialog */}
      <Dialog open={routeDialogOpen} onOpenChange={setRouteDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingRoute ? 'Edit Route' : 'Create Transport Route'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveRoute} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="route-name">Route Name</Label>
                <Input
                  id="route-name"
                  placeholder="Westlands & Lavington Express"
                  value={routeName}
                  onChange={(e) => setRouteName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="route-code">Route Code</Label>
                <Input
                  id="route-code"
                  placeholder="WST-01"
                  value={routeCode}
                  onChange={(e) => setRouteCode(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="route-desc">Coverage &amp; Notes</Label>
              <Input
                id="route-desc"
                placeholder="Morning and afternoon trunk route..."
                value={routeDesc}
                onChange={(e) => setRouteDesc(e.target.value)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="route-branch">Branch</Label>
                <Select
                  value={routeBranchId || 'none'}
                  onValueChange={(v) => setRouteBranchId(v === 'none' ? '' : v)}
                >
                  <SelectTrigger id="route-branch">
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
              <div className="space-y-1.5">
                <Label htmlFor="route-veh">Default Vehicle</Label>
                <Select
                  value={routeVehicleId || 'none'}
                  onValueChange={(v) => setRouteVehicleId(v === 'none' ? '' : v)}
                >
                  <SelectTrigger id="route-veh">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {vehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.registrationNumber} ({v.capacity} seats)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="route-drv">Default Driver (Staff)</Label>
                <Select
                  value={routeDriverId || 'none'}
                  onValueChange={(v) => setRouteDriverId(v === 'none' ? '' : v)}
                >
                  <SelectTrigger id="route-drv">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {driverOptions.map((d) => (
                      <SelectItem key={d.value} value={d.value}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="route-att">Default Attendant (Staff)</Label>
                <Select
                  value={routeAttendantId || 'none'}
                  onValueChange={(v) => setRouteAttendantId(v === 'none' ? '' : v)}
                >
                  <SelectTrigger id="route-att">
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
            </div>
            <p className="text-xs text-muted-foreground">
              Drivers and attendants are pulled from active Staff Accounts and transport crew credentials.
            </p>
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <Label htmlFor="route-active">Route Active for Trip Generation</Label>
              <Switch id="route-active" checked={routeActive} onCheckedChange={setRouteActive} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRouteDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Saving...' : editingRoute ? 'Update Route' : 'Create Route'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Stop Dialog */}
      <Dialog open={Boolean(editingStop)} onOpenChange={(o) => !o && setEditingStop(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Stop Details</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveStopEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-stop-name">Stop Name</Label>
              <Input
                id="edit-stop-name"
                value={editStopName}
                onChange={(e) => setEditStopName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-stop-landmark">Landmark</Label>
              <Input
                id="edit-stop-landmark"
                value={editStopLandmark}
                onChange={(e) => setEditStopLandmark(e.target.value)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-pickup">Morning Pickup Time</Label>
                <Input
                  id="edit-pickup"
                  type="time"
                  value={editPickupTime}
                  onChange={(e) => setEditPickupTime(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-dropoff">Afternoon Dropoff Time</Label>
                <Input
                  id="edit-dropoff"
                  type="time"
                  value={editDropoffTime}
                  onChange={(e) => setEditDropoffTime(e.target.value)}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingStop(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                Save Stop
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Schedule Dialog */}
      <Dialog open={scheduleDialogOpen} onOpenChange={setScheduleDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Operating Schedule</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddSchedule} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sch-type">Trip Type</Label>
                <Select value={schTripType} onValueChange={(v) => setSchTripType(v as TripType)}>
                  <SelectTrigger id="sch-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MORNING">Morning Pickup</SelectItem>
                    <SelectItem value="AFTERNOON">Afternoon Dropoff</SelectItem>
                    <SelectItem value="BOTH">Both</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sch-time">Departure Time</Label>
                <Input
                  id="sch-time"
                  type="time"
                  value={schDeparture}
                  onChange={(e) => setSchDeparture(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Operating Weekdays</Label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((day) => {
                  const selected = schDays.includes(day);
                  return (
                    <Button
                      key={day}
                      type="button"
                      size="sm"
                      variant={selected ? 'default' : 'outline'}
                      onClick={() => toggleDay(day)}
                    >
                      {day.slice(0, 3)}
                    </Button>
                  );
                })}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setScheduleDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                Add Schedule
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </TransportWorkspaceShell>
  );
}
