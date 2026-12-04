const cleanTitle = (value: unknown) => typeof value === 'string' && value.trim().length <= 160 ? value.trim() : '';
const cleanTitles = (value: unknown) => Array.isArray(value) ? value.map(cleanTitle).filter(Boolean).slice(0,12) : [];

export function readCompassSummary(value: unknown) {
  if (!value || typeof value !== 'object') return null;
  const summary = value as { title?: unknown; themes?: unknown; goals?: unknown; suggestedGoals?: unknown };
  const title = cleanTitle(summary.title);
  if (!title || !Array.isArray(summary.themes) || !Array.isArray(summary.goals)) return null;
  const themes = summary.themes.flatMap(theme => {
    const name = cleanTitle(theme?.title);
    return name && typeof theme.score === 'number' && Number.isFinite(theme.score) && theme.score > 0
      ? [{ title: name, score: theme.score }] : [];
  }).slice(0,12);
  return { title, themes, goals: cleanTitles(summary.goals), suggestedGoals: cleanTitles(summary.suggestedGoals) };
}

export function compassPlanSuggestions(summary: NonNullable<ReturnType<typeof readCompassSummary>>) {
  const seen = new Set<string>();
  const groups = [
    { label: 'Gewählte Ziele', titles: summary.goals },
    { label: 'Mögliche Ziele', titles: summary.suggestedGoals },
    { label: 'Schwerpunkte', titles: summary.themes.map(theme=>theme.title) }
  ];
  return groups.flatMap(group => {
    const titles = group.titles.filter(title => {
      const key = title.toLocaleLowerCase('de-CH');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return titles.length ? [{ label: group.label, titles }] : [];
  });
}
