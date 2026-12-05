import 'server-only';

import type { requireRunaMember } from './runa-member';

type Member = Awaited<ReturnType<typeof requireRunaMember>>;
const table = 'runa_course_ratings';
const fields = 'slug,course_version,course_title,rating,updated_at';
export const courseRatingsPath = '/mitglieder/kursmaterial/bewertungen';
export const courseRatingValues = [1, 2, 3, 4, 5] as const;
export type CourseRating = {
  slug: string;
  course_version: number;
  course_title: string;
  rating: number;
  updated_at: string;
};

export async function getOwnCourseRating({ supabase, user }: Member, slug: string) {
  const { data, error } = await supabase.from(table).select(fields).eq('user_id', user.id).eq('slug', slug).maybeSingle();
  if (error) throw error;
  return data as CourseRating | null;
}

export async function listOwnCourseRatings({ supabase, user }: Member, page: number) {
  const size = 20;
  const start = (page - 1) * size;
  const { data, count, error } = await supabase.from(table).select(fields, { count: 'exact' }).eq('user_id', user.id)
    .order('updated_at', { ascending: false }).order('slug').range(start, start + size - 1);
  if (error && error.code !== 'PGRST103') throw error;
  return { ratings: (data ?? []) as CourseRating[], pages: Math.max(1, Math.ceil((count ?? 0) / size)) };
}

export async function getCourseRatingDistribution({ supabase }: Member, slug: string, version: number) {
  const { data, error } = await supabase.rpc('runa_admin_course_rating_summary', { p_slug: slug, p_version: version });
  if (error) throw error;
  const counts = new Map<number, number>();
  for (const row of data ?? []) counts.set(row.rating, row.total);
  const rows = courseRatingValues.map(rating => ({ rating, count: counts.get(rating) ?? 0 }));
  return { rows, total: rows.reduce((sum, row) => sum + row.count, 0) };
}
