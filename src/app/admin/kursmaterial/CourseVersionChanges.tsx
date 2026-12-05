import Link from 'next/link';
import { coursePublicationReview } from '../../../lib/course-publication-review';
import type { MaterialContent } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';

export default function CourseVersionChanges({ heading, previous, current, slug, versionId }: {
  heading: string;
  previous: MaterialContent;
  current: MaterialContent;
  slug: string;
  versionId?: number;
}) {
  const changes = coursePublicationReview(previous, current);
  if (!changes.length) return null;

  return <details className={styles.savedPreview}>
    <summary>{heading} · {changes.length}</summary>
    <ul>{changes.map(change => {
      const query = change.lessonId ? new URLSearchParams({ lektion: change.lessonId }) : null;
      if (query && versionId !== undefined) query.set('fassung', String(versionId));
      return <li key={change.key}>
        {change.text}
        {query && <>{' · '}<Link href={`/admin/kursmaterial/${slug}/lernvorschau?${query}`} prefetch={false}>
          Lektionsvorschau
        </Link></>}
        {change.blocks && <details className={styles.savedPreview}>
          <summary>Änderungen an Inhaltsblöcken · {change.blocks.length}</summary>
          <ul>{change.blocks.map(block => <li key={block.key}>{block.text}</li>)}</ul>
        </details>}
      </li>;
    })}</ul>
  </details>;
}
