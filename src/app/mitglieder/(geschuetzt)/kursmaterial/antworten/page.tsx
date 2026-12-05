import type { Metadata } from 'next';
import Link from 'next/link';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { requireRunaMember } from '../../../../../lib/runa-member';
import { listWorkbookAnswers, readWorkbookAnswerTitleSearch } from '../../../../../lib/runa-workbook-answers';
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
  searchParams: Promise<{ ab?: string; meldung?: string; suche?: string; feld?: string }>;
}) {
  const [{ ab, meldung, suche, feld }, member] = await Promise.all([searchParams, requireRunaMember()]);
  const after = isLessonId(ab) ? ab : null;
  const search = readWorkbookAnswerTitleSearch(suche, feld);
  const records = await listWorkbookAnswers(member, after, 21, { search }).catch(() => null);
  const rows = records?.slice(0, 20) ?? [];
  const next = records && records.length > 20 ? rows.at(-1)?.id : null;
  const notice = meldung ? notices.get(meldung) : undefined;
  const path = '/mitglieder/kursmaterial/antworten';
  function pageHref(cursor?: string) {
    const query = new URLSearchParams();
    if (search.term) {
      query.set('suche', search.term);
      query.set('feld', search.field);
    }
    if (cursor) query.set('ab', cursor);
    return `${path}${query.size ? `?${query}` : ''}`;
  }

  return (
    <section className={styles.members}>
      <Link href="/mitglieder/kursmaterial">Zur Runa Lernwelt</Link>
      <h1>Meine Arbeitsbuchantworten</h1>
      <div className={styles.materialActions}>
        <Link href={`${path}/tabellen`}>Meine ausgefüllten Tabellen</Link>
        <a href={`${path}/sicherung`}>Antworten und Tabellen gemeinsam herunterladen</a>
      </div>
      <p>Hier findest du deine privaten Antworten, auch wenn ein Arbeitsbuch später aus dem Angebot genommen wird.</p>
      <form action={path} method="get" className={styles.materialActions}>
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
        {search.term && <Link href={path}>Suche zurücksetzen</Link>}
      </form>
      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {records === null ? <p role="alert">Deine Arbeitsbuchantworten konnten gerade nicht geladen werden.</p> : (
        <>
          {(rows.length > 0 || after) && <a className={styles.primary} href="/mitglieder/kursmaterial/antworten/download">Alle Antworten als Text herunterladen</a>}
          {rows.length === 0 ? <p>{search.term ? 'Keine Antworten mit diesem Titel gefunden.' : 'Hier sind keine Antworten gespeichert.'}</p> : (
            <ul className={styles.materialCards}>
              {rows.map(row => (
                <li className={styles.card} key={row.id}>
                  <p>{row.workbook_title}</p>
                  <h2>{row.lesson_title}</h2>
                  <p>Gespeichert am {date.format(new Date(row.updated_at))}</p>
                  <details>
                    <summary>Antwort lesen</summary>
                    <p className={styles.materialText}>{row.answer}</p>
                    <div className={styles.materialActions}>
                      <Link href={`/mitglieder/kursmaterial/${row.slug}?lektion=${row.lesson_id}`}>Zur Übung</Link>
                      <a href={`${path}/sicherung?arbeitsbuch=${encodeURIComponent(row.slug)}`}
                        aria-label={`Antworten und Tabellen aus ${row.workbook_title} herunterladen`}>Sicherung dieses Arbeitsbuchs herunterladen</a>
                    </div>
                  </details>
                  <details className={styles.materialActions}>
                    <summary>Antwort löschen</summary>
                    <form action={deleteWorkbookAnswer.bind(null, row.id, row.revision, null, null, search)}>
                      <button className={styles.secondary}>Antwort endgültig löschen</button>
                    </form>
                  </details>
                </li>
              ))}
            </ul>
          )}
          <nav className={styles.materialActions} aria-label="Antwortseiten">
            {after && <Link href={pageHref()}>Erste Seite</Link>}
            {next && <Link href={pageHref(next)}>Weitere Antworten</Link>}
          </nav>
        </>
      )}
    </section>
  );
}
