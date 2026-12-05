'use server';

import { redirect } from 'next/navigation';
import { isLessonId } from '../../../../lib/course-curriculum';
import { isMaterialSlug } from '../../../../lib/runa-courses';
import { listLessonNotes, readLessonNotesPage, readLessonNoteSearch, type LessonNote, type LessonNotePage } from '../../../../lib/runa-lesson-notes';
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

export async function findLessonNotes(form: FormData): Promise<LessonNotePage> {
  const member = await requireRunaMember();
  const cursor = form.get('nach');
  const search = readLessonNoteSearch(form.get('suche'), form.get('feld'));
  return readLessonNotesPage(member, isLessonId(cursor) ? cursor : null, search);
}

export async function exportLessonNotes(term: string, field: string) {
  const member = await requireRunaMember();
  const search = readLessonNoteSearch(term, field);
  const sections: string[] = [];
  const pageSize = 50;
  let after: string | null = null;
  try {
    for (;;) {
      const rows: LessonNote[] = await listLessonNotes(member, after, pageSize, search);
      sections.push(...rows.map(row => [row.course_title, row.lesson_title, row.note].join('\n')));
      if (rows.length < pageSize) break;
      after = rows[rows.length - 1].id;
    }
  } catch {
    return { error: 'Die Notizen konnten gerade nicht vollständig exportiert werden.' };
  }
  if (!sections.length) return { error: 'Für diese Auswahl sind keine Notizen gespeichert.' };
  return { text: `Runa Lernwelt · Meine Notizen\n\n${sections.join('\n\n---\n\n')}\n` };
}
