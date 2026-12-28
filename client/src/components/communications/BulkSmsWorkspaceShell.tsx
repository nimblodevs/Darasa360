import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Coins,
  ExternalLink,
  MessageSquareText,
  Users,
} from 'lucide-react';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { PendingApprovalGuardNotice } from '@/components/common/PendingApprovalBanner';
import type { BulkSmsWorkspaceState } from '@/components/communications/useBulkSmsWorkspace';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ALL_BRANCHES } from '@/contexts/WorkspaceContext';
import { formatCurrency } from '@/lib/format';
import type { SmsProviderName } from '@/types/types';

interface BulkSmsWorkspaceShellProps {
  workspace: BulkSmsWorkspaceState;
  title?: string;
  description?: string;
  activeProvider?: SmsProviderName;
  activeSenderIdOverride?: string;
  extraActions?: ReactNode;
  children: ReactNode;
}

export function BulkSmsWorkspaceShell({
  workspace,
  title = 'Bulk SMS & Parent Alerts',
  description,
  activeProvider,
  activeSenderIdOverride,
  extraActions,
  children,
}: BulkSmsWorkspaceShellProps) {
  const {
    tenant,
    hasAccess,
    loading,
    error,
    config,
    campaigns,
    liveGatewayConfigured,
    defaultSenderId,
    brilioDocsUrl,
    africasTalkingConfigured,
    africasTalkingUsername,
    totalDispatchedRecipients,
    totalSpendKes,
    currentBranchId,
    branchName,
    loadState,
  } = workspace;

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

  const provider = activeProvider ?? config?.provider ?? 'brilio';
  const displayedSenderId =
    activeSenderIdOverride ||
    (provider === 'africastalking'
      ? config?.africastalking_sender_id || config?.sender_id || defaultSenderId
      : config?.sender_id || defaultSenderId);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Communications · Bulk SMS"
        title={title}
        description={
          description ??
          `Send transactional alerts, overdue fee reminders, CSV batches, or scheduled notices for ${branchName(
            currentBranchId === ALL_BRANCHES ? null : currentBranchId
          )}.`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {extraActions}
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
                    {displayedSenderId}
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
                  <p className="mt-1 text-xl font-bold tabular-nums text-foreground">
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
                  <p className="mt-1 text-xl font-bold tabular-nums text-foreground">
                    {formatCurrency(totalSpendKes, 'KES')}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Aggregated KES spend</p>
                </div>
                <Coins className="h-5 w-5 text-primary" />
              </CardContent>
            </Card>
          </div>

          {children}
        </>
      )}
    </div>
  );
}
