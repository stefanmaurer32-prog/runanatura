export type AudioClip = {
  start: number;
  end: number | null;
  fadeIn: number;
  fadeOut: number;
};

export const minimumClipSeconds = 0.1;
export const maxFadeSeconds = 10;
export const fullClip: AudioClip = { start: 0, end: null, fadeIn: 0, fadeOut: 0 };

export type ClipDraft = Record<keyof AudioClip, string>;
export const initialClipDraft: ClipDraft = { start: '0', end: '', fadeIn: '0', fadeOut: '0' };

export function clipProblem(clip: AudioClip, duration: number) {
  const end = clip.end ?? duration;
  const length = end - clip.start;
  const tolerance = 0.000001;
  if (!Number.isFinite(clip.start) || !Number.isFinite(end) || clip.start < 0 || end > duration + tolerance
      || length < Math.min(minimumClipSeconds, duration) - tolerance) {
    return 'Wähle Start und Ende innerhalb der Aufnahme. Der Ausschnitt muss mindestens 0,1 Sekunden lang sein.';
  }
  const { fadeIn, fadeOut } = clip;
  if (![fadeIn, fadeOut].every(value => Number.isFinite(value) && value >= 0 && value <= maxFadeSeconds)
      || fadeIn + fadeOut > length + tolerance) {
    return 'Wähle Blenden zwischen 0 und 10 Sekunden. Zusammen dürfen sie höchstens so lang sein wie der Ausschnitt.';
  }
  return null;
}

export function readClipDraft(draft: ClipDraft) {
  const parse = (value: string) => value.trim() ? Number(value.trim().replace(',', '.')) : NaN;
  return {
    start: parse(draft.start),
    end: draft.end === '' ? null : parse(draft.end),
    fadeIn: parse(draft.fadeIn),
    fadeOut: parse(draft.fadeOut)
  };
}

export function timelineTime(seconds: number, precise = false) {
  const centiseconds = Math.round(seconds * 100);
  const minutes = Math.floor(centiseconds / 6000);
  const remainder = Math.floor(centiseconds / 100) % 60;
  const time = `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
  return precise ? `${time},${String(centiseconds % 100).padStart(2, '0')}` : time;
}
