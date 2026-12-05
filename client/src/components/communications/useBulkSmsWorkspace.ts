import { useCallback, useEffect, useMemo, useState } from 'react';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { fetchBrilioSmsState, fetchClassrooms, fetchGradeLevels } from '@/lib/api';
import { getTenantApprovalGate } from '@/lib/school-approvals';
import type {
  BrilioAudienceSource,
  BrilioCampaignStatus,
  BrilioSmsCampaign,
  BrilioSmsConfig,
  BrilioSmsRecipientLog,
  Classroom,
  GradeLevel,
} from '@/types/types';

export const AUDIENCE_LABEL: Record<BrilioAudienceSource, string> = {
  ALL_GUARDIANS: 'All School Guardians',
  OVERDUE_FEES: 'Overdue & Unpaid Fee Balances',
  CLASSROOM: 'Classroom Guardians',
  GRADE_LEVEL: 'Grade Level Guardians',
  CUSTOM_NUMBERS: 'Custom Phone Numbers',
  CSV_UPLOAD: 'CSV File Upload',
  CONTACT_GROUP: 'Brilio Contact Group',
};

export const CAMPAIGN_STATUS_TONE: Record<
  BrilioCampaignStatus,
  'positive' | 'caution' | 'critical' | 'neutral'
> = {
  SENT: 'positive',
  SCHEDULED: 'caution',
  SIMULATED: 'neutral',
  QUEUED: 'neutral',
  PARTIAL: 'caution',
  FAILED: 'critical',
};

export function useBulkSmsWorkspace() {
  const { tenant, can, isAdmin, isPlatformAdmin, currentBranchId, branchName } = useWorkspace();

  const hasAccess =
    isPlatformAdmin ||
    isAdmin ||
    can('communications') ||
    can('organization') ||
    can('students') ||
    can('invoices') ||
    can('finance');

  const canManageConfig =
    isPlatformAdmin ||
    isAdmin ||
    can('communications') ||
    can('organization') ||
    can('finance');

  const approvalGate = useMemo(() => getTenantApprovalGate(tenant), [tenant]);
  const smsBlocked = !approvalGate.canPerform('SEND_PARENT_MESSAGES');

  const [loading, setLoading] = useState(hasAccess);
  const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<BrilioSmsConfig | null>(null);
  const [campaigns, setCampaigns] = useState<BrilioSmsCampaign[]>([]);
  const [recipientLogs, setRecipientLogs] = useState<BrilioSmsRecipientLog[]>([]);
  const [liveGatewayConfigured, setLiveGatewayConfigured] = useState(false);
  const [defaultSenderId, setDefaultSenderId] = useState('DARASA360');
  const [brilioDocsUrl, setBrilioDocsUrl] = useState(
    'https://developer.briliotechnologies.com/docs/overview'
  );
  const [africasTalkingConfigured, setAfricasTalkingConfigured] = useState(false);
  const [africasTalkingUsername, setAfricasTalkingUsername] = useState('sandbox');
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);

  const tenantId = tenant?.id ?? null;

  const loadState = useCallback(async () => {
    if (!tenantId || !hasAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [smsState, nextClassrooms, nextGrades] = await Promise.all([
        fetchBrilioSmsState(tenantId),
        fetchClassrooms(),
        fetchGradeLevels(),
      ]);

      setConfig(smsState.config);
      setCampaigns(smsState.campaigns);
      setRecipientLogs(smsState.recipients);
      setLiveGatewayConfigured(smsState.liveGatewayConfigured);
      setDefaultSenderId(smsState.defaultSenderId);
      if (smsState.brilioDocsUrl) {
        setBrilioDocsUrl(smsState.brilioDocsUrl);
      }
      setAfricasTalkingConfigured(Boolean(smsState.africasTalkingConfigured));
      if (smsState.africasTalkingUsername) {
        setAfricasTalkingUsername(smsState.africasTalkingUsername);
      }
      setClassrooms(nextClassrooms);
      setGradeLevels(nextGrades);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Brilio Bulk SMS workspace.');
    } finally {
      setLoading(false);
    }
  }, [tenantId, hasAccess]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const totalDispatchedRecipients = useMemo(
    () => campaigns.reduce((sum, c) => sum + Number(c.total_recipients ?? 0), 0),
    [campaigns]
  );

  const totalSpendKes = useMemo(
    () => campaigns.reduce((sum, c) => sum + Number(c.cost_kes ?? 0), 0),
    [campaigns]
  );

  return {
    tenant,
    tenantId,
    currentBranchId,
    branchName,
    hasAccess,
    canManageConfig,
    approvalGate,
    smsBlocked,
    loading,
    error,
    config,
    setConfig,
    campaigns,
    recipientLogs,
    liveGatewayConfigured,
    defaultSenderId,
    brilioDocsUrl,
    africasTalkingConfigured,
    africasTalkingUsername,
    classrooms,
    gradeLevels,
    totalDispatchedRecipients,
    totalSpendKes,
    loadState,
  };
}

export type BulkSmsWorkspaceState = ReturnType<typeof useBulkSmsWorkspace>;
