import { useState, useEffect, useCallback } from 'react';
import { Check, X, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { listTransportChangeRequests, approveChangeRequest, rejectChangeRequest } from '@/lib/transportApi';
import type { TransportChangeRequest } from '@/types/types';

export default function TransportChangeRequestsPage() {
  const workspace = useTransportWorkspace();
  const { tenantId } = workspace;

  const [requests, setRequests] = useState<TransportChangeRequest[]>([]);
  const [filter, setFilter] = useState('PENDING');
  const [loading, setLoading] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listTransportChangeRequests(tenantId);
      setRequests(data);
    } catch {
      toast.error('Could not load change requests.');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  async function handleApprove(id: string) {
    try {
      await approveChangeRequest(tenantId, id);
      toast.success('Change request approved and route updated.');
      await loadRequests();
    } catch {
      toast.error('Failed to approve request.');
    }
  }

  async function handleReject(id: string) {
    try {
      await rejectChangeRequest(tenantId, id);
      toast.success('Change request rejected.');
      await loadRequests();
    } catch {
      toast.error('Failed to reject request.');
    }
  }

  const filtered = requests.filter((r) => filter === 'ALL' || r.status === filter);
  const filters = ['PENDING', 'APPROVED', 'REJECTED', 'ALL'];

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Transport Change Requests"
      description="Review and approve parent requests for route transfers, stop updates, or transport cancellations."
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
          <div className="text-center py-12 text-sm text-muted-foreground">Loading change requests...</div>
        ) : filtered.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center p-12 text-center">
              <ShieldCheck className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <h3 className="font-semibold text-foreground">No change requests found</h3>
              <p className="text-xs text-muted-foreground mt-1">Parent transport modification requests will appear here.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {filtered.map((req) => (
              <Card key={req.id}>
                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-primary/10 text-primary">
                        {req.type.replace('_', ' ')}
                      </span>
                      <h4 className="font-semibold text-foreground">{req.studentName}</h4>
                      <span className="text-xs text-muted-foreground">Requested by {req.requestedByName}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Current: <span className="font-medium text-foreground">{req.currentDetails}</span> → Requested:{' '}
                      <span className="font-medium text-foreground">{req.requestedDetails}</span>
                    </p>
                    <p className="text-xs italic text-muted-foreground mt-1">Reason: "{req.reason}"</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        req.status === 'APPROVED'
                          ? 'bg-emerald-500/10 text-emerald-600'
                          : req.status === 'REJECTED'
                          ? 'bg-destructive/10 text-destructive'
                          : 'bg-amber-500/10 text-amber-600'
                      }`}
                    >
                      {req.status}
                    </span>

                    {req.status === 'PENDING' && (
                      <>
                        <Button size="sm" onClick={() => void handleApprove(req.id)}>
                          <Check className="mr-1 h-3.5 w-3.5" /> Approve
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => void handleReject(req.id)}>
                          <X className="mr-1 h-3.5 w-3.5" /> Reject
                        </Button>
                      </>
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
