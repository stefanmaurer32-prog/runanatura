import { courseStudyTime, type CourseChapter } from '../../../lib/course-curriculum';
import type { CourseAudioChoice } from '../../../lib/runa-audio';
import { courseAudioAccessLabels, courseAudioStatusLabels } from './course-audio-labels';
import styles from '../../mitglieder/members.module.css';

export default function CourseDraftReview({ chapters, audioChoices, slug }: {
  chapters: CourseChapter[] | null; audioChoices: CourseAudioChoice[] | null; slug: string;
}) {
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

  const choices = new Map(audioChoices?.map(choice => [choice.id, choice]));
  const audioReferences = new Map<string, typeof lessons>();
  for (const reference of lessons) {
    for (const block of reference.lesson.blocks ?? []) {
      if (block.kind !== 'audio' || !block.audioId) continue;
      const references = audioReferences.get(block.audioId) ?? [];
      if (!references.some(item => item.lesson.id === reference.lesson.id)) references.push(reference);
      audioReferences.set(block.audioId, references);
    }
  }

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
    {audioReferences.size > 0 && <details className={styles.savedPreview}>
      <summary>Meditationen und Zugang prüfen</summary>
      {audioChoices === null ? <p role="alert">Die Audiothek konnte gerade nicht geprüft werden.</p> :
        <><p>Für die Wiedergabe gilt die Freigabe der jeweiligen Meditation in der Audiothek.</p>
        <ul className={styles.materialCards}>
          {[...audioReferences].map(([id, references]) => {
            const choice = choices.get(id);
            return <li key={id} className={styles.card}>
              <strong className={styles.materialText}>{choice?.title ?? 'Meditation nicht in der aktiven Audiothek'}</strong>
              {choice && <p>{courseAudioStatusLabels[choice.status]} · {courseAudioAccessLabels[choice.access]}</p>}
              <ul>{references.map(({ chapter, lesson }) => <li key={lesson.id}>
                <a href={`/admin/kursmaterial/${slug}/lernvorschau?lektion=${encodeURIComponent(lesson.id)}`}>
                  {chapter.title} · {lesson.title}
                </a>
              </li>)}</ul>
            </li>;
          })}
        </ul></>}
    </details>}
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
