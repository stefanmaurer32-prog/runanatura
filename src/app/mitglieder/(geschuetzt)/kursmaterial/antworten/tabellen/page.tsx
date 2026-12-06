import { MemberNavigation, memberNavigationItem } from '../../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isLessonId } from '../../../../../../lib/course-curriculum';
import { requireRunaMember } from '../../../../../../lib/runa-member';
import { listWorkbookTableAnswers } from '../../../../../../lib/runa-workbook-answers';
import { isWorkbookArchiveSlug, readWorkbookTableSearch, workbookArchiveDownloadHref, workbookArchiveHref, workbookTableArchivePrintHref, workbookTableSearchQuery } from '../../../../../../lib/workbook-archive-paths';
import styles from '../../../../members.module.css';
import { deleteWorkbookTableAnswer } from '../../workbook-table-actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Meine ausgefüllten Tabellen | RUNA NATURA',
  robots: { index: false, follow: false }
};

const path = workbookArchiveHref('tables');
const pageSize = 20;
const notices = new Map([
  ['geloescht', 'Deine gespeicherte Tabelle wurde gelöscht.'],
  ['fehler', 'Die Tabelle konnte gerade nicht gelöscht werden.'],
  ['konflikt', 'Die gespeicherte Tabelle hat sich geändert. Prüfe die aktuelle Fassung.']
]);

export default async function WorkbookTableAnswersPage({ searchParams }: {
  searchParams: Promise<{ nach?: string | string[]; meldung?: string | string[]; arbeitsbuch?: string | string[]; suche?: string | string[]; feld?: string | string[] }>;
}) {
  const [member, { nach, meldung, arbeitsbuch, suche, feld }] = await Promise.all([requireRunaMember(), searchParams]);
  if (arbeitsbuch !== undefined && !isWorkbookArchiveSlug(arbeitsbuch)) notFound();
  const workbookSlug = arbeitsbuch;
  const after = isLessonId(nach) ? nach : null;
  const search = readWorkbookTableSearch(suche, feld);
  const records = await listWorkbookTableAnswers(member, after, pageSize + 1, { workbookSlug, search }).catch(() => null);
  const answers = records ?? [];
  const filtered = Boolean(workbookSlug || search.term);
  const exportHref = workbookArchiveDownloadHref('tables', workbookSlug, workbookTableSearchQuery(search));
  const printQuery = new URLSearchParams();
  if (workbookSlug) printQuery.set('arbeitsbuch', workbookSlug);
  for (const [key, value] of workbookTableSearchQuery(search, after)) printQuery.set(key, value);
  const message = typeof meldung === 'string' ? notices.get(meldung) : undefined;

  return <section className={styles.members}>
    <Link href={workbookArchiveHref('answers', workbookSlug)} className={memberNavigationItem}>Meine Arbeitsbuchantworten</Link>
    <h1>Meine ausgefüllten Tabellen</h1>
    {workbookSlug && <p>{answers[0]?.workbook_title ?? 'Ausgewähltes Arbeitsbuch'}</p>}
    {message && <p role="status">{message}</p>}
    <MemberNavigation aria-label="Tabellenarchiv">
      <a href={workbookArchiveHref('backup', workbookSlug)}>Antworten und Tabellen gemeinsam herunterladen</a>
      {workbookSlug && <Link href={path}>Tabellen aus allen Arbeitsbüchern</Link>}
      {records && (answers.length > 0 || after) && <a href={exportHref} download>
        {filtered ? 'Passende Tabellen als Text herunterladen' : 'Alle gespeicherten Tabellen herunterladen'}
      </a>}
    </MemberNavigation>
    <form key={JSON.stringify([search.term, search.field, workbookSlug])} action={path} method="get" className={styles.materialActions}>
      {workbookSlug && <input type="hidden" name="arbeitsbuch" value={workbookSlug} />}
      <label>Nach Titel suchen
        <input type="search" name="suche" defaultValue={search.term} maxLength={120} />
      </label>
      <label>Suche in
        <select name="feld" defaultValue={search.field}>
          <option value="tabelle">Tabellentitel</option>
          <option value="arbeitsbuch">Arbeitsbuchtitel</option>
        </select>
      </label>
      <button type="submit" className={styles.secondary}>Suchen</button>
      {search.term && <Link href={workbookArchiveHref('tables', workbookSlug)}>Suche zurücksetzen</Link>}
    </form>
    {records === null ? <p role="alert">Deine Tabellen konnten gerade nicht geladen werden.</p> : answers.length > 0 ? (
      <ul className={styles.materialCards}>{answers.slice(0, pageSize).map(answer => <li key={answer.id} className={styles.card}>
        <h2>{answer.table_title}</h2>
        {!workbookSlug && <p><Link href={workbookArchiveHref('tables', answer.slug)}>{answer.workbook_title}</Link></p>}
        <div className={styles.materialActions}>
          <Link href={`/mitglieder/kursmaterial/${answer.slug}?lektion=${answer.lesson_id}`} prefetch={false}>Lektion öffnen</Link>
          <Link href={workbookTableArchivePrintHref(answer.id, printQuery)} prefetch={false}>Gespeicherte Tabelle drucken</Link>
          <a href={`${path}/${answer.id}/download`} download>Tabelle herunterladen</a>
          {!workbookSlug && <a href={workbookArchiveHref('backup', answer.slug)}
            aria-label={`Antworten und Tabellen aus ${answer.workbook_title} herunterladen`}>Sicherung dieses Arbeitsbuchs herunterladen</a>}
        </div>
        <details className={styles.savedPreview}>
          <summary>Tabelle löschen</summary>
          <form action={deleteWorkbookTableAnswer.bind(null, answer.id, answer.revision, workbookSlug, search)}>
            <button type="submit" className={styles.secondary}>Gespeicherte Tabelle endgültig löschen</button>
          </form>
        </details>
      </li>)}</ul>
    ) : <p>{after ? 'Keine weiteren Tabellen.' : search.term ? 'Keine Tabelle mit diesem Titel gefunden.' : workbookSlug ? 'In diesem Arbeitsbuch sind keine Tabellen gespeichert.' : 'Du hast noch keine ausgefüllten Tabellen gespeichert.'}</p>}
    {(after || answers.length > pageSize) && <MemberNavigation aria-label="Tabellenseiten">
      {after && <Link href={workbookArchiveHref('tables', workbookSlug, workbookTableSearchQuery(search))} className={memberNavigationItem}>Erste Seite</Link>}
      {answers.length > pageSize && <Link href={workbookArchiveHref('tables', workbookSlug, workbookTableSearchQuery(search, answers[pageSize - 1].id))} className={memberNavigationItem}>Weitere Tabellen</Link>}
    </MemberNavigation>}
  </section>;
}
