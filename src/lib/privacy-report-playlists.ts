function oneLine(value: unknown) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function swissDate(value: unknown) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value.split('-').reverse().join('.') : '';
}

export function privacyReportPlaylists(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const playlist = entry as Record<string, unknown>;
    const name = oneLine(playlist.name);
    const title = name ? `Wiedergabeliste · ${name}` : 'Wiedergabeliste';
    const date = swissDate(playlist.created_on);
    const entries = Array.isArray(playlist.entries) ? playlist.entries.flatMap((value: unknown) => {
      if (!value || typeof value !== 'object') return [];
      const audio = value as Record<string, unknown>;
      const name = oneLine(audio.title);
      const id = oneLine(audio.entry_id);
      const added = swissDate(audio.added_on);
      const label = name && id ? `${name} (${id})` : name || id;
      return label ? [added ? `${label} · hinzugefügt am ${added}` : label] : [];
    }) : [];
    const lines = [
      title,
      typeof playlist.id === 'string' && `Listenreferenz: ${playlist.id}`,
      date && `Erstellt am: ${date}`,
      entries.length ? 'Einträge in gespeicherter Reihenfolge' : 'Keine Einträge',
      ...entries.map((label, index) => `${index + 1}. ${label}`),
    ];
    return [{ title, text: lines.filter(Boolean).join('\n') }];
  });
}
