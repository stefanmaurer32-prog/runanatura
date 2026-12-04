import Link from 'next/link';
import type { getAdminCourseAccess } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';
import { grantCourse, revokeCourse, saveCourseAccess } from './access-actions';

export default function CourseAccessForm({ slug, access }: {
  slug: string;
  access: Awaited<ReturnType<typeof getAdminCourseAccess>> | null;
}) {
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
        </>
      )}
    </section>
  );
}
