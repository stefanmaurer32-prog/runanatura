import { getRunaMember } from '../../../../../../lib/runa-member';
import { formatDevelopmentDate } from '../../../../../../lib/runa-development-plan';
import { journalKinds, journalMoods } from '../../../../../../lib/runa-growth';
import { getJournalExportBatch, journalFilterKeys, readJournalFilters } from '../../../../../../lib/runa-journal';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'Content-Type': 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff'
  });
  const member = await getRunaMember();
  if (!member) return new Response('Anmeldung erforderlich', { status: 403, headers });
  const search = new URL(request.url).searchParams;
  const filters = readJournalFilters(Object.fromEntries(journalFilterKeys.map(key => {
    const values = search.getAll(key);
    return [key, values.length > 1 ? values : values[0]];
  })));
  if (!filters) return new Response('Prüfe die gewählten Filter.', { status: 400, headers });

  const batchSize = 50;
  const first = await getJournalExportBatch(member, filters, batchSize).catch(() => null);
  if (!first) return new Response('Das Tagebuch konnte gerade nicht geladen werden.', { status: 503, headers });
  let batch = first;
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(encoder.encode('Runa Natura · Mein Entwicklungstagebuch\n\n')); },
    async pull(controller) {
      if (!batch.length) { controller.close(); return; }
      for (const entry of batch) {
        const meta = [formatDevelopmentDate(entry.recorded_on), journalKinds[entry.kind]];
        if (entry.mood) meta.push(journalMoods[entry.mood]);
        controller.enqueue(encoder.encode([meta.join(' · '), entry.title, entry.note].filter(Boolean).join('\n') + '\n\n'));
      }
      batch = batch.length < batchSize ? [] : await getJournalExportBatch(member, filters, batchSize, batch[batch.length - 1]);
    }
  });
  headers.set('Content-Disposition', 'attachment; filename="runa-entwicklungstagebuch.txt"');
  return new Response(body, { headers });
}
