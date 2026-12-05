import { courseBlockKinds, type CourseBlock, type CourseChapter, type CourseLesson } from './course-curriculum';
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

type ComparableField = [label: string, previous: string | undefined, current: string | undefined];

function changedFields(fields: ComparableField[]) {
  return fields.filter(([, previous, current]) => (previous || undefined) !== (current || undefined))
    .map(([label, previous, current]) => ({ label, previous, current }));
}

function lessonFields(previous: CourseLesson, current: CourseLesson) {
  const duration = (minutes: number | null) => minutes === null ? undefined : `${minutes} Min.`;
  return changedFields([
    ['Titel', previous.title, current.title],
    ['Lernzeit', duration(previous.minutes), duration(current.minutes)],
    ['Lektionstext', previous.text, current.text],
    ['Praxisübung', previous.exercise, current.exercise]
  ]);
}

function materialFields(previous: MaterialContent, current: MaterialContent) {
  const format = (material: MaterialContent) => material.workbook ? 'Arbeitsbuch' : 'Kurs';
  const structure = (material: MaterialContent) => material.chapters === null ? 'Freitext' : 'Kapitel und Lektionen';
  return changedFields([
    ['Titel', previous.title, current.title],
    ['Kurzbeschreibung', previous.summary, current.summary],
    ['Einführung oder Inhalt', previous.text, current.text],
    ['Lernformat', format(previous), format(current)],
    ['Kursstruktur', structure(previous), structure(current)],
    ['Titelbild', previous.details.coverImage, current.details.coverImage],
    ['Zielgruppe', previous.details.audience, current.details.audience],
    ['Voraussetzungen', previous.details.prerequisites, current.details.prerequisites],
    ['Einführungsvideo', previous.details.introVideo, current.details.introVideo],
    ['Begleitendes Arbeitsbuch', previous.details.linkedWorkbook, current.details.linkedWorkbook],
    ['Leistungen im Angebot', previous.details.offerHighlights, current.details.offerHighlights],
    ['Ablauf im Angebot', previous.details.offerFlow, current.details.offerFlow],
    ['Titel der Lektionsprobe', previous.details.previewTitle, current.details.previewTitle],
    ['Text der Lektionsprobe', previous.details.previewText, current.details.previewText]
  ]);
}

type BlockLocation = { block: CourseBlock; lesson: CourseLesson; chapter: CourseChapter };
type ReviewEntry = { key: string; text: string };
type CourseChange = ReviewEntry & {
  lessonId?: string;
  previousLessonId?: string;
  blocks?: ReviewEntry[];
  fields?: ReturnType<typeof changedFields>;
};

function blockIndex(chapters: CourseChapter[]) {
  const index = new Map<string, BlockLocation>();
  for (const chapter of chapters) {
    for (const lesson of chapter.lessons) {
      for (const block of lesson.blocks ?? []) index.set(block.id, { block, lesson, chapter });
    }
  }
  return index;
}

function blockLabel(block: CourseBlock) {
  const text = Array.from(block.text.trim().replace(/\s+/g, ' '));
  const excerpt = text.length > 80 ? `${text.slice(0, 80).join('')}…` : text.join('');
  return excerpt ? `${courseBlockKinds[block.kind]} «${excerpt}»` : courseBlockKinds[block.kind];
}

function reviewLessonBlocks(previous: CourseLesson | undefined, current: CourseLesson,
  oldBlocks: Map<string, BlockLocation>, newBlocks: Map<string, BlockLocation>) {
  const changes: ReviewEntry[] = [];
  const before = previous?.blocks ?? [];
  const after = current.blocks ?? [];
  for (const block of before) {
    if (!newBlocks.has(block.id)) changes.push({ key: `removed-${block.id}`, text: `Entfernt · ${blockLabel(block)}` });
  }
  for (const block of after) {
    const old = oldBlocks.get(block.id);
    if (!old) {
      if (previous) changes.push({ key: `added-${block.id}`, text: `Hinzugefügt · ${blockLabel(block)}` });
      continue;
    }
    if (old.lesson.id !== current.id) {
      changes.push({ key: `moved-${block.id}`, text: `Verschoben aus ${old.chapter.title} / ${old.lesson.title} · ${blockLabel(block)}` });
    }
    if (old.block.kind !== block.kind) {
      changes.push({ key: `kind-${block.id}`, text: `Typ geändert · ${blockLabel(old.block)} → ${blockLabel(block)}` });
    } else if (JSON.stringify(old.block) !== JSON.stringify(block)) {
      changes.push({ key: `edited-${block.id}`, text: `Bearbeitet · ${blockLabel(block)}` });
    }
  }
  if (orderChanged(before.map(block => block.id), after.map(block => block.id))) {
    changes.push({ key: 'block-order', text: 'Reihenfolge der Inhaltsblöcke geändert' });
  }
  return changes;
}

export function coursePublicationReview(previous: MaterialContent, current: MaterialContent) {
  const changes: CourseChange[] = [];
  const add = (key: string, text: string, details?: Omit<CourseChange, keyof ReviewEntry>) =>
    changes.push({ key, text, ...details });
  const fields = materialFields(previous, current);
  if (fields.length) add('details', `Geänderte Angaben · ${fields.map(field => field.label).join(', ')}`, { fields });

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
  const oldBlocks = blockIndex(oldChapters);
  const newBlocks = blockIndex(newChapters);
  for (const [id, entry] of oldLessons) {
    if (!newLessons.has(id)) add(`lesson-removed-${id}`, `Lektion entfernt · ${entry.chapter.title} / ${entry.lesson.title}`, { previousLessonId: id });
  }
  for (const [id, { chapter, lesson }] of newLessons) {
    const old = oldLessons.get(id);
    const blocks = reviewLessonBlocks(old?.lesson, lesson, oldBlocks, newBlocks);
    const lessonDetails = { lessonId: id, ...(old && { previousLessonId: id }), ...(blocks.length > 0 && { blocks }) };
    if (!old) {
      add(`lesson-added-${id}`, `Neue Lektion · ${chapter.title} / ${lesson.title}`, lessonDetails);
      continue;
    }
    if (old.chapter.id !== chapter.id) {
      add(`lesson-moved-${id}`, `Lektion verschoben · ${lesson.title} (${old.chapter.title} → ${chapter.title})`, { lessonId: id, previousLessonId: id });
    }
    const fields = lessonFields(old.lesson, lesson);
    const changed = fields.map(field => field.label);
    if (blocks.length > 0) changed.push('Inhaltsblöcke');
    if (changed.length) {
      add(`lesson-edited-${id}`, `Lektion bearbeitet · ${chapter.title} / ${lesson.title} · ${changed.join(', ')}`,
        { ...lessonDetails, ...(fields.length > 0 && { fields }) });
    }
  }

  return changes;
}
