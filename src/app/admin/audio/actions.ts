'use server';

import { redirect } from 'next/navigation';

import { createAudioEntry, editAudioEntry, getAudioEntry, isAudioId, isAudioUuid, needsTrackLink, readAudioMetadata, readInsightEmbed, readInsightSource, requireAudioAdmin, setAudioVisibility } from '../../../lib/runa-audio';
import { parseZurichLocalTime } from '../../../lib/zurich-local-time';

export async function addInsightAudio(id: string, form: FormData) {
  const member = await requireAudioAdmin();
  if (!isAudioId(id)) redirect('/admin/audio?meldung=ungueltig');

  const insight = readInsightEmbed(form.get('embed'));
  const metadata = readAudioMetadata(form, insight?.suggestedTitle);
  if (!insight || !metadata) redirect('/admin/audio?meldung=widget');
  const sourceUrl = readInsightSource(form.get('source'), insight.widgetUrl);
  if (sourceUrl === undefined) redirect('/admin/audio?meldung=quelle');

  let status = 'fehler';
  try {
    status = await createAudioEntry(member, id, metadata, { kind: 'insight', sourceUrl, widgetUrl: insight.widgetUrl }) ? 'entwurf' : 'konflikt';
  } catch (error) {
    console.error('[RUNA NATURA] Insight-Timer-Entwurf konnte nicht gespeichert werden', error);
  }
  redirect(`/admin/audio?meldung=${status}`);
}

export async function changeAudioEntry(id: string, revision: number, form: FormData) {
  const member = await requireAudioAdmin();
  if (!isAudioId(id) || !Number.isSafeInteger(revision) || revision < 1 || revision >= 2147483647) redirect('/admin/audio?meldung=ungueltig');

  const operation = form.get('operation');
  let status = 'konflikt';

  try {
    if (operation === 'save') {
      const metadata = readAudioMetadata(form);
      const releaseAt = parseZurichLocalTime(form.get('releaseAt'));
      const priceInput = form.get('price');
      const price = typeof priceInput === 'string' ? priceInput.trim().replace(',', '.') : '';
      const priceRappen = !price ? 0 : /^\d{1,4}([.]\d{1,2})?$/.test(price) ? Math.round(Number(price) * 100) : -1;
      const sourceInput = form.get('source');
      const entry = sourceInput === null ? null : await getAudioEntry(member, id, true);
      const sourceUrl = entry?.widget_url ? readInsightSource(sourceInput, entry.widget_url) : undefined;
      if (sourceInput !== null && sourceUrl === undefined) {
        status = 'quelle';
      } else if (entry?.visible && needsTrackLink(entry.widget_url, sourceUrl ?? null)) {
        status = 'titellink';
      } else if (!metadata || releaseAt === undefined || priceRappen < 0 || priceRappen > 100000) {
        status = 'ungueltig';
      } else if (await editAudioEntry(member, id, revision, { ...metadata, release_at: releaseAt, price_rappen: priceRappen }, sourceUrl)) {
        status = 'gespeichert';
      }
    } else if (operation === 'show' || operation === 'hide') {
      const visible = operation === 'show';
      const entry = visible ? await getAudioEntry(member, id, true) : null;
      if (entry && entry.kind !== 'insight' && !entry.uploaded_at) {
        status = 'upload-fortsetzen';
      } else if (entry && needsTrackLink(entry.widget_url, entry.source_url)) {
        status = 'titellink';
      } else if (await setAudioVisibility(member, id, revision, visible)) {
        status = !visible ? 'verborgen' : entry?.release_at && Date.parse(entry.release_at) > Date.now() ? 'geplant' : 'sichtbar';
      }
    }
  } catch (error) {
    console.error('[RUNA NATURA] Audiothek konnte nicht aktualisiert werden', error);
    status = 'fehler';
  }

  redirect(`/admin/audio?meldung=${status}#audio-${id}`);
}

export async function manageAudioCategory(form: FormData) {
  const { supabase } = await requireAudioAdmin();
  const operation = form.get('operation');
  const id = form.get('id');
  const input = form.get('name');
  const name = typeof input === 'string' ? input.trim() : '';
  const table = supabase.from('runa_audio_categories');

  if (operation !== 'create' && !isAudioUuid(id)) redirect('/admin/audio?meldung=ungueltig');
  if (operation !== 'delete' && (!name || name.length > 90)) redirect('/admin/audio?meldung=ungueltig');
  const result = operation === 'create' ? await table.insert({ name })
    : operation === 'rename' ? await table.update({ name }).eq('id', id)
    : operation === 'delete' ? await table.delete().eq('id', id)
    : null;
  redirect(`/admin/audio?meldung=${result?.error?.code === '23505' ? 'kategorie-doppelt' : !result || result.error ? 'fehler' : 'kategorie'}#kategorien`);
}

export async function manageAudioEntitlement(id: string, form: FormData) {
  const { supabase } = await requireAudioAdmin();
  const input = form.get('email');
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  const operation = form.get('operation');
  if (!isAudioId(id) || email.length > 254 || !/^[^\s@]+@[^\s@]+[.][^\s@]+$/.test(email)
      || (operation !== 'grant' && operation !== 'revoke')) {
    redirect('/admin/audio?meldung=ungueltig');
  }
  const { data, error } = await supabase.rpc('runa_manage_audio_entitlement', {
    p_entry: id, p_email: email, p_grant: operation === 'grant'
  });
  redirect(`/admin/audio?meldung=${error ? 'fehler' : data ? 'zugriff' : 'mitglied-fehlt'}#audio-${id}`);
}
