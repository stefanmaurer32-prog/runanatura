import { courseLimits, courseLink, courseMediaUrl, isLessonId } from './course-curriculum';

export type CourseDetails = {
  coverImage?: string;
  audience?: string;
  prerequisites?: string;
  introVideo?: string;
  linkedWorkbook?: string;
  previewTitle?: string;
  previewText?: string;
  offerHighlights?: string;
  offerFlow?: string;
};

export const courseDetailLimits = {
  coverImage: 1400, audience: 600, prerequisites: 600, introVideo: 1400, linkedWorkbook: 36,
  previewTitle: courseLimits.title, previewText: courseLimits.text, offerHighlights: 1200, offerFlow: 1600
};
export const courseOfferHighlightLimits = { count: 6, line: 160 };

export function readCourseOfferHighlights(text: string) {
  const lines = text.split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean);
  return lines.length <= courseOfferHighlightLimits.count &&
    lines.every(line => line.length <= courseOfferHighlightLimits.line) ? lines : null;
}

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
    if (field === 'offerHighlights') {
      const highlights = readCourseOfferHighlights(text);
      if (!highlights) return null;
      details.offerHighlights = highlights.join('\n');
    } else details[field] = text;
  }
  if (Boolean(details.previewTitle) !== Boolean(details.previewText)) return null;
  return details;
}
