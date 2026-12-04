import { AUDIO_UPLOAD_LIMIT } from '../../../../../lib/meditation-format';

export const PROCESSING_LIMIT_MINUTES = 30;
const sampleRate = 32000;
const maxSeconds = PROCESSING_LIMIT_MINUTES * 60;
const maxCombinedSeconds = 40 * 60;

export type AudioPreset = 'voice' | 'ambient';

export type AudioEncodingJob = {
  source: Float32Array[];
  background: Float32Array[] | null;
  sampleRate: number;
  preset: AudioPreset;
  musicLevel: number;
};

function checkDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new Error('Die Dauer der Datei konnte nicht gelesen werden.');
  }
  if (seconds > maxSeconds) {
    throw new Error(`Die Tonbearbeitung unterstützt Audiodateien bis ${PROCESSING_LIMIT_MINUTES} Minuten.`);
  }
}

function readDuration(src: string, signal: AbortSignal) {
  return new Promise<number>((resolve, reject) => {
    const player = new Audio();
    const timer = window.setTimeout(() => fail(), 10000);
    function cleanup() {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      player.onloadedmetadata = null;
      player.onerror = null;
      player.removeAttribute('src');
      player.load();
    }
    function fail() {
      cleanup();
      reject(new Error('Die Dauer der Datei konnte nicht gelesen werden.'));
    }
    function abort() {
      cleanup();
      reject(signal.reason);
    }
    player.onloadedmetadata = () => {
      const duration = player.duration;
      cleanup();
      resolve(duration);
    };
    player.onerror = fail;
    signal.addEventListener('abort', abort, { once: true });
    player.preload = 'metadata';
    player.src = src;
  });
}

async function decodeAudio(context: OfflineAudioContext, file: Blob, signal: AbortSignal) {
  if (!file.size || file.size > AUDIO_UPLOAD_LIMIT) {
    throw new Error('Wähle eine Audiodatei bis 40 MB.');
  }
  signal.throwIfAborted();
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  const audio = await context.decodeAudioData(bytes);
  signal.throwIfAborted();
  checkDuration(audio.duration);
  if (audio.numberOfChannels < 1 || audio.numberOfChannels > 2) {
    throw new Error('Die Tonbearbeitung unterstützt Mono- und Stereoaufnahmen.');
  }
  return Array.from({ length: audio.numberOfChannels }, (_, index) => audio.getChannelData(index));
}

function encodeMp3(job: AudioEncodingJob, signal: AbortSignal, onProgress: (progress: number) => void) {
  return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    const worker = new Worker(new URL('./encode-mp3.worker.ts', import.meta.url), { type: 'module' });
    function cleanup() {
      signal.removeEventListener('abort', abort);
      worker.terminate();
    }
    function abort() {
      cleanup();
      reject(signal.reason);
    }
    worker.onmessage = ({ data }: MessageEvent<
      { progress: number } | { bytes: ArrayBuffer } | { error: true }
    >) => {
      if ('progress' in data) {
        onProgress(data.progress);
        return;
      }
      cleanup();
      if ('bytes' in data) resolve(new Uint8Array(data.bytes));
      else reject(new Error('Die MP3-Vorschau konnte nicht erstellt werden.'));
    };
    worker.onerror = () => {
      cleanup();
      reject(new Error('Die MP3-Vorschau konnte nicht erstellt werden.'));
    };
    signal.addEventListener('abort', abort, { once: true });
    const buffers = [...job.source, ...(job.background ?? [])].map(channel => channel.buffer);
    try {
      worker.postMessage(job, buffers);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

export async function processRecording({
  sourceUrl, sourceSeconds, music, musicLevel, preset, signal, onProgress
}: {
  sourceUrl: string;
  sourceSeconds: number | null;
  music: File | null;
  musicLevel: number;
  preset: AudioPreset;
  signal: AbortSignal;
  onProgress: (progress: number) => void;
}) {
  if (typeof OfflineAudioContext === 'undefined' || typeof Worker === 'undefined') {
    throw new Error('Dieser Browser unterstützt die Tonbearbeitung nicht.');
  }
  signal.throwIfAborted();
  const originalSeconds = sourceSeconds ?? await readDuration(sourceUrl, signal);
  checkDuration(originalSeconds);

  if (music && musicLevel > 0) {
    if (!music.size || music.size > AUDIO_UPLOAD_LIMIT) {
      throw new Error('Wähle Hintergrundmusik als Audiodatei bis 40 MB.');
    }
    const url = URL.createObjectURL(music);
    try {
      const musicSeconds = await readDuration(url, signal);
      checkDuration(musicSeconds);
      if (originalSeconds + musicSeconds > maxCombinedSeconds) {
        throw new Error('Wähle eine kürzere Musikdatei. Aufnahme und Musik dürfen zusammen bis 40 Minuten dauern.');
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const response = await fetch(sourceUrl, { signal });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) {
    throw new Error('Die Originalaufnahme konnte nicht geladen werden.');
  }
  const context = new OfflineAudioContext(1, 1, sampleRate);
  const source = await decodeAudio(context, await response.blob(), signal);
  const background = music && musicLevel > 0 ? await decodeAudio(context, music, signal) : null;
  signal.throwIfAborted();
  if ((source[0].length + (background?.[0].length ?? 0)) > sampleRate * maxCombinedSeconds) {
    throw new Error('Aufnahme und Musik dürfen zusammen bis 40 Minuten dauern.');
  }

  onProgress(12);
  const bytes = await encodeMp3({ source, background, sampleRate, preset, musicLevel }, signal, onProgress);
  if (!bytes.length || bytes.length > AUDIO_UPLOAD_LIMIT) {
    throw new Error('Die bearbeitete Aufnahme überschreitet die Dateigrösse von 40 MB.');
  }
  return new File([bytes], 'runa-meditation-bearbeitet.mp3', { type: 'audio/mpeg' });
}
