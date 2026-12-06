import { courseStudyTime, type CourseChapter } from '../../../lib/course-curriculum';
import { courseAudioReferences } from '../../../lib/course-media-references';
import type { CourseAudioChoice } from '../../../lib/runa-audio';
import { courseAudioAccessLabels, courseAudioStatusLabels } from './course-audio-labels';
import { courseEditorAnchor } from './course-editor-anchors';
import styles from '../../mitglieder/members.module.css';

export default function CourseDraftReview({ chapters, audioChoices, slug, workbook }: {
  chapters: CourseChapter[] | null; audioChoices: CourseAudioChoice[] | null; slug: string; workbook: boolean;
}) {
  if (!chapters?.length) return null;
  const lessons = chapters.flatMap(chapter => chapter.lessons.map(lesson => ({ chapter, lesson })));
  const blocks = lessons.flatMap(({ lesson }) => lesson.blocks ?? []);
  const practiceCount = lessons.filter(({ lesson }) => lesson.exercise.trim()).length;
  const quizCount = blocks.filter(block => block.kind === 'quiz').length;
  const flashcardCount = blocks.filter(block => block.kind === 'flashcard').length;
  const studyTime = courseStudyTime(lessons.map(({ lesson }) => lesson));
  const emptyChapters = chapters.filter(chapter => chapter.lessons.length === 0);
  const unestimated = lessons.filter(({ lesson }) => lesson.minutes === null);
  const workbookWithoutExercise = workbook ? lessons.filter(({ lesson }) => !lesson.exercise.trim()) : [];
  const videosWithoutTranscript = lessons.flatMap(({ chapter, lesson }) => (lesson.blocks ?? [])
    .filter(block => block.kind === 'video' && !block.transcript)
    .map(block => ({ id: block.id, title: block.text, chapter: chapter.title, lesson: lesson.title })));

  const choices = new Map(audioChoices?.map(choice => [choice.id, choice]));
  const audioReferences = courseAudioReferences(chapters);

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
    {audioReferences.length > 0 && <details className={styles.savedPreview}>
      <summary>Meditationen und Zugang prüfen</summary>
      {audioChoices === null ? <p role="alert">Die Audiothek konnte gerade nicht geprüft werden.</p> :
        <><p>Für die Wiedergabe gilt die Freigabe der jeweiligen Meditation in der Audiothek.</p>
        <ul className={styles.materialCards}>
          {audioReferences.map(({ audioId, usages }) => {
            const choice = choices.get(audioId);
            const lessons = new Map(usages.map(usage => [usage.lessonId, usage]));
            return <li key={audioId} className={styles.card}>
              <strong className={styles.materialText}>{choice?.title ?? 'Meditation nicht in der aktiven Audiothek'}</strong>
              {choice && <p>{courseAudioStatusLabels[choice.status]} · {courseAudioAccessLabels[choice.access]}</p>}
              <ul>{[...lessons.values()].map(({ chapter, lesson, lessonId, blockId }) => <li key={lessonId}>
                <a href={`/admin/kursmaterial/${slug}/lernvorschau?lektion=${encodeURIComponent(lessonId)}`}>
                  {chapter} · {lesson}
                </a>{' · '}<a href={`#${courseEditorAnchor('block', blockId)}`}>Im Editor öffnen</a>
              </li>)}</ul>
            </li>;
          })}
        </ul></>}
    </details>}
    {emptyChapters.length > 0 && <details className={styles.savedPreview}>
      <summary>Kapitel ohne Lektionen · {emptyChapters.length}</summary>
      <p>Ergänze in jedem Kapitel mindestens eine Lektion, damit du die Fassung veröffentlichen kannst.</p>
      <ul>{emptyChapters.map(chapter => <li key={chapter.id}>
        <a href={`#${courseEditorAnchor('chapter', chapter.id)}`}>{chapter.title}</a>
      </li>)}</ul>
    </details>}
    {unestimated.length > 0 && <details className={styles.savedPreview}>
      <summary>Lektionen ohne Zeitangabe · {unestimated.length}</summary>
      <ul>{unestimated.map(({ chapter, lesson }) => <li key={lesson.id}>
        <a href={`#${courseEditorAnchor('lesson', lesson.id)}`}>{chapter.title} · {lesson.title}</a>
      </li>)}</ul>
    </details>}
    {workbookWithoutExercise.length > 0 && <details className={styles.savedPreview}>
      <summary>Arbeitsbuchlektionen ohne Praxisübung · {workbookWithoutExercise.length}</summary>
      <ul>{workbookWithoutExercise.map(({ chapter, lesson }) => <li key={lesson.id}>
        <a href={`#${courseEditorAnchor('lesson', lesson.id)}`}>{chapter.title} · {lesson.title}</a>
      </li>)}</ul>
    </details>}
    {videosWithoutTranscript.length > 0 && <details className={styles.savedPreview}>
      <summary>Videos ohne Transkript · {videosWithoutTranscript.length}</summary>
      <ul>{videosWithoutTranscript.map(video => <li key={video.id}>
        <a href={`#${courseEditorAnchor('block', video.id)}`}>{video.chapter} · {video.lesson} · {video.title}</a>
      </li>)}</ul>
    </details>}
  </details>;
}
