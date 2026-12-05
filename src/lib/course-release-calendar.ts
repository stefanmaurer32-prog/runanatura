import type { CourseReleaseSchedule } from './runa-courses';
import { calendarTimestamp, escapeCalendarText, serializeCalendar } from './i-calendar';

export function isUpcomingCourseRelease(schedule: CourseReleaseSchedule, now: number) {
  return !schedule.failed_at && Date.parse(schedule.release_at) > now;
}

export function compareCourseRelease(a: CourseReleaseSchedule, b: CourseReleaseSchedule) {
  return Date.parse(a.release_at) - Date.parse(b.release_at) || a.slug.localeCompare(b.slug, 'de-CH');
}

export function courseReleaseTitle(schedule: CourseReleaseSchedule, titles: ReadonlyMap<number, { slug: string; title: string }> | null) {
  const version = titles?.get(schedule.version_id);
  return version?.slug === schedule.slug ? version.title : `Fassung ${schedule.version_id}`;
}

export function courseReleaseCalendar(schedules: CourseReleaseSchedule[], titles: ReadonlyMap<number, { slug: string; title: string }>, now: Date) {
  const pending = schedules.filter(schedule => isUpcomingCourseRelease(schedule, now.getTime())).sort(compareCourseRelease);
  if (!pending.length) return null;
  const stamp = calendarTimestamp(now);

  return serializeCalendar('-//Runa Natura//Lernwelt Freigaben//DE', pending.map(schedule => [
    `UID:runa-freigabe-${escapeCalendarText(schedule.slug)}-${schedule.version_id}@runanatura.ch`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${calendarTimestamp(new Date(schedule.release_at))}`,
    `SUMMARY:${escapeCalendarText(`Freigabe: ${courseReleaseTitle(schedule, titles)}`)}`,
    'STATUS:TENTATIVE',
    'TRANSP:TRANSPARENT',
    'CLASS:PRIVATE'
  ]));
}
