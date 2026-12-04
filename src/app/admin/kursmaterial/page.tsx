import type { Metadata } from 'next';

import { listAdminMaterials, materialLimits, requireCourseAdmin } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';
import MaterialDraftForm from './MaterialDraftForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Kurse und Lernmaterial verwalten | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function AdminCourseMaterialsPage() {
  const member = await requireCourseAdmin();
  const materials = await listAdminMaterials(member).catch(() => null);

  return (
    <section className={styles.members}>
      <a href="/admin">Administration</a>
      <h1>Kurse und Lernmaterial verwalten</h1>
      <p>Erstelle Kurse mit Kapiteln und Lektionen. Entwürfe kannst du vor der Freigabe prüfen.</p>

      <section className={styles.profile} aria-labelledby="materials-list">
        <h2 id="materials-list">Kurse und Einzelmaterialien</h2>
        {materials === null ? (
          <p role="alert">Die Kursmaterialien konnten nicht geladen werden.</p>
        ) : (
          <ul className={styles.materialList}>
            {materials.map(material => (
              <li key={material.slug}>
                <div>
                  <strong>{material.draft.title}</strong> <span className={styles.materialStatus}>{material.draft.chapters ? 'Kurs' : 'Einzelmaterial'}</span>
                  <p>
                    {material.visible
                      ? material.hasUnpublishedChanges ? 'Sichtbar · Bearbeiteter Entwurf vorhanden' : 'Sichtbar'
                      : material.published ? 'Ausgeblendet' : 'Entwurf'}
                  </p>
                </div>
                <a href={`/admin/kursmaterial/${material.slug}`} aria-label={`${material.draft.title} bearbeiten`}>Bearbeiten</a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.profile} aria-labelledby="create-material">
        <h2 id="create-material">Neuen Kurs anlegen</h2>
        <MaterialDraftForm
          slug={crypto.randomUUID()}
          revision={null}
          content={{ title: '', summary: '', text: '', chapters: [] }}
          limits={materialLimits}
        />
      </section>
    </section>
  );
}
