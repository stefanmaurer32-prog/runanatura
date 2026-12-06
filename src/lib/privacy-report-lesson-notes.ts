function titleText(value: unknown) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

export function privacyReportLessonNotes(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const note = entry as Record<string, unknown>;
    const lesson = titleText(note.lesson_title);
    const course = titleText(note.course_title);
    const date = titleText(note.updated_on);
    const title = lesson ? `Lektionsnotiz · ${lesson}` : 'Lektionsnotiz';
    const header = [
      title,
      course && `Lerninhalt: ${course}`,
      typeof note.id === 'string' && `Notizreferenz: ${note.id}`,
      /^\d{4}-\d{2}-\d{2}$/.test(date) && `Zuletzt bearbeitet am: ${date.split('-').reverse().join('.')}`,
    ].filter(Boolean).join('\n');
    const text = typeof note.note === 'string' ? `${header}\n\n${note.note}` : header;
    return [{ title, text }];
  });
}
