'use server';

import { redirect } from 'next/navigation';
import { getVisibleMaterial, isMaterialSlug, recordCourseOpening, setMaterialCompletion } from '../../../../../lib/runa-courses';
import { isLessonId, nextRevisedCourseLesson } from '../../../../../lib/course-curriculum';
import { getRunaMember, requireRunaMember } from '../../../../../lib/runa-member';

export async function rememberOpenedLesson(slug: string, lessonId: string, version: number) {
  if (!isMaterialSlug(slug) || !isLessonId(lessonId) || !Number.isInteger(version)
      || version < 1 || version > 2147483647) return;
  const member = await getRunaMember();
  if (!member) return;
  try {
    await recordCourseOpening(member, slug, lessonId, version);
  } catch (error) {
    console.error('[RUNA NATURA] Geöffnete Lektion konnte nicht gespeichert werden', error);
  }
}

export async function changeMaterialProgress(slug: string, version: number, completed: boolean, _form: FormData) {
  const member = await requireRunaMember();
  if (!isMaterialSlug(slug) || !Number.isSafeInteger(version) || version < 1 || version > 2147483647 || typeof completed !== 'boolean') {
    redirect('/mitglieder/kursmaterial');
  }

  let status = 'konflikt';
  try {
    if (await setMaterialCompletion(member, slug, version, completed)) status = completed ? 'erledigt' : 'offen';
  } catch (error) {
    console.error('[RUNA NATURA] Lernfortschritt konnte nicht gespeichert werden', error);
    status = 'fehler';
  }
  redirect(`/mitglieder/kursmaterial/${slug}?meldung=${status}`);
}

export async function changeLessonProgress(slug: string, lessonId: string, version: number, completed: boolean, form: FormData) {
  const member = await requireRunaMember();
  if (!isMaterialSlug(slug) || !isLessonId(lessonId) || !Number.isInteger(version)
      || version < 1 || version > 2147483647 || typeof completed !== 'boolean') redirect('/mitglieder/kursmaterial');

  const { data, error } = await member.supabase.rpc('runa_set_course_lesson', {
    p_slug: slug, p_lesson: lessonId, p_version: version, p_completed: completed
  });
  const status = error ? 'fehler' : !data ? 'konflikt' : completed ? 'erledigt' : 'offen';
  const next = form.get('weiter');
  if (status === 'erledigt' && next === 'ueberarbeitet') {
    const material = await getVisibleMaterial(member, slug, { includeRevisedLessons: true }).catch(() => null);
    const lessons = material?.content.chapters?.flatMap(chapter => chapter.lessons) ?? [];
    const revised = new Set(material?.revisedLessons ?? []);
    const target = nextRevisedCourseLesson(lessons, revised, lessonId);
    const query = new URLSearchParams({ meldung: status });
    if (target) query.set('lektion', target.id);
    redirect(`/mitglieder/kursmaterial/${slug}?${query}`);
  }
  if (status === 'erledigt' && next === 'uebersicht') {
    redirect(`/mitglieder/kursmaterial/${slug}?meldung=${status}`);
  }
  const destination = status === 'erledigt' && isLessonId(next) ? next : lessonId;
  redirect(`/mitglieder/kursmaterial/${slug}?lektion=${destination}&meldung=${status}`);
}
