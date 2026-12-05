const root = '/mitglieder/kursmaterial/antworten';
const sections = { answers: '', tables: '/tabellen', backup: '/sicherung' };

export function isWorkbookArchiveSlug(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 80 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
}

export function workbookArchiveHref(section: keyof typeof sections, workbookSlug?: string, query?: URLSearchParams) {
  const params = new URLSearchParams(query);
  if (workbookSlug) params.set('arbeitsbuch', workbookSlug);
  return `${root}${sections[section]}${params.size ? `?${params}` : ''}`;
}

export function workbookTableArchivePrintHref(id: string, query?: URLSearchParams) {
  return `${root}/tabellen/${encodeURIComponent(id)}/druckansicht${query?.size ? `?${query}` : ''}`;
}
