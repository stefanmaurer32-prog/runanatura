import { courseReleaseCalendar, isUpcomingCourseRelease } from '../../../../lib/course-release-calendar';
import { listMaterialReleaseSchedules, listPlannedMaterialVersionTitles, requireCourseAdmin } from '../../../../lib/runa-courses';

export const dynamic = 'force-dynamic';

export async function GET() {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const member = await requireCourseAdmin();

  try {
    const now = new Date();
    const schedules = (await listMaterialReleaseSchedules(member))
      .filter(schedule => isUpcomingCourseRelease(schedule, now.getTime()));
    const titles = await listPlannedMaterialVersionTitles(member, schedules);
    const calendar = courseReleaseCalendar(schedules, titles, now);
    if (!calendar) return new Response('Es sind keine bevorstehenden Freigaben geplant.', { status: 404, headers });

    headers.set('Content-Type', 'text/calendar; charset=utf-8');
    headers.set('Content-Disposition', 'attachment; filename="runa-lernwelt-freigaben.ics"');
    return new Response(calendar, { headers });
  } catch {
    return new Response('Die Kalenderdatei konnte gerade nicht erstellt werden.', { status: 503, headers });
  }
}
