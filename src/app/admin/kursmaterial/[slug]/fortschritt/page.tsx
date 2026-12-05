import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getAdminCourseProgressSummary, isMaterialSlug, requireCourseAdmin } from '../../../../../lib/runa-courses';
import styles from '../../../../mitglieder/members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Kursfortschritt | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function AdminCourseProgressPage({ params }: { params: Promise<{ slug: string }> }) {
  const member = await requireCourseAdmin();
  const { slug } = await params;
  if (!isMaterialSlug(slug)) notFound();

  const summary = await getAdminCourseProgressSummary(member, slug).catch(() => undefined);
  if (summary === null) notFound();

  return <section className={styles.members}>
    <Link href={`/admin/kursmaterial/${slug}`}>Zurück zum Kurseditor</Link>
    <h1>Kursfortschritt</h1>
    {summary ? <>
      <h2>{summary.title}</h2>
      <p>Veröffentlichte Fassung {summary.version}</p>
      <p><a href={`/admin/kursmaterial/${slug}/fortschritt/download?fassung=${summary.version}`}>Auswertung als CSV herunterladen</a></p>
      <section className={styles.view} aria-label="Abschlüsse im Überblick">
        <dl className={styles.completionDetails}>
          <div><dt>Mitglieder mit Lektionsabschlüssen</dt><dd>{summary.members_with_completions}</dd></div>
          <div><dt>Vollständige Kursabschlüsse</dt><dd>{summary.members_finished}</dd></div>
        </dl>
        {summary.members_with_completions === 0 && <p>Für die aktuelle Fassung sind noch keine Lektionsabschlüsse erfasst.</p>}
      </section>
      {summary.lessons.length > 0 && <section className={styles.view} aria-labelledby="lesson-completions">
        <h2 id="lesson-completions">Abschlüsse pro Lektion</h2>
        <ul className={styles.materialList}>
          {summary.lessons.map(lesson => <li key={lesson.id}>
            <strong>{lesson.title}</strong>
            <span>{lesson.completed} {lesson.completed === 1 ? 'Abschluss' : 'Abschlüsse'}</span>
          </li>)}
        </ul>
      </section>}
    </> : <p role="alert">Der Kursfortschritt konnte gerade nicht geladen werden.</p>}
  </section>;
}
