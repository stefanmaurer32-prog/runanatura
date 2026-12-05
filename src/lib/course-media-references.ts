import { courseMediaUrl, type CourseChapter } from './course-curriculum';

export const courseFileTypes = {
  document: { mime: 'application/pdf', label: 'PDF', picker: 'pdf' },
  video: { mime: 'video/mp4', label: 'Video', picker: 'video' }
} as const;

type CourseFileKind = keyof typeof courseFileTypes;

type CourseFileUsage = {
  blockId: string;
  lessonId: string;
  lesson: string;
  chapter: string;
  label: string;
};

export type CourseFileReference = {
  kind: CourseFileKind;
  url: string;
  usages: CourseFileUsage[];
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

export function replaceCourseFile(chapters: CourseChapter[], source: Pick<CourseFileReference, 'kind' | 'url'>, url: string) {
  if (!source.url || url === source.url || url.length > 1400 ||
      !courseMediaUrl(url, courseFileTypes[source.kind].picker)) return chapters;

  let changed = false;
  const updated = chapters.map(chapter => {
    let chapterChanged = false;
    const lessons = chapter.lessons.map(lesson => {
      let lessonChanged = false;
      const blocks = lesson.blocks?.map(block => {
        if (block.kind !== source.kind || block.url !== source.url) return block;
        lessonChanged = true;
        return { ...block, url };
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
