import { isLessonId } from '../../../../../../../../lib/course-curriculum';
import { getRunaMember } from '../../../../../../../../lib/runa-member';
import { getArchivedWorkbookTable } from '../../../../../../../../lib/runa-workbook-answers';
import { workbookTableAnswerText } from '../../../../../../../../lib/workbook-table-answers';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const { id } = await params;
  if (!isLessonId(id)) return new Response('Tabelle nicht gefunden', { status: 404, headers });
  const member = await getRunaMember();
  if (!member) return new Response('Anmeldung erforderlich', { status: 403, headers });
  const answer = await getArchivedWorkbookTable(member, id).catch(() => undefined);
  if (answer === undefined) return new Response('Die Tabelle ist vorübergehend nicht verfügbar.', { status: 503, headers });
  if (!answer) return new Response('Tabelle nicht gefunden', { status: 404, headers });
  headers.set('Content-Type', 'text/plain; charset=utf-8');
  headers.set('Content-Disposition', 'attachment; filename="runa-ausgefuellte-tabelle.txt"');
  return new Response(workbookTableAnswerText(answer), { headers });
}
