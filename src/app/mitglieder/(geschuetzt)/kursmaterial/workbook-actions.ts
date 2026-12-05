'use server';

import { redirect } from 'next/navigation';
import { isLessonId } from '../../../../lib/course-curriculum';
import { isMaterialSlug } from '../../../../lib/runa-courses';
import { getWorkbookAnswer, readWorkbookAnswerTitleSearch, type WorkbookAnswerTitleSearch } from '../../../../lib/runa-workbook-answers';
import { isWorkbookArchiveSlug, workbookArchiveHref } from '../../../../lib/workbook-archive-paths';
import { requireRunaMember } from '../../../../lib/runa-member';

const library = '/mitglieder/kursmaterial';
const answers = `${library}/antworten`;

async function writeWorkbookAnswer(
  member: Awaited<ReturnType<typeof requireRunaMember>>, slug: string, lessonId: string,
  exerciseHash: string, revision: string | null, raw: unknown
) {
  if (!isMaterialSlug(slug) || !isLessonId(lessonId) || !/^[0-9a-f]{64}$/.test(exerciseHash)
    || (revision !== null && !isLessonId(revision))) return 'Diese Übung konnte nicht gefunden werden.';

  if (typeof raw !== 'string' || raw.length > 5000 || !raw.trim() || raw.includes('\u0000')) {
    return 'Schreibe eine Antwort mit höchstens 5’000 Zeichen.';
  }

  const { data, error } = await member.supabase.rpc('runa_save_workbook_answer', {
    p_slug: slug, p_lesson: lessonId, p_exercise_hash: exerciseHash, p_revision: revision, p_answer: raw.trim()
  });
  if (error) return 'Deine Antwort konnte gerade nicht gespeichert werden.';
  if (data !== true) return 'Die Übung oder deine gespeicherte Antwort hat sich geändert. Kopiere deinen Entwurf vor dem Neuladen.';
  return null;
}

export async function saveWorkbookAnswer(
  slug: string, lessonId: string, exerciseHash: string, revision: string | null, _status: string, form: FormData
) {
  const member = await requireRunaMember();
  const error = await writeWorkbookAnswer(member, slug, lessonId, exerciseHash, revision, form.get('answer'));
  if (error) return error;
  redirect(`${library}/${slug}?lektion=${lessonId}&meldung=antwort-gespeichert#meine-antwort`);
}

export async function autosaveWorkbookAnswer(
  slug: string, lessonId: string, exerciseHash: string, revision: string | null, answer: string
) {
  const member = await requireRunaMember();
  const error = await writeWorkbookAnswer(member, slug, lessonId, exerciseHash, revision, answer);
  if (error) return { error };
  const saved = await getWorkbookAnswer(member, slug, lessonId).catch(() => null);
  if (!saved || saved.exercise_hash !== exerciseHash || saved.answer !== answer.trim()) {
    return { error: 'Der gespeicherte Stand konnte nicht bestätigt werden. Kopiere deinen Entwurf vor dem Neuladen.' };
  }
  return { saved: { id: saved.id, revision: saved.revision, exercise_hash: saved.exercise_hash, answer: saved.answer } };
}

export async function deleteWorkbookAnswer(id: string, revision: string, lessonSlug: string | null, lessonId: string | null,
  archive?: { search: WorkbookAnswerTitleSearch; workbookSlug?: string }) {
  const { supabase, user } = await requireRunaMember();
  if (!isLessonId(id) || !isLessonId(revision)) redirect(answers);

  const { data, error } = await supabase.from('runa_workbook_answers').delete()
    .eq('user_id', user.id).eq('id', id).eq('revision', revision).select('id').maybeSingle();
  const status = error ? 'antwort-fehler' : data ? 'antwort-geloescht' : 'antwort-konflikt';
  if (isMaterialSlug(lessonSlug) && isLessonId(lessonId)) {
    redirect(`${library}/${lessonSlug}?lektion=${lessonId}&meldung=${status}#meine-antwort`);
  }
  const query = new URLSearchParams({ meldung: status });
  const filter = readWorkbookAnswerTitleSearch(archive?.search?.term, archive?.search?.field);
  if (filter.term) {
    query.set('suche', filter.term);
    query.set('feld', filter.field);
  }
  const workbookSlug = isWorkbookArchiveSlug(archive?.workbookSlug) ? archive.workbookSlug : undefined;
  redirect(workbookArchiveHref('answers', workbookSlug, query));
}
