'use server';

import { redirect } from 'next/navigation';
import { AUDIO_BUCKET, isAudioId, requireAudioAdmin } from '../../../../lib/runa-audio';
import { purgeConfirmation, trashPageSize } from './types';

type AudioAdmin = Awaited<ReturnType<typeof requireAudioAdmin>>;

const root = '/admin/audio/papierkorb';
const audioFile = /^audiothek\/([^/]+)\/([a-f0-9]{64}\.(mp3|m4a|wav|webm)|cover-[a-f0-9]{64}\.(jpg|png|webp))$/;

async function cleanAudioFiles({ supabase }: AudioAdmin, ids: string[]) {
  const { data, error } = await supabase.rpc('runa_audio_purge_pending_files', { p_ids: ids });
  if (error) throw error;
  const files = (data ?? []) as { entry_id: string; name: string }[];
  const allowed = new Set(ids);

  if (files.some(file => !allowed.has(file.entry_id) || file.name.match(audioFile)?.[1] !== file.entry_id)) {
    throw new Error('Unerwarteter Pfad im Löschprotokoll.');
  }
  if (files.length) {
    const removed = await supabase.storage.from(AUDIO_BUCKET).remove(files.map(file => file.name));
    if (removed.error) throw removed.error;
  }
  const result = await supabase.rpc('runa_finish_audio_purge', { p_ids: ids });
  if (result.error) throw result.error;
  return Number(result.data) === 0;
}

export async function purgeAudioSelection(form: FormData) {
  const admin = await requireAudioAdmin();
  const confirmation = form.get('confirmation');
  const values = form.getAll('target');
  if (typeof confirmation !== 'string' || confirmation.trim().toUpperCase() !== purgeConfirmation
      || !values.length || values.length > trashPageSize) redirect(root + '?meldung=bestaetigen');

  const targets = new Map<string, number>();
  for (const value of values) {
    if (typeof value !== 'string') redirect(root + '?meldung=bestaetigen');
    const [id, raw, extra] = value.split(':');
    const revision = Number(raw);
    if (!isAudioId(id) || !raw || extra !== undefined || !Number.isInteger(revision)
      || revision < 1 || revision > 2147483647 || targets.has(id)) redirect(root + '?meldung=bestaetigen');
    targets.set(id, revision);
  }

  const result = await admin.supabase.rpc('runa_queue_audio_purge', {
    p_targets: Array.from(targets, ([id, revision]) => ({ id, revision })),
    p_confirmation: purgeConfirmation
  });
  if (result.error) {
    console.error('[RUNA NATURA] Papierkorb konnte nicht geprüft werden', result.error);
    redirect(root + '?meldung=pruefen');
  }
  const rows = (result.data ?? []) as { entry_id: string; status: 'queued' | 'done' | 'blocked' | 'changed' }[];
  const queued = rows.filter(row => row.status === 'queued').map(row => row.entry_id);
  const changed = rows.length !== targets.size || rows.some(row => row.status === 'changed' || row.status === 'blocked');
  const pending = queued.length > 0 && !await cleanAudioFiles(admin, queued).catch(error => {
    console.error('[RUNA NATURA] Dateibereinigung bleibt im Papierkorbprotokoll offen', error);
    return false;
  });
  const params = new URLSearchParams();
  params.set('meldung', pending ? 'dateien' : changed ? 'pruefen' : 'geloescht');
  if (pending && changed) params.set('teilweise', '1');
  redirect(root + '?' + params);
}

export async function retryAudioCleanup(id: string) {
  const admin = await requireAudioAdmin();
  if (!isAudioId(id)) redirect(root);
  const complete = await cleanAudioFiles(admin, [id]).catch(error => {
    console.error('[RUNA NATURA] Dateibereinigung bleibt im Papierkorbprotokoll offen', error);
    return false;
  });
  redirect(root + (complete ? '?meldung=bereinigt' : '?meldung=dateien'));
}
