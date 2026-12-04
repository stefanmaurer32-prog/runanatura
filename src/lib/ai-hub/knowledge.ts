import 'server-only';

import { classifications, hubPath, workspace, type Classification } from './config';
import type { HubStore } from './store';

export const knowledgePath = hubPath + '/unternehmenswissen';
export const knowledgeCategories = {
  unternehmen: 'Unternehmen und Philosophie',
  angebote: 'Dienstleistungen und Produkte',
  preise: 'Preise und Konditionen',
  prozesse: 'Abläufe und Arbeitsanweisungen',
  strategie: 'Ziele und Entscheidungen',
  marketing: 'Marketing',
  dokumente: 'Interne Dokumente'
} as const;

export const knowledgeStatuses = { draft: 'Entwurf', active: 'Freigegeben', archived: 'Archiviert' } as const;
export type KnowledgeCategory = keyof typeof knowledgeCategories;
export type KnowledgeStatus = keyof typeof knowledgeStatuses;
export type EntrySummary = {
  id: string; title: string; category: KnowledgeCategory; classification: Classification; status: KnowledgeStatus;
  agents: string[]; revision: number; updated_at: string;
};
export type KnowledgeEntry = EntrySummary & { body: string; source: string };
export type EntryInput = Pick<KnowledgeEntry, 'title'|'body'|'source'|'category'|'classification'|'status'|'agents'>;
export type KnowledgeFilters = { query: string; category?: KnowledgeCategory; status?: KnowledgeStatus; page: number };

export const knowledgePageSize = 20;
export const knowledgeContextSize = 5;
const table = 'runa_ai_hub_knowledge';
const summaryColumns = 'id,title,category,classification,status,agents,revision,updated_at';
const entryColumns = `${summaryColumns},body,source` as const;

export async function listKnowledge(db: HubStore, { query, category, status, page }: KnowledgeFilters) {
  let read = db.from(table).select(summaryColumns, { count: 'exact' }).eq('workspace',workspace);
  if (query) read = read.textSearch('search_document',query,{type:'websearch',config:'german'});
  if (category) read = read.eq('category',category);
  if (status) read = read.eq('status',status);
  const start = (page-1)*knowledgePageSize;
  const { data, count, error } = await read.order('updated_at',{ascending:false}).order('id').range(start,start+knowledgePageSize-1);
  if (error) throw error;
  return { rows: (data ?? []) as EntrySummary[], count: count ?? 0 };
}

export async function readKnowledgeEntry(db: HubStore, id: string) {
  const { data, error } = await db.from(table).select(entryColumns).eq('workspace',workspace).eq('id',id).maybeSingle();
  if (error) throw error;
  return data as KnowledgeEntry | null;
}

export async function saveKnowledgeEntry(db: HubStore, id: string, revision: number, content: EntryInput) {
  if (!id) {
    const { data, error } = await db.from(table).insert({ workspace,...content }).select('id').single();
    if (error || !data) throw error ?? new Error('Missing new knowledge record');
    return data.id as string;
  }
  const { data, error } = await db.from(table).update({ ...content,revision:revision+1,updated_at:new Date().toISOString() })
    .eq('workspace',workspace).eq('id',id).eq('revision',revision).select('id').maybeSingle();
  if (error) throw error;
  return data?.id as string | undefined;
}

export async function removeKnowledgeEntry(db: HubStore, id: string, revision: number) {
  const { data, error } = await db.from(table).delete().eq('workspace',workspace).eq('id',id).eq('revision',revision)
    .select('id').maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function approvedKnowledge(db: HubStore, agent: string) {
  const { data, error } = await db.from(table).select(entryColumns).eq('workspace',workspace).eq('status','active')
    .contains('agents',[agent]).order('updated_at',{ascending:false}).order('id').limit(knowledgeContextSize);
  if (error) throw error;
  return (data ?? []) as KnowledgeEntry[];
}

export function prepareKnowledge(entries: KnowledgeEntry[], classification: Classification) {
  const levels = Object.keys(classifications) as Classification[];
  const level = Math.max(levels.indexOf(classification),...entries.map(entry=>levels.indexOf(entry.classification)));
  return {
    classification: levels[level],
    references: entries.map(({ title,body,source })=>({ title,source,text:body.slice(0,2000),excerpt:body.length>2000 }))
  };
}
