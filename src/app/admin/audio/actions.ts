'use server';

import { redirect } from 'next/navigation';

import { createAudioEntry, editAudioEntry, getAudioEntry, isAudioId, needsTrackLink, readAudioMetadata, readInsightEmbed, readInsightSource, requireAudioAdmin, setAudioVisibility } from '../../../lib/runa-audio';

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
      const sourceInput = form.get('source');
      const entry = sourceInput === null ? null : await getAudioEntry(member, id, true);
      const sourceUrl = entry?.widget_url ? readInsightSource(sourceInput, entry.widget_url) : undefined;
      if (sourceInput !== null && sourceUrl === undefined) {
        status = 'quelle';
      } else if (entry?.visible && needsTrackLink(entry.widget_url, sourceUrl ?? null)) {
        status = 'titellink';
      } else if (!metadata) {
        status = 'ungueltig';
      } else if (await editAudioEntry(member, id, revision, metadata, sourceUrl)) {
        status = 'gespeichert';
      }
    } else if (operation === 'show' || operation === 'hide') {
      const visible = operation === 'show';
      const entry = visible ? await getAudioEntry(member, id, true) : null;
      if (entry?.kind === 'mp3' && !entry.uploaded_at) {
        status = 'upload-fortsetzen';
      } else if (entry && needsTrackLink(entry.widget_url, entry.source_url)) {
        status = 'titellink';
      } else if (await setAudioVisibility(member, id, revision, visible)) {
        status = visible ? 'sichtbar' : 'verborgen';
      }
    }
  } catch (error) {
    console.error('[RUNA NATURA] Audiothek konnte nicht aktualisiert werden', error);
    status = 'fehler';
  }

  redirect(`/admin/audio?meldung=${status}`);
}
