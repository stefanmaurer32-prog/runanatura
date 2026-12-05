import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CourseBlocks from '../../../../../../components/CourseBlocks';
import { getVisibleWorkbook, isMaterialSlug } from '../../../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../../../lib/runa-member';
import { courseAudioIds, courseQuizSolutions } from '../../../../../../lib/course-curriculum';
import { getCourseAudioTitles } from '../../../../../../lib/runa-audio';
import { getWorkbookPrintAnswers, workbookExerciseHash } from '../../../../../../lib/runa-workbook-answers';
import styles from '../../../../members.module.css';
import PrintWorkbook from './PrintWorkbook';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Arbeitsbuch drucken | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function WorkbookPrintPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ antworten?: string | string[] }>;
}) {
  const [{ slug }, { antworten }] = await Promise.all([params, searchParams]);
  if (!isMaterialSlug(slug)) notFound();
  const member = await requireRunaMember();
  const workbook = await getVisibleWorkbook(member, slug);
  if (!workbook) notFound();
  const includeAnswers = antworten === 'eigene';
  const lessons = workbook.chapters.flatMap(chapter => chapter.lessons);
  const solutions = courseQuizSolutions(lessons);
  const [answers, audioTitles] = await Promise.all([
    includeAnswers ? getWorkbookPrintAnswers(member, slug, lessons.filter(lesson => lesson.exercise).map(lesson => lesson.id)).catch(() => null) : [],
    getCourseAudioTitles(member, courseAudioIds(lessons)).catch(() => undefined)
  ]);
  const byLesson = new Map((answers ?? []).map(answer => [answer.lesson_id, answer]));
  const printPath = `/mitglieder/kursmaterial/${slug}/druckansicht`;

  return (
    <section className={`${styles.members} ${styles.workbookPrint}`}>
      <div className={`${styles.materialActions} ${styles.workbookControls}`}>
        <Link href={`/mitglieder/kursmaterial/${slug}`}>Zurück zum Arbeitsbuch</Link>
        <Link href={includeAnswers ? printPath : `${printPath}?antworten=eigene`} prefetch={false}>
          {includeAnswers ? 'Leere Druckansicht öffnen' : 'Meine Antworten einfügen'}
        </Link>
        {answers !== null && <PrintWorkbook />}
      </div>
      {answers === null && <p role="alert">Deine Antworten konnten gerade nicht geladen werden.</p>}
      <img className={styles.workbookLogo} src="/images/logo.png" alt="Runa Natura" />
      <p className={styles.workbookBrand}>RUNA NATURA · Runa Lernwelt</p>
      <h1>{workbook.title}</h1>
      {workbook.summary && <p>{workbook.summary}</p>}
      <p className={styles.materialText}>{workbook.text}</p>
      {workbook.chapters.map(chapter => (
        <section className={styles.workbookChapter} key={chapter.id}>
          <h2>{chapter.title}</h2>
          {chapter.lessons.map(lesson => {
            const saved = byLesson.get(lesson.id);
            const current = saved?.exercise_hash === workbookExerciseHash(lesson.exercise) ? saved : undefined;
            return <article key={lesson.id}>
              <h3>{lesson.title}</h3>
              {lesson.text && <p className={styles.materialText}>{lesson.text}</p>}
              <CourseBlocks blocks={lesson.blocks} heading="h4" audioTitles={audioTitles} mode="print" />
              {lesson.exercise && (
                <section className={styles.workbookExercise}>
                  <h4>Praxisübung</h4>
                  <p className={styles.materialText}>{lesson.exercise}</p>
                  {current ? <div className={styles.workbookAnswer}>
                    <p><strong>Deine Antwort</strong></p>
                    <p className={styles.materialText}>{current.answer}</p>
                  </div> : <>
                    {saved && <p>Für eine frühere Übungsfassung ist eine Antwort gespeichert. Du findest sie unter «Meine Arbeitsbuchantworten».</p>}
                    <p>Platz für deine Antworten</p>
                    <div className={styles.workbookLines} aria-hidden="true"><i /><i /><i /><i /></div>
                  </>}
                </section>
              )}
            </article>;
          })}
        </section>
      ))}
      {solutions.length > 0 && <section className={styles.workbookChapter}>
        <h2>Lösungen zur Selbstkontrolle</h2>
        {solutions.map(({ id, lesson, question, answers, explanation }) => <article key={id}>
          <p><strong>{lesson}</strong></p>
          <h3 className={styles.materialText}>{question}</h3>
          <ul>{answers.map(answer => <li key={answer}>{answer}</li>)}</ul>
          {explanation && <p className={styles.materialText}>{explanation}</p>}
        </article>)}
      </section>}
    </section>
  );
}
