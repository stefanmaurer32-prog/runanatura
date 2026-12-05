import { downloadCourseMaterial } from '../../../../../../lib/runa-courses';

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const query = new URL(request.url).searchParams;
  const lessons = query.getAll('lektion');
  if (lessons.length > 1) return new Response('Ungültige Lektionsauswahl', {
    status: 404,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
  });
  const filename = lessons.length ? `runa-arbeitsblatt-${slug}.txt` : undefined;
  return downloadCourseMaterial(slug, filename, { lessonId: lessons[0], showSolutions: query.get('loesungen') !== 'aus' });
}
