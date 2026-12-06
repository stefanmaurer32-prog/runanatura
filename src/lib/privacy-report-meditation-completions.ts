export function privacyReportMeditationCompletions(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const completion = entry as Record<string, unknown>;
    const name = typeof completion.title === 'string' ? completion.title.replace(/\s+/g, ' ').trim() : '';
    const title = name ? `Abgeschlossene Meditation · ${name}` : 'Abgeschlossene Meditation';
    const day = typeof completion.completed_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(completion.completed_on)
      ? completion.completed_on.split('-').reverse().join('.') : '';
    const lines = [
      title,
      typeof completion.entry_id === 'string' && `Audioreferenz: ${completion.entry_id}`,
      day && `Abgeschlossen am: ${day}`,
    ];
    return [{ title, text: lines.filter(Boolean).join('\n') }];
  });
}
