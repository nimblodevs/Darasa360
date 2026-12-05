import { useState, useEffect } from 'react';
import { BarChart3, Truck, Users, AlertTriangle, Download } from 'lucide-react';
import { toast } from 'sonner';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getTransportReports } from '@/lib/transportApi';
import type { TransportReportData } from '@/types/types';

export default function TransportReportsPage() {
  const workspace = useTransportWorkspace();
  const { tenantId } = workspace;

  const [report, setReport] = useState<TransportReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const data = await getTransportReports(tenantId);
        setReport(data);
      } catch {
        toast.error('Could not load transport reports.');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [tenantId]);

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Transport & Safeguarding Reports"
      description="Comprehensive analytics on route occupancy, fleet fuel and maintenance costs in KES, and punctuality."
    >
      <div className="space-y-6">
        <div className="flex justify-end">
          <Button variant="outline" onClick={() => window.print()}>
            <Download className="mr-2 h-4 w-4" /> Export Report PDF
          </Button>
        </div>

        {loading || !report ? (
          <div className="text-center py-12 text-sm text-muted-foreground">Loading transport analytics...</div>
        ) : (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="p-5 flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">Active Enrolments</p>
                    <p className="text-2xl font-bold text-foreground">{report.activeEnrolmentsCount}</p>
                    <p className="text-[11px] text-muted-foreground">{report.waitingListCount} on waiting list</p>
                  </div>
                  <Users className="h-8 w-8 text-primary/80" />
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5 flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">Fleet Compliance</p>
                    <p className="text-2xl font-bold text-foreground">{report.compliantVehicles} / {report.totalVehicles}</p>
                    <p className="text-[11px] text-emerald-600">Compliant NTSA vehicles</p>
                  </div>
                  <Truck className="h-8 w-8 text-primary/80" />
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5 flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">Fuel Spend (KES)</p>
                    <p className="text-2xl font-bold text-foreground">KES {report.totalFuelCostKes.toLocaleString()}</p>
                    <p className="text-[11px] text-muted-foreground">Total term fuel records</p>
                  </div>
                  <BarChart3 className="h-8 w-8 text-primary/80" />
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5 flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">Open Incidents</p>
                    <p className="text-2xl font-bold text-foreground">{report.openIncidentsCount}</p>
                    <p className="text-[11px] text-amber-600">Requires review</p>
                  </div>
                  <AlertTriangle className="h-8 w-8 text-amber-500" />
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Route Occupancy Rates</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {report.routeOccupancy.map((r, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-medium">
                        <span className="text-foreground">{r.routeName}</span>
                        <span className="text-muted-foreground">{r.assignedCount} / {r.capacity} seats ({r.percentage}%)</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div className="h-full bg-primary rounded-full" style={{ width: `${r.percentage}%` }} />
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Maintenance & Repair Outlays</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm text-muted-foreground">
                  <div className="flex justify-between items-center rounded-lg bg-muted/30 p-3">
                    <span>Routine Servicing & Parts</span>
                    <span className="font-semibold text-foreground">KES {report.totalMaintenanceCostKes.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between items-center rounded-lg bg-muted/30 p-3">
                    <span>Fuel Consumption Outlays</span>
                    <span className="font-semibold text-foreground">KES {report.totalFuelCostKes.toLocaleString()}</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </TransportWorkspaceShell>
  );
}
