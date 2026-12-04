'use server';

import { redirect } from 'next/navigation';
import { isMaterialSlug, requireCourseAdmin } from '../../../lib/runa-courses';
import { isAudioUuid } from '../../../lib/runa-audio';

const root = '/admin/kursmaterial';

function result(slug: string, message: string): never {
  redirect(`${root}/${slug}?meldung=${message}#kurszugang`);
}

export async function saveCourseAccess(slug: string, revision: number | null, form: FormData) {
  const { supabase } = await requireCourseAdmin();
  if (!isMaterialSlug(slug)) redirect(root);
  const input = form.get('price');
  const price = typeof input === 'string' ? input.trim().replace(',', '.') : '';
  const packageOnly = form.get('packageOnly') === 'on';
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(price) || (packageOnly && Number(price) > 0)
    || (revision !== null && (!Number.isSafeInteger(revision) || revision < 1 || revision >= 2147483647))) {
    result(slug, 'zugang-ungueltig');
  }

  const changes = { price_rappen: Math.round(Number(price) * 100), package_only: packageOnly };
  const table = supabase.from('runa_course_access_settings');
  const { error, data } = revision === null
    ? await table.insert({ slug, ...changes }).select('slug').maybeSingle()
    : await table.update({ ...changes, revision: revision + 1 }).eq('slug', slug).eq('revision', revision).select('slug').maybeSingle();
  result(slug, error?.code === '23505' || (!error && !data) ? 'konflikt' : error ? 'zugang-fehler' : 'zugang-gespeichert');
}

export async function grantCourse(slug: string, form: FormData) {
  const { supabase } = await requireCourseAdmin();
  if (!isMaterialSlug(slug)) redirect(root);
  const input = form.get('email');
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) result(slug, 'zugang-ungueltig');

  const { data, error } = await supabase.rpc('runa_grant_course', { p_slug: slug, p_email: email });
  result(slug, error ? 'zugang-fehler' : data ? 'einzeln-freigeschaltet' : 'mitglied-fehlt');
}

export async function revokeCourse(slug: string, user: string) {
  const { supabase } = await requireCourseAdmin();
  if (!isMaterialSlug(slug)) redirect(root);
  if (!isAudioUuid(user)) result(slug, 'zugang-ungueltig');
  const { error } = await supabase.from('runa_course_entitlements').delete().eq('slug', slug).eq('user_id', user);
  result(slug, error ? 'zugang-fehler' : 'einzeln-entzogen');
}
