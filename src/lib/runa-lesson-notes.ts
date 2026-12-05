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

const fields = 'id,slug,lesson_id,course_title,lesson_title,note,revision,updated_at';

export async function getLessonNote({ supabase, user }: Member, slug: string, lessonId: string) {
  const { data, error } = await supabase.from('runa_private_lesson_notes').select(fields)
    .eq('user_id', user.id).eq('slug', slug).eq('lesson_id', lessonId).maybeSingle();
  if (error) throw error;
  return data as LessonNote | null;
}

export async function listLessonNotes({ supabase, user }: Member, after: string | null, limit: number) {
  const query = supabase.from('runa_private_lesson_notes').select(fields).eq('user_id', user.id).order('id').limit(limit);
  if (after) query.gt('id', after);
  const { data, error } = await query;
  if (error) throw error;
  return data as LessonNote[];
}
