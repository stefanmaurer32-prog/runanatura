import { spreadsheetCsv } from '../../../../../../lib/spreadsheet-csv';
import { loadApprovedPrivacyReport } from '../../approved-report';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const format = new URL(request.url).searchParams.get('format');
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  });
  if (format !== 'csv' && format !== 'json') return new Response('Export nicht verfügbar.', { status: 404, headers });

  const report = await loadApprovedPrivacyReport((await params).id);
  if (!report) return new Response('Export nicht verfügbar.', { status: 404, headers });

  headers.set('Content-Type', format === 'json' ? 'application/json; charset=utf-8' : 'text/csv; charset=utf-8');
  headers.set('Content-Disposition', `attachment; filename="runa-datenschutzbericht-${report.reference}-revision-${report.revision}.${format}"`);
  const content = format === 'json'
    ? JSON.stringify({
      vorgang: report.reference, revision: report.revision,
      freigegebenAm: report.approvedAt, bericht: report.body,
    }, null, 2)
    : spreadsheetCsv([
      ['Vorgang', 'Revision', 'Freigegeben am', 'Zeile', 'Berichtstext'],
      ...report.body.split(/\r?\n/).map((line, index) => [
        report.reference, report.revision, report.approvedAt, index + 1, line,
      ]),
    ]);
  return new Response(content, { headers });
}
