import Link from 'next/link';
import { coursePublicationReview } from '../../../lib/course-publication-review';
import type { MaterialContent } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';
import { courseComparisonRowId, type CourseComparison, type CourseComparisonLocation } from './course-comparison-location';
import CourseComparisonFilter, { type ComparisonEntry } from './CourseComparisonFilter';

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
  const previousLabel = comparison === 'verlauf' ? 'Gespeicherter Entwurf' : 'Veröffentlichte Fassung';
  const currentLabel = comparison === 'verlauf' ? 'Ausgewählte Fassung'
    : comparison === 'planung' ? 'Eingeplante Fassung' : 'Gespeicherter Entwurf';

  return <details className={styles.savedPreview} open={changes.some(change => change.key === activeChange)}>
    <summary>{heading} · {changes.length}</summary>
    <CourseComparisonFilter entries={changes.map((change): ComparisonEntry => {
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
      return {
        key: change.key,
        scope: change.key === 'details' ? 'course' : change.key.startsWith('chapter-') || change.key.startsWith('lesson-order-') ? 'chapter' : 'lesson',
        searchText: [change.text, ...(change.blocks ?? []).map(block => block.text)].join(' '),
        id: rowId,
        content: <>
          {change.text}
          {previousQuery && <>{' · '}<Link href={`${previewPath}?${previousQuery}`} prefetch={false}>
            {previousSource === 'veroeffentlicht' ? 'Vorschau der veröffentlichten Fassung' : 'Vorschau des Entwurfs'}
          </Link></>}
          {currentQuery && <>{' · '}<Link href={`${previewPath}?${currentQuery}`} prefetch={false}>
            {versionId === undefined ? 'Vorschau des Entwurfs' : 'Vorschau der ausgewählten Fassung'}
          </Link></>}
          {change.fields && <details className={styles.savedPreview}>
            <summary>Vorher und nachher ansehen</summary>
            <dl className={styles.courseChangedValues}>
              {change.fields.map(field => <div key={field.label}>
                <dt>{field.label}</dt>
                <dd>
                  <div><strong>{previousLabel}</strong><p>{field.previous || 'Nicht ausgefüllt'}</p></div>
                  <div><strong>{currentLabel}</strong><p>{field.current || 'Nicht ausgefüllt'}</p></div>
                </dd>
              </div>)}
            </dl>
          </details>}
          {change.blocks && <details className={styles.savedPreview}>
            <summary>Änderungen an Inhaltsblöcken · {change.blocks.length}</summary>
            <ul>{change.blocks.map(block => <li key={block.key}>{block.text}</li>)}</ul>
          </details>}
        </>
      };
    })} />
  </details>;
}
