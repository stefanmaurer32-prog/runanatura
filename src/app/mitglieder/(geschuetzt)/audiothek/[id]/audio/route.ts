import { AUDIO_BUCKET, getAudioEntry, isAudioAdmin, isAudioId } from '../../../../../../lib/runa-audio';
import { getRunaMember } from '../../../../../../lib/runa-member';
import { createAdminClient } from '../../../../../../lib/supabase/admin';

const audioPath = /^audiothek\/[0-9a-f-]{36}\/[a-f0-9]{64}\.mp3$/;
type RouteContext = { params: Promise<{ id: string }> };

async function serveAudio(request: Request, { params }: RouteContext) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const member = await getRunaMember();
  if (!member) return new Response(null, { status: 403, headers });
  const { id } = await params;
  if (!isAudioId(id)) return new Response(null, { status: 404, headers });

  try {
    const preview = isAudioAdmin(member) && new URL(request.url).searchParams.get('vorschau') === '1';
    const entry = await getAudioEntry(member, id, preview);
    if (entry?.kind !== 'mp3' || !entry.uploaded_at || !entry.audio_key || !audioPath.test(entry.audio_key)) {
      return new Response(null, { status: 404, headers });
    }

    // Keep the storage URL on the server. Every request first checks the current member and entry.
    const storage = createAdminClient().storage.from(AUDIO_BUCKET);
    const signed = await storage.createSignedUrl(entry.audio_key, 60);
    if (signed.error) {
      if ('statusCode' in signed.error && String(signed.error.statusCode) === '404') return new Response(null, { status: 404, headers });
      throw signed.error;
    }
    const url = new URL(signed.data.signedUrl);
    if (url.origin !== new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin
        || !url.pathname.startsWith(`/storage/v1/object/sign/${AUDIO_BUCKET}/`)) {
      throw new Error('Ungültige Audioquelle');
    }

    const upstreamHeaders = new Headers({ 'Accept-Encoding': 'identity' });
    const range = request.headers.get('range');
    if (request.method === 'GET' && range && /^bytes=(?:\d{1,12}-\d{0,12}|-\d{1,12})$/.test(range)) {
      upstreamHeaders.set('Range', range);
      const ifRange = request.headers.get('if-range');
      if (ifRange) upstreamHeaders.set('If-Range', ifRange);
    }
    const audio = await fetch(url, { headers: upstreamHeaders, cache: 'no-store', redirect: 'error', signal: request.signal });
    if (audio.status === 416) {
      await audio.body?.cancel();
      const contentRange = audio.headers.get('content-range');
      if (contentRange) headers.set('Content-Range', contentRange);
      return new Response(null, { status: 416, headers });
    }
    if (audio.status === 404) {
      await audio.body?.cancel();
      return new Response(null, { status: 404, headers });
    }
    if (audio.status !== 200 && audio.status !== 206) {
      await audio.body?.cancel();
      throw new Error(`Audiospeicher antwortete mit ${audio.status}`);
    }
    headers.set('Content-Type', 'audio/mpeg');
    for (const name of ['Content-Range', 'Accept-Ranges', 'ETag', 'Last-Modified']) {
      const value = audio.headers.get(name);
      if (value) headers.set(name, value);
    }
    if (request.method === 'HEAD') {
      await audio.body?.cancel();
      return new Response(null, { status: audio.status, headers });
    }
    return new Response(audio.body, { status: audio.status, headers });
  } catch (error) {
    if (!request.signal.aborted) console.error('[RUNA NATURA] Audiodatei konnte nicht geladen werden', error);
    return new Response(null, { status: 503, headers });
  }
}

export const GET = serveAudio;
export const HEAD = serveAudio;
