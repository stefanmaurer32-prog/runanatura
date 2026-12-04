export type CourseLesson = { id: string; title: string; text: string; exercise: string; minutes: number | null };
export type CourseChapter = { id: string; title: string; lessons: CourseLesson[] };

export const courseLimits = { chapters: 12, lessonsPerChapter: 20, lessons: 60, title: 120, text: 8000, exercise: 3000 };

export function isLessonId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
}

export function readCourseCurriculum(value: unknown): CourseChapter[] | null {
  if (!Array.isArray(value) || value.length > courseLimits.chapters) return null;
  const chapters: CourseChapter[] = [];
  const usedIds = new Set<string>();
  let lessonCount = 0;

  for (const chapter of value) {
    if (!chapter || !isLessonId(chapter.id) || usedIds.has(chapter.id)
      || typeof chapter.title !== 'string' || !chapter.title.trim() || chapter.title.length > courseLimits.title
      || !Array.isArray(chapter.lessons) || chapter.lessons.length > courseLimits.lessonsPerChapter) return null;
    usedIds.add(chapter.id);
    const lessons: CourseLesson[] = [];
    for (const lesson of chapter.lessons) {
      if (!lesson || !isLessonId(lesson.id) || usedIds.has(lesson.id)
        || typeof lesson.title !== 'string' || !lesson.title.trim() || lesson.title.length > courseLimits.title
        || typeof lesson.text !== 'string' || !lesson.text.trim() || lesson.text.length > courseLimits.text
        || typeof lesson.exercise !== 'string' || lesson.exercise.length > courseLimits.exercise
        || (lesson.minutes !== null && (!Number.isInteger(lesson.minutes) || lesson.minutes < 1 || lesson.minutes > 600))) return null;
      usedIds.add(lesson.id);
      lessons.push({ id: lesson.id, title: lesson.title.trim(), text: lesson.text.trim(), exercise: lesson.exercise.trim(), minutes: lesson.minutes });
      lessonCount++;
      if (lessonCount > courseLimits.lessons) return null;
    }
    chapters.push({ id: chapter.id, title: chapter.title.trim(), lessons });
  }
  return chapters;
}
