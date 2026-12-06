import { memberNavigationItem } from '../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { getCourseCatalogue, getCourseFavorites, getOwnCourseAccessWindow, getUpcomingCourseStart, getCourseReadingPositions, getVisibleMaterial, isMaterialSlug, selectCourseReadingLesson } from '../../../../../lib/runa-courses';
import { learningOfferLogin } from '../../../../../lib/public-learning-offers';
import { getRunaMember } from '../../../../../lib/runa-member';
import { courseAccessWindowStatus, courseAccessWindowText } from '../../../../../lib/course-access-window';
import { formatCalendarDay } from '../../../../../lib/zurich-calendar';
import { courseAudioReferences } from '../../../../../lib/course-media-references';
import { memberCourseLessonHref } from '../../../../../lib/course-links';
import { courseAudioIds, isLessonId } from '../../../../../lib/course-curriculum';
import { getLessonNote } from '../../../../../lib/runa-lesson-notes';
import { getCourseAudioTitles } from '../../../../../lib/runa-audio';
import { getWorkbookAnswerStatuses, getWorkbookAnswer, getWorkbookTableAnswers, getWorkbookTableStatuses, workbookExerciseHash } from '../../../../../lib/runa-workbook-answers';
import { workbookArchiveHref } from '../../../../../lib/workbook-archive-paths';
import styles from '../../../members.module.css';
import { changeMaterialProgress } from './actions';
import CourseMeditations from './CourseMeditations';
import LessonCourse from './LessonCourse';
import CourseProgressButtons from './CourseProgressButtons';
import CourseOffer from '../CourseOffer';
import CourseFavorite, { FavoriteNotice } from '../CourseFavorite';
import CourseGoals from '../CourseGoals';
import CourseOfferDetails from '../../../../../components/CourseOfferDetails';
import CourseLessonSample from '../../../../../components/CourseLessonSample';
import CoursePresentation from '../../../../../components/CoursePresentation';
import { readCourseDetails } from '../../../../../lib/course-details';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Lernwelt | RUNA NATURA',
  robots: { index: false, follow: false }
};

const notices = new Map([
  ['erledigt', 'Der Lernfortschritt wurde gespeichert.'],
  ['offen', 'Das Material wurde wieder als offen markiert.'],
  ['konflikt', 'Das Material wurde geändert. Prüfe die aktuelle Fassung.'],
  ['fehler', 'Der Lernfortschritt konnte nicht gespeichert werden.'],
  ['lektion-fehlt', 'Diese Lektion ist in der aktuellen Kursfassung nicht verfügbar.'],
  ['antwort-gespeichert', 'Deine private Antwort wurde gespeichert.'],
  ['antwort-geloescht', 'Deine private Antwort wurde gelöscht.'],
  ['antwort-konflikt', 'Deine Antwort hat sich inzwischen geändert. Prüfe die aktuelle Fassung.'],
  ['antwort-fehler', 'Deine Antwort konnte gerade nicht gelöscht werden.'],
  ['lernziel-eingaben', 'Prüfe den Namen, den nächsten Schritt und das Zieldatum.'],
  ['lernziel-fehler', 'Dein Lernziel konnte nicht gespeichert werden.'],
  ['lernziel-formular', 'Dieses Formular wurde bereits verwendet. Erfasse das Lernziel erneut.']
]);

