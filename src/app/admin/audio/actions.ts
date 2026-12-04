'use server';

import { redirect } from 'next/navigation';

import { createAudioEntry, duplicateAudioEntry, editAudioEntry, getAudioEntry, isAudioId, isAudioUuid, moveAudioEntry, needsTrackLink, readAudioMetadata, readInsightEmbed, readInsightSource, removeAudioCover, requireAudioAdmin, setAudioVisibility } from '../../../lib/runa-audio';
import { getSoundTrack } from '../../../lib/sound-library';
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
      const packageOnly = form.get('packageOnly') === 'on';
      const sourceInput = form.get('source');
      const entry = await getAudioEntry(member, id, true);
      const track = entry?.sound_track_id ? await getSoundTrack(member,entry.sound_track_id) : null;
      const sourceUrl = entry?.widget_url ? readInsightSource(sourceInput, entry.widget_url) : undefined;
      if (sourceInput !== null && sourceUrl === undefined) {
        status = 'quelle';
      } else if (entry?.visible && needsTrackLink(entry.widget_url, sourceUrl ?? null)) {
        status = 'titellink';
      } else if (entry?.visible && entry.sound_track_id && (!track?.stored || !track.reviewed || ((packageOnly || priceRappen>0) && !track.paid))) {
        status = 'klang-lizenz';
      } else if (!metadata || releaseAt === undefined || priceRappen < 0 || priceRappen > 100000 || (packageOnly && (priceRappen > 0 || sourceInput !== null))) {
        status = 'ungueltig';
      } else if (await editAudioEntry(member, id, revision, { ...metadata, release_at: releaseAt, price_rappen: priceRappen, package_only: packageOnly }, sourceUrl)) {
        status = 'gespeichert';
      }
    } else if (operation === 'show' || operation === 'hide') {
      const visible = operation === 'show';
      const entry = visible ? await getAudioEntry(member, id, true) : null;
      const track = entry?.sound_track_id ? await getSoundTrack(member,entry.sound_track_id) : null;
      if (entry?.sound_track_id && (!track?.stored || !track.reviewed || ((entry.package_only || entry.price_rappen>0) && !track.paid))) {
        status = 'klang-lizenz';
      } else if (entry && entry.kind !== 'insight' && !entry.uploaded_at) {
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

export async function manageAudioEntry(id: string, revision: number, copyId: string, form: FormData) {
  const member = await requireAudioAdmin();
  if (!isAudioId(id) || !Number.isSafeInteger(revision) || revision < 1 || revision >= 2147483647) {
    redirect('/admin/audio?meldung=ungueltig');
  }

  const operation = form.get('operation');
  let status = 'konflikt';
  let target = id;
  let view = '';
  try {
    if (operation === 'archive' || operation === 'trash' || operation === 'restore') {
      if (await moveAudioEntry(member, id, revision, operation)) {
        status = { archive: 'archiviert', trash: 'in-papierkorb', restore: 'wiederhergestellt' }[operation];
        view = { archive: 'archiv', trash: 'papierkorb', restore: 'entwuerfe' }[operation];
      }
    } else if (operation === 'remove-cover' && await removeAudioCover(member, id, revision)) {
      status = 'bild-entfernt';
    } else if (operation === 'duplicate' && isAudioUuid(copyId) && copyId !== id && await duplicateAudioEntry(member, id, revision, copyId)) {
      status = 'dupliziert';
      target = copyId;
      view = 'entwuerfe';
    }
  } catch (error) {
    console.error('[RUNA NATURA] Audioverwaltung konnte nicht abgeschlossen werden', error);
    status = 'fehler';
  }

  redirect(`/admin/audio?meldung=${status}${view ? '&ansicht=' + view : ''}#audio-${target}`);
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
