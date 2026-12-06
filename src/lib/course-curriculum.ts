import { courseGapWorksheetText, readCourseGapText, type CourseGapText } from './course-gap-text';
import { plainCourseFormattedText } from './course-formatted-text';
import { menuUrl } from './site-navigation';
import { isAudioId, meditationInLibraryHref } from './meditation-format';

export const courseBlockKinds = {
  paragraph: 'Textabschnitt', heading: 'Zwischenüberschrift', quote: 'Zitat',
  info: 'Hinweis', reflection: 'Reflexionsfrage', goal: 'Persönliches Lernziel', checklist: 'Checkliste', divider: 'Trennlinie',
  image: 'Bild', gallery: 'Bildergalerie', table: 'Tabelle', scale: 'Bewertungsskala', video: 'Video', link: 'Link', document: 'PDF-Dokument', audio: 'Meditation aus der Audiothek', quiz: 'Selbstkontrollfrage', sequence: 'Reihenfolge', matching: 'Zuordnung', gapText: 'Lückentext', flashcard: 'Lernkarte'
} as const;

type BlockKind = keyof typeof courseBlockKinds;
export type CourseQuiz = { options: string[]; correctIndices: number[]; explanation: string };
export type CourseMatchPair = { term: string; answer: string };
export type CourseGalleryImage = { url: string; alt: string };
export type CourseScale = { steps: 5 | 10; lowLabel: string; highLabel: string };
export type CourseTable = { columns: string[]; rows: string[][]; fillable?: true; choices?: string[][] };
export type CourseBlock = { id: string; kind: BlockKind; text: string; url?: string; audioId?: string; quiz?: CourseQuiz; example?: string; transcript?: string; back?: string; format?: 'formatted'; images?: CourseGalleryImage[]; table?: CourseTable; scale?: CourseScale; sequence?: string; matching?: CourseMatchPair[]; gapText?: CourseGapText };
export type CourseLesson = { id: string; title: string; text: string; exercise: string; minutes: number | null; blocks?: CourseBlock[] };
export type CourseChapter = { id: string; title: string; lessons: CourseLesson[] };

export const courseLimits = { chapters: 12, lessonsPerChapter: 20, lessons: 60, title: 120, text: 8000, exercise: 3000 };
export const courseCurriculumByteLimit = 145000;

export function courseCurriculumBytes(serializedCurriculum: string) {
  return new TextEncoder().encode(serializedCurriculum).length;
}
export const courseBlockLimit = 12;
export const courseGalleryLimit = 6;
export const courseScaleLabelLimit = 80;
export const courseTableLimits = { columns: 4, rows: 12, heading: 80, cell: 300, choices: 10, choice: 80 };
export const courseReflectionExampleLimit = 1200;
export const courseVideoTranscriptLimit = 8000;
export const courseFlashcardBackLimit = 3000;
export const courseSequenceLimits = { minSteps: 2, maxSteps: 8, step: 240, input: 1927 };
export const courseMatchingLimits = { minPairs: 2, maxPairs: 8, label: 120 };
export const courseQuizLimits = { minOptions: 2, maxOptions: 6, question: 600, option: 240, explanation: 1200 };

export function courseBlockMaxLength(kind: BlockKind) {
  if (kind === 'quiz' || kind === 'flashcard' || kind === 'scale' || kind === 'sequence' || kind === 'matching' || kind === 'gapText') return courseQuizLimits.question;
  return kind === 'heading' || kind === 'image' || kind === 'gallery' || kind === 'table' || kind === 'video' || kind === 'link' || kind === 'document' ? courseLimits.title : 3000;
}

export function courseScaleValues(scale: CourseScale) {
  return Array.from({ length: scale.steps }, (_, index) => index + 1);
}

