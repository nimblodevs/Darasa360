import type { FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  Coffee,
  GraduationCap,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  AcademicTerm,
  AcademicYear,
  SchoolCalendarEvent,
  SchoolCalendarEventType,
} from '@/types/types';

/* -------------------------------------------------------------------------- */
/*                               Shared Helpers                               */
/* -------------------------------------------------------------------------- */

export interface YearFormValues {
  name: string;
  start_date: string;
  end_date: string;
}

export interface TermFormValues {
  academic_year_id: string;
  name: string;
  start_date: string;
  end_date: string;
}

export interface EventFormValues {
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

export const MODAL_EVENT_META: Record<
  SchoolCalendarEventType,
  {
    label: string;
    shortLabel: string;
    dotClass: string;
    surfaceClass: string;
    textClass: string;
    guidance: string;
    icon: typeof Calendar;
  }
> = {
  EVENT: {
    label: 'School event',
    shortLabel: 'Event',
    dotClass: 'bg-forest',
    surfaceClass: 'bg-mint-soft text-forest border-forest/20',
    textClass: 'text-forest',
    guidance: 'Assemblies, sports days, parent conferences, prize giving, and school trips.',
    icon: CalendarDays,
  },
  HOLIDAY: {
    label: 'Gazetted holiday',
    shortLabel: 'Holiday',
    dotClass: 'bg-warning',
    surfaceClass: 'bg-warning-soft text-warning border-warning/25',
    textClass: 'text-warning',
    guidance: 'Public or religious non-teaching days when classes are suspended.',
    icon: Sparkles,
  },
  MID_TERM_BREAK: {
    label: 'Mid-term break',
    shortLabel: 'Mid-term',
    dotClass: 'bg-info',
    surfaceClass: 'bg-info-soft text-info border-info/25',
    textClass: 'text-info',
    guidance: 'Scheduled mid-term recess windows between teaching blocks.',
    icon: Coffee,
  },
  EXAM: {
    label: 'Examination',
    shortLabel: 'Exam',
    dotClass: 'bg-error',
    surfaceClass: 'bg-error-soft text-error border-error-border',
    textClass: 'text-error',
    guidance: 'CATs, mid-term assessments, mock examinations, and end-of-term sittings.',
    icon: GraduationCap,
  },
};

function getInclusiveDayCount(startDate: string, endDate: string): number | null {
  if (!startDate) return null;
  const effectiveEnd = endDate || startDate;
  const start = new Date(`${startDate}T00:00:00Z`).getTime();
  const end = new Date(`${effectiveEnd}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return Math.round((end - start) / 86_400_000) + 1;
}

function formatDurationLabel(startDate: string, endDate: string): string | null {
  const days = getInclusiveDayCount(startDate, endDate);
  if (days === null) return null;
  const weeks = Math.max(1, Math.round(days / 7));
  return `${weeks} wk${weeks === 1 ? '' : 's'} · ${days} day${days === 1 ? '' : 's'}`;
}

const DIALOG_SHELL_CLASS =
  'w-full max-w-[calc(100%-1.5rem)] rounded-2xl border border-line bg-surface p-0 shadow-[0_24px_64px_rgba(9,20,16,0.22)] [&>button]:right-5 [&>button]:top-5 [&>button]:flex [&>button]:h-8 [&>button]:w-8 [&>button]:items-center [&>button]:justify-center [&>button]:rounded-lg [&>button]:border [&>button]:border-transparent [&>button]:text-muted-foreground [&>button]:transition-colors [&>button:hover]:border-border [&>button:hover]:bg-soft [&>button:hover]:text-foreground';

/* -------------------------------------------------------------------------- */
/*                            Academic Year Modal                             */
/* -------------------------------------------------------------------------- */

interface AcademicYearModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingYear: AcademicYear | null;
  form: YearFormValues;
  onChange: (updater: (prev: YearFormValues) => YearFormValues) => void;
  saving: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function AcademicYearModal({
  open,
  onOpenChange,
  editingYear,
  form,
  onChange,
  saving,
  onSubmit,
}: AcademicYearModalProps) {
  const durationLabel = formatDurationLabel(form.start_date, form.end_date);

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent
        className={cn(
          DIALOG_SHELL_CLASS,
          'max-h-[92dvh] overflow-y-auto sm:max-w-xl sm:overflow-visible'
        )}
      >
        <DialogHeader className="rounded-t-2xl border-b border-border/70 bg-soft/35 px-6 py-5 pr-14 text-left">
          <div className="flex items-start gap-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-forest/20 bg-mint-soft text-forest">
              <CalendarDays className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground">
                {editingYear ? 'Update academic year' : 'Academic calendar'}
              </p>
              <DialogTitle className="text-lg font-semibold tracking-tight text-foreground">
                {editingYear ? `Edit ${editingYear.name}` : 'New academic year'}
              </DialogTitle>
              <DialogDescription className="text-xs leading-relaxed text-muted-foreground">
                Frame the teaching terms, enrollments, and reporting boundaries for the institution.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-5 px-6 py-5">
          <FloatingInput
            id="year-name"
            label="Name"
            value={form.name}
            onChange={(event) =>
              onChange((prev) => ({ ...prev, name: event.target.value }))
            }
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DatePicker
              label="Start date"
              value={form.start_date}
              onChange={(value) =>
                onChange((prev) => ({ ...prev, start_date: value }))
              }
              maxDate={form.end_date || undefined}
              compact
              floatingLabel
            />
            <DatePicker
              label="End date"
              value={form.end_date}
              onChange={(value) =>
                onChange((prev) => ({ ...prev, end_date: value }))
              }
              minDate={form.start_date || undefined}
              compact
              floatingLabel
              calendarAlignment="right"
            />
          </div>

          <div className="flex flex-col gap-1.5 rounded-xl border border-border/75 bg-soft/35 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="font-medium text-foreground">
                {editingYear?.is_current
                  ? 'Active institution year'
                  : 'Staged without switching active year'}
              </p>
              <p className="text-muted-foreground">
                {editingYear?.is_current
                  ? 'Changes apply immediately to current term and enrollment lookups.'
                  : 'Your current active year stays untouched until you click Set current.'}
              </p>
            </div>
            {durationLabel ? (
              <span className="shrink-0 font-semibold text-forest tabular-nums">
                {durationLabel}
              </span>
            ) : null}
          </div>

          <DialogFooter className="gap-2 rounded-b-2xl border-t border-border/70 pt-4 sm:space-x-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="whitespace-nowrap"
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving} className="whitespace-nowrap">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {saving ? 'Saving…' : editingYear ? 'Save changes' : 'Create year'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/*                            Academic Term Modal                             */
/* -------------------------------------------------------------------------- */

interface AcademicTermModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTerm: AcademicTerm | null;
  years: AcademicYear[];
  yearById: Map<string, AcademicYear>;
  form: TermFormValues;
  onChange: (updater: (prev: TermFormValues) => TermFormValues) => void;
  saving: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function AcademicTermModal({
  open,
  onOpenChange,
  editingTerm,
  years,
  yearById,
  form,
  onChange,
  saving,
  onSubmit,
}: AcademicTermModalProps) {
  const selectedYear = form.academic_year_id ? yearById.get(form.academic_year_id) ?? null : null;
  const durationLabel = formatDurationLabel(form.start_date, form.end_date);

  const outsideYearWindow = Boolean(
    selectedYear &&
      form.start_date &&
      form.end_date &&
      (form.start_date < selectedYear.start_date || form.end_date > selectedYear.end_date)
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent
        className={cn(
          DIALOG_SHELL_CLASS,
          'max-h-[92dvh] overflow-y-auto sm:max-w-3xl sm:overflow-visible'
        )}
      >
        <DialogHeader className="rounded-t-2xl border-b border-border/70 bg-soft/35 px-6 py-5 pr-14 text-left">
          <div className="flex items-start gap-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-forest/20 bg-mint-soft text-forest">
              <CalendarRange className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground">
                {selectedYear ? `${selectedYear.name} · Teaching term` : 'Teaching term'}
              </p>
              <DialogTitle className="text-lg font-semibold tracking-tight text-foreground">
                {editingTerm ? `Edit ${editingTerm.name}` : 'New teaching term'}
              </DialogTitle>
              <DialogDescription className="text-xs leading-relaxed text-muted-foreground">
                Define a teaching period anchored inside an academic year for scheduling and billing.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={onSubmit} className="px-6 py-5">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_240px]">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="term-year">Academic year</Label>
                <Select
                  value={form.academic_year_id}
                  onValueChange={(value) =>
                    onChange((prev) => ({ ...prev, academic_year_id: value }))
                  }
                >
                  <SelectTrigger id="term-year" className="px-3">
                    <SelectValue placeholder="Select an academic year" />
                  </SelectTrigger>
                  <SelectContent>
                    {years.map((year) => (
                      <SelectItem key={year.id} value={year.id}>
                        {year.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedYear ? (
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Year window: {formatDate(selectedYear.start_date)} —{' '}
                    {formatDate(selectedYear.end_date)}
                  </p>
                ) : null}
              </div>

              <FloatingInput
                id="term-name"
                label="Name"
                value={form.name}
                onChange={(event) =>
                  onChange((prev) => ({ ...prev, name: event.target.value }))
                }
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <DatePicker
                  label="Start date"
                  value={form.start_date}
                  onChange={(value) =>
                    onChange((prev) => ({ ...prev, start_date: value }))
                  }
                  maxDate={form.end_date || undefined}
                  compact
                  floatingLabel
                />
                <DatePicker
                  label="End date"
                  value={form.end_date}
                  onChange={(value) =>
                    onChange((prev) => ({ ...prev, end_date: value }))
                  }
                  minDate={form.start_date || undefined}
                  compact
                  floatingLabel
                  calendarAlignment="right"
                />
              </div>
            </div>

            <aside className="flex flex-col justify-between gap-4 rounded-xl border border-border/80 bg-soft/35 p-4 text-xs">
              <div className="space-y-3">
                <p className="font-semibold text-foreground">Term summary</p>
                <div className="space-y-1 border-b border-border/60 pb-3">
                  <p className="text-muted-foreground">Duration</p>
                  <p className="text-base font-semibold text-foreground tabular-nums">
                    {durationLabel || 'Choose start & end'}
                  </p>
                </div>
                {selectedYear && form.start_date && form.end_date ? (
                  <div className="flex items-start gap-2">
                    {outsideYearWindow ? (
                      <>
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                        <p className="leading-relaxed text-warning">
                          Dates extend outside {selectedYear.name} ({formatDate(selectedYear.start_date)} —{' '}
                          {formatDate(selectedYear.end_date)}).
                        </p>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest" />
                        <p className="leading-relaxed text-muted-foreground">
                          Fits cleanly inside {selectedYear.name}.
                        </p>
                      </>
                    )}
                  </div>
                ) : (
                  <p className="leading-relaxed text-muted-foreground">
                    Terms inherit the selected academic year and appear in Schedule & events, Fee plans, and Enrollments.
                  </p>
                )}
              </div>
            </aside>
          </div>

          <DialogFooter className="mt-6 gap-2 rounded-b-2xl border-t border-border/70 pt-4 sm:space-x-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="whitespace-nowrap"
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving} className="whitespace-nowrap">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {saving ? 'Saving…' : editingTerm ? 'Save changes' : 'Create term'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/*                           School Event Form Modal                          */
/* -------------------------------------------------------------------------- */

interface SchoolEventFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingEvent: SchoolCalendarEvent | null;
  years: AcademicYear[];
  terms: AcademicTerm[];
  yearById: Map<string, AcademicYear>;
  termById: Map<string, AcademicTerm>;
  form: EventFormValues;
  onChange: (updater: (prev: EventFormValues) => EventFormValues) => void;
  saving: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function SchoolEventFormModal({
  open,
  onOpenChange,
  editingEvent,
  years,
  terms,
  yearById,
  termById,
  form,
  onChange,
  saving,
  onSubmit,
}: SchoolEventFormModalProps) {
  const previewMeta = MODAL_EVENT_META[form.event_type] ?? MODAL_EVENT_META.EVENT;
  const PreviewIcon = previewMeta.icon;
  const previewDayCount = getInclusiveDayCount(form.start_date, form.end_date);
  const previewTerm = form.academic_term_id
    ? termById.get(form.academic_term_id) ?? null
    : form.start_date
      ? terms.find((t) => t.start_date <= form.start_date && t.end_date >= form.start_date) ?? null
      : null;

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent
        className={cn(
          DIALOG_SHELL_CLASS,
          'max-h-[92dvh] overflow-y-auto sm:max-w-3xl lg:max-w-4xl lg:overflow-visible'
        )}
      >
        <DialogHeader className="rounded-t-2xl border-b border-border/70 bg-soft/35 px-6 py-5 pr-14 text-left">
          <div className="flex items-start gap-3.5">
            <span
              className={cn(
                'grid h-10 w-10 shrink-0 place-items-center rounded-xl border',
                previewMeta.surfaceClass
              )}
            >
              <PreviewIcon className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground">
                {editingEvent ? `Update ${previewMeta.shortLabel.toLowerCase()}` : 'Schedule & events'}
              </p>
              <DialogTitle className="text-lg font-semibold tracking-tight text-foreground">
                {editingEvent ? `Edit ${editingEvent.title}` : 'Create school event'}
              </DialogTitle>
              <DialogDescription className="text-xs leading-relaxed text-muted-foreground">
                Publish assemblies, gazetted holidays, mid-term breaks, or examination periods onto the monthly schedule.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={onSubmit} className="px-6 py-5">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
            <div className="space-y-4">
              <FloatingInput
                id="cal-event-title"
                label="Event title"
                value={form.title}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, title: e.target.value }))
                }
              />

              <div className="space-y-1.5">
                <Label id="cal-event-type-label">Event category</Label>
                <div
                  role="radiogroup"
                  aria-labelledby="cal-event-type-label"
                  className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                >
                  {(
                    ['EVENT', 'HOLIDAY', 'MID_TERM_BREAK', 'EXAM'] as const
                  ).map((typeKey) => {
                    const meta = MODAL_EVENT_META[typeKey];
                    const TypeIcon = meta.icon;
                    const active = form.event_type === typeKey;
                    return (
                      <button
                        key={typeKey}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() =>
                          onChange((prev) => ({ ...prev, event_type: typeKey }))
                        }
                        className={cn(
                          'flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest',
                          active
                            ? 'border-forest bg-mint-soft/70 text-foreground'
                            : 'border-border bg-surface text-muted-foreground hover:border-line-strong hover:text-foreground'
                        )}
                      >
                        <TypeIcon
                          className={cn('h-3.5 w-3.5 shrink-0', active ? meta.textClass : 'text-muted-foreground')}
                        />
                        <span className="truncate">{meta.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <DatePicker
                  label="Start date"
                  value={form.start_date}
                  onChange={(value) =>
                    onChange((prev) => ({
                      ...prev,
                      start_date: value,
                      end_date:
                        prev.end_date && prev.end_date < value
                          ? value
                          : prev.end_date || value,
                    }))
                  }
                  compact
                  floatingLabel
                />
                <DatePicker
                  label="End date"
                  value={form.end_date}
                  minDate={form.start_date || undefined}
                  onChange={(value) =>
                    onChange((prev) => ({ ...prev, end_date: value }))
                  }
                  compact
                  floatingLabel
                  calendarAlignment="right"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cal-event-year">Academic year</Label>
                  <Select
                    value={form.academic_year_id || 'none'}
                    onValueChange={(value) =>
                      onChange((prev) => ({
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
                      onChange((prev) => ({
                        ...prev,
                        academic_term_id: nextTermId,
                        academic_year_id:
                          pickedTerm?.academic_year_id ?? prev.academic_year_id,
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

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FloatingInput
                  id="cal-event-location"
                  label="Location or venue (optional)"
                  value={form.location}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, location: e.target.value }))
                  }
                />

                <label
                  htmlFor="cal-event-all-day"
                  className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-soft/35 px-3.5 py-2 text-xs transition-colors hover:bg-soft/60"
                >
                  <div>
                    <span className="block font-medium text-foreground">
                      Full-day calendar block
                    </span>
                    <span className="text-muted-foreground">Marks the full school day</span>
                  </div>
                  <input
                    id="cal-event-all-day"
                    type="checkbox"
                    checked={form.is_all_day}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        is_all_day: e.target.checked,
                      }))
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
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Audience details, schedule times, or preparation instructions..."
                />
              </div>
            </div>

            {/* Live schedule preview */}
            <aside className="flex flex-col justify-between gap-4 rounded-xl border border-border/80 bg-soft/35 p-4 text-xs">
              <div className="space-y-3">
                <div className="border-b border-border/70 pb-2.5">
                  <p className="font-semibold text-foreground">Live schedule preview</p>
                  <p className="mt-0.5 text-muted-foreground">
                    How this appears in the monthly grid and agenda
                  </p>
                </div>

                <div className="space-y-2.5 rounded-lg border border-border bg-surface p-3.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={cn('inline-flex items-center gap-1.5 font-medium', previewMeta.textClass)}>
                      <span className={cn('h-1.5 w-1.5 rounded-full', previewMeta.dotClass)} />
                      {previewMeta.label}
                    </span>
                    {previewDayCount ? (
                      <span className="text-muted-foreground tabular-nums">
                        {previewDayCount} day{previewDayCount === 1 ? '' : 's'}
                      </span>
                    ) : null}
                  </div>

                  <p className="text-sm font-semibold text-foreground">
                    {form.title.trim() || 'Untitled event'}
                  </p>

                  <div className="space-y-1 text-muted-foreground">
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
                    <p className="border-t border-border/60 pt-2 leading-relaxed text-muted-foreground">
                      {form.description.trim()}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5 border-t border-border/70 pt-3">
                <p className="font-semibold text-foreground">
                  {previewTerm ? `Aligned to ${previewTerm.name}` : 'General calendar block'}
                </p>
                <p className="leading-relaxed text-muted-foreground">{previewMeta.guidance}</p>
              </div>
            </aside>
          </div>

          <DialogFooter className="mt-6 gap-2 rounded-b-2xl border-t border-border/70 pt-4 sm:space-x-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="whitespace-nowrap"
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving} className="whitespace-nowrap">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {saving ? 'Saving…' : editingEvent ? 'Save event' : 'Create event'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/*                          School Event Detail Modal                         */
/* -------------------------------------------------------------------------- */

interface SchoolEventDetailModalProps {
  event: SchoolCalendarEvent | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  year: AcademicYear | null;
  term: AcademicTerm | null;
  canManage: boolean;
  onJumpToDate: (isoDate: string) => void;
  onEdit: (event: SchoolCalendarEvent) => void;
  onDelete: (event: SchoolCalendarEvent) => void;
}

export function SchoolEventDetailModal({
  event,
  open,
  onOpenChange,
  year,
  term,
  canManage,
  onJumpToDate,
  onEdit,
  onDelete,
}: SchoolEventDetailModalProps) {
  if (!event) return null;

  const meta = MODAL_EVENT_META[event.event_type] ?? MODAL_EVENT_META.EVENT;
  const CategoryIcon = meta.icon;
  const dayCount = getInclusiveDayCount(event.start_date, event.end_date);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(DIALOG_SHELL_CLASS, 'max-h-[92dvh] overflow-y-auto sm:max-w-lg')}>
        <DialogHeader className="rounded-t-2xl border-b border-border/70 bg-soft/35 px-6 py-5 pr-14 text-left">
          <div className="flex items-start gap-3.5">
            <span
              className={cn(
                'grid h-10 w-10 shrink-0 place-items-center rounded-xl border',
                meta.surfaceClass
              )}
            >
              <CategoryIcon className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className={cn('font-medium', meta.textClass)}>{meta.label}</span>
                {dayCount ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {dayCount} day{dayCount === 1 ? '' : 's'}
                    </span>
                  </>
                ) : null}
                {event.is_all_day ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Full day</span>
                  </>
                ) : null}
              </div>
              <DialogTitle className="text-lg font-semibold tracking-tight text-foreground">
                {event.title}
              </DialogTitle>
              <DialogDescription className="sr-only">
                Event schedule details and actions for {event.title}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 px-6 py-5 text-sm">
          <dl className="grid grid-cols-1 gap-4 border-b border-border/70 pb-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Schedule dates</dt>
              <dd className="mt-1 font-medium text-foreground tabular-nums">
                {event.start_date === event.end_date || !event.end_date
                  ? formatDate(event.start_date)
                  : `${formatDate(event.start_date)} — ${formatDate(event.end_date)}`}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Location or venue</dt>
              <dd className="mt-1 font-medium text-foreground">
                {event.location || 'Not specified'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Academic year</dt>
              <dd className="mt-1 font-medium text-foreground">
                {year ? year.name : 'Unassigned'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Linked term</dt>
              <dd className="mt-1 font-medium text-foreground">
                {term ? term.name : 'General calendar'}
              </dd>
            </div>
          </dl>

          <div>
            <p className="text-xs text-muted-foreground">Notes & instructions</p>
            <p className="mt-1.5 text-sm leading-relaxed text-foreground">
              {event.description || 'No additional notes recorded for this calendar entry.'}
            </p>
          </div>
        </div>

        <DialogFooter className="flex-col-reverse gap-2 rounded-b-2xl border-t border-border/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:space-x-0">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onJumpToDate(event.start_date);
              onOpenChange(false);
            }}
            className="whitespace-nowrap"
          >
            <BookOpen className="h-4 w-4" />
            Show on month grid
          </Button>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canManage ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="whitespace-nowrap text-destructive hover:text-destructive"
                  onClick={() => {
                    onOpenChange(false);
                    onDelete(event);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="whitespace-nowrap"
                  onClick={() => {
                    onOpenChange(false);
                    onEdit(event);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                  Edit event
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                Close
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/*                             Day Schedule Modal                             */
/* -------------------------------------------------------------------------- */

interface DayScheduleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dateIso: string;
  events: SchoolCalendarEvent[];
  termMarkers: string[];
  term: AcademicTerm | null;
  canManage: boolean;
  onInspectEvent: (event: SchoolCalendarEvent) => void;
  onAddEventForDate: (dateIso: string) => void;
  onEditEvent: (event: SchoolCalendarEvent) => void;
  onDeleteEvent: (event: SchoolCalendarEvent) => void;
}

export function DayScheduleModal({
  open,
  onOpenChange,
  dateIso,
  events,
  termMarkers,
  term,
  canManage,
  onInspectEvent,
  onAddEventForDate,
  onEditEvent,
  onDeleteEvent,
}: DayScheduleModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(DIALOG_SHELL_CLASS, 'max-h-[92dvh] overflow-y-auto sm:max-w-xl')}>
        <DialogHeader className="rounded-t-2xl border-b border-border/70 bg-soft/35 px-6 py-5 pr-14 text-left">
          <div className="flex items-start gap-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-forest/20 bg-mint-soft text-forest">
              <Calendar className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground">
                {term ? `Within ${term.name}` : 'Outside active teaching term'}
              </p>
              <DialogTitle className="text-lg font-semibold tracking-tight text-foreground tabular-nums">
                {formatDate(dateIso)}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground tabular-nums">
                {events.length} scheduled item{events.length === 1 ? '' : 's'}
                {termMarkers.length > 0 ? ` · ${termMarkers.join(' · ')}` : ''}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="divide-y divide-border/60 px-6 py-2">
          {termMarkers.length > 0 ? (
            <div className="py-3 text-xs text-forest">
              <span className="font-semibold">Term milestone:</span> {termMarkers.join(' · ')}
            </div>
          ) : null}

          {events.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-foreground">No events on this date</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Add a school event, holiday, or assessment block to this day.
              </p>
            </div>
          ) : (
            events.map((ev) => {
              const meta = MODAL_EVENT_META[ev.event_type] ?? MODAL_EVENT_META.EVENT;
              return (
                <div key={ev.id} className="flex items-start justify-between gap-3 py-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onInspectEvent(ev);
                    }}
                    className="min-w-0 flex-1 text-left focus-visible:outline-none"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={cn('inline-flex items-center gap-1.5 font-medium', meta.textClass)}>
                        <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
                        {meta.shortLabel}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {ev.start_date === ev.end_date || !ev.end_date
                          ? formatDate(ev.start_date)
                          : `${formatDate(ev.start_date)} — ${formatDate(ev.end_date)}`}
                      </span>
                      {ev.location ? (
                        <span className="text-muted-foreground">· {ev.location}</span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-foreground hover:text-forest">
                      {ev.title}
                    </p>
                    {ev.description ? (
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                        {ev.description}
                      </p>
                    ) : null}
                  </button>

                  {canManage ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Edit ${ev.title}`}
                        onClick={() => {
                          onOpenChange(false);
                          onEditEvent(ev);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        aria-label={`Delete ${ev.title}`}
                        onClick={() => {
                          onOpenChange(false);
                          onDeleteEvent(ev);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        <DialogFooter className="gap-2 rounded-b-2xl border-t border-border/70 px-6 py-4 sm:space-x-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          {canManage ? (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onAddEventForDate(dateIso);
              }}
            >
              <Plus className="h-4 w-4" />
              Add event on this day
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
