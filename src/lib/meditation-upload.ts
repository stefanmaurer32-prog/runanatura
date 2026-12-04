import 'server-only';

import { parseBuffer } from 'music-metadata';
import { hasMp3Frames } from './mp3';
import { audioMimeTypes, isRecordingFormat } from './meditation-format';

export async function readRecordingFile(file: File, recordedSeconds?: number) {
  const kind = file.name.split('.').at(-1)?.toLowerCase() ?? '';
  if (!isRecordingFormat(kind)) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const header = Buffer.from(bytes.subarray(0, 12)).toString('ascii');
  const matches = {
    mp3: () => hasMp3Frames(bytes),
    wav: () => header.startsWith('RIFF') && header.endsWith('WAVE'),
    m4a: () => header.slice(4, 8) === 'ftyp',
    webm: () => Buffer.from(bytes.subarray(0, 4)).toString('hex') === '1a45dfa3'
  };
  if (!matches[kind]()) return null;

  try {
    const { format } = await parseBuffer(bytes, { mimeType: audioMimeTypes[kind] }, { duration: true, skipCovers: true });
    if (kind === 'webm' && (format.container !== 'EBML/webm' || format.trackInfo?.some(track => track.video))) return null;
    // Fragmented MP4 from MediaRecorder may only contain the first fragment's duration.
    const duration = kind === 'm4a' && recordedSeconds !== undefined
      ? recordedSeconds
      : Math.ceil(format.duration ?? 0);
    if (!format.numberOfChannels || duration < 1 || duration > 43200 || !Number.isFinite(duration)) return null;
    return { kind, duration, bytes };
  } catch {
    return null;
  }
}

export function readCoverExtension(bytes: Uint8Array) {
  const head = Buffer.from(bytes.subarray(0, 16));
  if (head.length < 16) return null;
  if (head.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (head.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg';
  if (head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export async function readAudioMultipart(request:Request,limit:number): Promise<
  {form:FormData}|{error:'upload-ungueltig'|'upload-groesse'}
> {
  const contentType=request.headers.get('content-type');
  if (!request.body || !contentType?.startsWith('multipart/form-data;')) return {error:'upload-ungueltig'} as const;
  if (Number(request.headers.get('content-length'))>limit) return {error:'upload-groesse'} as const;
  let size=0;
  const stream=request.body.pipeThrough(new TransformStream<Uint8Array,Uint8Array>({
    transform(chunk,controller) {
      size+=chunk.byteLength;
      if (size>limit) throw new RangeError('Upload zu gross');
      controller.enqueue(chunk);
    }
  }));
  try {
    return {form:await new Response(stream,{headers:{'Content-Type':contentType}}).formData()} as const;
  } catch {
    return {error:size>limit?'upload-groesse':'upload-ungueltig'} as const;
  }
}

export function sameOriginAudioPost(request:Request) {
  const url=new URL(request.url);
  const host=request.headers.get('host')??url.host;
  const origin=request.headers.get('origin');
  return Boolean(origin && (origin===`https://${host}` || origin===`${url.protocol}//${host}`));
}
