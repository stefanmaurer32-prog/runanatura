import { getRunaMember } from '../../../../../../lib/runa-member';
import { listWorkbookAnswers } from '../../../../../../lib/runa-workbook-answers';

export const dynamic = 'force-dynamic';

export async function GET() {
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'Content-Type': 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff'
  });
  const member = await getRunaMember();
  if (!member) return new Response('Anmeldung erforderlich', { status: 403, headers });
  const batchSize = 50;
  const first = await listWorkbookAnswers(member, null, batchSize).catch(() => null);
  if (!first) return new Response('Die Antworten konnten gerade nicht geladen werden.', { status: 503, headers });

  let batch = first;
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(encoder.encode('Runa Lernwelt · Meine Arbeitsbuchantworten\n\n')); },
    async pull(controller) {
      if (!batch.length) { controller.close(); return; }
      const text = batch.map(row => [
        row.workbook_title, row.lesson_title, row.updated_at, row.answer, ''
      ].join('\n')).join('\n');
      controller.enqueue(encoder.encode(`${text}\n`));
      batch = batch.length < batchSize ? [] : await listWorkbookAnswers(member, batch[batch.length - 1].id, batchSize);
    }
  });
  headers.set('Content-Disposition', 'attachment; filename="runa-arbeitsbuchantworten.txt"');
  return new Response(body, { headers });
}
