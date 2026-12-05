export const AUDIO_UPLOAD_LIMIT = 40 * 1024 * 1024;
export const audioMimeTypes = { mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', webm: 'audio/webm' } as const;
export type RecordingFormat = keyof typeof audioMimeTypes;

export const coverMimeTypes = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;

export function isAudioUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
}

export function isAudioId(value: unknown): value is string {
  return typeof value === 'string' && (
    ['waldspaziergang-schweizerdeutsch', 'achtsamkeit-auf-schweizerdeutsch'].includes(value) || isAudioUuid(value)
  );
}

export function meditationInLibraryHref(id: string, course?: { slug: string; id?: string }) {
  if (!course) return `/mitglieder/audiothek?meditation=${encodeURIComponent(id)}`;
  const query = new URLSearchParams({ meditation: id, kurs: course.slug });
  if (course.id) query.set('lektion', course.id);
  return `/mitglieder/audiothek?${query}`;
}

export function isRecordingFormat(value: string): value is RecordingFormat {
  return Object.hasOwn(audioMimeTypes, value);
}

export function audioDurationLabel(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}
