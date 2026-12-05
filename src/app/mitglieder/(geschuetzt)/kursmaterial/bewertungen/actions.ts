'use server';

import { redirect } from 'next/navigation';
import { courseRatingsPath } from '../../../../../lib/runa-course-ratings';
import { isMaterialSlug } from '../../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../../lib/runa-member';

export async function removeOwnCourseRating(slug: string) {
  const { supabase, user } = await requireRunaMember();
  if (!isMaterialSlug(slug)) redirect(courseRatingsPath);
  const { error } = await supabase.from('runa_course_ratings').delete().eq('user_id', user.id).eq('slug', slug);
  redirect(`${courseRatingsPath}?meldung=${error ? 'fehler' : 'entfernt'}`);
}
