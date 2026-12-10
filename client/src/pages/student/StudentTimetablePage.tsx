import { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, List } from 'lucide-react';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { getParentChildTimetable } from '@/lib/timetableApi';
import type { ParentChildTimetableResponse, WeekdayKey } from '@/types/types';
import { StudentWorkspaceShell } from './StudentWorkspaceShell';

const WEEKDAYS: Array<{ key: WeekdayKey; label: string }> = [
  { key: 'MONDAY', label: 'Monday' },
  { key: 'TUESDAY', label: 'Tuesday' },
  { key: 'WEDNESDAY', label: 'Wednesday' },
  { key: 'THURSDAY', label: 'Thursday' },
  { key: 'FRIDAY', label: 'Friday' },
  { key: 'SATURDAY', label: 'Saturday' },
];

export default function StudentTimetablePage() {
  const { tenant, student } = useWorkspace();
  const [timetable, setTimetable] = useState<ParentChildTimetableResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [dayFilter, setDayFilter] = useState<string>('ALL');

  const schoolId = tenant?.id ?? student?.tenant_id ?? '';
  const studentId = student?.id ?? '';

  useEffect(() => {
    if (!schoolId || !studentId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    getParentChildTimetable(studentId, { schoolId })
      .then((res) => {
        if (!cancelled) setTimetable(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [schoolId, studentId]);

  const activeDays = useMemo(() => {
    const allowed = timetable?.settings.daysOfWeek ?? [
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
    ];
    return WEEKDAYS.filter((d) => allowed.includes(d.key));
  }, [timetable]);

  const sortedEntries = useMemo(() => {
    if (!timetable) return [];
    const dayOrder = new Map(WEEKDAYS.map((d, idx) => [d.key, idx]));
    return [...timetable.entries]
      .filter((e) => dayFilter === 'ALL' || e.dayOfWeek === dayFilter)
      .sort((a, b) => {
        const dayDiff = (dayOrder.get(a.dayOfWeek) ?? 0) - (dayOrder.get(b.dayOfWeek) ?? 0);
        if (dayDiff !== 0) return dayDiff;
        return a.startTime.localeCompare(b.startTime);
      });
  }, [timetable, dayFilter]);

  return (
    <StudentWorkspaceShell
      title="My Timetable"
      description={
        timetable?.stream
          ? `Published weekly lesson timetable for ${timetable.stream.label}${
              timetable.version?.name ? ` (${timetable.version.name})` : ''
            }.`
          : 'Your weekly class schedule across days and rooms.'
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by weekday"
            value={dayFilter}
            onChange={(e) => setDayFilter(e.target.value)}
            className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground"
          >
            <option value="ALL">All weekdays</option>
            {activeDays.map((day) => (
              <option key={day.key} value={day.key}>
                {day.label}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
            <Button
              type="button"
              variant={viewMode === 'list' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('list')}
              className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <List className="mr-1 h-3.5 w-3.5" />
              List
            </Button>
            <Button
              type="button"
              variant={viewMode === 'cards' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('cards')}
              className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="mr-1 h-3.5 w-3.5" />
              Cards
            </Button>
          </div>
        </div>
      }
    >
      {loading ? (
        <LoadingBlock label="Loading weekly timetable" />
      ) : sortedEntries.length === 0 ? (
        <EmptyState
          title="No published lessons found"
          description="Once the academic office publishes the timetable for your class stream, lessons will appear here."
        />
      ) : viewMode === 'list' ? (
        <section className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Day</th>
                  <th className="px-4 py-3">Period &amp; Time</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Teacher</th>
                  <th className="px-4 py-3">Room</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sortedEntries.map((entry) => {
                  const dayLabel =
                    WEEKDAYS.find((w) => w.key === entry.dayOfWeek)?.label ?? entry.dayOfWeek;
                  return (
                    <tr key={entry.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium text-foreground">{dayLabel}</td>
                      <td className="px-4 py-3 tabular-nums text-foreground">
                        {entry.periodName}
                        <span className="ml-2 text-xs text-muted-foreground">
                          {entry.startTime}–{entry.endTime}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">{entry.subjectName}</td>
                      <td className="px-4 py-3 text-muted-foreground">{entry.teacherName}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {entry.roomName ?? 'Classroom'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {activeDays
            .filter((day) => dayFilter === 'ALL' || day.key === dayFilter)
            .map((day) => {
              const dayLessons = sortedEntries.filter((e) => e.dayOfWeek === day.key);
              return (
                <Card key={day.key} className="rounded-xl border border-border bg-card">
                  <CardHeader className="border-b border-border/60 pb-3">
                    <CardTitle className="text-base">{day.label}</CardTitle>
                  </CardHeader>
                  <CardContent className="divide-y divide-border/60 pt-2">
                    {dayLessons.length === 0 ? (
                      <p className="py-4 text-xs text-muted-foreground">No scheduled lessons.</p>
                    ) : (
                      dayLessons.map((lesson) => (
                        <div key={lesson.id} className="flex items-start justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-foreground">
                              {lesson.subjectName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {lesson.teacherName} · {lesson.roomName ?? 'Classroom'}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                            {lesson.startTime}–{lesson.endTime}
                          </span>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              );
            })}
        </div>
      )}
    </StudentWorkspaceShell>
  );
}
