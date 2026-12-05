import { courseMaterialText, selectCoursePrintChapters } from '../../../../../../lib/course-curriculum';
import { listCourseAudioChoices } from '../../../../../../lib/runa-audio';
import { getAdminMaterial, isMaterialSlug, requireCourseAdmin } from '../../../../../../lib/runa-courses';

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const { slug } = await params;
  const query = new URL(request.url).searchParams;
  const lessons = query.getAll('lektion');
  const selectedChapters = query.getAll('kapitel');
  if (!isMaterialSlug(slug) || lessons.length + selectedChapters.length > 1) return new Response('Entwurf nicht gefunden', { status: 404, headers });
  const admin = await requireCourseAdmin();

  try {
    const material = await getAdminMaterial(admin, slug);
    const workbook = material?.draft;
    if (!workbook?.workbook || !workbook.chapters?.some(chapter => chapter.lessons.length > 0)) {
      return new Response('Entwurf nicht gefunden', { status: 404, headers });
    }
    const [lessonId] = lessons;
    const [chapterId] = selectedChapters;
    const chapters = selectCoursePrintChapters(workbook.chapters, { chapterId, lessonId });
    if (!chapters) return new Response('Auswahl nicht gefunden', { status: 404, headers });
    const choices = await listCourseAudioChoices(admin).catch(() => []);
    const audioTitles = new Map(choices.map(choice => [choice.id, choice.title]));
    headers.set('Content-Type', 'text/plain; charset=utf-8');
    headers.set('Content-Disposition', `attachment; filename="runa-entwurf-${slug}.txt"`);
    return new Response(courseMaterialText({
      title: workbook.title, introduction: chapterId === undefined && lessonId === undefined ? [workbook.summary, workbook.text] : [],
      chapters, audioTitles, showSolutions: query.get('loesungen') !== 'aus'
    }), { headers });
  } catch (error) {
    console.error('[RUNA NATURA] Arbeitsbuchentwurf konnte nicht heruntergeladen werden', error);
    return new Response('Der Download ist vorübergehend nicht verfügbar.', { status: 503, headers });
  }
}
