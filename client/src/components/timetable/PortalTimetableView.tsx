import { Clock3, Download, FileCode2, Layers, Lock, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WEEKDAY_LABELS, formatTimeRange } from './timetableConstants';
import type {
  TimetableEntry,
  TimetablePeriod,
  TimetableSettings,
  TimetableSubstitution,
  TimetableVersion,
} from '@/types/types';

interface PortalTimetableViewProps {
  title: string;
  subtitle: string;
  version: TimetableVersion | null | undefined;
  settings: TimetableSettings | undefined;
  periods?: TimetablePeriod[];
  entries?: TimetableEntry[];
  substitutions?: TimetableSubstitution[];
  emptyMessage?: string;
  onExportHtml?: () => void;
  onExportCsv?: () => void;
}

export function PortalTimetableView({
  title,
  subtitle,
  version,
  settings,
  periods = [],
  entries = [],
  substitutions = [],
  emptyMessage = 'No published timetable is available yet for this term.',
  onExportHtml,
  onExportCsv,
}: PortalTimetableViewProps) {
  const days = settings?.daysOfWeek?.length
    ? settings.daysOfWeek
    : ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];

  const basePeriods = [...periods]
    .filter((p) => !p.dayOfWeek && p.isActive !== false)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.startTime.localeCompare(b.startTime));

  const entryMap = new Map<string, TimetableEntry[]>();
  for (const entry of entries) {
    const key = `${entry.dayOfWeek}:${entry.periodId}`;
    const bucket = entryMap.get(key) ?? [];
    bucket.push(entry);
    entryMap.set(key, bucket);
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-5">
        <div>
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {subtitle}
            {version ? ` · ${version.name} (${version.status})` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {onExportCsv && version ? (
            <Button variant="outline" size="sm" onClick={onExportCsv} className="whitespace-nowrap">
              <Download className="size-3.5" aria-hidden="true" />
              Export CSV
            </Button>
          ) : null}
          {onExportHtml && version ? (
            <Button variant="outline" size="sm" onClick={onExportHtml} className="whitespace-nowrap">
              <FileCode2 className="size-3.5" aria-hidden="true" />
              Download HTML
            </Button>
          ) : null}
          <Button size="sm" onClick={() => window.print()} className="whitespace-nowrap">
            <Printer className="size-3.5" aria-hidden="true" />
            Print schedule
          </Button>
        </div>
      </section>

      {substitutions.length > 0 ? (
        <section className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center gap-2">
            <Clock3 className="size-4 text-forest" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-foreground">Assigned Cover Duties</h3>
          </div>
          <div className="mt-3 divide-y divide-border/70">
            {substitutions.map((sub) => (
              <div
                key={sub.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div>
                  <p className="font-medium text-foreground">
                    {sub.subjectName} · {sub.streamLabel}
                  </p>
                  <p className="text-muted-foreground tabular-nums">
                    {sub.date} · {sub.periodName} ({formatTimeRange(sub.startTime, sub.endTime)})
                    {sub.roomName ? ` · ${sub.roomName}` : ''}
                  </p>
                </div>
                <span className="font-medium text-forest">{sub.reason || 'Assigned Cover'}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="rounded-2xl border border-border bg-surface p-5">
        {!version && entries.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{emptyMessage}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-soft/60 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="w-36 px-3 py-2.5">Period</th>
                  {days.map((day) => (
                    <th key={day} className="px-3 py-2.5">
                      {WEEKDAY_LABELS[day] || day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {basePeriods.map((period) => {
                  if (period.type !== 'LESSON') {
                    return (
                      <tr key={period.id} className="bg-soft/40">
                        <td
                          colSpan={days.length + 1}
                          className="px-3 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground tabular-nums"
                        >
                          {period.name} · {formatTimeRange(period.startTime, period.endTime)}
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={period.id} className="align-top">
                      <th className="bg-soft/30 px-3 py-3 font-medium text-foreground">
                        <div className="text-xs font-semibold">{period.name}</div>
                        <div className="mt-0.5 text-[11px] font-normal text-muted-foreground tabular-nums">
                          {formatTimeRange(period.startTime, period.endTime)}
                        </div>
                      </th>
                      {days.map((day) => {
                        const cellEntries = entryMap.get(`${day}:${period.id}`) ?? [];
                        return (
                          <td
                            key={`${day}:${period.id}`}
                            className="border-l border-border/60 px-2.5 py-2.5"
                          >
                            {cellEntries.length === 0 ? (
                              <span className="text-muted-foreground/50">—</span>
                            ) : (
                              <div className="space-y-1.5">
                                {cellEntries.map((item) => (
                                  <div
                                    key={item.id}
                                    className="rounded-lg border border-border bg-soft/30 p-2"
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="font-semibold text-foreground">
                                        {item.subjectName}
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                                        {item.isDouble ? (
                                          <span title="Double lesson">
                                            <Layers className="size-3 text-forest" />
                                          </span>
                                        ) : null}
                                        {item.lockedByAdmin ? (
                                          <span title="Locked">
                                            <Lock className="size-3 text-muted-foreground" />
                                          </span>
                                        ) : null}
                                      </span>
                                    </div>
                                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                                      {item.streamLabel} · {item.teacherName}
                                      {item.roomName ? ` · ${item.roomName}` : ''}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
