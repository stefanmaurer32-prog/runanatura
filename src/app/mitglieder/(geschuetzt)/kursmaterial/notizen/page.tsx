import type { Metadata } from 'next';
import Link from 'next/link';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { listLessonNotes } from '../../../../../lib/runa-lesson-notes';
import { requireRunaMember } from '../../../../../lib/runa-member';
import styles from '../../../members.module.css';
import { deleteLessonNote } from '../lesson-note-actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Meine Notizen | RUNA NATURA',
  robots: { index: false, follow: false }
};

const path = '/mitglieder/kursmaterial/notizen';
const pageSize = 20;
const dateFormatter = new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeZone: 'Europe/Zurich' });
const notices = new Map([
  ['geloescht', 'Deine Notiz wurde gelöscht.'],
  ['konflikt', 'Die Notiz hat sich inzwischen geändert. Prüfe den aktuellen Stand.'],
  ['fehler', 'Die Notiz konnte gerade nicht gelöscht werden.']
]);

export default async function LessonNotesPage({ searchParams }: {
  searchParams: Promise<{ nach?: string | string[]; meldung?: string | string[] }>;
}) {
  const [member, { nach, meldung }] = await Promise.all([requireRunaMember(), searchParams]);
  const after = isLessonId(nach) ? nach : null;
  const records = await listLessonNotes(member, after, pageSize + 1).catch(() => null);
  const rows = records?.slice(0, pageSize) ?? [];
  const next = records && records.length > pageSize ? rows.at(-1)?.id : undefined;
  const status = typeof meldung === 'string' ? notices.get(meldung) : undefined;

  return <section className={styles.members}>
    <Link href="/mitglieder/kursmaterial">Zur Runa Lernwelt</Link>
    <h1>Meine Notizen</h1>
    <p>Hier bleiben deine privaten Lektionsnotizen auch nach Ende des Kurszugangs verfügbar.</p>
    {status && <p className={styles.notice} role="status">{status}</p>}
    {records === null ? <p role="alert">Deine Notizen konnten gerade nicht geladen werden.</p> : rows.length > 0 ? (
      <ul className={styles.materialCards}>{rows.map(row => <li key={row.id} className={styles.card}>
        <p>{row.course_title}</p>
        <h2>{row.lesson_title}</h2>
        <p>Gespeichert am {dateFormatter.format(new Date(row.updated_at))}</p>
        <details>
          <summary>Notiz lesen</summary>
          <p className={styles.materialText}>{row.note}</p>
          <Link href={`/mitglieder/kursmaterial/${row.slug}?lektion=${row.lesson_id}#lektionsnotiz`} prefetch={false}>Lektion öffnen</Link>
        </details>
        <details className={styles.savedPreview}>
          <summary>Notiz löschen</summary>
          <form action={deleteLessonNote.bind(null, row.id, row.revision)}>
            <button type="submit" className={styles.secondary}>Notiz endgültig löschen</button>
          </form>
        </details>
      </li>)}</ul>
    ) : <p>{after ? 'Keine weiteren Notizen.' : 'Du hast noch keine Lektionsnotizen gespeichert.'}</p>}
    <nav className={styles.materialActions} aria-label="Notizseiten">
      {after && <Link href={path}>Erste Seite</Link>}
      {next && <Link href={`${path}?nach=${next}`}>Weitere Notizen</Link>}
    </nav>
  </section>;
}
