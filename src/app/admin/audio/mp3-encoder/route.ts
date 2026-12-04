import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isAudioAdmin } from '../../../../lib/runa-audio';
import { getRunaMember } from '../../../../lib/runa-member';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  if (!isAudioAdmin(await getRunaMember())) return new Response(null, { status: 403, headers });

  try {
    const modulePath = join(process.cwd(), 'node_modules', '@breezystack', 'lamejs', 'dist', 'lamejs.js');
    const source = await readFile(modulePath, 'utf8');
    return new Response(source, { headers: { ...headers, 'Content-Type': 'text/javascript; charset=utf-8' } });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
