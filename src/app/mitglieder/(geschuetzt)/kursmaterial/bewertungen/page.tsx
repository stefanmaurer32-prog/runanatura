import { MemberNavigation, memberNavigationItem } from '../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { courseRatingsPath, listOwnCourseRatings } from '../../../../../lib/runa-course-ratings';
import { requireRunaMember } from '../../../../../lib/runa-member';
import styles from '../../../members.module.css';
import { removeOwnCourseRating } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Meine Bewertungen | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function CourseRatingsPage({ searchParams }: {
  searchParams: Promise<{ seite?: string | string[]; meldung?: string | string[] }>;
}) {
  const [member, { seite, meldung }] = await Promise.all([requireRunaMember(), searchParams]);
  const page = typeof seite === 'string' && /^[1-9]\d{0,3}$/.test(seite) ? Number(seite) : 1;
  const data = await listOwnCourseRatings(member, page).catch(() => null);

  return <section className={styles.members}>
    <Link href="/mitglieder/kursmaterial" className={memberNavigationItem}>Zur Runa Lernwelt</Link>
    <h1>Meine Bewertungen</h1>
    {meldung === 'entfernt' && <p role="status">Deine Bewertung wurde entfernt.</p>}
    {meldung === 'fehler' && <p role="alert">Deine Bewertung konnte gerade nicht entfernt werden.</p>}
    {!data ? <p role="alert">Deine Bewertungen konnten gerade nicht geladen werden.</p>
      : !data.ratings.length ? <p>Auf dieser Seite gibt es keine Bewertungen.</p>
      : <ul className={styles.materialCards}>
        {data.ratings.map(rating => <li className={styles.card} key={rating.slug}>
          <h2><Link href={`/mitglieder/kursmaterial/${rating.slug}`}>{rating.course_title}</Link></h2>
          <p>Fassung {rating.course_version} · {rating.rating} von 5</p>
          <form action={removeOwnCourseRating.bind(null, rating.slug)}>
            <button type="submit" className={styles.secondary}>Bewertung entfernen</button>
          </form>
        </li>)}
      </ul>}
    {data && (page > 1 || page < data.pages) && <MemberNavigation aria-label="Seiten">
      {page > 1 && <Link href={`?seite=${page - 1}`}>Vorherige Seite</Link>}
      {page < data.pages && <Link href={`?seite=${page + 1}`}>Nächste Seite</Link>}
    </MemberNavigation>}
  </section>;
}
