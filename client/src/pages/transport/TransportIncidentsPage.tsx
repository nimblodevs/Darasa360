import { useState, useEffect, useCallback } from 'react';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { listTransportIncidents, updateTransportIncident } from '@/lib/transportApi';
import type { TransportIncident } from '@/types/types';

export default function TransportIncidentsPage() {
  const workspace = useTransportWorkspace();
  const { tenantId } = workspace;

  const [incidents, setIncidents] = useState<TransportIncident[]>([]);
  const [filter, setFilter] = useState('OPEN');
  const [loading, setLoading] = useState(false);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listTransportIncidents(tenantId);
      setIncidents(data);
    } catch {
      toast.error('Could not load safety incidents.');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void loadIncidents();
  }, [loadIncidents]);

  async function handleResolve(id: string) {
    try {
      await updateTransportIncident(tenantId, id, { status: 'RESOLVED', resolutionNotes: 'Resolved by transport manager.' });
      toast.success('Incident marked as resolved.');
      await loadIncidents();
    } catch {
      toast.error('Failed to update incident.');
    }
  }

  const filtered = incidents.filter((i) => filter === 'ALL' || i.status === filter);
  const filters = ['OPEN', 'INVESTIGATING', 'RESOLVED', 'ALL'];

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Incidents & Safety Logs"
      description="Track vehicle breakdowns, delays, accidents, and safeguarding reports with resolution audit trails."
    >
      <div className="space-y-6">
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
              {f}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center py-12 text-sm text-muted-foreground">Loading incidents...</div>
        ) : filtered.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center p-12 text-center">
              <ShieldCheck className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <h3 className="font-semibold text-foreground">No safety incidents reported</h3>
              <p className="text-xs text-muted-foreground mt-1">All fleet dispatches are operating smoothly without incidents.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {filtered.map((inc) => (
              <Card key={inc.id}>
                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-destructive/10 text-destructive">
                        {inc.type} · {inc.severity}
                      </span>
                      <span className="text-xs text-muted-foreground">Reported by {inc.reportedByName}</span>
                    </div>
                    <p className="text-sm font-medium text-foreground mt-1">{inc.description}</p>
                    {inc.resolutionNotes && <p className="text-xs text-emerald-600 mt-1">Resolution: {inc.resolutionNotes}</p>}
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        inc.status === 'RESOLVED'
                          ? 'bg-emerald-500/10 text-emerald-600'
                          : 'bg-amber-500/10 text-amber-600'
                      }`}
                    >
                      {inc.status}
                    </span>

                    {inc.status !== 'RESOLVED' && (
                      <Button size="sm" onClick={() => void handleResolve(inc.id)}>
                        Mark Resolved
                      </Button>
                    )}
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
