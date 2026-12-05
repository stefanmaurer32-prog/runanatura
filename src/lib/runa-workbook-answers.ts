import 'server-only';

import { createHash } from 'node:crypto';
import type { CourseLesson, CourseTable } from './course-curriculum';
import { sameWorkbookTableLayout, workbookTableAnswerFields, type WorkbookTableAnswer } from './workbook-table-answers';
import type { WorkbookTableSearch } from './workbook-archive-paths';
import type { requireRunaMember } from './runa-member';

type Member = Awaited<ReturnType<typeof requireRunaMember>>;

export type WorkbookAnswer = {
  id: string;
  slug: string;
  lesson_id: string;
  workbook_title: string;
  lesson_title: string;
  answer: string;
  exercise_hash: string;
  revision: string;
  updated_at: string;
};

const fields = 'id,slug,lesson_id,workbook_title,lesson_title,answer,exercise_hash,revision,updated_at';

export function workbookExerciseHash(exercise: string) {
  return createHash('sha256').update(exercise).digest('hex');
}

export async function getWorkbookAnswer({ supabase, user }: Member, slug: string, lessonId: string) {
  const { data, error } = await supabase.from('runa_workbook_answers').select(fields)
    .eq('user_id', user.id).eq('slug', slug).eq('lesson_id', lessonId).maybeSingle();
  if (error) throw error;
  return data as WorkbookAnswer | null;
}

export type WorkbookAnswerStatuses = Record<string, 'current' | 'previous'>;

export async function getWorkbookAnswerStatuses({ supabase, user }: Member, slug: string, lessons: CourseLesson[]): Promise<WorkbookAnswerStatuses> {
  const hashes = new Map(lessons.filter(lesson => lesson.exercise)
    .map(lesson => [lesson.id, workbookExerciseHash(lesson.exercise)]));
  if (hashes.size === 0) return {};
  const { data, error } = await supabase.from('runa_workbook_answers').select('lesson_id,exercise_hash')
    .eq('user_id', user.id).eq('slug', slug).in('lesson_id', [...hashes.keys()]);
  if (error) throw error;
  const statuses: WorkbookAnswerStatuses = {};
  for (const answer of data ?? []) {
    if (hashes.has(answer.lesson_id)) {
      statuses[answer.lesson_id] = answer.exercise_hash === hashes.get(answer.lesson_id) ? 'current' : 'previous';
    }
  }
  return statuses;
}

export async function getWorkbookPrintAnswers({ supabase, user }: Member, slug: string, lessonIds: string[]) {
  if (!lessonIds.length) return [];
  const { data, error } = await supabase.from('runa_workbook_answers').select('lesson_id,answer,exercise_hash')
    .eq('user_id', user.id).eq('slug', slug).in('lesson_id', lessonIds);
  if (error) throw error;
  return data as Pick<WorkbookAnswer, 'lesson_id' | 'answer' | 'exercise_hash'>[];
}

export type WorkbookTableStatuses = Record<string, {
  total: number;
  current: number;
  previous: number;
  blocks: Record<string, 'current' | 'previous' | 'missing'>;
}>;

export async function getWorkbookTableStatuses({ supabase, user }: Member, slug: string, lessons: CourseLesson[]) {
  const statuses: WorkbookTableStatuses = {};
  const tables = new Map<string, CourseTable>();
  for (const lesson of lessons) {
    for (const block of lesson.blocks ?? []) {
      if (!block.table?.fillable || !block.table.rows.some(row => row.includes(''))) continue;
      const status = statuses[lesson.id] ??= { total: 0, current: 0, previous: 0, blocks: {} };
      status.total++;
      status.blocks[block.id] = 'missing';
      tables.set(`${lesson.id}:${block.id}`, block.table);
    }
  }
  if (!tables.size) return statuses;
  const { data, error } = await supabase.from('runa_workbook_table_answers').select('lesson_id,block_id,layout')
    .eq('user_id', user.id).eq('slug', slug).in('lesson_id', Object.keys(statuses));
  if (error) throw error;
  for (const answer of data ?? []) {
    const table = tables.get(`${answer.lesson_id}:${answer.block_id}`);
    if (!table) continue;
    const status = statuses[answer.lesson_id];
    const match = sameWorkbookTableLayout(answer.layout, table) ? 'current' : 'previous';
    status.blocks[answer.block_id] = match;
    status[match]++;
  }
  return statuses;
}

