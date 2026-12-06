import { memberNavigationItem } from '../../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CourseCompletionDocument from '../../../../../../components/CourseCompletionDocument';
import { isCourseFullyCompleted } from '../../../../../../lib/course-curriculum';
import { getVisibleMaterial, isMaterialSlug } from '../../../../../../lib/runa-courses';
import { courseRatingsPath, courseRatingValues, getOwnCourseRating } from '../../../../../../lib/runa-course-ratings';
import { participationPath } from '../../../../../../lib/runa-course-participation';
import styles from '../../../../members.module.css';
import { issueParticipation, saveCourseRating } from './actions';
import { requireRunaMember } from '../../../../../../lib/runa-member';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Persönliche Abschlussübersicht | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function CourseCompletionPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ name?: string | string[]; lektionen?: string | string[]; bestaetigung?: string | string[]; bewertung?: string | string[] }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  if (!isMaterialSlug(slug)) notFound();
  const member = await requireRunaMember();
  const material = await getVisibleMaterial(member, slug);
  const chapters = material?.content.chapters;
  if (!material || !chapters || !isCourseFullyCompleted(chapters, material.completedLessons)) notFound();
  const showName = query.name !== 'aus';
  const showLessons = query.lektionen === 'ein';
  const [profile, rating] = await Promise.all([
    showName ? member.supabase.from('profiles').select('first_name,last_name').eq('id', member.user.id).maybeSingle() : null,
    getOwnCourseRating(member, slug).catch(() => undefined)
  ]);
  const name = [profile?.data?.first_name, profile?.data?.last_name]
    .filter((part): part is string => typeof part === 'string' && Boolean(part.trim()))
    .map(part => part.trim()).join(' ');
  const base = `/mitglieder/kursmaterial/${slug}`;
  const participation = <section className={`${styles.profile} ${styles.workbookControls}`} aria-labelledby="course-participation">
      <h2 id="course-participation">Teilnahmebestätigung</h2>
      <p><Link href={participationPath} className={memberNavigationItem}>Meine Teilnahmebestätigungen</Link></p>
      {query.bestaetigung === 'fehler' && <p role="alert">Die Bestätigung konnte gerade nicht erstellt werden.</p>}
      {query.bestaetigung === 'pruefen' && <p role="alert">Prüfe den Namen und den Lernfortschritt und versuche es erneut.</p>}
      {!showName ? <p>Blende deinen Namen in der Abschlussübersicht ein, um die Teilnahmebestätigung zu erstellen.</p>
        : !name ? <p>Ergänze deinen Namen unter <Link href="/mitglieder/konto" className={memberNavigationItem}>Mein Konto</Link>.</p>
        : <form action={issueParticipation.bind(null, slug, material.version, name)}>
          <p>Die Bestätigung wird auf <strong>{name}</strong> ausgestellt. Du findest sie danach in deinem Konto.</p>
          <button type="submit" className={styles.secondary}>Teilnahmebestätigung erstellen oder öffnen</button>
        </form>}
    </section>;

  const ratingForm = <section className={`${styles.profile} ${styles.workbookControls}`} id="kursbewertung" aria-labelledby="course-rating-title">
      <h2 id="course-rating-title">Lernangebot bewerten</h2>
      <p>Deine Bewertung fliesst in die zusammengefasste Auswertung der Kursverwaltung ein.</p>
      {query.bewertung === 'gespeichert' && <p role="status">Deine Bewertung wurde gespeichert.</p>}
      {query.bewertung === 'ungueltig' && <p role="alert">Wähle eine Bewertung von 1 bis 5.</p>}
      {query.bewertung === 'fehler' && <p role="alert">Deine Bewertung konnte gerade nicht gespeichert werden.</p>}
      {query.bewertung === 'konflikt' && <p role="alert">Prüfe den Lernfortschritt der aktuellen Fassung und versuche es erneut.</p>}
      {rating === undefined ? <p role="alert">Deine bisherige Bewertung konnte gerade nicht geladen werden.</p> : <>
        {rating && rating.course_version !== material.version && <p>Eine neue Bewertung ersetzt deine Bewertung der früheren Fassung.</p>}
        <form action={saveCourseRating.bind(null, slug, material.version, showName, showLessons)}>
          <div>
            <label htmlFor="course-rating-value">Deine Bewertung</label>
            <select id="course-rating-value" name="rating" required
              defaultValue={rating && rating.course_version === material.version ? rating.rating : ''}>
              <option value="">Bewertung auswählen</option>
              {courseRatingValues.map(value => <option key={value} value={value}>{value} von 5</option>)}
            </select>
          </div>
          <button type="submit" className={styles.secondary}>Bewertung speichern</button>
        </form>
      </>}
      <p><Link href={courseRatingsPath} className={memberNavigationItem}>Meine Bewertungen verwalten</Link></p>
    </section>;

  return <CourseCompletionDocument title={material.content.title} workbook={material.content.workbook} chapters={chapters}
    name={name} showName={showName} showLessons={showLessons} href={`${base}/abschluss`}
    backHref={base} backLabel="Zurück zur Lernübersicht" afterDocument={<>{participation}{ratingForm}</>} />;
}
