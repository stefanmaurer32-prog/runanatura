import Link from 'next/link';
import type { LessonNote } from '../../../../../lib/runa-lesson-notes';
import type { WorkbookTableAnswer } from '../../../../../lib/workbook-table-answers';
import CopyLessonLink from '../../../../../components/CopyLessonLink';
import { memberCourseLessonHref } from '../../../../../lib/course-links';
import CourseBlocks from '../../../../../components/CourseBlocks';
import CourseFlashcardReview from '../../../../../components/CourseFlashcardReview';
import { courseStudyTime, isCourseFullyCompleted, nextRevisedCourseLesson, type CourseChapter } from '../../../../../lib/course-curriculum';
import { selectCourseReadingLesson, type CourseReadingPosition } from '../../../../../lib/runa-courses';
import type { WorkbookAnswer, WorkbookAnswerStatuses } from '../../../../../lib/runa-workbook-answers';
import styles from '../../../members.module.css';
import { changeLessonProgress } from './actions';
import WorkbookAnswerForm from './WorkbookAnswerForm';
import RememberOpenedLesson from './RememberOpenedLesson';
import CourseProgressButtons from './CourseProgressButtons';
import LessonNoteForm from './LessonNoteForm';

export default function LessonCourse({
  slug, version, chapters, completed, revised, current, workbook, answer, readingPosition, audioTitles, memberId, answerStatuses, tableAnswers, note, noteSaved
}: {
  slug: string;
  version: number;
  chapters: CourseChapter[];
  completed: string[];
  revised: string[];
  current: string | string[] | undefined;
  workbook: boolean;
  answer: { exerciseHash: string; saved: WorkbookAnswer | null } | { error: true } | null;
  readingPosition?: CourseReadingPosition;
  audioTitles?: Map<string, string>;
  memberId: string;
  tableAnswers?: WorkbookTableAnswer[] | null;
  answerStatuses?: WorkbookAnswerStatuses | null;
  note?: LessonNote | null;
  noteSaved: boolean;
}) {
  const base = `/mitglieder/kursmaterial/${slug}`;
  const lessonHref = (id: string) => `${base}?lektion=${id}`;
  const allLessons = chapters.flatMap(chapter => chapter.lessons);
  const selectedIndex = allLessons.findIndex(lesson => lesson.id === current);
  const selected = allLessons[selectedIndex];
  const reviewCards = selected ? [] : allLessons.flatMap(lesson => (lesson.blocks ?? []).flatMap(block =>
    block.kind === 'flashcard' && block.back
      ? [{ front: block.text, back: block.back, lessonTitle: lesson.title, lessonHref: lessonHref(lesson.id) }]
      : []
  ));
  const completedIds = new Set(completed);
  const revisedIds = new Set(revised);
  const revisedLessons = allLessons.filter(lesson => revisedIds.has(lesson.id) && !completedIds.has(lesson.id));
  const studyTime = courseStudyTime(allLessons);
  const remainingStudyTime = courseStudyTime(allLessons, completedIds);
  const exercises = workbook ? allLessons.filter(lesson => lesson.exercise) : [];
  const answeredCount = exercises.filter(lesson => answerStatuses?.[lesson.id] === 'current').length;
  const nextExercise = answerStatuses ? exercises.find(lesson => answerStatuses[lesson.id] !== 'current') : undefined;
  const completedCount = allLessons.filter(lesson => completedIds.has(lesson.id)).length;
  const { lastOpened, next: upcoming } = selectCourseReadingLesson(allLessons, completedIds, readingPosition);
  const hasStarted = Boolean(completedCount || lastOpened || revisedLessons.length);
  const selectedChapter = chapters.find(chapter => chapter.lessons.some(lesson => lesson.id === current));
  const previous = selectedIndex > 0 ? allLessons[selectedIndex - 1] : null;
  const next = selected ? allLessons[selectedIndex + 1] : null;
  const isComplete = selected ? completedIds.has(selected.id) : false;
  const isRevised = selected ? !isComplete && revisedIds.has(selected.id) : false;
  const nextOpen = selected
    ? allLessons.find((lesson, index) => index > selectedIndex && !completedIds.has(lesson.id))
      ?? allLessons.find(lesson => lesson.id !== selected.id && !completedIds.has(lesson.id))
    : undefined;
  const nextRevised = isRevised && selected ? nextRevisedCourseLesson(revisedLessons, revisedIds, selected.id) : undefined;
  const overview = workbook ? 'Arbeitsbuch-Übersicht' : 'Kursübersicht';
  const fullyCompleted = isCourseFullyCompleted(chapters, completed);

  return (
    <div className={styles.courseLayout}>
      <section className={styles.courseContents} aria-label={workbook ? 'Inhalt des Arbeitsbuchs' : 'Kursinhalt'}>
        <p><strong>{completedCount} von {allLessons.length} Lektionen abgeschlossen</strong></p>
        {allLessons.length > 0 && <progress max={allLessons.length} value={completedCount} aria-label="Lernfortschritt" />}
        {studyTime && <p>
          {studyTime} Lernzeit
          {completedCount > 0 && remainingStudyTime && ` · noch ${remainingStudyTime}`}
        </p>}
        {exercises.length > 0 && answerStatuses && (
          <p>{answeredCount} von {exercises.length} Übungen mit gespeicherter Antwort</p>
        )}
        {answerStatuses === null && <p role="status">Der Stand deiner Arbeitsbuchantworten konnte gerade nicht geladen werden.</p>}
        {completedCount > 0 && completedCount < allLessons.length && (
          <label className={styles.courseOpenFilter}>
            <input type="checkbox" />
            Nur offene Lektionen anzeigen
          </label>
        )}
        {chapters.map(chapter => {
          const done = chapter.lessons.filter(lesson => completedIds.has(lesson.id)).length;
          return (
            <section key={chapter.id}>
              <h2>{chapter.title}</h2>
              {chapter.lessons.length > 0 && <p className={styles.meditationMeta}>
                {done === chapter.lessons.length ? 'Kapitel abgeschlossen' : `${done} von ${chapter.lessons.length} abgeschlossen`}
              </p>}
              {workbook && chapter.lessons.length > 0 && (
                <Link href={`${base}/druckansicht?kapitel=${encodeURIComponent(chapter.id)}`}
                  aria-label={`Kapitel drucken · ${chapter.title}`}>Kapitel drucken</Link>
              )}
              <ol>
                {chapter.lessons.map((lesson, index) => (
                  <li key={lesson.id} value={index + 1}
                    className={completedIds.has(lesson.id) && lesson.id !== current ? styles.courseFinishedLesson : undefined}>
                    <Link href={lessonHref(lesson.id)} aria-current={lesson.id === current ? 'page' : undefined}>{lesson.title}</Link>
                    {completedIds.has(lesson.id) ? <span className={styles.courseComplete}>Erledigt</span>
                      : revisedIds.has(lesson.id) && <span className={styles.courseComplete}>Überarbeitet</span>}
                    {answerStatuses?.[lesson.id] === 'current' && <span className={styles.courseComplete}>Antwort gespeichert</span>}
                    {answerStatuses?.[lesson.id] === 'previous' && <span className={styles.courseComplete}>Antwort zu früherer Fassung</span>}
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </section>

      <article className={styles.card}>
        {selected ? (
          <>
            <RememberOpenedLesson slug={slug} lessonId={selected.id} version={version} />
            <p className={styles.meditationMeta}>{selectedChapter?.title}{selected.minutes ? ` · ${selected.minutes} Min.` : ''}</p>
            <h2 id="lektionsinhalt">{selected.title}</h2>
            {isRevised && <p className={styles.notice}>Diese Lektion wurde seit deinem letzten Abschluss überarbeitet. Du kannst die neue Fassung erneut abschliessen.</p>}
            {selected.text && <p className={styles.materialText}>{selected.text}</p>}
            <CourseBlocks key={`${selected.id}-${version}`} blocks={selected.blocks} audioTitles={audioTitles}
              audioLesson={{ slug, id: selected.id }}
              checklistScope={`${memberId}:${slug}:${version}:${selected.id}`}
              goalHref="#course-learning-goals"
              tableStorage={tableAnswers ? { slug, lessonId: selected.id, version, saved: tableAnswers } : undefined} />
            {tableAnswers === null && <p role="status">Gespeicherte Tabellen konnten gerade nicht geladen werden.</p>}
            {selected.exercise && (
              <section className={styles.notice}>
                <h3>Praxisübung</h3>
                <p className={styles.materialText}>{selected.exercise}</p>
              </section>
            )}
            {answer && ('error' in answer ? (
              <p className={styles.notice} role="alert">Deine private Antwort konnte gerade nicht geladen werden.</p>
            ) : (
              <WorkbookAnswerForm key={`${memberId}-${slug}-${selected.id}-${answer.exerciseHash}-${answer.saved?.revision ?? 'new'}`}
                memberId={memberId} slug={slug} lessonId={selected.id} exerciseHash={answer.exerciseHash} saved={answer.saved} />
            ))}
            {note !== undefined ? <LessonNoteForm key={`${selected.id}-${note?.revision ?? 'new'}`}
              slug={slug} lessonId={selected.id} version={version} note={note} saved={noteSaved && Boolean(note)} />
              : <p role="status">Deine Lektionsnotiz konnte gerade nicht geladen werden.</p>}
            <div className={styles.materialActions}>
              <form action={changeLessonProgress.bind(null, slug, selected.id, version, !isComplete)}>
                <CourseProgressButtons completed={isComplete}
                  continueTo={isComplete ? undefined : isRevised ? 'ueberarbeitet' : nextOpen?.id ?? 'uebersicht'}
                  continueLabel={isRevised ? (nextRevised ? 'Abschliessen und nächste überarbeitete Lektion öffnen'
                    : 'Abschliessen und zur Übersicht') : undefined}
                  label={isComplete ? 'Lektion wieder öffnen' : isRevised ? 'Lektion erneut abschliessen' : 'Lektion abschliessen'} />
              </form>
              {workbook && <>
                <Link href={`${base}/druckansicht?lektion=${encodeURIComponent(selected.id)}`}>Arbeitsblatt drucken</Link>
                <a href={`${base}/download?lektion=${encodeURIComponent(selected.id)}`} download>Arbeitsblatt als Text herunterladen</a>
              </>}
              {previous && <Link href={lessonHref(previous.id)}>
                {isComplete && previous.id === nextOpen?.id ? 'Vorherige offene Lektion' : 'Vorherige Lektion'}
              </Link>}
              {next && <Link href={lessonHref(next.id)}>
                {isComplete && next.id === nextOpen?.id ? 'Nächste offene Lektion' : 'Nächste Lektion'}
              </Link>}
              {isComplete && nextOpen && nextOpen.id !== next?.id && nextOpen.id !== previous?.id && (
                <Link href={lessonHref(nextOpen.id)}>
                  {allLessons.indexOf(nextOpen) < selectedIndex ? 'Frühere offene Lektion' : 'Nächste offene Lektion'}
                </Link>
              )}
              <Link href={base}>{overview}</Link>
              <CopyLessonLink href={memberCourseLessonHref(slug, selected.id)} />
            </div>
          </>
        ) : (
          <>
            <h2>{fullyCompleted
              ? (workbook ? 'Arbeitsbuch abgeschlossen' : 'Kurs abgeschlossen')
              : overview}</h2>
            {revisedLessons.length > 0 && <div className={styles.notice}>
              <p>{revisedLessons.length === 1 ? 'Eine bereits abgeschlossene Lektion wurde überarbeitet.'
                : `${revisedLessons.length} bereits abgeschlossene Lektionen wurden überarbeitet.`}</p>
              <ul aria-label="Überarbeitete Lektionen">
                {revisedLessons.map(lesson => <li key={lesson.id}>
                  <Link href={lessonHref(lesson.id)}>{lesson.title}</Link>
                </li>)}
              </ul>
            </div>}
            {upcoming ? (
              <p><Link href={lessonHref(upcoming.id)}>{workbook
                ? (hasStarted ? 'Arbeitsbuch fortsetzen' : 'Arbeitsbuch beginnen')
                : (hasStarted ? 'Kurs fortsetzen' : 'Kurs starten')} · {upcoming.title}</Link></p>
            ) : allLessons.length > 0 ? <p>Du hast alle Lektionen abgeschlossen.</p> : <p>Für diesen Kurs sind noch keine Lektionen verfügbar.</p>}
            {lastOpened && lastOpened.id !== upcoming?.id &&
              <p>Zuletzt geöffnet · <Link href={lessonHref(lastOpened.id)}>{lastOpened.title}</Link></p>}
            {reviewCards.length > 0 && <CourseFlashcardReview key={`${slug}-${version}`} cards={reviewCards} />}
            <div className={styles.materialActions}>
              {nextExercise && <Link href={lessonHref(nextExercise.id)}>Nächste unbeantwortete Übung</Link>}
              {fullyCompleted && <Link href={`${base}/abschluss`}>Persönliche Abschlussübersicht öffnen</Link>}
              <Link href={`${base}/download`}>{workbook ? 'Arbeitsbuch als Text herunterladen' : 'Kurstexte und Übungen herunterladen'}</Link>
            </div>
          </>
        )}
      </article>
    </div>
  );
}
