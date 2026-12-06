import { courseBlockKinds, courseBlockLimit, courseLimits, courseMatchingLimits, isLessonId } from './course-curriculum';
import { readCourseGapText } from './course-gap-text';
import type { MaterialContent } from './runa-courses';

type StoredDraft = { revision: number; content: MaterialContent };
const optionalText = ['url', 'audioId', 'example', 'transcript', 'back', 'sequence'];
const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));
const isString = (value: unknown): value is string => typeof value === 'string';

function isEditableBlock(value: unknown) {
  if (!isRecord(value) || !isLessonId(value.id) || !isString(value.kind) ||
      !Object.hasOwn(courseBlockKinds, value.kind) || !isString(value.text) ||
      optionalText.some(field => value[field] !== undefined && !isString(value[field]))) return false;
  const { quiz, images, table, scale, matching, gapText } = value;
  if (gapText !== undefined && !readCourseGapText(gapText, true)) return false;
  if (matching !== undefined && (!Array.isArray(matching) || matching.length < courseMatchingLimits.minPairs ||
      matching.length > courseMatchingLimits.maxPairs ||
      !matching.every(pair => isRecord(pair) && isString(pair.term) && isString(pair.answer)))) return false;
  if (quiz !== undefined && (!isRecord(quiz) || !Array.isArray(quiz.options) || !quiz.options.every(isString) ||
      !Array.isArray(quiz.correctIndices) || !quiz.correctIndices.every(Number.isInteger) || !isString(quiz.explanation))) return false;
  if (images !== undefined && (!Array.isArray(images) ||
      !images.every(image => isRecord(image) && isString(image.url) && isString(image.alt)))) return false;
  if (table !== undefined && (!isRecord(table) || !Array.isArray(table.columns) || !table.columns.every(isString) ||
      !Array.isArray(table.rows) || !table.rows.every(row => Array.isArray(row) && row.every(isString)) ||
      (table.choices !== undefined && (!Array.isArray(table.choices) ||
        !table.choices.every(list => Array.isArray(list) && list.every(isString)))))) return false;
  return scale === undefined || (isRecord(scale) && (scale.steps === 5 || scale.steps === 10) &&
    isString(scale.lowLabel) && isString(scale.highLabel));
}

function isEditableDraft(value: unknown): value is MaterialContent {
  if (!isRecord(value) || !isString(value.title) || !isString(value.summary) || !isString(value.text) ||
      typeof value.workbook !== 'boolean' || !isRecord(value.details) ||
      !Object.values(value.details).every(isString)) return false;
  if (value.chapters === null) return true;
  if (!Array.isArray(value.chapters) || value.chapters.length > courseLimits.chapters) return false;
  return value.chapters.every(chapter => isRecord(chapter) && isLessonId(chapter.id) && isString(chapter.title) &&
    Array.isArray(chapter.lessons) && chapter.lessons.length <= courseLimits.lessonsPerChapter &&
    chapter.lessons.every((lesson: unknown) => isRecord(lesson) && isLessonId(lesson.id) && isString(lesson.title) &&
      isString(lesson.text) && isString(lesson.exercise) && (lesson.minutes === null || Number.isFinite(lesson.minutes)) &&
      (lesson.blocks === undefined || (Array.isArray(lesson.blocks) && lesson.blocks.length <= courseBlockLimit &&
        lesson.blocks.every(isEditableBlock)))));
}

function parseStoredDraft(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}

function validateStoredDraft(value: Record<string, unknown> | null): StoredDraft | null {
  if (!value || typeof value.revision !== 'number' || !Number.isSafeInteger(value.revision) ||
      value.revision < 1 || !isEditableDraft(value.content)) return null;
  return { revision: value.revision, content: value.content };
}

export function readCourseDraftRecovery(raw: string | null): StoredDraft | null {
  return validateStoredDraft(parseStoredDraft(raw));
}

export function writeCourseDraftBackup(slug: string, revision: number, content: MaterialContent) {
  return JSON.stringify({ format: 'runa-course-draft-v1', slug, revision, content }, null, 2);
}

export function readCourseDraftBackup(raw: string, slug: string, revision: number): MaterialContent | null {
  const value = parseStoredDraft(raw);
  if (value?.format !== 'runa-course-draft-v1' || value.slug !== slug || value.revision !== revision) return null;
  return validateStoredDraft(value)?.content ?? null;
}
