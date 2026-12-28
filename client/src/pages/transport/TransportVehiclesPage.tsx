import { useState, useEffect, useCallback } from 'react';
import { Wrench, Droplet, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  listVehicleDocuments,
  listVehicleMaintenance,
  listVehicleFuel,
} from '@/lib/transportApi';
import type { VehicleDocument, VehicleMaintenance, VehicleFuel } from '@/types/types';

export default function TransportVehiclesPage() {
  const workspace = useTransportWorkspace();
  const { vehicles } = workspace;

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [documents, setDocuments] = useState<VehicleDocument[]>([]);
  const [maintenance, setMaintenance] = useState<VehicleMaintenance[]>([]);
  const [fuelLogs, setFuelLogs] = useState<VehicleFuel[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (vehicles.length > 0 && !selectedVehicleId) {
      setSelectedVehicleId(vehicles[0].id);
    }
  }, [vehicles, selectedVehicleId]);

  const loadSubData = useCallback(async (vehId: string) => {
    if (!vehId) return;
    setLoading(true);
    try {
      const [dList, mList, fList] = await Promise.all([
        listVehicleDocuments(vehId),
        listVehicleMaintenance(vehId),
        listVehicleFuel(vehId),
      ]);
      setDocuments(dList);
      setMaintenance(mList);
      setFuelLogs(fList);
    } catch {
      toast.error('Could not load vehicle maintenance and compliance logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedVehicleId) {
      void loadSubData(selectedVehicleId);
    }
  }, [selectedVehicleId, loadSubData]);

  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId);

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Vehicles & Fleet Logs"
      description="Monitor fleet compliance, NTSA inspection certificates, service schedules, and fuel logs."
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Fleet Vehicles</h3>
          <div className="space-y-2">
            {vehicles.map((veh) => {
              const active = veh.id === selectedVehicleId;
              return (
                <div
                  key={veh.id}
                  onClick={() => setSelectedVehicleId(veh.id)}
                  className={`cursor-pointer rounded-lg border p-4 transition-colors ${
                    active
                      ? 'border-primary bg-primary/5 shadow-xs'
                      : 'border-border bg-card hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-muted text-muted-foreground">
                        {veh.type}
                      </span>
                      <h4 className="font-semibold text-foreground mt-1.5">{veh.registrationNumber}</h4>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        veh.complianceStatus === 'COMPLIANT'
                          ? 'bg-emerald-500/10 text-emerald-600'
                          : veh.complianceStatus === 'EXPIRED'
                          ? 'bg-destructive/10 text-destructive'
                          : 'bg-amber-500/10 text-amber-600'
                      }`}
                    >
                      {veh.complianceStatus}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                    <span>Capacity: {veh.capacity} seats</span>
                    <span>GPS: {veh.gpsDeviceId || 'None'}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {selectedVehicle ? (
            <>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-4 border-b border-border">
                  <div>
                    <CardTitle className="text-base">Compliance Documents & NTSA Inspections</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">Insurance, speed governor, and mandatory inspection certificates.</p>
                  </div>
                </CardHeader>
                <CardContent className="p-6 space-y-4">
                  {loading ? (
                    <div className="text-center py-6 text-sm text-muted-foreground">Loading documents...</div>
                  ) : (
                    <div className="space-y-3">
                      {documents.map((doc) => (
                        <div key={doc.id} className="flex items-center justify-between rounded-lg border border-border p-3.5 bg-muted/20">
                          <div className="flex items-center gap-3">
                            <FileText className="h-4 w-4 text-primary" />
                            <div>
                              <h4 className="text-sm font-semibold text-foreground">{doc.type} · {doc.documentNumber}</h4>
                              <p className="text-xs text-muted-foreground">Issuer: {doc.issuer} · Expires: {doc.expiryDate}</p>
                            </div>
                          </div>
                          <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-600">Valid</span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-4 border-b border-border">
                  <div>
                    <CardTitle className="text-base">Maintenance & Service Schedule</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">Routine service history and repair costs in KES.</p>
                  </div>
                </CardHeader>
                <CardContent className="p-6 space-y-4">
                  {maintenance.map((m) => (
                    <div key={m.id} className="flex items-center justify-between rounded-lg border border-border p-3.5 bg-muted/20">
                      <div className="flex items-center gap-3">
                        <Wrench className="h-4 w-4 text-primary" />
                        <div>
                          <h4 className="text-sm font-semibold text-foreground">{m.title}</h4>
                          <p className="text-xs text-muted-foreground">{m.description} · Cost: KES {(m.cost || 0).toLocaleString()}</p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-muted-foreground">Odo: {m.odometer.toLocaleString()} km</span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-4 border-b border-border">
                  <div>
                    <CardTitle className="text-base">Fuel Consumption Logs</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">Fuel fill-ups, litres, and station receipts.</p>
                  </div>
                </CardHeader>
                <CardContent className="p-6 space-y-4">
                  {fuelLogs.map((f) => (
                    <div key={f.id} className="flex items-center justify-between rounded-lg border border-border p-3.5 bg-muted/20">
                      <div className="flex items-center gap-3">
                        <Droplet className="h-4 w-4 text-primary" />
                        <div>
                          <h4 className="text-sm font-semibold text-foreground">{f.litres} Litres · KES {f.amount.toLocaleString()}</h4>
                          <p className="text-xs text-muted-foreground">{f.station} · Filled by {f.filledBy} on {f.date}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          ) : (
            <div className="text-center py-16 text-sm text-muted-foreground">Select a vehicle from the fleet list.</div>
          )}
        </div>
      </div>
    </TransportWorkspaceShell>
  );
}