function readCourseScale(value: unknown): CourseScale | null {
  if (!value || typeof value !== 'object') return null;
  const { steps, lowLabel, highLabel } = value as Partial<CourseScale>;
  if (steps !== 5 && steps !== 10) return null;
  if (typeof lowLabel !== 'string' || typeof highLabel !== 'string' ||
      !lowLabel.trim() || !highLabel.trim() || lowLabel.length > courseScaleLabelLimit ||
      highLabel.length > courseScaleLabelLimit || /[\r\n]/.test(lowLabel + highLabel)) return null;
  return { steps, lowLabel: lowLabel.trim(), highLabel: highLabel.trim() };
}

export function createCourseTable(): CourseTable {
  return { columns: ['', ''], rows: [['', '']] };
}

function readCourseTable(value: unknown): CourseTable | null {
  if (!value || typeof value !== 'object') return null;
  const { columns, rows, fillable, choices } = value as Partial<CourseTable>;
  if (!Array.isArray(columns) || columns.length < 2 || columns.length > courseTableLimits.columns ||
      columns.some(column => typeof column !== 'string' || !column.trim() || column.length > courseTableLimits.heading || /[\r\n]/.test(column)) ||
      !Array.isArray(rows) || !rows.length || rows.length > courseTableLimits.rows ||
      rows.some(row => !Array.isArray(row) || row.length !== columns.length ||
        row.some(cell => typeof cell !== 'string' || cell.length > courseTableLimits.cell))) return null;
  let options: string[][] | undefined;
  if (choices !== undefined) {
    if (!Array.isArray(choices) || choices.length !== columns.length || choices.some(list => !Array.isArray(list) ||
      list.some(option => typeof option !== 'string' || /[\r\n]/.test(option)))) return null;
    options = choices.map(list => list.map(option => option.trim()).filter(Boolean));
    if (options.some(list => list.length === 1 || list.length > courseTableLimits.choices ||
      list.some(option => option.length > courseTableLimits.choice) ||
      new Set(list.map(option => option.normalize().toLowerCase())).size !== list.length)) return null;
  }
  return {
    columns: columns.map(column => column.trim()),
    rows: rows.map(row => row.map(cell => cell.trim())),
    ...(fillable === true && { fillable: true }),
    ...(options?.some(list => list.length) && { choices: options })
  };
}

export function createCourseQuiz(): CourseQuiz {
  return { options: ['', ''], correctIndices: [], explanation: '' };
}

export function duplicateCourseQuizOptions(options: string[]): Set<number> {
  const firstByValue = new Map<string, number>();
  const duplicates = new Set<number>();
  options.forEach((option, index) => {
    const normalized = option.trim().normalize().toLowerCase();
    if (!normalized) return;
    const first = firstByValue.get(normalized);
    if (first === undefined) firstByValue.set(normalized, index);
    else {
      duplicates.add(first);
      duplicates.add(index);
    }
  });
  return duplicates;
}

export function readCourseQuiz(value: unknown): CourseQuiz | null {
  if (!value || typeof value !== 'object') return null;
  const { options, correctIndex, correctIndices, explanation } = value as Partial<CourseQuiz> & { correctIndex?: number };
  const indices = correctIndices === undefined && typeof correctIndex === 'number' ? [correctIndex] : correctIndices;
  if (!Array.isArray(options) || options.length < courseQuizLimits.minOptions || options.length > courseQuizLimits.maxOptions ||
      !Array.isArray(indices) || !indices.length || indices.length > options.length ||
      new Set(indices).size !== indices.length ||
      Array.from(indices).some(index => typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= options.length) ||
      typeof explanation !== 'string' || explanation.length > courseQuizLimits.explanation) return null;
  if (options.some(option => typeof option !== 'string' || !option.trim() ||
      option.length > courseQuizLimits.option || /[\r\n]/.test(option))) return null;
  const trimmed = options.map(option => option.trim());
  if (duplicateCourseQuizOptions(trimmed).size > 0) return null;
  return { options: trimmed, correctIndices: [...indices].sort((a, b) => a - b), explanation: explanation.trim() };
}

