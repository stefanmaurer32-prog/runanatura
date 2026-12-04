import { parseZurichLocalTime } from './zurich-local-time';

export const audioViews = {
  alle: 'Alle Meditationen',
  veroeffentlicht: 'Veröffentlicht',
  geplant: 'Geplante Veröffentlichungen',
  entwuerfe: 'Entwürfe',
  archiv: 'Archiv',
  papierkorb: 'Papierkorb'
} as const;

export type AudioView = keyof typeof audioViews;
export type AudioLifecycle = 'active' | 'archived' | 'trash';
export type AudioSearch = Record<string, string | string[] | undefined>;

export function readAudioView(value: unknown): AudioView {
  return typeof value === 'string' && Object.hasOwn(audioViews, value) ? value as AudioView : 'alle';
}

function readDate(value: unknown) {
  return typeof value === 'string' && parseZurichLocalTime(value + 'T00:00') ? value : '';
}

export function readAudioFilters(search: AudioSearch) {
  const access = search.zugang === 'kostenlos' || search.zugang === 'kostenpflichtig' || search.zugang === 'paket' ? search.zugang : '';
  const page = typeof search.seite === 'string' && /^[1-9][0-9]{0,4}$/.test(search.seite) ? Number(search.seite) : 1;
  return {
    view: readAudioView(search.ansicht),
    query: typeof search.suche === 'string' ? search.suche.trim().slice(0, 120) : '',
    category: typeof search.kategorie === 'string' ? search.kategorie : '',
    access,
    from: readDate(search.von),
    until: readDate(search.bis),
    page
  };
}

export type AudioFilters = ReturnType<typeof readAudioFilters>;

export function audioLibraryHref(filters: AudioFilters, view = filters.view, page = filters.page) {
  const params = new URLSearchParams();
  if (view !== 'alle') params.set('ansicht', view);
  if (filters.query) params.set('suche', filters.query);
  if (filters.category) params.set('kategorie', filters.category);
  if (filters.access) params.set('zugang', filters.access);
  if (filters.from) params.set('von', filters.from);
  if (filters.until) params.set('bis', filters.until);
  if (page > 1) params.set('seite', String(page));
  return '/admin/audio' + (params.size ? '?' + params : '') + '#audio-entries';
}
