import CourseBlocks from '../../../components/CourseBlocks';
import CoursePresentation from '../../../components/CoursePresentation';
import type { MaterialContent } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';

export default function MaterialPreview({ content }: { content: MaterialContent }) {
  return (
    <>
      <h3>{content.title}</h3>
      {content.summary && <p>{content.summary}</p>}
      <CoursePresentation details={content.details} />
      <p className={styles.materialText}>{content.text}</p>
      {content.chapters?.map(chapter => (
        <section className={styles.courseOutlineEditor} key={chapter.id}>
          <h4>{chapter.title}</h4>
          {chapter.lessons.map(lesson => (
            <details className={styles.savedPreview} key={lesson.id}>
              <summary>{lesson.title}{lesson.minutes ? ` · ${lesson.minutes} Min.` : ''}</summary>
              {lesson.text && <p className={styles.materialText}>{lesson.text}</p>}
              <CourseBlocks blocks={lesson.blocks} heading="h5" />
              {lesson.exercise && <p className={styles.materialText}>Praxisübung<br />{lesson.exercise}</p>}
            </details>
          ))}
        </section>
      ))}
    </>
  );
}
