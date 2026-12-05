import { getRunaMember } from '../../../../../../../lib/runa-member';
import { workbookTableAnswerText, type WorkbookTableAnswer } from '../../../../../../../lib/workbook-table-answers';
import { listWorkbookTableAnswers } from '../../../../../../../lib/runa-workbook-answers';

export async function GET() {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const member = await getRunaMember();
  if (!member) return new Response('Anmeldung erforderlich', { status: 403, headers });

  const sections: string[] = [];
  const pageSize = 100;
  let after: string | null = null;
  for (;;) {
    const rows: WorkbookTableAnswer[] | null = await listWorkbookTableAnswers(member, after, pageSize).catch(() => null);
    if (!rows) return new Response('Die Tabellen konnten gerade nicht exportiert werden.', { status: 503, headers });
    sections.push(...rows.map(row => `${row.workbook_title}\n${workbookTableAnswerText(row)}`));
    if (rows.length < pageSize) break;
    after = rows[rows.length - 1].id;
  }
  if (!sections.length) return new Response('Du hast noch keine ausgefüllten Tabellen gespeichert.', { status: 404, headers });

  headers.set('Content-Type', 'text/plain; charset=utf-8');
  headers.set('Content-Disposition', 'attachment; filename="runa-ausgefuellte-tabellen.txt"');
  return new Response(`Meine ausgefüllten Tabellen\n\n${sections.join('\n\n---\n\n')}\n`, { headers });
}
