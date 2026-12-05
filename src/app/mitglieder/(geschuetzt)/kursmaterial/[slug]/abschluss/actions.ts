'use server';

import { redirect } from 'next/navigation';
import { isLessonId } from '../../../../../../lib/course-curriculum';
import { isMaterialSlug } from '../../../../../../lib/runa-courses';
import { participationPath } from '../../../../../../lib/runa-course-participation';
import { requireRunaMember } from '../../../../../../lib/runa-member';

export async function issueParticipation(slug: string, version: number, name: string) {
  const { supabase } = await requireRunaMember();
  if (!isMaterialSlug(slug) || !Number.isSafeInteger(version) || version < 1 || version > 2147483647 ||
      typeof name !== 'string' || !name.trim() || name.length > 320) redirect(participationPath);
  const { data, error } = await supabase.rpc('runa_issue_course_participation', {
    p_slug: slug, p_version: version, p_expected_name: name
  });
  if (!error && isLessonId(data)) redirect(`${participationPath}/${data}`);
  redirect(`/mitglieder/kursmaterial/${slug}/abschluss?bestaetigung=${error ? 'fehler' : 'pruefen'}`);
}

export async function saveCourseRating(slug: string, version: number, showName: boolean, showLessons: boolean, form: FormData) {
  const { supabase } = await requireRunaMember();
  if (!isMaterialSlug(slug)) redirect('/mitglieder/kursmaterial');
  const params = new URLSearchParams();
  if (!showName) params.set('name', 'aus');
  if (showLessons) params.set('lektionen', 'ein');
  const input = form.get('rating');
  let status = 'ungueltig';
  if (typeof input === 'string' && /^[1-5]$/.test(input) && Number.isSafeInteger(version) && version > 0 && version <= 2147483647) {
    const { data, error } = await supabase.rpc('runa_save_course_rating', {
      p_slug: slug, p_version: version, p_rating: Number(input)
    });
    status = error ? 'fehler' : data ? 'gespeichert' : 'konflikt';
  }
  params.set('bewertung', status);
  redirect(`/mitglieder/kursmaterial/${slug}/abschluss?${params}#kursbewertung`);
}
