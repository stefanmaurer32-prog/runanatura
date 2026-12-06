import { journalKinds, journalMoods } from './runa-growth';

export function privacyReportJournal(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const journal = entry as Record<string, unknown>;
    const name = typeof journal.title === 'string' ? journal.title.replace(/\s+/g, ' ').trim() : '';
    const title = name ? `Tagebucheintrag · ${name}` : 'Tagebucheintrag';
    const day = typeof journal.recorded_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(journal.recorded_on)
      ? journal.recorded_on.split('-').reverse().join('.') : '';
    const kind = typeof journal.kind === 'string' && Object.hasOwn(journalKinds, journal.kind)
      ? journalKinds[journal.kind as keyof typeof journalKinds] : journal.kind;
    const mood = typeof journal.mood === 'string' && Object.hasOwn(journalMoods, journal.mood)
      ? journalMoods[journal.mood as keyof typeof journalMoods] : journal.mood;
    const header = [
      title,
      typeof journal.id === 'string' && `Eintragsreferenz: ${journal.id}`,
      day && `Datum: ${day}`,
      typeof kind === 'string' && kind && `Art: ${kind}`,
      typeof mood === 'string' && mood && `Stimmung: ${mood}`,
    ].filter(Boolean).join('\n');
    return [{ title, text: typeof journal.note === 'string' && journal.note ? `${header}\n\n${journal.note}` : header }];
  });
}
