import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
} from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FinanceCycleHeader } from '@/components/finance/FinanceCycleHeader';
import { FinanceAccessDenied } from '@/components/finance/FinanceShared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  fetchClassrooms,
  fetchFeePayments,
  fetchGradeLevels,
  fetchInvoices,
  saveTenantFeePlansState,
} from '@/lib/api';
import {
  analyzeFeePlanClassLinks,
  extractFeePlansState,
} from '@/lib/fee-plans';
import { cn } from '@/lib/utils';
import type {
  Classroom,
  FeePayment,
  GradeLevel,
  Invoice,
} from '@/types/types';
import { toast } from 'sonner';

type LinksSubTab = 'all' | 'attention';

export default function FeeLinksPage() {
  const {
    tenant,
    can,
    currentBranchId,
    branchName,
    refresh: refreshWorkspace,
  } = useWorkspace();
  const hasAccess = can('finance') || can('invoices');

  const [linksSubTab, setLinksSubTab] = useState<LinksSubTab>('all');
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [feePayments, setFeePayments] = useState<FeePayment[]>([]);

  const { feePlans, feeLetterhead, feeBillingBatches } = useMemo(
    () => extractFeePlansState(tenant),
    [tenant]
  );

  const loadData = useCallback(async () => {
    if (!hasAccess) return;
    try {
      const [
        nextGrades,
        nextClassrooms,
        nextInvoices,
        nextPayments,
      ] = await Promise.all([
        fetchGradeLevels(),
        fetchClassrooms(),
        fetchInvoices(),
        fetchFeePayments(),
      ]);
      setGradeLevels(nextGrades);
      setClassrooms(nextClassrooms);
      setInvoices(nextInvoices);
      setFeePayments(nextPayments);
    } catch {
      // ignore
    }
  }, [hasAccess]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const scopedClassrooms = useMemo(
    () => classrooms.filter((c) => inScope(c.branch_id, currentBranchId)),
    [classrooms, currentBranchId]
  );

  const scopedInvoices = useMemo(
    () => invoices.filter((inv) => inScope(inv.branch_id, currentBranchId)),
    [invoices, currentBranchId]
  );

  const scopedPayments = useMemo(
    () => feePayments.filter((p) => inScope(p.branch_id, currentBranchId)),
    [feePayments, currentBranchId]
  );

  const activePlans = useMemo(() => feePlans.filter((p) => p.status === 'ACTIVE'), [feePlans]);
  const invoiceTotals = useMemo(() => {
    const live = scopedInvoices.filter((i) => i.status !== 'VOID');
    return { count: live.length };
  }, [scopedInvoices]);

  const linkStats = useMemo(
    () => analyzeFeePlanClassLinks(feePlans, scopedClassrooms),
    [feePlans, scopedClassrooms]
  );

  const gradeMap = useMemo(() => new Map(gradeLevels.map((g) => [g.id, g])), [gradeLevels]);

  const attentionClassrooms = useMemo(() => {
    return scopedClassrooms.filter((cls) => {
      const assignedPlan = feePlans.find(
        (p) => p.status !== 'ARCHIVED' && p.linkedClassroomIds.includes(cls.id)
      );
      return !assignedPlan || linkStats.conflictClassroomIds.has(cls.id);
    });
  }, [scopedClassrooms, feePlans, linkStats.conflictClassroomIds]);

  const displayedClassrooms =
    linksSubTab === 'attention' ? attentionClassrooms : scopedClassrooms;

  const handleAssignClassToPlan = async (classroomId: string, nextPlanId: string) => {
    if (!tenant) return;
    const nextPlans = feePlans.map((p) => {
      const filtered = p.linkedClassroomIds.filter((id) => id !== classroomId);
      if (p.id === nextPlanId) {
        return {
          ...p,
          linkedClassroomIds: [...filtered, classroomId],
          updated_at: new Date().toISOString(),
        };
      }
      return filtered.length !== p.linkedClassroomIds.length
        ? { ...p, linkedClassroomIds: filtered, updated_at: new Date().toISOString() }
        : p;
    });

    await saveTenantFeePlansState({
      tenant,
      feePlans: nextPlans,
      feeLetterhead,
      feeBillingBatches,
      auditSummary: 'Updated classroom fee plan assignment',
    });
    await refreshWorkspace();
    toast.success('Class link updated.');
  };

  if (!hasAccess) {
    return <FinanceAccessDenied title="Class Fee Plan Links" />;
  }

  return (
    <div className="space-y-5">
      <FinanceCycleHeader
        stage="plans"
        title="Class Fee Plan Links"
        description="Link classrooms to active fee plans to ensure accurate term billing."
        scopeLabel={branchName(currentBranchId === ALL_BRANCHES ? null : currentBranchId)}
        counts={{
          plans: activePlans.length,
          invoices: invoiceTotals.count,
          payments: scopedPayments.length,
        }}
      />

      <div className="space-y-4">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1"
          role="tablist"
          aria-label="Class link sub-tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={linksSubTab === 'all'}
            onClick={() => setLinksSubTab('all')}
            className={cn(
              'whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
              linksSubTab === 'all'
                ? 'bg-forest text-on-forest'
                : 'text-muted-foreground hover:bg-soft hover:text-foreground'
            )}
          >
            All classes ({scopedClassrooms.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={linksSubTab === 'attention'}
            onClick={() => setLinksSubTab('attention')}
            className={cn(
              'whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
              linksSubTab === 'attention'
                ? 'bg-forest text-on-forest'
                : 'text-muted-foreground hover:bg-soft hover:text-foreground'
            )}
          >
            Needs attention ({attentionClassrooms.length})
          </button>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-semibold">
                  Class to fee plan links
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Every active class should belong to one fee plan so bulk term invoicing stays
                  accurate without double-billing conflicts.
                </p>
              </div>
              {linkStats.conflictClassroomIds.size > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-error-border bg-error-soft px-3 py-1.5 text-xs font-semibold text-error">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {linkStats.conflictClassroomIds.size} class link conflict(s) detected
                </span>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {displayedClassrooms.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title={
                    linksSubTab === 'attention'
                      ? 'All classrooms are cleanly linked'
                      : 'No classrooms found'
                  }
                  description={
                    linksSubTab === 'attention'
                      ? 'Every active classroom belongs to a single fee plan with zero conflicts.'
                      : 'Create classrooms under Academics -> Classrooms before linking fee plans.'
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-3 font-medium">Classroom</th>
                      <th className="px-4 py-3 font-medium">Grade</th>
                      <th className="px-4 py-3 font-medium">Assigned fee plan</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {displayedClassrooms.map((cls) => {
                      const grade = gradeMap.get(cls.grade_level_id);
                      const assignedPlan = feePlans.find(
                        (p) => p.status !== 'ARCHIVED' && p.linkedClassroomIds.includes(cls.id)
                      );
                      const isConflict = linkStats.conflictClassroomIds.has(cls.id);
                      return (
                        <tr key={cls.id} className="hover:bg-muted/40">
                          <td className="px-4 py-3 font-medium text-foreground">{cls.name}</td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {grade?.name ?? '—'}
                          </td>
                          <td className="px-4 py-2.5">
                            <Select
                              value={assignedPlan?.id ?? 'UNLINKED'}
                              disabled={feePlans.length === 0}
                              onValueChange={(val) =>
                                void handleAssignClassToPlan(
                                  cls.id,
                                  val === 'UNLINKED' ? '' : val
                                )
                              }
                            >
                              <SelectTrigger className="h-9 w-64 text-xs">
                                <SelectValue placeholder="Assign fee plan…" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="UNLINKED">Not linked</SelectItem>
                                {feePlans
                                  .filter((p) => p.status !== 'ARCHIVED')
                                  .map((p) => (
                                    <SelectItem key={p.id} value={p.id}>
                                      {p.name}
                                    </SelectItem>
                                  ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              label={
                                isConflict
                                  ? 'Conflict'
                                  : assignedPlan
                                    ? 'Linked'
                                    : 'Unlinked'
                              }
                              tone={
                                isConflict ? 'critical' : assignedPlan ? 'positive' : 'caution'
                              }
                            />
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
      </div>
    </div>
  );
}
