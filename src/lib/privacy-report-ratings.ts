export function privacyReportRatings(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const rating = entry as Record<string, unknown>;
    const name = typeof rating.course_title === 'string' ? rating.course_title.replace(/\s+/g, ' ').trim() : '';
    const title = name ? `Lernwelt-Bewertung · ${name}` : 'Lernwelt-Bewertung';
    const day = typeof rating.updated_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rating.updated_on)
      ? rating.updated_on.split('-').reverse().join('.') : '';
    const lines = [
      title,
      typeof rating.slug === 'string' && `Lerninhalt: ${rating.slug}`,
      typeof rating.course_version === 'number' && `Kursversion: ${rating.course_version}`,
      typeof rating.rating === 'number' && `Bewertung: ${rating.rating} von 5 Sternen`,
      day && `Zuletzt bearbeitet am: ${day}`,
    ];
    return [{ title, text: lines.filter(Boolean).join('\n') }];
  });
}
