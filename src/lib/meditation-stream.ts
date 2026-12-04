import 'server-only';

import { AUDIO_BUCKET } from './runa-audio';
import { createAdminClient } from './supabase/admin';

export function privateMediaHeaders() {
  return new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
}

export async function serveMeditationAsset(request: Request, key: string, contentType: string, headers: Headers) {
  // Keep the storage URL on the server. Every request first checks the current member and entry.
  const storage = createAdminClient().storage.from(AUDIO_BUCKET);
  const signed = await storage.createSignedUrl(key, 60);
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
  headers.set('Content-Type', contentType);
  for (const name of ['Content-Range', 'Accept-Ranges', 'ETag', 'Last-Modified']) {
    const value = audio.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (request.method === 'HEAD') {
    await audio.body?.cancel();
    return new Response(null, { status: audio.status, headers });
  }
  return new Response(audio.body, { status: audio.status, headers });
}
