'use server';

import { redirect } from 'next/navigation';
import { isLessonId } from '../../../../lib/course-curriculum';
import { isMaterialSlug } from '../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../lib/runa-member';

const archive = '/mitglieder/kursmaterial/notizen';

export async function saveLessonNote(
  slug: string, lessonId: string, version: number, revision: string | null, _previous: string | null, form: FormData
) {
  const { supabase } = await requireRunaMember();
  if (!isMaterialSlug(slug) || !isLessonId(lessonId) || !Number.isInteger(version) || version < 1 ||
    version > 2147483647 || (revision !== null && !isLessonId(revision))) return 'Die Lektion konnte nicht zugeordnet werden.';

  const note = form.get('note');
  if (typeof note !== 'string' || !note.trim() || note.length > 4000 || note.includes('\u0000')) {
    return 'Schreibe eine Notiz mit höchstens 4’000 Zeichen.';
  }
  const { data, error } = await supabase.rpc('runa_save_private_lesson_note', {
    p_slug: slug, p_lesson: lessonId, p_version: version, p_revision: revision, p_note: note.trim()
  });
  if (error) return 'Die Notiz konnte gerade nicht gespeichert werden.';
  if (data !== true) return 'Die Lektion oder deine gespeicherte Notiz hat sich geändert. Kopiere deine Eingabe vor dem Neuladen.';
  redirect(`/mitglieder/kursmaterial/${slug}?lektion=${lessonId}&meldung=notiz-gespeichert#lektionsnotiz`);
}

export async function deleteLessonNote(id: string, revision: string) {
  const { supabase, user } = await requireRunaMember();
  if (!isLessonId(id) || !isLessonId(revision)) redirect(archive);
  const { data, error } = await supabase.from('runa_private_lesson_notes').delete()
    .eq('user_id', user.id).eq('id', id).eq('revision', revision).select('id').maybeSingle();
  const status = error ? 'fehler' : data ? 'geloescht' : 'konflikt';
  redirect(`${archive}?meldung=${status}`);
}
