import type { AudioPreset } from './audio-processing';

export const studioStateNameLimit = 90;
export const studioStateTable = 'runa_audio_work_states';
export const studioStateSelect = 'id,name,source_version,created_at,clip_start,clip_end,fade_in,fade_out,preset,source_level_db,music_level,ducking_db,music_track_id';

export type StudioSettings = {
  clip_start: number;
  clip_end: number | null;
  fade_in: number;
  fade_out: number;
  preset: AudioPreset;
  source_level_db: number;
  music_level: number;
  ducking_db: number;
  music_track_id: string | null;
};

export type StudioState = StudioSettings & {
  id: string;
  name: string;
  source_version: string;
  created_at: string;
};

export function readStudioSettings(value: unknown, duration: number): StudioSettings | null {
  if (!value || typeof value !== 'object') return null;
  const settings = value as StudioSettings;
  const { clip_start, clip_end, fade_in, fade_out, preset, source_level_db, music_level, ducking_db, music_track_id } = settings;
  const end = clip_end ?? duration;

  const between = (number: number, low: number, high: number) =>
    Number.isFinite(number) && number >= low && number <= high;

  if ((preset !== 'voice' && preset !== 'ambient')
      || !between(clip_start, 0, duration) || (clip_end !== null && !between(clip_end, 0, duration))
      || end <= clip_start || !between(fade_in, 0, 10) || !between(fade_out, 0, 10)
      || fade_in + fade_out > end - clip_start + 0.000001
      || !Number.isInteger(source_level_db) || !between(source_level_db, -12, 6)
      || !Number.isInteger(music_level) || !between(music_level, 0, 35)
      || ![0, 6, 10, 15].includes(ducking_db)
      || (music_track_id !== null && typeof music_track_id !== 'string')) return null;

  return { clip_start, clip_end, fade_in, fade_out, preset, source_level_db, music_level, ducking_db, music_track_id };
}
