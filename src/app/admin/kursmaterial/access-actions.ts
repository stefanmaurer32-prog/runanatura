'use server';

import { redirect } from 'next/navigation';
import { isMaterialSlug, requireCourseAdmin } from '../../../lib/runa-courses';
import { calendarDateKey } from '../../../lib/zurich-calendar';
import { readCourseAccessDate, readCourseAccessWindow } from '../../../lib/course-access-window';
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

function readMemberEmail(input: FormDataEntryValue | null) {
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export async function grantCourse(slug: string, form: FormData) {
  const { supabase } = await requireCourseAdmin();
  if (!isMaterialSlug(slug)) redirect(root);
  const email = readMemberEmail(form.get('email'));
  if (!email) result(slug, 'zugang-ungueltig');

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

export async function saveCourseAccessWindow(slug: string, form: FormData) {
  const { supabase } = await requireCourseAdmin();
  if (!isMaterialSlug(slug)) redirect(root);
  const window = readCourseAccessWindow(form.get('from'), form.get('until'));
  if (!window) result(slug, 'zugang-zeit-ungueltig');
  const email = readMemberEmail(form.get('email'));
  if (!email) result(slug, 'zugang-ungueltig');
  const { data, error } = await supabase.rpc('runa_set_course_access_window', {
    p_slug: slug, p_email: email, p_start: window.starts_on, p_end: window.ends_on
  });
  const notices = new Map([
    ['saved', 'zugang-zeit-gespeichert'],
    ['dates', 'zugang-zeit-ungueltig'],
    ['member', 'zugang-zeit-mitglied-fehlt'],
    ['unavailable', 'zugang-zeit-nicht-verfuegbar']
  ]);
  result(slug, !error ? notices.get(data) ?? 'zugang-fehler' : 'zugang-fehler');
}

export async function revokeCourseAccessWindow(slug: string, user: string) {
  const { supabase } = await requireCourseAdmin();
  if (!isMaterialSlug(slug)) redirect(root);
  if (!isAudioUuid(user)) result(slug, 'zugang-ungueltig');
  const { error } = await supabase.from('runa_course_access_windows').delete().eq('slug', slug).eq('user_id', user);
  result(slug, error ? 'zugang-fehler' : 'zugang-zeit-entzogen');
}

export async function saveCommonCourseStart(slug: string, expected: string | null, form: FormData) {
  const { supabase } = await requireCourseAdmin();
  if (!isMaterialSlug(slug)) redirect(root);
  const input = form.get('startsOn');
  const start = input === '' ? null : readCourseAccessDate(input);
  if ((input !== '' && (!start || start < calendarDateKey(new Date()))) ||
      (expected !== null && !readCourseAccessDate(expected))) result(slug, 'kursstart-ungueltig');

  const { data, error } = await supabase.rpc('runa_set_common_course_start', {
    p_slug: slug, p_expected: expected, p_start: start
  });
  result(slug, error ? 'zugang-fehler' : !data ? 'kursstart-konflikt' : 'kursstart-gespeichert');
}
