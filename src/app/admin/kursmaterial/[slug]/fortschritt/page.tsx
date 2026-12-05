import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCourseRatingDistribution } from '../../../../../lib/runa-course-ratings';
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
  const ratings = summary ? await getCourseRatingDistribution(member, slug, summary.version).catch(() => null) : null;

  return <section className={styles.members}>
    <Link href={`/admin/kursmaterial/${slug}`}>Zurück zum Kurseditor</Link>
    <h1>Kursfortschritt</h1>
    {summary ? <>
      <h2>{summary.title}</h2>
      <p>Veröffentlichte Fassung {summary.version}</p>
      <p><Link href={`/admin/kursmaterial/${slug}/teilnehmende`}>Teilnehmende ansehen</Link></p>
      <p><a href={`/admin/kursmaterial/${slug}/fortschritt/download?fassung=${summary.version}`}>Auswertung als CSV herunterladen</a></p>
      <section className={styles.view} aria-label="Abschlüsse im Überblick">
        <dl className={styles.completionDetails}>
          <div><dt>Mitglieder mit Lektionsabschlüssen</dt><dd>{summary.members_with_completions}</dd></div>
          <div><dt>Vollständige Kursabschlüsse</dt><dd>{summary.members_finished}</dd></div>
        </dl>
        {summary.members_with_completions === 0 && <p>Für die aktuelle Fassung sind noch keine Lektionsabschlüsse erfasst.</p>}
      </section>
      <section className={styles.view} aria-labelledby="course-rating-distribution">
        <h2 id="course-rating-distribution">Bewertungen dieser Fassung</h2>
        {!ratings ? <p role="alert">Die Bewertungen konnten gerade nicht geladen werden.</p>
          : ratings.total === 0 ? <p>Für diese Fassung gibt es noch keine Bewertungen.</p>
          : <>
            <p>{ratings.total} {ratings.total === 1 ? 'Bewertung' : 'Bewertungen'}</p>
            <dl className={styles.completionDetails}>
              {ratings.rows.map(row => <div key={row.rating}>
                <dt>{row.rating} von 5</dt><dd>{row.count}</dd>
              </div>)}
            </dl>
          </>}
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
