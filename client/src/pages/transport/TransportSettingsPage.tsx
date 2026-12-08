import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ShieldAlert } from 'lucide-react';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { updateTransportSettings } from '@/lib/transportApi';

export default function TransportSettingsPage() {
  const workspace = useTransportWorkspace();
  const { tenantId, settings, canManageTransport, load } = workspace;

  const [seatBuffer, setSeatBuffer] = useState(2);
  const [threshold, setThreshold] = useState(15);
  const [notifyBoard, setNotifyBoard] = useState(true);
  const [notifyAlight, setNotifyAlight] = useState(true);
  const [requireConfirm, setRequireConfirm] = useState(true);
  const [enforcementPolicy, setEnforcementPolicy] = useState<'BLOCK_TRIP' | 'WARN_ONLY'>('BLOCK_TRIP');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setSeatBuffer(settings.defaultSeatBuffer);
    setThreshold(settings.lateTripThresholdMinutes);
    setNotifyBoard(settings.notifyParentsOnBoarding);
    setNotifyAlight(settings.notifyParentsOnAlighting);
    setRequireConfirm(settings.requireAlightingConfirmation);
    setEnforcementPolicy(settings.complianceEnforcementPolicy ?? 'BLOCK_TRIP');
  }, [settings]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (seatBuffer < 0 || seatBuffer > 20) {
      toast.error('Default seat buffer must be between 0 and 20.');
      return;
    }
    if (threshold < 1 || threshold > 180) {
      toast.error('Late trip threshold must be between 1 and 180 minutes.');
      return;
    }

    setSaving(true);
    try {
      await updateTransportSettings(tenantId, {
        defaultSeatBuffer: Number(seatBuffer),
        lateTripThresholdMinutes: Number(threshold),
        notifyParentsOnBoarding: notifyBoard,
        notifyParentsOnAlighting: notifyAlight,
        requireAlightingConfirmation: requireConfirm,
        complianceEnforcementPolicy: enforcementPolicy,
      });
      await load();
      toast.success('Transport settings updated successfully.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  }

  const nonCompliantVehicles = workspace.vehicles.filter((v) => v.complianceStatus === 'EXPIRED').length;
  const expiringVehicles = workspace.vehicles.filter((v) => v.complianceStatus === 'EXPIRING_SOON').length;

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="Transport Settings"
      description="Configure seat capacity buffers, parent safeguarding alerts, and NTSA vehicle compliance enforcement."
      allowWhenDisabled
    >
      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Operational &amp; Safeguarding Policies</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-6">
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/20 p-4">
                <div className="space-y-0.5 pr-4">
                  <Label htmlFor="transport-enable" className="text-sm font-medium">
                    Enable Transport Module
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Toggle school transport visibility and trip dispatch across the school.
                  </p>
                </div>
                <Switch
                  id="transport-enable"
                  disabled={!canManageTransport || workspace.saving}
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
                    min={0}
                    max={20}
                    disabled={!canManageTransport}
                    value={seatBuffer}
                    onChange={(e) => setSeatBuffer(Number(e.target.value))}
                  />
                  <p className="text-xs text-muted-foreground">
                    Reserve seats held before automatic waiting list activation.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="threshold">Late Trip Threshold (Minutes)</Label>
                  <Input
                    id="threshold"
                    type="number"
                    min={1}
                    max={180}
                    disabled={!canManageTransport}
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                  />
                  <p className="text-xs text-muted-foreground">
                    Flag scheduled trips as late if unstarted past departure time.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="compliance-policy">Vehicle Compliance Dispatch Policy</Label>
                <Select
                  disabled={!canManageTransport}
                  value={enforcementPolicy}
                  onValueChange={(v) => setEnforcementPolicy(v as 'BLOCK_TRIP' | 'WARN_ONLY')}
                >
                  <SelectTrigger id="compliance-policy">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BLOCK_TRIP">Block trip start if vehicle documents expired</SelectItem>
                    <SelectItem value="WARN_ONLY">Warn dispatcher only (allow override)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Applies to NTSA Inspection, PSV Insurance, Speed Governor, and TLB compliance documents.
                </p>
              </div>

              <div className="space-y-4 border-t border-border pt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Parent SMS &amp; Safeguarding Alerts
                </h4>

                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <Label htmlFor="notify-board">Notify Parents on Morning Boarding</Label>
                    <p className="text-xs text-muted-foreground">
                      Trigger parent boarding confirmation when child boards the bus.
                    </p>
                  </div>
                  <Switch
                    id="notify-board"
                    disabled={!canManageTransport}
                    checked={notifyBoard}
                    onCheckedChange={setNotifyBoard}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <Label htmlFor="notify-alight">Notify Parents on Afternoon Alighting</Label>
                    <p className="text-xs text-muted-foreground">
                      Send confirmation once guardian handover is completed at the stop.
                    </p>
                  </div>
                  <Switch
                    id="notify-alight"
                    disabled={!canManageTransport}
                    checked={notifyAlight}
                    onCheckedChange={setNotifyAlight}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <Label htmlFor="require-confirm">Require Alighting Handover Verification</Label>
                    <p className="text-xs text-muted-foreground">
                      Require selecting an authorized pickup guardian before marking afternoon alighting.
                    </p>
                  </div>
                  <Switch
                    id="require-confirm"
                    disabled={!canManageTransport}
                    checked={requireConfirm}
                    onCheckedChange={setRequireConfirm}
                  />
                </div>
              </div>

              {canManageTransport ? (
                <div className="flex justify-end pt-2">
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Settings'}
                  </Button>
                </div>
              ) : null}
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-primary" />
              Compliance &amp; Fleet Snapshot
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p className="leading-relaxed">
              Active policy:{' '}
              <span className="font-medium text-foreground">
                {enforcementPolicy === 'BLOCK_TRIP' ? 'Strict dispatch block' : 'Warning only'}
              </span>
              . Keep NTSA certificates and crew licences current to avoid dispatch interruptions.
            </p>
            <dl className="divide-y divide-border rounded-lg border border-border bg-muted/20 px-3">
              <div className="flex justify-between py-2.5">
                <dt>Fleet Vehicles</dt>
                <dd className="font-semibold tabular-nums text-foreground">{workspace.vehicles.length}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt>Active Routes</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {workspace.routes.filter((r) => r.is_active).length}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt>Active Enrolments</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {workspace.enrolments.filter((e) => e.status === 'ACTIVE').length}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt>Expiring Soon Docs</dt>
                <dd className="font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {expiringVehicles}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt>Expired Compliance</dt>
                <dd className="font-semibold tabular-nums text-destructive">{nonCompliantVehicles}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>
    </TransportWorkspaceShell>
  );
}
