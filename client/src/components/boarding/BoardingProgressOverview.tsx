import { BedDouble, Building2, DoorOpen, UsersRound } from 'lucide-react';

interface BoardingProgressOverviewProps {
  enabled: boolean;
  schoolName: string;
  completedSteps: number;
  totalSteps: number;
  hostels: number;
  rooms: number;
  beds: number;
  occupiedBeds: number;
}

const METRICS = [
  { key: 'hostels', label: 'Hostels', icon: Building2 },
  { key: 'rooms', label: 'Rooms', icon: DoorOpen },
  { key: 'beds', label: 'Boarding beds', icon: BedDouble },
  { key: 'occupiedBeds', label: 'Occupied beds', icon: UsersRound },
] as const;

export function BoardingProgressOverview({
  enabled,
  schoolName,
  completedSteps,
  totalSteps,
  hostels,
  rooms,
  beds,
  occupiedBeds,
}: BoardingProgressOverviewProps) {
  const values = { hostels, rooms, beds, occupiedBeds };

  return (
    <section aria-label="Boarding overview" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3">
        <p className="text-sm text-muted-foreground">
          <span
            className={`mr-2 inline-block h-2 w-2 rounded-full align-middle ${
              enabled ? 'bg-success' : 'bg-muted-foreground/50'
            }`}
            aria-hidden="true"
          />
          <span className="font-medium text-foreground">
            {enabled ? 'Boarding enabled' : 'Boarding not enabled'}
          </span>
          <span className="mx-2" aria-hidden="true">·</span>
          {schoolName}
        </p>
        <p className="text-sm font-medium tabular-nums text-foreground">
          {completedSteps} of {totalSteps} setup steps complete
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {METRICS.map(({ key, label, icon: Icon }) => (
          <div
            key={key}
            className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-card px-4 py-3"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs text-muted-foreground">{label}</p>
              <p className="text-lg font-semibold leading-tight tabular-nums">
                {values[key]}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
