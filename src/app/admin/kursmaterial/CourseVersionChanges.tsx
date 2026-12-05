import Link from 'next/link';
import { coursePublicationReview } from '../../../lib/course-publication-review';
import type { MaterialContent } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';
import { courseComparisonRowId, type CourseComparison, type CourseComparisonLocation } from './course-comparison-location';

export default function CourseVersionChanges({ heading, previous, current, slug, previousSource, versionId, comparison, location, before }: {
  heading: string;
  previous: MaterialContent;
  current: MaterialContent;
  slug: string;
  previousSource?: 'entwurf' | 'veroeffentlicht';
  versionId?: number;
  comparison: CourseComparison;
  location: CourseComparisonLocation | null;
  before?: number | null;
}) {
  const changes = coursePublicationReview(previous, current);
  if (!changes.length) return null;
  const previewPath = `/admin/kursmaterial/${slug}/lernvorschau`;
  const activeChange = location?.comparison === comparison ? location.change : null;

  return <details className={styles.savedPreview} open={changes.some(change => change.key === activeChange)}>
    <summary>{heading} · {changes.length}</summary>
    <ul>{changes.map(change => {
      const comparisonQuery = { vergleich: `${comparison}:${change.key}` };
      const previewQuery = (lessonId: string) => {
        const query = new URLSearchParams({ lektion: lessonId, ...comparisonQuery });
        if (comparison === 'verlauf' && versionId !== undefined) query.set('vergleichsfassung', String(versionId));
        if (before != null) query.set('vor', String(before));
        return query;
      };
      const previousQuery = previousSource && change.previousLessonId ? previewQuery(change.previousLessonId) : null;
      if (previousQuery && previousSource === 'veroeffentlicht') previousQuery.set('quelle', previousSource);
      const currentQuery = change.lessonId ? previewQuery(change.lessonId) : null;
      if (currentQuery && versionId !== undefined) currentQuery.set('fassung', String(versionId));
      const rowId = previousQuery || currentQuery ? courseComparisonRowId(comparison, change.key) : undefined;
      return <li key={change.key} id={rowId} tabIndex={rowId ? -1 : undefined} className={styles.comparisonChange}>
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