export function courseSequenceSteps(value: unknown): string[] | null {
  if (typeof value !== 'string' || value.length > courseSequenceLimits.input) return null;
  const steps = courseChecklistItems(value);
  if (steps.length < courseSequenceLimits.minSteps || steps.length > courseSequenceLimits.maxSteps ||
      steps.some(step => step.length > courseSequenceLimits.step) || duplicateCourseQuizOptions(steps).size) return null;
  return steps;
}

export function readCourseMatching(value: unknown): CourseMatchPair[] | null {
  if (!Array.isArray(value) || value.length < courseMatchingLimits.minPairs ||
      value.length > courseMatchingLimits.maxPairs) return null;
  const pairs: CourseMatchPair[] = [];
  for (const pair of value) {
    const { term, answer } = pair ?? {};
    if (typeof term !== 'string' || typeof answer !== 'string' || !term.trim() || !answer.trim() ||
        term.length > courseMatchingLimits.label || answer.length > courseMatchingLimits.label ||
        /[\r\n]/.test(term + answer)) return null;
    pairs.push({ term: term.trim(), answer: answer.trim() });
  }
  if (duplicateCourseQuizOptions(pairs.map(pair => pair.term)).size ||
      duplicateCourseQuizOptions(pairs.map(pair => pair.answer)).size) return null;
  return pairs;
}

export function courseShuffledOrder(id: string, count: number) {
  const order = Array.from({ length: count }, (_, index) => index);
  let seed = Number.parseInt(id.slice(0, 8), 16);
  for (let index = count - 1; index > 0; index--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const other = seed % (index + 1);
    [order[index], order[other]] = [order[other], order[index]];
  }
  return order.every((step, index) => step === index) ? [...order.slice(1), ...order.slice(0, 1)] : order;
}

export function courseSelfCheckSolutions(lessons: CourseLesson[]) {
  return lessons.flatMap(lesson => (lesson.blocks ?? []).flatMap(block => {
    if (block.kind === 'flashcard' && block.back) {
      return [{ id: block.id, lesson: lesson.title, question: block.text, answers: [block.back], explanation: '' }];
    }
    if (block.kind === 'sequence') {
      const steps = courseSequenceSteps(block.sequence);
      return steps ? [{ id: block.id, lesson: lesson.title, question: block.text,
        answers: steps.map((step, index) => `${index + 1}. ${step}`), explanation: '' }] : [];
    }
    if (block.kind === 'gapText' && block.gapText) {
      return [{ id: block.id, lesson: lesson.title, question: block.text,
        answers: block.gapText.gaps.map((gap, index) => `Lücke ${index + 1} · ${gap.answer}`), explanation: '' }];
    }
    if (block.kind === 'matching' && block.matching) {
      return [{ id: block.id, lesson: lesson.title, question: block.text,
        answers: block.matching.map(pair => `${pair.term} → ${pair.answer}`), explanation: '' }];
    }
    if (block.kind !== 'quiz' || !block.quiz || !block.quiz.correctIndices.length) return [];
    const { options, correctIndices, explanation } = block.quiz;
    return [{ id: block.id, lesson: lesson.title, question: block.text, answers: correctIndices.map(index => options[index]), explanation }];
  }));
}

export function courseReflectionExamples(lessons: CourseLesson[]) {
  return lessons.flatMap(lesson => (lesson.blocks ?? []).flatMap(block =>
    block.kind === 'reflection' && block.example
      ? [{ id: block.id, lesson: lesson.title, question: block.text, example: block.example }]
      : []
  ));
}

