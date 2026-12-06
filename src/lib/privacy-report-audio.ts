export function privacyReportAudio(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const audio = entry as Record<string, unknown>;
    const name = typeof audio.title === 'string' ? audio.title.replace(/\s+/g, ' ').trim() : '';
    const title = name ? `Audiothek · ${name}` : 'Audiothek-Eintrag';
    const position = audio.resume_seconds;
    const lines = [
      title,
      typeof audio.entry_id === 'string' && `Audioreferenz: ${audio.entry_id}`,
      typeof audio.favorite === 'boolean' && `Favorit: ${audio.favorite ? 'Ja' : 'Nein'}`,
      typeof position === 'number' && Number.isFinite(position) && `Gespeicherte Wiedergabeposition: ${position} Sekunden`,
      typeof audio.media_version === 'string' && audio.media_version && `Medienversion: ${audio.media_version}`,
    ];
    return [{ title, text: lines.filter(Boolean).join('\n') }];
  });
}
