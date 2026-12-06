import { courseMediaUrl, type CourseBlock, type CourseChapter } from './course-curriculum';
import type { CourseDetails } from './course-details';
import { isAudioId } from './meditation-format';

export const courseFileTypes = {
  document: { mime: 'application/pdf', label: 'PDF', picker: 'pdf' },
  video: { mime: 'video/mp4', label: 'Video', picker: 'video' },
  image: { label: 'Bild', picker: 'image' }
} as const;

type CourseFileKind = Exclude<keyof typeof courseFileTypes, 'image'>;

type CourseMediaUsage = {
  blockId: string;
  lessonId: string;
  lesson: string;
  chapter: string;
  label: string;
};

export type CourseFileReference = {
  kind: CourseFileKind;
  url: string;
  usages: CourseMediaUsage[];
};

type CourseImageReference = { kind: 'image'; url: string; usages: CourseMediaUsage[] };

export const coursePageMediaLabels = { coverImage: 'Titelbild', introVideo: 'Einführungsvideo' } as const;
export type CoursePageMediaField = keyof typeof coursePageMediaLabels;
export type CourseMediaReviewScope = { kind: 'planung' | 'verlauf'; id: number }
  | { kind: 'veroeffentlicht'; publishedAt: string };
export type CourseDraftFileReference = (CourseFileReference | CourseImageReference) & { pageFields: CoursePageMediaField[] };

export function coursePageMediaReferences(details: CourseDetails) {
  const references: { kind: 'image' | 'video'; url: string; field: CoursePageMediaField }[] = [];
  const cover = courseLibraryImageUrl(details.coverImage);
  if (cover) references.push({ kind: 'image', url: cover, field: 'coverImage' });
  if (courseMediaUrl(details.introVideo, 'video')) {
    references.push({ kind: 'video', url: details.introVideo, field: 'introVideo' });
  }
  return references;
}

export function courseFileReferences(chapters: CourseChapter[]): CourseFileReference[] {
  const references: Record<CourseFileKind, Map<string, CourseFileReference>> = {
    document: new Map(), video: new Map()
  };
  for (const chapter of chapters) {
    for (const lesson of chapter.lessons) {
      for (const block of lesson.blocks ?? []) {
        if ((block.kind !== 'document' && block.kind !== 'video') || !block.url) continue;
        const { kind, url } = block;
        const existing = references[kind].get(url);
        const usage = { blockId: block.id, lessonId: lesson.id, lesson: lesson.title, chapter: chapter.title, label: block.text };
        if (existing) existing.usages.push(usage);
        else references[kind].set(url, { kind, url, usages: [usage] });
      }
    }
  }
  return [...references.document.values(), ...references.video.values()];
}

export function courseLibraryImageUrl(value: unknown) {
  if (!courseMediaUrl(value, 'image') || value.startsWith('/')) return null;
  const url = new URL(value);
  url.search = '';
  url.hash = '';
  return url.href;
}

export function courseImageReferences(chapters: CourseChapter[]) {
  const references = new Map<string, CourseImageReference>();
  for (const chapter of chapters) {
    for (const lesson of chapter.lessons) {
      for (const block of lesson.blocks ?? []) {
        const images = block.kind === 'gallery' ? block.images ?? []
          : block.kind === 'image' ? [{ url: block.url, alt: block.text }] : [];
        for (const image of images) {
          const url = courseLibraryImageUrl(image.url);
          if (!url) continue;
          const usage = { blockId: block.id, lessonId: lesson.id, lesson: lesson.title, chapter: chapter.title, label: image.alt };
          const existing = references.get(url);
          if (!existing) references.set(url, { kind: 'image', url, usages: [usage] });
          else if (!existing.usages.some(item => item.blockId === usage.blockId)) existing.usages.push(usage);
        }
      }
    }
  }
  return [...references.values()];
}

export function courseDraftFileReferences(chapters: CourseChapter[], coursePage?: CourseDetails, includeImages = true) {
  const files = [...courseFileReferences(chapters), ...(includeImages ? courseImageReferences(chapters) : [])];
  const references = new Map<string, CourseDraftFileReference>();
  for (const file of files) references.set(`${file.kind}:${file.url}`, { ...file, pageFields: [] });
  for (const { kind, url, field } of coursePage ? coursePageMediaReferences(coursePage) : []) {
    const key = `${kind}:${url}`;
    const existing = references.get(key);
    if (existing) existing.pageFields.push(field);
    else references.set(key, { kind, url, usages: [], pageFields: [field] });
  }
  return [...references.values()];
}

