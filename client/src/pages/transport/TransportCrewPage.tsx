import { useState, useEffect, useCallback } from 'react';
import { Users } from 'lucide-react';
import { toast } from 'sonner';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
import { Card, CardContent } from '@/components/ui/card';
import { listTransportCrew } from '@/lib/transportApi';
import type { TransportCrew } from '@/types/types';

export default function TransportCrewPage() {
  const workspace = useTransportWorkspace();
  const { tenantId } = workspace;

  const [crew, setCrew] = useState<TransportCrew[]>([]);
  const [loading, setLoading] = useState(false);

  const loadCrew = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listTransportCrew(tenantId);
      setCrew(data);
    } catch {
      toast.error('Could not load transport crew records.');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void loadCrew();
  }, [loadCrew]);

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Drivers & Attendants Crew"
      description="Manage licensed drivers, bus conductors, attendants, and NTSA PSV badge compliance."
    >
      <div className="space-y-6">
        {loading ? (
          <div className="text-center py-12 text-sm text-muted-foreground">Loading crew records...</div>
        ) : crew.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center p-12 text-center">
              <Users className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <h3 className="font-semibold text-foreground">No crew members found</h3>
              <p className="text-xs text-muted-foreground mt-1">Assign drivers and attendants to manage trip dispatches.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {crew.map((member) => (
              <Card key={member.id}>
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-primary/10 text-primary">
                        {member.role}
                      </span>
                      <h3 className="font-semibold text-foreground mt-1.5">{member.name}</h3>
                    </div>
                    <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-600">
                      {member.status}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-muted-foreground pt-2 border-t border-border">
                    <p>Phone: <span className="font-medium text-foreground">{member.phone}</span></p>
                    {member.licenceNo && <p>Licence: <span className="font-medium text-foreground">{member.licenceNo} ({member.licenceClass})</span></p>}
                    {member.psvBadgeNo && <p>PSV Badge: <span className="font-medium text-foreground">{member.psvBadgeNo}</span></p>}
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
