import { natureImpulse } from '../../../../../lib/nature-impulse';
import { getRunaMember } from '../../../../../lib/runa-member';

export async function GET() {
  if (!await getRunaMember()) return new Response(null, { status: 403, headers: { 'Cache-Control': 'private, no-store' } });

  const { title, introduction, steps } = natureImpulse;
  const text = [title, introduction, ...steps.map((step, index) => `${index + 1}. ${step}`)].join('\n\n');
  return new Response(text, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="fuenf-minuten-draussen.txt"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}
