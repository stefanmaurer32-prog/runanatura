import type { Metadata } from 'next';
import Link from 'next/link';

import { listAdminMaterials, listMaterialReleaseSchedules, materialLimits, requireCourseAdmin, type CourseReleaseSchedule } from '../../../lib/runa-courses';
import { formatZurichLocalTime } from '../../../lib/zurich-local-time';
import { listCourseAudioChoices } from '../../../lib/runa-audio';
import styles from '../../mitglieder/members.module.css';
import MaterialDraftForm from './MaterialDraftForm';
import CourseReleaseOverview from './CourseReleaseOverview';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Runa Lernwelt verwalten | RUNA NATURA',
  robots: { index: false, follow: false }
};

const overviewPath = '/admin/kursmaterial';
const views = {
  uebersicht: 'Übersicht',
  kurse: 'Kursverwaltung',
  arbeitsbuecher: 'Arbeitsbücher',
  materialien: 'Lernmaterialien',
  zugang: 'Preise & Freischaltungen',
  vorlagen: 'Vorlagen',
  freigaben: 'Freigabeübersicht'
};
const states = {
  alle: 'Alle Status',
  entwurf: 'Entwurf',
  sichtbar: 'Sichtbar',
  ausgeblendet: 'Ausgeblendet',
  geplant: 'Geplante Freigabe',
  fehlgeschlagen: 'Freigabe fehlgeschlagen'
};
type View = keyof typeof views;
type Material = Awaited<ReturnType<typeof listAdminMaterials>>[number];
type Filters = { ansicht?: string; status?: string; suche?: string };

function format(material: Material) {
  return material.draft.workbook ? 'arbeitsbuecher' : material.draft.chapters ? 'kurse' : 'materialien';
}

function visibility(material: Material) {
  return material.visible ? 'sichtbar' : material.published ? 'ausgeblendet' : 'entwurf';
}

function matchesStatus(state: keyof typeof states, material: Material, schedule: CourseReleaseSchedule | undefined) {
  if (state === 'alle') return true;
  if (state === 'geplant') return Boolean(schedule && !schedule.failed_at);
  if (state === 'fehlgeschlagen') return Boolean(schedule?.failed_at);
  return visibility(material) === state;
}

function viewHref(view: View) {
  return view === 'uebersicht' ? overviewPath : `${overviewPath}?ansicht=${view}`;
}

