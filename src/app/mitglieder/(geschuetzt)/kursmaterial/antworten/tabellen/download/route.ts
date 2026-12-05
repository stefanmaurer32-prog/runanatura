import { getRunaMember } from '../../../../../../../lib/runa-member';
import { workbookTableAnswerText, type WorkbookTableAnswer } from '../../../../../../../lib/workbook-table-answers';
import { readWorkbookArchiveExportScope, readWorkbookTableSearch } from '../../../../../../../lib/workbook-archive-paths';
import { listWorkbookTableAnswers } from '../../../../../../../lib/runa-workbook-answers';

export async function GET(request: Request) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const member = await getRunaMember();
  if (!member) return new Response('Anmeldung erforderlich', { status: 403, headers });

  const scope = readWorkbookArchiveExportScope(new URL(request.url).searchParams, ['arbeitsbuch', 'tabelle']);
  if (!scope) return new Response('Ungültige Auswahl', { status: 400, headers });
  const search = readWorkbookTableSearch(scope.term, scope.field);
  if (scope.term !== null && !search.term) return new Response('Ungültiger Suchbegriff', { status: 400, headers });
  const filters = { workbookSlug: scope.workbookSlug, search };
  const filtered = Boolean(scope.workbookSlug || search.term);
  const sections: string[] = [];
  const pageSize = 100;
  let after: string | null = null;
  for (;;) {
    const rows: WorkbookTableAnswer[] | null = await listWorkbookTableAnswers(member, after, pageSize, filters).catch(() => null);
    if (!rows) return new Response('Die Tabellen konnten gerade nicht exportiert werden.', { status: 503, headers });
    sections.push(...rows.map(row => `${row.workbook_title}\n${workbookTableAnswerText(row)}`));
    if (rows.length < pageSize) break;
    after = rows[rows.length - 1].id;
  }
  if (!sections.length) return new Response(filtered ? 'Keine passenden Tabellen gefunden.' : 'Du hast noch keine ausgefüllten Tabellen gespeichert.', { status: 404, headers });

  headers.set('Content-Type', 'text/plain; charset=utf-8');
  headers.set('Content-Disposition', 'attachment; filename="runa-ausgefuellte-tabellen.txt"');
  return new Response(`Meine ausgefüllten Tabellen\n\n${sections.join('\n\n---\n\n')}\n`, { headers });
}
