'use client';

import { useState, useTransition } from 'react';
import { courseBlockKinds, courseLimits, type CourseChapter, type CourseLesson } from '../../../lib/course-curriculum';
import type { CourseLessonSource } from '../../../lib/runa-courses';
import { createTextSearch } from '../../../lib/search-text';
import styles from '../../mitglieder/members.module.css';
import { readLessonImportChapters, readLessonImportSources } from './actions';

export type CourseImportSummary = { kind: 'chapter' | 'lesson'; id: string; count: number; canUndo: boolean };
type ImportResult = { ok: true } | { error: string };

export default function CourseLessonImport({ slug, targets, saving, onImportLessons, onImportChapter, imported, onUndo, onJump }: {
  slug: string;
  targets: CourseChapter[];
  saving: boolean;
  onImportLessons: (lessons: CourseLesson[], target: CourseChapter, beforeId: string) => ImportResult;
  onImportChapter: (chapter: CourseChapter, beforeId: string) => ImportResult;
  imported: CourseImportSummary | null;
  onUndo: () => boolean;
  onJump: (kind: CourseImportSummary['kind'], id: string) => void;
}) {
  const [sources, setSources] = useState<CourseLessonSource[] | null>(null);
  const [sourceSearch, setSourceSearch] = useState('');
  const [sourceSlug, setSourceSlug] = useState('');
  const [sourceChapters, setSourceChapters] = useState<CourseChapter[] | null>(null);
  const [selection, setSelection] = useState('');
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);
  const [targetId, setTargetId] = useState('');
  const [beforeId, setBeforeId] = useState('');
  const [undone, setUndone] = useState(false);
  const [error, setError] = useState('');
  const [importError, setImportError] = useState('');
  const [loading, startLoading] = useTransition();
  const disabled = saving || loading;

  const populatedChapters = sourceChapters?.filter(chapter => chapter.lessons.length > 0) ?? [];
  const chapter = populatedChapters.find(item => item.id === selection);
  const sourceLessons = populatedChapters.flatMap(item => item.lessons);
  const multiple = selection === 'mehrere-lektionen';
  const selectedLessons = sourceLessons.filter(item => multiple ? selectedLessonIds.includes(item.id) : item.id === selection);
  const lesson = multiple ? null : selectedLessons[0];
  const target = targets.find(item => item.id === targetId && item.lessons.length < courseLimits.lessonsPerChapter);
  const positions = chapter ? targets : selectedLessons.length && target ? target.lessons : [];
  const insertionPoint = positions.some(item => item.id === beforeId) ? beforeId : '';
  const availableSources = sources?.filter(source => source.slug !== slug);
  const matchesSource = createTextSearch(sourceSearch);
  const matchingSources = availableSources?.filter(source => matchesSource(source.title));
  const selectedSourceOutsideSearch = availableSources?.find(source => source.slug === sourceSlug && !matchesSource(source.title));
  const remainingLessons = courseLimits.lessons - targets.reduce((total, item) => total + item.lessons.length, 0);
  const canImportLesson = remainingLessons > 0 && targets.some(item => item.lessons.length < courseLimits.lessonsPerChapter);
  const canImportChapter = remainingLessons > 0 && targets.length < courseLimits.chapters;
  const canImport = canImportLesson || canImportChapter;
  const capacity = target ? Math.min(remainingLessons, courseLimits.lessonsPerChapter - target.lessons.length) : 0;
  const exceedsCapacity = Boolean(target && selectedLessons.length > capacity);
  const canImportSelection = chapter
    ? canImportChapter && chapter.lessons.length <= remainingLessons
    : Boolean(target && canImportLesson && selectedLessons.length && !exceedsCapacity);
  const previewLessons = chapter?.lessons ?? (multiple ? selectedLessons : []);

  function loadSources() {
    setError('');
    startLoading(async () => {
      try {
        setSources(await readLessonImportSources());
      } catch {
        setError('Die Kursentwürfe konnten gerade nicht geladen werden.');
      }
    });
  }

  function selectSource(value: string) {
    setSourceSlug(value);
    setSourceChapters(null);
    setSelection('');
    setSelectedLessonIds([]);
    setBeforeId('');
    setImportError('');
    setError('');
    if (!value) return;
    startLoading(async () => {
      try {
        setSourceChapters(await readLessonImportChapters(value) ?? []);
      } catch {
        setError('Die Kapitel und Lektionen konnten gerade nicht geladen werden.');
      }
    });
  }

  function importSelection() {
    if (!canImportSelection) return;
    setImportError('');
    const result = chapter ? onImportChapter(chapter, insertionPoint)
      : target ? onImportLessons(selectedLessons, target, insertionPoint) : null;
    if (!result) return;
    if ('error' in result) {
      setImportError(result.error);
      return;
    }
    setUndone(false);
    setSelection('');
    setSelectedLessonIds([]);
    setBeforeId('');
  }

  return <details className={styles.savedPreview} onToggle={event => {
    if (event.currentTarget.open && canImport && !sources && !disabled && !error) loadSources();
  }}>
    <summary>Kapitel oder Lektion aus anderem Entwurf übernehmen</summary>
    {!canImport && <p>Im Kurs ist kein Platz für eine weitere Lektion.</p>}
    {canImport && availableSources && (availableSources.length ? <>
      {availableSources.length > 1 && <label>
        Quellentwurf suchen
        <input type="search" value={sourceSearch} onChange={event => setSourceSearch(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault();
          }} />
      </label>}
      <label>
        Quellentwurf
        <select value={sourceSlug} disabled={disabled} onChange={event => selectSource(event.target.value)}>
          <option value="">Entwurf auswählen</option>
          {selectedSourceOutsideSearch && <optgroup label="Ausgewählter Entwurf">
            <option value={selectedSourceOutsideSearch.slug}>
              {selectedSourceOutsideSearch.title}{selectedSourceOutsideSearch.is_template ? ' (Vorlage)' : ''}
            </option>
          </optgroup>}
          {matchingSources?.map(source => <option key={source.slug} value={source.slug}>
            {source.title}{source.is_template ? ' (Vorlage)' : ''}
          </option>)}
        </select>
      </label>
      {sourceSearch.trim() && <p role="status">
        {matchingSources?.length
          ? `${matchingSources.length} von ${availableSources.length} Quellentwürfen`
          : 'Keine passenden Quellentwürfe.'}
      </p>}
    </> : <p>Es gibt keine weiteren Entwürfe mit Kursaufbau.</p>)}
    {canImport && sourceChapters && (populatedChapters.length ? <>
      <label>
        Inhalt zum Übernehmen
        <select value={selection} disabled={disabled} onChange={event => {
          setSelection(event.target.value);
          setSelectedLessonIds([]);
          setBeforeId('');
          setImportError('');
        }}>
          <option value="">Kapitel oder Lektion auswählen</option>
          {canImportLesson && sourceLessons.length > 1 && <option value="mehrere-lektionen">Mehrere Lektionen auswählen</option>}
          {canImportChapter && <optgroup label="Ganze Kapitel">
            {populatedChapters.map(item => <option key={item.id} value={item.id} disabled={item.lessons.length > remainingLessons}>
              {item.title} · {item.lessons.length} {item.lessons.length === 1 ? 'Lektion' : 'Lektionen'}
              {item.lessons.length > remainingLessons ? ' (zu viele Lektionen)' : ''}
            </option>)}
          </optgroup>}
          {canImportLesson && populatedChapters.map(item => <optgroup key={item.id} label={`Lektionen in «${item.title}»`}>
            {item.lessons.map(entry => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
          </optgroup>)}
        </select>
      </label>
      {multiple && <div>
        {populatedChapters.map(item => <fieldset key={item.id} className={styles.courseOutlineEditor}>
          <legend>{item.title}</legend>
          {item.lessons.map(entry => <label key={entry.id} className={styles.memberConsent}>
            <input type="checkbox" checked={selectedLessonIds.includes(entry.id)} disabled={disabled}
              onChange={event => {
                const checked = event.target.checked;
                setSelectedLessonIds(current => checked ? [...current, entry.id] : current.filter(id => id !== entry.id));
                setImportError('');
              }} />
            {entry.title}
          </label>)}
        </fieldset>)}
        <p role="status">{selectedLessons.length === 1 ? '1 Lektion ausgewählt' : `${selectedLessons.length} Lektionen ausgewählt`}</p>
      </div>}
      {previewLessons.length > 0 && <details key={chapter?.id ?? 'auswahl'} className={styles.savedPreview}>
        <summary>{chapter ? 'Vorschau des Kapitels' : 'Vorschau der gewählten Lektionen'}</summary>
        <ol>{previewLessons.map(entry => <li key={entry.id}>
          <details className={styles.savedPreview}>
            <summary>{entry.title}</summary>
            <LessonImportPreview lesson={entry} />
          </details>
        </li>)}</ol>
      </details>}
      {lesson && <details key={lesson.id} className={styles.savedPreview}>
        <summary>Vorschau der Lektion</summary>
        <LessonImportPreview lesson={lesson} />
      </details>}
      {!chapter && canImportLesson && <label>
        Zielkapitel
        <select value={target?.id ?? ''} disabled={disabled} onChange={event => {
          setTargetId(event.target.value);
          setBeforeId('');
        }}>
          <option value="">Kapitel auswählen</option>
          {targets.map((chapter, index) => <option key={chapter.id} value={chapter.id}
            disabled={chapter.lessons.length >= courseLimits.lessonsPerChapter}>
            {chapter.title.trim() ? `Kapitel ${index + 1} · ${chapter.title}` : `Kapitel ${index + 1}`}
          </option>)}
        </select>
      </label>}
      {exceedsCapacity && <p role="status">Im Zielentwurf ist zu wenig Platz für alle ausgewählten Lektionen.</p>}
      {positions.length > 0 && <label>
        Einfügeposition
        <select value={insertionPoint} disabled={disabled} onChange={event => setBeforeId(event.target.value)}>
          <option value="">{chapter ? 'Ans Ende der Kursgliederung' : 'Ans Ende des Kapitels'}</option>
          {positions.map((item, index) => <option key={item.id} value={item.id}>
            Vor {chapter ? 'Kapitel' : 'Lektion'} {index + 1}{item.title.trim() ? ` · ${item.title}` : ''}
          </option>)}
        </select>
      </label>}
      <button type="button" className={styles.secondary} disabled={disabled || !canImportSelection} onClick={importSelection}>
        {chapter ? 'Kapitel in den Entwurf übernehmen' : multiple ? 'Ausgewählte Lektionen übernehmen' : 'Lektion in den Entwurf übernehmen'}
      </button>
    </> : <p>Dieser gespeicherte Entwurf enthält keine Lektionen.</p>)}
    {canImport && error && <p role="alert">{error}{' '}
      <button type="button" className={styles.secondary} disabled={disabled}
        onClick={() => sourceSlug ? selectSource(sourceSlug) : loadSources()}>Erneut laden</button>
    </p>}
    {importError && <p role="alert">{importError}</p>}
    <div role="status">
      {loading ? 'Wird geladen …' : imported?.kind === 'chapter' ? 'Das Kapitel wurde in den Entwurf übernommen.'
        : imported && imported.count > 1 ? `${imported.count} Lektionen wurden in den Entwurf übernommen.`
          : imported ? 'Die Lektion wurde in den Entwurf übernommen.'
            : undone ? 'Die letzte Übernahme wurde rückgängig gemacht.' : ''}
    </div>
    {imported && <div className={styles.materialActions}>
      <button type="button" className={styles.secondary} onClick={() => onJump(imported.kind, imported.id)}>
        {imported.kind === 'chapter' ? 'Zum übernommenen Kapitel'
          : imported.count > 1 ? 'Zur ersten übernommenen Lektion' : 'Zur übernommenen Lektion'}
      </button>
      {imported.canUndo && <button type="button" className={styles.secondary} disabled={saving} onClick={() => {
        if (onUndo()) setUndone(true);
      }}>Letzte Übernahme rückgängig machen</button>}
    </div>}
  </details>;
}

function LessonImportPreview({ lesson }: { lesson: CourseLesson }) {
  return <>
    {lesson.minutes !== null && <p>Lernzeit {lesson.minutes} Min.</p>}
    {lesson.text && <p className={styles.materialText}>{lesson.text}</p>}
    {lesson.exercise && <p><strong>Praxisübung</strong><br /><span className={styles.materialText}>{lesson.exercise}</span></p>}
    {Boolean(lesson.blocks?.length) && <>
      <p>Inhaltsblöcke</p>
      <ul>{lesson.blocks?.map(block => {
        const excerpt = Array.from(block.text.trim().replace(/\s+/g, ' '));
        const description = excerpt.length > 90 ? `${excerpt.slice(0, 90).join('')}…` : excerpt.join('');
        return <li key={block.id}>{courseBlockKinds[block.kind]}{description && ` · ${description}`}</li>;
      })}</ul>
    </>}
  </>;
}
