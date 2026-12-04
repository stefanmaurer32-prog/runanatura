import type { Metadata } from 'next';
import Link from 'next/link';

import { getCourseFavorites, listVisibleMaterials } from '../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../lib/runa-member';
import styles from '../../members.module.css';
import CourseOffer from './CourseOffer';
import CoursePresentation from '../../../../components/CoursePresentation';
import CourseFavorite, { FavoriteNotice } from './CourseFavorite';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Runa Lernwelt | RUNA NATURA',
  robots: { index: false, follow: false }
};

type LearningItem = Awaited<ReturnType<typeof listVisibleMaterials>>[number];

function CourseCard({ item, favorite, favoritesView }: { item: LearningItem; favorite: boolean | null; favoritesView: boolean }) {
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
      {favorite !== null && <CourseFavorite slug={slug} title={content.title} active={favorite} returnTo={favoritesView ? 'favorites' : 'list'} />}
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

export default async function MemberCourseMaterialsPage({ searchParams }: {
  searchParams: Promise<{ ansicht?: string | string[]; favorit?: string | string[] }>;
}) {
  const [member, { ansicht, favorit }] = await Promise.all([requireRunaMember(), searchParams]);
  const [items, favoriteIds] = await Promise.all([
    listVisibleMaterials(member).catch(() => null), getCourseFavorites(member).catch(() => null)
  ]);
  const favoritesView = ansicht === 'favoriten';
  const savedItems = items?.filter(item => favoriteIds?.has(item.slug)) ?? [];
  const courses = items?.filter(item => item.isCourse && !item.isWorkbook) ?? [];
  const workbooks = items?.filter(item => item.isWorkbook) ?? [];
  const materials = items?.filter(item => !item.isCourse) ?? [];
  const path = '/mitglieder/kursmaterial';
  function renderCards(cards: LearningItem[]) {
    return <ul className={styles.materialCards}>{cards.map(item => (
      <CourseCard key={item.slug} item={item} favorite={favoriteIds?.has(item.slug) ?? null} favoritesView={favoritesView} />
    ))}</ul>;
  }

  return (
    <section className={styles.members}>
      <Link href="/mitglieder">Zum Mitgliederbereich</Link>
      <h1>Runa Lernwelt</h1>
      <p>Raum für dein persönliches Wachstum</p>
      <nav className={styles.materialActions} aria-label="Meine Lernwelt">
        <Link href={path} aria-current={favoritesView ? undefined : 'page'}>Alle Lerninhalte</Link>
        <Link href={`${path}?ansicht=favoriten`} aria-current={favoritesView ? 'page' : undefined}>Meine Favoriten</Link>
        <Link href={`${path}/antworten`}>Meine Arbeitsbuchantworten</Link>
      </nav>
      <FavoriteNotice status={favorit} />
      {favoriteIds === null && <p role="alert">Deine Favoriten konnten gerade nicht geladen werden.</p>}

      {items === null ? <p role="alert">Die Lerninhalte konnten nicht geladen werden.</p> : favoritesView ? (
        <section aria-labelledby="learning-favorites">
          <h2 id="learning-favorites">Meine Favoriten</h2>
          {favoriteIds !== null && (savedItems.length ? renderCards(savedItems) : <p>Hier erscheinen deine verfügbaren Favoriten.</p>)}
        </section>
      ) : (
        <>
          <section aria-labelledby="learning-courses">
            <h2 id="learning-courses">Kurse</h2>
            {courses.length ? renderCards(courses) : <p>Es sind noch keine Kurse verfügbar.</p>}
          </section>

          {workbooks.length > 0 && (
            <section aria-labelledby="learning-workbooks">
              <h2 id="learning-workbooks">Digitale Arbeitsbücher</h2>
              {renderCards(workbooks)}
            </section>
          )}

          {materials.length > 0 && (
            <section aria-labelledby="learning-materials">
              <h2 id="learning-materials">Lernmaterialien</h2>
              {renderCards(materials)}
            </section>
          )}
        </>
      )}
    </section>
  );
}
