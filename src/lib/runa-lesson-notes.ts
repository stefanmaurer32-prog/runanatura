import 'server-only';

import type { requireRunaMember } from './runa-member';

type Member = Awaited<ReturnType<typeof requireRunaMember>>;
export type LessonNote = {
  id: string;
  slug: string;
  lesson_id: string;
  course_title: string;
  lesson_title: string;
  note: string;
  revision: string;
  updated_at: string;
};

export type LessonNoteSearch = { term: string; field: 'notiz' | 'kurs' | 'lektion' };
export type LessonNotePage = { rows: LessonNote[] | null; search: LessonNoteSearch; after: string | null; next?: string };
const searchColumns = { notiz: 'note', kurs: 'course_title', lektion: 'lesson_title' } as const;

export function readLessonNoteSearch(term: unknown, field: unknown): LessonNoteSearch {
  return {
    term: typeof term === 'string' ? term.slice(0, 120).replace(/[\u0000*]/g, '').trim() : '',
    field: field === 'kurs' || field === 'lektion' ? field : 'notiz'
  };
}

const fields = 'id,slug,lesson_id,course_title,lesson_title,note,revision,updated_at';

export async function getLessonNote({ supabase, user }: Member, slug: string, lessonId: string) {
  const { data, error } = await supabase.from('runa_private_lesson_notes').select(fields)
    .eq('user_id', user.id).eq('slug', slug).eq('lesson_id', lessonId).maybeSingle();
  if (error) throw error;
  return data as LessonNote | null;
}

export async function listLessonNotes({ supabase, user }: Member, after: string | null, limit: number, search?: LessonNoteSearch) {
  const query = supabase.from('runa_private_lesson_notes').select(fields).eq('user_id', user.id).order('id').limit(limit);
  if (search?.term) {
    const literal = search.term.replace(/[\\%_]/g, '\\$&');
    query.ilike(searchColumns[search.field], `%${literal}%`);
  }
  if (after) query.gt('id', after);
  const { data, error } = await query;
  if (error) throw error;
  return data as LessonNote[];
}

export async function readLessonNotesPage(member: Member, after: string | null, search: LessonNoteSearch): Promise<LessonNotePage> {
  const pageSize = 20;
  const records = await listLessonNotes(member, after, pageSize + 1, search).catch(() => null);
  const rows = records?.slice(0, pageSize) ?? null;
  return { rows, search, after, next: records && records.length > pageSize ? rows?.at(-1)?.id : undefined };
}
