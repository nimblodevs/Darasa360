import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  AlertTriangle,
  Bus,
  Download,
  FileSpreadsheet,
  Plus,
  ShieldCheck,
  Truck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
import { StatusBadge, type BadgeTone } from '@/components/common/StatusBadge';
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
import { useAuth } from '@/contexts/AuthContext';
import { downloadCsv } from '@/lib/export';
import {
  createTransportIncident,
  getDocumentStatus,
  getTransportReports,
  listTransportIncidents,
  updateTransportIncident,
} from '@/lib/transportApi';
import type {
  IncidentSeverity,
  IncidentStatus,
  IncidentType,
  TransportIncident,
  TransportReportData,
} from '@/types/types';

const INC_STATUS_TONE: Record<IncidentStatus, BadgeTone> = {
  OPEN: 'critical',
  INVESTIGATING: 'caution',
  RESOLVED: 'positive',
};

export default function TransportReportsPage() {
  const workspace = useTransportWorkspace();
  const { tenantId, vehicles, trips, branchId, canManageTransport, load: reloadWorkspace } =
    workspace;
  const { profile } = useAuth();

  const [report, setReport] = useState<TransportReportData | null>(null);
  const [incidents, setIncidents] = useState<TransportIncident[]>([]);
  const [incidentFilter, setIncidentFilter] = useState<'ALL' | IncidentStatus>('ALL');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Create incident dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [incType, setIncType] = useState<IncidentType>('DELAY');
  const [incSeverity, setIncSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [incVehicleId, setIncVehicleId] = useState('');
  const [incTripId, setIncTripId] = useState('');
  const [incDesc, setIncDesc] = useState('');

  // Resolve incident dialog
  const [resolvingInc, setResolvingInc] = useState<TransportIncident | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  const loadReportsAndIncidents = useCallback(async () => {
    setLoading(true);
    try {
      const [data, incList] = await Promise.all([
        getTransportReports(tenantId),
        listTransportIncidents(tenantId),
      ]);
      setReport(data);
      setIncidents(incList);
    } catch {
      toast.error('Could not load transport reports.');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void loadReportsAndIncidents();
  }, [loadReportsAndIncidents]);

  const filteredIncidents = useMemo(
    () =>
      incidents.filter((i) => {
        if (branchId && i.branch_id && i.branch_id !== branchId) return false;
        if (incidentFilter !== 'ALL' && i.status !== incidentFilter) return false;
        return true;
      }),
    [incidents, branchId, incidentFilter]
  );

  function handleExportCsv() {
    if (!report) return;
    downloadCsv(
      `transport-occupancy-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        { header: 'Route', value: (r) => r.routeName },
        { header: 'Assigned Students', value: (r) => r.assignedCount },
        { header: 'Bus Capacity', value: (r) => r.capacity },
        { header: 'Occupancy %', value: (r) => r.percentage },
      ],
      report.routeOccupancy
    );
    toast.success('Transport occupancy CSV downloaded.');
  }

  async function handleCreateIncident(e: React.FormEvent) {
    e.preventDefault();
    if (!incDesc.trim()) return;
    setSubmitting(true);
    try {
      await createTransportIncident(tenantId, {
        branch_id: branchId || null,
        tripId: incTripId || null,
        vehicleId: incVehicleId || null,
        reportedById: profile?.id || 'transport-office',
        reportedByName: profile
          ? `${profile.first_name} ${profile.last_name}`.trim()
          : 'Transport Dispatch',
        severity: incSeverity,
        type: incType,
        description: incDesc.trim(),
      });
      setCreateOpen(false);
      setIncDesc('');
      toast.success('Safety incident logged.');
      await Promise.all([loadReportsAndIncidents(), reloadWorkspace()]);
    } catch {
      toast.error('Failed to report incident.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStartInvestigation(id: string) {
    try {
      await updateTransportIncident(tenantId, id, { status: 'INVESTIGATING' });
      toast.success('Incident status updated to Investigating.');
      await loadReportsAndIncidents();
    } catch {
      toast.error('Failed to update incident.');
    }
  }

  async function handleConfirmResolve(e: React.FormEvent) {
    e.preventDefault();
    if (!resolvingInc || !resolutionNotes.trim()) {
      toast.error('Provide resolution notes before closing this incident.');
      return;
    }
    setSubmitting(true);
    try {
      await updateTransportIncident(tenantId, resolvingInc.id, {
        status: 'RESOLVED',
        resolutionNotes: resolutionNotes.trim(),
      });
      setResolvingInc(null);
      setResolutionNotes('');
      toast.success('Incident marked as resolved.');
      await Promise.all([loadReportsAndIncidents(), reloadWorkspace()]);
    } catch {
      toast.error('Failed to update incident.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Transport &amp; Safeguarding Reports"
      description="Route occupancy, NTSA compliance alerts, dispatch punctuality audit, and safety incident logs."
      actions={
        report ? (
          <div className="flex items-center gap-2 print:hidden">
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Export CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Download className="mr-1.5 h-4 w-4" /> Print PDF
            </Button>
          </div>
        ) : null
      }
    >
      {loading || !report ? (
        <div className="py-12 text-center text-sm text-muted-foreground">
          Loading transport analytics...
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">Active Enrolments</p>
                  <p className="text-2xl font-bold tabular-nums text-foreground">
                    {report.activeEnrolmentsCount}
                  </p>
                  <p className="text-[11px] tabular-nums text-muted-foreground">
                    {report.waitingListCount} on waiting list
                  </p>
                </div>
                <Users className="h-7 w-7 text-primary/80" />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">Fleet Compliance</p>
                  <p className="text-2xl font-bold tabular-nums text-foreground">
                    {report.compliantVehicles} / {report.totalVehicles}
                  </p>
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    Compliant NTSA vehicles
                  </p>
                </div>
                <Truck className="h-7 w-7 text-primary/80" />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">Today&apos;s Runs</p>
                  <p className="text-2xl font-bold tabular-nums text-foreground">
                    {report.completedTripsToday} / {report.totalTripsToday}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Completed / scheduled today
                  </p>
                </div>
                <Bus className="h-7 w-7 text-primary/80" />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">Safety &amp; Incidents</p>
                  <p className="text-2xl font-bold tabular-nums text-foreground">
                    {report.openIncidentsCount}
                  </p>
                  <p className="text-[11px] tabular-nums text-amber-600 dark:text-amber-400">
                    Open incident(s) ({incidents.length} logged)
                  </p>
                </div>
                <AlertTriangle className="h-7 w-7 text-amber-500" />
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Route Seat Occupancy vs Capacity</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {report.routeOccupancy.length > 0 ? (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={report.routeOccupancy}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="routeName" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="assignedCount" name="Assigned" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="capacity" name="Capacity" fill="hsl(var(--muted-foreground) / 0.35)" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : null}

                <div className="space-y-3">
                  {report.routeOccupancy.map((r, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-medium">
                        <span className="text-foreground">{r.routeName}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {r.assignedCount} / {r.capacity} seats ({r.percentage}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${r.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Expiring &amp; Expired Compliance Documents</CardTitle>
              </CardHeader>
              <CardContent>
                {report.expiringDocuments.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    All fleet NTSA inspections, PSV licences, and insurance documents are valid beyond 30 days.
                  </p>
                ) : (
                  <div className="divide-y divide-border">
                    {report.expiringDocuments.map((doc, idx) => {
                      const docStatus = getDocumentStatus(doc.expiryDate);
                      return (
                        <div key={idx} className="flex items-center justify-between py-3 text-sm">
                          <div>
                            <p className="font-medium text-foreground">{doc.vehicleReg}</p>
                            <p className="text-xs text-muted-foreground">{doc.docType}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs tabular-nums text-muted-foreground">
                              {doc.expiryDate}
                            </span>
                            <StatusBadge
                              label={docStatus.replace('_', ' ')}
                              tone={docStatus === 'EXPIRED' ? 'critical' : 'caution'}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Today&apos;s Trip Punctuality &amp; Dispatch Audit</CardTitle>
            </CardHeader>
            <CardContent>
              {report.punctualityAudit.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No trips scheduled for today.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2.5 pr-4">Route</th>
                        <th className="py-2.5 pr-4">Date</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5">Summary</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {report.punctualityAudit.map((row) => (
                        <tr key={row.tripId}>
                          <td className="py-2.5 pr-4 font-medium text-foreground">{row.routeName}</td>
                          <td className="py-2.5 pr-4 tabular-nums text-muted-foreground">{row.date}</td>
                          <td className="py-2.5 pr-4">
                            <StatusBadge
                              label={row.status.replace('_', ' ')}
                              tone={
                                row.status === 'COMPLETED'
                                  ? 'positive'
                                  : row.status === 'IN_PROGRESS'
                                  ? 'caution'
                                  : 'info'
                              }
                            />
                          </td>
                          <td className="py-2.5 text-muted-foreground">{row.punctuality}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Safety & Incident Logs (consolidated from standalone Incidents page) */}
          <Card>
            <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Safety &amp; Incident Logs</CardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Trip delays, breakdowns, safeguarding concerns, and resolution trails.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <div className="flex flex-wrap items-center gap-1">
                  {(['ALL', 'OPEN', 'INVESTIGATING', 'RESOLVED'] as const).map((st) => (
                    <Button
                      key={st}
                      type="button"
                      size="sm"
                      variant={incidentFilter === st ? 'default' : 'outline'}
                      onClick={() => setIncidentFilter(st)}
                      className="h-8 whitespace-nowrap shrink-0 text-xs"
                    >
                      {st}
                    </Button>
                  ))}
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    setIncVehicleId(vehicles[0]?.id ?? '');
                    setIncTripId('');
                    setCreateOpen(true);
                  }}
                  className="whitespace-nowrap shrink-0"
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" /> Log Incident
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {filteredIncidents.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-10 text-center">
                  <ShieldCheck className="mb-2 h-8 w-8 text-muted-foreground/50" />
                  <p className="text-sm font-medium text-foreground">No safety incidents in this view</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Fleet dispatches and safeguarding runs are clear for the selected filter.
                  </p>
                </div>
              ) : (
                <div className="w-full max-w-full overflow-x-auto bg-card">
                  <table className="w-full min-w-max text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Severity &amp; Type</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Vehicle</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Reporter</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Description &amp; Resolution</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                        {canManageTransport ? (
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium print:hidden">
                            Actions
                          </th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredIncidents.map((inc) => {
                        const veh = vehicles.find((v) => v.id === inc.vehicleId);
                        return (
                          <tr
                            key={inc.id}
                            className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                          >
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="text-xs font-semibold uppercase tracking-wider text-destructive">
                                {inc.type.replace('_', ' ')}
                              </div>
                              <div className="text-xs text-muted-foreground">{inc.severity}</div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                              {veh ? veh.registrationNumber : '—'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                              {inc.reportedByName || 'Crew'}
                            </td>
                            <td className="max-w-md px-4 py-3">
                              <div className="font-medium text-foreground">{inc.description}</div>
                              {inc.resolutionNotes ? (
                                <div className="mt-0.5 text-xs text-emerald-600 dark:text-emerald-400">
                                  Resolution: {inc.resolutionNotes}
                                </div>
                              ) : null}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <StatusBadge label={inc.status} tone={INC_STATUS_TONE[inc.status]} />
                            </td>
                            {canManageTransport ? (
                              <td className="whitespace-nowrap px-4 py-3 text-right print:hidden">
                                {inc.status !== 'RESOLVED' ? (
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    {inc.status === 'OPEN' ? (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => void handleStartInvestigation(inc.id)}
                                        className="whitespace-nowrap shrink-0"
                                      >
                                        Investigate
                                      </Button>
                                    ) : null}
                                    <Button
                                      size="sm"
                                      onClick={() => {
                                        setResolvingInc(inc);
                                        setResolutionNotes('');
                                      }}
                                      className="whitespace-nowrap shrink-0"
                                    >
                                      Resolve
                                    </Button>
                                  </div>
                                ) : (
                                  <span className="text-xs text-muted-foreground">—</span>
                                )}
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
        </div>
      )}

      {/* Create Incident Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Log Transport Safety Incident</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateIncident} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="inc-type">Incident Type</Label>
                <Select value={incType} onValueChange={(v) => setIncType(v as IncidentType)}>
                  <SelectTrigger id="inc-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DELAY">Delay</SelectItem>
                    <SelectItem value="BREAKDOWN">Breakdown</SelectItem>
                    <SelectItem value="ACCIDENT">Accident</SelectItem>
                    <SelectItem value="BEHAVIOUR">Student Behaviour</SelectItem>
                    <SelectItem value="LOST_CHILD">Lost Child Concern</SelectItem>
                    <SelectItem value="OTHER">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inc-sev">Severity</Label>
                <Select
                  value={incSeverity}
                  onValueChange={(v) => setIncSeverity(v as IncidentSeverity)}
                >
                  <SelectTrigger id="inc-sev">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LOW">Low</SelectItem>
                    <SelectItem value="MEDIUM">Medium</SelectItem>
                    <SelectItem value="HIGH">High</SelectItem>
                    <SelectItem value="CRITICAL">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="inc-veh">Vehicle (Optional)</Label>
                <Select
                  value={incVehicleId || 'none'}
                  onValueChange={(v) => setIncVehicleId(v === 'none' ? '' : v)}
                >
                  <SelectTrigger id="inc-veh">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unspecified</SelectItem>
                    {vehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.registrationNumber}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inc-trip">Trip (Optional)</Label>
                <Select
                  value={incTripId || 'none'}
                  onValueChange={(v) => setIncTripId(v === 'none' ? '' : v)}
                >
                  <SelectTrigger id="inc-trip">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unspecified</SelectItem>
                    {trips.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.tripDate} · {t.routeName} ({t.tripType})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="inc-desc">Description</Label>
              <Textarea
                id="inc-desc"
                rows={4}
                placeholder="Describe incident location, students affected, and immediate response..."
                value={incDesc}
                onChange={(e) => setIncDesc(e.target.value)}
                required
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                Submit Incident
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Resolve Incident Dialog */}
      <Dialog open={Boolean(resolvingInc)} onOpenChange={(o) => !o && setResolvingInc(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Resolve Incident</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleConfirmResolve} className="space-y-4">
            <p className="text-xs text-muted-foreground">{resolvingInc?.description}</p>
            <div className="space-y-1.5">
              <Label htmlFor="inc-res-notes">Resolution Notes</Label>
              <Textarea
                id="inc-res-notes"
                rows={3}
                placeholder="Document corrective action taken and parent communication..."
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setResolvingInc(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                Confirm Resolution
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </TransportWorkspaceShell>
  );
}
