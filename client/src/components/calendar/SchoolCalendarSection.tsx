import {
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  ListFilter,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { FormEvent } from 'react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/common/EmptyState';
import { SectionHeading } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { DatePicker } from '@/components/ui/date-picker';
import { FloatingInput } from '@/components/ui/floating-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  AcademicTerm,
  AcademicYear,
  SchoolCalendarEvent,
  SchoolCalendarEventType,
} from '@/types/types';

export type CalendarSectionTab = 'schedule' | 'events' | 'create';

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
  activeTab: controlledTab,
  onTabChange,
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

  const [editingEvent, setEditingEvent] = useState<SchoolCalendarEvent | null>(null);
  const [returnTab, setReturnTab] = useState<'schedule' | 'events'>('schedule');
  const [form, setForm] = useState<EventFormState>(() => {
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

  const openCreateWorkspace = (dateIso?: string, fromTab?: 'schedule' | 'events') => {
    const targetDate = dateIso || selectedDate || todayIso;
    const matchingTerm = terms.find((t) => t.start_date <= targetDate && t.end_date >= targetDate);
    const defaultYearId =
      matchingTerm?.academic_year_id ?? years.find((y) => y.is_current)?.id ?? years[0]?.id ?? '';
    setEditingEvent(null);
    setReturnTab(fromTab ?? (activeTab === 'events' ? 'events' : 'schedule'));
    setForm({
      ...EMPTY_FORM,
      start_date: targetDate,
      end_date: targetDate,
      academic_year_id: defaultYearId,
      academic_term_id: matchingTerm?.id ?? '',
    });
    setActiveTab('create');
  };

  const openEditWorkspace = (ev: SchoolCalendarEvent, fromTab?: 'schedule' | 'events') => {
    setEditingEvent(ev);
    setReturnTab(fromTab ?? (activeTab === 'events' ? 'events' : 'schedule'));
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
    setActiveTab('create');
  };

  const cancelCreateOrEdit = () => {
    setEditingEvent(null);
    setActiveTab(returnTab);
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
      setEditingEvent(null);
      setForm({
        ...EMPTY_FORM,
        start_date: form.start_date,
        end_date: form.start_date,
      });
      onMonthChange(form.start_date.slice(0, 7));
      onSelectDate(form.start_date);
      setActiveTab(returnTab);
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

  const previewMeta = EVENT_TYPE_META[form.event_type] ?? EVENT_TYPE_META.EVENT;
  const previewDayCount = getInclusiveDayCount(form.start_date, form.end_date);
  const previewTerm = form.academic_term_id
    ? termById.get(form.academic_term_id) ?? null
    : form.start_date
      ? terms.find((t) => t.start_date <= form.start_date && t.end_date >= form.start_date) ?? null
      : null;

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
            {canManage ? (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'create'}
                onClick={() => {
                  if (activeTab !== 'create') {
                    openCreateWorkspace(selectedDate);
                  }
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                  activeTab === 'create'
                    ? 'bg-forest text-on-forest'
                    : 'text-muted-foreground hover:bg-surface hover:text-foreground'
                )}
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                {editingEvent ? `Edit: ${editingEvent.title}` : 'Create event'}
              </button>
            ) : null}
          </div>

          {activeTab !== 'create' ? (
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
                  onClick={() => openCreateWorkspace(selectedDate)}
                  className="whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  Add event
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        {activeTab === 'schedule' ? (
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
        ) : activeTab === 'events' ? (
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
        ) : (
          <SectionHeading
            title={editingEvent ? `Edit event · ${editingEvent.title}` : 'Create school event'}
            description="Publish assemblies, gazetted holidays, mid-term breaks, or examination periods onto the monthly schedule."
            actions={
              <Button type="button" variant="outline" size="sm" onClick={cancelCreateOrEdit}>
                Back to {returnTab === 'events' ? 'events list' : 'monthly schedule'}
              </Button>
            }
          />
        )}
      </CardHeader>

      {activeTab === 'schedule' ? (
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
                  onClick={() => openCreateWorkspace(selectedDate, 'schedule')}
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
                      className="space-y-2 rounded-lg border border-border bg-surface p-3"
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
                              onClick={() => openEditWorkspace(ev, 'schedule')}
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
      ) : activeTab === 'events' ? (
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
                        onClick={() => openCreateWorkspace(selectedDate, 'events')}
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
                            onClick={() => {
                              onMonthChange(ev.start_date.slice(0, 7));
                              onSelectDate(ev.start_date);
                              setActiveTab('schedule');
                            }}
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
                                  onClick={() => openEditWorkspace(ev, 'events')}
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
                                onClick={() => {
                                  onMonthChange(ev.start_date.slice(0, 7));
                                  onSelectDate(ev.start_date);
                                  setActiveTab('schedule');
                                }}
                              >
                                View day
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
      ) : (
        <CardContent
          role="region"
          aria-label="Calendar event workspace"
          className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_320px]"
        >
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <FloatingInput
              id="cal-event-title"
              label="Event title"
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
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
                <Label htmlFor="cal-event-year">Academic year</Label>
                <Select
                  value={form.academic_year_id || 'none'}
                  onValueChange={(value) =>
                    setForm((prev) => ({
                      ...prev,
                      academic_year_id: value === 'none' ? '' : value,
                    }))
                  }
                >
                  <SelectTrigger id="cal-event-year" className="px-3">
                    <SelectValue placeholder="Optional" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned year</SelectItem>
                    {years.map((year) => (
                      <SelectItem key={year.id} value={year.id}>
                        {year.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cal-event-term">Linked term (optional)</Label>
                <Select
                  value={form.academic_term_id || 'none'}
                  onValueChange={(value) => {
                    const nextTermId = value === 'none' ? '' : value;
                    const pickedTerm = nextTermId ? termById.get(nextTermId) : null;
                    setForm((prev) => ({
                      ...prev,
                      academic_term_id: nextTermId,
                      academic_year_id: pickedTerm?.academic_year_id ?? prev.academic_year_id,
                    }));
                  }}
                >
                  <SelectTrigger id="cal-event-term" className="px-3">
                    <SelectValue placeholder="No specific term" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No specific term</SelectItem>
                    {terms.map((term) => {
                      const yrName = yearById.get(term.academic_year_id)?.name;
                      return (
                        <SelectItem key={term.id} value={term.id}>
                          {yrName ? `${term.name} (${yrName})` : term.name}
                        </SelectItem>
                      );
                    })}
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

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FloatingInput
                id="cal-event-location"
                label="Location or venue (optional)"
                value={form.location}
                onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
              />

              <label
                htmlFor="cal-event-all-day"
                className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-soft/35 px-3.5 py-2.5 text-sm"
              >
                <div>
                  <span className="font-medium text-foreground">Full-day calendar block</span>
                  <p className="text-xs text-muted-foreground">Marks the full school day</p>
                </div>
                <input
                  id="cal-event-all-day"
                  type="checkbox"
                  checked={form.is_all_day}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, is_all_day: e.target.checked }))
                  }
                  className="h-4 w-4 accent-forest"
                />
              </label>
            </div>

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

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/70 pt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={cancelCreateOrEdit}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving…' : editingEvent ? 'Save event' : 'Create event'}
              </Button>
            </div>
          </form>

          {/* ---------------------------- live preview card ---------------------------- */}
          <aside className="flex flex-col gap-4 rounded-xl border border-border/80 bg-soft/35 p-4">
            <div className="border-b border-border/70 pb-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Schedule preview
              </p>
              <h4 className="mt-1 text-sm font-semibold text-foreground">
                How this appears on the monthly grid
              </h4>
            </div>

            <div className="space-y-2.5 rounded-lg border border-border bg-surface p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium',
                    previewMeta.badgeClass
                  )}
                >
                  <span className={cn('h-1.5 w-1.5 rounded-full', previewMeta.dotClass)} />
                  {previewMeta.shortLabel}
                </span>
                {previewDayCount ? (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {previewDayCount} day{previewDayCount === 1 ? '' : 's'}
                  </span>
                ) : null}
              </div>

              <p className="text-sm font-semibold text-foreground">
                {form.title.trim() || 'Untitled event'}
              </p>

              <div className="space-y-1 text-xs text-muted-foreground">
                <p className="flex items-center gap-1.5 tabular-nums">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  {form.start_date
                    ? !form.end_date || form.start_date === form.end_date
                      ? formatDate(form.start_date)
                      : `${formatDate(form.start_date)} — ${formatDate(form.end_date)}`
                    : 'Choose start date'}
                </p>
                {form.location.trim() ? (
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    {form.location.trim()}
                  </p>
                ) : null}
              </div>

              {form.description.trim() ? (
                <p className="border-t border-border/60 pt-2 text-xs leading-5 text-muted-foreground">
                  {form.description.trim()}
                </p>
              ) : null}
            </div>

            <div className="space-y-2 rounded-lg border border-border/70 bg-surface/70 p-3 text-xs">
              <p className="font-semibold text-foreground">
                {previewTerm ? `Aligned to ${previewTerm.name}` : 'No term matched'}
              </p>
              <p className="leading-5 text-muted-foreground">{previewMeta.guidance}</p>
            </div>
          </aside>
        </CardContent>
      )}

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
