import {
  BookOpen,
  Check,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  getLibrarySettings,
  updateLibrarySettings,
} from '@/lib/libraryApi';
import type { LibraryLostItemFeeMode, LibrarySettings } from '@/types/types';

const selectClass =
  'h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground outline-none transition focus:border-forest focus:ring-2 focus:ring-mint/50';

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function LibrarySetupPage() {
  const { tenant, isAdmin, isPlatformAdmin, canAction, canManageTenantModule, refresh } =
    useWorkspace();
  const queryClient = useQueryClient();

  const schoolId = tenant?.id ?? '';

  const canManageLibrary =
    isAdmin ||
    isPlatformAdmin ||
    canAction('library', 'add') ||
    canAction('library', 'edit') ||
    canManageTenantModule('library');

  const settingsQuery = useQuery({
    queryKey: ['library', 'settings', schoolId],
    queryFn: () => getLibrarySettings(schoolId),
    enabled: Boolean(schoolId),
  });

  const [form, setForm] = useState<Omit<LibrarySettings, 'tenant_id' | 'isEnabled' | 'updatedAt'>>({
    loanDaysStudent: 14,
    loanDaysStaff: 30,
    maxLoansStudent: 3,
    maxLoansStaff: 6,
    maxRenewals: 2,
    finePerDay: 20,
    fineCap: 500,
    graceDays: 1,
    blockBorrowingAtFineAmount: 200,
    lostItemFeeMode: 'REPLACEMENT_COST',
    fixedLostItemFee: 1000,
    fineCountsWeekendsAndHolidays: false,
    skipClosedCalendarDays: true,
    postFinesToFees: true,
    allowSelfReservation: true,
  });

  useEffect(() => {
    const s = settingsQuery.data;
    if (!s) return;
    setForm({
      loanDaysStudent: s.loanDaysStudent,
      loanDaysStaff: s.loanDaysStaff,
      maxLoansStudent: s.maxLoansStudent,
      maxLoansStaff: s.maxLoansStaff,
      maxRenewals: s.maxRenewals,
      finePerDay: s.finePerDay,
      fineCap: s.fineCap,
      graceDays: s.graceDays,
      blockBorrowingAtFineAmount: s.blockBorrowingAtFineAmount,
      lostItemFeeMode: s.lostItemFeeMode,
      fixedLostItemFee: s.fixedLostItemFee,
      fineCountsWeekendsAndHolidays: s.fineCountsWeekendsAndHolidays,
      skipClosedCalendarDays: s.skipClosedCalendarDays,
      postFinesToFees: s.postFinesToFees,
      allowSelfReservation: s.allowSelfReservation,
    });
  }, [settingsQuery.data]);

  const savePolicyMutation = useMutation({
    mutationFn: () => updateLibrarySettings(schoolId, form),
    onSuccess: async () => {
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      toast.success('Library lending and fine policy saved.');
    },
    onError: (err) => toast.error(errorText(err, 'Unable to save library policy.')),
  });

  if (!canManageLibrary) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Library"
          title="Set up library"
          description="Library configuration is restricted to library administrators."
        />
        <div role="alert" className="rounded-xl border border-border bg-surface p-5 text-sm text-muted-foreground">
          You need Library management permission to change school-wide lending policies.{' '}
          <Link to="/library" className="font-semibold text-forest underline underline-offset-4">
            Return to catalog
          </Link>
        </div>
      </div>
    );
  }

  if (settingsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Library" title="Set up library" description="Loading library setup." />
        <LoadingBlock label="Loading library settings" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Library setup"
        title="Set up library"
        description="Configure default lending durations, borrowing limits, and fine rules."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild className="whitespace-nowrap">
              <Link to="/library">
                <BookOpen className="size-4" />
                Open catalog
              </Link>
            </Button>
            <Button size="sm" asChild className="whitespace-nowrap">
              <Link to="/library/issue">
                <UserCheck className="size-4" />
                Issue book
              </Link>
            </Button>
          </div>
        }
      />

      <Card className="paper-surface">
        <CardHeader>
          <CardTitle className="text-base">Lending &amp; fine policy</CardTitle>
          <p className="text-xs text-muted-foreground">
            Default loan durations, borrowing limits, grace periods, and fine/lost-item billing rules.
          </p>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-6"
            onSubmit={(event) => {
              event.preventDefault();
              savePolicyMutation.mutate();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="loan-days-student">Student loan period (days)</Label>
                <Input
                  id="loan-days-student"
                  type="number"
                  min={1}
                  max={365}
                  value={form.loanDaysStudent}
                  onChange={(e) => setForm((f) => ({ ...f, loanDaysStudent: Number(e.target.value || 14) }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="loan-days-staff">Staff / teacher loan period (days)</Label>
                <Input
                  id="loan-days-staff"
                  type="number"
                  min={1}
                  max={365}
                  value={form.loanDaysStaff}
                  onChange={(e) => setForm((f) => ({ ...f, loanDaysStaff: Number(e.target.value || 30) }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="max-renewals">Max renewals per loan</Label>
                <Input
                  id="max-renewals"
                  type="number"
                  min={0}
                  max={10}
                  value={form.maxRenewals}
                  onChange={(e) => setForm((f) => ({ ...f, maxRenewals: Number(e.target.value || 0) }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="max-loans-student">Max active loans (student)</Label>
                <Input
                  id="max-loans-student"
                  type="number"
                  min={1}
                  max={50}
                  value={form.maxLoansStudent}
                  onChange={(e) => setForm((f) => ({ ...f, maxLoansStudent: Number(e.target.value || 3) }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="max-loans-staff">Max active loans (staff)</Label>
                <Input
                  id="max-loans-staff"
                  type="number"
                  min={1}
                  max={50}
                  value={form.maxLoansStaff}
                  onChange={(e) => setForm((f) => ({ ...f, maxLoansStaff: Number(e.target.value || 6) }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="grace-days">Overdue grace period (days)</Label>
                <Input
                  id="grace-days"
                  type="number"
                  min={0}
                  max={30}
                  value={form.graceDays}
                  onChange={(e) => setForm((f) => ({ ...f, graceDays: Number(e.target.value || 0) }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="fine-per-day">Default daily fine (KSh)</Label>
                <Input
                  id="fine-per-day"
                  type="number"
                  min={0}
                  value={form.finePerDay}
                  onChange={(e) => setForm((f) => ({ ...f, finePerDay: Number(e.target.value || 0) }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="fine-cap">Maximum fine cap per loan (KSh, optional)</Label>
                <Input
                  id="fine-cap"
                  type="number"
                  min={0}
                  placeholder="No cap"
                  value={form.fineCap ?? ''}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      fineCap: e.target.value === '' ? null : Number(e.target.value),
                    }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="block-fine-amount">Block borrowing when unpaid fines reach (KSh)</Label>
                <Input
                  id="block-fine-amount"
                  type="number"
                  min={0}
                  value={form.blockBorrowingAtFineAmount}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, blockBorrowingAtFineAmount: Number(e.target.value || 0) }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lost-fee-mode">Lost item fee mode</Label>
                <select
                  id="lost-fee-mode"
                  className={selectClass}
                  value={form.lostItemFeeMode}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, lostItemFeeMode: e.target.value as LibraryLostItemFeeMode }))
                  }
                >
                  <option value="REPLACEMENT_COST">Book replacement cost</option>
                  <option value="FIXED">Fixed school fee</option>
                  <option value="CUSTOM">Custom on return / mark lost</option>
                </select>
              </div>

              {form.lostItemFeeMode === 'FIXED' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="fixed-lost-fee">Fixed lost book charge (KSh)</Label>
                  <Input
                    id="fixed-lost-fee"
                    type="number"
                    min={0}
                    value={form.fixedLostItemFee}
                    onChange={(e) => setForm((f) => ({ ...f, fixedLostItemFee: Number(e.target.value || 0) }))}
                  />
                </div>
              ) : null}
            </div>

            <div className="grid gap-3 border-t border-border/70 pt-5 sm:grid-cols-2">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-soft/40 p-3.5 text-xs">
                <div>
                  <p className="font-semibold text-foreground">Skip closed calendar days</p>
                  <p className="mt-0.5 text-muted-foreground">
                    Automatically shift due dates away from school holidays and mid-term breaks.
                  </p>
                </div>
                <Switch
                  checked={form.skipClosedCalendarDays}
                  onCheckedChange={(checked) => setForm((f) => ({ ...f, skipClosedCalendarDays: checked }))}
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-soft/40 p-3.5 text-xs">
                <div>
                  <p className="font-semibold text-foreground">Fines count weekends &amp; holidays</p>
                  <p className="mt-0.5 text-muted-foreground">
                    Include non-school days when calculating daily overdue fine amounts.
                  </p>
                </div>
                <Switch
                  checked={form.fineCountsWeekendsAndHolidays}
                  onCheckedChange={(checked) =>
                    setForm((f) => ({ ...f, fineCountsWeekendsAndHolidays: checked }))
                  }
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-soft/40 p-3.5 text-xs">
                <div>
                  <p className="font-semibold text-foreground">Post fines to Fees ledger</p>
                  <p className="mt-0.5 text-muted-foreground">
                    Route unpaid library fines through the Fees invoice &amp; M-Pesa/Stripe collection path.
                  </p>
                </div>
                <Switch
                  checked={form.postFinesToFees}
                  onCheckedChange={(checked) => setForm((f) => ({ ...f, postFinesToFees: checked }))}
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-soft/40 p-3.5 text-xs">
                <div>
                  <p className="font-semibold text-foreground">Allow member reservations</p>
                  <p className="mt-0.5 text-muted-foreground">
                    Let students and teachers place holds on titles with zero available shelf copies.
                  </p>
                </div>
                <Switch
                  checked={form.allowSelfReservation}
                  onCheckedChange={(checked) => setForm((f) => ({ ...f, allowSelfReservation: checked }))}
                />
              </label>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={savePolicyMutation.isPending}>
                <Check className="size-4" />
                {savePolicyMutation.isPending ? 'Saving policy…' : 'Save library policy'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
