import { isDeepStrictEqual } from 'node:util';

function lessonIndex(curriculum: unknown) {
  const lessons = new Map<string, { title: string; value: object }>();
  if (!Array.isArray(curriculum)) return lessons;

  for (const chapter of curriculum) {
    if (!Array.isArray(chapter?.lessons)) continue;
    for (const lesson of chapter.lessons) {
      if (typeof lesson?.id !== 'string' || typeof lesson.title !== 'string') continue;
      lessons.set(lesson.id, { title: lesson.title, value: lesson });
    }
  }
  return lessons;
}

type LessonReference = { id: string; title: string };

export function courseLessonProgressImpact(previous: unknown, current: unknown) {
  const before = lessonIndex(previous);
  const after = lessonIndex(current);
  const added: LessonReference[] = [];
  const changed: LessonReference[] = [];
  const removed: LessonReference[] = [];
  let retained = 0;

  // Match runa_course_lesson_hash by comparing the stored lesson rather than
  // the lesson normalised by the editor. Its chapter and position are irrelevant.
  for (const [id, lesson] of after) {
    const old = before.get(id);
    if (!old) added.push({ id, title: lesson.title });
    else if (!isDeepStrictEqual(old.value, lesson.value)) changed.push({ id, title: lesson.title });
    else retained++;
  }
  for (const [id, lesson] of before) {
    if (!after.has(id)) removed.push({ id, title: lesson.title });
  }

  return { added, changed, removed, retained };
}
