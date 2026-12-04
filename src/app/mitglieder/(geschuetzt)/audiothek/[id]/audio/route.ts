import { canPlayAudio, getAudioEntry, isAudioAdmin, isAudioId } from '../../../../../../lib/runa-audio';
import { getRunaMember } from '../../../../../../lib/runa-member';
import { audioMimeTypes } from '../../../../../../lib/meditation-format';
import { privateMediaHeaders, serveMeditationAsset } from '../../../../../../lib/meditation-stream';

type RouteContext = { params: Promise<{ id: string }> };

async function serveAudio(request: Request, { params }: RouteContext) {
  const headers = privateMediaHeaders();
  const member = await getRunaMember();
  if (!member) return new Response(null, { status: 403, headers });
  const { id } = await params;
  if (!isAudioId(id)) return new Response(null, { status: 404, headers });

  try {
    const preview = isAudioAdmin(member) && new URL(request.url).searchParams.get('vorschau') === '1';
    const entry = await getAudioEntry(member, id, preview);
    if (!entry || entry.kind === 'insight' || !entry.uploaded_at || !entry.audio_key
        || !entry.audio_key.startsWith(`audiothek/${id}/`)
        || !entry.audio_key.endsWith('.' + entry.kind)) {
      return new Response(null, { status: 404, headers });
    }
    if (!await canPlayAudio(member, entry)) return new Response(null, { status: 403, headers });
    return await serveMeditationAsset(request, entry.audio_key, audioMimeTypes[entry.kind], headers);
  } catch (error) {
    if (!request.signal.aborted) console.error('[RUNA NATURA] Audiodatei konnte nicht geladen werden', error);
    return new Response(null, { status: 503, headers });
  }
}

export const GET = serveAudio;
export const HEAD = serveAudio;
