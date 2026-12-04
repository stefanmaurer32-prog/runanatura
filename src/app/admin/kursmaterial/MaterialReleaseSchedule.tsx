import Link from 'next/link';
import type { CourseReleaseSchedule } from '../../../lib/runa-courses';
import { formatZurichLocalTime } from '../../../lib/zurich-local-time';
import styles from '../../mitglieder/members.module.css';
import { changeReleaseSchedule } from './actions';

const dateFormatter = new Intl.DateTimeFormat('de-CH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Zurich'
});

export default function MaterialReleaseSchedule({ slug, revision, canSchedule, schedule }: {
  slug: string;
  revision: number;
  canSchedule: boolean;
  schedule: CourseReleaseSchedule | null | undefined;
}) {
  const action = changeReleaseSchedule.bind(null, slug, revision);

  return (
    <section id="freigabeplanung" className={styles.profile} aria-labelledby="release-planning-heading">
      <h2 id="release-planning-heading">Freigabe planen</h2>
      {schedule === undefined ? <p role="alert">Die Freigabeplanung konnte gerade nicht geladen werden.</p> : (
        <>
          {schedule && (
            <>
              {schedule.failed_at ? <p role="alert">Die geplante Freigabe ist fehlgeschlagen. Prüfe den Entwurf und plane ihn erneut ein.</p> : (
                <p>Geplant für <time dateTime={schedule.release_at}>{dateFormatter.format(new Date(schedule.release_at))}</time></p>
              )}
              <p><Link href={`/admin/kursmaterial/${slug}?fassung=${schedule.version_id}#versionsverlauf`}
                prefetch={false}>Eingeplante Fassung ansehen</Link></p>
            </>
          )}
          {canSchedule && (
            <form action={action}>
              <input type="hidden" name="operation" value="schedule" />
              <label>
                Datum und Uhrzeit (Schweizer Zeit)
                <input name="releaseAt" type="datetime-local" required
                  defaultValue={schedule && !schedule.failed_at ? formatZurichLocalTime(schedule.release_at) : ''} />
              </label>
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
