import Link from 'next/link';
import { compareCourseRelease, courseReleaseTitle, isUpcomingCourseRelease } from '../../../lib/course-release-calendar';
import { listMaterialReleaseSchedules, listPlannedMaterialVersionTitles, type CourseReleaseSchedule } from '../../../lib/runa-courses';
import { formatZurichTimeZone } from '../../../lib/zurich-local-time';
import styles from '../../mitglieder/members.module.css';

const swissTime = new Intl.DateTimeFormat('de-CH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Zurich'
});

export default async function CourseReleaseOverview({ member }: {
  member: Parameters<typeof listMaterialReleaseSchedules>[0];
}) {
  const schedules = await listMaterialReleaseSchedules(member).catch(() => null);
  const titles = schedules ? await listPlannedMaterialVersionTitles(member, schedules).catch(() => null) : null;
  const pending: CourseReleaseSchedule[] = [];
  const due: CourseReleaseSchedule[] = [];
  const failed: CourseReleaseSchedule[] = [];
  const now = Date.now();

  for (const schedule of schedules ?? []) {
    if (schedule.failed_at) failed.push(schedule);
    else if (isUpcomingCourseRelease(schedule, now)) pending.push(schedule);
    else due.push(schedule);
  }
  due.sort(compareCourseRelease);
  pending.sort(compareCourseRelease);
  failed.sort((a, b) => Date.parse(b.failed_at ?? '') - Date.parse(a.failed_at ?? '') || compareCourseRelease(a, b));

  const groups = [
    { id: 'due-releases', heading: 'Fällig', items: due },
    { id: 'failed-releases', heading: 'Fehlgeschlagen', items: failed },
    { id: 'pending-releases', heading: 'Bevorstehend', items: pending }
  ];

  return <section className={styles.view} aria-labelledby="release-overview">
    <h2 id="release-overview">Freigabeübersicht</h2>
    {schedules === null ? <p role="alert">Die Freigaben konnten gerade nicht geladen werden.</p>
      : schedules.length === 0 ? <p>Es sind keine Freigaben geplant.</p> : <>
        <p>Alle Termine in Schweizer Zeit.</p>
        {pending.length > 0 && <p><a href="/admin/kursmaterial/freigabekalender">Bevorstehende Freigaben als ICS herunterladen</a>
          {' · '}Planungsstand zum Zeitpunkt des Downloads</p>}
        {titles === null && <p role="status">Die Titel der eingeplanten Fassungen konnten gerade nicht geladen werden.</p>}
        {groups.map(({ id, heading, items }) => items.length > 0 && <section key={id} aria-labelledby={id}>
          <h3 id={id}>{heading}</h3>
          <ul className={styles.materialList}>
            {items.map(schedule => {
              const title = courseReleaseTitle(schedule, titles);
              const href = `/admin/kursmaterial/${schedule.slug}`;
              return <li key={schedule.slug}>
                <div>
                  <strong>{title}</strong>
                  <p>Geplant für <time dateTime={schedule.release_at}>{swissTime.format(new Date(schedule.release_at))} {formatZurichTimeZone(schedule.release_at)}</time></p>
                  {schedule.failed_at && <p>Fehlgeschlagen am <time dateTime={schedule.failed_at}>{swissTime.format(new Date(schedule.failed_at))}</time></p>}
                </div>
                <div className={styles.materialActions}>
                  <Link href={`${href}?fassung=${schedule.version_id}#versionsverlauf`} prefetch={false}
                    aria-label={`Eingeplante Fassung ansehen · ${title}`}>Fassung ansehen</Link>
                  <Link href={`${href}#freigabeplanung`} aria-label={`Freigabeplanung öffnen · ${title}`}>Planung öffnen</Link>
                </div>
              </li>;
            })}
          </ul>
        </section>)}
      </>}
  </section>;
}
