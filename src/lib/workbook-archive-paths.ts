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

export function workbookAnswerArchivePrintHref(id: string, query?: URLSearchParams) {
  return `${root}/${encodeURIComponent(id)}/druckansicht${query?.size ? `?${query}` : ''}`;
}

export function workbookTableArchivePrintHref(id: string, query?: URLSearchParams) {
  return `${root}/tabellen/${encodeURIComponent(id)}/druckansicht${query?.size ? `?${query}` : ''}`;
}

export type WorkbookTableSearch = { term: string; field: 'tabelle' | 'arbeitsbuch' };

export function readWorkbookTableSearch(term: unknown, field: unknown): WorkbookTableSearch {
  return {
    term: typeof term === 'string' ? term.slice(0, 120).replace(/[\u0000*]/g, '').trim() : '',
    field: field === 'arbeitsbuch' ? 'arbeitsbuch' : 'tabelle'
  };
}

export function workbookTableSearchQuery(search: WorkbookTableSearch, after?: string | null) {
  const query = new URLSearchParams();
  if (after) query.set('nach', after);
  if (search.term) {
    query.set('suche', search.term);
    query.set('feld', search.field);
  }
  return query;
}

export function workbookArchiveDownloadHref(section: 'answers' | 'tables', workbookSlug?: string, query?: URLSearchParams) {
  const params = new URLSearchParams(query);
  if (workbookSlug) params.set('arbeitsbuch', workbookSlug);
  return `${root}${sections[section]}/download${params.size ? `?${params}` : ''}`;
}

export function readWorkbookArchiveExportScope(params: URLSearchParams, fields: readonly string[]) {
  if (['arbeitsbuch', 'suche', 'feld'].some(key => params.getAll(key).length > 1)) return null;
  const workbookSlug = params.get('arbeitsbuch');
  const term = params.get('suche');
  const field = params.get('feld');
  if ((workbookSlug !== null && !isWorkbookArchiveSlug(workbookSlug)) || (field !== null && !fields.includes(field))) return null;
  return { workbookSlug: workbookSlug ?? undefined, term, field };
}
