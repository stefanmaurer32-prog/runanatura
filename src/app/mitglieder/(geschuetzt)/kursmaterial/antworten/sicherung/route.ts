import { getRunaMember } from '../../../../../../lib/runa-member';
import { listWorkbookAnswers, listWorkbookTableAnswers } from '../../../../../../lib/runa-workbook-answers';
import { isWorkbookArchiveSlug } from '../../../../../../lib/workbook-archive-paths';
import { workbookTableAnswerText } from '../../../../../../lib/workbook-table-answers';

export const dynamic = 'force-dynamic';

const batchSize = 50;

async function collect<T extends { id: string }>(load: (after: string | null) => Promise<T[]>, format: (row: T) => string) {
  const sections: string[] = [];
  let after: string | null = null;
  for (;;) {
    const rows: T[] = await load(after);
    sections.push(...rows.map(format));
    if (rows.length < batchSize) return sections;
    after = rows[rows.length - 1].id;
  }
}

export async function GET(request: Request) {
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'Content-Type': 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff'
  });
  const member = await getRunaMember();
  if (!member) return new Response('Anmeldung erforderlich.', { status: 403, headers });

  const workbookSlugs = new URL(request.url).searchParams.getAll('arbeitsbuch');
  const [workbookSlug] = workbookSlugs;
  if (workbookSlugs.length > 1 || (workbookSlug !== undefined && !isWorkbookArchiveSlug(workbookSlug))) {
    return new Response('Das Arbeitsbuch konnte nicht zugeordnet werden.', { status: 400, headers });
  }

  try {
    const [answers, tables] = await Promise.all([
      collect(after => listWorkbookAnswers(member, after, batchSize, { workbookSlug }),
        row => `${row.workbook_title}\n${row.lesson_title}\n${row.answer}`),
      collect(after => listWorkbookTableAnswers(member, after, batchSize, { workbookSlug }),
        row => `${row.workbook_title}\n${workbookTableAnswerText(row)}`)
    ]);
    if (!answers.length && !tables.length) {
      return new Response(workbookSlug ? 'Zu diesem Arbeitsbuch sind keine Antworten oder Tabellen gespeichert.'
        : 'Du hast noch keine Arbeitsbuchantworten oder Tabellen gespeichert.', { status: 404, headers });
    }

    const sections = ['Runa Lernwelt · Meine Arbeitsbuchsicherung'];
    if (answers.length) sections.push('Freitextantworten', answers.join('\n\n---\n\n'));
    if (tables.length) sections.push('Ausgefüllte Tabellen', tables.join('\n\n---\n\n'));

    const filename = workbookSlug ? `runa-arbeitsbuchsicherung-${workbookSlug}.txt` : 'runa-arbeitsbuchsicherung.txt';
    headers.set('Content-Disposition', `attachment; filename="${filename}"`);
    return new Response(`${sections.join('\n\n')}\n`, { headers });
  } catch {
    return new Response('Die Arbeitsbuchsicherung konnte gerade nicht vollständig erstellt werden.', { status: 503, headers });
  }
}