export default async function MemberCourseMaterialPage({
  params,
  searchParams
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ meldung?: string | string[]; lektion?: string | string[]; favorit?: string | string[]; aufgaben?: string | string[] }>;
}) {
  const [{ slug }, { meldung, lektion, favorit, aufgaben }] = await Promise.all([params, searchParams]);
  if (!isMaterialSlug(slug)) notFound();

  const member = await getRunaMember();
  if (!member) redirect(learningOfferLogin(slug, isLessonId(lektion) ? lektion : undefined));
  const [material, favoriteIds, readingPositions, accessWindow] = await Promise.all([
    getVisibleMaterial(member, slug, { includeRevisedLessons: true }),
    !lektion ? getCourseFavorites(member, slug).catch(() => null) : null,
    !lektion ? getCourseReadingPositions(member, slug).catch(() => null) : null,
    !lektion ? getOwnCourseAccessWindow(member, slug).catch(() => null) : null
  ]);
  function renderFavorite(title: string) {
    return favoriteIds && <CourseFavorite slug={slug} title={title} active={favoriteIds.has(slug)} returnTo="detail" />;
  }
  const windowNotice = accessWindow && <p className={styles.notice}>
    Befristete Einzelfreischaltung · {courseAccessWindowStatus(accessWindow)} · {courseAccessWindowText(accessWindow)}
  </p>;
  if (!material) {
    const [[offer], courseStart] = await Promise.all([
      getCourseCatalogue(member, slug),
      getUpcomingCourseStart(member, slug).catch(() => null)
    ]);
    if (!offer) notFound();
    const details = readCourseDetails(offer.details) ?? {};
    return (
      <section className={styles.members}>
        <a href="/mitglieder/kursmaterial" className={memberNavigationItem}>Zur Lernwelt</a>
        <h1>{offer.title}</h1>
        <FavoriteNotice status={favorit} />
        {renderFavorite(offer.title)}
        {offer.is_workbook && <p>Digitales Arbeitsbuch</p>}
        {offer.summary && <p>{offer.summary}</p>}
        <CoursePresentation details={details} />
        <CourseOfferDetails details={details} />
        <CourseLessonSample details={details} />
        {windowNotice}
        <section className={styles.profile}>
          <h2>{courseStart ? 'Gemeinsamer Starttermin' : 'Freischaltung erforderlich'}</h2>
          {courseStart && <p>Der Lerninhalt öffnet am {formatCalendarDay(courseStart.starts_on)}.</p>}
          {courseStart?.has_access ? <p>Dein Zugang ist für den Start vorgemerkt.</p>
            : <CourseOffer slug={slug} price={offer.price_rappen} packageOnly={offer.package_only} packageNames={offer.package_names} />}
        </section>
      </section>
    );
  }

  const message = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  const action = changeMaterialProgress.bind(null, slug, material.version, !material.completed);
  const lessons = material.content.chapters?.flatMap(chapter => chapter.lessons);
  const lesson = lessons?.find(item => item.id === lektion);
  if (lektion !== undefined && !lesson) redirect(`/mitglieder/kursmaterial/${slug}?meldung=lektion-fehlt`);
  const recoveryLesson = meldung === 'lektion-fehlt' && !lesson && lessons
    ? selectCourseReadingLesson(lessons, new Set(material.completedLessons), readingPositions?.get(slug)).next
    : undefined;
  const meditationReferences = !lesson && material.content.chapters
    ? courseAudioReferences(material.content.chapters) : [];
  const meditationIds = lesson ? courseAudioIds([lesson]) : meditationReferences.map(reference => reference.audioId);
  const hasLessonGoal = Boolean(lesson?.blocks?.some(block => block.kind === 'goal'));
  const goalMessage = hasLessonGoal && typeof meldung === 'string' && meldung.startsWith('lernziel-') ? message : undefined;
  const workbookSlug = material.content.details.linkedWorkbook;
  const workbookLessons = material.content.workbook ? material.content.chapters?.flatMap(chapter => chapter.lessons) : undefined;
  const [answer, [workbook], audioTitles, answerStatuses, tableStatuses, tableAnswers, note] = await Promise.all([
    material.content.workbook && lesson?.exercise ? getWorkbookAnswer(member, slug, lesson.id)
      .then(saved => ({ exerciseHash: workbookExerciseHash(lesson.exercise), saved }))
      .catch(() => ({ error: true as const })) : null,
    !lektion && material.content.chapters && !material.content.workbook && workbookSlug && workbookSlug !== slug
      ? getCourseCatalogue(member, workbookSlug).catch(() => []) : [],
    meditationIds.length ? getCourseAudioTitles(member, meditationIds).catch(() => undefined) : undefined,
    workbookLessons
      ? getWorkbookAnswerStatuses(member, slug, workbookLessons).catch(() => null)
      : undefined,
    workbookLessons
      ? getWorkbookTableStatuses(member, slug, workbookLessons).catch(() => null)
      : undefined,
    material.content.workbook && lesson?.blocks?.some(block => block.table?.fillable)
      ? getWorkbookTableAnswers(member, slug, [lesson]).catch(() => null) : undefined,
    lesson ? getLessonNote(member, slug, lesson.id).catch(() => undefined) : undefined
  ]);

  return (
    <section className={styles.members}>
      <a href="/mitglieder/kursmaterial" className={memberNavigationItem}>Zur Lernwelt</a>
      <h1>{material.content.title}</h1>
      <FavoriteNotice status={favorit} />
      {renderFavorite(material.content.title)}
      {material.content.summary && <p>{material.content.summary}</p>}
      {!lektion && <>
        <CoursePresentation details={material.content.details} />
        <CourseOfferDetails details={material.content.details} />
        {windowNotice}
        {Boolean(audioTitles?.size) && <p><a href="#kursmeditationen">Meditationen zum Lerninhalt</a></p>}
      </>}
      {workbook?.is_workbook && <section className={styles.card} aria-labelledby="linked-workbook">
        <h2 id="linked-workbook">Begleitendes Arbeitsbuch</h2>
        <p>{workbook.title}</p>
        {workbook.summary && <p>{workbook.summary}</p>}
        <Link href={`/mitglieder/kursmaterial/${workbook.slug}`}>
          {workbook.can_open ? 'Arbeitsbuch öffnen' : 'Zugang zum Arbeitsbuch ansehen'}
        </Link>
      </section>}
      {material.content.workbook && <div className={styles.materialActions}>
        <Link href={`/mitglieder/kursmaterial/${slug}/druckansicht`} className={memberNavigationItem}>Druckansicht öffnen</Link>
        <Link href={`/mitglieder/kursmaterial/${slug}/druckansicht?antworten=eigene`} prefetch={false}>Mit eigenen Antworten drucken</Link>
        <Link href={workbookArchiveHref('answers', slug)} className={memberNavigationItem}>Meine Antworten zu diesem Arbeitsbuch</Link>
        {!lektion && <a href={workbookArchiveHref('backup', slug)}>
          Antworten und Tabellen dieses Arbeitsbuchs herunterladen
        </a>}
      </div>}

      {message && !goalMessage && !lesson && <div className={styles.notice}>
        <p role="status">{message}</p>
        {recoveryLesson && <Link href={memberCourseLessonHref(slug, recoveryLesson.id)} prefetch={false}>
          Weiterlernen · {recoveryLesson.title}
        </Link>}
      </div>}

      {material.content.chapters ? (
        <>
          {!lektion && <p className={styles.materialText}>{material.content.text}</p>}
          <LessonCourse memberId={member.user.id} slug={slug} version={material.version} chapters={material.content.chapters} completed={material.completedLessons} revised={material.revisedLessons}
            current={lektion} workbook={material.content.workbook} answer={answer} readingPosition={readingPositions?.get(slug)}
            audioTitles={audioTitles} answerStatuses={answerStatuses} tableStatuses={tableStatuses} tableAnswers={tableAnswers} note={note} noteSaved={meldung === 'notiz-gespeichert'} showOpenTasks={aufgaben === 'offen'}
            notice={goalMessage ? undefined : lesson && meldung === 'offen' ? 'Die Lektion wurde wieder geöffnet.' : message} />
        </>
      ) : (
        <>
          <article className={styles.card}>
            <p className={styles.materialText}>{material.content.text}</p>
          </article>

          <div className={styles.materialActions}>
            <form action={action}>
              <CourseProgressButtons completed={material.completed}
                label={material.completed ? 'Wieder als offen markieren' : 'Als erledigt markieren'} />
            </form>
            <a href={`/mitglieder/kursmaterial/${slug}/download`}>Text herunterladen</a>
            <a href="/mitglieder/community" className={memberNavigationItem}>Im Forum austauschen</a>
          </div>
        </>
      )}
      {meditationReferences.length > 0 && (audioTitles
        ? <CourseMeditations slug={slug} references={meditationReferences} titles={audioTitles} />
        : <p role="status">Die Meditationen zum Lerninhalt konnten gerade nicht geladen werden.</p>)}
      {(!lektion || hasLessonGoal) && <CourseGoals slug={slug} lessonId={lesson?.id} message={goalMessage} />}
    </section>
  );
}
