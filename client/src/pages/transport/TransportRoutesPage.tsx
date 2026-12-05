import { useState, useEffect, useCallback } from 'react';
import { Plus, ArrowUp, ArrowDown, Trash2, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  listRouteStops,
  createRouteStop,
  deleteRouteStop,
  reorderRouteStops,
  listRouteSchedules,
} from '@/lib/transportApi';
import type { RouteStop, RouteSchedule } from '@/types/types';

export default function TransportRoutesPage() {
  const workspace = useTransportWorkspace();
  const { routes } = workspace;

  const [selectedRouteId, setSelectedRouteId] = useState<string>('');
  const [stops, setStops] = useState<RouteStop[]>([]);
  const [schedules, setSchedules] = useState<RouteSchedule[]>([]);
  const [loadingStops, setLoadingStops] = useState(false);

  const [stopName, setStopName] = useState('');
  const [landmark, setLandmark] = useState('');
  const pickupTime = '07:00';
  const dropoffTime = '16:00';

  useEffect(() => {
    if (routes.length > 0 && !selectedRouteId) {
      setSelectedRouteId(routes[0].id);
    }
  }, [routes, selectedRouteId]);

  const loadDetails = useCallback(async (routeId: string) => {
    if (!routeId) return;
    setLoadingStops(true);
    try {
      const [sList, schList] = await Promise.all([
        listRouteStops(routeId),
        listRouteSchedules(routeId),
      ]);
      setStops(sList);
      setSchedules(schList);
    } catch {
      toast.error('Could not load route details.');
    } finally {
      setLoadingStops(false);
    }
  }, []);

  useEffect(() => {
    if (selectedRouteId) {
      void loadDetails(selectedRouteId);
    }
  }, [selectedRouteId, loadDetails]);

  const selectedRoute = routes.find((r) => r.id === selectedRouteId);

  async function handleAddStop(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRouteId) return;
    try {
      await createRouteStop(selectedRouteId, {
        name: stopName,
        landmark,
        sequenceOrder: stops.length + 1,
        pickupTime,
        dropoffTime,
        lat: null,
        lng: null,
      });
      toast.success('Stop added to route timeline.');
      setStopName('');
      setLandmark('');
      await loadDetails(selectedRouteId);
    } catch {
      toast.error('Failed to add route stop.');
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
      const updated = await reorderRouteStops(selectedRouteId, ids);
      setStops(updated);
      toast.success('Stop sequence reordered.');
    } catch {
      toast.error('Could not reorder stops.');
    }
  }

  async function handleDeleteStop(stopId: string) {
    try {
      await deleteRouteStop(selectedRouteId, stopId);
      toast.success('Stop removed.');
      await loadDetails(selectedRouteId);
    } catch {
      toast.error('Failed to remove stop.');
    }
  }

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Routes & Ordered Stops"
      description="Manage trunk routes, sequential stop timelines, and departure schedules."
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Routes</h3>
          </div>
          <div className="space-y-2">
            {routes.map((route) => {
              const active = route.id === selectedRouteId;
              return (
                <div
                  key={route.id}
                  onClick={() => setSelectedRouteId(route.id)}
                  className={`cursor-pointer rounded-lg border p-4 transition-colors ${
                    active
                      ? 'border-primary bg-primary/5 shadow-xs'
                      : 'border-border bg-card hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-muted text-muted-foreground">
                        {route.code}
                      </span>
                      <h4 className="font-semibold text-foreground mt-1.5">{route.name}</h4>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground line-clamp-2">{route.description}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {selectedRoute ? (
            <>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-4 border-b border-border">
                  <div>
                    <CardTitle className="text-base">{selectedRoute.name} · Ordered Stops Timeline</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">Adjust stop pickup times and sequence order for route manifests.</p>
                  </div>
                </CardHeader>
                <CardContent className="p-6 space-y-6">
                  {loadingStops ? (
                    <div className="text-center py-8 text-sm text-muted-foreground">Loading stop timeline...</div>
                  ) : (
                    <div className="space-y-3">
                      {stops.map((stop, idx) => (
                        <div key={stop.id} className="flex items-center justify-between rounded-lg border border-border p-3.5 bg-muted/20">
                          <div className="flex items-center gap-3">
                            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                              {stop.sequenceOrder}
                            </span>
                            <div>
                              <h4 className="text-sm font-semibold text-foreground">{stop.name}</h4>
                              <p className="text-xs text-muted-foreground">{stop.landmark} · Pickup: {stop.pickupTime} / Dropoff: {stop.dropoffTime}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button size="icon" variant="ghost" onClick={() => void moveStop(idx, 'up')} disabled={idx === 0}>
                              <ArrowUp className="h-4 w-4" />
                            </Button>
                            <Button size="icon" variant="ghost" onClick={() => void moveStop(idx, 'down')} disabled={idx === stops.length - 1}>
                              <ArrowDown className="h-4 w-4" />
                            </Button>
                            <Button size="icon" variant="ghost" className="text-destructive" onClick={() => void handleDeleteStop(stop.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}

                      <form onSubmit={handleAddStop} className="grid gap-3 pt-4 border-t border-border sm:grid-cols-4">
                        <Input
                          placeholder="Stop Name"
                          value={stopName}
                          onChange={(e) => setStopName(e.target.value)}
                          required
                          className="sm:col-span-2"
                        />
                        <Input
                          placeholder="Landmark"
                          value={landmark}
                          onChange={(e) => setLandmark(e.target.value)}
                        />
                        <Button type="submit">
                          <Plus className="mr-1 h-4 w-4" /> Add Stop
                        </Button>
                      </form>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-4 border-b border-border">
                  <CardTitle className="text-base">Morning & Afternoon Schedules</CardTitle>
                </CardHeader>
                <CardContent className="p-6 space-y-4">
                  {schedules.map((sch) => (
                    <div key={sch.id} className="flex items-center justify-between rounded-lg border border-border p-3 bg-muted/10">
                      <div className="flex items-center gap-3">
                        <Clock className="h-4 w-4 text-primary" />
                        <div>
                          <p className="text-sm font-medium text-foreground">{sch.tripType} Departure at {sch.departureTime}</p>
                          <p className="text-xs text-muted-foreground">{sch.days.join(', ')}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          ) : (
            <div className="text-center py-16 text-sm text-muted-foreground">Select a route to inspect stops and schedules.</div>
          )}
        </div>
      </div>
    </TransportWorkspaceShell>
  );
}