export function courseChecklistItems(text: string) {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

export function courseTableText(title: string, table: CourseTable) {
  return [title, table.columns.join(' | '),
    ...table.rows.map(row => row.map(cell => cell.replace(/\r?\n/g, ' / ')).join(' | '))].join('\n');
}

export function courseBlockText(block: CourseBlock, audioTitles?: Map<string, string>) {
  switch (block.kind) {
    case 'paragraph': return block.format === 'formatted' ? plainCourseFormattedText(block.text) : block.text;
    case 'divider': return '---';
    case 'checklist': return courseChecklistItems(block.text).map(item => `[ ] ${item}`).join('\n');
    case 'quote': return `«${block.text}»`;
    case 'info':
    case 'goal':
    case 'reflection': return `${courseBlockKinds[block.kind]}\n${block.text}`;
    case 'video': return [block.text, block.url, block.transcript && `Transkript\n${block.transcript}`].filter(Boolean).join('\n');
    case 'scale': return block.scale ? [
      block.text, `1 · ${block.scale.lowLabel} / ${block.scale.steps} · ${block.scale.highLabel}`,
      courseScaleValues(block.scale).map(value => `[ ] ${value}`).join('  ')
    ].join('\n') : block.text;
    case 'table': return block.table ? courseTableText(block.text, block.table) : block.text;
    case 'gallery': return [block.text, ...(block.images ?? []).map(image => `${image.alt}\n${image.url}`)].join('\n');
    case 'image':
    case 'document':
    case 'link': return `${block.text}\n${block.url}`;
    case 'sequence': {
      const steps = courseSequenceSteps(block.sequence);
      return steps ? [courseBlockKinds.sequence, block.text, 'Trage die Position jedes Schritts ein.',
        ...courseShuffledOrder(block.id, steps.length).map(index => `___  ${steps[index]}`)].join('\n') : '';
    }
    case 'gapText': return block.gapText ? [
      courseBlockKinds.gapText, block.text, courseGapWorksheetText(block.gapText).trim()
    ].join('\n') : '';
    case 'matching': {
      const pairs = block.matching;
      return pairs ? [courseBlockKinds.matching, block.text, 'Trage zu jedem Begriff die Nummer der passenden Antwort ein.',
        ...pairs.map(pair => `___  ${pair.term}`), 'Antworten',
        ...courseShuffledOrder(block.id, pairs.length).map((index, position) => `${position + 1}. ${pairs[index].answer}`)
      ].join('\n') : '';
    }
    case 'flashcard': return `Lernkarte\n${block.text}`;
    case 'quiz': return block.quiz ? [
      courseBlockKinds.quiz, block.text,
      ...(block.quiz.correctIndices.length > 1 ? ['Wähle alle richtigen Antworten aus.'] : []),
      ...block.quiz.options.map(option => `[ ] ${option}`)
    ].join('\n') : '';
    case 'audio': {
      const title = block.audioId && audioTitles?.get(block.audioId);
      return title && block.audioId ? [title, block.text, meditationInLibraryHref(block.audioId)].filter(Boolean).join('\n') : '';
    }
    default: return block.text;
  }
}

export function selectCoursePrintChapters(chapters: CourseChapter[], { chapterId, lessonId }: {
  chapterId?: string | string[]; lessonId?: string | string[];
}) {
  if (chapterId !== undefined) {
    if (lessonId !== undefined || !isLessonId(chapterId)) return null;
    const chapter = chapters.find(item => item.id === chapterId && item.lessons.length > 0);
    return chapter ? [chapter] : null;
  }
  if (lessonId === undefined) return chapters;
  if (!isLessonId(lessonId)) return null;
  for (const chapter of chapters) {
    const lesson = chapter.lessons.find(item => item.id === lessonId);
    if (lesson) return [{ ...chapter, lessons: [lesson] }];
  }
  return null;
}

export function courseMaterialText({ title, introduction = [], chapters, audioTitles, showSolutions = true }: {
  title: string; introduction?: string[]; chapters: CourseChapter[];
  audioTitles?: Map<string, string>; showSolutions?: boolean;
}) {
  const parts = [title, ...introduction];
  for (const chapter of chapters) {
    parts.push(chapter.title);
    for (const lesson of chapter.lessons) {
      parts.push(lesson.title, lesson.text);
      parts.push(...(lesson.blocks ?? []).map(block => courseBlockText(block, audioTitles)));
      if (lesson.exercise) parts.push('Praxisübung', lesson.exercise);
    }
  }
  const solutions = showSolutions ? courseSelfCheckSolutions(chapters.flatMap(chapter => chapter.lessons)) : [];
  if (solutions.length > 0) {
    parts.push('Lösungen zur Selbstkontrolle', ...solutions.map(({ lesson, question, answers, explanation }) =>
      [lesson, question, ...answers.map(answer => `✓ ${answer}`), explanation].filter(Boolean).join('\n')));
  }
  const examples = showSolutions ? courseReflectionExamples(chapters.flatMap(chapter => chapter.lessons)) : [];
  if (examples.length > 0) {
    parts.push('Beispielimpulse zur Reflexion', ...examples.map(({ lesson, question, example }) =>
      [lesson, question, example].join('\n')));
  }
  return parts.filter(Boolean).join('\n\n');
}

export function courseStudyTime(lessons: CourseLesson[], completedIds?: ReadonlySet<string>) {
  let minutes = 0;
  let missingEstimate = false;
  for (const lesson of lessons) {
    if (completedIds?.has(lesson.id)) continue;
    if (lesson.minutes === null) missingEstimate = true;
    else minutes += lesson.minutes;
  }
  if (!minutes) return null;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  const duration = [hours ? `${hours} Std.` : '', remainder ? `${remainder} Min.` : ''].filter(Boolean).join(' ');
  return `${missingEstimate ? 'mind.' : 'ca.'} ${duration}`;
}

export function isCourseFullyCompleted(chapters: CourseChapter[] | null, completedLessons: string[]) {
  const lessons = chapters?.flatMap(chapter => chapter.lessons) ?? [];
  const completedIds = new Set(completedLessons);
  return lessons.length > 0 && lessons.every(lesson => completedIds.has(lesson.id));
}

export function nextRevisedCourseLesson(lessons: CourseLesson[], revised: Set<string>, current: string) {
  const index = lessons.findIndex(lesson => lesson.id === current);
  const isRevised = (lesson: CourseLesson) => revised.has(lesson.id);
  return lessons.slice(index + 1).find(isRevised) ?? lessons.slice(0, Math.max(index, 0)).find(isRevised);
}

export function courseDocuments(lessons: CourseLesson[]) {
  const documents = new Map<string, {
    url: string;
    title: string;
    lessons: Map<string, { id: string; title: string; labels: Set<string> }>;
  }>();
  for (const lesson of lessons) {
    for (const block of lesson.blocks ?? []) {
      if (block.kind !== 'document' || !block.url) continue;
      const document = documents.get(block.url) ?? { url: block.url, title: block.text, lessons: new Map() };
      const reference = document.lessons.get(lesson.id) ?? { id: lesson.id, title: lesson.title, labels: new Set<string>() };
      reference.labels.add(block.text);
      document.lessons.set(lesson.id, reference);
      documents.set(block.url, document);
    }
  }
  return [...documents.values()].map(({ url, title, lessons }) => ({
    url, title,
    lessons: [...lessons.values()].map(lesson => ({ ...lesson, labels: [...lesson.labels] }))
  }));
}

export function courseAudioIds(lessons: CourseLesson[]) {
  return [...new Set(lessons.flatMap(lesson => (lesson.blocks ?? [])
    .flatMap(block => block.kind === 'audio' && block.audioId ? [block.audioId] : [])))];
}

export function courseLink(value: unknown): value is string {
  return menuUrl(value) && !/^http:/i.test(value);
}

export function courseMediaUrl(value: unknown, kind: 'image' | 'video' | 'pdf'): value is string {
  if (!courseLink(value)) return false;
  if (kind === 'video' && !/\.mp4$/i.test(value)) return false;
  if (value.startsWith('/')) return kind !== 'pdf' && /^\/images\/[a-z0-9][a-z0-9._-]*\.(?:avif|png|jpe?g|webp|gif)$/i.test(value);
  const storage = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!storage) return false;
  const url = new URL(value);
  if (url.origin !== new URL(storage).origin) return false;
  if (kind === 'pdf') {
    return !url.search && !url.hash &&
      /^\/storage\/v1\/object\/public\/cms-media\/[a-z0-9][a-z0-9._-]*\.pdf$/i.test(url.pathname);
  }
  return url.pathname.startsWith('/storage/v1/object/public/cms-media/');
}

