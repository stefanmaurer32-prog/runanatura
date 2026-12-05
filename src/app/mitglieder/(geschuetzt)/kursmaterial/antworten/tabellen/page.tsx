import type { Metadata } from 'next';
import Link from 'next/link';
import { isLessonId } from '../../../../../../lib/course-curriculum';
import { requireRunaMember } from '../../../../../../lib/runa-member';
import { listWorkbookTableAnswers } from '../../../../../../lib/runa-workbook-answers';
import styles from '../../../../members.module.css';
import { deleteWorkbookTableAnswer } from '../../workbook-table-actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Meine ausgefüllten Tabellen | RUNA NATURA',
  robots: { index: false, follow: false }
};

const path = '/mitglieder/kursmaterial/antworten/tabellen';
const pageSize = 20;
const notices = new Map([
  ['geloescht', 'Deine gespeicherte Tabelle wurde gelöscht.'],
  ['fehler', 'Die Tabelle konnte gerade nicht gelöscht werden.'],
  ['konflikt', 'Die gespeicherte Tabelle hat sich geändert. Prüfe die aktuelle Fassung.']
]);

export default async function WorkbookTableAnswersPage({ searchParams }: {
  searchParams: Promise<{ nach?: string | string[]; meldung?: string | string[] }>;
}) {
  const [member, { nach, meldung }] = await Promise.all([requireRunaMember(), searchParams]);
  const after = isLessonId(nach) ? nach : null;
  const records = await listWorkbookTableAnswers(member, after, pageSize + 1).catch(() => null);
  const answers = records ?? [];
  const message = typeof meldung === 'string' ? notices.get(meldung) : undefined;

  return <section className={styles.members}>
    <Link href="/mitglieder/kursmaterial/antworten">Meine Arbeitsbuchantworten</Link>
    <h1>Meine ausgefüllten Tabellen</h1>
    {message && <p role="status">{message}</p>}
    <div className={styles.materialActions}>
      <a href="/mitglieder/kursmaterial/antworten/sicherung">Antworten und Tabellen gemeinsam herunterladen</a>
      {answers.length > 0 && <a href={`${path}/download`} download>Alle gespeicherten Tabellen herunterladen</a>}
    </div>
    {records === null ? <p role="alert">Deine Tabellen konnten gerade nicht geladen werden.</p> : answers.length > 0 ? (
      <ul className={styles.materialCards}>{answers.slice(0, pageSize).map(answer => <li key={answer.id} className={styles.card}>
        <h2>{answer.table_title}</h2>
        <p>{answer.workbook_title}</p>
        <div className={styles.materialActions}>
          <Link href={`/mitglieder/kursmaterial/${answer.slug}?lektion=${answer.lesson_id}`} prefetch={false}>Lektion öffnen</Link>
          <a href={`${path}/${answer.id}/download`} download>Tabelle herunterladen</a>
          <a href={`/mitglieder/kursmaterial/antworten/sicherung?arbeitsbuch=${encodeURIComponent(answer.slug)}`}
            aria-label={`Antworten und Tabellen aus ${answer.workbook_title} herunterladen`}>Sicherung dieses Arbeitsbuchs herunterladen</a>
        </div>
        <details className={styles.savedPreview}>
          <summary>Tabelle löschen</summary>
          <form action={deleteWorkbookTableAnswer.bind(null, answer.id, answer.revision)}>
            <button type="submit" className={styles.secondary}>Gespeicherte Tabelle endgültig löschen</button>
          </form>
        </details>
      </li>)}</ul>
    ) : <p>{after ? 'Keine weiteren Tabellen.' : 'Du hast noch keine ausgefüllten Tabellen gespeichert.'}</p>}
    <div className={styles.materialActions}>
      {after && <Link href={path}>Erste Seite</Link>}
      {answers.length > pageSize && <Link href={`${path}?nach=${answers[pageSize - 1].id}`}>Weitere Tabellen</Link>}
    </div>
  </section>;
}
