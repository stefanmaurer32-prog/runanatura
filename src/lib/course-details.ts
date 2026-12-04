import { courseLink, courseMediaUrl, isLessonId } from './course-curriculum';

export type CourseDetails = {
  coverImage?: string;
  audience?: string;
  prerequisites?: string;
  introVideo?: string;
  linkedWorkbook?: string;
};

export const courseDetailLimits = { coverImage: 1400, audience: 600, prerequisites: 600, introVideo: 1400, linkedWorkbook: 36 };

export function readCourseDetails(value: unknown): CourseDetails | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const details: CourseDetails = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!Object.hasOwn(courseDetailLimits, key) || typeof raw !== 'string') return null;
    const field = key as keyof CourseDetails;
    const text = raw.trim();
    if (!text) continue;
    if (text.length > courseDetailLimits[field]) return null;
    if (field === 'coverImage' && !courseMediaUrl(text, 'image')) return null;
    if (field === 'introVideo' && !courseLink(text)) return null;
    if (field === 'linkedWorkbook' && !isLessonId(text)) return null;
    details[field] = text;
  }
  return details;
}
