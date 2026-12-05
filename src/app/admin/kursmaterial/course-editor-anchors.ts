export function courseEditorAnchor(kind: 'chapter' | 'lesson' | 'block', id: string) {
  return `course-${kind}-${id}`;
}
