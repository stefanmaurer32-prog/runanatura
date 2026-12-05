import { courseMediaUrl, type CourseBlock, type CourseChapter } from './course-curriculum';
import { isAudioId } from './meditation-format';

export const courseFileTypes = {
  document: { mime: 'application/pdf', label: 'PDF', picker: 'pdf' },
  video: { mime: 'video/mp4', label: 'Video', picker: 'video' }
} as const;

type CourseFileKind = keyof typeof courseFileTypes;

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

export function courseImageReferences(chapters: CourseChapter[]) {
  const references = new Map<string, { kind: 'image'; url: string; usages: CourseMediaUsage[] }>();
  for (const chapter of chapters) {
    for (const lesson of chapter.lessons) {
      for (const block of lesson.blocks ?? []) {
        const images = block.kind === 'gallery' ? block.images ?? []
          : block.kind === 'image' ? [{ url: block.url, alt: block.text }] : [];
        for (const image of images) {
          if (!courseMediaUrl(image.url, 'image') || image.url.startsWith('/')) continue;
          const imageUrl = new URL(image.url);
          imageUrl.search = '';
          imageUrl.hash = '';
          const url = imageUrl.href;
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

export function replaceCourseFile(chapters: CourseChapter[], source: Pick<CourseFileReference, 'kind' | 'url'>, url: string) {
  if (!source.url || url === source.url || url.length > 1400 ||
      !courseMediaUrl(url, courseFileTypes[source.kind].picker)) return chapters;

  return replaceMatchingBlocks(chapters, block =>
    block.kind === source.kind && block.url === source.url ? { ...block, url } : block);
}

export type CourseAudioReference = { kind: 'audio'; audioId: string; usages: CourseMediaUsage[] };
export type CourseMediaReference = CourseFileReference | CourseAudioReference;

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
