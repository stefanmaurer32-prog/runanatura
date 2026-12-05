import { downloadCourseMaterial } from '../../../../../../lib/runa-courses';

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const lessons = new URL(request.url).searchParams.getAll('lektion');
  if (lessons.length > 1) return new Response('Ungültige Lektionsauswahl', {
    status: 404,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
  });
  return lessons.length
    ? downloadCourseMaterial(slug, `runa-arbeitsblatt-${slug}.txt`, lessons[0])
    : downloadCourseMaterial(slug);
}
