import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock, Mail, Pencil, Phone, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge, STUDENT_STATUS_TONE } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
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
import { fetchAdminParentDetail, updateGuardianProfile } from '@/lib/api';
import { RELATIONSHIP_LABEL, STUDENT_STATUS_LABEL } from '@/lib/format';
import { getParErrorMessage } from '@/lib/par-errors';
import { parKeys } from '@/lib/par-keys';
import { hasParPermission } from '@/lib/par-permissions';
import { hasWalletPermission } from '@/lib/wallet-permissions';

export default function AdminParentDetailPage() {
  const { parentId = '' } = useParams<{ parentId: string }>();
  const queryClient = useQueryClient();
  const { guardian, isPlatformAdmin, isAdmin, can, canPar, canWallet, tenant } = useWorkspace();

  const canReadAll = canPar
    ? canPar('PAR_READ_ALL')
    : hasParPermission(
        { isPlatformAdmin, isAdmin, can, hasOwnProfile: Boolean(guardian) },
        'PAR_READ_ALL'
      );
  const canEdit = canPar
    ? canPar('PAR_UPDATE_FLAGS')
    : hasParPermission(
        { isPlatformAdmin, isAdmin, can, hasOwnProfile: Boolean(guardian) },
        'PAR_UPDATE_FLAGS'
      );
  const canReadWallets = canWallet
    ? canWallet('WALLET_READ_ALL')
    : hasWalletPermission(
        { isPlatformAdmin, isAdmin, can, hasOwnWallet: Boolean(guardian) },
        'WALLET_READ_ALL'
      );
  const missingTenantContext = isPlatformAdmin && !tenant;

  const [editOpen, setEditOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [occupation, setOccupation] = useState('');
  const [employer, setEmployer] = useState('');
  const [address, setAddress] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: parKeys.adminParent(parentId),
    queryFn: () => fetchAdminParentDetail(parentId),
    enabled: canReadAll && !missingTenantContext && Boolean(parentId),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      updateGuardianProfile({
        parentId,
        firstName,
        lastName,
        phone,
        email,
        occupation: occupation.trim() || null,
        employer: employer.trim() || null,
        address: address.trim() || null,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: parKeys.all });
      setEditOpen(false);
      toast.success('Parent profile updated.');
    },
    onError: (err) => {
      toast.error(getParErrorMessage(err));
    },
  });

  const childrenList = useMemo(() => data?.children ?? [], [data?.children]);
  const childrenPagination = usePagination(childrenList);

  if (!canReadAll) {
    return (
      <WalletAccessDenied
        message="You do not have permission to inspect parent profiles."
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
          title="Parent profile"
          description="Select a school to view this guardian record."
        />
        <EmptyState
          title="No school selected"
          description="Choose a school from the school switcher above or open School Directory first."
          action={
            <Button asChild size="sm">
              <Link to="/schools">Open School Directory</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <LoadingBlock label="Loading parent profile" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="space-y-6">
        <Link
          to="/admin/parents"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to parent directory
        </Link>
        <Card className="rounded-2xl border-border/80 bg-card">
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm text-destructive">
              {isError ? getParErrorMessage(error) : 'Parent profile not found.'}
            </p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { guardian: parent, wallet, children } = data;
  const fullName = `${parent.first_name} ${parent.last_name}`.trim();

  function openEdit() {
    setFirstName(parent.first_name);
    setLastName(parent.last_name);
    setPhone(parent.phone);
    setEmail(parent.email);
    setOccupation(parent.occupation ?? '');
    setEmployer(parent.employer ?? '');
    setAddress(parent.address ?? '');
    setEditOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          to="/admin/parents"
          className="inline-flex items-center gap-1 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Parents & Guardians
        </Link>
        <PageHeader
          eyebrow="Guardian Record"
          title={fullName}
          description="Household metadata, prepaid wallet link, and associated student records."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {canEdit ? (
                <Button variant="outline" size="sm" onClick={openEdit}>
                  <Pencil className="h-4 w-4" />
                  Edit profile
                </Button>
              ) : null}
              {canReadWallets ? (
                <Button asChild size="sm">
                  <Link to={`/admin/wallets/${parent.id}`}>
                    <Wallet className="h-4 w-4" />
                    Open wallet
                  </Link>
                </Button>
              ) : null}
            </div>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="rounded-2xl border-border/80 bg-card shadow-xs lg:col-span-2">
          <CardHeader className="border-b border-border/60 px-5 py-4">
            <CardTitle className="text-base">Profile & contact metadata</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Phone</p>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-foreground">
                <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                {parent.phone || '—'}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Email</p>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-foreground">
                <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                {parent.email || '—'}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Occupation</p>
              <p className="mt-1 text-sm text-foreground">{parent.occupation || 'Not recorded'}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Employer</p>
              <p className="mt-1 text-sm text-foreground">{parent.employer || 'Not recorded'}</p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Residential address
              </p>
              <p className="mt-1 text-sm text-foreground">{parent.address || 'Not recorded'}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
          <CardHeader className="border-b border-border/60 px-5 py-4">
            <CardTitle className="text-base">Prepaid wallet</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-5">
            {wallet ? (
              <>
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">
                    Available balance
                  </p>
                  <p className="mt-1 text-2xl font-semibold text-foreground">
                    <MoneyDisplay cents={wallet.balance_cents} />
                  </p>
                </div>
                {canReadWallets ? (
                  <Button asChild variant="outline" size="sm" className="w-full">
                    <Link to={`/admin/wallets/${parent.id}`}>
                      <Wallet className="h-4 w-4" />
                      Inspect wallet ledger
                    </Link>
                  </Button>
                ) : null}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                No wallet account initialized for this guardian yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden rounded-2xl border-border/80 bg-card shadow-xs">
        <CardHeader className="border-b border-border/60 px-5 py-4">
          <CardTitle className="text-base">Linked students ({children.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {children.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No students linked"
                description="Link this parent from any student's Guardians management page."
              />
            </div>
          ) : (
            <>
            <div className="w-full overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Relationship</TableHead>
                    <TableHead>Designations</TableHead>
                    <TableHead>Permissions</TableHead>
                    <TableHead>Link state</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {childrenPagination.pageItems.map((row) => {
                    const isRevoked = Boolean(row.access_revoked_at);
                    const allowedLabels = [
                      row.can_view_grades ? 'Grades' : null,
                      row.can_view_attendance ? 'Attendance' : null,
                      row.can_view_finance ? 'Finance' : null,
                      row.can_view_behavior ? 'Behaviour' : null,
                      row.is_financial_guardian ? 'Pay agency' : null,
                    ].filter(Boolean) as string[];

                    return (
                      <TableRow key={row.id}>
                        <TableCell>
                          <Link
                            to={`/students/${row.student.id}`}
                            className="font-medium text-primary underline-offset-2 hover:underline"
                          >
                            {row.student.first_name} {row.student.last_name}
                          </Link>
                          <p className="text-xs text-muted-foreground">
                            {row.student.admission_number}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {RELATIONSHIP_LABEL[row.relationship] ?? row.relationship}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {row.is_primary_fee_payer && !isRevoked ? (
                              <Badge className="border-blue-500/30 bg-blue-500/15 text-blue-700 dark:text-blue-300">
                                Fee payer
                              </Badge>
                            ) : null}
                            {row.is_primary_communication && !isRevoked ? (
                              <Badge className="border-purple-500/30 bg-purple-500/15 text-purple-700 dark:text-purple-300">
                                Primary contact
                              </Badge>
                            ) : null}
                            {!row.is_primary_fee_payer && !row.is_primary_communication ? (
                              <span className="text-xs text-muted-foreground">Standard</span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="max-w-xs text-xs text-muted-foreground">
                          {allowedLabels.length > 0 ? allowedLabels.join(', ') : 'None'}
                        </TableCell>
                        <TableCell>
                          {isRevoked ? (
                            <Badge variant="secondary" className="gap-1">
                              <Lock className="h-3 w-3" />
                              Revoked
                            </Badge>
                          ) : (
                            <StatusBadge
                              label={STUDENT_STATUS_LABEL[row.student.status]}
                              tone={STUDENT_STATUS_TONE[row.student.status]}
                            />
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button asChild variant="outline" size="sm">
                            <Link to={`/admin/students/${row.student_id}/guardians`}>
                              Manage guardians
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <TablePagination
              page={childrenPagination.page}
              pageSize={childrenPagination.pageSize}
              totalItems={childrenPagination.totalItems}
              onPageChange={childrenPagination.setPage}
              onPageSizeChange={childrenPagination.setPageSize}
              itemLabel="students"
              className="px-5"
            />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit parent profile</DialogTitle>
            <DialogDescription>
              Update contact and household details for {fullName}.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              updateMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FloatingInput
                id="ep-first"
                label="First name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
              <FloatingInput
                id="ep-last"
                label="Last name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
              />
              <FloatingInput
                id="ep-phone"
                label="Phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
              <FloatingInput
                id="ep-email"
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <FloatingInput
                id="ep-occupation"
                label="Occupation"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
              />
              <FloatingInput
                id="ep-employer"
                label="Employer"
                value={employer}
                onChange={(e) => setEmployer(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ep-address">Address</Label>
              <Textarea
                id="ep-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                rows={2}
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={updateMutation.isPending}
                onClick={() => setEditOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? 'Saving…' : 'Save changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
