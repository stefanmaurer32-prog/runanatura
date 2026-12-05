import { getRunaMember } from '../../../../../../lib/runa-member';
import { developmentTasksCalendar } from '../../../../../../lib/development-task-calendar';
import { developmentId, developmentTaskTable, taskFields, type DevelopmentTask } from '../../../../../../lib/runa-development-plan';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const { id } = await params;
  if (!developmentId(id)) return new Response('Ziel nicht gefunden', { status: 404, headers });
  const member = await getRunaMember();
  if (!member) return new Response('Anmeldung erforderlich', { status: 403, headers });

  const tasks: DevelopmentTask[] = [];
  const pageSize = 200;
  let after: string | undefined;
  for (;;) {
    const query = member.supabase.from(developmentTaskTable).select(taskFields)
      .eq('goal_id', id).eq('user_id', member.user.id).eq('completed', false).not('due_on', 'is', null)
      .order('id').limit(pageSize);
    const { data, error } = await (after ? query.gt('id', after) : query);
    if (error) return new Response('Die Kalenderdatei ist vorübergehend nicht verfügbar.', { status: 503, headers });
    tasks.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
    after = data[data.length - 1].id;
  }

  const calendar = developmentTasksCalendar(tasks);
  if (!calendar) return new Response('Keine offenen Aufgabentermine gefunden', { status: 404, headers });

  headers.set('Content-Type', 'text/calendar; charset=utf-8');
  headers.set('Content-Disposition', 'attachment; filename="runa-lernziel-aufgaben.ics"');
  return new Response(calendar, { headers });
}
