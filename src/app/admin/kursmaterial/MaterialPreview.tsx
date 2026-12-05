import CourseBlocks from '../../../components/CourseBlocks';
import CourseOfferDetails from '../../../components/CourseOfferDetails';
import CourseLessonSample from '../../../components/CourseLessonSample';
import CoursePresentation from '../../../components/CoursePresentation';
import type { LinkableWorkbook, MaterialContent } from '../../../lib/runa-courses';
import type { CourseAudioChoice } from '../../../lib/runa-audio';
import styles from '../../mitglieder/members.module.css';

export default function MaterialPreview({ content, workbooks, audioChoices, slug }: {
  slug?: string;
  content: MaterialContent; workbooks: LinkableWorkbook[] | null; audioChoices: CourseAudioChoice[] | null;
}) {
  const linkedWorkbook = workbooks?.find(workbook => workbook.slug === content.details.linkedWorkbook);
  const audioTitles = new Map((audioChoices ?? []).map(entry => [entry.id, entry.title]));
  return (
    <>
      <h3>{content.title}</h3>
      {content.summary && <p>{content.summary}</p>}
      <CoursePresentation details={content.details} />
      <CourseOfferDetails details={content.details} heading="h3" />
      <CourseLessonSample details={content.details} heading="h3" />
      {content.details.linkedWorkbook && (linkedWorkbook
        ? <p>Begleitendes Arbeitsbuch <a href={`/admin/kursmaterial/${linkedWorkbook.slug}`}>{linkedWorkbook.title}</a></p>
        : <p>Das verknüpfte Arbeitsbuch konnte nicht geladen werden.</p>)}
      <p className={styles.materialText}>{content.text}</p>
      {content.chapters?.map(chapter => (
        <section className={styles.courseOutlineEditor} key={chapter.id}>
          <h4>{chapter.title}</h4>
          {chapter.lessons.map(lesson => (
            <details className={styles.savedPreview} key={lesson.id}>
              <summary>{lesson.title}{lesson.minutes ? ` · ${lesson.minutes} Min.` : ''}</summary>
              {lesson.text && <p className={styles.materialText}>{lesson.text}</p>}
              <CourseBlocks blocks={lesson.blocks} heading="h5" audioTitles={audioTitles} mode="preview" />
              {lesson.exercise && <p className={styles.materialText}>Praxisübung<br />{lesson.exercise}</p>}
              {content.workbook && slug && (
                <p><a href={`/admin/kursmaterial/${slug}/druckvorschau?lektion=${encodeURIComponent(lesson.id)}`}
                  target="_blank" rel="noopener">
                  Druckvorschau für dieses Arbeitsblatt in neuem Tab öffnen
                </a></p>
              )}
            </details>
          ))}
        </section>
      ))}
    </>
  );
}
