import { getRunaMember } from '../../../../../../../../lib/runa-member';
import { developmentTasksCalendar } from '../../../../../../../../lib/development-task-calendar';
import { developmentId, developmentTaskTable, taskFields } from '../../../../../../../../lib/runa-development-plan';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; taskId: string }> }) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const { id, taskId } = await params;
  if (!developmentId(id) || !developmentId(taskId)) return new Response('Aufgabe nicht gefunden', { status: 404, headers });
  const member = await getRunaMember();
  if (!member) return new Response('Anmeldung erforderlich', { status: 403, headers });

  const { data, error } = await member.supabase.from(developmentTaskTable).select(taskFields)
    .eq('id', taskId).eq('goal_id', id).eq('user_id', member.user.id).maybeSingle();
  if (error) return new Response('Die Kalenderdatei ist vorübergehend nicht verfügbar.', { status: 503, headers });
  const calendar = data && developmentTasksCalendar([data]);
  if (!calendar) return new Response('Kein offener Aufgabentermin gefunden', { status: 404, headers });

  headers.set('Content-Type', 'text/calendar; charset=utf-8');
  headers.set('Content-Disposition', 'attachment; filename="runa-lernaufgabe.ics"');
  return new Response(calendar, { headers });
}
