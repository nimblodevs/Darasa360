import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  CalendarCheck,
  CreditCard,
  LayoutGrid,
  List,
  ShieldAlert,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatCard } from '@/components/common/StatCard';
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
import { fetchChildAcademicSnapshot } from '@/lib/portalsApi';
import type { GuardianChildTile, ParentChildAcademicSnapshot } from '@/types/types';
import { GuardianWorkspaceShell } from './GuardianWorkspaceShell';

const EMPTY_CHILDREN: GuardianChildTile[] = [];

export default function GuardianChildrenPage() {
  const { tenant, guardian, isPlatformAdmin, isAdmin, can, canPar } = useWorkspace();
  const { currency } = useSchoolSettings();
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [snapshots, setSnapshots] = useState<Record<string, ParentChildAcademicSnapshot>>({});

  const canReadOwn = canPar
    ? canPar('PAR_READ_OWN')
    : hasParPermission(
        { isPlatformAdmin, isAdmin, can, hasOwnProfile: Boolean(guardian) },
        'PAR_READ_OWN'
      );

  const { data: children = EMPTY_CHILDREN, isLoading, isError, error, refetch } = useQuery({
    queryKey: parKeys.myChildren(),
    queryFn: fetchMyChildren,
    enabled: canReadOwn && Boolean(guardian),
  });

  const schoolId = tenant?.id ?? '';

  useEffect(() => {
    if (!schoolId || children.length === 0) {
      setSnapshots((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }
    let cancelled = false;
    Promise.all(
      children.map((child) =>
        fetchChildAcademicSnapshot({
          schoolId,
          studentId: child.student_id,
          canViewGrades: child.can_view_grades,
          canViewAttendance: child.can_view_attendance,
          canViewBehavior: child.can_view_behavior,
        }).then((snap) => [child.student_id, snap] as const)
      )
    ).then((pairs) => {
      if (cancelled) return;
      const map: Record<string, ParentChildAcademicSnapshot> = {};
      for (const [id, snap] of pairs) map[id] = snap;
      setSnapshots(map);
    });
    return () => {
      cancelled = true;
    };
  }, [schoolId, children]);

  const kpis = useMemo(() => {
    const rates = Object.values(snapshots)
      .map((s) => s.attendanceSummary.attendanceRatePercent)
      .filter((v): v is number => v !== null);
    const avgs = Object.values(snapshots)
      .map((s) => s.averageScorePercent)
      .filter((v): v is number => v !== null);
    const openBalance = children
      .filter((c) => c.can_view_finance)
      .reduce((sum, c) => sum + Number(c.outstanding_balance ?? 0), 0);

    return {
      avgAttendance:
        rates.length > 0 ? `${Math.round(rates.reduce((a, b) => a + b, 0) / rates.length)}%` : '—',
      avgGrades:
        avgs.length > 0 ? `${Math.round(avgs.reduce((a, b) => a + b, 0) / avgs.length)}%` : '—',
      openBalance,
    };
  }, [children, snapshots]);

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
      <GuardianWorkspaceShell
        title="My children"
        description="Super administrator development preview — no guardian record is attached to this login."
      >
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
      </GuardianWorkspaceShell>
    );
  }

  if (isLoading) {
    return (
      <GuardianWorkspaceShell
        title="My children"
        description="Loading your linked students and academic progress."
      >
        <LoadingBlock label="Loading children" />
      </GuardianWorkspaceShell>
    );
  }

  if (isError) {
    return (
      <GuardianWorkspaceShell
        title="My children"
        description="Linked students and allowed portals."
      >
        <Card className="rounded-xl border border-border bg-card">
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm text-destructive">{getParErrorMessage(error)}</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </GuardianWorkspaceShell>
    );
  }

  return (
    <GuardianWorkspaceShell
      title="My children"
      description="Monitor live attendance, academic assessments, homework, campus services, and fee balances for your linked students."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
            <Button
              type="button"
              variant={viewMode === 'list' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('list')}
              className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <List className="mr-1 h-3.5 w-3.5" />
              List
            </Button>
            <Button
              type="button"
              variant={viewMode === 'cards' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('cards')}
              className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="mr-1 h-3.5 w-3.5" />
              Cards
            </Button>
          </div>
          <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
            <Link to="/wallet/settle">
              <Wallet className="mr-1.5 h-3.5 w-3.5" />
              Settle fees
            </Link>
          </Button>
        </div>
      }
    >
      {children.length === 0 ? (
        <EmptyState
          title="No active linked students"
          description="If you believe a student should be linked to your guardian profile, contact the school administration."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Linked Students"
              value={children.length}
              hint="Verified active links"
              icon={Users}
            />
            <StatCard
              label="Attendance Rate"
              value={kpis.avgAttendance}
              hint="Term presence average"
              icon={CalendarCheck}
            />
            <StatCard
              label="Assessment Average"
              value={kpis.avgGrades}
              hint="Released graded work"
              icon={Award}
            />
            <StatCard
              label="Open Fee Balance"
              value={formatCurrency(kpis.openBalance, currency)}
              hint="Across linked learners"
              icon={CreditCard}
            />
          </div>

          {viewMode === 'list' ? (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Student</th>
                    <th className="px-4 py-2.5">Campus · Link</th>
                    <th className="px-4 py-2.5 text-right">Attendance</th>
                    <th className="px-4 py-2.5 text-right">Grade Avg</th>
                    <th className="px-4 py-2.5 text-right">Fee Balance</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {children.map((child) => {
                    const fullName = `${child.first_name} ${child.last_name}`.trim();
                    const snap = snapshots[child.student_id];
                    return (
                      <tr key={child.student_id} className="hover:bg-muted/20">
                        <td className="px-4 py-3 font-medium text-foreground">
                          <Link
                            to={`/profile/children/${child.student_id}`}
                            className="font-semibold text-primary hover:underline"
                          >
                            {fullName}
                          </Link>
                          <p className="font-mono text-xs font-normal text-muted-foreground tabular-nums">
                            {child.admission_number}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {child.branch_name} · {RELATIONSHIP_LABEL[child.relationship] ?? child.relationship}
                          {child.is_primary_fee_payer ? ' · Fee payer' : ''}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-foreground">
                          {!child.can_view_attendance
                            ? 'Restricted'
                            : snap?.attendanceSummary.attendanceRatePercent !== null &&
                                snap?.attendanceSummary.attendanceRatePercent !== undefined
                              ? `${snap.attendanceSummary.attendanceRatePercent}%`
                              : '—'}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium text-foreground">
                          {!child.can_view_grades
                            ? 'Restricted'
                            : snap?.averageScorePercent !== null &&
                                snap?.averageScorePercent !== undefined
                              ? `${snap.averageScorePercent}%`
                              : '—'}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold text-foreground">
                          {child.can_view_finance
                            ? formatCurrency(
                                child.outstanding_balance ?? 0,
                                child.currency ?? currency
                              )
                            : 'Restricted'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            label={STUDENT_STATUS_LABEL[child.status]}
                            tone={STUDENT_STATUS_TONE[child.status]}
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button asChild variant="outline" size="sm" className="h-7 px-2.5 text-xs">
                            <Link to={`/profile/children/${child.student_id}`}>
                              Open portal <ArrowRight className="ml-1 h-3 w-3" />
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {children.map((child) => {
                const fullName = `${child.first_name} ${child.last_name}`.trim();
                const snap = snapshots[child.student_id];

                return (
                  <Card key={child.student_id} className="rounded-xl border border-border bg-card">
                    <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-border px-5 py-4">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle className="text-base">{fullName}</CardTitle>
                          <StatusBadge
                            label={STUDENT_STATUS_LABEL[child.status]}
                            tone={STUDENT_STATUS_TONE[child.status]}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground tabular-nums">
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
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {child.can_view_attendance ? (
                          <Link
                            to={`/profile/children/${child.student_id}#attendance`}
                            className="flex items-start gap-3 rounded-lg bg-muted/30 p-3 transition-colors hover:bg-muted/50"
                          >
                            <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            <div>
                              <p className="text-sm font-medium text-foreground">
                                Attendance:{' '}
                                {snap?.attendanceSummary.attendanceRatePercent !== null &&
                                snap?.attendanceSummary.attendanceRatePercent !== undefined
                                  ? `${snap.attendanceSummary.attendanceRatePercent}%`
                                  : '—'}
                              </p>
                              <p className="text-xs text-muted-foreground tabular-nums">
                                {snap?.attendanceSummary.totalDays ?? 0} days recorded
                              </p>
                            </div>
                          </Link>
                        ) : null}

                        {child.can_view_grades ? (
                          <Link
                            to={`/profile/children/${child.student_id}#grades`}
                            className="flex items-start gap-3 rounded-lg bg-muted/30 p-3 transition-colors hover:bg-muted/50"
                          >
                            <Award className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                            <div>
                              <p className="text-sm font-medium text-foreground">
                                Grades:{' '}
                                {snap?.averageScorePercent !== null &&
                                snap?.averageScorePercent !== undefined
                                  ? `${snap.averageScorePercent}%`
                                  : '—'}
                              </p>
                              <p className="text-xs text-muted-foreground tabular-nums">
                                {snap?.grades.length ?? 0} assessments
                              </p>
                            </div>
                          </Link>
                        ) : null}

                        {child.can_view_behavior ? (
                          <Link
                            to={`/profile/children/${child.student_id}#behavior`}
                            className="flex items-start gap-3 rounded-lg bg-muted/30 p-3 transition-colors hover:bg-muted/50"
                          >
                            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-purple-600" />
                            <div>
                              <p className="text-sm font-medium text-foreground">Behaviour</p>
                              <p className="text-xs text-muted-foreground tabular-nums">
                                {snap?.behaviorNotes.length ?? 0} pastoral notes
                              </p>
                            </div>
                          </Link>
                        ) : null}

                        {child.can_view_finance ? (
                          <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/30 p-3">
                            <div>
                              <p className="text-xs text-muted-foreground">Outstanding</p>
                              <p className="text-sm font-semibold tabular-nums text-foreground">
                                {formatCurrency(
                                  child.outstanding_balance ?? 0,
                                  child.currency ?? currency
                                )}
                              </p>
                            </div>
                            {child.is_financial_guardian ? (
                              <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                                <Link to="/wallet/settle">Pay</Link>
                              </Button>
                            ) : (
                              <UserCheck className="h-4 w-4 text-muted-foreground" />
                            )}
                          </div>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </GuardianWorkspaceShell>
  );
}
