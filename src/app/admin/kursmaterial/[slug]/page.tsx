import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CourseBlocks from '../../../../components/CourseBlocks';

import { getAdminCourseAccess, getAdminMaterial, isMaterialSlug, materialLimits, requireCourseAdmin } from '../../../../lib/runa-courses';
import styles from '../../../mitglieder/members.module.css';
import { changeMaterialVisibility, duplicateMaterial } from '../actions';
import MaterialDraftForm from '../MaterialDraftForm';
import CourseAccessForm from '../CourseAccessForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Material bearbeiten | RUNA NATURA',
  robots: { index: false, follow: false }
};

const notices = new Map([
  ['zugang-gespeichert', 'Die Zugangsregeln wurden gespeichert.'],
  ['zugang-ungueltig', 'Prüfe den Einzelpreis oder die E-Mail-Adresse.'],
  ['zugang-fehler', 'Der Zugang konnte nicht aktualisiert werden.'],
  ['einzeln-freigeschaltet', 'Das Mitglied hat jetzt Zugriff auf diesen Lerninhalt.'],
  ['einzeln-entzogen', 'Die Einzelfreischaltung wurde entzogen.'],
  ['mitglied-fehlt', 'Prüfe die E-Mail-Adresse und den hinterlegten Einzelpreis.'],
  ['dupliziert','Der Lerninhalt wurde als neuer Entwurf dupliziert.'],
  ['kopie-fehler','Der Lerninhalt konnte nicht dupliziert werden.'],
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
  const [material, access] = await Promise.all([getAdminMaterial(member, slug), getAdminCourseAccess(member, slug).catch(() => null)]);
  if (!material) notFound();

  const message = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  const action = changeMaterialVisibility.bind(null, slug, material.revision);
  const chapters = material.draft.chapters;
  const incomplete = chapters !== null && (!chapters.length || chapters.some(chapter => !chapter.lessons.length));
  const needsExercise = material.draft.workbook && !chapters?.some(chapter => chapter.lessons.some(lesson => lesson.exercise.trim()));
  const canPublish = !incomplete && !needsExercise;

  return (
    <section className={styles.members}>
      <a href="/admin/kursmaterial">Runa Lernwelt verwalten</a>
      <h1>{material.draft.title}</h1>

      {message && <p className={styles.notice} role="status">{message}</p>}

      <CourseAccessForm slug={slug} access={access} />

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
          {chapters?.map(chapter => (
            <section className={styles.courseOutlineEditor} key={chapter.id}>
              <h4>{chapter.title}</h4>
              {chapter.lessons.map(lesson => (
                <details className={styles.savedPreview} key={lesson.id}>
                  <summary>{lesson.title}{lesson.minutes ? ` · ${lesson.minutes} Min.` : ''}</summary>
                  {lesson.text && <p className={styles.materialText}>{lesson.text}</p>}
                  <CourseBlocks blocks={lesson.blocks} heading="h5" />
                  {lesson.exercise && <p className={styles.materialText}>Praxisübung<br />{lesson.exercise}</p>}
                </details>
              ))}
            </section>
          ))}
        </details>

        {material.visible && material.publishedAt && (
          <p>Die aktive Fassung wurde am {dateFormatter.format(new Date(material.publishedAt))} veröffentlicht.</p>
        )}
        {material.hasUnpublishedChanges && material.visible && (
          <p>Mitglieder sehen die zuletzt veröffentlichte Fassung.</p>
        )}

        {incomplete && <p>Für die Freigabe brauchst du mindestens ein Kapitel und in jedem Kapitel eine Lektion.</p>}
        {needsExercise && <p>Füge vor der Veröffentlichung mindestens eine Praxisübung hinzu.</p>}
        <div className={styles.materialActions}>
          {canPublish && (!material.visible || material.hasUnpublishedChanges) && (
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
          <form action={duplicateMaterial.bind(null, slug, crypto.randomUUID(), material.revision)}>
            <button type="submit" className={styles.secondary}>Gespeicherten Inhalt duplizieren</button>
          </form>
          {material.visible && <a href={`/mitglieder/kursmaterial/${slug}`}>Aktive Fassung ansehen</a>}
          {material.visible && material.published?.workbook && <a href={`/mitglieder/kursmaterial/${slug}/druckansicht`}>Druckansicht der aktiven Fassung</a>}
        </div>
      </section>
    </section>
  );
}
