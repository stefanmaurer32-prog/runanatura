import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { readZurichLocalTimeInput } from '../../../../lib/zurich-local-time';
import { listCourseAudioChoices } from '../../../../lib/runa-audio';
import { courseFileReferences, courseImageReferences, coursePageMediaLabels, coursePageMediaReferences } from '../../../../lib/course-media-references';

import { checkCourseMedia, getAdminCourseAccess, getAdminMaterial, getMaterialReleaseSchedule, isMaterialSlug, listLinkableWorkbooks, materialLimits, readMaterialVersionId, requireCourseAdmin } from '../../../../lib/runa-courses';
import styles from '../../../mitglieder/members.module.css';
import { changeMaterialVisibility, duplicateMaterial } from '../actions';
import MaterialDraftForm from '../MaterialDraftForm';
import CourseAccessForm from '../CourseAccessForm';
import MaterialHistory from '../MaterialHistory';
import CourseOfferDetails from '../../../../components/CourseOfferDetails';
import CourseLessonSample from '../../../../components/CourseLessonSample';
import CoursePresentation from '../../../../components/CoursePresentation';
import CourseOffer from '../../../mitglieder/(geschuetzt)/kursmaterial/CourseOffer';
import CourseDraftReview from '../CourseDraftReview';
import CourseVersionChanges from '../CourseVersionChanges';
import CourseProgressImpact from '../CourseProgressImpact';
import MaterialPreview from '../MaterialPreview';
import { getPublicLearningOffer } from '../../../../lib/public-learning-offers';
import PublicLearningOfferReview from '../PublicLearningOfferReview';
import MaterialReleaseSchedule from '../MaterialReleaseSchedule';
import { readCourseComparisonLocation } from '../course-comparison-location';
import { courseEditorAnchor, coursePageMediaAnchor } from '../course-editor-anchors';
import { CourseMediaReplacementLink } from '../CourseMediaReplacement';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Material bearbeiten | RUNA NATURA',
  robots: { index: false, follow: false }
};

