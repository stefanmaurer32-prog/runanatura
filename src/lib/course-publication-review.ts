import type { CourseChapter, CourseLesson } from './course-curriculum';
import type { MaterialContent } from './runa-courses';

function orderChanged(previous: string[], current: string[]) {
  const oldIds = new Set(previous);
  const newIds = new Set(current);
  const retained = previous.filter(id => newIds.has(id));
  const reordered = current.filter(id => oldIds.has(id));
  return retained.some((id, index) => id !== reordered[index]);
}

function lessonIndex(chapters: CourseChapter[]) {
  return new Map(chapters.flatMap(chapter => chapter.lessons.map(lesson =>
    [lesson.id, { chapter, lesson }] as const
  )));
}

function lessonFields(previous: CourseLesson, current: CourseLesson) {
  return [
    previous.title !== current.title && 'Titel',
    previous.minutes !== current.minutes && 'Lernzeit',
    previous.text !== current.text && 'Lektionstext',
    previous.exercise !== current.exercise && 'Praxisübung',
    JSON.stringify(previous.blocks ?? []) !== JSON.stringify(current.blocks ?? []) && 'Inhaltsblöcke'
  ].filter((field): field is string => Boolean(field));
}

export function coursePublicationReview(previous: MaterialContent, current: MaterialContent) {
  const changes: { key: string; text: string }[] = [];
  const add = (key: string, text: string) => changes.push({ key, text });
  const fields = [
    previous.title !== current.title && 'Titel',
    previous.summary !== current.summary && 'Kurzbeschreibung',
    previous.text !== current.text && 'Einführung oder Inhalt',
    previous.workbook !== current.workbook && 'Lernformat',
    (previous.chapters === null) !== (current.chapters === null) && 'Kursstruktur',
    previous.details.coverImage !== current.details.coverImage && 'Titelbild',
    previous.details.audience !== current.details.audience && 'Zielgruppe',
    previous.details.prerequisites !== current.details.prerequisites && 'Voraussetzungen',
    previous.details.introVideo !== current.details.introVideo && 'Einführungsvideo',
    previous.details.linkedWorkbook !== current.details.linkedWorkbook && 'Begleitendes Arbeitsbuch'
  ].filter(Boolean);
  if (fields.length) add('details', `Geänderte Angaben · ${fields.join(', ')}`);

  const oldChapters = previous.chapters ?? [];
  const newChapters = current.chapters ?? [];
  const oldChapterById = new Map(oldChapters.map(chapter => [chapter.id, chapter]));
  const newChapterById = new Map(newChapters.map(chapter => [chapter.id, chapter]));
  if (orderChanged(oldChapters.map(chapter => chapter.id), newChapters.map(chapter => chapter.id))) {
    add('chapter-order', 'Die Reihenfolge der Kapitel wurde geändert.');
  }

  for (const chapter of oldChapters) {
    if (!newChapterById.has(chapter.id)) add(`chapter-removed-${chapter.id}`, `Kapitel entfernt · ${chapter.title}`);
  }
  for (const chapter of newChapters) {
    const old = oldChapterById.get(chapter.id);
    if (!old) {
      add(`chapter-added-${chapter.id}`, `Neues Kapitel · ${chapter.title}`);
      continue;
    }
    if (old.title !== chapter.title) add(`chapter-name-${chapter.id}`, `Kapitel umbenannt · ${old.title} → ${chapter.title}`);
    if (orderChanged(old.lessons.map(lesson => lesson.id), chapter.lessons.map(lesson => lesson.id))) {
      add(`lesson-order-${chapter.id}`, `Reihenfolge der Lektionen geändert · ${chapter.title}`);
    }
  }

  const oldLessons = lessonIndex(oldChapters);
  const newLessons = lessonIndex(newChapters);
  for (const [id, entry] of oldLessons) {
    if (!newLessons.has(id)) add(`lesson-removed-${id}`, `Lektion entfernt · ${entry.chapter.title} / ${entry.lesson.title}`);
  }
  for (const [id, { chapter, lesson }] of newLessons) {
    const old = oldLessons.get(id);
    if (!old) {
      add(`lesson-added-${id}`, `Neue Lektion · ${chapter.title} / ${lesson.title}`);
      continue;
    }
    if (old.chapter.id !== chapter.id) {
      add(`lesson-moved-${id}`, `Lektion verschoben · ${lesson.title} (${old.chapter.title} → ${chapter.title})`);
    }
    const changed = lessonFields(old.lesson, lesson);
    if (changed.length) add(`lesson-edited-${id}`, `Lektion bearbeitet · ${chapter.title} / ${lesson.title} · ${changed.join(', ')}`);
  }

  return changes;
}