export default async function AdminCourseMaterialsPage({ searchParams }: { searchParams: Promise<Filters> }) {
  const [member, { ansicht, status, suche }] = await Promise.all([requireCourseAdmin(), searchParams]);
  const view = typeof ansicht === 'string' && Object.hasOwn(views, ansicht) ? ansicht as View : 'uebersicht';
  const navigation = <nav className={styles.materialActions} aria-label="Lernwelt verwalten">
    {(Object.keys(views) as View[]).map(key => <Link href={viewHref(key)} key={key}
      className={key === view ? styles.materialStatus : undefined} aria-current={key === view ? 'page' : undefined}>
      {views[key]}
    </Link>)}
  </nav>;
  if (view === 'freigaben') return <section className={styles.members}>
    <Link href="/admin">Administration</Link>
    <h1>Runa Lernwelt</h1>
    {navigation}
    <CourseReleaseOverview member={member} />
  </section>;

  const [materials, schedules, audioChoices] = await Promise.all([
    listAdminMaterials(member).catch(() => null), listMaterialReleaseSchedules(member).catch(() => null),
    view === 'zugang' ? null : listCourseAudioChoices(member).catch(() => null)
  ]);
  const plannedBySlug = new Map(schedules?.map(schedule => [schedule.slug, schedule]));
  const state = view !== 'vorlagen' && typeof status === 'string' && Object.hasOwn(states, status) ? status as keyof typeof states : 'alle';
  const search = typeof suche === 'string' ? suche.trim().slice(0, 100) : '';
  const keyword = search.toLocaleLowerCase('de-CH');
  const matches = (materials ?? []).filter(material =>
    (view === 'vorlagen' ? material.isTemplate : !material.isTemplate &&
      (view === 'uebersicht' || view === 'zugang' || format(material) === view)) &&
    matchesStatus(state, material, plannedBySlug.get(material.slug)) &&
    (!keyword || `${material.draft.title} ${material.draft.summary}`.toLocaleLowerCase('de-CH').includes(keyword))
  );
  const createTitle = view === 'vorlagen' ? 'Vorlage anlegen'
    : view === 'arbeitsbuecher' ? 'Arbeitsbuch anlegen'
    : view === 'materialien' ? 'Einzelmaterial anlegen' : 'Kurs oder Arbeitsbuch anlegen';

  return (
    <section className={styles.members}>
      <Link href="/admin">Administration</Link>
      <h1>Runa Lernwelt</h1>
      <p>Raum für dein persönliches Wachstum</p>

      {navigation}

      <section className={styles.profile} aria-labelledby="materials-list">
        <h2 id="materials-list">{view === 'uebersicht' ? 'Kurse, Arbeitsbücher und Einzelmaterialien' : views[view]}</h2>
        {view === 'materialien' && <p><Link href="/admin/medien">Medienbibliothek öffnen</Link></p>}
        {view === 'zugang' && <p><Link href="/admin/mitgliedschaften">Mitgliedschaftspakete verwalten</Link></p>}
        {view !== 'vorlagen' && schedules === null && <p role="alert">Geplante Freigaben konnten gerade nicht geladen werden.</p>}
        {materials === null ? (
          <p role="alert">Die Lerninhalte konnten nicht geladen werden.</p>
        ) : <>
          <form action={overviewPath} method="get">
            {view !== 'uebersicht' && <input type="hidden" name="ansicht" value={view} />}
            <label>Lerninhalte suchen<input name="suche" type="search" maxLength={100} defaultValue={search} /></label>
            {view !== 'vorlagen' && <label>Status<select name="status" defaultValue={state}>
              {Object.entries(states).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>}
            <div className={styles.materialActions}>
              <button type="submit" className={styles.secondary}>Filtern</button>
              {(search || state !== 'alle') && <Link href={viewHref(view)}>Filter zurücksetzen</Link>}
            </div>
          </form>
          {matches.length === 0 ? <p>Für diese Auswahl sind keine Lerninhalte vorhanden.</p> : (
            <ul className={styles.materialList}>
              {matches.map(material => {
                const chapters = material.draft.chapters;
                const lessonCount = chapters?.reduce((count, chapter) => count + chapter.lessons.length, 0) ?? 0;
                const editPath = `${overviewPath}/${material.slug}`;
                const schedule = plannedBySlug.get(material.slug);
                return <li key={material.slug}>
                  <div>
                    <strong>{material.draft.title}</strong>{' '}
                    <span className={styles.materialStatus}>{material.draft.workbook ? 'Arbeitsbuch' : chapters ? 'Kurs' : 'Einzelmaterial'}</span>
                    {!material.isTemplate && <p>{states[visibility(material)]}{material.visible && material.hasUnpublishedChanges && ' · Bearbeiteter Entwurf vorhanden'}</p>}
                    {schedule && <p>{schedule.failed_at ? 'Freigabe fehlgeschlagen' :
                      <>Freigabe am <time dateTime={schedule.release_at}>{formatZurichLocalTime(schedule.release_at).replace('T', ' um ')} Uhr</time></>}
                    </p>}
                    {chapters && <p>{chapters.length} Kapitel · {lessonCount} {lessonCount === 1 ? 'Lektion' : 'Lektionen'}</p>}
                  </div>
                  {view === 'zugang'
                    ? <Link href={`${editPath}#kurszugang`} aria-label={`Zugang für ${material.draft.title} bearbeiten`}>Zugang bearbeiten</Link>
                    : <Link href={editPath} aria-label={`${material.draft.title} bearbeiten`}>Bearbeiten</Link>}
                </li>;
              })}
            </ul>
          )}
        </>}
      </section>

      {view !== 'zugang' && <section className={styles.profile} aria-labelledby="create-material">
        <h2 id="create-material">{createTitle}</h2>
        <MaterialDraftForm
          slug={crypto.randomUUID()}
          revision={null}
          asTemplate={view === 'vorlagen'}
          content={{ title: '', summary: '', text: '', chapters: view === 'materialien' ? null : [], workbook: view === 'arbeitsbuecher', details: {} }}
          limits={materialLimits}
          audioChoices={audioChoices}
          workbooks={materials?.filter(item => !item.isTemplate && item.draft.workbook)
            .map(item => ({ slug: item.slug, title: item.draft.title })) ?? null}
        />
      </section>}
    </section>
  );
}