export async function getWorkbookTableAnswer({ supabase, user }: Member, slug: string, lessonId: string, blockId: string) {
  const { data, error } = await supabase.from('runa_workbook_table_answers').select(workbookTableAnswerFields)
    .eq('user_id', user.id).eq('slug', slug).eq('lesson_id', lessonId).eq('block_id', blockId).maybeSingle();
  if (error) throw error;
  return data as WorkbookTableAnswer | null;
}

export async function getWorkbookTableAnswers({ supabase, user }: Member, slug: string, lessons: CourseLesson[]) {
  const eligible = lessons.filter(lesson => lesson.blocks?.some(block => block.table?.fillable));
  if (!eligible.length) return [];
  const { data, error } = await supabase.from('runa_workbook_table_answers').select(workbookTableAnswerFields)
    .eq('user_id', user.id).eq('slug', slug).in('lesson_id', eligible.map(lesson => lesson.id));
  if (error) throw error;
  return (data ?? []) as unknown as WorkbookTableAnswer[];
}

export async function getArchivedWorkbookTable({ supabase, user }: Member, id: string) {
  const { data, error } = await supabase.from('runa_workbook_table_answers').select('workbook_title,table_title,layout,entries')
    .eq('user_id', user.id).eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Pick<WorkbookTableAnswer, 'workbook_title' | 'table_title' | 'layout' | 'entries'> | null;
}

export async function listWorkbookTableAnswers(
  { supabase, user }: Member, after: string | null, limit: number, { workbookSlug, search }: { workbookSlug?: string; search?: WorkbookTableSearch } = {}
) {
  const query = supabase.from('runa_workbook_table_answers').select(workbookTableAnswerFields)
    .eq('user_id', user.id).order('id').limit(limit);
  if (workbookSlug) query.eq('slug', workbookSlug);
  if (search?.term) {
    const column = search.field === 'arbeitsbuch' ? 'workbook_title' : 'table_title';
    const literal = search.term.replace(/[\\%_]/g, '\\$&');
    query.ilike(column, `%${literal}%`);
  }
  if (after) query.gt('id', after);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as WorkbookTableAnswer[];
}

export type WorkbookAnswerTitleSearch = { term: string; field: 'arbeitsbuch' | 'lektion' };

export function readWorkbookAnswerTitleSearch(term: unknown, field: unknown): WorkbookAnswerTitleSearch {
  return {
    term: typeof term === 'string' ? term.slice(0, 120).replace(/[\u0000*]/g, '').trim() : '',
    field: field === 'lektion' ? 'lektion' : 'arbeitsbuch'
  };
}

export function workbookAnswerSearchQuery(search: WorkbookAnswerTitleSearch, after?: string | null) {
  const query = new URLSearchParams();
  if (search.term) {
    query.set('suche', search.term);
    query.set('feld', search.field);
  }
  if (after) query.set('ab', after);
  return query;
}

export async function getArchivedWorkbookAnswer({ supabase, user }: Member, id: string) {
  const { data, error } = await supabase.from('runa_workbook_answers').select('workbook_title,lesson_title,answer,updated_at')
    .eq('user_id', user.id).eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Pick<WorkbookAnswer, 'workbook_title' | 'lesson_title' | 'answer' | 'updated_at'> | null;
}

export async function listWorkbookAnswers(
  { supabase, user }: Member, after: string | null, limit: number,
  { search, workbookSlug }: { search?: WorkbookAnswerTitleSearch; workbookSlug?: string } = {}
) {
  const query = supabase.from('runa_workbook_answers').select(fields).eq('user_id', user.id).order('id').limit(limit);
  if (workbookSlug) query.eq('slug', workbookSlug);
  if (search?.term) {
    const column = search.field === 'lektion' ? 'lesson_title' : 'workbook_title';
    const literal = search.term.replace(/[\\%_]/g, '\\$&');
    query.ilike(column, `%${literal}%`);
  }
  if (after) query.gt('id', after);
  const { data, error } = await query;
  if (error) throw error;
  return data as WorkbookAnswer[];
}
