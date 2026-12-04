import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { emailPreviewDateTime } from '../../../../../lib/email-rule-preview';
import { bookingEmailTestQueuePath, emailTestPreviewPath, emailTestQueuePath, queueKinds, queueResults, sessionChangeEmailQueuePath, type EmailTestQueueRow } from '../../../../../lib/email-test-queue';
import styles from '../../../../mitglieder/members.module.css';
import { checkBookingEmailTests, recheckEmailTest, removeEmailTest } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'E-Mail-Testwarteschlange | RUNA NATURA', robots: { index: false, follow: false } };
const pageSize = 20;
const notices = new Map([
  ['gespeichert', 'Der Testeintrag wurde gespeichert.'],
  ['geprueft', 'Der Testeintrag wurde anhand des aktuellen Stands neu geprüft.'],
  ['sammelpruefung', 'Alle passenden Regeln der Buchung wurden gemeinsam geprüft.'],
  ['terminwechselgeprueft', 'Die Terminverschiebungs-E-Mails für die ausgewählte Seite wurden im Test geprüft.'],
  ['terminwechselkeineregeln', 'Für diesen Termin ist keine passende Regel zur Terminverschiebung erfasst.'],
  ['zuvieleregeln', 'Diese Buchung hat mehr als 100 passende Regeln. Die Einträge wurden nicht verändert.'],
  ['entfernt', 'Der Testeintrag wurde entfernt.'],
  ['konflikt', 'Der Eintrag wurde inzwischen geändert. Prüfe den aktuellen Stand.'],
  ['nichtverfuegbar', 'Die Versandregel oder der Vorgang ist nicht mehr verfügbar.'],
  ['ungueltig', 'Der Testeintrag ist ungültig.'],
  ['fehler', 'Die Testwarteschlange konnte gerade nicht aktualisiert werden.']
]);

async function readQueue({ supabase }: Awaited<ReturnType<typeof requireAdminSectionUser>>, page: number, bookingId: string | undefined, sessionChange: boolean) {
  const first = (page - 1) * pageSize;
  const query = supabase.from('runa_email_test_queue')
    .select('id,context_kind,context_id,package_id,rule_id,result_code,due_at,checked_at', { count: 'exact' });
  if (bookingId) query.eq('context_kind', 'booking').eq('context_id', bookingId).order('due_at', { nullsFirst: false });
  else {
    if (sessionChange) query.eq('context_kind', 'session_change');
    query.order('checked_at', { ascending: false });
  }
  const result = await query.order('id').range(first, first + pageSize - 1);
  if (result.error && result.error.code !== 'PGRST103') throw result.error;
  const rows = (result.data ?? []) as EmailTestQueueRow[];
  const responseIds = [...new Set(rows.filter(row => row.context_kind === 'session_change').map(row => row.context_id))];
  const [rules, changes] = await Promise.all([
    rows.length ? supabase.from('runa_email_schedule_rules').select('id,title').in('id', [...new Set(rows.map(row => row.rule_id))]) : null,
    responseIds.length ? supabase.rpc('runa_session_change_email_test_labels', { p_responses: responseIds }) : null
  ]);
  if (rules?.error || changes?.error) throw rules?.error ?? changes?.error;
  const labels = (changes?.data ?? []) as { id: string; booking_number: string; title: string }[];
  return {
    rows, titles: new Map((rules?.data ?? []).map(rule => [rule.id, rule.title])),
    changeLabels: new Map(labels.map(label => [label.id, label])), hasNext: (result.count ?? 0) > first + pageSize
  };
}

