import { courseTableText, isLessonId } from '../../../../../../../../lib/course-curriculum';
import { getRunaMember } from '../../../../../../../../lib/runa-member';
import { workbookTableRows, type WorkbookTableAnswer } from '../../../../../../../../lib/workbook-table-answers';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const { id } = await params;
  if (!isLessonId(id)) return new Response('Tabelle nicht gefunden', { status: 404, headers });
  const member = await getRunaMember();
  if (!member) return new Response('Anmeldung erforderlich', { status: 403, headers });
  const { data, error } = await member.supabase.from('runa_workbook_table_answers')
    .select('table_title,layout,entries').eq('user_id', member.user.id).eq('id', id).maybeSingle();
  if (error) return new Response('Die Tabelle ist vorübergehend nicht verfügbar.', { status: 503, headers });
  if (!data) return new Response('Tabelle nicht gefunden', { status: 404, headers });
  const answer = data as unknown as Pick<WorkbookTableAnswer, 'table_title' | 'layout' | 'entries'>;
  headers.set('Content-Type', 'text/plain; charset=utf-8');
  headers.set('Content-Disposition', 'attachment; filename="runa-ausgefuellte-tabelle.txt"');
  return new Response(courseTableText(answer.table_title, {
    ...answer.layout, rows: workbookTableRows(answer.layout, answer.entries)
  }), { headers });
}
