import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { toast } from 'sonner';
import { LoadingBlock } from '@/components/common/EmptyState';
import { FinanceCycleHeader } from '@/components/finance/FinanceCycleHeader';
import { FinanceAccessDenied, FinanceErrorCard } from '@/components/finance/FinanceShared';
import { FeeSetupWorkspace } from '@/components/finance/fees/FeeSetupWizardDialog';
import { ALL_BRANCHES, inScope, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  fetchAcademicTerms,
  fetchAcademicYears,
  fetchClassrooms,
  fetchGradeLevels,
  fetchFinanceSettings,
  saveTenantFeePlansState,
} from '@/lib/api';
import { extractFeePlansState } from '@/lib/fee-plans';
import { extractSchoolProfile } from '@/lib/school-profile';
import type {
  AcademicTerm,
  AcademicYear,
  Classroom,
  FeeLetterheadSettings,
  FeePlan,
  FinanceSettings,
  GradeLevel,
} from '@/types/types';

export default function FeeSetupPage() {
  const navigate = useNavigate();
  const {
    tenant,
    can,
    currentBranchId,
    scopedBranches,
    branchName,
    refresh: refreshWorkspace,
  } = useWorkspace();
  const hasAccess = can('finance') || can('invoices');

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [academicTerms, setAcademicTerms] = useState<AcademicTerm[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [financeSettings, setFinanceSettings] = useState<FinanceSettings | null>(null);
  const [loading, setLoading] = useState(hasAccess);
  const [error, setError] = useState<string | null>(null);

  const { feePlans, feeLetterhead, feeBillingBatches } = extractFeePlansState(tenant);
  const schoolSnapshot = extractSchoolProfile(tenant);

  const loadData = useCallback(async () => {
    if (!hasAccess) return;
    setLoading(true);
    setError(null);
    try {
      const [nextYears, nextTerms, nextGrades, nextClassrooms, nextSettings] = await Promise.all([
        fetchAcademicYears(),
        fetchAcademicTerms(),
        fetchGradeLevels(),
        fetchClassrooms(),
        fetchFinanceSettings(),
      ]);
      setAcademicYears(nextYears);
      setAcademicTerms(nextTerms);
      setGradeLevels(nextGrades);
      setClassrooms(nextClassrooms);
      setFinanceSettings(nextSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load setup data.');
    } finally {
      setLoading(false);
    }
  }, [hasAccess]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const currency = (() => {
    if (currentBranchId !== ALL_BRANCHES) {
      return scopedBranches.find((b) => b.id === currentBranchId)?.currency ?? 'KES';
    }
    return financeSettings?.base_currency ?? scopedBranches[0]?.currency ?? 'KES';
  })();

  const scopedGrades = gradeLevels.filter((g) => inScope(g.branch_id, currentBranchId));
  const scopedClassrooms = classrooms.filter((c) => inScope(c.branch_id, currentBranchId));

  const handleSaveLetterhead = async (next: FeeLetterheadSettings) => {
    if (!tenant) return;
    await saveTenantFeePlansState({
      tenant,
      feePlans,
      feeLetterhead: next,
      feeBillingBatches,
      auditSummary: 'Updated school fee letterhead',
    });
    await refreshWorkspace();
    toast.success('School letterhead saved.');
  };

  const handleSavePlan = async (plan: FeePlan) => {
    if (!tenant) return;
    const exists = feePlans.some((p) => p.id === plan.id);
    const nextPlans = exists
      ? feePlans.map((p) => (p.id === plan.id ? plan : p))
      : [plan, ...feePlans];

    await saveTenantFeePlansState({
      tenant,
      feePlans: nextPlans,
      feeLetterhead,
      feeBillingBatches,
      auditSummary: `${exists ? 'Updated' : 'Created'} fee plan "${plan.name}"`,
    });
    await refreshWorkspace();
    toast.success(exists ? `Saved changes to "${plan.name}".` : `Fee plan "${plan.name}" created.`);
    navigate('/finance/fees');
  };

  if (!hasAccess) {
    return <FinanceAccessDenied title="Setup fee plan" />;
  }

  return (
    <div className="space-y-5">
      <FinanceCycleHeader
        stage="plans"
        title="Setup fee plan"
        description="Configure term totals, split fee lines, and set up parent fee structure letters."
        scopeLabel={branchName(currentBranchId === ALL_BRANCHES ? null : currentBranchId)}
      />

      {loading ? (
        <LoadingBlock label="Loading fee setup workspace…" />
      ) : error ? (
        <FinanceErrorCard title="Could not load setup" error={error} onRetry={() => void loadData()} />
      ) : tenant ? (
        <FeeSetupWorkspace
          tenantId={tenant.id}
          currency={currency}
          academicYears={academicYears}
          academicTerms={academicTerms}
          gradeLevels={scopedGrades}
          classrooms={scopedClassrooms}
          letterhead={feeLetterhead}
          logoDataUrl={schoolSnapshot.logoDataUrl}
          onSaveLetterhead={handleSaveLetterhead}
          onSavePlan={handleSavePlan}
          onCancel={() => navigate('/finance/fees')}
        />
      ) : null}
    </div>
  );
}
