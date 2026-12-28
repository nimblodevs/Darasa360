import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Bus, Calendar, Play, CheckCircle2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { listTransportTrips, generateTransportTrips } from '@/lib/transportApi';
import type { TransportTrip } from '@/types/types';

export default function TransportTripsPage() {
  const workspace = useTransportWorkspace();
  const { tenantId } = workspace;

  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [trips, setTrips] = useState<TransportTrip[]>([]);
  const [loading, setLoading] = useState(false);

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

  async function handleGenerate() {
    try {
      const res = await generateTransportTrips(tenantId, date);
      toast.success(`Generated ${res.generatedCount} trips for ${date}.`);
      await loadTrips();
    } catch {
      toast.error('Failed to generate trips.');
    }
  }

  const filters = ['ALL', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED'];

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Live Trips & Dispatch"
      description="Monitor daily morning and afternoon dispatch manifests, passenger attendance, and safeguarding handovers."
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-border bg-card p-4">
          <div className="flex items-center gap-3">
            <Calendar className="h-5 w-5 text-primary" />
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Select Date</label>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-auto"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => void loadTrips()}>
              <RefreshCw className="mr-2 h-4 w-4" /> Refresh
            </Button>
            <Button onClick={() => void handleGenerate()}>
              <Bus className="mr-2 h-4 w-4" /> Generate Trips for Date
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => setStatusFilter(f)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === f
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground'
              }`}
            >
              {f.replace('_', ' ')}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center py-12 text-sm text-muted-foreground">Loading trip manifests...</div>
        ) : trips.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center p-12 text-center">
              <Bus className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <h3 className="font-semibold text-foreground">No trips found for {date}</h3>
              <p className="text-xs text-muted-foreground mt-1">Click 'Generate Trips for Date' to initialize active route dispatches.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {trips.map((trip) => (
              <Card key={trip.id} className="hover:border-primary/50 transition-colors">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-primary/10 text-primary">
                        {trip.tripType}
                      </span>
                      <h3 className="font-semibold text-foreground mt-2">{trip.routeName}</h3>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        trip.status === 'COMPLETED'
                          ? 'bg-emerald-500/10 text-emerald-600'
                          : trip.status === 'IN_PROGRESS'
                          ? 'bg-amber-500/10 text-amber-600'
                          : 'bg-blue-500/10 text-blue-600'
                      }`}
                    >
                      {trip.status === 'COMPLETED' ? <CheckCircle2 className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      {trip.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-muted-foreground">
                    <p>Vehicle: <span className="font-medium text-foreground">{trip.vehicleReg || 'Unassigned'}</span></p>
                    <p>Driver: <span className="font-medium text-foreground">{trip.driverName || 'Unassigned'}</span></p>
                    <p>Attendant: <span className="font-medium text-foreground">{trip.attendantName || 'None'}</span></p>
                    <p>Passengers: <span className="font-medium text-foreground">{trip.passengerCount} students</span></p>
                  </div>

                  <div className="pt-2 border-t border-border flex justify-end">
                    <Button asChild size="sm">
                      <Link to={`/transport/trips/${trip.id}`}>
                        Open Manifest Runner
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </TransportWorkspaceShell>
  );
}
