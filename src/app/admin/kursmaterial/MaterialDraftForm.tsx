'use client';

import { useActionState, useId, useState } from 'react';

import { useCourseDraftRecovery } from '../../../hooks/useCourseDraftRecovery';
import { useUnsavedChanges } from '../../../hooks/useUnsavedChanges';
import MediaPicker from '../../../components/MediaPicker';
import { replaceCourseAudio, replaceCourseDraftFile } from '../../../lib/course-media-references';
import { readCourseDraftBackup, writeCourseDraftBackup, type StoredDraft } from '../../../lib/course-draft-recovery';
import { coursePageMediaAnchor } from './course-editor-anchors';
import { courseCurriculumByteLimit, courseCurriculumBytes, courseLink } from '../../../lib/course-curriculum';
import { courseDetailLimits, courseOfferHighlightLimits, readCourseOfferHighlights, type CourseDetails } from '../../../lib/course-details';
import type { LinkableWorkbook, MaterialContent } from '../../../lib/runa-courses';
import type { CourseAudioChoice } from '../../../lib/runa-audio';
import styles from '../../mitglieder/members.module.css';
import { saveMaterial, type SaveMaterialState } from './actions';
import CourseMediaReplacement from './CourseMediaReplacement';
import CourseOutlineEditor from './CourseOutlineEditor';
import CourseStarterPicker from './CourseStarterPicker';
import CourseDraftStorage from './CourseDraftStorage';
import CourseBackupText from './CourseBackupText';
import MaterialPreview from './MaterialPreview';

const initialState: SaveMaterialState = { error: null };

