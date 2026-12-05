import { coursePublicationReview } from '../../../lib/course-publication-review';
import type { MaterialContent } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';

export default function CourseVersionChanges({ heading, previous, current }: {
  heading: string;
  previous: MaterialContent;
  current: MaterialContent;
}) {
  const changes = coursePublicationReview(previous, current);
  if (!changes.length) return null;

  return <details className={styles.savedPreview}>
    <summary>{heading} · {changes.length}</summary>
    <ul>{changes.map(change => <li key={change.key}>{change.text}</li>)}</ul>
  </details>;
}
