import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BoardingProgressOverview } from '@/components/boarding/BoardingProgressOverview';
import type { BoardingWorkspaceState } from '@/components/boarding/useBoardingWorkspace';
import { LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface BoardingWorkspaceShellProps {
  workspace: BoardingWorkspaceState;
  title: string;
  description: string;
  allowWhenDisabled?: boolean;
  showProgressOverview?: boolean;
  children: ReactNode;
}

export function BoardingWorkspaceShell({
  workspace,
  title,
  description,
  allowWhenDisabled = false,
  showProgressOverview = false,
  children,
}: BoardingWorkspaceShellProps) {
  const {
    tenant,
    hasAccess,
    canManageBoarding,
    branchId,
    scopedBranches,
    setCurrentBranchId,
    settings,
    hostels,
    rooms,
    boardingBedCount,
    activeAllocations,
    completedStepsCount,
    loading,
    error,
    load,
  } = workspace;

  if (!hasAccess) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Boarding"
          title="Boarding"
          description="Boarding records require the Boarding module permission."
        />
        <div
          role="alert"
          className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground"
        >
          Ask a tenant administrator to grant the Boarding permission in{' '}
          <Link className="font-medium text-primary underline underline-offset-4" to="/roles">
            Roles & permissions
          </Link>
          .
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Boarding" title={title} description="Loading your boarding workspace." />
        <LoadingBlock label="Loading Boarding records" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Boarding"
        title={title}
        description={description}
        actions={
          scopedBranches.length > 1 ? (
            <Select value={branchId} onValueChange={(value) => setCurrentBranchId(value)}>
              <SelectTrigger className="w-48" aria-label="Boarding branch">
                <SelectValue placeholder="Choose branch" />
              </SelectTrigger>
              <SelectContent>
                {scopedBranches.map((branch) => (
                  <SelectItem key={branch.id} value={branch.id}>
                    {branch.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <span className="text-sm text-muted-foreground">
              {branchId
                ? scopedBranches.find((branch) => branch.id === branchId)?.name ?? 'Branch'
                : 'No branch available'}
            </span>
          )
        }
      />

      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-error-border bg-error-soft px-4 py-3 text-sm text-error sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            Try again
          </Button>
        </div>
      ) : null}

      {!settings?.is_enabled && !canManageBoarding ? (
        <div
          role="status"
          className="rounded-lg border border-border bg-card px-4 py-3 text-sm text-muted-foreground"
        >
          Boarding is not enabled for this school. Ask a tenant-wide Boarding manager to enable it.
        </div>
      ) : null}

      {showProgressOverview ? (
        <BoardingProgressOverview
          enabled={settings?.is_enabled === true}
          schoolName={tenant?.name ?? 'School'}
          completedSteps={completedStepsCount}
          totalSteps={6}
          hostels={hostels.length}
          rooms={rooms.filter((room) => room.is_active).length}
          beds={boardingBedCount}
          occupiedBeds={activeAllocations.length}
        />
      ) : null}

      {!settings?.is_enabled && !allowWhenDisabled ? (
        <Card>
          <CardContent className="space-y-4 p-6">
            <h2 className="text-lg font-semibold">Enable Boarding first</h2>
            <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
              Hostels, rooms, student boarding profiles, and bed allocations stay inactive until the
              school enables Boarding.
            </p>
            {canManageBoarding ? (
              <Button asChild>
                <Link to="/boarding">Go to Boarding setup</Link>
              </Button>
            ) : (
              <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                Ask a tenant-wide Boarding manager to enable the module.
              </p>
            )}
          </CardContent>
        </Card>
      ) : (
        children
      )}
    </div>
  );
}
