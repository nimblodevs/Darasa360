import { useState } from 'react';
import { toast } from 'sonner';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { updateTransportSettings } from '@/lib/transportApi';

export default function TransportSettingsPage() {
  const workspace = useTransportWorkspace();
  const { tenantId, settings, load } = workspace;

  const [seatBuffer, setSeatBuffer] = useState(settings?.defaultSeatBuffer ?? 2);
  const [threshold, setThreshold] = useState(settings?.lateTripThresholdMinutes ?? 15);
  const [notifyBoard, setNotifyBoard] = useState(settings?.notifyParentsOnBoarding ?? true);
  const [notifyAlight, setNotifyAlight] = useState(settings?.notifyParentsOnAlighting ?? true);
  const [requireConfirm, setRequireConfirm] = useState(settings?.requireAlightingConfirmation ?? true);
  const [saving, setSaving] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateTransportSettings(tenantId, {
        defaultSeatBuffer: Number(seatBuffer),
        lateTripThresholdMinutes: Number(threshold),
        notifyParentsOnBoarding: notifyBoard,
        notifyParentsOnAlighting: notifyAlight,
        requireAlightingConfirmation: requireConfirm,
      });
      await load();
      toast.success('Transport settings updated successfully.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Transport Settings"
      description="Configure seat buffers, safeguarding notification rules, and compliance enforcement policies."
      allowWhenDisabled
    >
      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Operational & Safeguarding Policies</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-6">
              <div className="flex items-center justify-between rounded-lg border border-border p-4 bg-muted/20">
                <div className="space-y-0.5">
                  <Label htmlFor="transport-enable" className="text-sm font-medium">Enable Transport Module</Label>
                  <p className="text-xs text-muted-foreground">Toggle school transport availability across the platform.</p>
                </div>
                <Switch
                  id="transport-enable"
                  checked={workspace.settings?.isEnabled ?? false}
                  onCheckedChange={(val) => void workspace.toggleTransport(val)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="buffer">Default Seat Buffer</Label>
                  <Input
                    id="buffer"
                    type="number"
                    value={seatBuffer}
                    onChange={(e) => setSeatBuffer(Number(e.target.value))}
                  />
                  <p className="text-[11px] text-muted-foreground">Extra seats held in reserve per route capacity calculation.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="threshold">Late Trip Threshold (Minutes)</Label>
                  <Input
                    id="threshold"
                    type="number"
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                  />
                  <p className="text-[11px] text-muted-foreground">Alert dispatch if trip has not departed past scheduled time.</p>
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-border">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Parent SMS & Safeguarding Alerts</h4>
                
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>Notify Parents on Morning Boarding</Label>
                    <p className="text-xs text-muted-foreground">Send automated SMS confirmation when child boards bus.</p>
                  </div>
                  <Switch checked={notifyBoard} onCheckedChange={setNotifyBoard} />
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>Notify Parents on Afternoon Alighting</Label>
                    <p className="text-xs text-muted-foreground">Send automated SMS when child alights at scheduled stop.</p>
                  </div>
                  <Switch checked={notifyAlight} onCheckedChange={setNotifyAlight} />
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>Require Alighting Handover Confirmation</Label>
                    <p className="text-xs text-muted-foreground">Mandate recording authorized receiver details before alighting.</p>
                  </div>
                  <Switch checked={requireConfirm} onCheckedChange={setRequireConfirm} />
                </div>
              </div>

              <div className="flex justify-end pt-4">
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Settings'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Compliance Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p>
              Enforcing NTSA vehicle compliance blocks trip dispatch if required inspection or insurance documents are expired.
            </p>
            <div className="rounded-lg bg-muted/40 p-3 space-y-2">
              <div className="flex justify-between font-medium text-foreground">
                <span>Total Vehicles:</span>
                <span>{workspace.vehicles.length}</span>
              </div>
              <div className="flex justify-between font-medium text-foreground">
                <span>Active Routes:</span>
                <span>{workspace.routes.length}</span>
              </div>
              <div className="flex justify-between font-medium text-foreground">
                <span>Active Enrolments:</span>
                <span>{workspace.enrolments.filter((e) => e.status === 'ACTIVE').length}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </TransportWorkspaceShell>
  );
}
