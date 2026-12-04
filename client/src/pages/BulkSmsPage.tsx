import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Coins,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  History,
  MessageSquareText,
  Plus,
  Radio,
  Send,
  Settings2,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { PendingApprovalGuardNotice } from '@/components/common/PendingApprovalBanner';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  fetchBrilioSmsState,
  fetchClassrooms,
  fetchGradeLevels,
  resolveBrilioSmsAudience,
  saveBrilioSmsConfig,
  sendBrilioBulkSms,
} from '@/lib/api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { getTenantApprovalGate } from '@/lib/school-approvals';
import type {
  BrilioAudienceSource,
  BrilioCampaignStatus,
  BrilioContactGroup,
  BrilioResolvedRecipient,
  BrilioSendBulkResponse,
  BrilioSendPath,
  BrilioSmsCampaign,
  BrilioSmsConfig,
  BrilioSmsRecipientLog,
  BrilioSmsType,
  Classroom,
  GradeLevel,
  SmsProviderName,
} from '@/types/types';

const SMS_TEMPLATES: Array<{ id: string; label: string; smsType: BrilioSmsType; body: string }> = [
  {
    id: 'fee_reminder',
    label: 'Fee Balance Reminder',
    smsType: 'transactional',
    body: 'Dear Parent/Guardian, kindly settle your child’s outstanding school fee balance via M-Pesa Paybill or the Darasa360 Parent Portal. Thank you.',
  },
  {
    id: 'term_opening',
    label: 'Term Opening Notice',
    smsType: 'promotional',
    body: 'Dear Parent/Guardian, school reopens on Monday at 7:30 AM. Please ensure learners report in full uniform with required stationery.',
  },
  {
    id: 'exam_schedule',
    label: 'Assessment Timetable',
    smsType: 'transactional',
    body: 'Notice: End-of-term assessments begin next Monday. Please review the timetable and clear any pending balances before Friday.',
  },
  {
    id: 'emergency_alert',
    label: 'Urgent Administration Alert',
    smsType: 'transactional',
    body: 'Urgent notice from School Administration: Please check your Parent Portal email or contact the school office regarding today’s schedule update.',
  },
];

const AUDIENCE_LABEL: Record<BrilioAudienceSource, string> = {
  ALL_GUARDIANS: 'All School Guardians',
  OVERDUE_FEES: 'Overdue & Unpaid Fee Balances',
  CLASSROOM: 'Classroom Guardians',
  GRADE_LEVEL: 'Grade Level Guardians',
  CUSTOM_NUMBERS: 'Custom Phone Numbers',
  CSV_UPLOAD: 'CSV File Upload',
  CONTACT_GROUP: 'Brilio Contact Group',
};

const CAMPAIGN_STATUS_TONE: Record<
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

function computeSmsMetrics(message: string): {
  length: number;
  encoding: 'GSM-7' | 'Unicode';
  segments: number;
} {
  const length = message.length;
  const isGsm7 = /^[\x20-\x7E\r\n£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ€^{}[~\]|]*$/.test(message);
  const single = isGsm7 ? 160 : 70;
  const concat = isGsm7 ? 153 : 67;
  const segments = length === 0 ? 0 : length <= single ? 1 : Math.ceil(length / concat);
  return {
    length,
    encoding: isGsm7 ? 'GSM-7' : 'Unicode',
    segments,
  };
}

function parseCustomNumbers(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
}

function countCsvCandidateRows(csvText: string): number {
  return csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && /\d{7,}/.test(line)).length;
}

