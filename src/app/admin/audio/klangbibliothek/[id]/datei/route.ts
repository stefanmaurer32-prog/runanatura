import { isAudioAdmin, isAudioUuid } from '../../../../../../lib/runa-audio';
import { getRunaMember } from '../../../../../../lib/runa-member';
import { privateMediaHeaders, serveMeditationAsset } from '../../../../../../lib/meditation-stream';
import { getSoundTrack, isSoundFormat, soundMimeTypes } from '../../../../../../lib/sound-library';

async function serve(request:Request,{params}:{params:Promise<{id:string}>}) {
  const admin=await getRunaMember();
  const headers=privateMediaHeaders();
  if (!isAudioAdmin(admin)) return new Response(null,{status:403,headers});
  const {id}=await params;
  if (!isAudioUuid(id)) return new Response(null,{status:404,headers});
  try {
    const track=await getSoundTrack(admin,id);
    if (!track?.stored||!isSoundFormat(track.format)||!track.object_key.startsWith(`klangbibliothek/${id}/`)) {
      return new Response(null,{status:404,headers});
    }
    return await serveMeditationAsset(request,track.object_key,soundMimeTypes[track.format],headers);
  } catch(error) {
    if (!request.signal.aborted) console.error('[RUNA NATURA] Klangdatei konnte nicht geladen werden',error);
    return new Response(null,{status:503,headers});
  }
}

export const GET=serve;
export const HEAD=serve;
