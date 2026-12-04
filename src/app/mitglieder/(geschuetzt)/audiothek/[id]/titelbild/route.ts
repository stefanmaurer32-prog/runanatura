import { getAudioEntry, isAudioAdmin, isAudioId } from '../../../../../../lib/runa-audio';
import { coverMimeTypes } from '../../../../../../lib/meditation-format';
import { privateMediaHeaders, serveMeditationAsset } from '../../../../../../lib/meditation-stream';
import { getRunaMember } from '../../../../../../lib/runa-member';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const member = await getRunaMember();
  const headers = privateMediaHeaders();
  if (!member) return new Response(null, { status: 403, headers });
  const { id } = await params;
  if (!isAudioId(id)) return new Response(null, { status: 404, headers });

  try {
    const preview = isAudioAdmin(member) && new URL(request.url).searchParams.get('vorschau') === '1';
    const entry = await getAudioEntry(member, id, preview);
    const format = entry?.cover_key?.match(/[.](jpg|png|webp)$/)?.[1] as keyof typeof coverMimeTypes | undefined;
    if (!entry?.cover_key || !entry.cover_key.startsWith(`audiothek/${id}/cover-`) || !format) {
      return new Response(null, { status: 404, headers });
    }
    return await serveMeditationAsset(request, entry.cover_key, coverMimeTypes[format], headers);
  } catch (error) {
    if (!request.signal.aborted) console.error('[RUNA NATURA] Titelbild konnte nicht geladen werden', error);
    return new Response(null, { status: 503, headers });
  }
}
