import { MemberNavigation, memberNavigationItem } from '../../../../components/navigation/MemberNavigation';
import { courseRatingsPath } from '../../../../lib/runa-course-ratings';
import { participationPath } from '../../../../lib/runa-course-participation';
import { memberCourseLessonHref } from '../../../../lib/course-links';
import type { Metadata } from 'next';
import Link from 'next/link';

import { getCourseFavorites, listVisibleMaterials } from '../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../lib/runa-member';
import { developmentPlanPath } from '../../../../lib/runa-development-plan';
import { growthPath } from '../../../../lib/runa-growth';
import { createTextSearch } from '../../../../lib/search-text';
import styles from '../../members.module.css';
import CourseOffer from './CourseOffer';
import CoursePresentation from '../../../../components/CoursePresentation';
import CourseFavorite, { FavoriteNotice } from './CourseFavorite';
import type { CourseFavoriteSource } from './favorite-actions';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Lernwelt | RUNA NATURA',
  robots: { index: false, follow: false }
};

type LearningItem = Awaited<ReturnType<typeof listVisibleMaterials>>['items'][number];
type CardView = Exclude<CourseFavoriteSource, 'detail'>;
type View = CardView | 'downloads';

const downloadTypes = {
  alle: 'Alle Downloads',
  pdf: 'Verknüpfte PDFs',
  druck: 'Druckansichten',
  text: 'Textdateien'
} as const;
type DownloadType = keyof typeof downloadTypes;

function readDownloadType(value?: string | string[]): DownloadType {
  return typeof value === 'string' && Object.hasOwn(downloadTypes, value) ? value as DownloadType : 'alle';
}

function hasCompletedCourse(item: LearningItem) {
  return item.canOpen && Boolean(item.course && item.course.total > 0 && item.course.completed === item.course.total);
}

function CourseCard({ item, favorite, view, search, openOnly }: {
  item: LearningItem; favorite: boolean | null; view: CardView; search?: string; openOnly?: boolean;
}) {
  const { content, course, slug } = item;
  const href = `/mitglieder/kursmaterial/${slug}`;
  const hasStarted = Boolean(course?.completed || course?.lastActivityAt);
  return (
    <li className={styles.card}>
      <CoursePresentation details={content.details} coverOnly />
      <div className={styles.materialHeader}>
        <h3><Link href={href}>{content.title}</Link></h3>
        {!item.canOpen && <span className={styles.materialStatus}>Freischaltung erforderlich</span>}
        {(!course && item.completed || hasCompletedCourse(item))
          && <span className={styles.materialStatus}>Abgeschlossen</span>}
      </div>
      {content.summary && <p>{content.summary}</p>}
      {view === 'completed' && <p><Link href={`${href}/abschluss`} prefetch={false}>Abschlussübersicht öffnen</Link></p>}
      {favorite !== null && <CourseFavorite slug={slug} title={content.title} active={favorite} returnTo={view} search={search} openOnly={openOnly} />}
      {!item.canOpen && <CourseOffer slug={slug} price={item.price} packageOnly={item.packageOnly} packageNames={item.packageNames} />}
      {course && (
        <>
          {course.total > 0 && (
            <div className={styles.learningProgress}>
              <progress max={course.total} value={course.completed} aria-label={`Lernfortschritt für ${content.title}`} />
              <span>{course.completed} von {course.total} Lektionen abgeschlossen</span>
            </div>
          )}
          {course.studyTime && <p>
            {course.studyTime} Lernzeit
            {course.completed > 0 && course.remainingStudyTime && ` · noch ${course.remainingStudyTime}`}
          </p>}
          {course.upcoming && (
            <p><Link href={memberCourseLessonHref(slug, course.upcoming.id)} prefetch={false}>
              {item.isWorkbook ? (hasStarted ? 'Arbeitsbuch fortsetzen' : 'Arbeitsbuch beginnen')
                : (hasStarted ? 'Kurs fortsetzen' : 'Kurs starten')} · {course.upcoming.title}
            </Link>{course.upcoming.minutes ? ` · ${course.upcoming.minutes} Min.` : ''}</p>
          )}
          {course.lastOpened && course.lastOpened.id !== course.upcoming?.id && (
            <p>Zuletzt geöffnet · <Link href={memberCourseLessonHref(slug, course.lastOpened.id)} prefetch={false}>{course.lastOpened.title}</Link></p>
          )}
        </>
      )}
    </li>
  );
}

