import Link from 'next/link';
import { getMaterialVersion, listMaterialVersions, sameCourseContent, type LinkableWorkbook, type MaterialContent } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';
import { restoreVersion } from './actions';
import MaterialPreview from './MaterialPreview';
import CourseVersionChanges from './CourseVersionChanges';
import type { CourseAudioChoice } from '../../../lib/runa-audio';
import RestoreVersionForm from './RestoreVersionForm';
import type { CourseComparisonLocation } from './course-comparison-location';
import CourseMediaReview from './CourseMediaReview';

const dateFormatter = new Intl.DateTimeFormat('de-CH', {
  dateStyle: 'medium',
  timeStyle: 'medium',
  timeZone: 'Europe/Zurich'
});

export default async function MaterialHistory({ member, slug, revision, draft, before, selectedId, scheduledVersionId, workbooks, audioChoices, comparisonLocation, checkMedia }: {
  member: Parameters<typeof listMaterialVersions>[0];
  slug: string;
  revision: number;
  draft: MaterialContent;
  before: number | null;
  selectedId: number | null;
  scheduledVersionId?: number;
  workbooks: LinkableWorkbook[] | null;
  audioChoices: CourseAudioChoice[] | null;
  comparisonLocation: CourseComparisonLocation | null;
  checkMedia: boolean;
}) {
  const path = `/admin/kursmaterial/${slug}`;
  const listSearch = before === null ? '' : `?vor=${before}`;
  const previewSearch = before === null ? '?' : `${listSearch}&`;
  const anchor = '#versionsverlauf';
  const [historyResult, previewResult] = await Promise.allSettled([
    listMaterialVersions(member, slug, before),
    selectedId === null ? Promise.resolve(null) : getMaterialVersion(member, slug, selectedId)
  ]);
  const history = historyResult.status === 'fulfilled' ? historyResult.value : null;
  const selected = previewResult.status === 'fulfilled' ? previewResult.value : null;
  const matchesDraft = selected ? sameCourseContent(draft, selected.content) : false;

  return (
    <section id="versionsverlauf" className={styles.profile} aria-labelledby="course-history">
      <h2 id="course-history">Versionsverlauf</h2>
      {history ? (
        <>
          {history.versions.length ? (
            <ul className={styles.materialList}>
              {history.versions.map(version => (
                <li key={version.id}>
                  <div><strong>{version.title}</strong><br />
                    <time dateTime={version.saved_at}>{dateFormatter.format(new Date(version.saved_at))}</time>
                    {version.id === scheduledVersionId && <span> · Zur Freigabe eingeplant</span>}
                  </div>
                  <Link href={`${path}${previewSearch}fassung=${version.id}${anchor}`}
                    aria-current={version.id === selectedId ? 'true' : undefined} prefetch={false}>Fassung ansehen</Link>
                </li>
              ))}
            </ul>
          ) : <p>Auf dieser Seite sind keine Fassungen vorhanden.</p>}
          <div className={styles.materialActions}>
            {before !== null && <Link href={`${path}${anchor}`}>Neueste Fassungen</Link>}
            {history.olderThan !== null && <Link href={`${path}?vor=${history.olderThan}${anchor}`}>Ältere Fassungen</Link>}
          </div>
        </>
      ) : <p role="alert">Der Versionsverlauf konnte gerade nicht geladen werden.</p>}
      {selectedId !== null && (
        <div className={styles.card}>
          {selected ? (
            <>
              <p>Fassung vom <time dateTime={selected.savedAt}>{dateFormatter.format(new Date(selected.savedAt))}</time></p>
              <MaterialPreview content={selected.content} workbooks={workbooks} audioChoices={audioChoices} />
              <CourseMediaReview member={member} slug={slug} content={selected.content} requested={checkMedia}
                version={{ kind: 'verlauf', id: selected.id }} />
              {selected.content.chapters?.some(chapter => chapter.lessons.length > 0) && <p>
                <Link href={`${path}/lernvorschau?fassung=${selected.id}`} prefetch={false}>Lektionsvorschau dieser Fassung öffnen</Link>
              </p>}
              {selected.content.chapters?.some(chapter => chapter.lessons.length > 0) && <p>
                <Link href={`${path}/abschlussvorschau?fassung=${selected.id}`} prefetch={false}>Abschlussübersicht dieser Fassung als Muster ansehen</Link>
              </p>}
              {selected.id === scheduledVersionId && <p>Diese Fassung ist zur Freigabe eingeplant.</p>}
              {matchesDraft ? <p>Diese Fassung entspricht dem gespeicherten Entwurf.</p> : <>
                <CourseVersionChanges heading="Änderungen bei der Übernahme dieser Fassung"
                  previous={draft} current={selected.content} slug={slug} previousSource="entwurf" versionId={selected.id}
                  comparison="verlauf" location={comparisonLocation} before={before} />
                <RestoreVersionForm action={restoreVersion.bind(null, slug, revision, selected.id)} />
              </>}
            </>
          ) : <p role="alert">Diese Fassung konnte nicht geladen werden.</p>}
          <Link href={`${path}${listSearch}${anchor}`}>Vorschau schliessen</Link>
        </div>
      )}
    </section>
  );
}
