import { getAdminCourseProgressSummary, isMaterialSlug, requireCourseAdmin } from '../../../../../../lib/runa-courses';

function csvCell(value: string | number) {
  if (typeof value === 'number') return String(value);
  const text = value.replace(/[\u0000-\u001f\u007f]/g, ' ');
  // Quoting alone does not prevent spreadsheets from evaluating a formula.
  const safeText = /^[\s\p{Cf}]*[=+\-@＝＋－＠]/u.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const admin = await requireCourseAdmin();
  const { slug } = await params;
  if (!isMaterialSlug(slug)) return new Response('Kurs nicht gefunden.', { status: 404, headers });

  const versions = new URL(request.url).searchParams.getAll('fassung');
  if (versions.length !== 1 || !/^[1-9]\d{0,9}$/.test(versions[0]) || Number(versions[0]) > 2147483647) {
    return new Response('Öffne den Export über die Fortschrittsübersicht.', { status: 400, headers });
  }

  const summary = await getAdminCourseProgressSummary(admin, slug).catch(() => undefined);
  if (summary === undefined) return new Response('Der Export ist vorübergehend nicht verfügbar.', { status: 503, headers });
  if (summary === null) return new Response('Für diesen Kurs ist keine Auswertung verfügbar.', { status: 404, headers });
  if (summary.version !== Number(versions[0])) {
    return new Response('Die veröffentlichte Fassung hat sich geändert. Öffne die Fortschrittsübersicht erneut.', { status: 409, headers });
  }

  const rows: (string | number)[][] = [
    ['Kurs', 'Veröffentlichte Fassung', 'Art', 'Eintrag', 'Anzahl'],
    [summary.title, summary.version, 'Übersicht', 'Mitglieder mit Lektionsabschlüssen', summary.members_with_completions],
    [summary.title, summary.version, 'Übersicht', 'Vollständige Kursabschlüsse', summary.members_finished],
    ...summary.lessons.map(lesson => [summary.title, summary.version, 'Lektion', lesson.title, lesson.completed])
  ];

  headers.set('Content-Type', 'text/csv; charset=utf-8');
  headers.set('Content-Disposition', `attachment; filename="runa-kursfortschritt-${slug}-fassung-${summary.version}.csv"`);
  return new Response(`\uFEFF${rows.map(row => row.map(csvCell).join(';')).join('\r\n')}\r\n`, { headers });
}
