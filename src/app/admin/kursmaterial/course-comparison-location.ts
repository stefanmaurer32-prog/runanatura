import { isLessonId } from '../../../lib/course-curriculum';

export type CourseComparison = 'freigabe' | 'planung' | 'verlauf';
export type CourseComparisonLocation = { comparison: CourseComparison; change: string };

export function readCourseComparisonLocation(value: unknown): CourseComparisonLocation | null {
  if (typeof value !== 'string') return null;
  const [comparison, change, extra] = value.split(':', 3);
  if (extra !== undefined || (comparison !== 'freigabe' && comparison !== 'planung' && comparison !== 'verlauf')) return null;
  const lesson = /^lesson-(?:added|removed|moved|edited)-(.+)$/.exec(change ?? '')?.[1];
  return isLessonId(lesson) ? { comparison, change } : null;
}

export function courseComparisonRowId(comparison: CourseComparison, change: string) {
  return `vergleich-${comparison}-${change}`;
}
