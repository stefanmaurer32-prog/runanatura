import { AUDIO_BUCKET, AUDIO_UPLOAD_LIMIT, confirmAudioUpload, createAudioEntry, getAudioEntry, isAudioAdmin, isAudioId, readAudioMetadata } from '../../../../lib/runa-audio';
import { hasMp3Frames } from '../../../../lib/mp3';
import { getRunaMember } from '../../../../lib/runa-member';

const requestLimit = AUDIO_UPLOAD_LIMIT + 64 * 1024;

function goBack(status: string, id?: string) {
  const query = new URLSearchParams({ meldung: status });
  const fragment = id ? `#audio-${id}` : '';
  return new Response(null, { status: 303, headers: { Location: `/admin/audio?${query}${fragment}` } });
}

export async function POST(request: Request) {
  const member = await getRunaMember();
  const requestUrl = new URL(request.url);
  const host = request.headers.get('host') ?? requestUrl.host;
  const origin = request.headers.get('origin');
  if (!isAudioAdmin(member) || !origin || (origin !== `https://${host}` && origin !== `${requestUrl.protocol}//${host}`)) {
    return new Response('Zugriff nicht möglich', { status: 403 });
  }

  const contentType = request.headers.get('content-type');
  if (!request.body || !contentType?.startsWith('multipart/form-data;')) return goBack('upload-ungueltig');
  if (Number(request.headers.get('content-length')) > requestLimit) return goBack('upload-groesse');

  let size = 0;
  const body = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > requestLimit) throw new RangeError('Upload zu gross');
      controller.enqueue(chunk);
    }
  }));

  let form: FormData;
  try {
    form = await new Response(body, { headers: { 'Content-Type': contentType } }).formData();
  } catch {
    return goBack(size > requestLimit ? 'upload-groesse' : 'upload-ungueltig');
  }

  const id = form.get('id');
  const file = form.get('audio');
  const retry = form.get('operation') === 'retry';
  if (file instanceof File && file.size > AUDIO_UPLOAD_LIMIT) return goBack('upload-groesse');
  if (!isAudioId(id) || id.length !== 36 || !(file instanceof File) || !file.name.toLowerCase().endsWith('.mp3')) {
    return goBack('upload-ungueltig');
  }

  let reserved = retry;

  try {
    const bytes = await file.arrayBuffer();
    if (!hasMp3Frames(new Uint8Array(bytes))) return goBack('upload-ungueltig');
    const hash = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
    const audioKey = `audiothek/${id}/${hash}.mp3`;

    if (retry) {
      const entry = await getAudioEntry(member, id, true);
      if (entry?.kind !== 'mp3' || entry.audio_key !== audioKey) return goBack('upload-andere-datei', id);
      if (entry.uploaded_at) return goBack('entwurf', id);
    } else {
      const metadata = readAudioMetadata(form);
      if (!metadata) return goBack('upload-ungueltig');
      const created = await createAudioEntry(member, id, metadata, { kind: 'mp3', audioKey });
      if (!created) return goBack('konflikt');
      reserved = true;
    }

    const { error } = await member.supabase.storage.from(AUDIO_BUCKET).upload(audioKey, bytes, {
      contentType: 'audio/mpeg', cacheControl: '0', upsert: false
    });
    // The write may have succeeded even when Storage reports a retry or a lost response.
    if (!await confirmAudioUpload(member, id, audioKey)) throw error ?? new Error('Audioobjekt fehlt');
    return goBack('entwurf', id);
  } catch (error) {
    console.error('[RUNA NATURA] MP3 konnte nicht gespeichert werden', error);
    return reserved ? goBack('upload-fortsetzen', id) : goBack('fehler');
  }
}
