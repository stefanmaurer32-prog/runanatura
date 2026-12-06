import { MemberNavigation } from '../../../../../components/navigation/MemberNavigation';
import Link from 'next/link';
import type { LessonNote } from '../../../../../lib/runa-lesson-notes';
import type { WorkbookTableAnswer } from '../../../../../lib/workbook-table-answers';
import CopyLessonLink from '../../../../../components/CopyLessonLink';
import { memberCourseLessonHref } from '../../../../../lib/course-links';
import CourseBlocks from '../../../../../components/CourseBlocks';
import CourseFlashcardReview from '../../../../../components/CourseFlashcardReview';
import { courseStudyTime, isCourseFullyCompleted, nextRevisedCourseLesson, type CourseChapter } from '../../../../../lib/course-curriculum';
import { selectCourseReadingLesson, type CourseReadingPosition } from '../../../../../lib/runa-courses';
import type { WorkbookAnswer, WorkbookAnswerStatuses, WorkbookTableStatuses } from '../../../../../lib/runa-workbook-answers';
import styles from '../../../members.module.css';
import { changeLessonProgress } from './actions';
import WorkbookAnswerForm from './WorkbookAnswerForm';
import RememberOpenedLesson from './RememberOpenedLesson';
import CourseProgressButtons from './CourseProgressButtons';
import CourseContentsNavigation from './CourseContentsNavigation';
import LessonNoteForm from './LessonNoteForm';

