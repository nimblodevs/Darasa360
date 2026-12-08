import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { VisitorsWorkspaceShell } from '@/components/visitors/VisitorsWorkspaceShell';
import { useVisitorsWorkspace } from '@/components/visitors/useVisitorsWorkspace';
import { updateVisitorSettings } from '@/lib/visitorsApi';

export default function VisitorsSettingsPage() {
  const workspace = useVisitorsWorkspace();
  const { tenantId, settings, canManageVisitors, load } = workspace;

  const [isEnabled, setIsEnabled] = useState(true);
  const [requireIdVerification, setRequireIdVerification] = useState(true);
  const [requireHostApproval, setRequireHostApproval] = useState(false);
  const [overstayThresholdMinutes, setOverstayThresholdMinutes] = useState(120);
  const [badgePrefix, setBadgePrefix] = useState('VIS-');
  const [gateNames, setGateNames] = useState<string[]>([
    'Main Gate',
    'Administration Reception',
    'Boarding Gate',
  ]);
  const [newGateName, setNewGateName] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setIsEnabled(settings.isEnabled);
    setRequireIdVerification(settings.requireIdVerification);
    setRequireHostApproval(settings.requireHostApproval);
    setOverstayThresholdMinutes(settings.overstayThresholdMinutes);
    setBadgePrefix(settings.badgePrefix);
    setGateNames(settings.gateNames);
  }, [settings]);

  function handleAddGate() {
    const trimmed = newGateName.trim();
    if (!trimmed) return;
    if (gateNames.some((g) => g.toLowerCase() === trimmed.toLowerCase())) {
      toast.error('Gate checkpoint already exists.');
      return;
    }
    setGateNames((prev) => [...prev, trimmed]);
    setNewGateName('');
  }

  function handleRemoveGate(name: string) {
    if (gateNames.length <= 1) {
      toast.error('At least one campus gate checkpoint is required.');
      return;
    }
    setGateNames((prev) => prev.filter((g) => g !== name));
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await updateVisitorSettings(tenantId, {
        isEnabled,
        requireIdVerification,
        requireHostApproval,
        overstayThresholdMinutes: Math.max(15, Number(overstayThresholdMinutes) || 120),
        badgePrefix: badgePrefix.trim() || 'VIS-',
        gateNames,
      });
      toast.success('Gate and reception settings saved.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save visitor settings.');
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <VisitorsWorkspaceShell
      workspace={workspace}
      title="Gate &amp; Reception Settings"
      description="Configure campus gate checkpoints, ID verification rules, overstay alert thresholds, and badge numbering."
      allowWhenDisabled
    >
      <Card>
        <CardHeader className="border-b border-border pb-4">
          <CardTitle className="text-base">Reception Policy &amp; Gate Checkpoints</CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <form onSubmit={handleSaveSettings} className="space-y-6">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3.5">
                <div>
                  <Label htmlFor="vis-enabled-switch" className="text-sm font-medium">
                    Module Active
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Enable campus gate check-ins &amp; passouts
                  </p>
                </div>
                <Switch
                  id="vis-enabled-switch"
                  checked={isEnabled}
                  disabled={!canManageVisitors}
                  onCheckedChange={setIsEnabled}
                />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3.5">
                <div>
                  <Label htmlFor="vis-id-switch" className="text-sm font-medium">
                    Require ID Verification
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Mandate National ID or Passport
                  </p>
                </div>
                <Switch
                  id="vis-id-switch"
                  checked={requireIdVerification}
                  disabled={!canManageVisitors}
                  onCheckedChange={setRequireIdVerification}
                />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3.5">
                <div>
                  <Label htmlFor="vis-host-switch" className="text-sm font-medium">
                    Require Host Confirmation
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Reception confirms staff availability
                  </p>
                </div>
                <Switch
                  id="vis-host-switch"
                  checked={requireHostApproval}
                  disabled={!canManageVisitors}
                  onCheckedChange={setRequireHostApproval}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="vis-overstay-threshold">Overstay Alert Threshold (Minutes)</Label>
                <Input
                  id="vis-overstay-threshold"
                  type="number"
                  min={15}
                  max={480}
                  disabled={!canManageVisitors}
                  value={overstayThresholdMinutes}
                  onChange={(e) => setOverstayThresholdMinutes(Number(e.target.value))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="vis-badge-prefix">Visitor Badge Prefix</Label>
                <Input
                  id="vis-badge-prefix"
                  disabled={!canManageVisitors}
                  value={badgePrefix}
                  onChange={(e) => setBadgePrefix(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-3">
              <Label>Campus Gate Checkpoints ({gateNames.length})</Label>
              <div className="w-full overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="px-4 py-2.5 font-medium">Gate / Reception Name</th>
                      {canManageVisitors ? (
                        <th className="px-4 py-2.5 text-right font-medium">Action</th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {gateNames.map((gate) => (
                      <tr key={gate} className="border-b border-border/60 last:border-0">
                        <td className="px-4 py-2.5 font-medium text-foreground">{gate}</td>
                        {canManageVisitors ? (
                          <td className="px-4 py-2.5 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="text-destructive"
                              onClick={() => handleRemoveGate(gate)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {canManageVisitors ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    placeholder="Add new checkpoint (e.g. Science Block Gate)"
                    value={newGateName}
                    onChange={(e) => setNewGateName(e.target.value)}
                    className="max-w-sm"
                  />
                  <Button type="button" variant="outline" onClick={handleAddGate}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Gate
                  </Button>
                </div>
              ) : null}
            </div>

            {canManageVisitors ? (
              <div className="flex justify-end border-t border-border pt-4">
                <Button type="submit" disabled={savingSettings}>
                  {savingSettings ? 'Saving Policy...' : 'Save Gate Settings'}
                </Button>
              </div>
            ) : null}
          </form>
        </CardContent>
      </Card>
    </VisitorsWorkspaceShell>
  );
}
