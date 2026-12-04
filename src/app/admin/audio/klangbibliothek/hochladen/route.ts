import { AUDIO_BUCKET, AUDIO_UPLOAD_LIMIT, isAudioAdmin, isAudioUuid } from '../../../../../lib/runa-audio';
import { getRunaMember } from '../../../../../lib/runa-member';
import { readAudioMultipart, sameOriginAudioPost } from '../../../../../lib/meditation-upload';
import { getSoundTrack, readSoundFile, readSoundMetadata, soundMimeTypes, soundTable } from '../../../../../lib/sound-library';

function back(status:string,id?:string) {
  const query=new URLSearchParams({meldung:status});
  return new Response(null,{status:303,headers:{Location:`/admin/audio/klangbibliothek?${query}${id?'#klang-'+id:''}`}});
}

export async function POST(request:Request) {
  const admin=await getRunaMember();
  if (!isAudioAdmin(admin)||!sameOriginAudioPost(request)) return new Response(null,{status:403});
  const data=await readAudioMultipart(request,AUDIO_UPLOAD_LIMIT+64*1024);
  if ('error' in data) return back(data.error);
  const {form}=data;
  const id=form.get('id');
  const file=form.get('file');
  if (!isAudioUuid(id) || !(file instanceof File) || !file.size) return back('upload-ungueltig');
  if (file.size>AUDIO_UPLOAD_LIMIT) return back('upload-groesse',id);
  const track=await readSoundFile(file);
  if (!track) return back('upload-ungueltig',id);

  const hash=Buffer.from(await crypto.subtle.digest('SHA-256',track.bytes)).toString('hex');
  const key=`klangbibliothek/${id}/${hash}.${track.format}`;
  const {supabase}=admin;
  let reserved=false;
  try {
    const existing=await getSoundTrack(admin,id);
    if (existing && existing.object_key!==key) return back('andere-datei',id);
    if (existing?.stored) return back('importiert',id);
    if (!existing) {
      const metadata=readSoundMetadata(form);
      if (!metadata) return back('ungueltig');
      const {error}=await supabase.from(soundTable).insert({
        id,...metadata,format:track.format,object_key:key,duration_seconds:track.duration,size_bytes:track.bytes.byteLength
      });
      if (error) {
        if (error.code!=='23505' || (await getSoundTrack(admin,id))?.object_key!==key) throw error;
      }
    }
    reserved=true;

    await supabase.storage.from(AUDIO_BUCKET).upload(key,track.bytes,{
      contentType:soundMimeTypes[track.format],cacheControl:'0',upsert:false
    });
    // The policy checks that the object exists, including a retry of an already uploaded object.
    const {data:saved,error}=await supabase.from(soundTable).update({stored:true})
      .eq('id',id).eq('object_key',key).select('id').maybeSingle();
    if (error || !saved) return back('upload-fortsetzen',id);
    return back('importiert',id);
  } catch (error) {
    console.error('[RUNA NATURA] Klangimport konnte nicht bestätigt werden',error);
    return back(reserved?'upload-fortsetzen':'fehler',id);
  }
}
