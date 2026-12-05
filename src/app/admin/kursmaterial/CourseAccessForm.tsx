import Link from 'next/link';
import { courseAccessWindowStatus, courseAccessWindowText } from '../../../lib/course-access-window';
import { calendarDateKey, formatCalendarDay } from '../../../lib/zurich-calendar';
import type { getAdminCourseAccess } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';
import { grantCourse, revokeCourse, revokeCourseAccessWindow, saveCommonCourseStart, saveCourseAccess, saveCourseAccessWindow } from './access-actions';

export default function CourseAccessForm({ slug, access, published }: {
  slug: string;
  published: boolean;
  access: Awaited<ReturnType<typeof getAdminCourseAccess>> | null;
}) {
  const today = calendarDateKey(new Date());
  const start = access?.commonStart;
  const maySetStart = start !== undefined && (!published || Boolean(start && start > today));
  const allowsWindow = Boolean(access?.rule?.price_rappen || access?.rule?.package_only);
  return (
    <section className={styles.profile} id="kurszugang" aria-labelledby="course-access-heading">
      <h2 id="course-access-heading">Zugang und Einzelpreis</h2>
      {!access ? <p role="alert">Die Zugangsregeln konnten nicht geladen werden.</p> : (
        <>
          <form action={saveCourseAccess.bind(null, slug, access.rule?.revision ?? null)}>
            <label>Einzelpreis in CHF<input name="price" type="number" min="0" max="9999.99" step="0.01" required
              defaultValue={(access.rule?.price_rappen ?? 0) / 100} /></label>
            <label className={styles.memberConsent}>
              <input name="packageOnly" type="checkbox" defaultChecked={access.rule?.package_only ?? false} />
              <span>Ausschliesslich über ein Mitgliedschaftspaket anbieten</span>
            </label>
            <p>Für Paketexklusivität setze den Einzelpreis auf 0. Ohne exklusiven Paketzugang bedeutet 0 kostenlos für Mitglieder.</p>
            <button type="submit" className={styles.secondary}>Zugang speichern</button>
          </form>
          {(maySetStart || start) && <details className={styles.savedPreview}>
            <summary>Gemeinsamer Starttermin</summary>
            {maySetStart ? <form action={saveCommonCourseStart.bind(null, slug, start ?? null)}>
              <p>Mitglieder können die Lektionen ab diesem Datum öffnen, sofern sie Zugang zum Lernangebot haben. Der Tag gilt in Schweizer Zeit. Ein leeres Feld bedeutet Zugang ab Veröffentlichung.</p>
              <label>Startdatum<input name="startsOn" type="date" min={today} defaultValue={start ?? ''} /></label>
              <button type="submit" className={styles.secondary}>Startdatum speichern</button>
            </form> : start && <p>Der gemeinsame Start war am {formatCalendarDay(start)}.</p>}
          </details>}
          <p><Link href="/admin/mitgliedschaften">Mitgliedschaftspakete verwalten</Link>
            {access.linked.length > 0 && ` · In ${access.linked.length} Paket${access.linked.length === 1 ? '' : 'en'} enthalten`}</p>

          {(Boolean(access.rule?.price_rappen) || access.grants.length > 0) && (
            <details className={styles.savedPreview}>
              <summary>Einzelfreischaltungen</summary>
              {Boolean(access.rule?.price_rappen) && (
                <form action={grantCourse.bind(null, slug)}>
                  <label>E-Mail-Adresse des Mitglieds<input name="email" type="email" required maxLength={254} /></label>
                  <button type="submit" className={styles.secondary}>Lerninhalt freischalten</button>
                </form>
              )}
              {access.grants.length > 0 && <ul className={styles.materialList}>
                {access.grants.map(grant => (
                  <li key={grant.user_id}>
                    <span>{grant.email}</span>
                    <form action={revokeCourse.bind(null, slug, grant.user_id)}>
                      <button type="submit" className={styles.secondary}>Einzelfreischaltung entziehen</button>
                    </form>
                  </li>
                ))}
              </ul>}
            </details>
          )}
          {(allowsWindow || Boolean(access.windows?.length)) && <details className={styles.savedPreview}>
            <summary>Befristete Einzelfreischaltungen</summary>
            {access.windows === null ? <p role="alert">Befristete Zugänge konnten nicht geladen werden.</p> : <>
              {allowsWindow && <form action={saveCourseAccessWindow.bind(null, slug)}>
                <p>Der Zugang gilt vom Starttag bis zum Endtag. Beide Daten gelten in Schweizer Zeit. Erneutes Speichern aktualisiert den Zeitraum für dieses Mitglied.</p>
                <label>E-Mail-Adresse des Mitglieds<input name="email" type="email" required maxLength={254} /></label>
                <label>Zugang ab<input name="from" type="date" defaultValue={today} required /></label>
                <label>Zugang bis einschliesslich<input name="until" type="date" min={today} required /></label>
                <button type="submit" className={styles.secondary}>Befristeten Zugang speichern</button>
              </form>}
              {!!access.windows?.length && <ul className={styles.materialList}>
                {access.windows.map(window => <li key={window.user_id}>
                  <div>
                    <strong>{window.email}</strong>
                    <p>{courseAccessWindowStatus(window, today)} · {courseAccessWindowText(window)}</p>
                  </div>
                  <form action={revokeCourseAccessWindow.bind(null, slug, window.user_id)}>
                    <button type="submit" className={styles.secondary}>Befristeten Zugang entziehen</button>
                  </form>
                </li>)}
              </ul>}
            </>}
          </details>}
        </>
      )}
    </section>
  );
}
