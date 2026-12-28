import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquareText, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { PendingApprovalGuardNotice } from '@/components/common/PendingApprovalBanner';
import { TablePagination } from '@/components/common/TablePagination';
import { MoneyDisplay } from '@/components/wallets/MoneyDisplay';
import { WalletAccessDenied } from '@/components/wallets/WalletAccessDenied';
import { Badge } from '@/components/ui/badge';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import type { PageSizeOption } from '@/hooks/use-pagination';
import { createGuardianProfile, fetchAdminParents } from '@/lib/api';
import { getParErrorMessage } from '@/lib/par-errors';
import { parKeys } from '@/lib/par-keys';
import { hasParPermission } from '@/lib/par-permissions';
import { getTenantApprovalGate } from '@/lib/school-approvals';

export default function AdminParentsPage() {
  const queryClient = useQueryClient();
  const { guardian, isPlatformAdmin, isAdmin, can, canPar, tenant } = useWorkspace();
  const approvalGate = getTenantApprovalGate(tenant);
  const parentLoginsBlocked = !approvalGate.canPerform('CREATE_PARENT_LOGINS');

  const canReadAll = canPar
    ? canPar('PAR_READ_ALL')
    : hasParPermission(
        { isPlatformAdmin, isAdmin, can, hasOwnProfile: Boolean(guardian) },
        'PAR_READ_ALL'
      );
  const canCreate = canPar
    ? canPar('PAR_LINK')
    : hasParPermission(
        { isPlatformAdmin, isAdmin, can, hasOwnProfile: Boolean(guardian) },
        'PAR_LINK'
      );
  const missingTenantContext = isPlatformAdmin && !tenant;

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState<PageSizeOption>(25);

  const [createOpen, setCreateOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [occupation, setOccupation] = useState('');
  const [employer, setEmployer] = useState('');
  const [address, setAddress] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPageIndex(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const queryParams = {
    search: debouncedSearch,
    limit: pageSize,
    offset: pageIndex * pageSize,
  };

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: parKeys.adminParents(queryParams),
    queryFn: () => fetchAdminParents(queryParams),
    enabled: canReadAll && !missingTenantContext,
  });

  const createMutation = useMutation({
    mutationFn: () => {
      if (parentLoginsBlocked) {
        return Promise.reject(
          new Error(
            approvalGate.blockReason('CREATE_PARENT_LOGINS') ??
              'Creating parent portal logins is disabled until school approval.'
          )
        );
      }
      return createGuardianProfile({
        firstName,
        lastName,
        phone,
        email,
        occupation: occupation.trim() || null,
        employer: employer.trim() || null,
        address: address.trim() || null,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: parKeys.all });
      setCreateOpen(false);
      setFirstName('');
      setLastName('');
      setPhone('');
      setEmail('');
      setOccupation('');
      setEmployer('');
      setAddress('');
      toast.success('Parent profile created.');
    },
    onError: (err) => {
      toast.error(getParErrorMessage(err));
    },
  });

  if (!canReadAll) {
    return (
      <WalletAccessDenied
        message="You do not have permission to view the parent and guardian directory."
        fallbackTo="/"
        fallbackLabel="Back to dashboard"
      />
    );
  }

  if (missingTenantContext) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Students · Guardians"
          title="Parents & Guardians"
          description="Select a school to browse guardian profiles and student links."
        />
        <EmptyState
          title="No school selected"
          description="Choose a school from the school switcher above or open School Directory to view its parents and guardians."
          action={
            <Button asChild size="sm">
              <Link to="/schools">Open School Directory</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const items = data?.items ?? [];
  const totalCount = data?.total_count ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Students · Guardians"
        title="Parents & Guardians"
        description="Search registered parents and guardians, inspect linked students, and manage household details."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/communications/sms?audience=ALL_GUARDIANS">
                <MessageSquareText className="h-4 w-4" />
                Bulk SMS
              </Link>
            </Button>
            {canCreate ? (
              <Button size="sm" onClick={() => setCreateOpen(true)} disabled={parentLoginsBlocked}>
                <Plus className="h-4 w-4" />
                New parent
              </Button>
            ) : null}
          </div>
        }
      />

      <PendingApprovalGuardNotice action="CREATE_PARENT_LOGINS" />

      <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
        <CardHeader className="border-b border-border/60 px-5 py-4">
          <CardTitle className="text-base">Search directory</CardTitle>
        </CardHeader>
        <CardContent className="p-5">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by name, phone, or email"
              className="pl-9"
              aria-label="Search parents"
            />
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <LoadingBlock label="Loading parent directory" />
      ) : isError ? (
        <Card className="rounded-2xl border-border/80 bg-card">
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm text-destructive">{getParErrorMessage(error)}</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <EmptyState
          title="No parents found"
          description="No guardian records match your search query."
          action={
            canCreate ? (
              <Button size="sm" onClick={() => setCreateOpen(true)} disabled={parentLoginsBlocked}>
                <Plus className="h-4 w-4" />
                Add parent profile
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden rounded-2xl border-border/80 bg-card shadow-xs">
          <div className="w-full overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Parent / Guardian</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Occupation</TableHead>
                  <TableHead className="text-right">Children</TableHead>
                  <TableHead>Fee payer</TableHead>
                  <TableHead className="text-right">Wallet balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">
                      <Link
                        to={`/admin/parents/${item.id}`}
                        className="text-primary underline-offset-2 hover:underline"
                      >
                        {item.first_name} {item.last_name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <div className="text-xs">
                        <p className="text-foreground">{item.phone || '—'}</p>
                        <p className="text-muted-foreground">{item.email || '—'}</p>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {item.occupation ? (
                        <>
                          <p className="text-foreground">{item.occupation}</p>
                          {item.employer ? <p>{item.employer}</p> : null}
                        </>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="tabular text-right">{item.active_children_count}</TableCell>
                    <TableCell>
                      {item.fee_payer_count > 0 ? (
                        <Badge className="border-blue-500/30 bg-blue-500/15 text-blue-700 dark:text-blue-300">
                          Fee payer ({item.fee_payer_count})
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      <MoneyDisplay cents={item.wallet_balance_cents} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <TablePagination
            page={pageIndex + 1}
            pageSize={pageSize}
            totalItems={totalCount}
            onPageChange={(nextPage) => setPageIndex(Math.max(0, nextPage - 1))}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPageIndex(0);
            }}
            itemLabel="parents"
            className="px-5"
          />
        </Card>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New parent profile</DialogTitle>
            <DialogDescription>
              Create a parent or guardian record. You can link them to one or more students afterward.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FloatingInput
                id="cp-first"
                label="First name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
              <FloatingInput
                id="cp-last"
                label="Last name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
              />
              <FloatingInput
                id="cp-phone"
                label="Phone number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
              <FloatingInput
                id="cp-email"
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <FloatingInput
                id="cp-occupation"
                label="Occupation"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
              />
              <FloatingInput
                id="cp-employer"
                label="Employer"
                value={employer}
                onChange={(e) => setEmployer(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cp-address">Address</Label>
              <Textarea
                id="cp-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                rows={2}
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={createMutation.isPending}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating…' : 'Create parent'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
