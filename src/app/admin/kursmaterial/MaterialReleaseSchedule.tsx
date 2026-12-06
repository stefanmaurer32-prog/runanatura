import { isDeepStrictEqual } from 'node:util';
import Link from 'next/link';
import { getMaterialVersion, sameCourseContent, type CourseReleaseSchedule, type MaterialContent } from '../../../lib/runa-courses';
import { formatZurichLocalTime, formatZurichTimeZone, zurichLocalTimeInstants } from '../../../lib/zurich-local-time';
import styles from '../../mitglieder/members.module.css';
import { changeReleaseSchedule } from './actions';
import CourseVersionChanges from './CourseVersionChanges';
import CourseProgressImpact from './CourseProgressImpact';
import ReleaseTimeField from './ReleaseTimeField';
import type { CourseComparisonLocation } from './course-comparison-location';
import CourseMediaReview from './CourseMediaReview';

const dateFormatter = new Intl.DateTimeFormat('de-CH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Zurich'
});

export default async function MaterialReleaseSchedule({ member, slug, revision, canSchedule, schedule, draft, visiblePublication, draftCurriculum, publishedCurriculum, retryTime, retryChoice, comparisonLocation, mediaVersionId }: {
  member: Parameters<typeof getMaterialVersion>[0];
  slug: string;
  revision: number;
  canSchedule: boolean;
  schedule: CourseReleaseSchedule | null | undefined;
  draft: MaterialContent;
  visiblePublication: MaterialContent | null;
  draftCurriculum: unknown;
  publishedCurriculum: unknown;
  retryTime?: string | null;
  retryChoice?: 'first' | 'second';
  comparisonLocation: CourseComparisonLocation | null;
  mediaVersionId: number | null;
}) {
  const action = changeReleaseSchedule.bind(null, slug, revision);
  const planned = schedule && await getMaterialVersion(member, slug, schedule.version_id).catch(() => null);
  const path = `/admin/kursmaterial/${slug}`;
  const scheduledAt = schedule && !schedule.failed_at ? schedule.release_at : null;
  const initialTime = retryTime ?? (scheduledAt ? formatZurichLocalTime(scheduledAt) : '');
  const scheduledInstants = zurichLocalTimeInstants(initialTime);
  const initialChoice = retryTime ? retryChoice : scheduledAt && scheduledInstants.length === 2
    ? (new Date(scheduledAt).toISOString().slice(0, 16) === scheduledInstants[1].slice(0, 16) ? 'second' : 'first') : undefined;

  return (
    <section id="freigabeplanung" className={styles.profile} aria-labelledby="release-planning-heading">
      <h2 id="release-planning-heading">Freigabe planen</h2>
      {schedule === undefined ? <p role="alert">Die Freigabeplanung konnte gerade nicht geladen werden.</p> : (
        <>
          {schedule && (
            <>
              {schedule.failed_at ? <p role="alert">Die geplante Freigabe ist fehlgeschlagen. Prüfe den Entwurf und plane ihn erneut ein.</p> : (
                <p>Geplant für <time dateTime={schedule.release_at}>{dateFormatter.format(new Date(schedule.release_at))} {formatZurichTimeZone(schedule.release_at)}</time></p>
              )}
              {planned ? <>
                <p>Gespeicherte Fassung vom <time dateTime={planned.savedAt}>{dateFormatter.format(new Date(planned.savedAt))}</time></p>
                <CourseMediaReview member={member} slug={slug} content={planned.content}
                  requested={mediaVersionId === planned.id} version={{ kind: 'planung', id: planned.id }} />
                {!schedule.failed_at && (!sameCourseContent(draft, planned.content) || !isDeepStrictEqual(draftCurriculum, planned.curriculum)) &&
                  <p>Der aktuelle Entwurf weicht von der eingeplanten Fassung ab. Die Planung verwendet die hier angezeigte Fassung.</p>}
                {!schedule.failed_at && (visiblePublication
                  ? sameCourseContent(visiblePublication, planned.content) && isDeepStrictEqual(publishedCurriculum, planned.curriculum)
                    ? <p>Die eingeplante Fassung entspricht der aktuell sichtbaren Fassung.</p>
                    : <CourseVersionChanges heading="Geplante Änderungen gegenüber der sichtbaren Fassung"
                        previous={visiblePublication} current={planned.content} slug={slug} previousSource="veroeffentlicht" versionId={planned.id}
                        comparison="planung" location={comparisonLocation} />
                  : <p>Mit der Freigabe wird der Lerninhalt für berechtigte Mitglieder sichtbar.</p>)}
                {!schedule.failed_at && <CourseProgressImpact previous={publishedCurriculum} current={planned.curriculum} />}
                {planned.content.chapters?.some(chapter => chapter.lessons.length > 0) && <p>
                  <Link href={`${path}/lernvorschau?fassung=${planned.id}`} prefetch={false}>Lektionsvorschau dieser Fassung öffnen</Link>
                </p>}
              </> : <p role="alert">Die gespeicherte Fassung zur Planung konnte nicht geladen werden.</p>}
              <p><Link href={`${path}?fassung=${schedule.version_id}#versionsverlauf`}
                prefetch={false}>{schedule.failed_at ? 'Fassung der fehlgeschlagenen Freigabe ansehen' : 'Eingeplante Fassung ansehen'}</Link></p>
            </>
          )}
          {canSchedule && (
            <form action={action}>
              <input type="hidden" name="operation" value="schedule" />
              {retryTime && <p role="status">Deine letzte Eingabe steht zur erneuten Prüfung im Formular.</p>}
              <ReleaseTimeField key={`${initialTime}-${initialChoice ?? ''}`} initialTime={initialTime} initialChoice={initialChoice} />
              <p>Die Planung gilt für den gespeicherten Entwurf. Spätere Änderungen kannst du separat speichern und neu einplanen.</p>
              <button type="submit" className={styles.secondary}>
                {schedule ? 'Gespeicherte Fassung neu einplanen' : 'Gespeicherte Fassung einplanen'}
              </button>
            </form>
          )}
          {schedule && (
            <form action={action}>
              <input type="hidden" name="operation" value="cancel" />
              <button type="submit" className={styles.secondary}>Planung aufheben</button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
