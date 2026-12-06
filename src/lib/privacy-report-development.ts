function string(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function date(value: unknown): string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('.') : '';
}

function field(label: string, value: string) {
  return value ? `${label}: ${value}` : '';
}

export function privacyReportDevelopment(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const item = entry as Record<string, unknown>;
    const name = string(item.title || item.goal_title).replace(/\s+/g, ' ').trim();
    const kind = item.kind;
    if (kind !== 'goal' && kind !== 'task' && kind !== 'check_in') return [];
    const label = kind === 'goal' ? 'Entwicklungsziel' : kind === 'task' ? 'Entwicklungsaufgabe' : 'Fortschrittseintrag';
    const title = name ? `${label} · ${name}` : label;
    const lines = [
      title,
      field('Eintragsreferenz', string(item.id)),
      field('Erfasst am', date(item.created_on)),
      field('Zielreferenz', string(item.goal_id)),
      field('Ziel', string(item.goal_title)),
      field('Zieldatum', date(item.target_on)),
      field('Fällig am', date(item.due_on)),
      field('Fortschrittsdatum', date(item.recorded_on)),
      field('Kompass-Quelle', string(item.source_title)),
      field('Kompass-Auswertungsreferenz', string(item.source_result_id)),
      field('Lerninhalt', string(item.learning_slug)),
      typeof item.completed === 'boolean' && `Abgeschlossen: ${item.completed ? 'Ja' : 'Nein'}`,
      typeof item.progress === 'number' && `Fortschritt: ${item.progress} %`,
      field('Nächster Schritt', string(item.next_step)),
      item.note && typeof item.note === 'string' && `Notiz:\n${item.note}`,
    ];
    return [{ title, text: lines.filter(Boolean).join('\n') }];
  });
}