function readCourseGallery(value: unknown): CourseGalleryImage[] | null {
  if (!Array.isArray(value) || !value.length || value.length > courseGalleryLimit) return null;
  const images: CourseGalleryImage[] = [];
  const urls = new Set<string>();
  for (const image of value) {
    if (!image || !courseMediaUrl(image.url, 'image') || image.url.length > 1400 || urls.has(image.url) ||
        typeof image.alt !== 'string' || !image.alt.trim() || image.alt.length > courseLimits.title) return null;
    urls.add(image.url);
    images.push({ url: image.url, alt: image.alt.trim() });
  }
  return images;
}

export function isLessonId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
}

export function copyCourseBlock(block: CourseBlock): CourseBlock {
  return {
    ...block, id: crypto.randomUUID(),
    ...(block.gapText && { gapText: { gaps: block.gapText.gaps.map(gap => ({ ...gap })), tail: block.gapText.tail } }),
    ...(block.matching && { matching: block.matching.map(pair => ({ ...pair })) }),
    ...(block.scale && { scale: { ...block.scale } }),
    ...(block.table && { table: { ...block.table, columns: [...block.table.columns], rows: block.table.rows.map(row => [...row]),
      ...(block.table.choices && { choices: block.table.choices.map(list => [...list]) }) } }),
    ...(block.images && { images: block.images.map(image => ({ ...image })) }),
    ...(block.quiz && { quiz: { ...block.quiz, options: [...block.quiz.options], correctIndices: [...block.quiz.correctIndices] } })
  };
}

