import { readCompassSummary } from './compass-summary';

export function privacyReportCompass(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const result = entry as Record<string, unknown>;
    const summary = readCompassSummary(result.summary);
    const title = summary ? `Kompass-Auswertung · ${summary.title.replace(/\s+/g, ' ')}` : 'Kompass-Auswertung';
    const day = typeof result.created_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(result.created_on)
      ? result.created_on.split('-').reverse().join('.') : '';
    const lines = [
      title,
      typeof result.id === 'string' && `Auswertungsreferenz: ${result.id}`,
      typeof result.slug === 'string' && `Kompass: ${result.slug}`,
      typeof result.source_revision === 'number' && `Kompass-Version: ${result.source_revision}`,
      day && `Gespeichert am: ${day}`,
      ...summary?.themes.map(theme => `Schwerpunkt: ${theme.title} · Wert: ${theme.score}`) ?? [],
      ...summary?.goals.map(goal => `Gewähltes Ziel: ${goal}`) ?? [],
      ...summary?.suggestedGoals.map(goal => `Vorgeschlagenes Ziel: ${goal}`) ?? [],
      !summary && result.summary && `Gespeicherte Auswertung:\n${JSON.stringify(result.summary, null, 2)}`,
    ];
    return [{ title, text: lines.filter(Boolean).join('\n') }];
  });
}
