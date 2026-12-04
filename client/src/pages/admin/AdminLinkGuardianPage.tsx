import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, Check, Search, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { PendingApprovalGuardNotice } from '@/components/common/PendingApprovalBanner';
import { WalletAccessDenied } from '@/components/wallets/WalletAccessDenied';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FloatingInput } from '@/components/ui/floating-input';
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
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  createGuardianProfile,
  fetchAdminParents,
  fetchGuardiansForStudent,
  linkGuardianToStudent,
} from '@/lib/api';
import { RELATIONSHIP_LABEL } from '@/lib/format';
import { getParErrorMessage } from '@/lib/par-errors';
import { parKeys } from '@/lib/par-keys';
import { hasParPermission } from '@/lib/par-permissions';
import { getTenantApprovalGate } from '@/lib/school-approvals';
import { cn } from '@/lib/utils';
import type {
  AdminParentListItem,
  GuardianVisibilityFlags,
  RelationshipType,
} from '@/types/types';

const RELATIONSHIPS: RelationshipType[] = [
  'FATHER',
  'MOTHER',
  'GUARDIAN',
  'SPONSOR',
  'GRANDPARENT',
  'SIBLING',
  'OTHER',
];

export default function AdminLinkGuardianPage() {
  const { studentId = '' } = useParams<{ studentId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { guardian, isPlatformAdmin, isAdmin, can, canPar, tenant } = useWorkspace();

  const canLink = canPar
    ? canPar('PAR_LINK')
    : hasParPermission(
        { isPlatformAdmin, isAdmin, can, hasOwnProfile: Boolean(guardian) },
        'PAR_LINK'
      );
  const missingTenantContext = isPlatformAdmin && !tenant;
  const approvalGate = useMemo(() => getTenantApprovalGate(tenant), [tenant]);
  const parentLoginsBlocked = !approvalGate.canPerform('CREATE_PARENT_LOGINS');

  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedParent, setSelectedParent] = useState<AdminParentListItem | null>(null);

  // New parent form fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [occupation, setOccupation] = useState('');
  const [employer, setEmployer] = useState('');
  const [address, setAddress] = useState('');

  // Link attributes
  const [relationship, setRelationship] = useState<RelationshipType>('GUARDIAN');
  const [isPrimaryFeePayer, setIsPrimaryFeePayer] = useState(false);
  const [isPrimaryCommunication, setIsPrimaryCommunication] = useState(false);
  const [flags, setFlags] = useState<GuardianVisibilityFlags>({
    can_view_grades: true,
    can_view_attendance: true,
    can_view_finance: true,
    can_view_behavior: true,
    is_financial_guardian: false,
  });

  // Type-to-confirm student's full name guardrail
  const [confirmStudentName, setConfirmStudentName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const { data: studentData, isLoading: studentLoading } = useQuery({
    queryKey: parKeys.studentGuardians(studentId),
    queryFn: () => fetchGuardiansForStudent(studentId),
    enabled: canLink && !missingTenantContext && Boolean(studentId),
  });

  const { data: parentsData, isLoading: parentsLoading } = useQuery({
    queryKey: parKeys.adminParents({ search: debouncedSearch, limit: 20, offset: 0 }),
    queryFn: () => fetchAdminParents({ search: debouncedSearch, limit: 20, offset: 0 }),
    enabled: canLink && !missingTenantContext && mode === 'existing',
  });

  const existingLinkByParentId = useMemo(() => {
    const map = new Map<string, { revoked: boolean }>();
    (studentData?.links ?? []).forEach((link) => {
      map.set(link.guardian_id, { revoked: Boolean(link.access_revoked_at) });
    });
    return map;
  }, [studentData?.links]);

  const linkMutation = useMutation({
    mutationFn: async () => {
      if (parentLoginsBlocked) {
        throw new Error(
          approvalGate.blockReason('CREATE_PARENT_LOGINS') ??
            'Creating or linking parent portal logins is disabled until school approval.'
        );
      }
      let targetParentId = selectedParent?.id;
      if (mode === 'new') {
        const created = await createGuardianProfile({
          firstName,
          lastName,
          phone,
          email,
          occupation: occupation.trim() || null,
          employer: employer.trim() || null,
          address: address.trim() || null,
        });
        targetParentId = created.id;
        // Preserve created profile in local state if the subsequent link call fails
        setSelectedParent({
          ...created,
          active_children_count: 0,
          fee_payer_count: 0,
          wallet_balance_cents: 0,
          wallet_currency:
            typeof tenant?.settings?.currency === 'string' ? tenant.settings.currency : 'KES',
        });
        setMode('existing');
      }

      if (!targetParentId) {
        throw new Error('Select or create a parent profile first.');
      }

      return linkGuardianToStudent({
        studentId,
        parentId: targetParentId,
        relationship,
        isPrimaryFeePayer,
        isPrimaryCommunication,
        flags,
      });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: parKeys.studentGuardians(studentId) }),
        queryClient.invalidateQueries({ queryKey: parKeys.all }),
      ]);
      toast.success('Guardian linked to student.');
      navigate(`/admin/students/${studentId}/guardians`);
    },
    onError: (err) => {
      setFormError(getParErrorMessage(err));
    },
  });

  if (!canLink) {
    return (
      <WalletAccessDenied
        message="You do not have permission to link guardians to students."
        fallbackTo={`/admin/students/${studentId}/guardians`}
        fallbackLabel="Back to student guardians"
      />
    );
  }

  if (missingTenantContext) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Students · Guardians"
          title="Link guardian"
          description="Select a school before linking a guardian."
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

  if (studentLoading || !studentData) {
    return (
      <div className="space-y-6">
        <LoadingBlock label="Loading student details" />
      </div>
    );
  }

  const studentFullName = `${studentData.student.first_name} ${studentData.student.last_name}`.trim();
  const hasPrimaryFeePayer = studentData.has_primary_fee_payer;
  const hasPrimaryComm = studentData.has_primary_communication;
  const studentNameConfirmed =
    studentFullName.length > 0 &&
    confirmStudentName.trim().toLowerCase() === studentFullName.toLowerCase();

  const existingParentReady =
    mode === 'existing' &&
    Boolean(selectedParent) &&
    !existingLinkByParentId.has(selectedParent!.id);

  const newParentReady =
    mode === 'new' &&
    firstName.trim().length > 0 &&
    lastName.trim().length > 0 &&
    phone.trim().length > 0 &&
    email.trim().length > 0;

  const canSubmit = (existingParentReady || newParentReady) && studentNameConfirmed;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          to={`/admin/students/${studentId}/guardians`}
          className="inline-flex items-center gap-1 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to guardians
        </Link>
        <PageHeader
          eyebrow={`Admission ${studentData.student.admission_number}`}
          title={`Link guardian · ${studentFullName}`}
          description="Select an existing parent directory profile or create a new parent, assign primary roles, and configure portal visibility."
        />
      </div>

      <PendingApprovalGuardNotice action="CREATE_PARENT_LOGINS" />

      {formError ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          setFormError(null);
          linkMutation.mutate();
        }}
        className="space-y-6"
      >
        <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
          <CardHeader className="border-b border-border/60 px-5 py-4">
            <CardTitle className="text-base">1. Choose parent or guardian</CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <Tabs value={mode} onValueChange={(v) => setMode(v as 'existing' | 'new')}>
              <TabsList>
                <TabsTrigger value="existing">Search existing parent</TabsTrigger>
                <TabsTrigger value="new">Create new parent</TabsTrigger>
              </TabsList>

              <TabsContent value="existing" className="mt-4 space-y-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search parent by name, phone, or email"
                    className="pl-9"
                    aria-label="Search existing parents"
                  />
                </div>

                {parentsLoading ? (
                  <LoadingBlock label="Searching parent directory" />
                ) : (parentsData?.items ?? []).length === 0 ? (
                  <EmptyState
                    title="No matching parents"
                    description="No parents match your search. Switch to 'Create new parent' to add a new profile."
                  />
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {(parentsData?.items ?? []).map((parent) => {
                      const linkState = existingLinkByParentId.get(parent.id);
                      const isBlocked = Boolean(linkState);
                      const isSelected = selectedParent?.id === parent.id;
                      return (
                        <button
                          key={parent.id}
                          type="button"
                          disabled={isBlocked}
                          onClick={() => setSelectedParent(parent)}
                          className={cn(
                            'flex items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors',
                            isSelected
                              ? 'border-primary bg-primary/5 ring-1 ring-primary'
                              : 'border-border/80 bg-background hover:border-primary/40',
                            isBlocked && 'cursor-not-allowed opacity-55'
                          )}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {parent.first_name} {parent.last_name}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {parent.phone} · {parent.email}
                            </p>
                            {parent.occupation ? (
                              <p className="truncate text-[11px] text-muted-foreground">
                                {parent.occupation}
                              </p>
                            ) : null}
                          </div>
                          {linkState ? (
                            <Badge variant="secondary" className="shrink-0 text-[11px]">
                              {linkState.revoked ? 'Previously revoked' : 'Already linked'}
                            </Badge>
                          ) : isSelected ? (
                            <Badge className="shrink-0 gap-1 text-[11px]">
                              <Check className="h-3 w-3" />
                              Selected
                            </Badge>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="new" className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <FloatingInput
                    id="np-first"
                    label="First name"
                    labelBgClassName="bg-card"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required={mode === 'new'}
                  />
                  <FloatingInput
                    id="np-last"
                    label="Last name"
                    labelBgClassName="bg-card"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required={mode === 'new'}
                  />
                  <FloatingInput
                    id="np-phone"
                    label="Phone number"
                    labelBgClassName="bg-card"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required={mode === 'new'}
                  />
                  <FloatingInput
                    id="np-email"
                    label="Email address"
                    labelBgClassName="bg-card"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required={mode === 'new'}
                  />
                  <FloatingInput
                    id="np-occupation"
                    label="Occupation"
                    labelBgClassName="bg-card"
                    value={occupation}
                    onChange={(e) => setOccupation(e.target.value)}
                  />
                  <FloatingInput
                    id="np-employer"
                    label="Employer"
                    labelBgClassName="bg-card"
                    value={employer}
                    onChange={(e) => setEmployer(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="np-address">Address</Label>
                  <Textarea
                    id="np-address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    rows={2}
                  />
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
          <CardHeader className="border-b border-border/60 px-5 py-4">
            <CardTitle className="text-base">2. Relationship, roles & permissions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 p-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="link-relationship">Relationship</Label>
                <Select
                  value={relationship}
                  onValueChange={(value) => setRelationship(value as RelationshipType)}
                >
                  <SelectTrigger id="link-relationship">
                    <SelectValue placeholder="Select relationship" />
                  </SelectTrigger>
                  <SelectContent>
                    {RELATIONSHIPS.map((rel) => (
                      <SelectItem key={rel} value={rel}>
                        {RELATIONSHIP_LABEL[rel]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">Primary fee payer</p>
                  <p className="text-[11px] text-muted-foreground">
                    {hasPrimaryFeePayer
                      ? 'Transfer fee payer role from the guardians page.'
                      : 'Receives fee billing & statements.'}
                  </p>
                </div>
                <Switch
                  checked={isPrimaryFeePayer}
                  disabled={hasPrimaryFeePayer}
                  onCheckedChange={setIsPrimaryFeePayer}
                  aria-label="Primary fee payer"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">Primary contact</p>
                  <p className="text-[11px] text-muted-foreground">
                    {hasPrimaryComm
                      ? 'Transfer primary contact role from the guardians page.'
                      : 'Receives primary school notices.'}
                  </p>
                </div>
                <Switch
                  checked={isPrimaryCommunication}
                  disabled={hasPrimaryComm}
                  onCheckedChange={setIsPrimaryCommunication}
                  aria-label="Primary contact"
                />
              </label>
            </div>

            <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Portal visibility & financial agency
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  <strong className="font-medium text-foreground">View finance</strong> allows reading
                  invoices and balances only.{' '}
                  <strong className="font-medium text-foreground">Financial guardian</strong> grants
                  payment and wallet settlement authority.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    ['can_view_grades', 'View grades', 'Reports & assessment outcomes'],
                    ['can_view_attendance', 'View attendance', 'Daily register & absences'],
                    ['can_view_finance', 'View finance (read-only)', 'See invoices & balances'],
                    ['can_view_behavior', 'View behaviour', 'Conduct & pastoral records'],
                    [
                      'is_financial_guardian',
                      'Financial guardian (agency)',
                      'Settle invoices & authorize wallet payments',
                    ],
                  ] as const
                ).map(([key, label, hint]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border/70 bg-background px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground">{label}</p>
                      <p className="text-[11px] text-muted-foreground">{hint}</p>
                    </div>
                    <Switch
                      checked={flags[key]}
                      onCheckedChange={(checked) =>
                        setFlags((prev) => ({ ...prev, [key]: checked }))
                      }
                      aria-label={label}
                    />
                  </label>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/80 bg-card shadow-xs">
          <CardHeader className="border-b border-border/60 px-5 py-4">
            <CardTitle className="text-base">3. Confirmation guardrail</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-5">
            <div className="space-y-1.5">
              <Label htmlFor="confirm-student-name">
                Type the student&apos;s full name (
                <span className="font-semibold">{studentFullName}</span>) to confirm linking
              </Label>
              <Input
                id="confirm-student-name"
                value={confirmStudentName}
                onChange={(e) => setConfirmStudentName(e.target.value)}
                placeholder={studentFullName}
                autoComplete="off"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button asChild type="button" variant="outline">
                <Link to={`/admin/students/${studentId}/guardians`}>Cancel</Link>
              </Button>
              <Button type="submit" disabled={!canSubmit || linkMutation.isPending || parentLoginsBlocked}>
                <UserPlus className="h-4 w-4" />
                {linkMutation.isPending ? 'Linking…' : 'Link guardian'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
