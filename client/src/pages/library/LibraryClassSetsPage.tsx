import { CheckCircle2, PackageCheck, Plus } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { fetchAcademicTerms, fetchClassrooms, fetchGradeLevels } from '@/lib/api';
import { formatDate } from '@/lib/format';
import {
  issueLibraryClassSet,
  listLibraryBooks,
  listLibraryBorrowers,
  listLibraryClassSets,
  reconcileLibraryClassSet,
} from '@/lib/libraryApi';
import type { LibraryClassSet } from '@/types/types';

const selectClass =
  'h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground outline-none transition focus:border-forest focus:ring-2 focus:ring-mint/50';

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function LibraryClassSetsPage() {
  const { tenant, currentBranchId } = useWorkspace();
  const queryClient = useQueryClient();

  const schoolId = tenant?.id ?? '';
  const branchId = currentBranchId && currentBranchId !== 'all' ? currentBranchId : 'all';

  const [bookId, setBookId] = useState('');
  const [gradeLevelId, setGradeLevelId] = useState('');
  const [classroomId, setClassroomId] = useState('');
  const [termId, setTermId] = useState('');
  const [staffId, setStaffId] = useState('');
  const [quantityIssued, setQuantityIssued] = useState('35');
  const [notes, setNotes] = useState('');

  const [reconcilingSet, setReconcilingSet] = useState<LibraryClassSet | null>(null);
  const [quantityReturned, setQuantityReturned] = useState('0');
  const [quantityLost, setQuantityLost] = useState('0');
  const [reconcileNotes, setReconcileNotes] = useState('');

  const classSetsQuery = useQuery({
    queryKey: ['library', 'class-sets', schoolId, branchId],
    queryFn: () => listLibraryClassSets({ schoolId, branchId }),
    enabled: Boolean(schoolId),
  });

  const booksQuery = useQuery({
    queryKey: ['library', 'books-for-sets', schoolId, branchId],
    queryFn: () => listLibraryBooks({ schoolId, branchId, page: 1, pageSize: 100 }),
    enabled: Boolean(schoolId),
  });

  const teachersQuery = useQuery({
    queryKey: ['library', 'teachers-for-sets', schoolId],
    queryFn: () => listLibraryBorrowers({ schoolId, type: 'TEACHER', limit: 100 }),
    enabled: Boolean(schoolId),
  });

  const gradesQuery = useQuery({
    queryKey: ['grade-levels', schoolId],
    queryFn: () => fetchGradeLevels(),
    enabled: Boolean(schoolId),
  });

  const classroomsQuery = useQuery({
    queryKey: ['classrooms', schoolId],
    queryFn: () => fetchClassrooms(),
    enabled: Boolean(schoolId),
  });

  const termsQuery = useQuery({
    queryKey: ['academic-terms', schoolId],
    queryFn: () => fetchAcademicTerms(),
    enabled: Boolean(schoolId),
  });

  const issueMutation = useMutation({
    mutationFn: () => {
      const grade = (gradesQuery.data ?? []).find((g) => g.id === gradeLevelId);
      const classroom = (classroomsQuery.data ?? []).find((c) => c.id === classroomId);
      const term = (termsQuery.data ?? []).find((t) => t.id === termId);
      const staff = (teachersQuery.data?.borrowers ?? []).find((s) => s.id === staffId);
      if (!bookId || !grade || !staff) {
        throw new Error('Select textbook title, class grade level, and receiving teacher.');
      }
      return issueLibraryClassSet(
        {
          bookId,
          branchId: branchId !== 'all' ? branchId : null,
          gradeLevelId: grade.id,
          gradeLevelName: grade.name,
          classroomId: classroom?.id ?? null,
          classroomName: classroom?.name ?? null,
          termId: term?.id ?? null,
          termName: term?.name ?? 'Current Term',
          issuedToStaffId: staff.id,
          issuedToStaffName: staff.fullName,
          quantityIssued: Math.max(1, Number(quantityIssued || 1)),
          notes: notes.trim() || undefined,
        },
        { schoolId }
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      toast.success('Textbook class set issued to teacher.');
      setBookId('');
      setNotes('');
    },
    onError: (err) => toast.error(errorText(err, 'Unable to issue class set.')),
  });

  const reconcileMutation = useMutation({
    mutationFn: () => {
      if (!reconcilingSet) throw new Error('No class set selected.');
      return reconcileLibraryClassSet(reconcilingSet.id, {
        quantityReturned: Math.max(0, Number(quantityReturned || 0)),
        quantityLost: Math.max(0, Number(quantityLost || 0)),
        notes: reconcileNotes.trim() || undefined,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      toast.success('Class set reconciled.');
      setReconcilingSet(null);
    },
    onError: (err) => toast.error(errorText(err, 'Unable to reconcile class set.')),
  });

  const classSets = classSetsQuery.data?.classSets ?? [];
  const filteredClassrooms = (classroomsQuery.data ?? []).filter(
    (c) => !gradeLevelId || c.grade_level_id === gradeLevelId
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Bulk textbook circulation"
        title="Class sets"
        description="Issue textbook quantities to teachers or classes per term and reconcile returned vs lost copies at term end."
      />

      <div className="grid gap-6 xl:grid-cols-[0.95fr_1.45fr]">
        <form
          className="space-y-4 self-start rounded-2xl border border-border bg-surface p-5 sm:p-6"
          onSubmit={(e) => {
            e.preventDefault();
            issueMutation.mutate();
          }}
        >
          <div>
            <h2 className="text-base font-semibold text-foreground">Issue textbook class set</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Tracked by bulk quantity separately from individual barcode loans.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="set-book">Textbook title</Label>
            <select
              id="set-book"
              className={selectClass}
              required
              value={bookId}
              onChange={(e) => setBookId(e.target.value)}
            >
              <option value="">Select textbook…</option>
              {(booksQuery.data?.items ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} — {b.author}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="set-grade">Class / grade level</Label>
              <select
                id="set-grade"
                className={selectClass}
                required
                value={gradeLevelId}
                onChange={(e) => {
                  setGradeLevelId(e.target.value);
                  setClassroomId('');
                }}
              >
                <option value="">Select grade…</option>
                {(gradesQuery.data ?? []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-stream">Stream / classroom (optional)</Label>
              <select
                id="set-stream"
                className={selectClass}
                value={classroomId}
                onChange={(e) => setClassroomId(e.target.value)}
              >
                <option value="">Whole grade level</option>
                {filteredClassrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="set-term">Academic term</Label>
              <select
                id="set-term"
                className={selectClass}
                value={termId}
                onChange={(e) => setTermId(e.target.value)}
              >
                <option value="">Current Term</option>
                {(termsQuery.data ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-qty">Quantity issued</Label>
              <Input
                id="set-qty"
                type="number"
                min={1}
                max={500}
                required
                value={quantityIssued}
                onChange={(e) => setQuantityIssued(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="set-teacher">Issued to teacher / staff</Label>
            <select
              id="set-teacher"
              className={selectClass}
              required
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
            >
              <option value="">Select teacher…</option>
              {(teachersQuery.data?.borrowers ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName} · {t.identifier}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="set-notes">Notes (optional)</Label>
            <Input
              id="set-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Distributed in class book box"
              maxLength={200}
            />
          </div>

          <Button type="submit" className="w-full" disabled={issueMutation.isPending}>
            <Plus className="size-4" />
            {issueMutation.isPending ? 'Issuing set…' : 'Issue class set'}
          </Button>
        </form>

        <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div>
            <h2 className="text-base font-semibold text-foreground">Issued textbook class sets</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Monitor quantities issued by term and reconcile returns at the end of term.
            </p>
          </div>

          {classSetsQuery.isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Loading class sets…</p>
          ) : classSets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center">
              <PackageCheck className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-semibold text-foreground">No class sets issued yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Use the form on the left to issue textbook batches to a teacher or stream.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border/70 text-xs font-semibold text-muted-foreground">
                    <th className="py-2.5 pr-4">Textbook &amp; class</th>
                    <th className="py-2.5 px-4">Teacher</th>
                    <th className="py-2.5 px-4 text-right">Issued</th>
                    <th className="py-2.5 px-4 text-right">Returned / Lost</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 pl-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {classSets.map((set) => (
                    <tr key={set.id} className="transition-colors hover:bg-soft/60">
                      <td className="py-3.5 pr-4 align-middle">
                        <p className="font-semibold text-foreground">{set.bookTitle}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {set.gradeLevelName}
                          {set.classroomName ? ` (${set.classroomName})` : ''} · {set.termName}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-middle text-xs">
                        <p className="font-medium text-foreground">{set.issuedToStaffName}</p>
                        <p className="mt-0.5 text-muted-foreground tabular-nums">
                          Issued {formatDate(set.issuedAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-middle text-right text-xs font-semibold tabular-nums">
                        {set.quantityIssued}
                      </td>
                      <td className="px-4 py-3.5 align-middle text-right text-xs tabular-nums">
                        {set.status === 'RECONCILED' ? (
                          <span>
                            <span className="font-semibold text-forest">{set.quantityReturned}</span>
                            {set.quantityLost > 0 ? (
                              <span className="ml-1 text-error">/ {set.quantityLost} lost</span>
                            ) : (
                              ' / 0 lost'
                            )}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Pending return</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <StatusBadge
                          label={set.status === 'RECONCILED' ? 'Reconciled' : 'Active'}
                          tone={set.status === 'RECONCILED' ? 'positive' : 'caution'}
                        />
                      </td>
                      <td className="py-3.5 pl-4 text-right align-middle">
                        {set.status === 'ACTIVE' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setReconcilingSet(set);
                              setQuantityReturned(String(set.quantityIssued));
                              setQuantityLost('0');
                              setReconcileNotes(set.notes ?? '');
                            }}
                          >
                            <CheckCircle2 className="size-3.5" />
                            Reconcile
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {set.returnedAt ? formatDate(set.returnedAt) : 'Closed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {reconcilingSet ? (
        <Dialog open onOpenChange={(open) => !open && setReconcilingSet(null)}>
          <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
            <DialogHeader>
              <DialogTitle>Reconcile textbook class set</DialogTitle>
              <DialogDescription>
                {reconcilingSet.bookTitle} · {reconcilingSet.gradeLevelName} ·{' '}
                {reconcilingSet.quantityIssued} issued to {reconcilingSet.issuedToStaffName}
              </DialogDescription>
            </DialogHeader>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                reconcileMutation.mutate();
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="rec-returned">Quantity returned</Label>
                  <Input
                    id="rec-returned"
                    type="number"
                    min={0}
                    max={reconcilingSet.quantityIssued}
                    value={quantityReturned}
                    onChange={(e) => {
                      const val = Number(e.target.value || 0);
                      setQuantityReturned(e.target.value);
                      setQuantityLost(String(Math.max(0, reconcilingSet.quantityIssued - val)));
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-lost">Quantity lost</Label>
                  <Input
                    id="rec-lost"
                    type="number"
                    min={0}
                    max={reconcilingSet.quantityIssued}
                    value={quantityLost}
                    onChange={(e) => setQuantityLost(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rec-notes">Reconciliation notes</Label>
                <Input
                  id="rec-notes"
                  value={reconcileNotes}
                  onChange={(e) => setReconcileNotes(e.target.value)}
                  placeholder="Optional note on missing copies"
                  maxLength={250}
                />
              </div>
              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setReconcilingSet(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={reconcileMutation.isPending}>
                  {reconcileMutation.isPending ? 'Saving…' : 'Complete reconciliation'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
