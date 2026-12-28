import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  CalendarCheck,
  CreditCard,
  ShieldAlert,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge, STUDENT_STATUS_TONE } from '@/components/common/StatusBadge';
import { WalletAccessDenied } from '@/components/wallets/WalletAccessDenied';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { useSchoolSettings } from '@/hooks/use-school-settings';
import { fetchMyChildren } from '@/lib/api';
import { formatCurrency, RELATIONSHIP_LABEL, STUDENT_STATUS_LABEL } from '@/lib/format';
import { getParErrorMessage } from '@/lib/par-errors';
import { parKeys } from '@/lib/par-keys';
import { hasParPermission } from '@/lib/par-permissions';

export default function GuardianChildrenPage() {
  const { guardian, isPlatformAdmin, isAdmin, can, canPar } = useWorkspace();
  const { currency } = useSchoolSettings();

  const canReadOwn = canPar
    ? canPar('PAR_READ_OWN')
    : hasParPermission(
        { isPlatformAdmin, isAdmin, can, hasOwnProfile: Boolean(guardian) },
        'PAR_READ_OWN'
      );

  const { data: children = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: parKeys.myChildren(),
    queryFn: fetchMyChildren,
    enabled: canReadOwn && Boolean(guardian),
  });

  if (!canReadOwn) {
    return (
      <WalletAccessDenied
        message="You need a linked guardian account to view linked students."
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
          title="My children"
          description="Super administrator development preview — no guardian record is attached to this login."
        />
        <EmptyState
          title="No personal guardian record linked"
          description="You are signed in as a super administrator. Inspect any student's guardians from the Student Register or Parent Directory."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button asChild size="sm">
                <Link to="/admin/parents">Open Parent Directory</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/students">Open Student Register</Link>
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
        <PageHeader eyebrow="Guardian Portal" title="My children" description="Loading your linked students." />
        <LoadingBlock label="Loading children" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Guardian Portal" title="My children" description="Linked students and allowed portals." />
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
        title="My children"
        description="View student details, attendance, academic progress, and fee statements permitted for your account."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/profile">My profile</Link>
          </Button>
        }
      />

      {children.length === 0 ? (
        <EmptyState
          title="No active linked students"
          description="If you believe a student should be linked to your guardian profile, contact the school administration."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {children.map((child) => {
            const fullName = `${child.first_name} ${child.last_name}`.trim();
            const hasAnyTile =
              child.can_view_attendance ||
              child.can_view_grades ||
              child.can_view_finance ||
              child.can_view_behavior;

            return (
              <Card key={child.student_id} className="rounded-2xl border-border/80 bg-card shadow-xs">
                <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-border/60 px-5 py-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base">{fullName}</CardTitle>
                      <StatusBadge
                        label={STUDENT_STATUS_LABEL[child.status]}
                        tone={STUDENT_STATUS_TONE[child.status]}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Admission {child.admission_number} · {child.branch_name}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <Badge variant="outline">
                        {RELATIONSHIP_LABEL[child.relationship] ?? child.relationship}
                      </Badge>
                      {child.is_primary_fee_payer ? (
                        <Badge className="border-blue-500/30 bg-blue-500/15 text-blue-700 dark:text-blue-300">
                          Fee payer
                        </Badge>
                      ) : null}
                      {child.is_primary_communication ? (
                        <Badge className="border-purple-500/30 bg-purple-500/15 text-purple-700 dark:text-purple-300">
                          Primary contact
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/profile/children/${child.student_id}`}>
                      Open
                      <ArrowRight className="ml-1 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </CardHeader>

                <CardContent className="space-y-3 p-5">
                  {!hasAnyTile ? (
                    <p className="text-xs text-muted-foreground">
                      No module tiles are currently shared for this student link.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {child.can_view_attendance ? (
                        <Link
                          to={`/profile/children/${child.student_id}#attendance`}
                          className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/20 p-3 transition-colors hover:border-primary/40 hover:bg-muted/40"
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            <CalendarCheck className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-foreground">Attendance</p>
                            <p className="text-xs text-muted-foreground">Roll-call & term presence</p>
                          </div>
                        </Link>
                      ) : null}

                      {child.can_view_grades ? (
                        <Link
                          to={`/profile/children/${child.student_id}#grades`}
                          className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/20 p-3 transition-colors hover:border-primary/40 hover:bg-muted/40"
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                            <Award className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-foreground">Grades</p>
                            <p className="text-xs text-muted-foreground">Reports & assessments</p>
                          </div>
                        </Link>
                      ) : null}

                      {child.can_view_finance ? (
                        <div className="flex flex-col justify-between gap-2 rounded-xl border border-border/70 bg-muted/20 p-3 sm:col-span-2">
                          <div className="flex items-start justify-between gap-3">
                            <Link
                              to={`/profile/children/${child.student_id}#finance`}
                              className="flex items-start gap-3 hover:opacity-80"
                            >
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                                <CreditCard className="h-4 w-4" />
                              </div>
                              <div>
                                <p className="text-sm font-medium text-foreground">Finance & fees</p>
                                <p className="text-xs text-muted-foreground">
                                  Outstanding:{' '}
                                  <span className="font-semibold text-foreground">
                                    {formatCurrency(
                                      child.outstanding_balance ?? 0,
                                      child.currency ?? currency
                                    )}
                                  </span>
                                </p>
                              </div>
                            </Link>
                            {child.is_financial_guardian ? (
                              <Button asChild size="sm" variant="outline">
                                <Link to="/wallet/settle">
                                  <Wallet className="h-3.5 w-3.5" />
                                  Pay from wallet
                                </Link>
                              </Button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                <UserCheck className="h-3 w-3" />
                                View-only finance
                              </span>
                            )}
                          </div>
                        </div>
                      ) : null}

                      {child.can_view_behavior ? (
                        <Link
                          to={`/profile/children/${child.student_id}#behavior`}
                          className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/20 p-3 transition-colors hover:border-primary/40 hover:bg-muted/40"
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400">
                            <ShieldAlert className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-foreground">Behaviour</p>
                            <p className="text-xs text-muted-foreground">Conduct & pastoral notes</p>
                          </div>
                        </Link>
                      ) : null}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
