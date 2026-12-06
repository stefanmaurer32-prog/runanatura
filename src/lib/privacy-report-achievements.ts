export function privacyReportAchievements(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const item = entry as Record<string, unknown>;
    if (item.kind !== 'confirmation' && item.kind !== 'award') return [];
    const confirmation = item.kind === 'confirmation';
    const label = confirmation ? 'Teilnahmebestätigung' : 'Auszeichnung';
    const name = typeof item.title === 'string' ? item.title.replace(/\s+/g, ' ').trim() : '';
    const title = name ? `${label} · ${name}` : label;
    const date = typeof item.recorded_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.recorded_on)
      ? item.recorded_on.split('-').reverse().join('.') : '';
    const lines = [
      title,
      typeof item.id === 'string' && `Referenz: ${item.id}`,
      date && `Ausgestellt am: ${date}`,
      typeof item.slug === 'string' && `Lerninhalt: ${item.slug}`,
      typeof item.participant_name === 'string' && `Name auf dem Dokument: ${item.participant_name}`,
      typeof item.is_workbook === 'boolean' && `Arbeitsbuch: ${item.is_workbook ? 'Ja' : 'Nein'}`,
      typeof item.course_version === 'number' && `Kursversion: ${item.course_version}`,
      typeof item.lesson_count === 'number' && `Anzahl Lektionen: ${item.lesson_count}`,
      typeof item.metric === 'string' && `Kriterium: ${item.metric}`,
      typeof item.achieved === 'number' && `Erreichter Wert: ${item.achieved}`,
      typeof item.symbol === 'string' && `Symbol: ${item.symbol}`,
      typeof item.message === 'string' && `Mitteilung: ${item.message}`,
    ];
    return [{ title, text: lines.filter(Boolean).join('\n') }];
  });
}
