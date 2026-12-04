'use server';

import { redirect } from 'next/navigation';
import { isMaterialSlug } from '../../../lib/runa-courses';
import { isAudioId, isAudioUuid, requireAudioAdmin } from '../../../lib/runa-audio';
import { periodLabels } from '../../../lib/runa-memberships';
import { parseZurichLocalTime } from '../../../lib/zurich-local-time';

const page = '/admin/mitgliedschaften';

function result(message: string, id?: string): never {
  redirect(`${page}?meldung=${message}${id ? '#paket-' + id : ''}`);
}

export async function savePackage(id: string, revision: number | null, form: FormData) {
  const { supabase } = await requireAudioAdmin();
  const name = form.get('name');
  const description = form.get('description');
  const period = form.get('period');
  const input = form.get('price');
  const price = typeof input === 'string' ? input.trim().replace(',', '.') : '';
  if (!isAudioUuid(id) || typeof name !== 'string' || !name.trim() || name.trim().length > 90
      || typeof description !== 'string' || description.trim().length > 900
      || typeof period !== 'string' || !Object.hasOwn(periodLabels, period)
      || !/^\d{1,4}(\.\d{1,2})?$/.test(price)
      || (revision !== null && (!Number.isSafeInteger(revision) || revision < 1 || revision >= 2147483647))) {
    result('ungueltig', isAudioUuid(id) ? id : undefined);
  }
  const changes = { name: name.trim(), description: description.trim(), billing_period: period, price_rappen: Math.round(Number(price) * 100) };
  const table = supabase.from('runa_membership_packages');
  const { data, error } = revision === null
    ? await table.insert({ id, ...changes }).select('id').maybeSingle()
    : await table.update({ ...changes, listed: form.get('listed') === 'on', revision: revision + 1 })
      .eq('id', id).eq('revision', revision).select('id').maybeSingle();
  result(error?.code === '23505' ? 'doppelt' : error ? 'fehler' : data ? 'gespeichert' : 'konflikt', id);
}

export async function changePackageAudio(id: string, form: FormData) {
  const { supabase } = await requireAudioAdmin();
  const entry = form.get('entry');
  const operation = form.get('operation');
  if (!isAudioUuid(id) || !isAudioId(entry) || !['add','remove'].includes(String(operation))) result('ungueltig', isAudioUuid(id) ? id : undefined);

  const table = supabase.from('runa_membership_audio');
  const { error } = operation === 'add' ? await table.insert({ package_id: id, entry_id: entry })
    : await table.delete().eq('package_id', id).eq('entry_id', entry);
  result(error && error.code !== '23505' ? 'fehler' : 'inhalt', id);
}

export async function changePackageCourse(id: string, form: FormData) {
  const { supabase } = await requireAudioAdmin();
  const slug = form.get('slug');
  const operation = form.get('operation');
  if (!isAudioUuid(id) || !isMaterialSlug(slug) || (operation !== 'add' && operation !== 'remove')) {
    result('ungueltig', isAudioUuid(id) ? id : undefined);
  }

  const table = supabase.from('runa_membership_courses');
  const { error } = operation === 'add' ? await table.insert({ package_id: id, slug })
    : await table.delete().eq('package_id', id).eq('slug', slug);
  result(error && error.code !== '23505' ? 'fehler' : 'kursinhalt', id);
}

export async function grantPackage(id: string, form: FormData) {
  const { supabase } = await requireAudioAdmin();
  const input = form.get('email');
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  const expires = parseZurichLocalTime(form.get('expires'));
  if (!isAudioUuid(id) || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || expires === undefined || (expires !== null && Date.parse(expires) <= Date.now())) result('ungueltig', isAudioUuid(id) ? id : undefined);

  const { data, error } = await supabase.rpc('runa_assign_membership', { p_package: id, p_email: email, p_expires_at: expires });
  result(error ? 'fehler' : data ? 'freigeschaltet' : 'mitglied-fehlt', id);
}

export async function revokePackage(id: string, user: string) {
  const { supabase } = await requireAudioAdmin();
  if (!isAudioUuid(id) || !isAudioUuid(user)) result('ungueltig', isAudioUuid(id) ? id : undefined);

  const { error } = await supabase.from('runa_membership_assignments').update({ revoked_at: new Date().toISOString() })
    .eq('package_id', id).eq('user_id', user).is('revoked_at', null);
  result(error ? 'fehler' : 'entzogen', id);
}

export async function openMemberEmailPreview(form: FormData) {
  const { supabase } = await requireAudioAdmin();
  const input = form.get('email');
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) result('ungueltig');
  const { data, error } = await supabase.rpc('runa_email_preview_member', { p_user: null, p_email: email });
  if (error) result('konto-vorschau-fehler');
  const account = data?.[0];
  if (!isAudioUuid(account?.user_id)) result('konto-vorschau-fehlt');
  redirect(`/admin/mitgliedschaften/vorschau/${account.user_id}`);
}
