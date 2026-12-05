import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isLessonId } from '../../../../../../lib/course-curriculum';
import { requireRunaMember } from '../../../../../../lib/runa-member';
import { listWorkbookTableAnswers } from '../../../../../../lib/runa-workbook-answers';
import { isWorkbookArchiveSlug, workbookArchiveHref, workbookTableArchivePrintHref } from '../../../../../../lib/workbook-archive-paths';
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
  searchParams: Promise<{ nach?: string | string[]; meldung?: string | string[]; arbeitsbuch?: string | string[] }>;
}) {
  const [member, { nach, meldung, arbeitsbuch }] = await Promise.all([requireRunaMember(), searchParams]);
  if (arbeitsbuch !== undefined && !isWorkbookArchiveSlug(arbeitsbuch)) notFound();
  const workbookSlug = arbeitsbuch;
  const after = isLessonId(nach) ? nach : null;
  const records = await listWorkbookTableAnswers(member, after, pageSize + 1, { workbookSlug }).catch(() => null);
  const answers = records ?? [];
  const printQuery = new URLSearchParams();
  if (workbookSlug) printQuery.set('arbeitsbuch', workbookSlug);
  if (after) printQuery.set('nach', after);
  const message = typeof meldung === 'string' ? notices.get(meldung) : undefined;

  return <section className={styles.members}>
    <Link href={workbookArchiveHref('answers', workbookSlug)}>Meine Arbeitsbuchantworten</Link>
    <h1>Meine ausgefüllten Tabellen</h1>
    {workbookSlug && <p>{answers[0]?.workbook_title ?? 'Ausgewähltes Arbeitsbuch'}</p>}
    {message && <p role="status">{message}</p>}
    <div className={styles.materialActions}>
      <a href={workbookArchiveHref('backup', workbookSlug)}>Antworten und Tabellen gemeinsam herunterladen</a>
      {workbookSlug && <Link href={path}>Tabellen aus allen Arbeitsbüchern</Link>}
      {!workbookSlug && answers.length > 0 && <a href={`${path}/download`} download>Alle gespeicherten Tabellen herunterladen</a>}
    </div>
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
          <form action={deleteWorkbookTableAnswer.bind(null, answer.id, answer.revision, workbookSlug)}>
            <button type="submit" className={styles.secondary}>Gespeicherte Tabelle endgültig löschen</button>
          </form>
        </details>
      </li>)}</ul>
    ) : <p>{after ? 'Keine weiteren Tabellen.' : workbookSlug ? 'In diesem Arbeitsbuch sind keine Tabellen gespeichert.' : 'Du hast noch keine ausgefüllten Tabellen gespeichert.'}</p>}
    <div className={styles.materialActions}>
      {after && <Link href={workbookArchiveHref('tables', workbookSlug)}>Erste Seite</Link>}
      {answers.length > pageSize && <Link href={workbookArchiveHref('tables', workbookSlug, new URLSearchParams({ nach: answers[pageSize - 1].id }))}>Weitere Tabellen</Link>}
    </div>
  </section>;
}
