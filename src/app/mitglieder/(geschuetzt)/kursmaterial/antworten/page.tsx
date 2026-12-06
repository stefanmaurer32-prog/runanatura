import { MemberNavigation, memberNavigationItem } from '../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { requireRunaMember } from '../../../../../lib/runa-member';
import { listWorkbookAnswers, readWorkbookAnswerTitleSearch, workbookAnswerSearchQuery } from '../../../../../lib/runa-workbook-answers';
import { isWorkbookArchiveSlug, workbookAnswerArchivePrintHref, workbookArchiveDownloadHref, workbookArchiveHref } from '../../../../../lib/workbook-archive-paths';
import styles from '../../../members.module.css';
import { deleteWorkbookAnswer } from '../workbook-actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Meine Arbeitsbuchantworten | RUNA NATURA',
  robots: { index: false, follow: false }
};

const date = new Intl.DateTimeFormat('de-CH', { dateStyle: 'long', timeZone: 'Europe/Zurich' });
const notices = new Map([
  ['antwort-geloescht', 'Deine private Antwort wurde gelöscht.'],
  ['antwort-konflikt', 'Deine Antwort hat sich inzwischen geändert. Prüfe die aktuelle Fassung.'],
  ['antwort-fehler', 'Deine Antwort konnte gerade nicht gelöscht werden.']
]);

export default async function WorkbookAnswersPage({ searchParams }: {
  searchParams: Promise<{ ab?: string; meldung?: string; suche?: string; feld?: string; arbeitsbuch?: string | string[] }>;
}) {
  const [{ ab, meldung, suche, feld, arbeitsbuch }, member] = await Promise.all([searchParams, requireRunaMember()]);
  if (arbeitsbuch !== undefined && !isWorkbookArchiveSlug(arbeitsbuch)) notFound();
  const workbookSlug = arbeitsbuch;
  const after = isLessonId(ab) ? ab : null;
  const search = readWorkbookAnswerTitleSearch(suche, feld);
  const records = await listWorkbookAnswers(member, after, 21, { search, workbookSlug }).catch(() => null);
  const rows = records?.slice(0, 20) ?? [];
  const next = records && records.length > 20 ? rows.at(-1)?.id : null;
  const notice = meldung ? notices.get(meldung) : undefined;
  const path = workbookArchiveHref('answers');
  const filtered = Boolean(workbookSlug || search.term);
  const exportHref = workbookArchiveDownloadHref('answers', workbookSlug, workbookAnswerSearchQuery(search));
  const printQuery = workbookAnswerSearchQuery(search, after);
  if (workbookSlug) printQuery.set('arbeitsbuch', workbookSlug);
  function pageHref(cursor?: string) {
    return workbookArchiveHref('answers', workbookSlug, workbookAnswerSearchQuery(search, cursor));
  }

  return (
    <section className={styles.members}>
      <Link href="/mitglieder/kursmaterial" className={memberNavigationItem}>Zur Runa Lernwelt</Link>
      <h1>Meine Arbeitsbuchantworten</h1>
      <MemberNavigation aria-label="Arbeitsbucharchiv">
        <Link href={workbookArchiveHref('tables', workbookSlug)} className={memberNavigationItem}>Meine ausgefüllten Tabellen</Link>
        <a href={workbookArchiveHref('backup', workbookSlug)}>Antworten und Tabellen gemeinsam herunterladen</a>
        {workbookSlug && <Link href={path}>Antworten aus allen Arbeitsbüchern</Link>}
      </MemberNavigation>
      {workbookSlug ? <p>{rows[0]?.workbook_title ?? 'Ausgewähltes Arbeitsbuch'}</p>
        : <p>Hier findest du deine privaten Antworten, auch wenn ein Arbeitsbuch später aus dem Angebot genommen wird.</p>}
      <form key={JSON.stringify([search.term, search.field, workbookSlug])} action={path} method="get" className={styles.materialActions}>
        {workbookSlug && <input type="hidden" name="arbeitsbuch" value={workbookSlug} />}
        <label>Nach Titel suchen
          <input type="search" name="suche" defaultValue={search.term} maxLength={120} />
        </label>
        <label>Suche in
          <select name="feld" defaultValue={search.field}>
            <option value="arbeitsbuch">Arbeitsbuchtitel</option>
            <option value="lektion">Lektionstitel</option>
          </select>
        </label>
        <button type="submit" className={styles.secondary}>Suchen</button>
        {search.term && <Link href={workbookArchiveHref('answers', workbookSlug)}>Suche zurücksetzen</Link>}
      </form>
      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {records === null ? <p role="alert">Deine Arbeitsbuchantworten konnten gerade nicht geladen werden.</p> : (
        <>
          {(rows.length > 0 || after) && <a className={styles.primary} href={exportHref} download>
            {filtered ? 'Passende Antworten als Text herunterladen' : 'Alle Antworten als Text herunterladen'}
          </a>}
          {rows.length === 0 ? <p>{search.term ? 'Keine Antworten mit diesem Titel gefunden.' : workbookSlug ? 'In diesem Arbeitsbuch sind keine Antworten gespeichert.' : 'Hier sind keine Antworten gespeichert.'}</p> : (
            <ul className={styles.materialCards}>
              {rows.map(row => (
                <li className={styles.card} key={row.id}>
                  {!workbookSlug && <p><Link href={workbookArchiveHref('answers', row.slug)}>{row.workbook_title}</Link></p>}
                  <h2>{row.lesson_title}</h2>
                  <p>Gespeichert am {date.format(new Date(row.updated_at))}</p>
                  <details>
                    <summary>Antwort lesen</summary>
                    <p className={styles.materialText}>{row.answer}</p>
                    <div className={styles.materialActions}>
                      <Link href={`/mitglieder/kursmaterial/${row.slug}?lektion=${row.lesson_id}`}>Zur Übung</Link>
                      <Link href={workbookAnswerArchivePrintHref(row.id, printQuery)} prefetch={false}>Antwort drucken</Link>
                      {!workbookSlug && <a href={workbookArchiveHref('backup', row.slug)}
                        aria-label={`Antworten und Tabellen aus ${row.workbook_title} herunterladen`}>Sicherung dieses Arbeitsbuchs herunterladen</a>}
                    </div>
                  </details>
                  <details className={styles.materialActions}>
                    <summary>Antwort löschen</summary>
                    <form action={deleteWorkbookAnswer.bind(null, row.id, row.revision, null, null, { search, workbookSlug })}>
                      <button className={styles.secondary}>Antwort endgültig löschen</button>
                    </form>
                  </details>
                </li>
              ))}
            </ul>
          )}
          <MemberNavigation aria-label="Antwortseiten">
            {after && <Link href={pageHref()} className={memberNavigationItem}>Erste Seite</Link>}
            {next && <Link href={pageHref(next)}>Weitere Antworten</Link>}
          </MemberNavigation>
        </>
      )}
    </section>
  );
}
