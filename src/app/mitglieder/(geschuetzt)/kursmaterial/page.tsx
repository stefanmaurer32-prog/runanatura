import type { Metadata } from 'next';
import Link from 'next/link';

import { listVisibleMaterials } from '../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../lib/runa-member';
import styles from '../../members.module.css';
import CourseOffer from './CourseOffer';
import CoursePresentation from '../../../../components/CoursePresentation';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Runa Lernwelt | RUNA NATURA',
  robots: { index: false, follow: false }
};

type LearningItem = Awaited<ReturnType<typeof listVisibleMaterials>>[number];

function CourseCard({ item }: { item: LearningItem }) {
  const { content, course, slug } = item;
  const href = `/mitglieder/kursmaterial/${slug}`;
  return (
    <li className={styles.card}>
      <CoursePresentation details={content.details} coverOnly />
      <div className={styles.materialHeader}>
        <h3><Link href={href}>{content.title}</Link></h3>
        {!item.canOpen && <span className={styles.materialStatus}>Freischaltung erforderlich</span>}
        {(!course && item.completed || course && course.total > 0 && course.completed === course.total)
          && <span className={styles.materialStatus}>Abgeschlossen</span>}
      </div>
      {content.summary && <p>{content.summary}</p>}
      {!item.canOpen && <CourseOffer slug={slug} price={item.price} packageOnly={item.packageOnly} packageNames={item.packageNames} />}
      {course && (
        <>
          {course.total > 0 && (
            <div className={styles.learningProgress}>
              <progress max={course.total} value={course.completed} aria-label={`Lernfortschritt für ${content.title}`} />
              <span>{course.completed} von {course.total} Lektionen abgeschlossen</span>
            </div>
          )}
          {course.upcoming && (
            <p><Link href={`${href}?lektion=${course.upcoming.id}`}>
              {item.isWorkbook ? (course.completed > 0 ? 'Arbeitsbuch fortsetzen' : 'Arbeitsbuch beginnen')
                : (course.completed > 0 ? 'Kurs fortsetzen' : 'Kurs starten')} · {course.upcoming.title}
            </Link>{course.upcoming.minutes ? ` · ${course.upcoming.minutes} Min.` : ''}</p>
          )}
        </>
      )}
    </li>
  );
}

export default async function MemberCourseMaterialsPage() {
  const member = await requireRunaMember();
  const items = await listVisibleMaterials(member).catch(() => null);
  const courses = items?.filter(item => item.isCourse && !item.isWorkbook) ?? [];
  const workbooks = items?.filter(item => item.isWorkbook) ?? [];
  const materials = items?.filter(item => !item.isCourse) ?? [];

  return (
    <section className={styles.members}>
      <Link href="/mitglieder">Zum Mitgliederbereich</Link>
      <h1>Runa Lernwelt</h1>
      <p>Raum für dein persönliches Wachstum</p>
      <Link href="/mitglieder/kursmaterial/antworten">Meine Arbeitsbuchantworten</Link>

      {items === null ? <p role="alert">Die Lerninhalte konnten nicht geladen werden.</p> : (
        <>
          <section aria-labelledby="learning-courses">
            <h2 id="learning-courses">Kurse</h2>
            {courses.length ? (
              <ul className={styles.materialCards}>{courses.map(item => <CourseCard key={item.slug} item={item} />)}</ul>
            ) : <p>Es sind noch keine Kurse verfügbar.</p>}
          </section>

          {workbooks.length > 0 && (
            <section aria-labelledby="learning-workbooks">
              <h2 id="learning-workbooks">Digitale Arbeitsbücher</h2>
              <ul className={styles.materialCards}>{workbooks.map(item => <CourseCard key={item.slug} item={item} />)}</ul>
            </section>
          )}

          {materials.length > 0 && (
            <section aria-labelledby="learning-materials">
              <h2 id="learning-materials">Lernmaterialien</h2>
              <ul className={styles.materialCards}>{materials.map(item => <CourseCard key={item.slug} item={item} />)}</ul>
            </section>
          )}
        </>
      )}
    </section>
  );
}
