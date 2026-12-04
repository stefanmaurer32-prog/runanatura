import { AUDIO_BUCKET, AUDIO_UPLOAD_LIMIT, COVER_UPLOAD_LIMIT, confirmAudioUpload, createAudioEntry, getAudioEntry, isAudioAdmin, isAudioId, isAudioUuid, readAudioMetadata, replaceAudioAsset } from '../../../../lib/runa-audio';
import { audioMimeTypes, coverMimeTypes } from '../../../../lib/meditation-format';
import { readAudioMultipart, readCoverExtension, readRecordingFile, sameOriginAudioPost } from '../../../../lib/meditation-upload';
import { getSoundTrack } from '../../../../lib/sound-library';
import { getRunaMember } from '../../../../lib/runa-member';

const requestLimit = AUDIO_UPLOAD_LIMIT + 64 * 1024;

function goBack(status: string, id?: string) {
  const query = new URLSearchParams({ meldung: status });
  const fragment = id ? `#audio-${id}` : '';
  return new Response(null, { status: 303, headers: { Location: `/admin/audio?${query}${fragment}` } });
}

export async function POST(request: Request) {
  const member = await getRunaMember();
  if (!isAudioAdmin(member) || !sameOriginAudioPost(request)) {
    return new Response('Zugriff nicht möglich', { status: 403 });
  }

  const data = await readAudioMultipart(request,requestLimit);
  if ('error' in data) return goBack(data.error);
  const {form}=data;

  const id = form.get('id');
  const operation = form.get('operation');
  const uploadingCover = operation === 'cover';
  const file = form.get(uploadingCover ? 'cover' : 'audio');
  const retry = operation === 'retry';
  const replacing = operation === 'replace';
  if (!isAudioId(id) || !(file instanceof File) || file.size === 0) return goBack('upload-ungueltig');
  if (file.size > (uploadingCover ? COVER_UPLOAD_LIMIT : AUDIO_UPLOAD_LIMIT)) {
    return goBack(uploadingCover ? 'bild-groesse' : 'upload-groesse', id);
  }
  if (!uploadingCover && !isAudioUuid(id)) return goBack('upload-ungueltig');

  let reserved = retry;
  try {
    if (uploadingCover || replacing) {
      const revision = Number(form.get('revision'));
      if (!Number.isSafeInteger(revision) || revision < 1 || revision >= 2147483647) return goBack('ungueltig', id);
      const entry = await getAudioEntry(member, id, true);
      if (!entry || entry.lifecycle !== 'active' || entry.revision !== revision || (!uploadingCover && entry.kind === 'insight')) {
        return goBack('konflikt', id);
      }

      const recording = uploadingCover ? null : await readRecordingFile(file);
      const cover = uploadingCover ? new Uint8Array(await file.arrayBuffer()) : null;
      const extension = cover && readCoverExtension(cover);
      if (!recording && !extension) return goBack(uploadingCover ? 'bild-ungueltig' : 'upload-ungueltig', id);
      const bytes = recording?.bytes ?? cover!;
      const hash = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
      const key = `audiothek/${id}/${uploadingCover ? 'cover-' : ''}${hash}.${recording?.kind ?? extension}`;

      if (uploadingCover ? entry.cover_key === key : entry.audio_key === key && entry.uploaded_at) {
        return goBack('gespeichert', id);
      }
      const contentType = recording ? audioMimeTypes[recording.kind] : coverMimeTypes[extension!];
      const { error } = await member.supabase.storage.from(AUDIO_BUCKET).upload(key, bytes, {
        contentType, cacheControl: '0', upsert: false
      });
      if (await replaceAudioAsset(member, id, revision, key, recording?.kind ?? 'cover', recording?.duration ?? null)) {
        return goBack('gespeichert', id);
      }
      if (error) throw error;
      return goBack('konflikt', id);
    }

    const captured = form.get('recordedSeconds');
    const recordedSeconds = typeof captured === 'string' && /^[1-9][0-9]{0,4}$/.test(captured)
      ? Number(captured) : undefined;
    const recording = await readRecordingFile(file, recordedSeconds);
    if (!recording) return goBack('upload-ungueltig', id);
    const { bytes, kind, duration } = recording;
    const hash = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
    const audioKey = `audiothek/${id}/${hash}.${kind}`;
    if (retry) {
      const entry = await getAudioEntry(member, id, true);
      if (entry?.lifecycle !== 'active' || entry.kind !== kind || entry.audio_key !== audioKey) return goBack('upload-andere-datei', id);
      if (entry.uploaded_at) return goBack('entwurf', id);
    } else {
      const metadata = readAudioMetadata(form);
      if (!metadata) return goBack('upload-ungueltig');
      const previousId = form.get('sourceEntry');
      const chosenId = form.get('soundTrack');
      if ((previousId !== null && !isAudioId(previousId)) || (chosenId !== null && !isAudioUuid(chosenId))) {
        return goBack('upload-ungueltig');
      }
      const previous = previousId ? await getAudioEntry(member, previousId, true) : null;
      if (previousId && (!previous || previous.kind==='insight' || previous.lifecycle!=='active' || !previous.uploaded_at)) {
        return goBack('konflikt',id);
      }
      if (chosenId && previous?.sound_track_id && chosenId!==previous.sound_track_id) return goBack('klang-lizenz',id);
      const trackId = previous?.sound_track_id ?? chosenId ?? undefined;
      if (trackId) {
        const track=await getSoundTrack(member,trackId);
        if (!track?.stored || !track.reviewed || (chosenId && track.archived && !previous?.sound_track_id)) {
          return goBack('klang-lizenz',id);
        }
      }
      if (!await createAudioEntry(member, id, metadata, { kind, audioKey, duration, soundTrackId:trackId })) return goBack('konflikt');
      reserved = true;
    }

    const { error } = await member.supabase.storage.from(AUDIO_BUCKET).upload(audioKey, bytes, {
      contentType: audioMimeTypes[kind], cacheControl: '0', upsert: false
    });
    if (!await confirmAudioUpload(member, id, audioKey)) throw error ?? new Error('Audioobjekt fehlt');
    return goBack('entwurf', id);
  } catch (error) {
    console.error('[RUNA NATURA] Datei konnte nicht gespeichert werden', error);
    return reserved ? goBack('upload-fortsetzen', id) : goBack('fehler', id);
  }
}
