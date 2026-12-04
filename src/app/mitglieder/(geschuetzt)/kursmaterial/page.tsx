import type { Metadata } from 'next';
import Link from 'next/link';

import { getCourseFavorites, listVisibleMaterials } from '../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../lib/runa-member';
import styles from '../../members.module.css';
import CourseOffer from './CourseOffer';
import CoursePresentation from '../../../../components/CoursePresentation';
import CourseFavorite, { FavoriteNotice } from './CourseFavorite';
import type { CourseFavoriteSource } from './favorite-actions';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Runa Lernwelt | RUNA NATURA',
  robots: { index: false, follow: false }
};

type LearningItem = Awaited<ReturnType<typeof listVisibleMaterials>>['items'][number];
type View = Exclude<CourseFavoriteSource, 'detail'>;

function CourseCard({ item, favorite, view }: { item: LearningItem; favorite: boolean | null; view: View }) {
  const { content, course, slug } = item;
  const href = `/mitglieder/kursmaterial/${slug}`;
  const hasStarted = Boolean(course?.completed || course?.lastOpened);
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
      {favorite !== null && <CourseFavorite slug={slug} title={content.title} active={favorite} returnTo={view} />}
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
              {item.isWorkbook ? (hasStarted ? 'Arbeitsbuch fortsetzen' : 'Arbeitsbuch beginnen')
                : (hasStarted ? 'Kurs fortsetzen' : 'Kurs starten')} · {course.upcoming.title}
            </Link>{course.upcoming.minutes ? ` · ${course.upcoming.minutes} Min.` : ''}</p>
          )}
          {course.lastOpened && course.lastOpened.id !== course.upcoming?.id && (
            <p>Zuletzt geöffnet · <Link href={`${href}?lektion=${course.lastOpened.id}`}>{course.lastOpened.title}</Link></p>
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
  const [learning, favoriteIds] = await Promise.all([
    listVisibleMaterials(member).catch(() => null), getCourseFavorites(member).catch(() => null)
  ]);
  const view: View = ansicht === 'favoriten' ? 'favorites' : ansicht === 'zuletzt' ? 'recent' : 'list';
  const items = learning?.items ?? [];
  const savedItems = items.filter(item => favoriteIds?.has(item.slug));
  const recent = items.flatMap(item => {
    const lastOpened = item.course?.lastOpened;
    return lastOpened ? [{ item, openedAt: Date.parse(lastOpened.openedAt) }] : [];
  }).sort((a, b) => b.openedAt - a.openedAt).map(({ item }) => item);
  const courses = items.filter(item => item.isCourse && !item.isWorkbook);
  const workbooks = items.filter(item => item.isWorkbook);
  const materials = items.filter(item => !item.isCourse);
  const path = '/mitglieder/kursmaterial';
  function renderCards(cards: LearningItem[]) {
    return <ul className={styles.materialCards}>{cards.map(item => (
      <CourseCard key={item.slug} item={item} favorite={favoriteIds?.has(item.slug) ?? null} view={view} />
    ))}</ul>;
  }

  return (
    <section className={styles.members}>
      <Link href="/mitglieder">Zum Mitgliederbereich</Link>
      <h1>Runa Lernwelt</h1>
      <p>Raum für dein persönliches Wachstum</p>
      <nav className={styles.materialActions} aria-label="Meine Lernwelt">
        <Link href={path} aria-current={view === 'list' ? 'page' : undefined}>Alle Lerninhalte</Link>
        <Link href={`${path}?ansicht=zuletzt`} aria-current={view === 'recent' ? 'page' : undefined}>Zuletzt geöffnet</Link>
        <Link href={`${path}?ansicht=favoriten`} aria-current={view === 'favorites' ? 'page' : undefined}>Meine Favoriten</Link>
        <Link href={`${path}/antworten`}>Meine Arbeitsbuchantworten</Link>
      </nav>
      <FavoriteNotice status={favorit} />
      {favoriteIds === null && <p role="alert">Deine Favoriten konnten gerade nicht geladen werden.</p>}

      {learning === null ? <p role="alert">Die Lerninhalte konnten nicht geladen werden.</p> : view === 'favorites' ? (
        <section aria-labelledby="learning-favorites">
          <h2 id="learning-favorites">Meine Favoriten</h2>
          {favoriteIds !== null && (savedItems.length ? renderCards(savedItems) : <p>Hier erscheinen deine verfügbaren Favoriten.</p>)}
        </section>
      ) : view === 'recent' ? (
        <section aria-labelledby="learning-recent">
          <h2 id="learning-recent">Zuletzt geöffnet</h2>
          {!learning.readingAvailable ? <p role="alert">Zuletzt geöffnete Lektionen konnten gerade nicht geladen werden.</p>
            : recent.length ? renderCards(recent) : <p>Hier erscheinen Kurse und Arbeitsbücher, in denen du eine Lektion geöffnet hast.</p>}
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
