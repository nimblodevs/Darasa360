import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Plus, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { BulkSmsWorkspaceShell } from '@/components/communications/BulkSmsWorkspaceShell';
import { useBulkSmsWorkspace } from '@/components/communications/useBulkSmsWorkspace';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { saveBrilioSmsConfig } from '@/lib/api';
import type { BrilioContactGroup, BrilioSmsType, SmsProviderName } from '@/types/types';

export default function BulkSmsSettingsPage() {
  const workspace = useBulkSmsWorkspace();
  const {
    tenant,
    canManageConfig,
    config,
    setConfig,
    defaultSenderId,
    brilioDocsUrl,
    africasTalkingUsername,
  } = workspace;

  const [cfgProvider, setCfgProvider] = useState<SmsProviderName>('brilio');
  const [cfgSenderId, setCfgSenderId] = useState('DARASA360');
  const [cfgDefaultType, setCfgDefaultType] = useState<BrilioSmsType>('transactional');
  const [cfgEnabled, setCfgEnabled] = useState(true);
  const [cfgGroups, setCfgGroups] = useState<BrilioContactGroup[]>([]);
  const [cfgAtUsername, setCfgAtUsername] = useState('sandbox');
  const [cfgAtSenderId, setCfgAtSenderId] = useState('DARASA360');
  const [newGroupId, setNewGroupId] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    if (!config && !defaultSenderId) return;
    const activeProvider = config?.provider ?? 'brilio';
    const resolvedSender = config?.sender_id || defaultSenderId || 'DARASA360';
    setCfgProvider(activeProvider);
    setCfgSenderId(resolvedSender);
    setCfgAtUsername(config?.africastalking_username || africasTalkingUsername || 'sandbox');
    setCfgAtSenderId(config?.africastalking_sender_id || resolvedSender);
    setCfgDefaultType(config?.default_sms_type ?? 'transactional');
    setCfgEnabled(config?.is_enabled ?? true);
    setCfgGroups(config?.saved_contact_groups ?? []);
  }, [config, defaultSenderId, africasTalkingUsername]);

  const handleAddContactGroup = () => {
    const id = newGroupId.trim();
    const name = newGroupName.trim();
    if (!id || !name) {
      toast.error('Provide both the Brilio contact_group_id and a display label.');
      return;
    }
    if (cfgGroups.some((g) => g.id === id)) {
      toast.error('That contact_group_id is already saved.');
      return;
    }
    setCfgGroups((prev) => [...prev, { id, name }]);
    setNewGroupId('');
    setNewGroupName('');
  };

  const handleSaveConfig = async () => {
    if (!tenant) return;
    setSavingConfig(true);
    try {
      const saved = await saveBrilioSmsConfig({
        tenantId: tenant.id,
        provider: cfgProvider,
        senderId: cfgSenderId.trim(),
        defaultSmsType: cfgDefaultType,
        savedContactGroups: cfgGroups,
        africastalkingUsername: cfgAtUsername.trim() || 'sandbox',
        africastalkingSenderId: cfgAtSenderId.trim() || cfgSenderId.trim(),
        isEnabled: cfgEnabled,
      });
      setConfig(saved.config);
      if (saved.config) {
        setCfgGroups(saved.config.saved_contact_groups ?? []);
      }
      toast.success('Bulk SMS gateway settings saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save Bulk SMS settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <BulkSmsWorkspaceShell
      workspace={workspace}
      title="Sender ID & Contact Groups"
      description="Configure SMS gateway providers, alphanumeric sender IDs, and saved Brilio contact groups."
      activeProvider={cfgProvider}
      activeSenderIdOverride={cfgProvider === 'africastalking' ? cfgAtSenderId : cfgSenderId}
      extraActions={
        <>
          <Button size="sm" asChild>
            <Link to="/communications/sms">
              <Send className="mr-1.5 h-3.5 w-3.5" />
              Compose &amp; Send
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to="/communications/sms/history">
              <History className="mr-1.5 h-3.5 w-3.5" />
              Campaign History
            </Link>
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Gateway Provider, Sender ID &amp; Defaults</CardTitle>
            <CardDescription>
              Configure Brilio Technologies (
              <a
                href={brilioDocsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-foreground"
              >
                developer docs
              </a>
              ) and Africa&apos;s Talking SDK defaults. API keys remain stored securely on the
              server.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cfg-provider">Default SMS Gateway</Label>
              <Select
                value={cfgProvider}
                onValueChange={(value) => setCfgProvider(value as SmsProviderName)}
                disabled={!canManageConfig}
              >
                <SelectTrigger id="cfg-provider">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="brilio">
                    Brilio Technologies (/v1/messages/send/)
                  </SelectItem>
                  <SelectItem value="africastalking">
                    Africa&apos;s Talking (africastalking SDK)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cfg-sender-id">Approved Brilio Sender ID</Label>
              <Input
                id="cfg-sender-id"
                maxLength={11}
                value={cfgSenderId}
                onChange={(e) => setCfgSenderId(e.target.value)}
                disabled={!canManageConfig}
                placeholder="ACACIA"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cfg-at-username">Africa&apos;s Talking Username</Label>
                <Input
                  id="cfg-at-username"
                  value={cfgAtUsername}
                  onChange={(e) => setCfgAtUsername(e.target.value)}
                  disabled={!canManageConfig}
                  placeholder="sandbox"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cfg-at-sender">Africa&apos;s Talking Sender ID</Label>
                <Input
                  id="cfg-at-sender"
                  maxLength={11}
                  value={cfgAtSenderId}
                  onChange={(e) => setCfgAtSenderId(e.target.value)}
                  disabled={!canManageConfig}
                  placeholder="DARASA360"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cfg-default-type">Default SMS Type</Label>
              <Select
                value={cfgDefaultType}
                onValueChange={(value) => setCfgDefaultType(value as BrilioSmsType)}
                disabled={!canManageConfig}
              >
                <SelectTrigger id="cfg-default-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="transactional">Transactional</SelectItem>
                  <SelectItem value="promotional">Promotional</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border/80 p-3">
              <div>
                <Label htmlFor="cfg-enabled">Enable Bulk SMS for School</Label>
                <p className="text-xs text-muted-foreground">
                  Allow authorized bursars and administrators to send SMS campaigns.
                </p>
              </div>
              <Switch
                id="cfg-enabled"
                checked={cfgEnabled}
                onCheckedChange={setCfgEnabled}
                disabled={!canManageConfig}
              />
            </div>

            {canManageConfig ? (
              <Button
                type="button"
                onClick={() => void handleSaveConfig()}
                disabled={savingConfig}
              >
                {savingConfig ? 'Saving...' : 'Save SMS Settings'}
              </Button>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Saved Brilio Contact Groups</CardTitle>
            <CardDescription>
              Register <span className="font-mono">contact_group_id</span> identifiers from your
              Brilio dashboard for one-click group broadcasts.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
              <Input
                className="sm:col-span-2"
                placeholder="Group ID (e.g. grp_parents)"
                value={newGroupId}
                onChange={(e) => setNewGroupId(e.target.value)}
                disabled={!canManageConfig}
              />
              <Input
                className="sm:col-span-2"
                placeholder="Group display name"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                disabled={!canManageConfig}
              />
              <Button
                type="button"
                variant="outline"
                onClick={handleAddContactGroup}
                disabled={!canManageConfig}
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Add
              </Button>
            </div>

            {cfgGroups.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No Brilio contact groups linked yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {cfgGroups.map((group) => (
                  <li
                    key={group.id}
                    className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium text-foreground">{group.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">{group.id}</p>
                    </div>
                    {canManageConfig ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove group ${group.name}`}
                        onClick={() =>
                          setCfgGroups((prev) => prev.filter((g) => g.id !== group.id))
                        }
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </BulkSmsWorkspaceShell>
  );
}
