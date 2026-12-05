import { Link } from 'react-router-dom';
import { ArrowRight, BedDouble, Building2, DoorOpen, UserCheck, Users } from 'lucide-react';
import { toast } from 'sonner';
import { BoardingWorkspaceShell } from '@/components/boarding/BoardingWorkspaceShell';
import { useBoardingWorkspace } from '@/components/boarding/useBoardingWorkspace';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { setBoardingEnabled } from '@/lib/api';

export default function BoardingPage() {
  const workspace = useBoardingWorkspace();
  const {
    isAdmin,
    canManageBoarding,
    settings,
    hostels,
    rooms,
    boardingBedCount,
    currentProfiles,
    activeAllocations,
    staffAssignments,
    saving,
    refresh,
    runAction,
  } = workspace;

  async function toggleBoarding(enabled: boolean) {
    if (!canManageBoarding) {
      toast.error('A tenant-wide Boarding permission is required to change this setting.');
      return;
    }
    await runAction(
      async () => {
        await setBoardingEnabled(enabled);
        await refresh();
      },
      enabled ? 'Boarding enabled for this school.' : 'Boarding disabled for this school.'
    );
  }

  const activeStaffCount = staffAssignments.filter((item) => item.end_date === null).length;

  const moduleCards = [
    {
      title: 'Hostels',
      to: '/boarding/hostels',
      count: `${hostels.length} configured`,
      description: 'Define boys’ and girls’ hostels per branch with head staff assignment.',
      icon: Building2,
    },
    {
      title: 'Rooms & beds',
      to: '/boarding/rooms',
      count: `${rooms.filter((r) => r.is_active).length} rooms · ${boardingBedCount} beds`,
      description: 'Generate rooms and bed labels in batches and update bed availability.',
      icon: DoorOpen,
    },
    {
      title: 'Student profiles',
      to: '/boarding/profiles',
      count: `${currentProfiles.length} active profiles`,
      description: 'Record full boarder or day student history with effective dates.',
      icon: Users,
    },
    {
      title: 'Bed allocations',
      to: '/boarding/allocations',
      count: `${activeAllocations.length} occupied beds`,
      description: 'Assign full boarders to matching beds, transfer, swap, or end stays.',
      icon: BedDouble,
    },
    {
      title: 'Hostel staff',
      to: '/boarding/staff',
      count: `${activeStaffCount} active staff`,
      description: 'Assign house masters, matrons, wardens, and duty security staff.',
      icon: UserCheck,
    },
  ];

  return (
    <BoardingWorkspaceShell
      workspace={workspace}
      title="Boarding setup"
      description="Enable school boarding access and configure hostels, rooms, boarders, allocations, and duty staff."
      allowWhenDisabled
      showProgressOverview
    >
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="text-base">Boarding access</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5 p-4 sm:p-6">
          <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
            Enable the module for this school before creating hostels or assigning beds. Staff
            still need the Boarding permission, and branch-scoped staff only see hostels assigned to
            them.
          </p>
          <div className="flex flex-col gap-4 rounded-lg border border-border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <Label htmlFor="boarding-enabled" className="text-sm font-semibold">
                Boarding is {settings?.is_enabled ? 'enabled' : 'disabled'}
              </Label>
              <p className="text-sm text-muted-foreground">
                Day-only schools can leave this switched off. Existing records are retained if it is
                disabled later.
              </p>
            </div>
            <Switch
              id="boarding-enabled"
              checked={settings?.is_enabled ?? false}
              disabled={!canManageBoarding || saving}
              onCheckedChange={(enabled) => void toggleBoarding(enabled)}
              aria-label="Enable Boarding for this school"
            />
          </div>
          {!canManageBoarding ? (
            <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              A tenant-wide Boarding permission is required to enable or disable this module.
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground">
            Assign module access from{' '}
            <Link className="font-medium text-primary underline underline-offset-4" to="/roles">
              Roles & permissions
            </Link>
            . Boarding status and room details are not part of public student directories.
          </p>
        </CardContent>
      </Card>

      {settings?.is_enabled ? (
        <section aria-label="Boarding management areas" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {moduleCards.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="group rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-muted/20"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-primary" />
                    <h2 className="text-sm font-semibold text-foreground">{item.title}</h2>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </div>
                <p className="mt-2 text-xs font-medium tabular-nums text-primary">{item.count}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </Link>
            );
          })}
        </section>
      ) : null}

      {isAdmin ? (
        <p className="text-xs text-muted-foreground">
          Module access is assigned separately in Roles & permissions; turning Boarding on does not
          grant staff access.
        </p>
      ) : null}
    </BoardingWorkspaceShell>
  );
}
