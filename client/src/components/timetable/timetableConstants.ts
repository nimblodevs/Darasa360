import type {
  TeacherAvailabilityType,
  TimetablePeriodType,
  TimetableRoomType,
  WeekdayKey,
} from '@/types/types';

export const WEEKDAY_OPTIONS: Array<{ value: WeekdayKey; label: string; short: string }> = [
  { value: 'MONDAY', label: 'Monday', short: 'Mon' },
  { value: 'TUESDAY', label: 'Tuesday', short: 'Tue' },
  { value: 'WEDNESDAY', label: 'Wednesday', short: 'Wed' },
  { value: 'THURSDAY', label: 'Thursday', short: 'Thu' },
  { value: 'FRIDAY', label: 'Friday', short: 'Fri' },
  { value: 'SATURDAY', label: 'Saturday', short: 'Sat' },
];

export const WEEKDAY_LABELS: Record<string, string> = Object.fromEntries(
  WEEKDAY_OPTIONS.map((d) => [d.value, d.label])
);

export const PERIOD_TYPES: Array<{ value: TimetablePeriodType; label: string }> = [
  { value: 'LESSON', label: 'Lesson' },
  { value: 'BREAK', label: 'Break' },
  { value: 'LUNCH', label: 'Lunch' },
  { value: 'ASSEMBLY', label: 'Assembly' },
  { value: 'GAMES', label: 'Games / Co-curricular' },
];

export const ROOM_TYPES: Array<{ value: TimetableRoomType; label: string }> = [
  { value: 'CLASSROOM', label: 'Classroom' },
  { value: 'LAB', label: 'Science Lab' },
  { value: 'ICT', label: 'ICT / Computer Lab' },
  { value: 'HALL', label: 'Hall / Auditorium' },
  { value: 'LIBRARY', label: 'Library' },
  { value: 'FIELD', label: 'Sports Field' },
];

export const AVAILABILITY_OPTIONS: Array<{ value: TeacherAvailabilityType; label: string }> = [
  { value: 'AVAILABLE', label: 'Available' },
  { value: 'PREFERRED_OFF', label: 'Preferred Off' },
  { value: 'UNAVAILABLE', label: 'Unavailable' },
];

export function formatTimeRange(startTime?: string | null, endTime?: string | null): string {
  const s = String(startTime || '').slice(0, 5);
  const e = String(endTime || '').slice(0, 5);
  return s && e ? `${s}–${e}` : s || e || '';
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
