import type { CoursePageMediaField } from '../../../lib/course-media-references';

export function courseEditorAnchor(kind: 'chapter' | 'lesson' | 'block', id: string) {
  return `course-${kind}-${id}`;
}

export function coursePageMediaAnchor(field: CoursePageMediaField) {
  return `course-page-${field}`;
}
