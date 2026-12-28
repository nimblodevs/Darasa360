import { useEffect, useId, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const monthFormatter = new Intl.DateTimeFormat('en', { month: 'long' });

function toDateValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function fromDateValue(value?: string): Date | null {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : null;
}

function calendarDays(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const startOffset = (first.getDay() + 6) % 7;
  const firstVisible = new Date(first.getFullYear(), first.getMonth(), 1 - startOffset);
  const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const visibleDayCount = Math.ceil((startOffset + dayCount) / 7) * 7;
  return Array.from({ length: visibleDayCount }, (_, index) => {
    const date = new Date(
      firstVisible.getFullYear(),
      firstVisible.getMonth(),
      firstVisible.getDate() + index
    );
    return { date, value: toDateValue(date), inMonth: date.getMonth() === month.getMonth() };
  });
}

export interface DatePickerProps {
  label: string;
  name?: string;
  required?: boolean;
  showRequiredIndicator?: boolean;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  error?: string;
  minDate?: string;
  maxDate?: string;
  compact?: boolean;
  className?: string;
  controlClassName?: string;
  floatingLabel?: boolean;
  calendarAlignment?: 'left' | 'right';
}

export function DatePicker({
  label,
  name,
  required = false,
  showRequiredIndicator = true,
  value,
  defaultValue = '',
  onChange,
  error,
  minDate,
  maxDate,
  compact = false,
  className = '',
  controlClassName = '',
  floatingLabel = false,
  calendarAlignment = 'left',
}: DatePickerProps) {
  const fieldId = useId().replaceAll(':', '');
  const [internalValue, setInternalValue] = useState(defaultValue);
  const currentValue = value === undefined ? internalValue : value;
  const [open, setOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const selected = fromDateValue(value ?? defaultValue);
    return new Date((selected || new Date()).getFullYear(), (selected || new Date()).getMonth(), 1);
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const selectedDate = fromDateValue(currentValue);
  const todayValue = toDateValue(new Date());
  const days = calendarDays(visibleMonth);
  const earliestDate = fromDateValue(minDate);
  const latestDate = fromDateValue(maxDate);
  const earliestYear =
    earliestDate?.getFullYear() ?? Math.min(1900, selectedDate?.getFullYear() || 1900);
  const latestYear =
    latestDate?.getFullYear() ?? Math.max(2100, selectedDate?.getFullYear() || 2100);
  const firstAllowedMonth = earliestDate || new Date(earliestYear, 0, 1);
  const lastAllowedMonth = latestDate || new Date(latestYear, 11, 31);
  const years = Array.from(
    { length: latestYear - earliestYear + 1 },
    (_, index) => latestYear - index
  );
  const months = Array.from({ length: 12 }, (_, index) => ({
    value: index,
    label: monthFormatter.format(new Date(2000, index, 1)),
  }));
  const currentIsLatestMonth = Boolean(
    latestDate &&
      visibleMonth.getFullYear() === latestDate.getFullYear() &&
      visibleMonth.getMonth() === latestDate.getMonth()
  );

  function isMonthOutsideRange(year: number, month: number) {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    return Boolean(
      (earliestDate && lastDay < earliestDate) || (latestDate && firstDay > latestDate)
    );
  }

  useEffect(() => {
    if (!open) return undefined;
    function closeOnOutsideClick(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  function changeMonth(amount: number) {
    setVisibleMonth((current) => {
      const next = new Date(current.getFullYear(), current.getMonth() + amount, 1);
      if (
        next < new Date(firstAllowedMonth.getFullYear(), firstAllowedMonth.getMonth(), 1) ||
        next > new Date(lastAllowedMonth.getFullYear(), lastAllowedMonth.getMonth(), 1)
      ) {
        return current;
      }
      return next;
    });
  }

  function changeVisibleMonth(monthIndex: string) {
    setVisibleMonth((current) => {
      const nextMonth = Number(monthIndex);
      return isMonthOutsideRange(current.getFullYear(), nextMonth)
        ? current
        : new Date(current.getFullYear(), nextMonth, 1);
    });
  }

  function changeVisibleYear(year: string) {
    setVisibleMonth((current) => {
      const nextYear = Number(year);
      if (!isMonthOutsideRange(nextYear, current.getMonth())) {
        return new Date(nextYear, current.getMonth(), 1);
      }
      const nextMonth =
        earliestDate && nextYear === earliestDate.getFullYear()
          ? earliestDate.getMonth()
          : latestDate && nextYear === latestDate.getFullYear()
            ? latestDate.getMonth()
            : current.getMonth();
      return new Date(nextYear, nextMonth, 1);
    });
  }

  function selectDate(dateValue: string) {
    if (value === undefined) setInternalValue(dateValue);
    onChange?.(dateValue);
    setOpen(false);
  }

  function isOutsideRange(dateValue: string) {
    return Boolean((minDate && dateValue < minDate) || (maxDate && dateValue > maxDate));
  }

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <span
        className={
          floatingLabel
            ? 'pointer-events-none absolute -top-2 left-3 z-10 bg-surface px-1 text-[11px] font-semibold text-muted-foreground'
            : 'mb-2 block text-xs font-bold text-ink'
        }
      >
        {label}
        {!floatingLabel && required && showRequiredIndicator ? (
          <span aria-hidden="true" className="ml-1 text-error">
            *
          </span>
        ) : null}
      </span>
      <input
        className="pointer-events-none absolute h-px w-px opacity-0"
        type="date"
        name={name}
        value={currentValue || ''}
        required={required}
        min={minDate}
        max={maxDate}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => selectDate(event.target.value)}
        onInvalid={(event) => {
          event.preventDefault();
          setOpen(true);
          buttonRef.current?.focus();
        }}
      />
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}${required ? ', required' : ''}${selectedDate ? `, ${formatDate(currentValue)}` : ''}`}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        data-date-picker=""
        data-required={required ? 'true' : 'false'}
        data-value={value}
        onClick={() => {
          if (!open) {
            const selected = fromDateValue(currentValue);
            setVisibleMonth(
              new Date((selected || new Date()).getFullYear(), (selected || new Date()).getMonth(), 1)
            );
          }
          setOpen((current) => !current);
        }}
        className={cn(
          'box-border flex w-full items-center justify-between gap-3 rounded-md border bg-surface text-left text-sm shadow-xs outline-none transition focus-visible:border-forest focus-visible:ring-4 focus-visible:ring-mint',
          compact ? 'h-10 px-3 py-2' : 'min-h-[44px] px-3.5 py-2.5',
          error ? 'border-error' : 'border-line hover:border-forest',
          controlClassName
        )}
      >
        <span className={selectedDate ? 'font-medium text-ink' : 'text-muted-foreground'}>
          {selectedDate ? formatDate(currentValue) : 'Select date'}
        </span>
        <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      {error ? (
        <p id={`${fieldId}-error`} className="mt-1.5 text-xs text-error">
          {error}
        </p>
      ) : null}

      {open ? (
        <>
          <div
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[85] bg-[#091410]/45 backdrop-blur-[1px] sm:hidden"
          />
          <div
            role="dialog"
            aria-label={`${label} calendar`}
            className={cn(
              'fixed inset-x-3 bottom-3 z-[90] max-h-[85dvh] overflow-y-auto rounded-2xl border border-line bg-surface p-3.5 shadow-[0_18px_45px_rgba(13,47,34,0.28)] sm:inset-auto sm:bottom-auto sm:top-full sm:z-30 sm:mt-2 sm:w-[min(19rem,calc(100vw-2rem))] sm:overflow-visible sm:rounded-lg sm:p-3 sm:shadow-[0_12px_32px_rgba(13,47,34,0.16)]',
              calendarAlignment === 'right' ? 'sm:right-0' : 'sm:left-0'
            )}
          >
            <div className="mb-2 flex items-center justify-between gap-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => changeMonth(-1)}
                disabled={
                  visibleMonth <=
                  new Date(firstAllowedMonth.getFullYear(), firstAllowedMonth.getMonth(), 1)
                }
                className="grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest disabled:cursor-not-allowed disabled:opacity-40 sm:size-8"
              >
                <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              </button>
              <div className="flex min-w-0 items-center gap-1.5">
                <label className="sr-only" htmlFor={`${fieldId}-month`}>
                  Select month
                </label>
                <select
                  id={`${fieldId}-month`}
                  aria-label="Select month"
                  value={visibleMonth.getMonth()}
                  onChange={(event) => changeVisibleMonth(event.target.value)}
                  className="min-h-10 min-w-0 rounded-md border border-line-soft bg-surface px-2 py-1.5 text-xs font-semibold text-deep outline-none focus:border-forest focus:ring-2 focus:ring-mint-strong sm:min-h-0"
                >
                  {months.map((month) => (
                    <option
                      key={month.value}
                      value={month.value}
                      disabled={isMonthOutsideRange(visibleMonth.getFullYear(), month.value)}
                    >
                      {month.label}
                    </option>
                  ))}
                </select>
                <label className="sr-only" htmlFor={`${fieldId}-year`}>
                  Select year
                </label>
                <select
                  id={`${fieldId}-year`}
                  aria-label="Select year"
                  value={visibleMonth.getFullYear()}
                  onChange={(event) => changeVisibleYear(event.target.value)}
                  className="min-h-10 w-[5.5rem] rounded-md border border-line-soft bg-surface px-2 py-1.5 text-xs font-semibold text-deep outline-none focus:border-forest focus:ring-2 focus:ring-mint-strong sm:min-h-0"
                >
                  {years.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => changeMonth(1)}
                disabled={
                  currentIsLatestMonth ||
                  visibleMonth >=
                    new Date(lastAllowedMonth.getFullYear(), lastAllowedMonth.getMonth(), 1)
                }
                className="grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest disabled:cursor-not-allowed disabled:opacity-40 sm:size-8"
              >
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-0.5">
              {weekdays.map((weekday) => (
                <span
                  key={weekday}
                  className="grid h-7 place-items-center text-[10px] font-semibold text-muted-foreground sm:h-6 sm:text-[9px]"
                >
                  {weekday}
                </span>
              ))}
              {days.map(({ date, value: dateValue, inMonth }) => {
                const selected = dateValue === currentValue;
                const isToday = dateValue === todayValue;
                const isOutsideDateRange = isOutsideRange(dateValue);
                return (
                  <button
                    key={dateValue}
                    type="button"
                    aria-label={date.toLocaleDateString('en', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                    aria-pressed={selected}
                    onClick={() => selectDate(dateValue)}
                    disabled={isOutsideDateRange}
                    className={cn(
                      'grid h-10 place-items-center rounded-md text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest disabled:cursor-not-allowed disabled:opacity-35 sm:h-7 sm:text-[11px]',
                      selected
                        ? 'bg-forest font-bold text-on-forest hover:bg-forest-dark'
                        : inMonth
                          ? 'text-ink hover:bg-mint'
                          : 'text-muted-foreground hover:bg-page',
                      isToday && !selected && 'ring-1 ring-inset ring-mint-strong'
                    )}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex justify-between border-t border-line-soft pt-2">
              <button
                type="button"
                onClick={() => selectDate('')}
                className="min-h-10 rounded px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest sm:min-h-0 sm:px-2 sm:py-1 sm:text-[10px]"
              >
                Clear date
              </button>
              <button
                type="button"
                onClick={() => !isOutsideRange(todayValue) && selectDate(todayValue)}
                disabled={isOutsideRange(todayValue)}
                className="min-h-10 rounded px-3 py-1.5 text-xs font-semibold text-forest hover:bg-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0 sm:px-2 sm:py-1 sm:text-[10px]"
              >
                Today
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
