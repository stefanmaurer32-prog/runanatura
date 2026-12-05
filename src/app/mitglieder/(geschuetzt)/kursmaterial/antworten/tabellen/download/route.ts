import { getRunaMember } from '../../../../../../../lib/runa-member';
import { workbookTableAnswerText, type WorkbookTableAnswer } from '../../../../../../../lib/workbook-table-answers';

export async function GET() {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const member = await getRunaMember();
  if (!member) return new Response('Anmeldung erforderlich', { status: 403, headers });

  const sections: string[] = [];
  const pageSize = 100;
  let after: string | undefined;
  for (;;) {
    const query = member.supabase.from('runa_workbook_table_answers')
      .select('id,workbook_title,table_title,layout,entries')
      .eq('user_id', member.user.id).order('id').limit(pageSize);
    const { data, error } = await (after ? query.gt('id', after) : query);
    if (error) return new Response('Die Tabellen konnten gerade nicht exportiert werden.', { status: 503, headers });
    const rows = (data ?? []) as unknown as Pick<WorkbookTableAnswer, 'id' | 'workbook_title' | 'table_title' | 'layout' | 'entries'>[];
    sections.push(...rows.map(row => `${row.workbook_title}\n${workbookTableAnswerText(row)}`));
    if (rows.length < pageSize) break;
    after = rows[rows.length - 1].id;
  }
  if (!sections.length) return new Response('Du hast noch keine ausgefüllten Tabellen gespeichert.', { status: 404, headers });

  headers.set('Content-Type', 'text/plain; charset=utf-8');
  headers.set('Content-Disposition', 'attachment; filename="runa-ausgefuellte-tabellen.txt"');
  return new Response(`Meine ausgefüllten Tabellen\n\n${sections.join('\n\n---\n\n')}\n`, { headers });
}