export default async function EmailTestQueuePage({ searchParams }: { searchParams: Promise<{ meldung?: string; seite?: string; buchung?: string; terminwechsel?: string }> }) {
  const [{ meldung, seite, buchung: bookingId, terminwechsel }, admin] = await Promise.all([searchParams, requireAdminSectionUser()]);
  if (bookingId !== undefined && !isLessonId(bookingId)) notFound();
  const page = typeof seite === 'string' && /^[1-9][0-9]{0,3}$/.test(seite) ? Number(seite) : 1;
  const sessionChange = !bookingId && terminwechsel === '1';
  const data = await readQueue(admin, page, bookingId, sessionChange).catch(() => null);
  const notice = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  const pageHref = (number: number) => bookingId ? `${bookingEmailTestQueuePath(bookingId)}&seite=${number}`
    : sessionChange ? `${sessionChangeEmailQueuePath}&seite=${number}` : `?seite=${number}`;
  return (
    <section className={styles.members}>
      <Link href="/admin/e-mail">Zur E-Mail-Verwaltung</Link>
      <h1>{bookingId ? 'E-Mail-Testwarteschlange zur Buchung' : 'E-Mail-Testwarteschlange'}</h1>
      <p className={styles.notice}>Hier stehen die Ergebnisse der letzten Simulation. Mit «Neu prüfen» werden Termin, Status und Vorlage erneut ausgewertet. Aus dieser Liste werden keine E-Mails verschickt.</p>
      {bookingId ? <div className={styles.materialActions}>
        <Link href={emailTestQueuePath}>Alle Testeinträge</Link>
        <Link href={emailTestPreviewPath({ kind: 'booking', contextId: bookingId, packageId: null })}>Zur Buchungsvorschau</Link>
        <form action={checkBookingEmailTests.bind(null, bookingId)}>
          <button type="submit" className={styles.secondary}>Alle Regeln gemeinsam prüfen</button>
        </form>
      </div> : <nav className={styles.materialActions} aria-label="E-Mail-Vorschauen öffnen">
        <Link href="/admin/buchungen">Buchungen</Link>
        <Link href="/admin/bestellungen">Bestellanfragen</Link>
        <Link href="/admin/mitgliedschaften#konto-vorschau">Konten und Mitgliedschaften</Link>
        {sessionChange ? <Link href={emailTestQueuePath}>Alle Testeinträge</Link>
          : <Link href={sessionChangeEmailQueuePath}>Terminverschiebungen im Test</Link>}
      </nav>}
      {notice && <p role="status" className={styles.notice}>{notice}</p>}
      {!data ? <p role="alert">Die Testwarteschlange konnte gerade nicht geladen werden.</p> : data.rows.length === 0
        ? <p>Auf dieser Seite befinden sich keine Testeinträge.</p>
        : <ul className={styles.materialCards}>
          {data.rows.map(row => {
            const change = data.changeLabels.get(row.context_id);
            return <li className={styles.card} id={`test-${row.id}`} key={row.id}>
              <div className={styles.materialHeader}>
                <h2>{data.titles.get(row.rule_id) ?? 'Versandregel nicht mehr verfügbar'}</h2>
                <span className={styles.materialStatus}>{row.result_code === 'ready' ? 'Bereit im Test' : 'Ausgesetzt'}</span>
              </div>
              {change && <p>{change.title} · Buchung {change.booking_number}</p>}
              <p>{queueResults[row.result_code]}</p>
              {row.due_at && <p>Berechneter Zeitpunkt · {emailPreviewDateTime.format(new Date(row.due_at))}</p>}
              <p>Zuletzt geprüft · {emailPreviewDateTime.format(new Date(row.checked_at))}</p>
              {!bookingId && <Link href={emailTestPreviewPath({ kind: row.context_kind, contextId: row.context_id, packageId: row.package_id })}>
                E-Mail-Vorschau · {queueKinds[row.context_kind]}
              </Link>}
              {!bookingId && row.context_kind === 'booking' && <p><Link href={bookingEmailTestQueuePath(row.context_id)}>Testeinträge zu dieser Buchung</Link></p>}
              <div className={styles.materialActions}>
                <form action={recheckEmailTest.bind(null, row.id, bookingId, sessionChange)}>
                  <button type="submit" className={styles.secondary}>Neu prüfen</button>
                </form>
                <details>
                  <summary>Aus der Testwarteschlange entfernen</summary>
                  <form action={removeEmailTest.bind(null, row.id, bookingId, sessionChange)}>
                    <button type="submit" className={styles.secondary}>Testeintrag entfernen</button>
                  </form>
                </details>
              </div>
            </li>;
          })}
        </ul>}
      {data && (page > 1 || data.hasNext) && <nav className={styles.materialActions} aria-label="Seiten">
        {page > 1 && <Link href={pageHref(page - 1)}>Vorherige Seite</Link>}
        {data.hasNext && <Link href={pageHref(page + 1)}>Nächste Seite</Link>}
      </nav>}
    </section>
  );
}
