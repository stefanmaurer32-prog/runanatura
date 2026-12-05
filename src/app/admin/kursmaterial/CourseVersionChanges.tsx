import Link from 'next/link';
import { coursePublicationReview } from '../../../lib/course-publication-review';
import type { MaterialContent } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';

export default function CourseVersionChanges({ heading, previous, current, slug, previousSource, versionId }: {
  heading: string;
  previous: MaterialContent;
  current: MaterialContent;
  slug: string;
  previousSource?: 'entwurf' | 'veroeffentlicht';
  versionId?: number;
}) {
  const changes = coursePublicationReview(previous, current);
  if (!changes.length) return null;
  const previewPath = `/admin/kursmaterial/${slug}/lernvorschau`;

  return <details className={styles.savedPreview}>
    <summary>{heading} · {changes.length}</summary>
    <ul>{changes.map(change => {
      const previousQuery = previousSource && change.previousLessonId
        ? new URLSearchParams({ lektion: change.previousLessonId }) : null;
      if (previousQuery && previousSource === 'veroeffentlicht') previousQuery.set('quelle', previousSource);
      const currentQuery = change.lessonId ? new URLSearchParams({ lektion: change.lessonId }) : null;
      if (currentQuery && versionId !== undefined) currentQuery.set('fassung', String(versionId));
      return <li key={change.key}>
        {change.text}
        {previousQuery && <>{' · '}<Link href={`${previewPath}?${previousQuery}`} prefetch={false}>
          {previousSource === 'veroeffentlicht' ? 'Vorschau der veröffentlichten Fassung' : 'Vorschau des Entwurfs'}
        </Link></>}
        {currentQuery && <>{' · '}<Link href={`${previewPath}?${currentQuery}`} prefetch={false}>
          {versionId === undefined ? 'Vorschau des Entwurfs' : 'Vorschau der ausgewählten Fassung'}
        </Link></>}
        {change.blocks && <details className={styles.savedPreview}>
          <summary>Änderungen an Inhaltsblöcken · {change.blocks.length}</summary>
          <ul>{change.blocks.map(block => <li key={block.key}>{block.text}</li>)}</ul>
        </details>}
      </li>;
    })}</ul>
  </details>;
}