function LearningSearch({ search, downloadType, openOnly = false }: {
  search: string; downloadType?: DownloadType; openOnly?: boolean;
}) {
  const path = '/mitglieder/kursmaterial';
  return (
    <form action={path} method="get" className={downloadType ? `${styles.materialActions} ${styles.learningDownloadsFilter}` : styles.materialActions}>
      {downloadType && <input type="hidden" name="ansicht" value="downloads" />}
      <label>{downloadType ? 'Downloads suchen' : 'Lerninhalte suchen'}
        <input type="search" name="suche" defaultValue={search} maxLength={120} />
      </label>
      {downloadType && <label>Downloadtyp
        <select name="typ" defaultValue={downloadType}>
          {Object.entries(downloadTypes).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </label>}
      {!downloadType && <label className={styles.courseOpenFilter}>
        <input type="checkbox" name="zugang" value="offen" defaultChecked={openOnly} />
        Nur freigeschaltete Inhalte
      </label>}
      <button type="submit" className={styles.secondary}>{downloadType ? 'Filtern' : 'Suchen'}</button>
      {(search || openOnly || (downloadType && downloadType !== 'alle')) && <Link
        href={downloadType ? `${path}?ansicht=downloads` : path}>{downloadType ? 'Filter zurücksetzen' : 'Suche zurücksetzen'}</Link>}
    </form>
  );
}

function CourseDownloads({ items, search, type }: { items: LearningItem[]; search: string; type: DownloadType }) {
  const available = items.filter(item => item.canOpen);
  const matches = createTextSearch(search);
  const showPdf = type === 'alle' || type === 'pdf';
  const showPrint = type === 'alle' || type === 'druck';
  const showText = type === 'alle' || type === 'text';
  const results = available.flatMap(item => {
    const title = item.content.title;
    const matchesTitle = matches(title);
    const documents = showPdf ? item.documents.filter(document => matchesTitle || document.lessons.some(lesson =>
      lesson.labels.some(label => matches(`${title} ${label} ${lesson.title}`)))) : [];
    const printableChapters = showPrint || showText
      ? item.printableChapters.filter(chapter => matchesTitle || matches(`${title} ${chapter.title}`)) : [];
    const hasMainDownload = showText || (showPrint && item.isWorkbook && Boolean(item.course));
    if ((!matchesTitle || !hasMainDownload) && !documents.length && !printableChapters.length) return [];
    return [{ ...item, documents, printableChapters }];
  });
  return (
    <section aria-labelledby="learning-downloads">
      <h2 id="learning-downloads">Meine Downloads</h2>
      {available.length > 0 && <LearningSearch search={search} downloadType={type} />}
      {results.length ? (
        <ul className={styles.materialCards}>{results.map(item => {
          const path = `/mitglieder/kursmaterial/${item.slug}`;
          const title = item.content.title;
          return (
            <li className={styles.card} key={item.slug}>
              <h3><Link href={path}>{title}</Link></h3>
              {type !== 'pdf' && <div className={styles.materialActions}>
                {showText && <a href={`${path}/download`} aria-label={`Text herunterladen · ${title}`}>Text herunterladen</a>}
                {type === 'alle' && hasCompletedCourse(item) && (
                  <Link href={`${path}/abschluss`} prefetch={false}
                    aria-label={`Abschlussübersicht öffnen · ${title}`}>Abschlussübersicht öffnen</Link>
                )}
                {showPrint && item.isWorkbook && item.course && (
                  <>
                    <Link href={`${path}/druckansicht`} prefetch={false} aria-label={`Druckansicht öffnen · ${title}`} className={memberNavigationItem}>Druckansicht öffnen</Link>
                    <Link href={`${path}/druckansicht?antworten=eigene`} prefetch={false}
                      aria-label={`Mit eigenen Antworten drucken · ${title}`}>Mit eigenen Antworten drucken</Link>
                  </>
                )}
              </div>}
              {item.printableChapters.length > 0 && (
                <details className={styles.savedPreview} open={search ? true : undefined}>
                  <summary>{type === 'druck' ? 'Kapitel drucken' : type === 'text' ? 'Kapitel herunterladen' : 'Kapitel drucken oder herunterladen'}</summary>
                  <ul>
                    {item.printableChapters.map(chapter => {
                      const query = new URLSearchParams({ kapitel: chapter.id });
                      return (
                        <li key={chapter.id}>
                          <strong>{chapter.title}</strong>
                          <div className={styles.materialActions}>
                            {showPrint && <Link href={`${path}/druckansicht?${query}`} prefetch={false}
                              aria-label={`Druckansicht öffnen · ${chapter.title}`}>Druckansicht öffnen</Link>}
                            {showText && <a href={`${path}/download?${query}`}
                              aria-label={`Text herunterladen · ${chapter.title}`}>Text herunterladen</a>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              )}
              {item.documents.length > 0 && (
                <>
                  <h4>Verknüpfte PDFs</h4>
                  <ul>
                    {item.documents.map(document => (
                      <li key={document.url}>
                        <a href={document.url} rel="noreferrer">{document.title} (PDF)</a>
                        <ul aria-label="Lektionen zu diesem PDF">
                          {document.lessons.map(lesson => <li key={lesson.id}>
                            <Link href={memberCourseLessonHref(item.slug, lesson.id)} prefetch={false}>{lesson.title}</Link>
                          </li>)}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </li>
          );
        })}</ul>
      ) : <p>{available.length ? 'Keine passenden Downloads gefunden.'
        : 'Für deine freigeschalteten Lerninhalte sind noch keine Downloads verfügbar.'}</p>}
    </section>
  );
}

export default async function MemberCourseMaterialsPage({ searchParams }: {
  searchParams: Promise<{ ansicht?: string | string[]; favorit?: string | string[]; suche?: string | string[]; typ?: string | string[]; zugang?: string | string[] }>;
}) {
  const [member, { ansicht, favorit, suche, typ, zugang }] = await Promise.all([requireRunaMember(), searchParams]);
  const view: View = ansicht === 'favoriten' ? 'favorites' : ansicht === 'zuletzt' ? 'recent'
    : ansicht === 'downloads' ? 'downloads' : ansicht === 'abgeschlossen' ? 'completed'
      : ansicht === 'in-bearbeitung' ? 'in-progress' : 'list';
  const [learning, favoriteIds] = await Promise.all([
    listVisibleMaterials(member, view === 'downloads').catch(() => null), getCourseFavorites(member).catch(() => null)
  ]);
  const items = learning?.items ?? [];
  const savedItems = items.filter(item => favoriteIds?.has(item.slug));
  const byActivity = (a: LearningItem, b: LearningItem) =>
    (Date.parse(b.course?.lastActivityAt ?? '') || 0) - (Date.parse(a.course?.lastActivityAt ?? '') || 0);
  const recent = items.filter(item => item.course?.lastOpened).sort(byActivity);
  const unfinished = (view === 'in-progress' || view === 'list') ? items.filter(item =>
    item.canOpen && item.course?.upcoming && (item.course.completed > 0 || item.course.lastActivityAt)
  ).sort(byActivity) : [];
  const completed = view === 'completed' ? items.filter(hasCompletedCourse) : [];
  const search = typeof suche === 'string' ? suche.slice(0, 120).trim() : '';
  const openOnly = view === 'list' && zugang === 'offen';
  const filteringCatalogue = view === 'list' && (Boolean(search) || openOnly);
  const resume = view === 'list' && !filteringCatalogue
    ? unfinished[0]
    : undefined;
  const matchesCatalogue = createTextSearch(search);
  const catalogue = filteringCatalogue
    ? items.filter(item => (!openOnly || item.canOpen) && matchesCatalogue(`${item.content.title} ${item.content.summary ?? ''}`))
    : items;
  const courses = catalogue.filter(item => item.isCourse && !item.isWorkbook);
  const workbooks = catalogue.filter(item => item.isWorkbook);
  const materials = catalogue.filter(item => !item.isCourse);
  const path = '/mitglieder/kursmaterial';
  function renderCards(cards: LearningItem[], cardView: CardView = 'list') {
    return <ul className={styles.materialCards}>{cards.map(item => (
      <CourseCard key={item.slug} item={item} favorite={favoriteIds?.has(item.slug) ?? null} view={cardView}
        search={cardView === 'list' ? search : undefined} openOnly={cardView === 'list' && openOnly} />
    ))}</ul>;
  }

  return (
    <section className={styles.members}>
      <Link href="/mitglieder" className={memberNavigationItem}>Zum Mitgliederbereich</Link>
      <h1>Lernwelt</h1>
      <p>Raum für dein persönliches Wachstum</p>
      <MemberNavigation aria-label="Meine Lernwelt">
        <Link href={path} aria-current={view === 'list' ? 'page' : undefined}>Alle Lerninhalte</Link>
        <Link href={`${path}?ansicht=zuletzt`} aria-current={view === 'recent' ? 'page' : undefined}>Zuletzt geöffnet</Link>
        <Link href={`${path}?ansicht=favoriten`} aria-current={view === 'favorites' ? 'page' : undefined}>Meine Favoriten</Link>
        <Link href={`${path}?ansicht=in-bearbeitung`} aria-current={view === 'in-progress' ? 'page' : undefined}>In Bearbeitung</Link>
        <Link href={`${path}?ansicht=abgeschlossen`} aria-current={view === 'completed' ? 'page' : undefined}>Abgeschlossen</Link>
        <Link href={`${path}?ansicht=downloads`} aria-current={view === 'downloads' ? 'page' : undefined}>Meine Downloads</Link>
        <Link href={participationPath} className={memberNavigationItem}>Meine Teilnahmebestätigungen</Link>
        <Link href={courseRatingsPath}>Meine Bewertungen</Link>
        <Link href={developmentPlanPath}>Lernziele und Aufgaben</Link>
        <Link href={`${growthPath}#tagebuch`}>Entwicklungstagebuch</Link>
        <Link href={`${path}/antworten`} className={memberNavigationItem}>Meine Arbeitsbuchantworten</Link>
        <Link href={`${path}/notizen`} className={memberNavigationItem}>Meine Notizen</Link>
      </MemberNavigation>
      <FavoriteNotice status={favorit} />
      {favoriteIds === null && <p role="alert">Deine Favoriten konnten gerade nicht geladen werden.</p>}

      {learning === null ? <p role="alert">Die Lerninhalte konnten nicht geladen werden.</p> : view === 'favorites' ? (
        <section aria-labelledby="learning-favorites">
          <h2 id="learning-favorites">Meine Favoriten</h2>
          {favoriteIds !== null && (savedItems.length ? renderCards(savedItems, 'favorites') : <p>Hier erscheinen deine verfügbaren Favoriten.</p>)}
        </section>
      ) : view === 'recent' ? (
        <section aria-labelledby="learning-recent">
          <h2 id="learning-recent">Zuletzt geöffnet</h2>
          {!learning.readingAvailable ? <p role="alert">Zuletzt geöffnete Lektionen konnten gerade nicht geladen werden.</p>
            : recent.length ? renderCards(recent, 'recent') : <p>Hier erscheinen Kurse und Arbeitsbücher, in denen du eine Lektion geöffnet hast.</p>}
        </section>
      ) : view === 'in-progress' ? (
        <section aria-labelledby="learning-in-progress">
          <h2 id="learning-in-progress">Begonnene Kurse und Arbeitsbücher</h2>
          {unfinished.length ? renderCards(unfinished, 'in-progress') : <p>Hier erscheinen begonnene Kurse und Arbeitsbücher mit offenen Lektionen.</p>}
        </section>
      ) : view === 'completed' ? (
        <section aria-labelledby="learning-completed">
          <h2 id="learning-completed">Abgeschlossene Kurse und Arbeitsbücher</h2>
          {completed.length ? renderCards(completed, 'completed') : <p>Hier erscheinen Kurse und Arbeitsbücher, sobald du alle Lektionen abgeschlossen hast.</p>}
        </section>
      ) : view === 'downloads' ? <CourseDownloads items={items} search={search} type={readDownloadType(typ)} /> : (
        <>
          {resume?.course?.upcoming && <section className={styles.card} aria-labelledby="learning-resume">
            <h2 id="learning-resume">Weiterlernen</h2>
            <p><strong>{resume.content.title}</strong></p>
            <div className={styles.learningProgress}>
              <progress max={resume.course.total} value={resume.course.completed}
                aria-label={`Lernfortschritt für ${resume.content.title}`} />
              <span>{resume.course.completed} von {resume.course.total} Lektionen abgeschlossen</span>
            </div>
            <p><Link href={memberCourseLessonHref(resume.slug, resume.course.upcoming.id)} prefetch={false}>
              {resume.isWorkbook ? 'Arbeitsbuch fortsetzen' : 'Kurs fortsetzen'} · {resume.course.upcoming.title}
            </Link>{resume.course.upcoming.minutes ? ` · ${resume.course.upcoming.minutes} Min.` : ''}</p>
          </section>}
          {items.length > 0 && <LearningSearch search={search} openOnly={openOnly} />}
          {filteringCatalogue && catalogue.length === 0 && <p>Keine passenden Lerninhalte gefunden.</p>}
          {(courses.length > 0 || !filteringCatalogue) && <section aria-labelledby="learning-courses">
            <h2 id="learning-courses">Kurse</h2>
            {courses.length ? renderCards(courses) : <p>Es sind noch keine Kurse verfügbar.</p>}
          </section>}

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
