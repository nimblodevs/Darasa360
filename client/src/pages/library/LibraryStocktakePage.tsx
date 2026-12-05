import {
  CheckCircle2,
  ClipboardCheck,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { formatDate } from '@/lib/format';
import {
  approveAndPostStocktake,
  createLibraryStocktake,
  getLibraryBook,
  listLibraryBooks,
  listLibraryShelfLocations,
  listLibraryStocktakes,
  updateLibraryCopy,
  updateLibraryStocktakeLine,
} from '@/lib/libraryApi';
import { cn } from '@/lib/utils';
import type {
  LibraryCopyStatus,
  LibraryStocktakeFoundStatus,
  LibraryStocktakeStatus,
} from '@/types/types';

const selectClass =
  'h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground outline-none transition focus:border-forest focus:ring-2 focus:ring-mint/50';

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

const STOCKTAKE_TONE: Record<LibraryStocktakeStatus, 'caution' | 'info' | 'positive'> = {
  OPEN: 'caution',
  COUNTED: 'info',
  POSTED: 'positive',
};

const FOUND_TONE: Record<LibraryStocktakeFoundStatus, 'neutral' | 'positive' | 'critical' | 'caution'> = {
  PENDING: 'neutral',
  FOUND: 'positive',
  MISSING: 'critical',
  MISPLACED: 'caution',
};

export default function LibraryStocktakePage() {
  const { profile } = useAuth();
  const { tenant, currentBranchId } = useWorkspace();
  const queryClient = useQueryClient();

  const schoolId = tenant?.id ?? '';
  const branchId = currentBranchId && currentBranchId !== 'all' ? currentBranchId : 'all';

  const actorName =
    `${profile?.first_name ?? ''} ${profile?.last_name ?? ''}`.trim() || profile?.email || 'Librarian';

  const [newTitle, setNewTitle] = useState('');
  const [newShelfLocationId, setNewShelfLocationId] = useState('');
  const [selectedStocktakeId, setSelectedStocktakeId] = useState<string>('');
  const [scanAccession, setScanAccession] = useState('');
  const [postDialogOpen, setPostDialogOpen] = useState(false);
  const [missingTargetStatus, setMissingTargetStatus] = useState<'LOST' | 'WITHDRAWN'>('LOST');

  const [weedBookId, setWeedBookId] = useState('');
  const [weedCopyId, setWeedCopyId] = useState('');
  const [weedStatus, setWeedStatus] = useState<LibraryCopyStatus>('WITHDRAWN');
  const [weedNote, setWeedNote] = useState('');

  const stocktakesQuery = useQuery({
    queryKey: ['library', 'stocktakes', schoolId, branchId],
    queryFn: () => listLibraryStocktakes({ schoolId, branchId }),
    enabled: Boolean(schoolId),
  });

  const shelvesQuery = useQuery({
    queryKey: ['library', 'shelves', schoolId, branchId],
    queryFn: () => listLibraryShelfLocations({ schoolId, branchId }),
    enabled: Boolean(schoolId),
  });

  const booksQuery = useQuery({
    queryKey: ['library', 'books-for-weed', schoolId, branchId],
    queryFn: () => listLibraryBooks({ schoolId, branchId, page: 1, pageSize: 100 }),
    enabled: Boolean(schoolId),
  });

  const weedBookDetailQuery = useQuery({
    queryKey: ['library', 'book', schoolId, weedBookId],
    queryFn: () => getLibraryBook(weedBookId, { schoolId }),
    enabled: Boolean(schoolId && weedBookId),
  });

  const stocktakes = useMemo(() => stocktakesQuery.data?.stocktakes ?? [], [stocktakesQuery.data?.stocktakes]);
  const activeStocktake = useMemo(
    () => stocktakes.find((s) => s.id === selectedStocktakeId) ?? stocktakes[0] ?? null,
    [stocktakes, selectedStocktakeId]
  );

  const createMutation = useMutation({
    mutationFn: () =>
      createLibraryStocktake(
        {
          title: newTitle.trim(),
          shelfLocationId: newShelfLocationId || null,
          branchId: branchId !== 'all' ? branchId : null,
          countedBy: actorName,
        },
        { schoolId }
      ),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      setSelectedStocktakeId(created.id);
      setNewTitle('');
      setNewShelfLocationId('');
      toast.success(`Started stocktake with ${created.lines.length} expected copies.`);
    },
    onError: (err) => toast.error(errorText(err, 'Unable to start stocktake.')),
  });

  const lineMutation = useMutation({
    mutationFn: ({ lineId, foundStatus }: { lineId: string; foundStatus: LibraryStocktakeFoundStatus }) =>
      updateLibraryStocktakeLine(lineId, { foundStatus }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
    },
    onError: (err) => toast.error(errorText(err, 'Unable to update stocktake line.')),
  });

  const approveMutation = useMutation({
    mutationFn: () => {
      if (!activeStocktake) throw new Error('Select a stocktake session.');
      return approveAndPostStocktake(activeStocktake.id, {
        schoolId,
        approvedBy: actorName,
        missingTargetStatus,
      });
    },
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      setPostDialogOpen(false);
      toast.success(
        `Stocktake approved & posted (${res.missingPosted} missing ${
          res.missingPosted === 1 ? 'copy' : 'copies'
        } marked ${missingTargetStatus.toLowerCase()}).`
      );
    },
    onError: (err) => toast.error(errorText(err, 'Unable to post stocktake.')),
  });

  const weedMutation = useMutation({
    mutationFn: () =>
      updateLibraryCopy(weedCopyId, {
        status: weedStatus,
        conditionNote: weedNote.trim() || `Marked ${weedStatus.toLowerCase()} during weeding`,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      toast.success(`Copy updated to ${weedStatus.toLowerCase()}.`);
      setWeedCopyId('');
      setWeedNote('');
    },
    onError: (err) => toast.error(errorText(err, 'Unable to update copy status.')),
  });

  const handleQuickScan = () => {
    if (!activeStocktake || !scanAccession.trim()) return;
    const match = activeStocktake.lines.find(
      (l) => l.accessionNumber.toLowerCase() === scanAccession.trim().toLowerCase()
    );
    if (!match) {
      toast.error(`Accession ${scanAccession.trim()} is not in this stocktake scope.`);
      return;
    }
    lineMutation.mutate(
      { lineId: match.id, foundStatus: 'FOUND' },
      {
        onSuccess: () => {
          toast.success(`${match.accessionNumber} marked FOUND.`);
          setScanAccession('');
        },
      }
    );
  };

  const foundCount = activeStocktake?.lines.filter((l) => l.foundStatus === 'FOUND').length ?? 0;
  const missingCount = activeStocktake?.lines.filter((l) => l.foundStatus === 'MISSING').length ?? 0;
  const misplacedCount = activeStocktake?.lines.filter((l) => l.foundStatus === 'MISPLACED').length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Library inventory control"
        title="Stocktake & weeding"
        description="Audit shelf copies against catalog records, approve missing write-offs, and withdraw damaged or obsolete books."
      />

      <div className="grid gap-6 xl:grid-cols-[0.95fr_1.45fr]">
        <div className="space-y-6">
          <form
            className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (newTitle.trim()) createMutation.mutate();
            }}
          >
            <div>
              <h2 className="text-base font-semibold text-foreground">Start stocktake session</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Snapshot expected shelf copies for a full library or a specific shelf section.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stocktake-title">Session name</Label>
              <Input
                id="stocktake-title"
                required
                placeholder="e.g. Term 1 STEM Shelf Audit"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                maxLength={120}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stocktake-shelf">Shelf location (optional)</Label>
              <select
                id="stocktake-shelf"
                className={selectClass}
                value={newShelfLocationId}
                onChange={(e) => setNewShelfLocationId(e.target.value)}
              >
                <option value="">All active shelves</option>
                {(shelvesQuery.data?.locations ?? [])
                  .filter((l) => l.isActive)
                  .map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
              </select>
            </div>
            <Button type="submit" className="w-full" disabled={createMutation.isPending || !newTitle.trim()}>
              <Plus className="size-4" />
              {createMutation.isPending ? 'Creating session…' : 'Open stocktake session'}
            </Button>
          </form>

          <form
            className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (weedCopyId) weedMutation.mutate();
            }}
          >
            <div>
              <h2 className="text-base font-semibold text-foreground">Weeding &amp; copy write-off</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Retire torn, outdated, or lost physical copies from active circulation.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weed-book">Title</Label>
              <select
                id="weed-book"
                className={selectClass}
                value={weedBookId}
                onChange={(e) => {
                  setWeedBookId(e.target.value);
                  setWeedCopyId('');
                }}
              >
                <option value="">Select book title…</option>
                {(booksQuery.data?.items ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.totalCopies} copies)
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weed-copy">Physical copy</Label>
              <select
                id="weed-copy"
                className={selectClass}
                disabled={!weedBookId}
                value={weedCopyId}
                onChange={(e) => setWeedCopyId(e.target.value)}
              >
                <option value="">Select copy…</option>
                {(weedBookDetailQuery.data?.copies ?? [])
                  .filter((c) => c.status !== 'ISSUED')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.accessionNumber} · {c.status}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weed-status">Target copy status</Label>
              <select
                id="weed-status"
                className={selectClass}
                value={weedStatus}
                onChange={(e) => setWeedStatus(e.target.value as LibraryCopyStatus)}
              >
                <option value="WITHDRAWN">Withdrawn (weeded out of catalog)</option>
                <option value="IN_REPAIR">In repair (binding / mending)</option>
                <option value="DAMAGED">Damaged</option>
                <option value="LOST">Lost</option>
                <option value="AVAILABLE">Restore to Available</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weed-note">Write-off / repair note</Label>
              <Input
                id="weed-note"
                placeholder="e.g. Water damage beyond repair"
                value={weedNote}
                onChange={(e) => setWeedNote(e.target.value)}
                maxLength={200}
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              className="w-full"
              disabled={weedMutation.isPending || !weedCopyId}
            >
              <Trash2 className="size-4" />
              {weedMutation.isPending ? 'Updating copy…' : 'Apply copy disposition'}
            </Button>
          </form>
        </div>

        <section className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">Stocktake worksheet</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Scan accession barcodes or mark copies found, misplaced, or missing before posting write-offs.
              </p>
            </div>

            {stocktakes.length > 0 ? (
              <select
                aria-label="Select stocktake session"
                value={activeStocktake?.id ?? ''}
                onChange={(e) => setSelectedStocktakeId(e.target.value)}
                className="h-9 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-foreground outline-none focus:border-forest"
              >
                {stocktakes.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.title} ({st.status})
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          {stocktakesQuery.isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Loading stocktakes…</p>
          ) : !activeStocktake ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center">
              <ClipboardCheck className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-semibold text-foreground">No stocktake sessions yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Start a stocktake session on the left to verify physical shelf holdings.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-soft/50 p-4 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{activeStocktake.title}</span>
                    <StatusBadge
                      label={activeStocktake.status}
                      tone={STOCKTAKE_TONE[activeStocktake.status]}
                    />
                  </div>
                  <p className="text-muted-foreground tabular-nums">
                    Started {formatDate(activeStocktake.date)}
                    {activeStocktake.shelfLocationName ? ` · ${activeStocktake.shelfLocationName}` : ' · All shelves'}
                    {` · ${foundCount} found · ${misplacedCount} misplaced · ${missingCount} missing`}
                  </p>
                </div>

                {activeStocktake.status !== 'POSTED' ? (
                  <Button size="sm" onClick={() => setPostDialogOpen(true)}>
                    <ShieldCheck className="size-4" />
                    Approve &amp; post
                  </Button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-medium text-forest">
                    <CheckCircle2 className="size-4" />
                    Approved by {activeStocktake.approvedBy || 'Admin'}
                  </span>
                )}
              </div>

              {activeStocktake.status !== 'POSTED' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      aria-label="Scan accession barcode"
                      placeholder="Scan or type accession no. (e.g. MATH-01) and press Find..."
                      value={scanAccession}
                      onChange={(e) => setScanAccession(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleQuickScan();
                        }
                      }}
                      className="pl-9 font-mono"
                    />
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={handleQuickScan}>
                    Mark Found
                  </Button>
                </div>
              ) : null}

              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border/70 text-xs font-semibold text-muted-foreground">
                      <th className="py-2.5 pr-4">Accession &amp; Title</th>
                      <th className="py-2.5 px-4">Expected</th>
                      <th className="py-2.5 px-4">Counted status</th>
                      <th className="py-2.5 pl-4 text-right">Mark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {activeStocktake.lines.map((line) => (
                      <tr key={line.id} className="transition-colors hover:bg-soft/60">
                        <td className="py-3 pr-4 align-middle">
                          <p className="font-mono text-xs font-semibold text-foreground tabular-nums">
                            {line.accessionNumber}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {line.bookTitle}
                            {line.shelfLocation ? ` · ${line.shelfLocation}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-middle text-xs text-muted-foreground">
                          {line.expectedStatus}
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <StatusBadge label={line.foundStatus} tone={FOUND_TONE[line.foundStatus]} />
                        </td>
                        <td className="py-3 pl-4 text-right align-middle">
                          {activeStocktake.status !== 'POSTED' ? (
                            <div className="inline-flex items-center gap-1">
                              {(['FOUND', 'MISPLACED', 'MISSING'] as LibraryStocktakeFoundStatus[]).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  disabled={lineMutation.isPending}
                                  onClick={() => lineMutation.mutate({ lineId: line.id, foundStatus: st })}
                                  className={cn(
                                    'rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors',
                                    line.foundStatus === st
                                      ? 'border-forest bg-mint-soft text-forest'
                                      : 'border-border bg-surface text-muted-foreground hover:text-foreground'
                                  )}
                                >
                                  {st.charAt(0) + st.slice(1).toLowerCase()}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Locked</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>

      <Dialog open={postDialogOpen} onOpenChange={setPostDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <DialogHeader>
            <DialogTitle>Approve &amp; post stocktake</DialogTitle>
            <DialogDescription>
              {missingCount} {missingCount === 1 ? 'copy is' : 'copies are'} marked MISSING. Choose how missing copies should be recorded in the catalog.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="missing-target-status">Missing copy status</Label>
              <select
                id="missing-target-status"
                className={selectClass}
                value={missingTargetStatus}
                onChange={(e) => setMissingTargetStatus(e.target.value as 'LOST' | 'WITHDRAWN')}
              >
                <option value="LOST">Mark missing copies as LOST</option>
                <option value="WITHDRAWN">Mark missing copies as WITHDRAWN (write-off)</option>
              </select>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="outline" size="sm" onClick={() => setPostDialogOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" disabled={approveMutation.isPending} onClick={() => approveMutation.mutate()}>
                {approveMutation.isPending ? 'Posting…' : 'Confirm & post'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
