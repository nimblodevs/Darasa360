import { useMemo } from 'react';
import { Printer } from 'lucide-react';
import { ExportButton } from '@/components/common/ExportButton';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { VisitorsWorkspaceShell } from '@/components/visitors/VisitorsWorkspaceShell';
import { useVisitorsWorkspace } from '@/components/visitors/useVisitorsWorkspace';
import {
  formatClockTime,
  formatVisitDuration,
  isVisitorOverstaying,
} from '@/lib/visitorsApi';
import type { VisitorCategory, VisitorLog } from '@/types/types';

const CATEGORY_LABELS: Record<VisitorCategory, string> = {
  PARENT: 'Parent / Guardian',
  CONTRACTOR: 'Contractor',
  OFFICIAL: 'Ministry / Official',
  PROSPECTIVE: 'Prospective Parent',
  DELIVERY: 'Delivery / Dispatch',
  GUEST: 'General Guest',
};

export default function VisitorsReportsPage() {
  const workspace = useVisitorsWorkspace();
  const { settings, logs, passouts, watchlist, branchId } = workspace;

  const overstayMinutes = settings?.overstayThresholdMinutes ?? 120;

  const branchLogs = useMemo(() => {
    return logs.filter((l) => !branchId || !l.branch_id || l.branch_id === branchId);
  }, [logs, branchId]);

  const branchPassouts = useMemo(() => {
    return passouts.filter((p) => !branchId || !p.branch_id || p.branch_id === branchId);
  }, [passouts, branchId]);

  const onCampusVisitors = useMemo(() => {
    return branchLogs.filter((l) => l.status === 'CHECKED_IN' || l.status === 'FLAGGED');
  }, [branchLogs]);

  const studentsSignedOut = useMemo(() => {
    return branchPassouts.filter((p) => p.status === 'RELEASED');
  }, [branchPassouts]);

  const overstayingCount = useMemo(() => {
    return onCampusVisitors.filter((l) => isVisitorOverstaying(l, overstayMinutes)).length;
  }, [onCampusVisitors, overstayMinutes]);

  const avgDurationMinutes = useMemo(() => {
    const completed = branchLogs.filter((l) => l.checkOutAt);
    if (completed.length === 0) return 0;
    const totalMin = completed.reduce((acc, l) => {
      const start = new Date(l.checkInAt).getTime();
      const end = new Date(l.checkOutAt!).getTime();
      if (Number.isNaN(start) || Number.isNaN(end)) return acc;
      return acc + Math.max(0, Math.round((end - start) / 60000));
    }, 0);
    return Math.round(totalMin / completed.length);
  }, [branchLogs]);

  const categorySummary = useMemo(() => {
    const total = branchLogs.length || 1;
    return (Object.keys(CATEGORY_LABELS) as VisitorCategory[]).map((cat) => {
      const matching = branchLogs.filter((l) => l.category === cat);
      const active = matching.filter(
        (l) => l.status === 'CHECKED_IN' || l.status === 'FLAGGED'
      ).length;
      return {
        category: cat,
        label: CATEGORY_LABELS[cat],
        total: matching.length,
        active,
        sharePct: Math.round((matching.length / total) * 100),
      };
    });
  }, [branchLogs]);

  const gateSummary = useMemo(() => {
    const gateSet = new Set<string>(settings?.gateNames ?? ['Main Gate']);
    branchLogs.forEach((l) => gateSet.add(l.gateName));
    branchPassouts.forEach((p) => gateSet.add(p.gateName));
    return Array.from(gateSet).map((gate) => {
      const vLogs = branchLogs.filter((l) => l.gateName === gate);
      const vActive = vLogs.filter(
        (l) => l.status === 'CHECKED_IN' || l.status === 'FLAGGED'
      ).length;
      const pCount = branchPassouts.filter((p) => p.gateName === gate).length;
      return {
        gate,
        totalVisits: vLogs.length,
        activeVisitors: vActive,
        studentPassouts: pCount,
      };
    });
  }, [branchLogs, branchPassouts, settings?.gateNames]);

  const musterColumns = [
    { header: 'Badge', value: (row: VisitorLog) => row.badgeNumber },
    { header: 'Visitor Name', value: (row: VisitorLog) => row.fullName },
    { header: 'Category', value: (row: VisitorLog) => CATEGORY_LABELS[row.category] },
    { header: 'Phone', value: (row: VisitorLog) => row.phone },
    { header: 'Gate', value: (row: VisitorLog) => row.gateName },
    { header: 'Host / Location', value: (row: VisitorLog) => row.hostName },
    { header: 'Checked In', value: (row: VisitorLog) => formatClockTime(row.checkInAt) },
    {
      header: 'Elapsed',
      value: (row: VisitorLog) => formatVisitDuration(row.checkInAt, row.checkOutAt),
    },
  ];

  return (
    <VisitorsWorkspaceShell
      workspace={workspace}
      title="Gate Reports &amp; Emergency Muster Roll"
      description="Live emergency campus headcount of non-staff visitors, gate traffic analytics, and student passout summaries."
      actions={
        <div className="flex items-center gap-2 print:hidden">
          <ExportButton
            filename="campus-emergency-muster-roll"
            sheetName="Emergency Muster Roll"
            columns={musterColumns}
            rows={onCampusVisitors}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => window.print()}
            className="whitespace-nowrap shrink-0"
          >
            <Printer className="mr-1.5 h-4 w-4" /> Print Muster Roll
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* KPI Strip */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                On-Campus Visitors Now
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {onCampusVisitors.length}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {overstayingCount > 0 ? `${overstayingCount} overstaying` : 'Emergency roll active'}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Students Out on Passout
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {studentsSignedOut.length}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">Released &amp; off campus</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Total Gate Visits
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {branchLogs.length}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Avg completed stay: {avgDurationMinutes}m
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Active Watchlist Alerts
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {watchlist.filter((w) => w.isActive).length}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Safeguarding checks enforced
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Emergency Campus Muster Roll */}
        <Card>
          <CardHeader className="border-b border-border pb-3">
            <CardTitle className="text-base">
              Emergency Campus Muster Roll — Visitors Currently Signed In ({onCampusVisitors.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {onCampusVisitors.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                All visitors have signed out. Campus visitor count is currently zero.
              </div>
            ) : (
              <div className="w-full max-w-full overflow-x-auto bg-card">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Badge</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Full Name</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Category</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Phone</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Gate</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Host / Location</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Check-In</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Elapsed</th>
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Alert State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {onCampusVisitors.map((v) => {
                      const overstay = isVisitorOverstaying(v, overstayMinutes);
                      return (
                        <tr
                          key={v.id}
                          className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-primary">
                            {v.badgeNumber}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-semibold text-foreground">
                            {v.fullName}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                            {CATEGORY_LABELS[v.category]}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted-foreground">
                            {v.phone || '—'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-foreground">
                            {v.gateName}
                          </td>
                          <td className="px-4 py-3 text-xs text-foreground">{v.hostName}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-foreground">
                            {formatClockTime(v.checkInAt)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right text-xs tabular-nums text-foreground">
                            {formatVisitDuration(v.checkInAt, null)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            {v.status === 'FLAGGED' ? (
                              <StatusBadge label="Flagged" tone="critical" />
                            ) : overstay ? (
                              <StatusBadge label="Overstay" tone="caution" />
                            ) : (
                              <StatusBadge label="Active" tone="info" />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Breakdown Tables */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base">Visits by Category</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="w-full max-w-full overflow-x-auto bg-card">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Category</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Total</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Active Now</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categorySummary.map((row) => (
                      <tr
                        key={row.category}
                        className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                          {row.label}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-foreground">
                          {row.total}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-muted-foreground">
                          {row.active}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-muted-foreground">
                          {row.sharePct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base">Gate Checkpoint Activity</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="w-full max-w-full overflow-x-auto bg-card">
                <table className="w-full min-w-max text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="whitespace-nowrap px-4 py-3 font-medium">Checkpoint</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Visitor Sign-Ins</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">On Campus</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Student Passouts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gateSummary.map((row) => (
                      <tr
                        key={row.gate}
                        className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                          {row.gate}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-foreground">
                          {row.totalVisits}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-muted-foreground">
                          {row.activeVisitors}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-muted-foreground">
                          {row.studentPassouts}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </VisitorsWorkspaceShell>
  );
}
