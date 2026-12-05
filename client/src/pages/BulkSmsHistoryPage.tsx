import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Settings2 } from 'lucide-react';
import { BulkSmsWorkspaceShell } from '@/components/communications/BulkSmsWorkspaceShell';
import {
  AUDIENCE_LABEL,
  CAMPAIGN_STATUS_TONE,
  useBulkSmsWorkspace,
} from '@/components/communications/useBulkSmsWorkspace';
import { EmptyState } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { usePagination } from '@/hooks/use-pagination';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { BrilioCampaignStatus, BrilioSmsCampaign } from '@/types/types';

export default function BulkSmsHistoryPage() {
  const workspace = useBulkSmsWorkspace();
  const { campaigns, recipientLogs } = workspace;

  const [searchQuery, setSearchQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState<'all' | 'brilio' | 'africastalking'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | BrilioCampaignStatus>('all');
  const [inspectCampaign, setInspectCampaign] = useState<BrilioSmsCampaign | null>(null);

  const filteredCampaigns = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return campaigns.filter((camp) => {
      const campProvider =
        (camp.provider ?? camp.metadata?.provider) === 'africastalking'
          ? 'africastalking'
          : 'brilio';
      if (providerFilter !== 'all' && campProvider !== providerFilter) return false;
      if (statusFilter !== 'all' && camp.status !== statusFilter) return false;
      if (!query) return true;
      const label = camp.campaign_name || AUDIENCE_LABEL[camp.audience_source];
      return `${label} ${camp.message} ${camp.sender_id} ${(camp.batch_ids ?? []).join(' ')}`
        .toLowerCase()
        .includes(query);
    });
  }, [campaigns, searchQuery, providerFilter, statusFilter]);

  const pagination = usePagination(filteredCampaigns);

  const inspectedRecipients = useMemo(() => {
    if (!inspectCampaign) return [];
    return recipientLogs.filter((r) => r.campaign_id === inspectCampaign.id);
  }, [inspectCampaign, recipientLogs]);

  return (
    <BulkSmsWorkspaceShell
      workspace={workspace}
      title="SMS Campaign History"
      description="Inspect sent and scheduled Bulk SMS batches, delivery statuses, and recipient logs."
      extraActions={
        <>
          <Button size="sm" asChild>
            <Link to="/communications/sms">
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Compose &amp; Send
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to="/communications/sms/settings">
              <Settings2 className="mr-1.5 h-3.5 w-3.5" />
              Sender ID &amp; Groups
            </Link>
          </Button>
        </>
      }
    >
      {campaigns.length === 0 ? (
        <EmptyState
          title="No SMS campaigns sent yet"
          description="Your Brilio Bulk SMS batches, batch_id references, and KES costs will appear here."
          action={
            <Button size="sm" asChild>
              <Link to="/communications/sms">Compose your first SMS campaign</Link>
            </Button>
          }
        />
      ) : (
        <>
          <Card>
            <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="grid w-full gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sms-history-search">Search campaigns</Label>
                  <div className="relative">
                    <Search
                      aria-hidden="true"
                      className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                      id="sms-history-search"
                      type="search"
                      placeholder="Campaign name, message, or batch ID"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        pagination.setPage(1);
                      }}
                      className="pl-9"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sms-history-provider">Gateway</Label>
                  <Select
                    value={providerFilter}
                    onValueChange={(val) => {
                      setProviderFilter(val as 'all' | 'brilio' | 'africastalking');
                      pagination.setPage(1);
                    }}
                  >
                    <SelectTrigger id="sms-history-provider">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All gateways</SelectItem>
                      <SelectItem value="brilio">Brilio Technologies</SelectItem>
                      <SelectItem value="africastalking">Africa&apos;s Talking</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sms-history-status">Status</Label>
                  <Select
                    value={statusFilter}
                    onValueChange={(val) => {
                      setStatusFilter(val as 'all' | BrilioCampaignStatus);
                      pagination.setPage(1);
                    }}
                  >
                    <SelectTrigger id="sms-history-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All statuses</SelectItem>
                      <SelectItem value="SENT">Sent</SelectItem>
                      <SelectItem value="SCHEDULED">Scheduled</SelectItem>
                      <SelectItem value="SIMULATED">Simulated</SelectItem>
                      <SelectItem value="QUEUED">Queued</SelectItem>
                      <SelectItem value="PARTIAL">Partial</SelectItem>
                      <SelectItem value="FAILED">Failed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <p className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                Showing {filteredCampaigns.length} of {campaigns.length} campaign(s)
              </p>
            </CardContent>
          </Card>

          {filteredCampaigns.length === 0 ? (
            <EmptyState
              title="No matching campaigns"
              description="Try clearing your search or gateway filters to see all sent SMS campaigns."
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearchQuery('');
                    setProviderFilter('all');
                    setStatusFilter('all');
                    pagination.setPage(1);
                  }}
                >
                  Clear filters
                </Button>
              }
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
                      {pagination.pageItems.map((camp) => (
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
                          <td className="whitespace-nowrap px-4 py-3 font-medium tabular-nums">
                            {camp.total_recipients}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">
                            #{(camp.batch_ids ?? []).join(', #') || '—'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                            {formatCurrency(Number(camp.cost_kes ?? 0), 'KES')}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <StatusBadge
                              label={camp.status}
                              tone={CAMPAIGN_STATUS_TONE[camp.status]}
                            />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted-foreground">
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
                <TablePagination
                  page={pagination.page}
                  pageSize={pagination.pageSize}
                  totalItems={pagination.totalItems}
                  onPageChange={pagination.setPage}
                  onPageSizeChange={pagination.setPageSize}
                  itemLabel="campaigns"
                />
              </CardContent>
            </Card>
          )}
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
    </BulkSmsWorkspaceShell>
  );
}
