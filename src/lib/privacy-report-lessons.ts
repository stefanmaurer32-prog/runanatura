function titleText(value: unknown) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

export function privacyReportLessons(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const lesson = entry as Record<string, unknown>;
    const course = titleText(lesson.course_title) || titleText(lesson.slug);
    const name = titleText(lesson.lesson_title);
    const id = titleText(lesson.lesson_id);
    const day = titleText(lesson.completed_on);
    const title = name ? `Abgeschlossene Lektion · ${name}` : 'Abgeschlossene Lektion';
    const lines = [
      title,
      course && `Lerninhalt: ${course}`,
      id && `Lektionsreferenz: ${id}`,
      /^\d{4}-\d{2}-\d{2}$/.test(day) && `Abgeschlossen am: ${day.split('-').reverse().join('.')}`,
    ];
    return [{ title, text: lines.filter(Boolean).join('\n') }];
  });
}
