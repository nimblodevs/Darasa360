import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Building2, Coins, Globe2, Pencil, Plus, Power, RotateCcw, Save, School } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge, TENANT_STATUS_TONE } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FloatingInput } from '@/components/ui/floating-input';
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
import { createBranch, logAudit, updateBranch, updateTenant } from '@/lib/api';
import { formatDate, TENANT_STATUS_LABEL } from '@/lib/format';
import { TenantSubscriptionPanel } from '@/components/payments/TenantSubscriptionPanel';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import type { Branch, Tenant, TenantStatus } from '@/types/types';

interface BranchForm {
  name: string;
  code: string;
  timezone: string;
  currency: string;
  city: string;
  line1: string;
  is_active: boolean;
}

const EMPTY_BRANCH: BranchForm = {
  name: '',
  code: '',
  timezone: 'Africa/Nairobi',
  currency: 'KES',
  city: '',
  line1: '',
  is_active: true,
};

const TENANT_STATUSES: TenantStatus[] = ['ACTIVE', 'SUSPENDED', 'TRIAL', 'ARCHIVED'];

function settingValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function settingKey(key: string): string {
  return key.replace(/_/g, ' ');
}

function TenantIdentityCard({
  tenant,
  refresh,
}: {
  tenant: Tenant;
  refresh: () => Promise<void>;
}) {
  const [tenantForm, setTenantForm] = useState({
    name: tenant.name,
    slug: tenant.slug,
    domain: tenant.domain ?? '',
    status: tenant.status,
  });
  const [savingTenant, setSavingTenant] = useState(false);

  async function saveTenant() {
    const name = tenantForm.name.trim();
    const slug = tenantForm.slug.trim();
    if (!name || !slug) {
      toast.error('Tenant name and slug are required.');
      return;
    }
    const patch = {
      name,
      slug,
      domain: tenantForm.domain.trim() || null,
      status: tenantForm.status,
    };
    setSavingTenant(true);
    try {
      await updateTenant(tenant.id, patch);
      await logAudit({
        action: 'UPDATE',
        entity_type: 'Tenant',
        entity_id: tenant.id,
        old_values: {
          name: tenant.name,
          slug: tenant.slug,
          domain: tenant.domain,
          status: tenant.status,
        },
        new_values: patch,
      });
      await refresh();
      toast.success('Tenant profile saved.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save the tenant profile.');
    } finally {
      setSavingTenant(false);
    }
  }

  function resetTenantForm() {
    setTenantForm({
      name: tenant.name,
      slug: tenant.slug,
      domain: tenant.domain ?? '',
      status: tenant.status,
    });
  }

  return (
    <Card className="paper-surface md:col-span-2">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Institutional identity</CardTitle>
        <p className="text-sm text-muted-foreground">
          These values appear on documents, invoices and the workspace switcher.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FloatingInput
            id="tenant-name"
            label="Tenant name"
            labelBgClassName="bg-card"
            value={tenantForm.name}
            onChange={(e) => setTenantForm((f) => ({ ...f, name: e.target.value }))}
          />
          <FloatingInput
            id="tenant-slug"
            label="Slug"
            labelBgClassName="bg-card"
            value={tenantForm.slug}
            onChange={(e) => setTenantForm((f) => ({ ...f, slug: e.target.value }))}
          />
          <FloatingInput
            id="tenant-domain"
            label="Domain"
            labelBgClassName="bg-card"
            value={tenantForm.domain}
            onChange={(e) => setTenantForm((f) => ({ ...f, domain: e.target.value }))}
          />
          <div className="space-y-1.5">
            <Label htmlFor="tenant-status">Status</Label>
            <Select
              value={tenantForm.status}
              onValueChange={(value) =>
                setTenantForm((f) => ({ ...f, status: value as TenantStatus }))
              }
            >
              <SelectTrigger id="tenant-status" className="h-9 px-3">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TENANT_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {TENANT_STATUS_LABEL[status]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="ink-divider" />

        <div className="flex flex-wrap items-center gap-2">
          <Button className="h-9" onClick={() => void saveTenant()} disabled={savingTenant}>
            <Save />
            {savingTenant ? 'Saving' : 'Save changes'}
          </Button>
          <Button
            variant="outline"
            className="h-9"
            onClick={resetTenantForm}
            disabled={savingTenant}
          >
            <RotateCcw />
            Reset
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function OrganizationPage() {
  const [searchParams] = useSearchParams();
  const { profile } = useAuth();
  const { tenant, branches, loading, refresh, isPlatformAdmin } = useWorkspace();
  const [activeTab, setActiveTab] = useState(() =>
    searchParams.get('tab') === 'billing'
      ? 'billing'
      : searchParams.get('tab') === 'branches'
        ? 'branches'
        : 'profile'
  );

  const [branchDialogOpen, setBranchDialogOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [branchForm, setBranchForm] = useState<BranchForm>(EMPTY_BRANCH);
  const [savingBranch, setSavingBranch] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const settingEntries = useMemo(() => Object.entries(tenant?.settings ?? {}), [tenant]);

  const activeBranches = branches.filter((b) => b.is_active).length;
  const distinctCurrencies = new Set(branches.map((b) => b.currency)).size;
  const branchesPagination = usePagination(branches);

  function openCreateBranch() {
    setEditingBranch(null);
    setBranchForm(EMPTY_BRANCH);
    setBranchDialogOpen(true);
  }

  function openEditBranch(branch: Branch) {
    setEditingBranch(branch);
    setBranchForm({
      name: branch.name,
      code: branch.code,
      timezone: branch.timezone,
      currency: branch.currency,
      city: branch.address?.city ?? '',
      line1: branch.address?.line1 ?? '',
      is_active: branch.is_active,
    });
    setBranchDialogOpen(true);
  }

  async function saveBranch() {
    const name = branchForm.name.trim();
    const code = branchForm.code.trim().toUpperCase();
    const timezone = branchForm.timezone.trim();
    const currency = branchForm.currency.trim().toUpperCase();
    if (!name || !code || !timezone) {
      toast.error('Branch name, code and timezone are required.');
      return;
    }
    if (!/^[A-Z]{3}$/.test(currency)) {
      toast.error('Currency must be a three-letter ISO code, for example KES.');
      return;
    }
    const address = {
      ...(editingBranch?.address ?? {}),
      city: branchForm.city.trim(),
      line1: branchForm.line1.trim(),
    };
    const payload = {
      name,
      code,
      timezone,
      currency,
      address,
      is_active: branchForm.is_active,
    };
    setSavingBranch(true);
    try {
      if (editingBranch) {
        await updateBranch(editingBranch.id, payload);
        await logAudit({
          action: 'UPDATE',
          entity_type: 'Branch',
          entity_id: editingBranch.id,
          old_values: {
            name: editingBranch.name,
            code: editingBranch.code,
            timezone: editingBranch.timezone,
            currency: editingBranch.currency,
            address: editingBranch.address,
            is_active: editingBranch.is_active,
          },
          new_values: payload,
        });
        toast.success('Branch updated.');
      } else {
        if (!tenant) throw new Error('Tenant record is unavailable.');
        const id = crypto.randomUUID();
        await createBranch({ id, tenant_id: tenant.id, ...payload });
        await logAudit({
          action: 'CREATE',
          entity_type: 'Branch',
          entity_id: id,
          new_values: payload,
        });
        toast.success('Branch created.');
      }
      setBranchDialogOpen(false);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save the branch.');
    } finally {
      setSavingBranch(false);
    }
  }

  async function toggleBranch(branch: Branch) {
    if (branch.is_active && activeBranches <= 1) {
      toast.error('A school must keep at least one active branch.');
      return;
    }
    const wasMultiBranch = tenant?.school_type === 'MULTI_BRANCH';
    setTogglingId(branch.id);
    try {
      await updateBranch(branch.id, { is_active: !branch.is_active });
      await logAudit({
        action: 'UPDATE',
        entity_type: 'Branch',
        entity_id: branch.id,
        old_values: { is_active: branch.is_active },
        new_values: { is_active: !branch.is_active },
      });
      await refresh();
      if (branch.is_active && wasMultiBranch && activeBranches === 2) {
        toast.success(`${branch.name} deactivated. The school is now standalone.`);
      } else if (!branch.is_active && !wasMultiBranch) {
        toast.success(`${branch.name} activated. The school is now multi-branch.`);
      } else {
        toast.success(
          branch.is_active ? `${branch.name} deactivated.` : `${branch.name} activated.`
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not change the branch status.');
    } finally {
      setTogglingId(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Organisation" title="Tenant & branches" description="Loading organisation records." />
        <LoadingBlock label="Loading organisation" />
      </div>
    );
  }

  if (!tenant) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Organisation" title="Tenant & branches" />
        <EmptyState
          title="No tenant record"
          description="This workspace is not linked to a tenant yet. Contact the platform administrator to provision one."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Organisation"
        title="Tenant & branches"
        description="Maintain the institutional identity of the group and the branch network that reports into it."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/school-profile">
                <School className="h-4 w-4" />
                <span className="hidden md:inline">School profile</span>
              </Link>
            </Button>
            {isPlatformAdmin ? (
              <Button variant="outline" size="sm" asChild>
                <Link to="/onboard">
                  <Plus className="h-4 w-4" />
                  <span className="hidden md:inline">Onboard school</span>
                </Link>
              </Button>
            ) : null}
            <StatusBadge
              label={TENANT_STATUS_LABEL[tenant.status]}
              tone={TENANT_STATUS_TONE[tenant.status]}
            />
          </div>
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="h-9 rounded-sm border border-border bg-muted/60 p-1">
          <TabsTrigger
            value="profile"
            className="rounded-sm px-4 text-xs uppercase tracking-[0.16em]"
          >
            Tenant profile
          </TabsTrigger>
          <TabsTrigger
            value="branches"
            className="rounded-sm px-4 text-xs uppercase tracking-[0.16em]"
          >
            Branches
          </TabsTrigger>
          <TabsTrigger
            value="billing"
            className="rounded-sm px-4 text-xs uppercase tracking-[0.16em]"
          >
            Plan &amp; Billing
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="mt-0 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <TenantIdentityCard key={`${tenant.id}-${tenant.updated_at}`} tenant={tenant} refresh={refresh} />

            <div className="space-y-4">
              <Card className="paper-surface">
                <CardContent className="space-y-4 p-5">
                  <div className="flex items-center gap-3">
                    <span className="seal-stamp h-10 w-10 text-sm">
                      {tenant.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{tenant.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{tenant.slug}</p>
                    </div>
                  </div>
                  <div className="ink-divider" />
                  <dl className="space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Structure</dt>
                      <dd className="font-medium text-foreground">
                        {tenant.school_type === 'MULTI_BRANCH' ? 'Multi-branch' : 'Standalone'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Status</dt>
                      <dd>
                        <StatusBadge
                          label={TENANT_STATUS_LABEL[tenant.status]}
                          tone={TENANT_STATUS_TONE[tenant.status]}
                        />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Created</dt>
                      <dd className="text-foreground">{formatDate(tenant.created_at)}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Last updated</dt>
                      <dd className="text-foreground">{formatDate(tenant.updated_at)}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Domain</dt>
                      <dd className="truncate text-foreground">{tenant.domain ?? '—'}</dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Tenant settings</CardTitle>
                  <p className="text-sm text-muted-foreground">Read-only configuration keys.</p>
                </CardHeader>
                <CardContent>
                  {settingEntries.length === 0 ? (
                    <p className="py-4 text-sm text-muted-foreground">
                      No settings recorded for this tenant.
                    </p>
                  ) : (
                    <dl className="space-y-2">
                      {settingEntries.map(([key, value]) => (
                        <div
                          key={key}
                          className="flex items-start justify-between gap-3 border-b border-border/60 pb-2 last:border-0 last:pb-0"
                        >
                          <dt className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            {settingKey(key)}
                          </dt>
                          <dd className="max-w-[60%] break-words text-right text-sm text-foreground">
                            {settingValue(value)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="branches" className="mt-0 space-y-4">
          <Card className="paper-surface">
            <CardContent className="grid grid-cols-1 divide-y divide-border p-0 md:grid-cols-3 md:divide-x md:divide-y-0">
              <div className="flex items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    Total branches
                  </p>
                  <p className="mt-1 text-2xl font-semibold leading-none text-foreground">
                    {branches.length}
                  </p>
                </div>
                <Building2 className="h-5 w-5 text-primary" strokeWidth={1.5} />
              </div>
              <div className="flex items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    Active branches
                  </p>
                  <p className="mt-1 text-2xl font-semibold leading-none text-foreground">
                    {activeBranches}
                  </p>
                </div>
                <Globe2 className="h-5 w-5 text-primary" strokeWidth={1.5} />
              </div>
              <div className="flex items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    Currencies in use
                  </p>
                  <p className="mt-1 text-2xl font-semibold leading-none text-foreground">
                    {distinctCurrencies}
                  </p>
                </div>
                <Coins className="h-5 w-5 text-primary" strokeWidth={1.5} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-col gap-3 pb-3 md:flex-row md:items-center md:justify-between">
              <div>
                <CardTitle className="text-base">Branch register</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Each branch keeps its own timezone, currency and address.
                </p>
              </div>
              <Button size="sm" className="h-8" onClick={openCreateBranch}>
                <Plus />
                New branch
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {branches.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    title="No branches yet"
                    description="Create the first branch so students, classrooms and invoices can be scoped to a campus."
                    action={
                      <Button size="sm" className="h-8" onClick={openCreateBranch}>
                        <Plus />
                        New branch
                      </Button>
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="w-full max-w-full overflow-x-auto bg-card">
                  <table className="w-full min-w-max text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                        <th className="whitespace-nowrap px-5 py-3 font-medium">Name</th>
                        <th className="whitespace-nowrap px-5 py-3 font-medium">Code</th>
                        <th className="whitespace-nowrap px-5 py-3 font-medium">Timezone</th>
                        <th className="whitespace-nowrap px-5 py-3 font-medium">Currency</th>
                        <th className="whitespace-nowrap px-5 py-3 font-medium">City</th>
                        <th className="whitespace-nowrap px-5 py-3 font-medium">Status</th>
                        <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {branchesPagination.pageItems.map((branch) => (
                        <tr key={branch.id} className="border-b border-border/60 last:border-0">
                          <td className="whitespace-nowrap px-5 py-3 font-medium text-foreground">
                            {branch.name}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                            {branch.code}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                            {branch.timezone}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                            {branch.currency}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                            {branch.address?.city || '—'}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3">
                            <StatusBadge
                              label={branch.is_active ? 'Active' : 'Inactive'}
                              tone={branch.is_active ? 'positive' : 'neutral'}
                            />
                          </td>
                          <td className="whitespace-nowrap px-5 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 px-2"
                                onClick={() => openEditBranch(branch)}
                              >
                                <Pencil />
                                Edit
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 px-2"
                                onClick={() => void toggleBranch(branch)}
                                disabled={togglingId === branch.id}
                              >
                                <Power />
                                {branch.is_active ? 'Deactivate' : 'Activate'}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  page={branchesPagination.page}
                  pageSize={branchesPagination.pageSize}
                  totalItems={branchesPagination.totalItems}
                  onPageChange={branchesPagination.setPage}
                  onPageSizeChange={branchesPagination.setPageSize}
                  itemLabel="branches"
                />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="billing" className="mt-0 space-y-4">
          <Card className="paper-surface">
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">School fee payouts (Stripe Connect)</p>
                <p className="text-xs text-muted-foreground">
                  Manage connected school bank payouts and destination charge refunds in Finance Setup.
                </p>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link to="/finance/setup?tab=payouts">
                  Payout settings
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <TenantSubscriptionPanel tenantId={tenant.id} email={profile?.email ?? undefined} />
        </TabsContent>
      </Tabs>

      <Dialog open={branchDialogOpen} onOpenChange={setBranchDialogOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingBranch ? 'Edit branch' : 'New branch'}</DialogTitle>
            <DialogDescription>
              {editingBranch
                ? 'Update the campus details. Changes are recorded in the audit trail.'
                : 'Register a campus with its own timezone, currency and address.'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FloatingInput
              id="branch-name"
              label="Branch name"
              containerClassName="md:col-span-2"
              value={branchForm.name}
              onChange={(e) => setBranchForm((f) => ({ ...f, name: e.target.value }))}
            />
            <FloatingInput
              id="branch-code"
              label="Code"
              value={branchForm.code}
              onChange={(e) => setBranchForm((f) => ({ ...f, code: e.target.value }))}
            />
            <FloatingInput
              id="branch-timezone"
              label="Timezone"
              value={branchForm.timezone}
              onChange={(e) => setBranchForm((f) => ({ ...f, timezone: e.target.value }))}
            />
            <FloatingInput
              id="branch-currency"
              label="Currency"
              className="uppercase"
              maxLength={3}
              value={branchForm.currency}
              onChange={(e) => setBranchForm((f) => ({ ...f, currency: e.target.value }))}
            />
            <FloatingInput
              id="branch-city"
              label="City"
              value={branchForm.city}
              onChange={(e) => setBranchForm((f) => ({ ...f, city: e.target.value }))}
            />
            <FloatingInput
              id="branch-line1"
              label="Address line"
              containerClassName="md:col-span-2"
              value={branchForm.line1}
              onChange={(e) => setBranchForm((f) => ({ ...f, line1: e.target.value }))}
            />
            <div className="flex items-center justify-between gap-3 rounded-sm border border-border bg-muted/30 px-3 py-2 md:col-span-2">
              <div>
                <p className="text-sm font-medium text-foreground">Branch is active</p>
                <p className="text-xs text-muted-foreground">
                  Inactive branches stay on record but are hidden from daily operations.
                </p>
              </div>
              <Switch
                checked={branchForm.is_active}
                onCheckedChange={(checked) =>
                  setBranchForm((f) => ({ ...f, is_active: checked }))
                }
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="h-9"
              onClick={() => setBranchDialogOpen(false)}
              disabled={savingBranch}
            >
              Cancel
            </Button>
            <Button className="h-9" onClick={() => void saveBranch()} disabled={savingBranch}>
              {savingBranch ? 'Saving' : editingBranch ? 'Save branch' : 'Create branch'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}