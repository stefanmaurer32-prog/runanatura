export function privacyReportForum(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const forum = entry as Record<string, unknown>;
    if (forum.kind !== 'post' && forum.kind !== 'reply') return [];
    const label = forum.kind === 'post' ? 'Forumbeitrag' : 'Forumantwort';
    const name = typeof forum.title === 'string' ? forum.title.replace(/\s+/g, ' ').trim() : '';
    const title = name ? `${label} · ${name}` : label;
    const date = typeof forum.created_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(forum.created_on)
      ? forum.created_on.split('-').reverse().join('.') : '';
    const header = [
      title,
      typeof forum.id === 'string' && `Eintragsreferenz: ${forum.id}`,
      typeof forum.post_id === 'string' && `Antwort auf Beitragsreferenz: ${forum.post_id}`,
      typeof forum.group_slug === 'string' && `Forumgruppe: ${forum.group_slug}`,
      typeof forum.author === 'string' && `Gespeicherter Anzeigename: ${forum.author}`,
      date && `Erfasst am: ${date}`,
      typeof forum.hidden === 'boolean' && `Ausgeblendet: ${forum.hidden ? 'Ja' : 'Nein'}`,
    ].filter(Boolean).join('\n');
    return [{ title, text: typeof forum.body === 'string' ? `${header}\n\n${forum.body}` : header }];
  });
}