export default function MaterialDraftForm({
  slug,
  revision,
  content,
  limits,
  recoveryMemberId,
  workbooks, audioChoices,
  asTemplate = false
}: {
  slug: string;
  revision: number | null;
  content: MaterialContent;
  limits: Record<'title' | 'summary' | 'text', number>;
  recoveryMemberId?: string;
  workbooks: LinkableWorkbook[] | null;
  audioChoices: CourseAudioChoice[] | null;
  asTemplate?: boolean;
}) {
  const [draft, setDraft] = useState(content);
  const [showPreview, setShowPreview] = useState(false);
  const [starterAdded, setStarterAdded] = useState(false);
  const [backupDraft, setBackupDraft] = useState<StoredDraft | null>(null);
  const [backupError, setBackupError] = useState('');
  const [readingBackup, setReadingBackup] = useState(false);
  const previewId = useId();
  const offerFieldsId = useId();
  const storageId = useId();
  const backupId = useId();
  const serializedCurriculum = draft.chapters ? JSON.stringify(draft.chapters) : '';
  const curriculumBytes = courseCurriculumBytes(serializedCurriculum);
  const nearStorageLimit = curriculumBytes >= courseCurriculumByteLimit * 0.8;
  const overStorageLimit = curriculumBytes > courseCurriculumByteLimit;
  const highlightsHint = `${offerFieldsId}-highlights-hint`;
  const highlightsInvalid = !readCourseOfferHighlights(draft.details.offerHighlights ?? '');
  const highlightsMessage = `Bis zu ${courseOfferHighlightLimits.count} Leistungen mit je ${courseOfferHighlightLimits.line} Zeichen. Erfasse eine Leistung pro Zeile.`;
  const sampleLessons = draft.chapters?.flatMap(chapter => chapter.lessons).filter(lesson => lesson.text.trim()) ?? [];
  const [state, action, pending] = useActionState(saveMaterial.bind(null, slug, revision, asTemplate), initialState);
  const changed = JSON.stringify(draft) !== JSON.stringify(content);
  const { recovery, storage, clearRecovery } = useCourseDraftRecovery(
    recoveryMemberId && revision !== null ? { memberId: recoveryMemberId, slug, revision } : null,
    draft, changed
  );
  useUnsavedChanges({ hasChanges:changed, saving:pending });

  function downloadDraftBackup() {
    if (revision === null) return;
    const blob = new Blob([writeCourseDraftBackup(slug, revision, draft)], { type: 'application/json' });
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = `runa-kursentwurf-${slug}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  function updateDetail(field: keyof CourseDetails, value: string) {
    setDraft(current => ({ ...current, details: { ...current.details, [field]: value } }));
  }

  return (
    <form action={action} onSubmit={event => {
      if (!overStorageLimit) return;
      event.preventDefault();
      document.getElementById(storageId)?.focus();
    }}>
      {recovery && <div className={styles.notice}>
        <p>In diesem Tab gibt es ungespeicherte Eingaben zu dieser Entwurfsfassung.</p>
        <div className={styles.materialActions}>
          <button type="button" className={styles.secondary} disabled={changed || pending} onClick={() => {
            setDraft(recovery);
            clearRecovery();
          }}>Eingaben wiederherstellen</button>
          <button type="button" className={styles.secondary} disabled={pending}
            onClick={clearRecovery}>Zwischenspeicher verwerfen</button>
        </div>
      </div>}
      {overStorageLimit && <p className={styles.notice}>
        Der Entwurf ist zu gross zum Speichern. <a href={`#${storageId}`}>Speicherbelegung und umfangreichste Lektionen ansehen</a>
      </p>}
      {draft.chapters && <label>
        Lernformat
        <select name="format" value={draft.workbook ? 'workbook' : 'lesson'} onChange={event => {
          const workbook = event.target.value === 'workbook';
          setDraft(current => ({ ...current, workbook }));
        }}>
          <option value="lesson">Kurs</option>
          <option value="workbook">Arbeitsbuch</option>
        </select>
      </label>}
      {draft.workbook && <p>Füge mindestens eine Praxisübung hinzu. In der Druckansicht erscheint unter jeder Übung Platz für handschriftliche Antworten.</p>}
      <label>
        <span>Titel</span>
        <input name="title" value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} maxLength={limits.title} required />
      </label>
      <label>
        <span>Kurzbeschreibung</span>
        <textarea name="summary" rows={2} value={draft.summary} onChange={event => setDraft({ ...draft, summary: event.target.value })} maxLength={limits.summary} />
      </label>
      <details className={styles.savedPreview} open={Object.keys(content.details).length > 0}>
        <summary>Titelbild und Details</summary>
        <div id={coursePageMediaAnchor('coverImage')} className={styles.coursePageMediaField} tabIndex={-1}>
          <p>Titelbild</p>
          <input type="hidden" name="coverImage" value={draft.details.coverImage ?? ''} />
          <MediaPicker value={draft.details.coverImage ?? ''} onChange={value => updateDetail('coverImage', value)} disabled={pending} />
          {draft.details.coverImage && <button type="button" className={styles.secondary} onClick={() => updateDetail('coverImage', '')}>
            Titelbild entfernen
          </button>}
        </div>
        <label>
          Zielgruppe
          <textarea name="audience" rows={2} value={draft.details.audience ?? ''} maxLength={courseDetailLimits.audience}
            onChange={event => updateDetail('audience', event.target.value)} />
        </label>
        <label>
          Voraussetzungen
          <textarea name="prerequisites" rows={2} value={draft.details.prerequisites ?? ''} maxLength={courseDetailLimits.prerequisites}
            onChange={event => updateDetail('prerequisites', event.target.value)} />
        </label>
        <div id={coursePageMediaAnchor('introVideo')} className={styles.coursePageMediaField} tabIndex={-1}>
          <label>
            Einführungsvideo
            <input name="introVideo" value={draft.details.introVideo ?? ''} maxLength={courseDetailLimits.introVideo}
              onChange={event => updateDetail('introVideo', event.target.value)} aria-describedby="course-video-help" />
          </label>
          <p id="course-video-help">Wähle ein MP4-Video aus der Medienbibliothek oder füge einen HTTPS-Videolink ein.</p>
          <MediaPicker kind="video" value={draft.details.introVideo ?? ''}
            onChange={value => updateDetail('introVideo', value)} disabled={pending} />
        </div>
        {draft.chapters && !draft.workbook && (workbooks === null ? (
          <>
            <input type="hidden" name="linkedWorkbook" value={draft.details.linkedWorkbook ?? ''} />
            <p role="status">Arbeitsbücher können gerade nicht ausgewählt werden.</p>
          </>
        ) : (
          <label>
            Begleitendes Arbeitsbuch
            <select name="linkedWorkbook" value={draft.details.linkedWorkbook ?? ''}
              onChange={event => updateDetail('linkedWorkbook', event.target.value)}>
              <option value="">Kein Arbeitsbuch</option>
              {draft.details.linkedWorkbook && !workbooks.some(workbook => workbook.slug === draft.details.linkedWorkbook) &&
                <option value={draft.details.linkedWorkbook}>Bisheriges Arbeitsbuch</option>}
              {workbooks.map(workbook => <option key={workbook.slug} value={workbook.slug}>{workbook.title}</option>)}
            </select>
          </label>
        ))}
      </details>
      <details className={styles.savedPreview} open={Boolean(content.details.offerHighlights || content.details.offerFlow)}
        onInvalidCapture={event => { event.currentTarget.open = true; }}>
        <summary>Leistungen und Ablauf auf der Angebotsseite</summary>
        <div>
          <label htmlFor={`${offerFieldsId}-highlights`}>Was du erhältst</label>
          <textarea id={`${offerFieldsId}-highlights`} name="offerHighlights" rows={4} value={draft.details.offerHighlights ?? ''} maxLength={courseDetailLimits.offerHighlights}
            aria-describedby={highlightsHint} aria-invalid={highlightsInvalid || undefined}
            ref={field => { field?.setCustomValidity(highlightsInvalid ? highlightsMessage : ''); }}
            onChange={event => updateDetail('offerHighlights', event.target.value)} />
        </div>
        <p id={highlightsHint}>{highlightsMessage}</p>
        <div>
          <label htmlFor={`${offerFieldsId}-flow`}>So läuft es ab</label>
          <textarea id={`${offerFieldsId}-flow`} name="offerFlow" rows={5} value={draft.details.offerFlow ?? ''} maxLength={courseDetailLimits.offerFlow}
            onChange={event => updateDetail('offerFlow', event.target.value)} />
        </div>
      </details>
      {draft.chapters && <details className={styles.savedPreview} open={Boolean(content.details.previewTitle)}
        onInvalidCapture={event => { event.currentTarget.open = true; }}>
        <summary>Lektionsprobe vor der Freischaltung</summary>
        <p>Die veröffentlichte Probe ist für angemeldete Mitglieder sichtbar, die den Kurs noch nicht freigeschaltet haben.</p>
        {sampleLessons.length > 0 && !draft.details.previewTitle && !draft.details.previewText && <label>
          Titel und Text aus Lektion übernehmen
          <select value="" disabled={pending} onChange={event => {
            const lesson = sampleLessons.find(item => item.id === event.target.value);
            if (lesson) setDraft(current => ({ ...current, details: { ...current.details,
              previewTitle: lesson.title, previewText: lesson.text } }));
          }}>
            <option value="">Lektion auswählen</option>
            {sampleLessons.map(lesson => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}
          </select>
        </label>}
        <label>
          Titel der Probe
          <input name="previewTitle" value={draft.details.previewTitle ?? ''} maxLength={courseDetailLimits.previewTitle}
            onChange={event => updateDetail('previewTitle', event.target.value)}
            required={Boolean(draft.details.previewText?.trim())} />
        </label>
        <label>
          Text der Probe
          <textarea name="previewText" rows={5} value={draft.details.previewText ?? ''} maxLength={courseDetailLimits.previewText}
            onChange={event => updateDetail('previewText', event.target.value)}
            required={Boolean(draft.details.previewTitle?.trim())} />
        </label>
        {(draft.details.previewTitle || draft.details.previewText) && <button type="button" className={styles.secondary}
          disabled={pending} onClick={() => setDraft(current => ({ ...current, details: { ...current.details,
            previewTitle: '', previewText: '' } }))}>Lektionsprobe entfernen</button>}
      </details>}
      <label>
        <span>{draft.chapters ? 'Einführung und Lernziele' : 'Inhalt'}</span>
        <textarea name="text" rows={9} value={draft.text} onChange={event => setDraft({ ...draft, text: event.target.value })} maxLength={limits.text} required />
      </label>
      <input type="hidden" name="curriculum" value={serializedCurriculum} />
      {draft.chapters?.length === 0 && <CourseStarterPicker key={draft.workbook ? 'workbook' : 'course'}
        workbook={draft.workbook} disabled={pending} onApply={chapters => {
          setDraft(current => current.chapters?.length === 0 ? { ...current, chapters } : current);
          setStarterAdded(true);
        }} />}
      <div role="status">{starterAdded && draft.chapters && draft.chapters.length > 0 &&
        'Gliederung eingefügt. Die Kapitel, Lektionen und Übungen lassen sich unten bearbeiten.'}</div>
      <CourseMediaReplacement chapters={draft.chapters ?? []} coursePage={draft.details} disabled={pending} audioChoices={audioChoices}
        onReplace={(source, replacement) => setDraft(current => source.kind === 'audio'
          ? current.chapters ? { ...current, chapters: replaceCourseAudio(current.chapters, source.audioId, replacement) } : current
          : { ...current, ...replaceCourseDraftFile(current.chapters, current.details, source, replacement) })} />
      {draft.chapters ? (
        <CourseOutlineEditor slug={slug} chapters={draft.chapters} audioChoices={audioChoices} workbook={draft.workbook} saving={pending}
          onChange={chapters => setDraft(current => ({ ...current, chapters }))} />
      ) : (
        <button type="button" className={styles.secondary} onClick={() => setDraft(current => ({ ...current, chapters: [] }))}>
          In Kurs oder Arbeitsbuch umwandeln
        </button>
      )}
      <div role="status">
        {changed && !pending && <p className={styles.notice}>Du hast ungespeicherte Änderungen.{storage === 'stored' && ' Eine Kopie liegt in diesem Browser-Tab.'}
          {storage === 'failed' && <> Die automatische Kopie im Browser-Tab ist fehlgeschlagen.{' '}
            <a href={`#${backupId}`} onClick={() => {
              const backup = document.getElementById(backupId);
              if (backup instanceof HTMLDetailsElement) backup.open = true;
            }}>Zur Sicherungsdatei</a>
          </>}</p>}
      </div>
      {draft.chapters && nearStorageLimit && <CourseDraftStorage id={storageId} chapters={draft.chapters} bytes={curriculumBytes} />}
      <div className={styles.materialActions}>
        <button type="submit" className={styles.primary} disabled={pending || overStorageLimit}
          aria-describedby={overStorageLimit ? storageId : undefined}>
          {pending ? 'Wird gespeichert …' : 'Entwurf speichern'}
        </button>
        <button type="button" className={styles.secondary} aria-expanded={showPreview} aria-controls={previewId}
          onClick={() => setShowPreview(current => !current)}>
          {showPreview ? 'Vorschau schliessen' : 'Aktuelle Eingaben ansehen'}
        </button>
      </div>
      {revision !== null && <details id={backupId} className={styles.savedPreview}>
        <summary>Sicherung des Kursentwurfs</summary>
        <p>Sicherungen desselben Kurses kannst du hier öffnen. Vollständig übernehmen kannst du Eingaben aus der aktuellen Entwurfsfassung.</p>
        <button type="button" className={styles.secondary} onClick={downloadDraftBackup}>
          Sicherungsdatei herunterladen
        </button>
        <label>
          Sicherungsdatei öffnen
          <input type="file" accept=".json,application/json" disabled={pending || readingBackup} onChange={async event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (!file) return;
            setBackupDraft(null);
            setBackupError('');
            setReadingBackup(true);
            try {
              const backup = file.size <= 8_000_000 ? readCourseDraftBackup(await file.text(), slug) : null;
              if (backup) setBackupDraft(backup);
              else setBackupError('Die Datei ist zu gross, ungültig oder gehört zu einem anderen Kurs.');
            } catch {
              setBackupError('Die Sicherungsdatei konnte nicht gelesen werden.');
            } finally {
              setReadingBackup(false);
            }
          }} />
        </label>
        {backupError && <p role="alert">{backupError}</p>}
        {backupDraft && <>
          {backupDraft.revision !== revision && <section key={backupDraft.revision} aria-label="Texte aus der Sicherungsdatei">
            <p>Diese Sicherung stammt aus Fassung {backupDraft.revision}. Kopiere bei Bedarf einzelne Texte in den aktuellen Entwurf.</p>
            <h3>Kurstexte</h3>
            <CourseBackupText label="Kurstitel" text={backupDraft.content.title} />
            <CourseBackupText label="Kurzbeschreibung" text={backupDraft.content.summary} />
            <CourseBackupText label="Haupttext" text={backupDraft.content.text} />
            {backupDraft.content.chapters?.map(chapter => <details className={styles.savedPreview} key={chapter.id}>
              <summary>{chapter.title || 'Kapitel ohne Titel'}</summary>
              {chapter.lessons.map(lesson => <section key={lesson.id}>
                <h4>{lesson.title || 'Lektion ohne Titel'}</h4>
                <CourseBackupText label="Lektionstext" text={lesson.text} />
                <CourseBackupText label="Praxisübung" text={lesson.exercise} />
              </section>)}
            </details>)}
          </section>}
          <div className={styles.materialActions}>
            {backupDraft.revision === revision && <>
              <p>{changed || recovery ? 'Schliesse die aktuellen Änderungen oder die Wiederherstellung im Tab zuerst ab.' : 'Sicherungsdatei bereit.'}</p>
              <button type="button" className={styles.secondary} disabled={changed || pending || Boolean(recovery)} onClick={() => {
                setDraft(backupDraft.content);
                setBackupDraft(null);
              }}>Eingaben aus Sicherung übernehmen</button>
            </>}
            <button type="button" className={styles.secondary} onClick={() => setBackupDraft(null)}>Sicherung schliessen</button>
          </div>
        </>}
      </details>}
      <section id={previewId} hidden={!showPreview} aria-labelledby={`${previewId}-heading`}>
        {showPreview && <>
          <h3 id={`${previewId}-heading`}>Vorschau der aktuellen Eingaben</h3>
          <p>Zum Übernehmen in den gespeicherten Entwurf wähle «Entwurf speichern».</p>
          <MaterialPreview
            content={{ ...draft, details: { ...draft.details,
              introVideo: courseLink(draft.details.introVideo) ? draft.details.introVideo : undefined } }}
            workbooks={workbooks} audioChoices={audioChoices} />
        </>}
      </section>
      {state.error && <p className={styles.notice} role="alert">{state.error}</p>}
      {state.conflict && revision !== null && <div className={styles.materialActions}>
        <button type="button" className={styles.secondary} onClick={downloadDraftBackup}>
          Eigene Eingaben sichern
        </button>
        <a className={styles.secondary} href={`/admin/kursmaterial/${slug}`} target="_blank" rel="noopener">
          Aktuelle Fassung in neuem Tab öffnen
        </a>
      </div>}
    </form>
  );
}
