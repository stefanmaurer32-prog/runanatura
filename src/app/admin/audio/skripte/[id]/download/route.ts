import { isAudioAdmin, isAudioUuid } from '../../../../../../lib/runa-audio';
import { getRunaMember } from '../../../../../../lib/runa-member';
import { loadScript } from '../../script-database';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex'
  });
  const member = await getRunaMember();
  if (!isAudioAdmin(member)) return new Response(null, { status: 403, headers });
  const { id } = await params;
  if (!isAudioUuid(id)) return new Response(null, { status: 404, headers });

  try {
    const script = await loadScript(member, id);
    if (!script) return new Response(null, { status: 404, headers });
    headers.set('Content-Type', 'text/plain; charset=utf-8');
    headers.set('Content-Disposition', `attachment; filename="runa-meditationstext-${id}.txt"`);
    return new Response(`${script.title}\n\n${script.body}\n`, { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
