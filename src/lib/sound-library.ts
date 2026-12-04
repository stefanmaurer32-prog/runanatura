import 'server-only';

import { audioMimeTypes, isRecordingFormat } from './meditation-format';
import { parseBuffer } from 'music-metadata';
import { readRecordingFile } from './meditation-upload';
import type { requireAudioAdmin } from './runa-audio';

export const soundMimeTypes = { mp3:audioMimeTypes.mp3, wav:audioMimeTypes.wav, m4a:audioMimeTypes.m4a, ogg:'audio/ogg', flac:'audio/flac' } as const;
export type SoundFormat = keyof typeof soundMimeTypes;
export const soundTable = 'runa_sound_tracks';

export const soundCategories = [
  'Entspannungsmusik','Meditationsmusik','Sanfte Klaviermusik','Klangschalen','Ambient-Musik',
  'Schlafmusik','Waldgeräusche','Meeresrauschen','Regen','Wasserfälle und Bachgeräusche',
  'Vogelgesang','Wind und Naturgeräusche','Sanfte instrumentale Musik','Spirituelle Klangwelten'
];

type Admin = Awaited<ReturnType<typeof requireAudioAdmin>>;
type SoundMetadata = {
  title: string; artist: string; category: string; origin: 'own'|'import'; license: string;
  source_url: string | null; proof: string; commercial: boolean; derivatives: boolean; paid: boolean;
  attribution_required: boolean; credit: string;
};
export type SoundTrack = SoundMetadata & {
  id: string; object_key: string; format: SoundFormat; duration_seconds: number; size_bytes: number;
  stored: boolean; archived: boolean; reviewed: boolean; revision: number; created_at: string;
};

export type SoundOption = Pick<SoundTrack,'id'|'title'|'artist'|'category'|'paid'>;

export function isSoundFormat(value: string): value is SoundFormat {
  return Object.hasOwn(soundMimeTypes,value);
}

export async function readSoundFile(file:File) {
  const format=file.name.split('.').at(-1)?.toLowerCase()??'';
  if (!isSoundFormat(format)) return null;

  if (isRecordingFormat(format)) {
    const recording=await readRecordingFile(file);
    return recording && {format,bytes:recording.bytes,duration:recording.duration};
  }

  const bytes=new Uint8Array(await file.arrayBuffer());
  const marker=Buffer.from(bytes.subarray(0,4)).toString('ascii');
  if (marker!==(format==='ogg'?'OggS':'fLaC')) return null;
  try {
    const parsed=await parseBuffer(bytes,{mimeType:soundMimeTypes[format]},{duration:true,skipCovers:true});
    if (parsed.format.trackInfo?.some(track=>track.video)) return null;
    if (format==='ogg' && !/^(?:vorbis i|opus|flac)$/i.test(parsed.format.codec??'')) return null;
    const duration=Math.ceil(parsed.format.duration??0);
    if (!parsed.format.numberOfChannels || !Number.isFinite(duration) || duration<1 || duration>43200) return null;
    return {format,bytes,duration};
  } catch {
    return null;
  }
}

function readText(form:FormData,key:string,limit:number) {
  const value=form.get(key);
  return value===null?'':typeof value==='string'&&value.trim().length<=limit?value.trim():null;
}

export function readSoundMetadata(form:FormData): SoundMetadata | null {
  const title=readText(form,'title',140);
  const artist=readText(form,'artist',140);
  const category=readText(form,'category',90);
  const license=readText(form,'license',120);
  const proof=readText(form,'proof',3000);
  const credit=readText(form,'credit',420);
  const rawUrl=readText(form,'source',900);
  const origin=form.get('origin');
  if (!title || artist===null || !category || license===null || proof===null || credit===null
      || rawUrl===null || (origin!=='own'&&origin!=='import')) return null;
  if (rawUrl) {
    try {
      const url=new URL(rawUrl);
      if (url.protocol!=='https:' || url.username || url.password || /[\s\\\u0000-\u001f]/u.test(rawUrl)) return null;
    } catch { return null; }
  }
  return {
    title,artist,category,origin,license,proof,credit,source_url:rawUrl||null,
    commercial:form.get('commercial')==='on',derivatives:form.get('derivatives')==='on',
    paid:form.get('paid')==='on',attribution_required:form.get('attribution')==='on'
  };
}

export function validSoundReview(record:SoundMetadata) {
  return Boolean(record.license && record.proof && record.commercial && record.derivatives
    && (record.origin==='own' || record.source_url) && (!record.attribution_required || record.credit));
}

export async function listSoundTracks({supabase}:Admin) {
  const {data,error}=await supabase.from(soundTable).select('*').order('created_at',{ascending:false});
  if (error) throw error;
  return data as SoundTrack[];
}

export async function getSoundTrack({supabase}:Admin,id:string) {
  const {data,error}=await supabase.from(soundTable).select('*').eq('id',id).maybeSingle();
  if (error) throw error;
  return data as SoundTrack | null;
}

export type SoundCredits = { entry_id: string; credit: string; source_url: string | null; license: string };