export function courseImageReplacementConflicts(chapters: CourseChapter[], sourceUrl: string, replacement: string) {
  const replacementIdentity = courseLibraryImageUrl(replacement) ?? replacement;
  return chapters.some(chapter => chapter.lessons.some(lesson => lesson.blocks?.some(block => {
    if (block.kind !== 'gallery' || !block.images) return false;
    let replacements = 0;
    let alreadyUsed = false;
    for (const image of block.images) {
      const imageIdentity = courseLibraryImageUrl(image.url) ?? image.url;
      if (imageIdentity === sourceUrl) replacements++;
      else if (imageIdentity === replacementIdentity) alreadyUsed = true;
    }
    return replacements > 1 || (replacements === 1 && alreadyUsed);
  })));
}

export function replaceCourseDraftFile(chapters: CourseChapter[] | null, details: CourseDetails,
  source: Pick<CourseDraftFileReference, 'kind' | 'url'>, url: string) {
  if (!source.url || url === source.url || url.length > 1400 ||
      !courseMediaUrl(url, courseFileTypes[source.kind].picker)) return { chapters, details };
  if (source.kind === 'image' && (courseLibraryImageUrl(url) === source.url
    || (chapters && courseImageReplacementConflicts(chapters, source.url, url)))) return { chapters, details };

  const fields = coursePageMediaReferences(details).filter(reference => reference.kind === source.kind && reference.url === source.url);
  const nextDetails = fields.length ? { ...details } : details;
  for (const { field } of fields) nextDetails[field] = url;
  return { chapters: chapters && replaceCourseLessonFile(chapters, source, url), details: nextDetails };
}

function replaceCourseLessonFile(chapters: CourseChapter[], source: Pick<CourseDraftFileReference, 'kind' | 'url'>, url: string) {
  if (source.kind === 'image') {
    return replaceMatchingBlocks(chapters, block => {
      if (block.kind === 'image' && courseLibraryImageUrl(block.url) === source.url) return { ...block, url };
      if (block.kind !== 'gallery' || !block.images?.some(image => courseLibraryImageUrl(image.url) === source.url)) return block;
      return { ...block, images: block.images.map(image => courseLibraryImageUrl(image.url) === source.url ? { ...image, url } : image) };
    });
  }

  return replaceMatchingBlocks(chapters, block =>
    block.kind === source.kind && block.url === source.url ? { ...block, url } : block);
}

export type CourseAudioReference = { kind: 'audio'; audioId: string; usages: CourseMediaUsage[] };
export type CourseMediaReference = CourseDraftFileReference | CourseAudioReference;

export function courseAudioReferences(chapters: CourseChapter[]): CourseAudioReference[] {
  const references = new Map<string, CourseAudioReference>();
  for (const chapter of chapters) {
    for (const lesson of chapter.lessons) {
      for (const block of lesson.blocks ?? []) {
        if (block.kind !== 'audio' || !block.audioId) continue;
        const { audioId } = block;
        const usage = { blockId: block.id, lessonId: lesson.id, lesson: lesson.title, chapter: chapter.title, label: block.text };
        const existing = references.get(audioId);
        if (existing) existing.usages.push(usage);
        else references.set(audioId, { kind: 'audio', audioId, usages: [usage] });
      }
    }
  }
  return [...references.values()];
}

export function replaceCourseAudio(chapters: CourseChapter[], from: string, to: string) {
  if (!isAudioId(from) || !isAudioId(to) || from === to) return chapters;
  return replaceMatchingBlocks(chapters, block =>
    block.kind === 'audio' && block.audioId === from ? { ...block, audioId: to } : block);
}

function replaceMatchingBlocks(chapters: CourseChapter[], replace: (block: CourseBlock) => CourseBlock) {
  let changed = false;
  const updated = chapters.map(chapter => {
    let chapterChanged = false;
    const lessons = chapter.lessons.map(lesson => {
      let lessonChanged = false;
      const blocks = lesson.blocks?.map(block => {
        const updated = replace(block);
        if (updated !== block) lessonChanged = true;
        return updated;
      });
      if (!lessonChanged) return lesson;
      chapterChanged = true;
      return { ...lesson, blocks };
    });
    if (!chapterChanged) return chapter;
    changed = true;
    return { ...chapter, lessons };
  });
  return changed ? updated : chapters;
}
