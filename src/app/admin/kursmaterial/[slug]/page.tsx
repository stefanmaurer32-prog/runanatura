import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { getAdminMaterial, isMaterialSlug, materialLimits, requireCourseAdmin } from '../../../../lib/runa-courses';
import styles from '../../../mitglieder/members.module.css';
import { changeMaterialVisibility } from '../actions';
import MaterialDraftForm from '../MaterialDraftForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Material bearbeiten | RUNA NATURA',
  robots: { index: false, follow: false }
};

const notices = new Map([
  ['gespeichert', 'Der Entwurf wurde gespeichert.'],
  ['veroeffentlicht', 'Die gespeicherte Fassung ist im Mitgliederbereich sichtbar.'],
  ['ausgeblendet', 'Das Material wurde im Mitgliederbereich ausgeblendet.'],
  ['konflikt', 'Das Material wurde zwischenzeitlich geändert. Prüfe die aktuelle Fassung.'],
  ['fehler', 'Die Sichtbarkeit konnte nicht geändert werden.']
]);

const dateFormatter = new Intl.DateTimeFormat('de-CH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Zurich'
});

export default async function EditCourseMaterialPage({
  params,
  searchParams
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ meldung?: string | string[] }>;
}) {
  const member = await requireCourseAdmin();
  const [{ slug }, { meldung }] = await Promise.all([params, searchParams]);
  if (!isMaterialSlug(slug)) notFound();
  const material = await getAdminMaterial(member, slug);
  if (!material) notFound();

  const message = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  const action = changeMaterialVisibility.bind(null, slug, material.revision);

  return (
    <section className={styles.members}>
      <a href="/admin/kursmaterial">Kursmaterial verwalten</a>
      <h1>{material.draft.title}</h1>

      {message && <p className={styles.notice} role="status">{message}</p>}

      <section className={styles.profile} aria-labelledby="material-draft">
        <h2 id="material-draft">Entwurf bearbeiten</h2>
        <MaterialDraftForm
          key={material.revision}
          slug={slug}
          revision={material.revision}
          content={material.draft}
          limits={materialLimits}
        />
      </section>

      <section className={styles.profile} aria-labelledby="material-preview">
        <h2 id="material-preview">Gespeicherter Entwurf</h2>
        <details className={styles.savedPreview}>
          <summary>Entwurf ansehen</summary>
          <h3>{material.draft.title}</h3>
          {material.draft.summary && <p>{material.draft.summary}</p>}
          <p className={styles.materialText}>{material.draft.text}</p>
        </details>

        {material.visible && material.publishedAt && (
          <p>Die aktive Fassung wurde am {dateFormatter.format(new Date(material.publishedAt))} veröffentlicht.</p>
        )}
        {material.hasUnpublishedChanges && material.visible && (
          <p>Mitglieder sehen die zuletzt veröffentlichte Fassung.</p>
        )}

        <div className={styles.materialActions}>
          {(!material.visible || material.hasUnpublishedChanges) && (
            <form action={action}>
              <input type="hidden" name="operation" value="publish" />
              <button type="submit" className={styles.primary}>Gespeicherte Fassung veröffentlichen</button>
            </form>
          )}
          {material.visible && (
            <form action={action}>
              <input type="hidden" name="operation" value="hide" />
              <button type="submit" className={styles.secondary}>Material ausblenden</button>
            </form>
          )}
          {material.visible && <a href={`/mitglieder/kursmaterial/${slug}`}>Aktive Fassung ansehen</a>}
        </div>
      </section>
    </section>
  );
}
