export const AUDIO_UPLOAD_LIMIT = 40 * 1024 * 1024;
export const audioMimeTypes = { mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', webm: 'audio/webm' } as const;
export type RecordingFormat = keyof typeof audioMimeTypes;

export const coverMimeTypes = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;

export function isRecordingFormat(value: string): value is RecordingFormat {
  return Object.hasOwn(audioMimeTypes, value);
}

export function audioDurationLabel(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}
