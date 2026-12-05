import { courseCurriculumByteLimit, courseCurriculumBytes, type CourseChapter } from '../../../lib/course-curriculum';
import styles from '../../mitglieder/members.module.css';
import { courseEditorAnchor } from './course-editor-anchors';

const numberFormat = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 1 });
const kilobytes = (bytes: number) => `${numberFormat.format(bytes / 1000)} kB`;

export default function CourseDraftStorage({ id, chapters, bytes }: {
  id: string;
  chapters: CourseChapter[];
  bytes: number;
}) {
  const overLimit = bytes > courseCurriculumByteLimit;
  const largest = chapters.flatMap((chapter, chapterIndex) => chapter.lessons.map((lesson, lessonIndex) => ({
    id: lesson.id,
    chapter: chapter.title.trim() || `Kapitel ${chapterIndex + 1}`,
    label: lesson.title.trim() || `Lektion ${lessonIndex + 1}`,
    bytes: courseCurriculumBytes(JSON.stringify(lesson))
  }))).sort((a, b) => b.bytes - a.bytes).slice(0, 3);

  return <section id={id} className={styles.notice} tabIndex={-1} aria-label="Speichergrenze des Kursentwurfs">
    <h3>Speichergrenze des Kursentwurfs</h3>
    <progress aria-label="Belegter Speicher für Kapitel und Lektionen"
      value={Math.min(bytes, courseCurriculumByteLimit)} max={courseCurriculumByteLimit} />
    <p>{kilobytes(bytes)} von {kilobytes(courseCurriculumByteLimit)} verwendet</p>
    {overLimit ? <p role="alert">
      Kapitel und Lektionen überschreiten die Speichergrenze. Kürze Inhalte um mindestens {numberFormat.format(bytes - courseCurriculumByteLimit)} Bytes, damit du den Entwurf speichern kannst.
    </p> : <p>Die Kapitel und Lektionen liegen nahe an der Speichergrenze.</p>}
    {largest.length > 0 && <>
      <h4>Umfangreichste Lektionen</h4>
      <ul>{largest.map(lesson => <li key={lesson.id}>
        <a href={`#${courseEditorAnchor('lesson', lesson.id)}`}>{lesson.chapter} · {lesson.label}</a> · {kilobytes(lesson.bytes)}
      </li>)}</ul>
    </>}
  </section>;
}
