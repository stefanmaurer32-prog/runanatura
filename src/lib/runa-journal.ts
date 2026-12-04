import 'server-only';

import { growthReviewDate, journalKinds, journalMoods, type JourneyEntry } from './runa-growth';
import type { requireRunaMember } from './runa-member';
import { calendarDateKey } from './zurich-calendar';

type Member = Awaited<ReturnType<typeof requireRunaMember>>;
export type JournalFilters = { suche: string; von: string; bis: string; art: string; stimmung: string };
export const journalFilterKeys = ['suche', 'von', 'bis', 'art', 'stimmung'] as const;
export const emptyJournalFilters: JournalFilters = { suche: '', von: '', bis: '', art: '', stimmung: '' };
export const journalDownloadPath = '/mitglieder/entwicklung/tagebuch/download';
const columns = 'id,kind,recorded_on,title,note,mood';

export function readJournalFilters(input: Partial<Record<keyof JournalFilters, unknown>>): JournalFilters | null {
  const filters = { ...emptyJournalFilters };
  for (const key of journalFilterKeys) {
    const value = input[key];
    if (value === null || value === undefined) continue;
    if (typeof value !== 'string') return null;
    filters[key] = value.trim();
  }
  const today = calendarDateKey(new Date());
  if (filters.suche.length > 120
    || (filters.von && !growthReviewDate(filters.von, today))
    || (filters.bis && !growthReviewDate(filters.bis, today))
    || (filters.von && filters.bis && filters.von > filters.bis)
    || (filters.art && !Object.hasOwn(journalKinds, filters.art))
    || (filters.stimmung && !Object.hasOwn(journalMoods, filters.stimmung))) return null;
  return filters;
}

export function journalFilterParams(filters: JournalFilters) {
  const params = new URLSearchParams();
  for (const key of journalFilterKeys) {
    if (filters[key]) params.set(key, filters[key]);
  }
  return params;
}

function journalEntries({ supabase, user }: Member, filters: JournalFilters, count?: 'exact') {
  const query = filters.suche
    ? supabase.rpc('runa_search_growth_journal', { p_term: filters.suche }, { count }).select(columns)
    : supabase.from('runa_growth_journal').select(columns, { count }).eq('user_id', user.id);
  if (filters.von) query.gte('recorded_on', filters.von);
  if (filters.bis) query.lte('recorded_on', filters.bis);
  if (filters.art) query.eq('kind', filters.art);
  if (filters.stimmung) query.eq('mood', filters.stimmung);
  return query.order('recorded_on', { ascending: false }).order('id', { ascending: false });
}

export async function getJournalPage(member: Member, filters: JournalFilters, offset: number, size: number) {
  return journalEntries(member, filters, 'exact').range(offset, offset + size - 1);
}

export async function getJournalExportBatch(member: Member, filters: JournalFilters, size: number,
  before?: Pick<JourneyEntry, 'id' | 'recorded_on'>) {
  const query = journalEntries(member, filters);
  if (before) {
    // Both cursor values come from the preceding database result.
    query.or(`recorded_on.lt.${before.recorded_on},and(recorded_on.eq.${before.recorded_on},id.lt.${before.id})`);
  }
  const { data, error } = await query.limit(size);
  if (error) throw error;
  return data as JourneyEntry[];
}
