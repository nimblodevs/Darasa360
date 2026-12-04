import { ArrowLeft, CalendarPlus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  type CalendarSectionTab,
  SchoolCalendarSection,
  getTodayIsoDate,
} from '@/components/calendar/SchoolCalendarSection';
import { LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import * as api from '@/lib/api';
import { fetchAcademicTerms, fetchAcademicYears } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { AcademicTerm, AcademicYear, SchoolCalendarEvent } from '@/types/types';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function SchoolEventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { tenant, currentBranchId, isAdmin, isPlatformAdmin, canAction } = useWorkspace();

  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<SchoolCalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const initialDateParam = searchParams.get('date');
  const initialDate =
    initialDateParam && /^\d{4}-\d{2}-\d{2}$/.test(initialDateParam)
      ? initialDateParam
      : todayIso;

  const [monthKey, setMonthKey] = useState<string>(() => initialDate.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState<string>(initialDate);

  const [createModalTrigger, setCreateModalTrigger] = useState(0);

  const tabParam = searchParams.get('tab');
  const activeTab: CalendarSectionTab = tabParam === 'events' ? 'events' : 'schedule';

  const setActiveTab = (next: CalendarSectionTab) => {
    const nextParams = new URLSearchParams(searchParams);
    if (next === 'schedule') {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', next);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const canManageCalendar =
    isAdmin || isPlatformAdmin || (typeof canAction === 'function' ? canAction('calendar', 'add') : true);

  const tenantId = tenant?.id;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const fetchEvents =
        typeof api.fetchSchoolCalendarEvents === 'function'
          ? api.fetchSchoolCalendarEvents(tenantId)
          : Promise.resolve([]);
      const [nextYears, nextTerms, nextEvents] = await Promise.all([
        fetchAcademicYears(),
        fetchAcademicTerms(),
        fetchEvents,
      ]);
      setYears(nextYears);
      setTerms(nextTerms);
      setCalendarEvents(nextEvents);
    } catch (error) {
      setLoadError(errorMessage(error, 'Unable to load the monthly schedule and school events.'));
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (loading || tabParam !== 'create' || !canManageCalendar) return;
    setCreateModalTrigger((n) => n + 1);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('tab');
    setSearchParams(nextParams, { replace: true });
  }, [loading, tabParam, canManageCalendar, searchParams, setSearchParams]);

  const currentTerm = useMemo(() => terms.find((term) => term.is_current) ?? null, [terms]);

  const monthEventCount = useMemo(() => {
    const prefix = `${monthKey}-`;
    return calendarEvents.filter(
      (ev) =>
        ev.start_date.startsWith(prefix) ||
        (ev.end_date && ev.end_date.startsWith(prefix)) ||
        (ev.start_date <= `${monthKey}-01` && ev.end_date >= `${monthKey}-28`)
    ).length;
  }, [calendarEvents, monthKey]);

  const examCount = useMemo(
    () => calendarEvents.filter((ev) => ev.event_type === 'EXAM').length,
    [calendarEvents]
  );

  const holidayAndBreakCount = useMemo(
    () =>
      calendarEvents.filter(
        (ev) => ev.event_type === 'HOLIDAY' || ev.event_type === 'MID_TERM_BREAK'
      ).length,
    [calendarEvents]
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Academic calendar"
          title="Schedule & events"
          description="Loading the monthly school schedule and upcoming events."
        />
        <LoadingBlock label="Loading monthly schedule & events" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Academic calendar"
        title="Schedule & events"
        description="Track monthly events, gazetted holidays, mid-term breaks, and examination periods across the school calendar."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/calendar">
                <ArrowLeft className="h-4 w-4" />
                Academic calendar
              </Link>
            </Button>
            {canManageCalendar ? (
              <Button size="sm" onClick={() => setCreateModalTrigger((n) => n + 1)}>
                <CalendarPlus className="h-4 w-4" />
                Create event
              </Button>
            ) : null}
          </div>
        }
      />

      {loadError ? (
        <div className="flex flex-col gap-3 rounded-sm border border-destructive/30 bg-destructive/10 px-4 py-3 md:flex-row md:items-center md:justify-between">
          <p className="text-sm text-destructive">{loadError}</p>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Card className="paper-surface">
          <CardContent className="flex flex-col gap-2 p-5">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Total events</p>
            <p className="text-2xl font-semibold leading-none text-foreground tabular-nums">
              {calendarEvents.length}
            </p>
            <p className="text-xs text-muted-foreground">
              <span className="tabular-nums">{monthEventCount}</span> scheduled in selected month
            </p>
          </CardContent>
        </Card>
        <Card className="paper-surface">
          <CardContent className="flex flex-col gap-2 p-5">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Examinations</p>
            <p className="text-2xl font-semibold leading-none text-foreground tabular-nums">
              {examCount}
            </p>
            <p className="text-xs text-muted-foreground">Assessment and exam blocks</p>
          </CardContent>
        </Card>
        <Card className="paper-surface">
          <CardContent className="flex flex-col gap-2 p-5">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
              Holidays & breaks
            </p>
            <p className="text-2xl font-semibold leading-none text-foreground tabular-nums">
              {holidayAndBreakCount}
            </p>
            <p className="text-xs text-muted-foreground">Gazetted holidays and mid-term breaks</p>
          </CardContent>
        </Card>
        <Card className="paper-surface">
          <CardContent className="flex flex-col gap-2 p-5">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Active term</p>
            <p className="text-2xl font-semibold leading-none text-foreground">
              {currentTerm ? currentTerm.name : 'Unassigned'}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {currentTerm
                ? `${formatDate(currentTerm.start_date)} — ${formatDate(currentTerm.end_date)}`
                : 'Set a current term in Academic calendar'}
            </p>
          </CardContent>
        </Card>
      </div>

      <SchoolCalendarSection
        events={calendarEvents}
        terms={terms}
        years={years}
        canManage={canManageCalendar}
        monthKey={monthKey}
        onMonthChange={setMonthKey}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        createModalTrigger={createModalTrigger}
        onCreateEvent={async (payload) => {
          if (typeof api.createSchoolCalendarEvent !== 'function') return;
          const created = await api.createSchoolCalendarEvent({
            ...payload,
            tenant_id: tenant?.id,
            branch_id: currentBranchId || null,
          });
          setCalendarEvents((prev) => [...prev, created]);
          if (typeof api.logAudit === 'function') {
            await api.logAudit({
              action: 'CREATE',
              entity_type: 'SchoolCalendarEvent',
              entity_id: created.id,
              new_values: {
                title: created.title,
                event_type: created.event_type,
                start_date: created.start_date,
                end_date: created.end_date,
              },
            });
          }
        }}
        onUpdateEvent={async (id, patch) => {
          if (typeof api.updateSchoolCalendarEvent !== 'function') return;
          const previous = calendarEvents.find((item) => item.id === id) ?? null;
          const updated = await api.updateSchoolCalendarEvent(id, patch);
          setCalendarEvents((prev) => prev.map((item) => (item.id === id ? updated : item)));
          if (typeof api.logAudit === 'function') {
            await api.logAudit({
              action: 'UPDATE',
              entity_type: 'SchoolCalendarEvent',
              entity_id: id,
              old_values: previous
                ? {
                    title: previous.title,
                    event_type: previous.event_type,
                    start_date: previous.start_date,
                    end_date: previous.end_date,
                  }
                : undefined,
              new_values: {
                title: updated.title,
                event_type: updated.event_type,
                start_date: updated.start_date,
                end_date: updated.end_date,
              },
            });
          }
        }}
        onDeleteEvent={async (id) => {
          if (typeof api.deleteSchoolCalendarEvent !== 'function') return;
          const previous = calendarEvents.find((item) => item.id === id) ?? null;
          await api.deleteSchoolCalendarEvent(id);
          setCalendarEvents((prev) => prev.filter((item) => item.id !== id));
          if (typeof api.logAudit === 'function') {
            await api.logAudit({
              action: 'DELETE',
              entity_type: 'SchoolCalendarEvent',
              entity_id: id,
              old_values: previous
                ? {
                    title: previous.title,
                    event_type: previous.event_type,
                    start_date: previous.start_date,
                  }
                : { id },
            });
          }
        }}
      />
    </div>
  );
}
