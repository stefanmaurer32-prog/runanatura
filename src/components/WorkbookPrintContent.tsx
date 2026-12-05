import CourseBlocks from './CourseBlocks';
import type { CourseChapter } from '../lib/course-curriculum';
import { courseSelfCheckSolutions, courseReflectionExamples } from '../lib/course-curriculum';
import type { MaterialContent } from '../lib/runa-courses';
import { workbookExerciseHash, type WorkbookAnswer } from '../lib/runa-workbook-answers';
import type { WorkbookTableAnswer } from '../lib/workbook-table-answers';
import styles from '../app/mitglieder/members.module.css';

type PrintAnswer = Pick<WorkbookAnswer, 'lesson_id' | 'answer' | 'exercise_hash'>;

export default function WorkbookPrintContent({ workbook, chapters, showIntroduction = true, showSolutions = true, answers = [], tableAnswers = [], audioTitles }: {
  workbook: Pick<MaterialContent, 'title' | 'summary' | 'text'>;
  chapters: CourseChapter[];
  showIntroduction?: boolean;
  showSolutions?: boolean;
  answers?: PrintAnswer[];
  tableAnswers?: WorkbookTableAnswer[];
  audioTitles?: Map<string, string>;
}) {
  const byLesson = new Map(answers.map(answer => [answer.lesson_id, answer]));
  const tablesByLesson = new Map<string, WorkbookTableAnswer[]>();
  for (const table of tableAnswers) {
    const tables = tablesByLesson.get(table.lesson_id) ?? [];
    tables.push(table);
    tablesByLesson.set(table.lesson_id, tables);
  }
  const lessons = chapters.flatMap(chapter => chapter.lessons);
  const solutions = showSolutions ? courseSelfCheckSolutions(lessons) : [];
  const examples = showSolutions ? courseReflectionExamples(lessons) : [];
  return (
    <>
      <img className={styles.workbookLogo} src="/images/logo.png" alt="Runa Natura" />
      <p className={styles.workbookBrand}>RUNA NATURA · Runa Lernwelt</p>
      <h1>{workbook.title}</h1>
      {showIntroduction && <>
        {workbook.summary && <p>{workbook.summary}</p>}
        <p className={styles.materialText}>{workbook.text}</p>
      </>}
      {chapters.map(chapter => (
        <section className={`${styles.workbookChapter} ${chapter.lessons.length ? styles.workbookLessonChapter : ''}`} key={chapter.id}>
          <h2>{chapter.title}</h2>
          {chapter.lessons.map(lesson => {
            const saved = byLesson.get(lesson.id);
            const current = saved?.exercise_hash === workbookExerciseHash(lesson.exercise) ? saved : undefined;
            return <article className={styles.workbookLesson} key={lesson.id}>
              <h3>{lesson.title}</h3>
              {lesson.text && <p className={styles.materialText}>{lesson.text}</p>}
              <CourseBlocks blocks={lesson.blocks} heading="h4" audioTitles={audioTitles} mode="print" printTableAnswers={tablesByLesson.get(lesson.id)} />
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
          <ul>{answers.map(answer => <li className={styles.materialText} key={answer}>{answer}</li>)}</ul>
          {explanation && <p className={styles.materialText}>{explanation}</p>}
        </article>)}
      </section>}
      {examples.length > 0 && <section className={styles.workbookChapter}>
        <h2>Beispielimpulse zur Reflexion</h2>
        {examples.map(({ id, lesson, question, example }) => <article key={id}>
          <p><strong>{lesson}</strong></p>
          <h3 className={styles.materialText}>{question}</h3>
          <p className={styles.materialText}>{example}</p>
        </article>)}
      </section>}
    </>
  );
}
