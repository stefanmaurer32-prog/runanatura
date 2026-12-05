import { calendarDateKey, formatCalendarDay } from './zurich-calendar';

export type CourseAccessWindow = { starts_on: string; ends_on: string };

export function readCourseAccessDate(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

export function readCourseAccessWindow(from: unknown, to: unknown, today = calendarDateKey(new Date())): CourseAccessWindow | null {
  const start = readCourseAccessDate(from);
  const end = readCourseAccessDate(to);
  return start && end && start <= end && end >= today ? { starts_on: start, ends_on: end } : null;
}

export function courseAccessWindowStatus(window: CourseAccessWindow, today = calendarDateKey(new Date())) {
  return window.starts_on > today ? 'Geplant' : window.ends_on < today ? 'Abgelaufen' : 'Aktiv';
}

export function courseAccessWindowText(window: CourseAccessWindow) {
  if (window.starts_on === window.ends_on) return formatCalendarDay(window.starts_on);
  return `${formatCalendarDay(window.starts_on)} bis einschliesslich ${formatCalendarDay(window.ends_on)}`;
}
