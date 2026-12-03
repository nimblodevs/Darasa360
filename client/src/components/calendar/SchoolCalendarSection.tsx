import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { FormEvent } from 'react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FloatingInput } from '@/components/ui/floating-input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { SectionHeading } from '@/components/common/PageHeader';
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/format';
import type {
  AcademicTerm,
  AcademicYear,
  SchoolCalendarEvent,
  SchoolCalendarEventType,
} from '@/types/types';

interface SchoolCalendarSectionProps {
  events: SchoolCalendarEvent[];
  terms: AcademicTerm[];
  years: AcademicYear[];
  canManage: boolean;
  monthKey: string;
  onMonthChange: (monthKey: string) => void;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  onCreateEvent: (payload: Partial<SchoolCalendarEvent>) => Promise<void>;
  onUpdateEvent: (id: string, patch: Partial<SchoolCalendarEvent>) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
}

interface EventFormState {
  title: string;
  event_type: SchoolCalendarEventType;
  start_date: string;
  end_date: string;
  academic_year_id: string;
  academic_term_id: string;
  location: string;
  description: string;
  is_all_day: boolean;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const EVENT_TYPE_META: Record<
  SchoolCalendarEventType,
  {
    label: string;
    shortLabel: string;
    dotClass: string;
    chipClass: string;
    badgeClass: string;
  }
> = {
  EVENT: {
    label: 'School event',
    shortLabel: 'Event',
    dotClass: 'bg-forest',
    chipClass: 'bg-mint-soft/70 text-deep border border-line',
    badgeClass: 'bg-mint-soft/70 text-deep border border-line',
  },
  HOLIDAY: {
    label: 'Gazetted holiday',
    shortLabel: 'Holiday',
    dotClass: 'bg-warning',
    chipClass: 'bg-warning-soft text-warning border border-warning/25',
    badgeClass: 'bg-warning-soft text-warning border border-warning/25',
  },
  MID_TERM_BREAK: {
    label: 'Mid-term break',
    shortLabel: 'Mid-term',
    dotClass: 'bg-info',
    chipClass: 'bg-info-soft text-info border border-info/25',
    badgeClass: 'bg-info-soft text-info border border-info/25',
  },
  EXAM: {
    label: 'Examination',
    shortLabel: 'Exam',
    dotClass: 'bg-error',
    chipClass: 'bg-error-soft text-error border border-error-border',
    badgeClass: 'bg-error-soft text-error border border-error-border',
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

const EMPTY_FORM: EventFormState = {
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
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
}: SchoolCalendarSectionProps) {
  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const [typeFilter, setTypeFilter] = useState<'ALL' | SchoolCalendarEventType>('ALL');
  const [eventDialogOpen, setEventDialogOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<SchoolCalendarEvent | null>(null);
  const [form, setForm] = useState<EventFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SchoolCalendarEvent | null>(null);
  const [deleting, setDeleting] = useState(false);

  const cells = useMemo(() => buildMonthGrid(monthKey), [monthKey]);

  const filteredEvents = useMemo(() => {
    if (typeFilter === 'ALL') return events;
    return events.filter((event) => event.event_type === typeFilter);
  }, [events, typeFilter]);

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

  const termShortcuts = useMemo(() => {
    const currentYear = years.find((y) => y.is_current) ?? years[0];
    const pool = currentYear
      ? terms.filter((t) => t.academic_year_id === currentYear.id)
      : terms;
    return [...pool]
      .sort((a, b) => a.start_date.localeCompare(b.start_date))
      .slice(0, 4);
  }, [terms, years]);

  const upcomingMonthEvents = useMemo(() => {
    const monthPrefix = `${monthKey}-`;
    return [...filteredEvents]
      .filter(
        (ev) =>
          ev.start_date.startsWith(monthPrefix) ||
          (ev.end_date && ev.end_date.startsWith(monthPrefix)) ||
          (ev.start_date <= `${monthKey}-01` && ev.end_date >= `${monthKey}-28`)
      )
      .sort((a, b) => a.start_date.localeCompare(b.start_date))
      .slice(0, 6);
  }, [filteredEvents, monthKey]);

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
    setEventDialogOpen(true);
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
    setEventDialogOpen(true);
  };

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
      setEventDialogOpen(false);
      setEditingEvent(null);
      setForm(EMPTY_FORM);
      onMonthChange(form.start_date.slice(0, 7));
      onSelectDate(form.start_date);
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
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to delete calendar event.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Card className="paper-surface">
      <CardHeader className="space-y-4 border-b border-border/60 pb-4">
        <SectionHeading
          title="Monthly schedule & events"
          description="Track holidays, mid-term breaks, examinations, and term milestones across the school month."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {termShortcuts.map((term) => (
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
                <Button size="sm" onClick={() => openCreateModal()} className="whitespace-nowrap">
                  <Plus className="h-4 w-4" />
                  Add event
                </Button>
              ) : null}
            </div>
          }
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Previous month"
              onClick={() => onMonthChange(shiftMonthKey(monthKey, -1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h3 className="min-w-[160px] text-center text-base font-semibold text-foreground">
              {formatMonthTitle(monthKey)}
            </h3>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Next month"
              onClick={() => onMonthChange(shiftMonthKey(monthKey, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="whitespace-nowrap"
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
      </CardHeader>

      <CardContent className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* ------------------------------ monthly grid ------------------------------ */}
        <div>
          <div className="grid grid-cols-7 gap-1 pb-2 text-center text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {WEEKDAY_LABELS.map((day) => (
              <div key={day} className="py-1">
                {day}
              </div>
            ))}
          </div>

          <div role="grid" aria-label={formatMonthTitle(monthKey)} className="grid grid-cols-7 gap-1.5">
            {cells.map((cell) => {
              const dayEvents = eventsByDate.get(cell.iso) ?? [];
              const termMarkers = termMarkersByDate.get(cell.iso) ?? [];
              const isSelected = cell.iso === selectedDate;
              const isToday = cell.iso === todayIso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => onSelectDate(cell.iso)}
                  aria-label={`${formatDate(cell.iso)}${dayEvents.length ? `, ${dayEvents.length} events` : ''}`}
                  aria-pressed={isSelected}
                  className={cn(
                    'group flex min-h-[84px] flex-col items-stretch justify-between rounded-lg border p-1.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none',
                    cell.inCurrentMonth
                      ? 'border-border/80 bg-surface hover:border-forest/50'
                      : 'border-border/40 bg-soft/30 text-muted-foreground/70 hover:bg-soft/50',
                    isSelected && 'border-forest ring-1 ring-forest bg-mint-soft/20'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-semibold tabular-nums',
                        isToday
                          ? 'bg-forest text-on-forest'
                          : cell.inCurrentMonth
                            ? 'text-foreground'
                            : 'text-muted-foreground'
                      )}
                    >
                      {cell.dayNumber}
                    </span>
                    {termMarkers.length > 0 ? (
                      <span
                        title={termMarkers.join(' · ')}
                        className="h-1.5 w-1.5 rounded-full bg-forest"
                      />
                    ) : null}
                  </div>

                  <div className="mt-1 space-y-1">
                    {termMarkers.slice(0, 1).map((marker) => (
                      <div
                        key={marker}
                        className="truncate rounded px-1 py-0.5 text-[10px] font-medium bg-soft text-deep"
                      >
                        {marker}
                      </div>
                    ))}
                    {dayEvents.slice(0, 2).map((ev) => {
                      const meta = EVENT_TYPE_META[ev.event_type] ?? EVENT_TYPE_META.EVENT;
                      return (
                        <div
                          key={ev.id}
                          className={cn(
                            'truncate rounded px-1 py-0.5 text-[10px] font-medium',
                            meta.chipClass
                          )}
                        >
                          {ev.title}
                        </div>
                      );
                    })}
                    {dayEvents.length > 2 ? (
                      <div className="px-1 text-[10px] font-medium text-muted-foreground tabular-nums">
                        +{dayEvents.length - 2} more
                      </div>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ----------------------------- day agenda panel ----------------------------- */}
        <aside className="flex flex-col gap-4 rounded-xl border border-border/80 bg-soft/35 p-4">
          <div className="flex items-start justify-between gap-2 border-b border-border/70 pb-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Selected day
              </p>
              <h4 className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
                {formatDate(selectedDate)}
              </h4>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {selectedDayTerm ? `Within ${selectedDayTerm.name}` : 'Outside active teaching term'}
              </p>
            </div>
            {canManage ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 whitespace-nowrap"
                onClick={() => openCreateModal(selectedDate)}
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            ) : null}
          </div>

          <div className="space-y-2.5">
            {selectedDayEvents.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-surface/60 p-4 text-center">
                <CalendarDays className="mx-auto h-5 w-5 text-muted-foreground" />
                <p className="mt-1.5 text-sm font-medium text-foreground">No events scheduled</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Select another date or schedule a school event, holiday, or exam.
                </p>
              </div>
            ) : (
              selectedDayEvents.map((ev) => {
                const meta = EVENT_TYPE_META[ev.event_type] ?? EVENT_TYPE_META.EVENT;
                return (
                  <div
                    key={ev.id}
                    className="rounded-lg border border-border bg-surface p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium',
                            meta.badgeClass
                          )}
                        >
                          <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
                          {meta.shortLabel}
                        </span>
                        <h5 className="mt-1 text-sm font-semibold text-foreground">{ev.title}</h5>
                      </div>
                      {canManage ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            aria-label={`Edit ${ev.title}`}
                            onClick={() => openEditModal(ev)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive hover:text-destructive"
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
                        <Clock className="h-3 w-3" />
                        {ev.start_date === ev.end_date || !ev.end_date
                          ? formatDate(ev.start_date)
                          : `${formatDate(ev.start_date)} — ${formatDate(ev.end_date)}`}
                      </span>
                      {ev.location ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {ev.location}
                        </span>
                      ) : null}
                    </div>
                    {ev.description ? (
                      <p className="text-xs leading-5 text-muted-foreground">{ev.description}</p>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>

          <div className="border-t border-border/70 pt-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              This month ({upcomingMonthEvents.length})
            </p>
            {upcomingMonthEvents.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">No events recorded for this month.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {upcomingMonthEvents.map((ev) => {
                  const meta = EVENT_TYPE_META[ev.event_type] ?? EVENT_TYPE_META.EVENT;
                  return (
                    <li key={ev.id}>
                      <button
                        type="button"
                        onClick={() => onSelectDate(ev.start_date)}
                        className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-surface"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className={cn('h-2 w-2 shrink-0 rounded-full', meta.dotClass)} />
                          <span className="truncate font-medium text-foreground">{ev.title}</span>
                        </span>
                        <span className="shrink-0 text-muted-foreground tabular-nums">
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

      {/* ------------------------------- event modal ------------------------------- */}
      <Dialog
        open={eventDialogOpen}
        onOpenChange={(open) => {
          setEventDialogOpen(open);
          if (!open) setEditingEvent(null);
        }}
      >
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingEvent ? 'Edit calendar event' : 'Add calendar event'}</DialogTitle>
            <DialogDescription>
              Publish school events, holidays, mid-term breaks, or examination periods onto the monthly schedule.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <FloatingInput
              id="cal-event-title"
              label="Event title"
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cal-event-type">Event type</Label>
                <Select
                  value={form.event_type}
                  onValueChange={(value) =>
                    setForm((prev) => ({ ...prev, event_type: value as SchoolCalendarEventType }))
                  }
                >
                  <SelectTrigger id="cal-event-type" className="px-3">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EVENT">School event</SelectItem>
                    <SelectItem value="HOLIDAY">Gazetted holiday</SelectItem>
                    <SelectItem value="MID_TERM_BREAK">Mid-term break</SelectItem>
                    <SelectItem value="EXAM">Examination</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cal-event-term">Linked term (optional)</Label>
                <Select
                  value={form.academic_term_id || 'none'}
                  onValueChange={(value) =>
                    setForm((prev) => ({
                      ...prev,
                      academic_term_id: value === 'none' ? '' : value,
                    }))
                  }
                >
                  <SelectTrigger id="cal-event-term" className="px-3">
                    <SelectValue placeholder="No specific term" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No specific term</SelectItem>
                    {terms.map((term) => (
                      <SelectItem key={term.id} value={term.id}>
                        {term.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <DatePicker
                label="Start date"
                value={form.start_date}
                onChange={(value) =>
                  setForm((prev) => ({
                    ...prev,
                    start_date: value,
                    end_date: prev.end_date && prev.end_date < value ? value : prev.end_date || value,
                  }))
                }
                compact
                floatingLabel
              />
              <DatePicker
                label="End date"
                value={form.end_date}
                minDate={form.start_date || undefined}
                onChange={(value) => setForm((prev) => ({ ...prev, end_date: value }))}
                compact
                floatingLabel
                calendarAlignment="right"
              />
            </div>

            <FloatingInput
              id="cal-event-location"
              label="Location or venue (optional)"
              value={form.location}
              onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
            />

            <div className="space-y-1.5">
              <Label htmlFor="cal-event-description">Notes (optional)</Label>
              <Textarea
                id="cal-event-description"
                rows={3}
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Audience details, schedule times, or preparation instructions..."
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEventDialogOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving…' : editingEvent ? 'Save event' : 'Create event'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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
