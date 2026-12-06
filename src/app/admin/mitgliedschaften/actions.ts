'use server';

import { redirect } from 'next/navigation';
import { isMaterialSlug } from '../../../lib/runa-courses';
import { isAudioId, isAudioUuid, requireAudioAdmin } from '../../../lib/runa-audio';
import { isSubscriptionPeriod, readMembershipPrice, subscriptionPeriodKeys, subscriptionPeriods } from '../../../lib/membership-pricing';
import { parseZurichLocalTime } from '../../../lib/zurich-local-time';

const page = '/admin/mitgliedschaften';

function result(message: string, id?: string): never {
  redirect(`${page}?meldung=${message}${id ? '#paket-' + id : ''}`);
}

export async function savePackage(id: string, revision: number | null, form: FormData) {
  const { supabase } = await requireAudioAdmin();
  const name = form.get('name');
  const description = form.get('description');
  const recommendation = form.get('recommended_period');
  const legacyInput = form.get('one_time_price');
  const legacyPrice = legacyInput === null ? 0 : readMembershipPrice(legacyInput);
  const activePeriods = subscriptionPeriodKeys.filter(period => form.get(`active_${period}`) === 'on');
  const prices = subscriptionPeriodKeys.map(period => {
    const raw = form.get(subscriptionPeriods[period].column);
    return { period, raw, price: readMembershipPrice(raw) };
  });
  if (!isAudioUuid(id) || typeof name !== 'string' || !name.trim() || name.trim().length > 90
      || typeof description !== 'string' || description.trim().length > 900 || legacyPrice === null
      || prices.some(({ raw, price, period }) => (raw !== '' && (!price || price < 1)) || (activePeriods.includes(period) && !price))
      || (recommendation !== '' && (!isSubscriptionPeriod(recommendation) || !activePeriods.includes(recommendation)))
      || (revision !== null && (!Number.isSafeInteger(revision) || revision < 1 || revision >= 2147483647))) {
    result('ungueltig', isAudioUuid(id) ? id : undefined);
  }
  const changes = {
    name: name.trim(), description: description.trim(), billing_period: 'einmalig', price_rappen: legacyPrice,
    ...Object.fromEntries(prices.map(({ period, price }) => [subscriptionPeriods[period].column, price])),
    active_periods: activePeriods, recommended_period: recommendation || null
  };
  const table = supabase.from('runa_membership_packages');
  if (legacyInput !== null) {
    if (revision === null) result('ungueltig', id);
    const { data: previous, error: previousError } = await table.select('billing_period,price_rappen')
      .eq('id', id).eq('revision', revision).maybeSingle();
    if (previousError) result('fehler', id);
    if (previous?.billing_period !== 'einmalig' || !previous.price_rappen) result('konflikt', id);
  }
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