export default function BulkSmsPage() {
  const [searchParams] = useSearchParams();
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

  const initialAudienceParam = searchParams.get('audience') as BrilioAudienceSource | null;
  const initialAudience: BrilioAudienceSource =
    initialAudienceParam &&
    ['ALL_GUARDIANS', 'OVERDUE_FEES', 'CLASSROOM', 'GRADE_LEVEL', 'CUSTOM_NUMBERS'].includes(
      initialAudienceParam
    )
      ? initialAudienceParam
      : 'OVERDUE_FEES';

  const [loading, setLoading] = useState(hasAccess);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'compose' | 'history' | 'settings'>('compose');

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

  // Composer state
  const [provider, setProvider] = useState<SmsProviderName>('brilio');
  const [sendPath, setSendPath] = useState<BrilioSendPath>('direct');
  const [audienceSource, setAudienceSource] = useState<BrilioAudienceSource>(initialAudience);
  const [classroomId, setClassroomId] = useState<string>('');
  const [gradeLevelId, setGradeLevelId] = useState<string>('');
  const [customNumbersText, setCustomNumbersText] = useState('');
  const [csvFileName, setCsvFileName] = useState('');
  const [csvContent, setCsvContent] = useState('');
  const [contactGroupId, setContactGroupId] = useState('');

  const [smsType, setSmsType] = useState<BrilioSmsType>('transactional');
  const [senderId, setSenderId] = useState('DARASA360');
  const [campaignName, setCampaignName] = useState('');
  const [message, setMessage] = useState('');
  const [schedule, setSchedule] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scheduleTime, setScheduleTime] = useState('08:30');

  const [resolvedAudience, setResolvedAudience] = useState<BrilioResolvedRecipient[]>([]);
  const [skippedInvalidCount, setSkippedInvalidCount] = useState(0);
  const [resolvingAudience, setResolvingAudience] = useState(false);
  const [sending, setSending] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<BrilioSendBulkResponse | null>(null);

  // Settings state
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

  // History inspection modal
  const [inspectCampaign, setInspectCampaign] = useState<BrilioSmsCampaign | null>(null);

  const tenantId = tenant?.id ?? null;

  const loadState = useCallback(async () => {
    if (!tenantId || !hasAccess) return;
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
        setCfgAtUsername(smsState.config?.africastalking_username || smsState.africasTalkingUsername);
      }

      const activeProvider = smsState.config?.provider ?? 'brilio';
      setProvider(activeProvider);
      setCfgProvider(activeProvider);

      const resolvedSender = smsState.config?.sender_id || smsState.defaultSenderId || 'DARASA360';
      setSenderId(resolvedSender);
      setCfgSenderId(resolvedSender);
      setCfgAtSenderId(smsState.config?.africastalking_sender_id || resolvedSender);
      setSmsType(smsState.config?.default_sms_type ?? 'transactional');
      setCfgDefaultType(smsState.config?.default_sms_type ?? 'transactional');
      setCfgEnabled(smsState.config?.is_enabled ?? true);
      const groups = smsState.config?.saved_contact_groups ?? [];
      setCfgGroups(groups);
      if (groups.length > 0) {
        setContactGroupId((prev) => prev || groups[0].id);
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

  const scopedClassrooms = useMemo(
    () => classrooms.filter((c) => inScope(c.branch_id, currentBranchId)),
    [classrooms, currentBranchId]
  );

  useEffect(() => {
    if (scopedClassrooms.length > 0 && !classroomId) {
      setClassroomId(scopedClassrooms[0].id);
    }
  }, [scopedClassrooms, classroomId]);

  useEffect(() => {
    if (gradeLevels.length > 0 && !gradeLevelId) {
      setGradeLevelId(gradeLevels[0].id);
    }
  }, [gradeLevels, gradeLevelId]);

  const handleResolveAudience = useCallback(async () => {
    if (!tenantId) return;
    if (
      sendPath !== 'direct' ||
      !['ALL_GUARDIANS', 'OVERDUE_FEES', 'CLASSROOM', 'GRADE_LEVEL'].includes(audienceSource)
    ) {
      return;
    }
    setResolvingAudience(true);
    try {
      const res = await resolveBrilioSmsAudience({
        tenantId,
        audienceSource,
        branchId: currentBranchId === ALL_BRANCHES ? null : currentBranchId,
        classroomId: audienceSource === 'CLASSROOM' ? classroomId : null,
        gradeLevelId: audienceSource === 'GRADE_LEVEL' ? gradeLevelId : null,
      });
      setResolvedAudience(res.recipients);
      setSkippedInvalidCount(res.skippedInvalidCount);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not resolve guardian recipients.');
    } finally {
      setResolvingAudience(false);
    }
  }, [tenantId, sendPath, audienceSource, currentBranchId, classroomId, gradeLevelId]);

  useEffect(() => {
    if (
      !loading &&
      tenantId &&
      sendPath === 'direct' &&
      ['ALL_GUARDIANS', 'OVERDUE_FEES', 'CLASSROOM', 'GRADE_LEVEL'].includes(audienceSource)
    ) {
      void handleResolveAudience();
    }
  }, [loading, tenantId, sendPath, audienceSource, handleResolveAudience]);

  const customNumbers = useMemo(() => parseCustomNumbers(customNumbersText), [customNumbersText]);
  const csvRowEstimate = useMemo(() => countCsvCandidateRows(csvContent), [csvContent]);

  const effectiveRecipientCount = useMemo(() => {
    if (sendPath === 'direct') {
      return audienceSource === 'CUSTOM_NUMBERS'
        ? customNumbers.length
        : resolvedAudience.length;
    }
    if (sendPath === 'file_upload') {
      return csvRowEstimate;
    }
    return 0;
  }, [sendPath, audienceSource, customNumbers.length, resolvedAudience.length, csvRowEstimate]);

  const estimatedBatches = useMemo(() => {
    if (sendPath !== 'direct') return 1;
    return Math.max(1, Math.ceil(effectiveRecipientCount / 50));
  }, [sendPath, effectiveRecipientCount]);

  const smsMetrics = useMemo(() => computeSmsMetrics(message), [message]);

  const totalDispatchedRecipients = useMemo(
    () => campaigns.reduce((sum, c) => sum + Number(c.total_recipients ?? 0), 0),
    [campaigns]
  );
  const totalSpendKes = useMemo(
    () => campaigns.reduce((sum, c) => sum + Number(c.cost_kes ?? 0), 0),
    [campaigns]
  );

  const handleSendPathChange = (nextPath: BrilioSendPath) => {
    setSendPath(nextPath);
    if (nextPath === 'file_upload') {
      setAudienceSource('CSV_UPLOAD');
    } else if (nextPath === 'group') {
      setAudienceSource('CONTACT_GROUP');
    } else if (audienceSource === 'CSV_UPLOAD' || audienceSource === 'CONTACT_GROUP') {
      setAudienceSource('OVERDUE_FEES');
    }
  };

  const handleCsvUpload = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setCsvFileName(file.name);
    setCsvContent(text);
    toast.success(`Loaded ${file.name} (${countCsvCandidateRows(text)} recipient rows detected).`);
  };

  const handleDownloadSampleCsv = () => {
    const sample = 'name,phone\nGrace Wanjiku,+254712345678\nSamuel Ochieng,0722334455\n';
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'brilio-bulk-sms-sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendCampaign = async () => {
    if (!tenant) return;
    if (smsBlocked) {
      toast.error(
        approvalGate.blockReason('SEND_PARENT_MESSAGES') ??
          'Parent messaging is disabled until your school registration is approved.'
      );
      return;
    }
    if (!message.trim()) {
      toast.error('Please enter the SMS message body.');
      return;
    }
    if (message.length > 1600) {
      toast.error('Brilio Bulk SMS supports up to 1,600 characters per message.');
      return;
    }
    if (sendPath === 'direct' && effectiveRecipientCount === 0) {
      toast.error('Select an audience or enter at least one valid phone number.');
      return;
    }
    if (sendPath === 'file_upload' && !csvContent.trim()) {
      toast.error('Upload a CSV file containing recipient phone numbers.');
      return;
    }
    if (sendPath === 'group' && !contactGroupId.trim()) {
      toast.error('Enter or select a Brilio contact_group_id.');
      return;
    }

    setSending(true);
    try {
      const response = await sendBrilioBulkSms({
        tenantId: tenant.id,
        branchId: currentBranchId === ALL_BRANCHES ? null : currentBranchId,
        provider,
        africastalkingUsername:
          provider === 'africastalking'
            ? cfgAtUsername.trim() || africasTalkingUsername
            : undefined,
        campaignName: campaignName.trim() || undefined,
        audienceSource,
        sendPath,
        smsType,
        senderId: senderId.trim(),
        message,
        recipients:
          sendPath === 'direct'
            ? audienceSource === 'CUSTOM_NUMBERS'
              ? customNumbers
              : resolvedAudience
            : undefined,
        classroomId: audienceSource === 'CLASSROOM' ? classroomId : null,
        gradeLevelId: audienceSource === 'GRADE_LEVEL' ? gradeLevelId : null,
        contactGroupId: sendPath === 'group' ? contactGroupId.trim() : undefined,
        csvContent: sendPath === 'file_upload' ? csvContent : undefined,
        csvFileName: sendPath === 'file_upload' ? csvFileName || 'recipients.csv' : undefined,
        schedule: provider === 'brilio' && smsType === 'promotional' && schedule,
        date: provider === 'brilio' && smsType === 'promotional' && schedule ? scheduleDate : undefined,
        sendTime:
          provider === 'brilio' && smsType === 'promotional' && schedule ? scheduleTime : undefined,
      });

      setLastReceipt(response);
      const providerLabel = provider === 'africastalking' ? "Africa's Talking" : 'Brilio';
      toast.success(
        smsType === 'promotional' && schedule
          ? `Bulk SMS scheduled for ${scheduleDate} (${response.totalRecipients} recipients).`
          : `Dispatched ${response.totalRecipients} SMS via ${providerLabel} (Batch ${response.batchIds.join(', ')}).`
      );
      await loadState();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bulk SMS dispatch failed.');
    } finally {
      setSending(false);
    }
  };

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
        setProvider(saved.config.provider ?? cfgProvider);
        setSenderId(saved.config.sender_id);
        setSmsType(saved.config.default_sms_type);
        setCfgGroups(saved.config.saved_contact_groups ?? []);
      }
      toast.success('Bulk SMS gateway settings saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save Bulk SMS settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const inspectedRecipients = useMemo(() => {
    if (!inspectCampaign) return [];
    return recipientLogs.filter((r) => r.campaign_id === inspectCampaign.id);
  }, [inspectCampaign, recipientLogs]);

  if (!hasAccess) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="Communications"
          title="Brilio Bulk SMS"
          description="Guardian notices, fee reminders, and scheduled broadcasts powered by Brilio Technologies."
        />
        <Alert variant="destructive">
          <AlertDescription>
            You do not have Communications, Students, Invoices, or Finance permission to access Bulk SMS.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!tenant) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="Communications"
          title="Brilio Bulk SMS"
          description="Select a school workspace to compose and send SMS broadcasts."
        />
        <EmptyState
          title="No active school selected"
          description="Switch to a school tenant from the top selector before sending SMS campaigns."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Communications · Brilio & Africa's Talking"
        title="Bulk SMS & Parent Alerts"
        description={`Send transactional alerts, overdue fee reminders, CSV batches, or scheduled notices for ${branchName(
          currentBranchId === ALL_BRANCHES ? null : currentBranchId
        )}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/communications/messages">
                <Coins className="mr-1.5 h-3.5 w-3.5" />
                SMS Credits
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={brilioDocsUrl} target="_blank" rel="noopener noreferrer">
                <BookOpen className="mr-1.5 h-3.5 w-3.5" />
                Brilio API Docs
                <ExternalLink className="ml-1.5 h-3 w-3" />
              </a>
            </Button>
          </div>
        }
      />

      <PendingApprovalGuardNotice action="SEND_PARENT_MESSAGES" />

      {loading ? (
        <LoadingBlock label="Loading Brilio Bulk SMS workspace" />
      ) : error ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm font-medium text-destructive">Could not load Bulk SMS workspace</p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void loadState()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Card>
              <CardContent className="flex items-start justify-between p-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Active Sender ID
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold text-foreground">
                    {provider === 'africastalking'
                      ? cfgAtSenderId || config?.sender_id || defaultSenderId
                      : (config?.sender_id ?? defaultSenderId)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Approved alphanumeric ID (max 11 chars)
                  </p>
                </div>
                <MessageSquareText className="h-5 w-5 text-primary" />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-start justify-between p-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Gateway Mode
                  </p>
                  <p className="mt-1 text-xl font-bold text-foreground">
                    {provider === 'africastalking'
                      ? africasTalkingConfigured
                        ? "Africa's Talking"
                        : 'AT Simulation'
                      : liveGatewayConfigured
                        ? 'Live Brilio API'
                        : 'Simulation'}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {provider === 'africastalking'
                      ? `SDK user: ${africasTalkingUsername}`
                      : liveGatewayConfigured
                        ? 'Brilio v1 REST gateway'
                        : 'Safe preview without wallet charge'}
                  </p>
                </div>
                <CheckCircle2 className="h-5 w-5 text-primary" />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-start justify-between p-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Recipients Reached
                  </p>
                  <p className="tabular mt-1 text-xl font-bold text-foreground">
                    {totalDispatchedRecipients}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Across {campaigns.length} batch campaigns
                  </p>
                </div>
                <Users className="h-5 w-5 text-primary" />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-start justify-between p-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Reported SMS Cost
                  </p>
                  <p className="tabular mt-1 text-xl font-bold text-foreground">
                    {formatCurrency(totalSpendKes, 'KES')}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Aggregated KES spend
                  </p>
                </div>
                <Coins className="h-5 w-5 text-primary" />
              </CardContent>
            </Card>
          </div>

          <Tabs
            value={tab}
            onValueChange={(value) => setTab(value as 'compose' | 'history' | 'settings')}
            className="space-y-4"
          >
            <TabsList className="flex-wrap">
              <TabsTrigger value="compose">
                <Send className="mr-1.5 h-3.5 w-3.5" />
                Compose &amp; Send
              </TabsTrigger>
              <TabsTrigger value="history">
                <History className="mr-1.5 h-3.5 w-3.5" />
                Campaign History ({campaigns.length})
              </TabsTrigger>
              <TabsTrigger value="settings">
                <Settings2 className="mr-1.5 h-3.5 w-3.5" />
                Sender ID &amp; Groups
              </TabsTrigger>
            </TabsList>

            <TabsContent value="compose">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <Card className="lg:col-span-7">
                  <CardHeader>
                    <CardTitle className="text-base">Broadcast Composer</CardTitle>
                    <CardDescription>
                      {provider === 'africastalking' ? (
                        <>
                          Dispatch via <span className="font-mono">africastalking</span> SDK to school
                          guardians or custom phone numbers.
                        </>
                      ) : (
                        <>
                          Dispatch via Brilio&apos;s{' '}
                          <span className="font-mono">/v1/messages/send/</span> endpoint using direct
                          recipient batches (auto-chunked at 50), CSV upload, or a saved Brilio
                          contact group.
                        </>
                      )}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="space-y-2">
                      <Label>SMS Gateway Provider</Label>
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          variant={provider === 'brilio' ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => {
                            setProvider('brilio');
                            if (senderId === cfgAtSenderId && (config?.sender_id || defaultSenderId)) {
                              setSenderId(config?.sender_id || defaultSenderId);
                            }
                          }}
                        >
                          <Globe className="mr-1.5 h-3.5 w-3.5" />
                          Brilio Technologies
                        </Button>
                        <Button
                          type="button"
                          variant={provider === 'africastalking' ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => {
                            setProvider('africastalking');
                            setSchedule(false);
                            if (sendPath !== 'direct') {
                              handleSendPathChange('direct');
                            }
                            if (senderId === (config?.sender_id || defaultSenderId) && cfgAtSenderId) {
                              setSenderId(cfgAtSenderId);
                            }
                          }}
                        >
                          <Radio className="mr-1.5 h-3.5 w-3.5" />
                          Africa&apos;s Talking SDK
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>Delivery Channel (send_path)</Label>
                      <div className="grid grid-cols-3 gap-2">
                        <Button
                          type="button"
                          variant={sendPath === 'direct' ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => handleSendPathChange('direct')}
                        >
                          <Users className="mr-1.5 h-3.5 w-3.5" />
                          Direct (Auto-Batch)
                        </Button>
                        <Button
                          type="button"
                          variant={sendPath === 'file_upload' ? 'default' : 'outline'}
                          size="sm"
                          disabled={provider === 'africastalking'}
                          onClick={() => handleSendPathChange('file_upload')}
                        >
                          <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                          CSV Upload
                        </Button>
                        <Button
                          type="button"
                          variant={sendPath === 'group' ? 'default' : 'outline'}
                          size="sm"
                          disabled={provider === 'africastalking'}
                          onClick={() => handleSendPathChange('group')}
                        >
                          <Users className="mr-1.5 h-3.5 w-3.5" />
                          Saved Group
                        </Button>
                      </div>
                    </div>

                    {sendPath === 'direct' ? (
                      <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label htmlFor="sms-audience">School Audience Target</Label>
                            <Select
                              value={audienceSource}
                              onValueChange={(value) =>
                                setAudienceSource(value as BrilioAudienceSource)
                              }
                            >
                              <SelectTrigger id="sms-audience">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="OVERDUE_FEES">
                                  Overdue &amp; Unpaid Fee Guardians
                                </SelectItem>
                                <SelectItem value="ALL_GUARDIANS">All School Guardians</SelectItem>
                                <SelectItem value="CLASSROOM">Specific Classroom</SelectItem>
                                <SelectItem value="GRADE_LEVEL">Specific Grade Level</SelectItem>
                                <SelectItem value="CUSTOM_NUMBERS">
                                  Custom Phone Numbers
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          {audienceSource === 'CLASSROOM' ? (
                            <div className="space-y-1.5">
                              <Label htmlFor="sms-classroom">Classroom</Label>
                              <Select value={classroomId} onValueChange={setClassroomId}>
                                <SelectTrigger id="sms-classroom">
                                  <SelectValue placeholder="Choose classroom" />
                                </SelectTrigger>
                                <SelectContent>
                                  {scopedClassrooms.map((room) => (
                                    <SelectItem key={room.id} value={room.id}>
                                      {room.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ) : audienceSource === 'GRADE_LEVEL' ? (
                            <div className="space-y-1.5">
                              <Label htmlFor="sms-grade">Grade Level</Label>
                              <Select value={gradeLevelId} onValueChange={setGradeLevelId}>
                                <SelectTrigger id="sms-grade">
                                  <SelectValue placeholder="Choose grade level" />
                                </SelectTrigger>
                                <SelectContent>
                                  {gradeLevels.map((gl) => (
                                    <SelectItem key={gl.id} value={gl.id}>
                                      {gl.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ) : null}
                        </div>

                        {audienceSource === 'CUSTOM_NUMBERS' ? (
                          <div className="space-y-1.5">
                            <Label htmlFor="sms-custom-numbers">
                              Recipient Phone Numbers (comma or newline separated)
                            </Label>
                            <Textarea
                              id="sms-custom-numbers"
                              rows={3}
                              placeholder="+254712345678, 0722000111"
                              value={customNumbersText}
                              onChange={(e) => setCustomNumbersText(e.target.value)}
                            />
                            <p className="text-xs text-muted-foreground">
                              {customNumbers.length} numbers entered · Normalized to E.164 (+254...)
                              and chunked automatically in batches of 50.
                            </p>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span>
                              {resolvingAudience
                                ? 'Resolving guardian phone numbers...'
                                : `${resolvedAudience.length} verified recipient phone(s) matched`}
                              {skippedInvalidCount > 0
                                ? ` · ${skippedInvalidCount} invalid skipped`
                                : ''}
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => void handleResolveAudience()}
                              disabled={resolvingAudience}
                            >
                              Refresh Recipients
                            </Button>
                          </div>
                        )}
                      </div>
                    ) : null}

                    {sendPath === 'file_upload' ? (
                      <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Label htmlFor="sms-csv-upload">Upload Recipient CSV (file_upload)</Label>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleDownloadSampleCsv}
                          >
                            Download Sample CSV
                          </Button>
                        </div>
                        <Input
                          id="sms-csv-upload"
                          type="file"
                          accept=".csv,text/csv"
                          onChange={(e) => void handleCsvUpload(e.target.files?.[0])}
                        />
                        {csvFileName ? (
                          <p className="text-xs text-muted-foreground">
                            File: <span className="font-medium text-foreground">{csvFileName}</span>{' '}
                            · {csvRowEstimate} recipient rows detected
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {sendPath === 'group' ? (
                      <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-4">
                        <div className="space-y-1.5">
                          <Label htmlFor="sms-group-id">Brilio contact_group_id</Label>
                          {cfgGroups.length > 0 ? (
                            <Select value={contactGroupId} onValueChange={setContactGroupId}>
                              <SelectTrigger id="sms-group-id">
                                <SelectValue placeholder="Choose saved contact group" />
                              </SelectTrigger>
                              <SelectContent>
                                {cfgGroups.map((g) => (
                                  <SelectItem key={g.id} value={g.id}>
                                    {g.name} ({g.id})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : null}
                          <Input
                            aria-label="Custom Contact Group ID"
                            placeholder="Enter Brilio contact_group_id"
                            value={contactGroupId}
                            onChange={(e) => setContactGroupId(e.target.value)}
                          />
                        </div>
                      </div>
                    ) : null}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="sms-sender-id">Sender ID (max 11)</Label>
                        <Input
                          id="sms-sender-id"
                          maxLength={11}
                          value={senderId}
                          onChange={(e) => setSenderId(e.target.value)}
                          placeholder="DARASA360"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="sms-type">Message Type (sms_type)</Label>
                        <Select
                          value={smsType}
                          onValueChange={(value) => {
                            const next = value as BrilioSmsType;
                            setSmsType(next);
                            if (next !== 'promotional') setSchedule(false);
                          }}
                        >
                          <SelectTrigger id="sms-type">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="transactional">
                              Transactional (Immediate)
                            </SelectItem>
                            <SelectItem value="promotional">
                              Promotional (Schedulable)
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="sms-campaign-name">Campaign Name (optional)</Label>
                        <Input
                          id="sms-campaign-name"
                          value={campaignName}
                          onChange={(e) => setCampaignName(e.target.value)}
                          placeholder="Term 2 Fee Reminder"
                        />
                      </div>
                    </div>

                    {smsType === 'promotional' && provider === 'brilio' ? (
                      <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-4">
                        <div className="flex items-center justify-between">
                          <div className="space-y-0.5">
                            <Label htmlFor="sms-schedule-toggle" className="flex items-center gap-1.5">
                              <CalendarClock className="h-4 w-4 text-primary" />
                              Schedule Future Dispatch
                            </Label>
                            <p className="text-xs text-muted-foreground">
                              Brilio supports scheduled delivery on promotional campaigns.
                            </p>
                          </div>
                          <Switch
                            id="sms-schedule-toggle"
                            checked={schedule}
                            onCheckedChange={setSchedule}
                          />
                        </div>
                        {schedule ? (
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <Label htmlFor="sms-schedule-date">Send Date</Label>
                              <Input
                                id="sms-schedule-date"
                                type="date"
                                value={scheduleDate}
                                onChange={(e) => setScheduleDate(e.target.value)}
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor="sms-schedule-time">Send Time (EAT)</Label>
                              <Input
                                id="sms-schedule-time"
                                type="time"
                                value={scheduleTime}
                                onChange={(e) => setScheduleTime(e.target.value)}
                              />
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label htmlFor="sms-message-body">SMS Message</Label>
                        <div className="flex flex-wrap gap-1.5">
                          {SMS_TEMPLATES.map((tpl) => (
                            <Button
                              key={tpl.id}
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => {
                                setMessage(tpl.body);
                                setSmsType(tpl.smsType);
                                if (tpl.smsType !== 'promotional') setSchedule(false);
                              }}
                            >
                              {tpl.label}
                            </Button>
                          ))}
                        </div>
                      </div>
                      <Textarea
                        id="sms-message-body"
                        rows={5}
                        maxLength={1600}
                        placeholder="Compose message for parents/guardians (max 1,600 characters)..."
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                      />
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                          {smsMetrics.length} / 1,600 chars · {smsMetrics.segments}{' '}
                          {smsMetrics.encoding} segment(s)
                        </span>
                        {smsMetrics.encoding === 'Unicode' ? (
                          <span className="text-amber-600 dark:text-amber-400">
                            Unicode detected (70 chars/segment)
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <p className="text-xs text-muted-foreground">
                        {provider === 'africastalking'
                          ? africasTalkingConfigured
                            ? "Live key active: dispatches via Africa's Talking SDK."
                            : "Running in Simulation mode until AFRICASTALKING_API_KEY is configured."
                          : liveGatewayConfigured
                            ? 'Live key active: successful dispatches deduct from your Brilio SMS wallet.'
                            : 'Running in Simulation mode until BRILIO_API_KEY is configured.'}
                      </p>
                      <Button
                        type="button"
                        onClick={() => void handleSendCampaign()}
                        disabled={sending || smsBlocked}
                      >
                        <Send className="mr-1.5 h-4 w-4" />
                        {sending
                          ? 'Dispatching...'
                          : smsType === 'promotional' && schedule
                            ? 'Schedule Bulk SMS'
                            : 'Send Bulk SMS'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <div className="space-y-4 lg:col-span-5">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Dispatch Summary &amp; Batch Plan</CardTitle>
                      <CardDescription>
                        Pre-flight validation against {provider === 'africastalking' ? "Africa's Talking" : 'Brilio'} limits before sending.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      <div className="flex items-center justify-between border-b border-border/60 pb-2">
                        <span className="text-muted-foreground">Endpoint</span>
                        <span className="font-mono text-xs text-foreground">
                          {provider === 'africastalking'
                            ? 'AT SDK /version1/messaging'
                            : 'POST /v1/messages/send/'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between border-b border-border/60 pb-2">
                        <span className="text-muted-foreground">Audience</span>
                        <span className="font-medium text-foreground">
                          {AUDIENCE_LABEL[audienceSource]}
                        </span>
                      </div>
                      <div className="flex items-center justify-between border-b border-border/60 pb-2">
                        <span className="text-muted-foreground">Resolved Recipients</span>
                        <span className="tabular font-semibold text-foreground">
                          {sendPath === 'group' ? 'Brilio group members' : effectiveRecipientCount}
                        </span>
                      </div>
                      <div className="flex items-center justify-between border-b border-border/60 pb-2">
                        <span className="text-muted-foreground">API Batches (max 50/req)</span>
                        <span className="tabular font-medium text-foreground">
                          {estimatedBatches} request(s)
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Sender ID / Type</span>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline" className="font-mono text-xs">
                            {senderId || defaultSenderId}
                          </Badge>
                          <Badge variant="secondary" className="text-xs capitalize">
                            {smsType}
                          </Badge>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {lastReceipt ? (
                    <Card className="border-primary/40 bg-primary/5">
                      <CardHeader className="pb-2">
                        <CardTitle className="flex items-center gap-2 text-base">
                          <CheckCircle2 className="h-4 w-4 text-primary" />
                          {lastReceipt.provider === 'africastalking'
                            ? "Latest Africa's Talking Dispatch Receipt"
                            : 'Latest Brilio Dispatch Receipt'}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Status</span>
                          <StatusBadge
                            label={lastReceipt.campaign.status}
                            tone={CAMPAIGN_STATUS_TONE[lastReceipt.campaign.status]}
                          />
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Batch ID(s)</span>
                          <span className="font-mono font-semibold text-foreground">
                            {lastReceipt.batchIds.join(', ')}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Transaction ID(s)</span>
                          <span className="font-mono text-foreground">
                            {lastReceipt.transactionIds.join(', ')}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Recipients / Cost</span>
                          <span className="tabular font-semibold text-foreground">
                            {lastReceipt.totalRecipients} · KES {lastReceipt.costKes}
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  ) : null}

                  {sendPath === 'direct' &&
                  audienceSource !== 'CUSTOM_NUMBERS' &&
                  resolvedAudience.length > 0 ? (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm">Matched Guardian Preview</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ul className="max-h-56 space-y-1.5 overflow-y-auto text-xs">
                          {resolvedAudience.slice(0, 12).map((r) => (
                            <li
                              key={r.phoneNumber}
                              className="flex items-center justify-between rounded border border-border/60 px-2.5 py-1.5"
                            >
                              <span className="truncate font-medium text-foreground">
                                {r.recipientName || 'Guardian'}
                              </span>
                              <span className="font-mono text-muted-foreground">
                                {r.phoneNumber}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {resolvedAudience.length > 12 ? (
                          <p className="mt-2 text-xs text-muted-foreground">
                            +{resolvedAudience.length - 12} more recipients included in this send
                          </p>
                        ) : null}
                      </CardContent>
                    </Card>
                  ) : null}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="history">
              {campaigns.length === 0 ? (
                <EmptyState
                  title="No SMS campaigns sent yet"
                  description="Your Brilio Bulk SMS batches, batch_id references, and KES costs will appear here."
                />
              ) : (
                <Card>
                  <CardContent className="p-0">
                    <div className="w-full max-w-full overflow-x-auto bg-card">
                      <table className="w-full min-w-max text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Campaign</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Channel</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Sender</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Recipients</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Batch / Ref</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Cost (KES)</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Sent At</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {campaigns.map((camp) => (
                            <tr
                              key={camp.id}
                              className="border-b border-border/60 last:border-0 hover:bg-muted/50"
                            >
                              <td className="px-4 py-3">
                                <p className="font-medium text-foreground">
                                  {camp.campaign_name || AUDIENCE_LABEL[camp.audience_source]}
                                </p>
                                <p className="max-w-xs truncate text-xs text-muted-foreground">
                                  {camp.message}
                                </p>
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                                <span className="font-medium text-foreground">
                                  {(camp.provider ?? camp.metadata?.provider) === 'africastalking'
                                    ? "Africa's Talking"
                                    : 'Brilio'}
                                </span>{' '}
                                · <span className="font-mono">{camp.send_path}</span> · {camp.sms_type}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">
                                {camp.sender_id}
                              </td>
                              <td className="tabular whitespace-nowrap px-4 py-3 font-medium">
                                {camp.total_recipients}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">
                                #{(camp.batch_ids ?? []).join(', #') || '—'}
                              </td>
                              <td className="tabular whitespace-nowrap px-4 py-3">
                                {formatCurrency(Number(camp.cost_kes ?? 0), 'KES')}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <StatusBadge
                                  label={camp.status}
                                  tone={CAMPAIGN_STATUS_TONE[camp.status]}
                                />
                              </td>
                              <td className="tabular whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                                {formatDateTime(camp.created_at)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setInspectCampaign(camp)}
                                >
                                  Recipients
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="settings">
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
                      ) and Africa&apos;s Talking SDK defaults. API keys remain stored securely on
                      the server.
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
                      Register <span className="font-mono">contact_group_id</span> identifiers from
                      your Brilio dashboard for one-click group broadcasts.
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
            </TabsContent>
          </Tabs>
        </>
      )}

      <Dialog open={Boolean(inspectCampaign)} onOpenChange={() => setInspectCampaign(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              Campaign Recipients · {inspectCampaign?.campaign_name || inspectCampaign?.sender_id}
            </DialogTitle>
            <DialogDescription>
              Brilio Batch IDs: {(inspectCampaign?.batch_ids ?? []).join(', ') || '—'} · Transaction
              IDs: {(inspectCampaign?.transaction_ids ?? []).join(', ') || '—'}
            </DialogDescription>
          </DialogHeader>
          {inspectedRecipients.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              Recipient-level rows are recorded for direct and CSV sends. Group sends are expanded
              server-side inside Brilio using contact_group_id{' '}
              <span className="font-mono">{inspectCampaign?.contact_group_id}</span>.
            </p>
          ) : (
            <div className="max-h-80 overflow-y-auto rounded-md border border-border">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left uppercase tracking-wider text-muted-foreground">
                    <th className="px-3 py-2">Recipient</th>
                    <th className="px-3 py-2">Phone</th>
                    <th className="px-3 py-2">Batch</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {inspectedRecipients.map((row) => (
                    <tr key={row.id} className="border-b border-border/60 last:border-0">
                      <td className="px-3 py-2 font-medium text-foreground">
                        {row.recipient_name || '—'}
                      </td>
                      <td className="px-3 py-2 font-mono">{row.phone_number}</td>
                      <td className="px-3 py-2 font-mono text-muted-foreground">
                        #{row.brilio_batch_id ?? row.batch_index}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge
                          label={row.status}
                          tone={
                            row.status === 'FAILED'
                              ? 'critical'
                              : row.status === 'SCHEDULED'
                                ? 'caution'
                                : 'positive'
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
