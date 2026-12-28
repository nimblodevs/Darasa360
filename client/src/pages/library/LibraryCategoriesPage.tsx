import { FolderPlus, MapPin, Tag } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  createLibraryCategory,
  createLibraryShelfLocation,
  listLibraryCategories,
  listLibraryShelfLocations,
  updateLibraryCategory,
  updateLibraryShelfLocation,
} from '@/lib/libraryApi';

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function LibraryCategoriesPage() {
  const { tenant, currentBranchId } = useWorkspace();
  const queryClient = useQueryClient();

  const schoolId = tenant?.id ?? '';
  const branchId = currentBranchId && currentBranchId !== 'all' ? currentBranchId : 'all';

  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryCode, setNewCategoryCode] = useState('');
  const [newCategoryLoanDays, setNewCategoryLoanDays] = useState('');
  const [newCategoryDescription, setNewCategoryDescription] = useState('');

  const [newShelfName, setNewShelfName] = useState('');
  const [newShelfCode, setNewShelfCode] = useState('');
  const [newShelfNotes, setNewShelfNotes] = useState('');

  const categoriesQuery = useQuery({
    queryKey: ['library', 'categories', schoolId, 'all'],
    queryFn: () => listLibraryCategories({ schoolId, includeInactive: true }),
    enabled: Boolean(schoolId),
  });

  const shelvesQuery = useQuery({
    queryKey: ['library', 'shelves', schoolId, branchId],
    queryFn: () => listLibraryShelfLocations({ schoolId, branchId, includeInactive: true }),
    enabled: Boolean(schoolId),
  });

  const createCategoryMutation = useMutation({
    mutationFn: () =>
      createLibraryCategory(
        {
          name: newCategoryName.trim(),
          code: newCategoryCode.trim() || undefined,
          description: newCategoryDescription.trim() || undefined,
          defaultLoanDays: newCategoryLoanDays.trim() ? Number(newCategoryLoanDays) : null,
        },
        { schoolId }
      ),
    onSuccess: async () => {
      toast.success('Book category created.');
      setNewCategoryName('');
      setNewCategoryCode('');
      setNewCategoryLoanDays('');
      setNewCategoryDescription('');
      await queryClient.invalidateQueries({ queryKey: ['library'] });
    },
    onError: (err) => toast.error(errorText(err, 'Unable to create category.')),
  });

  const toggleCategoryMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateLibraryCategory(id, { isActive }),
    onSuccess: async () => {
      toast.success('Category status updated.');
      await queryClient.invalidateQueries({ queryKey: ['library'] });
    },
    onError: (err) => toast.error(errorText(err, 'Unable to update category.')),
  });

  const createShelfMutation = useMutation({
    mutationFn: () =>
      createLibraryShelfLocation(
        {
          name: newShelfName.trim(),
          code: newShelfCode.trim() || undefined,
          notes: newShelfNotes.trim() || undefined,
          branchId: branchId !== 'all' ? branchId : null,
        },
        { schoolId }
      ),
    onSuccess: async () => {
      toast.success('Shelf location added.');
      setNewShelfName('');
      setNewShelfCode('');
      setNewShelfNotes('');
      await queryClient.invalidateQueries({ queryKey: ['library'] });
    },
    onError: (err) => toast.error(errorText(err, 'Unable to add shelf location.')),
  });

  const toggleShelfMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateLibraryShelfLocation(id, { isActive }),
    onSuccess: async () => {
      toast.success('Shelf location updated.');
      await queryClient.invalidateQueries({ queryKey: ['library'] });
    },
    onError: (err) => toast.error(errorText(err, 'Unable to update shelf location.')),
  });

  const categories = categoriesQuery.data?.categories ?? [];
  const locations = shelvesQuery.data?.locations ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Library setup & taxonomy"
        title="Categories & shelf locations"
        description="Configure subject categories with optional loan-day overrides alongside physical shelf bays for stocktakes."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5">
          <form
            className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (newCategoryName.trim().length >= 2) {
                createCategoryMutation.mutate();
              }
            }}
          >
            <div>
              <h2 className="text-base font-semibold text-foreground">New book category</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Group titles by subject, reading level, or reference rules.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cat-name">Category name</Label>
                <div className="relative">
                  <Tag className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="cat-name"
                    placeholder="e.g. Science & Reference"
                    value={newCategoryName}
                    onChange={(event) => setNewCategoryName(event.target.value)}
                    required
                    minLength={2}
                    maxLength={80}
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cat-code">Short code</Label>
                <Input
                  id="cat-code"
                  placeholder="e.g. SCI"
                  value={newCategoryCode}
                  onChange={(event) => setNewCategoryCode(event.target.value)}
                  maxLength={20}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cat-loan-days">Default loan days (optional)</Label>
                <Input
                  id="cat-loan-days"
                  type="number"
                  min={1}
                  max={365}
                  placeholder="School default"
                  value={newCategoryLoanDays}
                  onChange={(event) => setNewCategoryLoanDays(event.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cat-desc">Description</Label>
                <Input
                  id="cat-desc"
                  value={newCategoryDescription}
                  onChange={(event) => setNewCategoryDescription(event.target.value)}
                  maxLength={300}
                />
              </div>
            </div>
            <Button
              type="submit"
              className="w-full"
              disabled={createCategoryMutation.isPending || newCategoryName.trim().length < 2}
            >
              <FolderPlus className="size-4" />
              {createCategoryMutation.isPending ? 'Creating…' : 'Create category'}
            </Button>
          </form>

          <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
            <h2 className="text-base font-semibold text-foreground">Catalog categories</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Active and archived classifications for this school.
            </p>
            {categoriesQuery.isLoading ? (
              <p className="mt-4 text-xs text-muted-foreground">Loading categories…</p>
            ) : categories.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">No categories created yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-border/60">
                {categories.map((cat) => (
                  <li
                    key={cat.id}
                    className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {cat.name}
                        {cat.code ? (
                          <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">
                            {cat.code}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        {cat.bookCount ?? 0} {(cat.bookCount ?? 0) === 1 ? 'title' : 'titles'}
                        {cat.defaultLoanDays ? ` · ${cat.defaultLoanDays}d loan override` : ''}
                        {cat.description ? ` · ${cat.description}` : ''}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={toggleCategoryMutation.isPending}
                      onClick={() =>
                        toggleCategoryMutation.mutate({
                          id: cat.id,
                          isActive: !cat.isActive,
                        })
                      }
                    >
                      {cat.isActive ? 'Archive' : 'Restore'}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="space-y-5">
          <form
            className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (newShelfName.trim().length >= 2) {
                createShelfMutation.mutate();
              }
            }}
          >
            <div>
              <h2 className="text-base font-semibold text-foreground">New shelf location</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Track physical bays, sections, and rooms for fast finding and stocktake audits.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="shelf-name">Shelf name</Label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="shelf-name"
                    placeholder="e.g. Section A, Shelf 04"
                    value={newShelfName}
                    onChange={(event) => setNewShelfName(event.target.value)}
                    required
                    minLength={2}
                    maxLength={80}
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="shelf-code">Shelf code</Label>
                <Input
                  id="shelf-code"
                  placeholder="e.g. A-04"
                  value={newShelfCode}
                  onChange={(event) => setNewShelfCode(event.target.value)}
                  maxLength={20}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="shelf-notes">Notes</Label>
                <Input
                  id="shelf-notes"
                  placeholder="e.g. Upper primary STEM wing"
                  value={newShelfNotes}
                  onChange={(event) => setNewShelfNotes(event.target.value)}
                  maxLength={200}
                />
              </div>
            </div>
            <Button
              type="submit"
              className="w-full"
              disabled={createShelfMutation.isPending || newShelfName.trim().length < 2}
            >
              <MapPin className="size-4" />
              {createShelfMutation.isPending ? 'Saving…' : 'Add shelf location'}
            </Button>
          </form>

          <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
            <h2 className="text-base font-semibold text-foreground">Shelf locations</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Registered physical shelving units and copy counts.
            </p>
            {shelvesQuery.isLoading ? (
              <p className="mt-4 text-xs text-muted-foreground">Loading shelves…</p>
            ) : locations.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">No shelf locations added yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-border/60">
                {locations.map((loc) => (
                  <li
                    key={loc.id}
                    className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {loc.name}
                        {loc.code ? (
                          <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">
                            {loc.code}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        {loc.bookCount ?? 0} {(loc.bookCount ?? 0) === 1 ? 'title' : 'titles'} ·{' '}
                        {loc.copyCount ?? 0} {(loc.copyCount ?? 0) === 1 ? 'copy' : 'copies'}
                        {loc.notes ? ` · ${loc.notes}` : ''}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={toggleShelfMutation.isPending}
                      onClick={() =>
                        toggleShelfMutation.mutate({
                          id: loc.id,
                          isActive: !loc.isActive,
                        })
                      }
                    >
                      {loc.isActive ? 'Archive' : 'Restore'}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
