import type { Metadata } from 'next';

import { listVisibleMaterials } from '../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../lib/runa-member';
import styles from '../../members.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Kursmaterial | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function MemberCourseMaterialsPage() {
  const member = await requireRunaMember();
  const materials = await listVisibleMaterials(member).catch(() => null);

  return (
    <section className={styles.members}>
      <a href="/mitglieder">Zum Mitgliederbereich</a>
      <h1>Kurse und Lernmaterial</h1>

      {materials === null ? (
        <p role="alert">Die Kursmaterialien konnten nicht geladen werden.</p>
      ) : materials.length === 0 ? (
        <p>Es sind noch keine Kursmaterialien sichtbar.</p>
      ) : (
        <>

          <ul className={styles.materialCards}>
            {materials.map(material => (
              <li key={material.slug} className={styles.card}>
                <div className={styles.materialHeader}>
                  <h2><a href={`/mitglieder/kursmaterial/${material.slug}`}>{material.content.title}</a></h2>
                  <span className={styles.materialStatus}>{material.course ? 'Kurs' : material.completed ? 'Erledigt' : 'Einzelmaterial'}</span>
                </div>
                {material.content.summary && <p>{material.content.summary}</p>}
                {material.course && <p>{material.course.completed} von {material.course.total} Lektionen abgeschlossen</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
