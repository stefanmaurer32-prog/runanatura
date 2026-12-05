import { courseStudyTime, type CourseChapter } from '../../../lib/course-curriculum';
import styles from '../../mitglieder/members.module.css';

export default function CourseDraftReview({ chapters }: { chapters: CourseChapter[] | null }) {
  if (!chapters?.length) return null;
  const lessons = chapters.flatMap(chapter => chapter.lessons.map(lesson => ({ chapter, lesson })));
  const blocks = lessons.flatMap(({ lesson }) => lesson.blocks ?? []);
  const practiceCount = lessons.filter(({ lesson }) => lesson.exercise.trim()).length;
  const quizCount = blocks.filter(block => block.kind === 'quiz').length;
  const flashcardCount = blocks.filter(block => block.kind === 'flashcard').length;
  const studyTime = courseStudyTime(lessons.map(({ lesson }) => lesson));
  const unestimated = lessons.filter(({ lesson }) => lesson.minutes === null);
  const videosWithoutTranscript = lessons.flatMap(({ chapter, lesson }) => (lesson.blocks ?? [])
    .filter(block => block.kind === 'video' && !block.transcript)
    .map(block => ({ id: block.id, title: block.text, chapter: chapter.title, lesson: lesson.title })));

  return <details className={styles.savedPreview}>
    <summary>Inhalte im gespeicherten Entwurf prüfen</summary>
    <dl className={styles.completionDetails}>
      <div><dt>Kapitel</dt><dd>{chapters.length}</dd></div>
      <div><dt>Lektionen</dt><dd>{lessons.length}</dd></div>
      <div><dt>Praxisübungen</dt><dd>{practiceCount}</dd></div>
      <div><dt>Selbstkontrollfragen</dt><dd>{quizCount}</dd></div>
      <div><dt>Lernkarten</dt><dd>{flashcardCount}</dd></div>
      {studyTime && <div><dt>Lernzeit</dt><dd>{studyTime}</dd></div>}
    </dl>
    {unestimated.length > 0 && <details className={styles.savedPreview}>
      <summary>Lektionen ohne Zeitangabe · {unestimated.length}</summary>
      <ul>{unestimated.map(({ chapter, lesson }) => <li key={lesson.id}>{chapter.title} · {lesson.title}</li>)}</ul>
    </details>}
    {videosWithoutTranscript.length > 0 && <details className={styles.savedPreview}>
      <summary>Videos ohne Transkript · {videosWithoutTranscript.length}</summary>
      <ul>{videosWithoutTranscript.map(video => <li key={video.id}>{video.chapter} · {video.lesson} · {video.title}</li>)}</ul>
    </details>}
  </details>;
}