export function transferCourseBlock(chapters: CourseChapter[], sourceLessonId: string, targetLessonId: string,
  blockId: string, operation: 'copy' | 'move') {
  if (sourceLessonId === targetLessonId) return null;
  const lessons = chapters.flatMap(chapter => chapter.lessons);
  const source = lessons.find(lesson => lesson.id === sourceLessonId);
  const target = lessons.find(lesson => lesson.id === targetLessonId);
  const block = source?.blocks?.find(block => block.id === blockId);
  if (!source || !target || !block || (target.blocks?.length ?? 0) >= courseBlockLimit) return null;

  const transferred = operation === 'copy' ? copyCourseBlock(block) : block;
  return {
    blockId: transferred.id,
    chapters: chapters.map(chapter => ({
      ...chapter, lessons: chapter.lessons.map(lesson => {
        if (lesson.id === targetLessonId) return { ...lesson, blocks: [...(lesson.blocks ?? []), transferred] };
        if (operation === 'move' && lesson.id === sourceLessonId) {
          return { ...lesson, blocks: lesson.blocks?.filter(block => block.id !== blockId) };
        }
        return lesson;
      })
    }))
  };
}

export function copyCourseLesson(lesson: CourseLesson, title = lesson.title): CourseLesson {
  return {
    ...lesson, id: crypto.randomUUID(), title,
    ...(lesson.blocks && { blocks: lesson.blocks.map(copyCourseBlock) })
  };
}

export function copyCourseChapter(chapter: CourseChapter, title = chapter.title): CourseChapter {
  return { ...chapter, id: crypto.randomUUID(), title, lessons: chapter.lessons.map(lesson => copyCourseLesson(lesson)) };
}

