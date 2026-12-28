import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Bus, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { PageContainer } from '@/components/common/PageContainer';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getDriverMyTrips, createTransportIncident } from '@/lib/transportApi';
import type { TransportTrip, IncidentType, IncidentSeverity } from '@/types/types';

export default function DriverMyTripsPage() {
  const [trips, setTrips] = useState<TransportTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [incidentOpen, setIncidentOpen] = useState(false);
  const [incType, setIncType] = useState<IncidentType>('DELAY');
  const [incSeverity, setIncSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [incDesc, setIncDesc] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const data = await getDriverMyTrips('tenant-1');
        setTrips(data);
      } catch {
        toast.error('Could not load assigned trips.');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function handleReportIncident(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createTransportIncident('tenant-1', {
        branch_id: null,
        tripId: trips[0]?.id || null,
        vehicleId: trips[0]?.vehicleId || null,
        reportedById: 'driver-current',
        reportedByName: 'Driver Portal User',
        severity: incSeverity,
        type: incType,
        description: incDesc,
      });
      toast.success('Incident reported to dispatch successfully.');
      setIncidentOpen(false);
      setIncDesc('');
    } catch {
      toast.error('Failed to submit incident report.');
    }
  }

  return (
    <PageContainer>
      <div className="space-y-6">
        <PageHeader
          title="My Assigned Trips"
          description="Mobile-first driver and attendant dispatch portal."
          actions={
            <Button onClick={() => setIncidentOpen(true)} variant="destructive">
              <AlertTriangle className="mr-2 h-4 w-4" /> Report Incident
            </Button>
          }
        />

        {loading ? (
          <div className="text-center py-12 text-sm text-muted-foreground">Loading assigned trips...</div>
        ) : trips.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center p-12 text-center">
              <Bus className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <h3 className="font-semibold text-foreground">No assigned trips for today</h3>
              <p className="text-xs text-muted-foreground mt-1">Check back when dispatch publishes the daily manifest.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {trips.map((trip) => (
              <Card key={trip.id} className="border-primary/30">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-primary/10 text-primary">
                        {trip.tripType}
                      </span>
                      <h3 className="font-semibold text-foreground mt-2">{trip.routeName}</h3>
                    </div>
                    <span className="text-xs font-medium px-2.5 py-0.5 rounded bg-blue-500/10 text-blue-600">
                      {trip.status}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-muted-foreground">
                    <p>Vehicle Reg: <span className="font-medium text-foreground">{trip.vehicleReg}</span></p>
                    <p>Passenger Count: <span className="font-medium text-foreground">{trip.passengerCount} students</span></p>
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

        <Dialog open={incidentOpen} onOpenChange={setIncidentOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Report Safety Incident or Breakdown</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleReportIncident} className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Incident Type</Label>
                <Select value={incType} onValueChange={(v) => setIncType(v as IncidentType)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BREAKDOWN">Vehicle Breakdown</SelectItem>
                    <SelectItem value="ACCIDENT">Accident / Collision</SelectItem>
                    <SelectItem value="DELAY">Traffic / Route Delay</SelectItem>
                    <SelectItem value="BEHAVIOUR">Student Behaviour Issue</SelectItem>
                    <SelectItem value="LOST_CHILD">Lost Child Concern</SelectItem>
                    <SelectItem value="OTHER">Other Safety Matter</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Severity Level</Label>
                <Select value={incSeverity} onValueChange={(v) => setIncSeverity(v as IncidentSeverity)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LOW">Low</SelectItem>
                    <SelectItem value="MEDIUM">Medium</SelectItem>
                    <SelectItem value="HIGH">High</SelectItem>
                    <SelectItem value="CRITICAL">Critical Emergency</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea
                  placeholder="Provide precise details of the incident..."
                  value={incDesc}
                  onChange={(e) => setIncDesc(e.target.value)}
                  rows={4}
                  required
                />
              </div>

              <DialogFooter>
                <Button type="submit">Submit Incident Report</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </PageContainer>
  );
}