export default function LessonCourse({
  slug, version, chapters, completed, revised, current, workbook, answer, readingPosition, audioTitles, memberId, answerStatuses, tableStatuses, tableAnswers, note, noteSaved, showOpenTasks, notice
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
  tableStatuses?: WorkbookTableStatuses | null;
  tableAnswers?: WorkbookTableAnswer[] | null;
  answerStatuses?: WorkbookAnswerStatuses | null;
  note?: LessonNote | null;
  noteSaved: boolean;
  showOpenTasks: boolean;
  notice?: string;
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
  const tableProgress = Object.values(tableStatuses ?? {}).reduce((sum, status) =>
    ({ total: sum.total + status.total, current: sum.current + status.current }), { total: 0, current: 0 });
  const canFilterAnswers = Boolean(answerStatuses && tableStatuses && (exercises.length || tableProgress.total));
  const openTasksByLesson = new Map<string, { href: string; label: string; previous: boolean }[]>();
  if (canFilterAnswers && answerStatuses && tableStatuses) {
    for (const lesson of allLessons) {
      const tasks = [];
      const tables = tableStatuses[lesson.id]?.blocks;
      for (const block of lesson.blocks ?? []) {
        const status = tables?.[block.id];
        if (status === 'missing' || status === 'previous') tasks.push({
          href: memberCourseLessonHref(slug, lesson.id, `tabelle-${block.id}`),
          label: block.text, previous: status === 'previous'
        });
      }
      if (lesson.exercise && answerStatuses[lesson.id] !== 'current') tasks.push({
        href: memberCourseLessonHref(slug, lesson.id, 'praxisuebung'),
        label: 'Praxisübung', previous: answerStatuses[lesson.id] === 'previous'
      });
      if (tasks.length) openTasksByLesson.set(lesson.id, tasks);
    }
  }
  const nextTaskLesson = allLessons.find((lesson, index) => index > selectedIndex && openTasksByLesson.has(lesson.id))
    ?? allLessons.find((lesson, index) => index < selectedIndex && openTasksByLesson.has(lesson.id));
  const nextTask = nextTaskLesson ? openTasksByLesson.get(nextTaskLesson.id)?.[0] : undefined;
  const openTaskCount = Array.from(openTasksByLesson.values()).reduce((total, tasks) => total + tasks.length, 0);
  const completedCount = allLessons.filter(lesson => completedIds.has(lesson.id)).length;
  const { lastOpened, next: upcoming } = selectCourseReadingLesson(allLessons, completedIds, readingPosition);
  const hasStarted = Boolean(completedCount || readingPosition || revisedLessons.length);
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
        {tableProgress.total > 0 && <p>{tableProgress.current} von {tableProgress.total} Tabellen mit gespeicherter Eingabe</p>}
        {tableStatuses === null && <p role="status">Der Stand deiner Tabelleneingaben konnte gerade nicht geladen werden.</p>}
        {answerStatuses === null && <p role="status">Der Stand deiner Arbeitsbuchantworten konnte gerade nicht geladen werden.</p>}
        <CourseContentsNavigation slug={slug} workbook={workbook} currentLesson={selected?.id}
          canFilterAnswers={canFilterAnswers}
          chapters={chapters.map(chapter => ({
            id: chapter.id, title: chapter.title,
            lessons: chapter.lessons.map(lesson => ({
              id: lesson.id, title: lesson.title, completed: completedIds.has(lesson.id),
              revised: revisedIds.has(lesson.id), answer: answerStatuses?.[lesson.id],
              needsAnswer: openTasksByLesson.has(lesson.id), tables: tableStatuses?.[lesson.id] && {
                total: tableStatuses[lesson.id].total, current: tableStatuses[lesson.id].current,
                previous: tableStatuses[lesson.id].previous
              }
            }))
          }))} />
      </section>

      <article className={styles.card}>
        {selected ? (
          <>
            <RememberOpenedLesson slug={slug} lessonId={selected.id} version={version} />
            <p className={styles.meditationMeta}>{selectedChapter?.title}{selected.minutes ? ` · ${selected.minutes} Min.` : ''}</p>
            <h2 id="lektionsinhalt">{selected.title}</h2>
            {notice && <p className={styles.notice} role="status">{notice}</p>}
            {isRevised && <p className={styles.notice}>Diese Lektion wurde seit deinem letzten Abschluss überarbeitet. Du kannst die neue Fassung erneut abschliessen.</p>}
            {selected.text && <p className={styles.materialText}>{selected.text}</p>}
            <CourseBlocks key={`${selected.id}-${version}`} blocks={selected.blocks} audioTitles={audioTitles}
              audioLesson={{ slug, id: selected.id }}
              checklistScope={`${memberId}:${slug}:${version}:${selected.id}`}
              goalHref="#course-learning-goals"
              tableStorage={tableAnswers ? { memberId, slug, lessonId: selected.id, version, saved: tableAnswers } : undefined} />
            {tableAnswers === null && <p role="status">Gespeicherte Tabellen konnten gerade nicht geladen werden.</p>}
            {selected.exercise && (
              <section className={styles.notice} id="praxisuebung">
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
              <form data-unsaved-guard="navigation" action={changeLessonProgress.bind(null, slug, selected.id, version, !isComplete)}>
                <CourseProgressButtons completed={isComplete}
                  continueTo={isComplete ? undefined : isRevised ? 'ueberarbeitet' : nextOpen?.id ?? 'uebersicht'}
                  continueLabel={isRevised ? (nextRevised ? 'Abschliessen und nächste überarbeitete Lektion öffnen'
                    : 'Abschliessen und zur Übersicht') : undefined}
                  label={isComplete ? 'Lektion wieder öffnen' : isRevised ? 'Lektion erneut abschliessen' : 'Lektion abschliessen'} />
              </form>
              <MemberNavigation aria-label="Lektion und Arbeitsblatt">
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
                {nextTask && nextTaskLesson && <Link href={nextTask.href} prefetch={false}>
                  {allLessons.indexOf(nextTaskLesson) < selectedIndex ? 'Frühere offene Arbeitsbuchaufgabe' : 'Nächste offene Arbeitsbuchaufgabe'}
                </Link>}
                {openTaskCount > 0 && <Link href={`${base}?aufgaben=offen#offene-arbeitsbuchaufgaben`} prefetch={false}>Offene Arbeitsbuchaufgaben</Link>}
                <Link href={base}>{overview}</Link>
              </MemberNavigation>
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
            {openTaskCount > 0 && <details id="offene-arbeitsbuchaufgaben" className={styles.savedPreview} open={showOpenTasks || undefined}>
              <summary>Offene Arbeitsbuchaufgaben ({openTaskCount})</summary>
              <ul className={styles.materialCards}>
                {chapters.flatMap(chapter => chapter.lessons.flatMap(lesson => {
                  const tasks = openTasksByLesson.get(lesson.id);
                  return tasks ? [<li key={lesson.id}>
                    <h3>{chapter.title} · {lesson.title}</h3>
                    <ul>{tasks.map(task => <li key={task.href}>
                      <Link href={task.href} prefetch={false}>{task.label}</Link>
                      {task.previous && ' · Frühere Eingabe vorhanden'}
                    </li>)}</ul>
                  </li>] : [];
                }))}
              </ul>
            </details>}
            {reviewCards.length > 0 && <CourseFlashcardReview key={`${slug}-${version}`} cards={reviewCards} />}
            <MemberNavigation aria-label="Weitere Lerninhalte">
              {nextTask && <Link href={nextTask.href}>Nächste offene Arbeitsbuchaufgabe</Link>}
              {fullyCompleted && <Link href={`${base}/abschluss`}>Persönliche Abschlussübersicht öffnen</Link>}
              <Link href={`${base}/download`}>{workbook ? 'Arbeitsbuch als Text herunterladen' : 'Kurstexte und Übungen herunterladen'}</Link>
            </MemberNavigation>
          </>
        )}
      </article>
    </div>
  );
}
