import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { emailPreviewDateTime } from '../../../../../lib/email-rule-preview';
import { emailTestPreviewPath, queueKinds, queueResults, type EmailTestQueueRow } from '../../../../../lib/email-test-queue';
import styles from '../../../../mitglieder/members.module.css';
import { recheckEmailTest, removeEmailTest } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'E-Mail-Testwarteschlange | RUNA NATURA', robots: { index: false, follow: false } };
const pageSize = 20;
const notices = new Map([
  ['gespeichert', 'Der Testeintrag wurde gespeichert.'],
  ['geprueft', 'Der Testeintrag wurde anhand des aktuellen Stands neu geprüft.'],
  ['entfernt', 'Der Testeintrag wurde entfernt.'],
  ['konflikt', 'Der Eintrag wurde inzwischen geändert. Prüfe den aktuellen Stand.'],
  ['nichtverfuegbar', 'Die Versandregel oder der Vorgang ist nicht mehr verfügbar.'],
  ['ungueltig', 'Der Testeintrag ist ungültig.'],
  ['fehler', 'Die Testwarteschlange konnte gerade nicht aktualisiert werden.']
]);

async function readQueue({ supabase }: Awaited<ReturnType<typeof requireAdminSectionUser>>, page: number) {
  const first = (page - 1) * pageSize;
  const result = await supabase.from('runa_email_test_queue')
    .select('id,context_kind,context_id,package_id,rule_id,result_code,due_at,checked_at', { count: 'exact' })
    .order('checked_at', { ascending: false }).order('id').range(first, first + pageSize - 1);
  if (result.error && result.error.code !== 'PGRST103') throw result.error;
  const rows = (result.data ?? []) as EmailTestQueueRow[];
  const rules = rows.length ? await supabase.from('runa_email_schedule_rules').select('id,title')
    .in('id', [...new Set(rows.map(row => row.rule_id))]) : null;
  if (rules?.error) throw rules.error;
  return { rows, titles: new Map((rules?.data ?? []).map(rule => [rule.id, rule.title])), hasNext: (result.count ?? 0) > first + pageSize };
}

export default async function EmailTestQueuePage({ searchParams }: { searchParams: Promise<{ meldung?: string; seite?: string }> }) {
  const [{ meldung, seite }, admin] = await Promise.all([searchParams, requireAdminSectionUser()]);
  const page = typeof seite === 'string' && /^[1-9][0-9]{0,3}$/.test(seite) ? Number(seite) : 1;
  const data = await readQueue(admin, page).catch(() => null);
  const notice = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  return (
    <section className={styles.members}>
      <Link href="/admin/e-mail">Zur E-Mail-Verwaltung</Link>
      <h1>E-Mail-Testwarteschlange</h1>
      <p className={styles.notice}>Hier stehen die Ergebnisse der letzten Simulation. Mit «Neu prüfen» werden Termin, Status und Vorlage erneut ausgewertet. Aus dieser Liste werden keine E-Mails verschickt.</p>
      <nav className={styles.materialActions} aria-label="E-Mail-Vorschauen öffnen">
        <Link href="/admin/buchungen">Buchungen</Link>
        <Link href="/admin/bestellungen">Bestellanfragen</Link>
        <Link href="/admin/mitgliedschaften#konto-vorschau">Konten und Mitgliedschaften</Link>
      </nav>
      {notice && <p role="status" className={styles.notice}>{notice}</p>}
      {!data ? <p role="alert">Die Testwarteschlange konnte gerade nicht geladen werden.</p> : data.rows.length === 0
        ? <p>Auf dieser Seite befinden sich keine Testeinträge.</p>
        : <ul className={styles.materialCards}>
          {data.rows.map(row => (
            <li className={styles.card} id={`test-${row.id}`} key={row.id}>
              <div className={styles.materialHeader}>
                <h2>{data.titles.get(row.rule_id) ?? 'Versandregel nicht mehr verfügbar'}</h2>
                <span className={styles.materialStatus}>{row.result_code === 'ready' ? 'Bereit im Test' : 'Ausgesetzt'}</span>
              </div>
              <p>{queueResults[row.result_code]}</p>
              {row.due_at && <p>Berechneter Zeitpunkt · {emailPreviewDateTime.format(new Date(row.due_at))}</p>}
              <p>Zuletzt geprüft · {emailPreviewDateTime.format(new Date(row.checked_at))}</p>
              <Link href={emailTestPreviewPath({ kind: row.context_kind, contextId: row.context_id, packageId: row.package_id })}>
                E-Mail-Vorschau · {queueKinds[row.context_kind]}
              </Link>
              <div className={styles.materialActions}>
                <form action={recheckEmailTest.bind(null, row.id)}>
                  <button type="submit" className={styles.secondary}>Neu prüfen</button>
                </form>
                <details>
                  <summary>Aus der Testwarteschlange entfernen</summary>
                  <form action={removeEmailTest.bind(null, row.id)}>
                    <button type="submit" className={styles.secondary}>Testeintrag entfernen</button>
                  </form>
                </details>
              </div>
            </li>
          ))}
        </ul>}
      {data && (page > 1 || data.hasNext) && <nav className={styles.materialActions} aria-label="Seiten">
        {page > 1 && <Link href={`?seite=${page - 1}`}>Vorherige Seite</Link>}
        {data.hasNext && <Link href={`?seite=${page + 1}`}>Nächste Seite</Link>}
      </nav>}
    </section>
  );
}
