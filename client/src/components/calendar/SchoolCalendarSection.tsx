import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Expand,
  ListFilter,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { FormEvent } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  DayScheduleModal,
  type EventFormValues,
  SchoolEventDetailModal,
  SchoolEventFormModal,
} from '@/components/calendar/CalendarModals';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  AcademicTerm,
  AcademicYear,
  SchoolCalendarEvent,
  SchoolCalendarEventType,
} from '@/types/types';

export type CalendarSectionTab = 'schedule' | 'events';

interface SchoolCalendarSectionProps {
  events: SchoolCalendarEvent[];
  terms: AcademicTerm[];
  years: AcademicYear[];
  canManage: boolean;
  monthKey: string;
  onMonthChange: (monthKey: string) => void;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  activeTab?: CalendarSectionTab;
  onTabChange?: (tab: CalendarSectionTab) => void;
  createModalTrigger?: number;
  onCreateEvent: (payload: Partial<SchoolCalendarEvent>) => Promise<void>;
  onUpdateEvent: (id: string, patch: Partial<SchoolCalendarEvent>) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const EVENT_TYPE_META: Record<
  SchoolCalendarEventType,
  {
    label: string;
    shortLabel: string;
    dotClass: string;
    chipClass: string;
    badgeClass: string;
    guidance: string;
  }
> = {
  EVENT: {
    label: 'School event',
    shortLabel: 'Event',
    dotClass: 'bg-forest',
    chipClass: 'bg-mint-soft/70 text-deep border border-line',
    badgeClass: 'bg-mint-soft/70 text-deep border border-line',
    guidance: 'Assemblies, sports days, parent conferences, prize giving, and school trips.',
  },
  HOLIDAY: {
    label: 'Gazetted holiday',
    shortLabel: 'Holiday',
    dotClass: 'bg-warning',
    chipClass: 'bg-warning-soft text-warning border border-warning/25',
    badgeClass: 'bg-warning-soft text-warning border border-warning/25',
    guidance: 'Public or religious non-teaching days when classes are suspended.',
  },
  MID_TERM_BREAK: {
    label: 'Mid-term break',
    shortLabel: 'Mid-term',
    dotClass: 'bg-info',
    chipClass: 'bg-info-soft text-info border border-info/25',
    badgeClass: 'bg-info-soft text-info border border-info/25',
    guidance: 'Scheduled mid-term recess windows between teaching blocks.',
  },
  EXAM: {
    label: 'Examination',
    shortLabel: 'Exam',
    dotClass: 'bg-error',
    chipClass: 'bg-error-soft text-error border border-error-border',
    badgeClass: 'bg-error-soft text-error border border-error-border',
    guidance: 'CATs, mid-term assessments, mock examinations, and end-of-term sittings.',
  },
};

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = (Number(mStr) || 1) - 1;
  const date = new Date(y, m + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthTitle(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = (Number(mStr) || 1) - 1;
  return new Date(y, m, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

function formatShortTermDate(iso: string): string {
  const [yStr, mStr, dStr] = iso.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1, Number(dStr));
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getInclusiveDayCount(startDate: string, endDate: string): number | null {
  if (!startDate) return null;
  const effectiveEnd = endDate || startDate;
  const start = new Date(`${startDate}T00:00:00Z`).getTime();
  const end = new Date(`${effectiveEnd}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return Math.round((end - start) / 86_400_000) + 1;
}

interface CalendarDayCell {
  iso: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

function buildMonthGrid(monthKey: string): CalendarDayCell[] {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const monthIndex = (Number(mStr) || 1) - 1;

  const firstOfMonth = new Date(year, monthIndex, 1);
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(year, monthIndex, 1 - startOffset);

  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    cells.push({
      iso: toIsoDate(d.getFullYear(), d.getMonth(), d.getDate()),
      dayNumber: d.getDate(),
      inCurrentMonth: d.getMonth() === monthIndex,
    });
  }
  return cells;
}

const EMPTY_FORM: EventFormValues = {
  title: '',
  event_type: 'EVENT',
  start_date: '',
  end_date: '',
  academic_year_id: '',
  academic_term_id: '',
  location: '',
  description: '',
  is_all_day: true,
};

export function SchoolCalendarSection({
  events,
  terms,
  years,
  canManage,
  monthKey,
  onMonthChange,
  selectedDate,
  onSelectDate,
  activeTab: controlledTab,
  onTabChange,
  createModalTrigger = 0,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
}: SchoolCalendarSectionProps) {
  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const [internalTab, setInternalTab] = useState<CalendarSectionTab>('schedule');
  const activeTab = controlledTab ?? internalTab;

  const setActiveTab = (next: CalendarSectionTab) => {
    if (onTabChange) {
      onTabChange(next);
    } else {
      setInternalTab(next);
    }
  };

  const [typeFilter, setTypeFilter] = useState<'ALL' | SchoolCalendarEventType>('ALL');
  const [listSearch, setListSearch] = useState('');
  const [listTermFilter, setListTermFilter] = useState<string>('ALL');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<SchoolCalendarEvent | null>(null);
  const [inspectedEvent, setInspectedEvent] = useState<SchoolCalendarEvent | null>(null);
  const [dayModalDate, setDayModalDate] = useState<string | null>(null);
  const [form, setForm] = useState<EventFormValues>(() => {
    const matchingTerm = terms.find((t) => t.start_date <= selectedDate && t.end_date >= selectedDate);
    const defaultYearId =
      matchingTerm?.academic_year_id ?? years.find((y) => y.is_current)?.id ?? years[0]?.id ?? '';
    return {
      ...EMPTY_FORM,
      start_date: selectedDate || todayIso,
      end_date: selectedDate || todayIso,
      academic_year_id: defaultYearId,
      academic_term_id: matchingTerm?.id ?? '',
    };
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SchoolCalendarEvent | null>(null);
  const [deleting, setDeleting] = useState(false);

  const cells = useMemo(() => buildMonthGrid(monthKey), [monthKey]);

  const termById = useMemo(() => {
    const map = new Map<string, AcademicTerm>();
    terms.forEach((t) => map.set(t.id, t));
    return map;
  }, [terms]);

  const yearById = useMemo(() => {
    const map = new Map<string, AcademicYear>();
    years.forEach((y) => map.set(y.id, y));
    return map;
  }, [years]);

  const filteredEvents = useMemo(() => {
    if (typeFilter === 'ALL') return events;
    return events.filter((event) => event.event_type === typeFilter);
  }, [events, typeFilter]);

  const registerEvents = useMemo(() => {
    const query = listSearch.trim().toLowerCase();
    return [...filteredEvents]
      .filter((ev) => {
        if (listTermFilter !== 'ALL') {
          if (listTermFilter === 'UNASSIGNED') {
            if (ev.academic_term_id) return false;
          } else if (ev.academic_term_id !== listTermFilter) {
            return false;
          }
        }
        if (!query) return true;
        const termName = ev.academic_term_id ? termById.get(ev.academic_term_id)?.name ?? '' : '';
        return (
          ev.title.toLowerCase().includes(query) ||
          (ev.location ?? '').toLowerCase().includes(query) ||
          (ev.description ?? '').toLowerCase().includes(query) ||
          termName.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => a.start_date.localeCompare(b.start_date));
  }, [filteredEvents, listSearch, listTermFilter, termById]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, SchoolCalendarEvent[]>();
    for (const cell of cells) {
      const matches = filteredEvents.filter(
        (ev) => ev.start_date <= cell.iso && (ev.end_date || ev.start_date) >= cell.iso
      );
      if (matches.length > 0) map.set(cell.iso, matches);
    }
    return map;
  }, [cells, filteredEvents]);

  const termMarkersByDate = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const term of terms) {
      if (term.start_date) {
        const list = map.get(term.start_date) ?? [];
        list.push(`${term.name} starts`);
        map.set(term.start_date, list);
      }
      if (term.end_date) {
        const list = map.get(term.end_date) ?? [];
        list.push(`${term.name} ends`);
        map.set(term.end_date, list);
      }
    }
    return map;
  }, [terms]);

  const selectedDayEvents = useMemo(
    () =>
      filteredEvents.filter(
        (ev) => ev.start_date <= selectedDate && (ev.end_date || ev.start_date) >= selectedDate
      ),
    [filteredEvents, selectedDate]
  );

  const selectedDayTerm = useMemo(
    () => terms.find((t) => t.start_date <= selectedDate && t.end_date >= selectedDate) ?? null,
    [terms, selectedDate]
  );

  const selectedDayTermMarkers = useMemo(
    () => termMarkersByDate.get(selectedDate) ?? [],
    [selectedDate, termMarkersByDate]
  );

  const termShortcuts = useMemo(() => {
    const currentYear = years.find((y) => y.is_current) ?? years[0];
    const pool = currentYear
      ? terms.filter((t) => t.academic_year_id === currentYear.id)
      : terms;
    return [...pool]
      .sort((a, b) => a.start_date.localeCompare(b.start_date))
      .slice(0, 4);
  }, [terms, years]);

  const monthAllTypeEvents = useMemo(() => {
    const monthPrefix = `${monthKey}-`;
    return [...events]
      .filter(
        (ev) =>
          ev.start_date.startsWith(monthPrefix) ||
          (ev.end_date && ev.end_date.startsWith(monthPrefix)) ||
          (ev.start_date <= `${monthKey}-01` && ev.end_date >= `${monthKey}-28`)
      )
      .sort((a, b) => a.start_date.localeCompare(b.start_date));
  }, [events, monthKey]);

  const monthTypeCounts = useMemo(() => {
    const counts: Record<'ALL' | SchoolCalendarEventType, number> = {
      ALL: monthAllTypeEvents.length,
      EVENT: 0,
      HOLIDAY: 0,
      MID_TERM_BREAK: 0,
      EXAM: 0,
    };
    for (const ev of monthAllTypeEvents) {
      counts[ev.event_type] = (counts[ev.event_type] ?? 0) + 1;
    }
    return counts;
  }, [monthAllTypeEvents]);

  const monthEvents = useMemo(() => {
    if (typeFilter === 'ALL') return monthAllTypeEvents;
    return monthAllTypeEvents.filter((ev) => ev.event_type === typeFilter);
  }, [monthAllTypeEvents, typeFilter]);

  const openCreateModal = (dateIso?: string) => {
    const targetDate = dateIso || selectedDate || todayIso;
    const matchingTerm = terms.find((t) => t.start_date <= targetDate && t.end_date >= targetDate);
    const defaultYearId =
      matchingTerm?.academic_year_id ?? years.find((y) => y.is_current)?.id ?? years[0]?.id ?? '';
    setEditingEvent(null);
    setForm({
      ...EMPTY_FORM,
      start_date: targetDate,
      end_date: targetDate,
      academic_year_id: defaultYearId,
      academic_term_id: matchingTerm?.id ?? '',
    });
    setFormModalOpen(true);
  };

  const openEditModal = (ev: SchoolCalendarEvent) => {
    setEditingEvent(ev);
    setForm({
      title: ev.title,
      event_type: ev.event_type,
      start_date: ev.start_date,
      end_date: ev.end_date || ev.start_date,
      academic_year_id: ev.academic_year_id ?? '',
      academic_term_id: ev.academic_term_id ?? '',
      location: ev.location ?? '',
      description: ev.description ?? '',
      is_all_day: ev.is_all_day,
    });
    setFormModalOpen(true);
  };

  useEffect(() => {
    if (createModalTrigger <= 0 || !canManage) return;
    openCreateModal(selectedDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createModalTrigger]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const title = form.title.trim();
    if (!title) {
      toast.error('Enter an event title.');
      return;
    }
    if (!form.start_date) {
      toast.error('Select a start date.');
      return;
    }
    const endDate = form.end_date || form.start_date;
    if (endDate < form.start_date) {
      toast.error('End date must fall on or after start date.');
      return;
    }

    setSaving(true);
    try {
      const payload: Partial<SchoolCalendarEvent> = {
        title,
        event_type: form.event_type,
        start_date: form.start_date,
        end_date: endDate,
        academic_year_id: form.academic_year_id || null,
        academic_term_id: form.academic_term_id || null,
        location: form.location.trim() || null,
        description: form.description.trim() || null,
        is_all_day: form.is_all_day,
      };
      if (editingEvent) {
        await onUpdateEvent(editingEvent.id, payload);
        toast.success('Calendar event updated.');
      } else {
        await onCreateEvent(payload);
        toast.success('Calendar event added.');
      }
      setEditingEvent(null);
      setForm({
        ...EMPTY_FORM,
        start_date: form.start_date,
        end_date: form.start_date,
      });
      onMonthChange(form.start_date.slice(0, 7));
      onSelectDate(form.start_date);
      setFormModalOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to save calendar event.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteEvent(deleteTarget.id);
      toast.success('Event removed from calendar.');
      if (inspectedEvent?.id === deleteTarget.id) {
        setInspectedEvent(null);
      }
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to delete calendar event.');
    } finally {
      setDeleting(false);
    }
  };

  const dayModalEvents = useMemo(() => {
    if (!dayModalDate) return [];
    return filteredEvents.filter(
      (ev) => ev.start_date <= dayModalDate && (ev.end_date || ev.start_date) >= dayModalDate
    );
  }, [dayModalDate, filteredEvents]);

  const dayModalTerm = useMemo(() => {
    if (!dayModalDate) return null;
    return terms.find((t) => t.start_date <= dayModalDate && t.end_date >= dayModalDate) ?? null;
  }, [dayModalDate, terms]);

  const dayModalTermMarkers = useMemo(() => {
    if (!dayModalDate) return [];
    return termMarkersByDate.get(dayModalDate) ?? [];
  }, [dayModalDate, termMarkersByDate]);

  return (
    <Card className="paper-surface">
      <CardHeader className="space-y-4 border-b border-border/60 pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Schedule and events workspace views"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-soft/60 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'schedule'}
              onClick={() => setActiveTab('schedule')}
              className={cn(
                'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                activeTab === 'schedule'
                  ? 'bg-forest text-on-forest'
                  : 'text-muted-foreground hover:bg-surface hover:text-foreground'
              )}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Monthly schedule
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'events'}
              onClick={() => setActiveTab('events')}
              className={cn(
                'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                activeTab === 'events'
                  ? 'bg-forest text-on-forest'
                  : 'text-muted-foreground hover:bg-surface hover:text-foreground'
              )}
            >
              <ListFilter className="h-3.5 w-3.5" />
              All events ({events.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'schedule' &&
              termShortcuts.map((term) => (
                <button
                  key={term.id}
                  type="button"
                  onClick={() => {
                    onMonthChange(term.start_date.slice(0, 7));
                    onSelectDate(term.start_date);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-soft/60 px-2.5 text-xs font-medium text-deep transition-colors hover:bg-soft"
                >
                  <span>{term.name}</span>
                  <span className="text-muted-foreground tabular-nums">
                    · {formatShortTermDate(term.start_date)}
                  </span>
                </button>
              ))}
            {canManage ? (
              <Button
                size="sm"
                onClick={() => openCreateModal(selectedDate)}
                className="whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Add event
              </Button>
            ) : null}
          </div>
        </div>

        {activeTab === 'schedule' ? (
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8"
                aria-label="Previous month"
                onClick={() => onMonthChange(shiftMonthKey(monthKey, -1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <h3 className="min-w-[152px] text-center text-sm font-semibold tracking-tight text-foreground sm:text-base">
                {formatMonthTitle(monthKey)}
              </h3>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8"
                aria-label="Next month"
                onClick={() => onMonthChange(shiftMonthKey(monthKey, 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 whitespace-nowrap px-2.5 text-xs"
                onClick={() => {
                  onMonthChange(todayIso.slice(0, 7));
                  onSelectDate(todayIso);
                }}
              >
                Today
              </Button>
            </div>

            <div
              role="tablist"
              aria-label="Filter calendar events by type"
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-soft/50 p-1"
            >
              {(
                [
                  { key: 'ALL', label: 'All', dotClass: null },
                  { key: 'EVENT', label: 'Events', dotClass: EVENT_TYPE_META.EVENT.dotClass },
                  { key: 'HOLIDAY', label: 'Holidays', dotClass: EVENT_TYPE_META.HOLIDAY.dotClass },
                  {
                    key: 'MID_TERM_BREAK',
                    label: 'Mid-term',
                    dotClass: EVENT_TYPE_META.MID_TERM_BREAK.dotClass,
                  },
                  { key: 'EXAM', label: 'Exams', dotClass: EVENT_TYPE_META.EXAM.dotClass },
                ] as const
              ).map((item) => {
                const active = typeFilter === item.key;
                const count = monthTypeCounts[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTypeFilter(item.key)}
                    className={cn(
                      'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'bg-surface text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {item.dotClass ? (
                      <span className={cn('h-1.5 w-1.5 rounded-full', item.dotClass)} />
                    ) : null}
                    <span>{item.label}</span>
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label="Search events"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="Search events, venues, notes..."
                  className="h-8 w-[240px] pl-8 text-xs"
                />
              </div>
              <Select value={listTermFilter} onValueChange={setListTermFilter}>
                <SelectTrigger className="h-8 w-[180px] px-3 text-xs">
                  <SelectValue placeholder="All terms" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All terms</SelectItem>
                  <SelectItem value="UNASSIGNED">No term linked</SelectItem>
                  {terms.map((term) => (
                    <SelectItem key={term.id} value={term.id}>
                      {term.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div
              role="tablist"
              aria-label="Filter events list by type"
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-soft/50 p-1"
            >
              {(
                [
                  { key: 'ALL', label: 'All' },
                  { key: 'EVENT', label: 'Events' },
                  { key: 'HOLIDAY', label: 'Holidays' },
                  { key: 'MID_TERM_BREAK', label: 'Mid-term' },
                  { key: 'EXAM', label: 'Exams' },
                ] as const
              ).map((item) => {
                const active = typeFilter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTypeFilter(item.key)}
                    className={cn(
                      'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'bg-surface text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </CardHeader>

      {activeTab === 'schedule' ? (
        <CardContent className="grid grid-cols-1 p-0 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_390px]">
          {/* ------------------------------ monthly grid ------------------------------ */}
          <div className="p-3.5 sm:p-5">
            <div className="overflow-hidden rounded-xl border border-border bg-border">
              <div className="grid grid-cols-7 gap-px border-b border-border bg-border text-center text-[11px] font-medium text-muted-foreground">
                {WEEKDAY_LABELS.map((day, idx) => (
                  <div
                    key={day}
                    className={cn(
                      'py-2 tracking-wide',
                      idx >= 5 ? 'bg-muted/60' : 'bg-muted/35'
                    )}
                  >
                    {day}
                  </div>
                ))}
              </div>

              <div
                role="grid"
                aria-label={formatMonthTitle(monthKey)}
                className="grid grid-cols-7 gap-px bg-border"
              >
                {cells.map((cell, cellIdx) => {
                  const dayEvents = eventsByDate.get(cell.iso) ?? [];
                  const termMarkers = termMarkersByDate.get(cell.iso) ?? [];
                  const isSelected = cell.iso === selectedDate;
                  const isToday = cell.iso === todayIso;
                  const isWeekend = cellIdx % 7 >= 5;
                  const maxVisibleEvents = termMarkers.length > 0 ? 1 : 2;
                  const visibleEvents = dayEvents.slice(0, maxVisibleEvents);
                  const hiddenCount = dayEvents.length - visibleEvents.length;

                  return (
                    <div
                      key={cell.iso}
                      role="gridcell"
                      aria-selected={isSelected}
                      onClick={() => onSelectDate(cell.iso)}
                      className={cn(
                        'group relative flex min-h-[100px] cursor-pointer flex-col justify-between p-1.5 text-left transition-colors sm:min-h-[112px] sm:p-2',
                        cell.inCurrentMonth
                          ? isWeekend
                            ? 'bg-muted/20 hover:bg-mint-soft/15'
                            : 'bg-surface hover:bg-mint-soft/15'
                          : 'bg-muted/35 text-muted-foreground/60 hover:bg-muted/45',
                        isSelected && 'z-10 bg-mint-soft/20 ring-2 ring-inset ring-forest'
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectDate(cell.iso);
                          }}
                          aria-label={`${formatDate(cell.iso)}${dayEvents.length ? `, ${dayEvents.length} events` : ''}`}
                          aria-pressed={isSelected}
                          className={cn(
                            'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest',
                            isToday
                              ? 'bg-forest text-on-forest'
                              : isSelected
                                ? 'bg-forest/15 text-forest'
                                : cell.inCurrentMonth
                                  ? 'text-foreground hover:bg-soft'
                                  : 'text-muted-foreground/75 hover:bg-soft'
                          )}
                        >
                          {cell.dayNumber}
                        </button>

                        <div className="flex items-center gap-1">
                          {dayEvents.length > 0 ? (
                            <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
                              {dayEvents.length}
                            </span>
                          ) : null}
                          {canManage ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectDate(cell.iso);
                                openCreateModal(cell.iso);
                              }}
                              aria-label={`Add event on ${formatDate(cell.iso)}`}
                              title={`Add event on ${formatDate(cell.iso)}`}
                              className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-soft hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-forest group-hover:opacity-100"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-1.5 space-y-1">
                        {termMarkers.slice(0, 1).map((marker) => (
                          <div
                            key={marker}
                            title={marker}
                            className="flex items-center gap-1 truncate rounded bg-soft/90 px-1.5 py-0.5 text-[10px] font-medium text-deep"
                          >
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-forest" />
                            <span className="truncate">{marker}</span>
                          </div>
                        ))}
                        {visibleEvents.map((ev) => {
                          const meta = EVENT_TYPE_META[ev.event_type] ?? EVENT_TYPE_META.EVENT;
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              title={ev.location ? `${ev.title} (${ev.location})` : ev.title}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectDate(cell.iso);
                                setInspectedEvent(ev);
                              }}
                              className={cn(
                                'flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-[11px] font-medium leading-tight transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-forest',
                                meta.chipClass
                              )}
                            >
                              <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', meta.dotClass)} />
                              <span className="truncate">{ev.title}</span>
                            </button>
                          );
                        })}
                        {hiddenCount > 0 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectDate(cell.iso);
                              setDayModalDate(cell.iso);
                            }}
                            className="px-1 text-left text-[11px] font-semibold tabular-nums text-forest hover:underline focus-visible:outline-none"
                          >
                            +{hiddenCount} more
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ----------------------------- day agenda panel ----------------------------- */}
          <aside className="flex flex-col border-t border-border/80 bg-soft/20 lg:border-l lg:border-t-0">
            <div className="border-b border-border/70 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <span>Selected date</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {selectedDayEvents.length === 0
                        ? 'Free'
                        : `${selectedDayEvents.length} ${selectedDayEvents.length === 1 ? 'item' : 'items'}`}
                    </span>
                  </div>
                  <h4 className="mt-1 text-base font-semibold tracking-tight tabular-nums text-foreground">
                    {formatDate(selectedDate)}
                  </h4>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {selectedDayTerm
                      ? `Within ${selectedDayTerm.name}`
                      : 'Outside active teaching term'}
                    {selectedDayTermMarkers.length > 0
                      ? ` · ${selectedDayTermMarkers.join(' · ')}`
                      : ''}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {selectedDayEvents.length > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      aria-label="Expand day schedule"
                      title="Expand day schedule"
                      onClick={() => setDayModalDate(selectedDate)}
                    >
                      <Expand className="h-3.5 w-3.5" />
                    </Button>
                  ) : null}
                  {canManage ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 shrink-0 whitespace-nowrap px-2.5 text-xs"
                      onClick={() => openCreateModal(selectedDate)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="mt-3.5">
                {selectedDayEvents.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border/80 bg-surface/70 px-4 py-5 text-center">
                    <CalendarDays className="mx-auto h-5 w-5 text-muted-foreground/70" />
                    <p className="mt-2 text-xs font-medium text-foreground">No events scheduled</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Select another day or schedule a school event, holiday, or exam.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-border/70 overflow-hidden rounded-lg border border-border/80 bg-surface">
                    {selectedDayEvents.map((ev) => {
                      const meta = EVENT_TYPE_META[ev.event_type] ?? EVENT_TYPE_META.EVENT;
                      const dayCount = getInclusiveDayCount(ev.start_date, ev.end_date);
                      return (
                        <div key={ev.id} className="space-y-1.5 p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                                <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
                                <span>{meta.shortLabel}</span>
                                {dayCount && dayCount > 1 ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="tabular-nums">{dayCount} days</span>
                                  </>
                                ) : null}
                              </div>
                              <button
                                type="button"
                                onClick={() => setInspectedEvent(ev)}
                                className="mt-0.5 block w-full text-left text-sm font-semibold leading-snug text-foreground transition-colors hover:text-forest"
                              >
                                {ev.title}
                              </button>
                            </div>
                            {canManage ? (
                              <div className="flex shrink-0 items-center gap-0.5">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                  aria-label={`Edit ${ev.title}`}
                                  onClick={() => openEditModal(ev)}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                  aria-label={`Delete ${ev.title}`}
                                  onClick={() => setDeleteTarget(ev)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Clock className="h-3 w-3 shrink-0" />
                              {ev.start_date === ev.end_date || !ev.end_date
                                ? formatDate(ev.start_date)
                                : `${formatDate(ev.start_date)} — ${formatDate(ev.end_date)}`}
                            </span>
                            {ev.location ? (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 shrink-0" />
                                {ev.location}
                              </span>
                            ) : null}
                          </div>
                          {ev.description ? (
                            <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                              {ev.description}
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-1 flex-col p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {formatMonthTitle(monthKey)} schedule
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium tabular-nums text-muted-foreground">
                    {monthEvents.length}
                  </span>
                  {events.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab('events')}
                      className="text-xs font-medium text-forest hover:underline"
                    >
                      View all
                    </button>
                  ) : null}
                </div>
              </div>

              {monthEvents.length === 0 ? (
                <p className="mt-3 text-xs text-muted-foreground">
                  No events recorded for this month.
                </p>
              ) : (
                <ul className="mt-2.5 max-h-[300px] divide-y divide-border/60 overflow-y-auto rounded-lg border border-border/80 bg-surface">
                  {monthEvents.map((ev) => {
                    const meta = EVENT_TYPE_META[ev.event_type] ?? EVENT_TYPE_META.EVENT;
                    const coversSelected =
                      ev.start_date <= selectedDate && (ev.end_date || ev.start_date) >= selectedDate;
                    return (
                      <li key={ev.id}>
                        <button
                          type="button"
                          onClick={() => onSelectDate(ev.start_date)}
                          className={cn(
                            'flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors',
                            coversSelected
                              ? 'bg-mint-soft/30 text-foreground'
                              : 'hover:bg-soft/60'
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span className={cn('h-2 w-2 shrink-0 rounded-full', meta.dotClass)} />
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-medium text-foreground">
                                {ev.title}
                              </span>
                              <span className="block truncate text-[11px] text-muted-foreground">
                                {meta.shortLabel}
                                {ev.location ? ` · ${ev.location}` : ''}
                              </span>
                            </span>
                          </span>
                          <span className="shrink-0 text-[11px] font-medium tabular-nums text-muted-foreground">
                            {formatShortTermDate(ev.start_date)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        </CardContent>
      ) : (
        <CardContent className="p-0">
          {registerEvents.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title={events.length === 0 ? 'No events scheduled yet' : 'No matching events'}
                description={
                  events.length === 0
                    ? 'Create your first school event, gazetted holiday, mid-term break, or examination schedule.'
                    : 'Clear your search query or adjust the term and type filters.'
                }
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    {(listSearch.trim() || listTermFilter !== 'ALL' || typeFilter !== 'ALL') ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setListSearch('');
                          setListTermFilter('ALL');
                          setTypeFilter('ALL');
                        }}
                      >
                        Reset filters
                      </Button>
                    ) : null}
                    {canManage ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => openCreateModal(selectedDate)}
                      >
                        <Plus className="h-4 w-4" />
                        Create event
                      </Button>
                    ) : null}
                  </div>
                }
              />
            </div>
          ) : (
            <div className="w-full max-w-full overflow-x-auto bg-card">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Event</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Category</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Dates</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Linked term</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Location</th>
                    <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {registerEvents.map((ev) => {
                    const meta = EVENT_TYPE_META[ev.event_type] ?? EVENT_TYPE_META.EVENT;
                    const linkedTerm = ev.academic_term_id ? termById.get(ev.academic_term_id) : null;
                    const dayCount = getInclusiveDayCount(ev.start_date, ev.end_date);
                    return (
                      <tr key={ev.id} className="border-b border-border/60 last:border-0">
                        <td className="px-5 py-3">
                          <button
                            type="button"
                            onClick={() => setInspectedEvent(ev)}
                            className="text-left font-medium text-foreground hover:text-forest"
                          >
                            {ev.title}
                          </button>
                          {ev.description ? (
                            <p className="mt-0.5 max-w-[340px] truncate text-xs text-muted-foreground">
                              {ev.description}
                            </p>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-medium',
                              meta.badgeClass
                            )}
                          >
                            <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
                            {meta.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-muted-foreground tabular-nums">
                          <span>
                            {ev.start_date === ev.end_date || !ev.end_date
                              ? formatDate(ev.start_date)
                              : `${formatDate(ev.start_date)} — ${formatDate(ev.end_date)}`}
                          </span>
                          {dayCount && dayCount > 1 ? (
                            <span className="ml-2 text-xs text-muted-foreground">
                              ({dayCount} days)
                            </span>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                          {linkedTerm ? linkedTerm.name : 'General'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                          {ev.location || '—'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3">
                          <div className="flex items-center justify-end gap-1">
                            {canManage ? (
                              <>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openEditModal(ev)}
                                >
                                  <Pencil className="h-4 w-4" />
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="text-destructive hover:text-destructive"
                                  aria-label={`Delete ${ev.title}`}
                                  onClick={() => setDeleteTarget(ev)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                  Delete
                                </Button>
                              </>
                            ) : (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setInspectedEvent(ev)}
                              >
                                View details
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      )}

      <SchoolEventFormModal
        open={formModalOpen}
        onOpenChange={(open) => {
          setFormModalOpen(open);
          if (!open) {
            setEditingEvent(null);
          }
        }}
        editingEvent={editingEvent}
        years={years}
        terms={terms}
        yearById={yearById}
        termById={termById}
        form={form}
        onChange={setForm}
        saving={saving}
        onSubmit={(e) => void handleSubmit(e)}
      />

      <SchoolEventDetailModal
        event={inspectedEvent}
        open={inspectedEvent !== null}
        onOpenChange={(open) => {
          if (!open) setInspectedEvent(null);
        }}
        year={
          inspectedEvent?.academic_year_id
            ? yearById.get(inspectedEvent.academic_year_id) ?? null
            : null
        }
        term={
          inspectedEvent?.academic_term_id
            ? termById.get(inspectedEvent.academic_term_id) ?? null
            : null
        }
        canManage={canManage}
        onJumpToDate={(isoDate) => {
          onMonthChange(isoDate.slice(0, 7));
          onSelectDate(isoDate);
          setActiveTab('schedule');
        }}
        onEdit={(ev) => openEditModal(ev)}
        onDelete={(ev) => setDeleteTarget(ev)}
      />

      <DayScheduleModal
        open={dayModalDate !== null}
        onOpenChange={(open) => {
          if (!open) setDayModalDate(null);
        }}
        dateIso={dayModalDate ?? selectedDate}
        events={dayModalEvents}
        termMarkers={dayModalTermMarkers}
        term={dayModalTerm}
        canManage={canManage}
        onInspectEvent={(ev) => setInspectedEvent(ev)}
        onAddEventForDate={(isoDate) => openCreateModal(isoDate)}
        onEditEvent={(ev) => openEditModal(ev)}
        onDeleteEvent={(ev) => setDeleteTarget(ev)}
      />

      {deleteTarget ? (
        <ConfirmationDialog
          title="Delete calendar event?"
          description={`"${deleteTarget.title}" will be removed from the school calendar.`}
          confirmLabel={deleting ? 'Deleting…' : 'Delete'}
          isPending={deleting}
          isDestructive
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setDeleteTarget(null)}
        />
      ) : null}
    </Card>
  );
}