function readCourseBlocks(value: unknown, usedIds: Set<string>): CourseBlock[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > courseBlockLimit) return null;
  const blocks: CourseBlock[] = [];
  for (const block of value) {
    if (!block || !isLessonId(block.id) || usedIds.has(block.id) ||
        typeof block.kind !== 'string' || !Object.hasOwn(courseBlockKinds, block.kind) ||
        typeof block.text !== 'string') return null;
    const kind: BlockKind = block.kind;
    const text = block.text.trim();
    if (block.text.length > courseBlockMaxLength(kind) || (kind === 'divider' ? text !== '' : kind !== 'audio' && !text)) return null;
    if (kind === 'audio' && !isAudioId(block.audioId)) return null;
    if (kind === 'checklist' && courseChecklistItems(text).length > 20) return null;
    const quiz = kind === 'quiz' ? readCourseQuiz(block.quiz) : null;
    if (kind === 'quiz' && !quiz) return null;
    if (kind === 'reflection' && block.example !== undefined &&
        (typeof block.example !== 'string' || block.example.length > courseReflectionExampleLimit)) return null;
    const example = kind === 'reflection' ? block.example?.trim() : undefined;
    if (kind === 'video' && block.transcript !== undefined &&
        (typeof block.transcript !== 'string' || block.transcript.length > courseVideoTranscriptLimit)) return null;
    const transcript = kind === 'video' ? block.transcript?.trim() : undefined;
    if (kind === 'flashcard' && (typeof block.back !== 'string' || !block.back.trim() ||
        block.back.length > courseFlashcardBackLimit)) return null;
    const back = kind === 'flashcard' ? block.back.trim() : undefined;
    const sequence = kind === 'sequence' ? courseSequenceSteps(block.sequence) : null;
    if (kind === 'sequence' && !sequence) return null;
    const gapText = kind === 'gapText' ? readCourseGapText(block.gapText) : null;
    if (kind === 'gapText' && !gapText) return null;
    const matching = kind === 'matching' ? readCourseMatching(block.matching) : null;
    if (kind === 'matching' && !matching) return null;
    const scale = kind === 'scale' ? readCourseScale(block.scale) : null;
    if (kind === 'scale' && !scale) return null;
    const table = kind === 'table' ? readCourseTable(block.table) : null;
    if (kind === 'table' && !table) return null;
    const images = kind === 'gallery' ? readCourseGallery(block.images) : null;
    if (kind === 'gallery' && !images) return null;
    const usesUrl = kind === 'image' || kind === 'video' || kind === 'link' || kind === 'document';
    if ((kind === 'image' || kind === 'video') && !courseMediaUrl(block.url, kind)) return null;
    if (kind === 'link' && !courseLink(block.url)) return null;
    if (kind === 'document' && !courseMediaUrl(block.url, 'pdf')) return null;
    usedIds.add(block.id);
    blocks.push({ id: block.id, kind, text, ...(usesUrl && { url: block.url }),
      ...(kind === 'audio' && { audioId: block.audioId }), ...(quiz && { quiz }), ...(example && { example }), ...(transcript && { transcript }), ...(back && { back }),
      ...(sequence && { sequence: sequence.join('\n') }), ...(matching && { matching }), ...(gapText && { gapText }), ...(scale && { scale }), ...(table && { table }), ...(images && { images }), ...(kind === 'paragraph' && block.format === 'formatted' && { format: 'formatted' }) });
  }
  return blocks;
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
        || typeof lesson.text !== 'string' || lesson.text.length > courseLimits.text
        || typeof lesson.exercise !== 'string' || lesson.exercise.length > courseLimits.exercise
        || (lesson.minutes !== null && (!Number.isInteger(lesson.minutes) || lesson.minutes < 1 || lesson.minutes > 600))) return null;
      usedIds.add(lesson.id);
      const blocks = readCourseBlocks(lesson.blocks, usedIds);
      if (!blocks || (!lesson.text.trim() && !blocks.some(block => block.kind !== 'divider'))) return null;
      lessons.push({ id: lesson.id, title: lesson.title.trim(), text: lesson.text.trim(), exercise: lesson.exercise.trim(), minutes: lesson.minutes,
        ...(blocks.length > 0 && { blocks }) });
      lessonCount++;
      if (lessonCount > courseLimits.lessons) return null;
    }
    chapters.push({ id: chapter.id, title: chapter.title.trim(), lessons });
  }
  return chapters;
}
