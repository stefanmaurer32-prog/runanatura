import type { CourseDetails } from '../lib/course-details';
import styles from '../app/mitglieder/members.module.css';

export default function CourseLessonSample({ details, heading: Heading = 'h2' }: {
  details: CourseDetails;
  heading?: 'h2' | 'h3' | 'h4';
}) {
  if (!details.previewTitle || !details.previewText) return null;

  return (
    <section className={styles.profile}>
      <Heading>Lektionsprobe</Heading>
      <p><strong>{details.previewTitle}</strong></p>
      <p className={styles.materialText}>{details.previewText}</p>
    </section>
  );
}
