import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, Users, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { WalletAccessDenied } from '@/components/wallets/WalletAccessDenied';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { fetchMyParentProfile, updateGuardianProfile } from '@/lib/api';
import { getParErrorMessage } from '@/lib/par-errors';
import { parKeys } from '@/lib/par-keys';
import { hasParPermission } from '@/lib/par-permissions';

export default function GuardianProfilePage() {
  const queryClient = useQueryClient();
  const { guardian, isPlatformAdmin, isAdmin, can, canPar, refresh } = useWorkspace();

  const canReadOwn = canPar
    ? canPar('PAR_READ_OWN')
    : hasParPermission(
        { isPlatformAdmin, isAdmin, can, hasOwnProfile: Boolean(guardian) },
        'PAR_READ_OWN'
      );

  const { data: profile, isLoading, isError, error, refetch } = useQuery({
    queryKey: parKeys.myProfile(),
    queryFn: fetchMyParentProfile,
    enabled: canReadOwn && Boolean(guardian),
  });

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [occupation, setOccupation] = useState('');
  const [employer, setEmployer] = useState('');
  const [address, setAddress] = useState('');

  useEffect(() => {
    const src = profile ?? guardian;
    if (!src) return;
    setFirstName(src.first_name ?? '');
    setLastName(src.last_name ?? '');
    setPhone(src.phone ?? '');
    setEmail(src.email ?? '');
    setOccupation(src.occupation ?? '');
    setEmployer(src.employer ?? '');
    setAddress(src.address ?? '');
  }, [profile, guardian]);

  const mutation = useMutation({
    mutationFn: async () => {
      const target = profile ?? guardian;
      if (!target) throw new Error('No guardian profile linked.');
      return updateGuardianProfile({
        parentId: target.id,
        firstName,
        lastName,
        phone,
        email,
        occupation: occupation.trim() || null,
        employer: employer.trim() || null,
        address: address.trim() || null,
      });
    },
    onSuccess: async (updated) => {
      queryClient.setQueryData(parKeys.myProfile(), updated);
      await queryClient.invalidateQueries({ queryKey: parKeys.all });
      await refresh();
      toast.success('Profile updated.');
    },
    onError: (err) => {
      toast.error(getParErrorMessage(err));
    },
  });

  if (!canReadOwn) {
    return (
      <WalletAccessDenied
        message="You need a linked guardian profile to view this page."
        fallbackTo="/"
        fallbackLabel="Back to dashboard"
      />
    );
  }

  if (isPlatformAdmin && !guardian) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Guardian Portal"
          title="My profile"
          description="Super administrator development preview — no guardian record is attached to this login."
        />
        <EmptyState
          title="No personal guardian profile linked"
          description="You are signed in as a super administrator. Browse the school parent directory to view or update guardian records."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button asChild size="sm">
                <Link to="/admin/parents">Open Parent Directory</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/admin/wallets">Open Student Wallets</Link>
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Guardian Portal" title="My profile" description="Loading your contact details." />
        <LoadingBlock label="Loading guardian profile" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Guardian Portal" title="My profile" description="Manage your guardian contact details." />
        <Card className="rounded-2xl border-border/80 bg-card">
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm text-destructive">{getParErrorMessage(error)}</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Guardian Portal"
        title="My profile"
        description="Keep your contact, occupation, and residential address up to date for school notices and fee statements."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/profile/children">
                <Users className="h-4 w-4" />
                My children
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/wallet">
                <Wallet className="h-4 w-4" />
                My wallet
              </Link>
            </Button>
          </div>
        }
      />

      <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
        <CardHeader className="border-b border-border/60 px-5 py-4">
          <CardTitle className="text-base">Contact & household details</CardTitle>
        </CardHeader>
        <CardContent className="p-5">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="gp-first">First name</Label>
                <Input
                  id="gp-first"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gp-last">Last name</Label>
                <Input
                  id="gp-last"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gp-phone">Phone number</Label>
                <Input
                  id="gp-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+2547..."
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gp-email">Email address</Label>
                <Input
                  id="gp-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gp-occupation">Occupation</Label>
                <Input
                  id="gp-occupation"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  placeholder="e.g. Civil Engineer"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gp-employer">Employer</Label>
                <Input
                  id="gp-employer"
                  value={employer}
                  onChange={(e) => setEmployer(e.target.value)}
                  placeholder="e.g. Kenya Urban Roads Authority"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="gp-address">Residential address</Label>
              <Textarea
                id="gp-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Estate, road, town, P.O. Box"
                rows={2}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={mutation.isPending}>
                <Save className="h-4 w-4" />
                {mutation.isPending ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
