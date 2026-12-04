'use server';

import { getAudioEntry, isAudioId, isAudioUuid, requireAudioAdmin } from '../../../../../lib/runa-audio';
import { PROCESSING_LIMIT_MINUTES } from './audio-clip';
import { readStudioSettings, studioStateNameLimit, studioStateSelect, studioStateTable, type StudioSettings, type StudioState } from './studio-state';

type SaveResult = { status: 'saved'; state: StudioState }
  | { status: 'source' | 'invalid' | 'unavailable' | 'error' };

export async function saveStudioState(
  entryId: string, sourceVersion: string, id: string, name: string, draft: StudioSettings
): Promise<SaveResult> {
  const admin = await requireAudioAdmin();
  if (!isAudioId(entryId) || !isAudioUuid(id) || typeof name !== 'string'
    || !name.trim() || name.trim().length > studioStateNameLimit
    || typeof sourceVersion !== 'string' || !/^[a-f0-9]{64}\.(mp3|wav|m4a|webm)$/.test(sourceVersion)) {
    return { status: 'invalid' };
  }

  try {
    const source = await getAudioEntry(admin, entryId, true);
    if (!source || source.lifecycle !== 'active' || !source.uploaded_at || source.audio_key?.split('/').at(-1) !== sourceVersion) {
      return { status: 'source' };
    }

    const cap = PROCESSING_LIMIT_MINUTES * 60;
    const duration = source.duration_seconds ?? cap;
    const settings = duration <= cap ? readStudioSettings(draft, duration) : null;
    if (!settings || (settings.music_track_id !== null && (!isAudioUuid(settings.music_track_id) || source.sound_track_id))) {
      return { status: 'invalid' };
    }

    const record = { ...settings, id, entry_id: entryId, source_version: sourceVersion, name: name.trim() };
    const { supabase } = admin;
    const result = await supabase.from(studioStateTable).insert(record).select(studioStateSelect).single();
    if (!result.error) return { status: 'saved', state: result.data as StudioState };
    if (result.error.code === '42501') return { status: 'unavailable' };
    if (result.error.code === '23505') {
      const previous = await supabase.from(studioStateTable).select(studioStateSelect).eq('id', id).eq('entry_id', entryId).maybeSingle();
      if (previous.error) throw previous.error;
      const saved = previous.data as StudioState | null;
      if (saved && Object.entries(record).every(([field, value]) => field === 'entry_id' || Reflect.get(saved, field) === value)) {
        return { status: 'saved', state: saved };
      }
    }
    throw result.error;
  } catch (error) {
    console.error('[RUNA NATURA] Audio-Arbeitsstand konnte nicht gespeichert werden', error);
    return { status: 'error' };
  }
}

export async function deleteStudioState(entryId: string, id: string) {
  const { supabase } = await requireAudioAdmin();
  if (!isAudioId(entryId) || !isAudioUuid(id)) return false;
  const { error } = await supabase.from(studioStateTable).delete().eq('entry_id', entryId).eq('id', id);
  if (error) console.error('[RUNA NATURA] Audio-Arbeitsstand konnte nicht entfernt werden', error);
  return !error;
}