const notices = new Map([
  ['angebot-uebersicht-aktiv', 'Das Lernangebot erscheint in der öffentlichen Übersicht.'],
  ['angebot-uebersicht-aus', 'Das Lernangebot wurde aus der Übersicht entfernt. Der öffentliche Link bleibt gültig.'],
  ['angebot-oeffentlich-aktiv', 'Das Angebot ist über seinen öffentlichen Link erreichbar.'],
  ['angebot-oeffentlich-aus', 'Das öffentliche Angebot wurde zurückgezogen.'],
  ['angebot-oeffentlich-konflikt', 'Die veröffentlichte Fassung hat sich geändert. Prüfe die Vorschau erneut.'],
  ['angebot-oeffentlich-fehler', 'Die öffentliche Freigabe konnte gerade nicht geändert werden.'],
  ['kursstart-gespeichert', 'Der gemeinsame Kursstart wurde gespeichert.'],
  ['kursstart-ungueltig', 'Wähle ein gültiges Datum ab heute.'],
  ['kursstart-konflikt', 'Der Starttermin wurde zwischenzeitlich geändert oder der Kurs wurde bereits geöffnet.'],
  ['zugang-gespeichert', 'Die Zugangsregeln wurden gespeichert.'],
  ['zugang-ungueltig', 'Prüfe den Einzelpreis oder die E-Mail-Adresse.'],
  ['zugang-fehler', 'Der Zugang konnte nicht aktualisiert werden.'],
  ['einzeln-freigeschaltet', 'Das Mitglied hat jetzt Zugriff auf diesen Lerninhalt.'],
  ['einzeln-entzogen', 'Die Einzelfreischaltung wurde entzogen.'],
  ['zugang-zeit-gespeichert', 'Der befristete Zugang wurde gespeichert.'],
  ['zugang-zeit-entzogen', 'Der befristete Zugang wurde entzogen.'],
  ['zugang-zeit-ungueltig', 'Prüfe Start- und Enddatum. Das Enddatum muss heute oder später liegen.'],
  ['zugang-zeit-mitglied-fehlt', 'Zu dieser E-Mail-Adresse wurde kein bestätigtes Mitgliedskonto gefunden.'],
  ['zugang-zeit-nicht-verfuegbar', 'Speichere zuerst einen Einzelpreis oder stelle den Lerninhalt auf Paketexklusivität.'],
  ['mitglied-fehlt', 'Prüfe die E-Mail-Adresse und den hinterlegten Einzelpreis.'],
  ['dupliziert','Der Lerninhalt wurde als neuer Entwurf dupliziert.'],
  ['vorlage-gespeichert','Die Kopie wurde als Vorlage gespeichert.'],
  ['kopie-fehler','Der Lerninhalt konnte nicht dupliziert werden.'],
  ['gespeichert', 'Der Entwurf wurde gespeichert.'],
  ['fassung-wiederhergestellt', 'Die Fassung wurde als neuer Entwurf übernommen. Der letzte gespeicherte Entwurf ist im Verlauf verfügbar.'],
  ['fassung-konflikt', 'Die Fassung konnte nicht übernommen werden. Prüfe den aktuellen Entwurf und den Versionsverlauf.'],
  ['fassung-fehler', 'Beim Wiederherstellen ist ein Fehler aufgetreten. Versuche es erneut.'],
  ['freigabe-geplant', 'Die gespeicherte Fassung ist zur Freigabe eingeplant.'],
  ['freigabe-aufgehoben', 'Die geplante Freigabe wurde aufgehoben.'],
  ['freigabe-datum', 'Gib ein gültiges Datum und eine Uhrzeit in der Zukunft ein.'],
  ['freigabe-zeitwahl', 'Wähle das erste oder zweite Auftreten der Uhrzeit bei der Zeitumstellung.'],
  ['freigabe-zeitwechsel', 'Diese Uhrzeit wird bei der Zeitumstellung übersprungen. Wähle eine andere Uhrzeit.'],
  ['freigabe-konflikt', 'Die Planung konnte nicht gespeichert werden. Prüfe die aktuelle Fassung und die Freigabeplanung.'],
  ['freigabe-fehler', 'Die Freigabeplanung konnte gerade nicht geändert werden.'],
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
  searchParams: Promise<{ meldung?: string | string[]; fassung?: string | string[]; vor?: string | string[]; pruefen?: string | string[]; termin?: string | string[]; zeitwahl?: string | string[]; vergleich?: string | string[] }>;
}) {
  const member = await requireCourseAdmin();
  const [{ slug }, { meldung, fassung, vor, pruefen, termin, zeitwahl, vergleich }] = await Promise.all([params, searchParams]);
  if (!isMaterialSlug(slug)) notFound();
  const comparisonLocation = readCourseComparisonLocation(vergleich);
  const [material, access, workbooks, schedule, audioChoices] = await Promise.all([
    getAdminMaterial(member, slug), getAdminCourseAccess(member, slug).catch(() => null),
    listLinkableWorkbooks(member, slug).catch(() => null),
    getMaterialReleaseSchedule(member, slug).catch(() => undefined), listCourseAudioChoices(member).catch(() => null)
  ]);
  if (!material) notFound();

  const publicOfferState = material.visible && !material.isTemplate
    ? await getPublicLearningOffer(slug)
      .then(offer => offer ? offer.listed ? 'listed' as const : 'link' as const : null)
      .catch(() => 'unavailable' as const) : null;
  const message = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  const retryTime = typeof meldung === 'string' && ['freigabe-datum', 'freigabe-zeitwahl', 'freigabe-zeitwechsel',
    'freigabe-konflikt', 'freigabe-fehler'].includes(meldung) ? readZurichLocalTimeInput(termin) : null;
  const action = changeMaterialVisibility.bind(null, slug, material.revision);
  const chapters = material.draft.chapters;
  const incomplete = chapters !== null && (!chapters.length || chapters.some(chapter => !chapter.lessons.length));
  const needsExercise = material.draft.workbook && !chapters?.some(chapter => chapter.lessons.some(lesson => lesson.exercise.trim()));
  const canPublish = !material.isTemplate && !incomplete && !needsExercise;
  const packageIds = access?.linked.map(link => link.package_id) ?? [];
  const packages = !material.isTemplate && packageIds.length
    ? await member.supabase.from('runa_membership_packages').select('name')
      .eq('listed', true).in('id', packageIds).order('name')
    : null;
  const packageNames = (packages?.data ?? []).map(row => row.name);
  const { coverImage, audience, prerequisites } = material.draft.details;
  const hasCourseMedia = coursePageMediaReferences(material.draft.details).length > 0 ||
    Boolean(chapters && (courseFileReferences(chapters).length > 0 || courseImageReferences(chapters).length > 0));
  const mediaCheck = pruefen === 'medien'
    ? await checkCourseMedia(member, chapters, { includeImages: true, coursePage: material.draft.details }).catch(() => null)
    : undefined;


  return (
    <section className={styles.members}>
      <a href={material.isTemplate ? '/admin/kursmaterial?ansicht=vorlagen' : '/admin/kursmaterial'}>Runa Lernwelt verwalten</a>
      <h1>{material.draft.title}</h1>
      {material.isTemplate && <p>Vorlage</p>}

      {message && <p className={styles.notice} role="status">{message}</p>}

      {!material.isTemplate && <CourseAccessForm slug={slug} access={access} published={material.published !== null} />}

      <section className={styles.profile} aria-labelledby="material-draft">
        <h2 id="material-draft">{material.isTemplate ? 'Vorlage bearbeiten' : 'Entwurf bearbeiten'}</h2>
        <MaterialDraftForm
          key={`${slug}-${material.revision}`}
          recoveryMemberId={member.user.id}
          slug={slug}
          revision={material.revision}
          content={material.draft}
          limits={materialLimits}
          workbooks={workbooks}
          audioChoices={audioChoices}
        />
      </section>

      <section className={styles.profile} aria-labelledby="material-preview">
        <h2 id="material-preview">{material.isTemplate ? 'Gespeicherte Vorlage' : 'Gespeicherter Entwurf'}</h2>
        {material.draft.workbook && chapters?.some(chapter => chapter.lessons.length > 0) && (
          <p><a href={`/admin/kursmaterial/${slug}/druckvorschau`} target="_blank" rel="noopener">
            Gespeichertes Arbeitsbuch in neuem Tab als Druckvorschau öffnen
          </a></p>
        )}
        {chapters?.some(chapter => chapter.lessons.length > 0) && (
          <p><a href={`/admin/kursmaterial/${slug}/lernvorschau`} target="_blank" rel="noopener">
            Lektionsvorschau des Entwurfs öffnen
          </a></p>
        )}
        {material.visible && material.published?.chapters?.some(chapter => chapter.lessons.length > 0) && (
          <p><a href={`/admin/kursmaterial/${slug}/lernvorschau?quelle=veroeffentlicht`} target="_blank" rel="noopener">
            Lektionsvorschau der veröffentlichten Fassung öffnen
          </a></p>
        )}
        {chapters?.some(chapter => chapter.lessons.length > 0) && <p>
          <a href={`/admin/kursmaterial/${slug}/abschlussvorschau`} target="_blank" rel="noopener">Abschlussübersicht als Muster ansehen</a>
        </p>}
        <CourseDraftReview chapters={chapters} audioChoices={audioChoices} slug={slug} workbook={material.draft.workbook} />
        {(hasCourseMedia || mediaCheck !== undefined) && <section id="medienpruefung" aria-labelledby="medienpruefung-titel">
          <h3 id="medienpruefung-titel">Medienprüfung</h3>
          <p>Prüfe die Dateiverweise der Kursseite und Lektionen auf Einträge in der Medienbibliothek.</p>
          <p><a href={`/admin/kursmaterial/${slug}?pruefen=medien#medienpruefung`}>
            {mediaCheck === undefined ? 'Dateiverweise prüfen' : 'Dateiverweise erneut prüfen'}
          </a></p>
          {mediaCheck === null && <p role="alert">Die Medienprüfung konnte gerade nicht abgeschlossen werden.</p>}
          {mediaCheck && (mediaCheck.checked === 0 ? <p>Diese Fassung enthält keine Dateiverweise auf die Medienbibliothek.</p>
            : mediaCheck.missing.length === 0 ? <p role="status">Alle geprüften Dateien sind in der Medienbibliothek registriert ({mediaCheck.checked}).</p>
            : <>
              <p role="status">{mediaCheck.missing.length} von {mediaCheck.checked} Dateiverweisen fehlen in der Medienbibliothek.</p>
              <p><a href="#dateiverweise-ersetzen">Dateiverweise im Entwurf ersetzen</a></p>
              <ul>
                {mediaCheck.missing.map(file => {
                  const label = file.usages[0]?.label ?? file.pageFields.map(field => coursePageMediaLabels[field]).join(', ');
                  return <li key={`${file.type}:${file.url}`}>
                    <strong>{file.type} · {label}</strong>{' '}
                    <CourseMediaReplacementLink kind={file.kind} url={file.url} label={label} />
                    <ul>{file.pageFields.map(field => <li key={field}>
                      <a href={`#${coursePageMediaAnchor(field)}`}>{coursePageMediaLabels[field]} der Kursseite bearbeiten</a>
                    </li>)}{file.usages.map(usage => <li key={usage.blockId}>
                      <a href={`/admin/kursmaterial/${slug}/lernvorschau?lektion=${encodeURIComponent(usage.lessonId)}`}>
                        {usage.chapter} · {usage.lesson}
                      </a> · {usage.label}{' · '}<a href={`#${courseEditorAnchor('block', usage.blockId)}`}>Im Editor öffnen</a>
                    </li>)}</ul>
                  </li>;
                })}
              </ul>
            </>)}
        </section>}
        {!material.isTemplate && <details className={styles.savedPreview}>
          <summary>Angebot aus Mitgliedersicht prüfen</summary>
          <div className={styles.card}>
            <h3>{material.draft.title}</h3>
            {material.draft.workbook && <p>Digitales Arbeitsbuch</p>}
            {material.draft.summary && <p>{material.draft.summary}</p>}
            <CoursePresentation details={{ coverImage, audience, prerequisites }} />
            <CourseOfferDetails details={material.draft.details} heading="h4" />
            <CourseLessonSample details={material.draft.details} heading="h4" />
            {!access || packages?.error
              ? <p role="status">Die Zugangsregeln konnten nicht vollständig geladen werden.</p>
              : <>
                <h4>Zugang</h4>
                {access.rule?.package_only && !packageNames.length && (
                  <p>Das Angebot ist paketgebunden. Derzeit ist kein verknüpftes Paket im Mitgliederbereich gelistet.</p>
                )}
                {!access.rule?.package_only && !access.rule?.price_rappen
                  ? <p>Kostenlos für Mitglieder</p>
                  : <CourseOffer slug={slug} price={access.rule?.price_rappen ?? 0}
                    packageOnly={access.rule?.package_only ?? false} packageNames={packageNames} preview />}
              </>}
          </div>
        </details>}
        {!material.isTemplate && material.visible && material.published && material.publishedAt && (
          <PublicLearningOfferReview slug={slug} published={material.published}
            publishedAt={material.publishedAt} state={publicOfferState} />
        )}
        <details className={styles.savedPreview}>
          <summary>Entwurf ansehen</summary>
          <MaterialPreview slug={slug} content={material.draft} workbooks={workbooks} audioChoices={audioChoices} />
        </details>

        {material.visible && material.publishedAt && (
          <p>Die aktive Fassung wurde am {dateFormatter.format(new Date(material.publishedAt))} veröffentlicht.</p>
        )}
        {material.hasUnpublishedChanges && material.visible && (
          <p>Mitglieder sehen die zuletzt veröffentlichte Fassung.</p>
        )}

        {material.published && material.hasUnpublishedChanges && (
          <CourseVersionChanges heading="Änderungen gegenüber der veröffentlichten Fassung"
            previous={material.published} current={material.draft} slug={slug}
            previousSource={material.visible ? 'veroeffentlicht' : undefined}
            comparison="freigabe" location={comparisonLocation} />
        )}

        {canPublish && (!material.visible || material.hasUnpublishedChanges) &&
          <CourseProgressImpact previous={material.publishedCurriculum} current={material.draftCurriculum} />}

        {!material.isTemplate && incomplete && <p>Für die Freigabe brauchst du mindestens ein Kapitel und in jedem Kapitel eine Lektion.</p>}
        {!material.isTemplate && needsExercise && <p>Füge vor der Veröffentlichung mindestens eine Praxisübung hinzu.</p>}
        {schedule && <p>Eine sofortige Veröffentlichung oder das Ausblenden hebt die geplante Freigabe auf.</p>}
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
          <form action={duplicateMaterial.bind(null, slug, crypto.randomUUID(), material.revision, false)}>
            <button type="submit" className={styles.secondary}>
              {material.isTemplate ? 'Neuen Entwurf aus Vorlage erstellen' : 'Gespeicherten Inhalt duplizieren'}
            </button>
          </form>
          <form action={duplicateMaterial.bind(null, slug, crypto.randomUUID(), material.revision, true)}>
            <button type="submit" className={styles.secondary}>{material.isTemplate ? 'Vorlage duplizieren' : 'Als Vorlage kopieren'}</button>
          </form>
          {material.visible && <a href={`/mitglieder/kursmaterial/${slug}`}>Aktive Fassung ansehen</a>}
          {material.visible && material.published?.chapters?.some(chapter => chapter.lessons.length > 0) &&
            <a href={`/admin/kursmaterial/${slug}/fortschritt`}>Kursfortschritt ansehen</a>}
          {material.visible && material.published?.workbook && <a href={`/mitglieder/kursmaterial/${slug}/druckansicht`}>Druckansicht der aktiven Fassung</a>}
        </div>
      </section>
      {!material.isTemplate && <MaterialReleaseSchedule member={member} slug={slug} revision={material.revision}
        canSchedule={canPublish} schedule={schedule} draft={material.draft}
        visiblePublication={material.visible ? material.published : null}
        draftCurriculum={material.draftCurriculum} publishedCurriculum={material.publishedCurriculum}
        retryTime={retryTime} retryChoice={zeitwahl === 'first' || zeitwahl === 'second' ? zeitwahl : undefined}
        comparisonLocation={comparisonLocation} />}
      <MaterialHistory member={member} slug={slug} revision={material.revision} draft={material.draft}
        before={readMaterialVersionId(vor)} selectedId={readMaterialVersionId(fassung)} scheduledVersionId={schedule && !schedule.failed_at ? schedule.version_id : undefined}
        workbooks={workbooks} audioChoices={audioChoices} comparisonLocation={comparisonLocation} />
    </section>
  );
}
