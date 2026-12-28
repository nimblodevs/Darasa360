import { useState, useEffect, useCallback } from 'react';
import { Users, Plus, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from '@/components/ui/sheet';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { listTransportEnrolments, createTransportEnrolment } from '@/lib/transportApi';
import type { TransportEnrolment, EnrolmentStatus } from '@/types/types';

export default function TransportEnrolmentsPage() {
  const workspace = useTransportWorkspace();
  const { tenantId, routes, vehicles, settings } = workspace;

  const [enrolments, setEnrolments] = useState<TransportEnrolment[]>([]);
  const [filter, setFilter] = useState<string>('ACTIVE');
  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [studentName, setStudentName] = useState('');
  const studentId = 'stu-' + Math.random().toString(36).slice(2, 6);
  const [selectedRouteId, setSelectedRouteId] = useState('');
  const [notes, setNotes] = useState('');

  const loadEnrolments = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listTransportEnrolments(tenantId);
      setEnrolments(data);
    } catch {
      toast.error('Could not load enrolments.');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void loadEnrolments();
  }, [loadEnrolments]);

  const selectedRoute = routes.find((r) => r.id === selectedRouteId);
  const assignedCount = enrolments.filter((e) => e.routeId === selectedRouteId && e.status === 'ACTIVE').length;
  const targetVehicle = vehicles.find((v) => v.id === selectedRoute?.defaultVehicleId) || vehicles[0];
  const maxCapacity = (targetVehicle?.capacity || 30) + (settings?.defaultSeatBuffer || 2);
  const isRouteFull = assignedCount >= maxCapacity;

  async function handleEnrol(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRouteId) {
      toast.error('Please select a route.');
      return;
    }
    const status: EnrolmentStatus = isRouteFull ? 'WAITING_LIST' : 'ACTIVE';

    try {
      await createTransportEnrolment(tenantId, {
        studentId,
        studentName,
        routeId: selectedRouteId,
        routeName: selectedRoute?.name || 'Selected Route',
        stopId: 'stop-1',
        stopName: 'Main Terminal',
        status,
        enrolmentDate: new Date().toISOString().slice(0, 10),
        endDate: null,
        notes,
      });
      toast.success(status === 'WAITING_LIST' ? 'Route is at capacity. Added to Waiting List.' : 'Student successfully enrolled in transport.');
      setDrawerOpen(false);
      setStudentName('');
      setNotes('');
      await loadEnrolments();
    } catch {
      toast.error('Failed to create enrolment.');
    }
  }

  const filtered = enrolments.filter((e) => filter === 'ALL' || e.status === filter);
  const filters = ['ACTIVE', 'WAITING_LIST', 'SUSPENDED', 'ENDED', 'ALL'];

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Student Transport Enrolments"
      description="Manage active route assignments, live vehicle seat capacities, and waiting lists."
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            {filters.map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  filter === f
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground'
                }`}
              >
                {f.replace('_', ' ')}
              </button>
            ))}
          </div>

          <Button onClick={() => setDrawerOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Enrol Student
          </Button>
        </div>

        {loading ? (
          <div className="text-center py-12 text-sm text-muted-foreground">Loading enrolments...</div>
        ) : filtered.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center p-12 text-center">
              <Users className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <h3 className="font-semibold text-foreground">No student enrolments found</h3>
              <p className="text-xs text-muted-foreground mt-1">Click 'Enrol Student' to assign a student to a route and stop.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((enr) => (
              <Card key={enr.id}>
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold text-foreground">{enr.studentName}</h3>
                      <p className="text-xs text-muted-foreground">{enr.routeName}</p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        enr.status === 'ACTIVE'
                          ? 'bg-emerald-500/10 text-emerald-600'
                          : enr.status === 'WAITING_LIST'
                          ? 'bg-amber-500/10 text-amber-600'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {enr.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-muted-foreground pt-2 border-t border-border">
                    <p>Stop: <span className="font-medium text-foreground">{enr.stopName}</span></p>
                    <p>Enrolled: <span className="font-medium text-foreground">{enr.enrolmentDate}</span></p>
                    {enr.notes && <p className="italic">{enr.notes}</p>}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
            <SheetHeader>
              <SheetTitle>Enrol Student in Transport</SheetTitle>
            </SheetHeader>
            <form onSubmit={handleEnrol} className="space-y-4 py-6">
              <div className="space-y-2">
                <Label>Student Full Name</Label>
                <Input
                  placeholder="e.g. Makena Njeri"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label>Select Route & Stop</Label>
                <Select value={selectedRouteId} onValueChange={setSelectedRouteId} required>
                  <SelectTrigger><SelectValue placeholder="Choose route..." /></SelectTrigger>
                  <SelectContent>
                    {routes.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name} ({r.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedRouteId && (
                <div className={`rounded-lg p-3 text-xs flex items-center gap-2 ${isRouteFull ? 'bg-amber-500/10 text-amber-700' : 'bg-emerald-500/10 text-emerald-700'}`}>
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>
                    Route Capacity: {assignedCount} / {maxCapacity} seats filled.{' '}
                    <strong>{isRouteFull ? 'Route is full. Submission will add student to Waiting List.' : 'Seats available.'}</strong>
                  </span>
                </div>
              )}

              <div className="space-y-2">
                <Label>Special Notes / Requirements</Label>
                <Input
                  placeholder="e.g. Morning pick up only"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <SheetFooter className="pt-4">
                <Button type="submit" className="w-full">
                  {isRouteFull ? 'Add to Waiting List' : 'Confirm Enrolment'}
                </Button>
              </SheetFooter>
            </form>
          </SheetContent>
        </Sheet>
      </div>
    </TransportWorkspaceShell>
  );
}
