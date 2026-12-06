import { memberNavigationItem } from '../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { readLessonNotesPage, readLessonNoteSearch } from '../../../../../lib/runa-lesson-notes';
import { requireRunaMember } from '../../../../../lib/runa-member';
import styles from '../../../members.module.css';
import LessonNotesArchive from './LessonNotesArchive';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Meine Notizen | RUNA NATURA',
  robots: { index: false, follow: false }
};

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
  const initial = await readLessonNotesPage(member, after, readLessonNoteSearch(null, null));
  const status = typeof meldung === 'string' ? notices.get(meldung) : undefined;

  return <section className={styles.members}>
    <Link href="/mitglieder/kursmaterial" className={memberNavigationItem}>Zur Runa Lernwelt</Link>
    <h1>Meine Notizen</h1>
    <p>Hier bleiben deine privaten Lektionsnotizen auch nach Ende des Kurszugangs verfügbar.</p>
    {status && <p className={styles.notice} role="status">{status}</p>}
    <LessonNotesArchive initial={initial} />
  </section>;
}
