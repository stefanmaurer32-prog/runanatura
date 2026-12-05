'use client';

import { useState, useTransition } from 'react';
import { courseLimits, type CourseChapter, type CourseLesson } from '../../../lib/course-curriculum';
import type { CourseLessonSource } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';
import { readLessonImportChapters, readLessonImportSources } from './actions';

export default function CourseLessonImport({ slug, targets, saving, onImport, onJump }: {
  slug: string;
  targets: CourseChapter[];
  saving: boolean;
  onImport: (lesson: CourseLesson, target: CourseChapter) => string | undefined;
  onJump: (id: string) => void;
}) {
  const [sources, setSources] = useState<CourseLessonSource[] | null>(null);
  const [sourceSlug, setSourceSlug] = useState('');
  const [sourceChapters, setSourceChapters] = useState<CourseChapter[] | null>(null);
  const [lessonId, setLessonId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [error, setError] = useState('');
  const [loading, startLoading] = useTransition();
  const disabled = saving || loading;

  const sourceLessons = sourceChapters?.flatMap(chapter => chapter.lessons) ?? [];
  const lesson = sourceLessons.find(item => item.id === lessonId);
  const target = targets.find(item => item.id === targetId && item.lessons.length < courseLimits.lessonsPerChapter);
  const copyVisible = copiedId && targets.some(item => item.lessons.some(entry => entry.id === copiedId));
  const availableSources = sources?.filter(source => source.slug !== slug);
  const canImport = targets.reduce((total, chapter) => total + chapter.lessons.length, 0) < courseLimits.lessons
    && targets.some(chapter => chapter.lessons.length < courseLimits.lessonsPerChapter);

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
    setLessonId('');
    setError('');
    if (!value) return;
    startLoading(async () => {
      try {
        setSourceChapters(await readLessonImportChapters(value) ?? []);
      } catch {
        setError('Die Lektionen konnten gerade nicht geladen werden.');
      }
    });
  }

  return <details className={styles.savedPreview} onToggle={event => {
    if (event.currentTarget.open && canImport && !sources && !disabled && !error) loadSources();
  }}>
    <summary>Lektion aus anderem Entwurf übernehmen</summary>
    {!canImport && <p>Im Kurs ist kein Platz für eine weitere Lektion.</p>}
    {canImport && availableSources && (availableSources.length ? <label>
      Quellentwurf
      <select value={sourceSlug} disabled={disabled} onChange={event => selectSource(event.target.value)}>
        <option value="">Entwurf auswählen</option>
        {availableSources.map(source => <option key={source.slug} value={source.slug}>
          {source.title}{source.is_template ? ' (Vorlage)' : ''}
        </option>)}
      </select>
    </label> : <p>Es gibt keine weiteren Entwürfe mit Kursaufbau.</p>)}
    {canImport && sourceChapters && (sourceLessons.length ? <>
      <label>
        Lektion zum Übernehmen
        <select value={lessonId} disabled={disabled} onChange={event => setLessonId(event.target.value)}>
          <option value="">Lektion auswählen</option>
          {sourceChapters.filter(chapter => chapter.lessons.length > 0).map(chapter => <optgroup key={chapter.id} label={chapter.title}>
            {chapter.lessons.map(entry => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
          </optgroup>)}
        </select>
      </label>
      <label>
        Zielkapitel
        <select value={target?.id ?? ''} disabled={disabled} onChange={event => setTargetId(event.target.value)}>
          <option value="">Kapitel auswählen</option>
          {targets.map((chapter, index) => <option key={chapter.id} value={chapter.id}
            disabled={chapter.lessons.length >= courseLimits.lessonsPerChapter}>
            {chapter.title.trim() ? `Kapitel ${index + 1} · ${chapter.title}` : `Kapitel ${index + 1}`}
          </option>)}
        </select>
      </label>
      <button type="button" className={styles.secondary} disabled={disabled || !lesson || !target} onClick={() => {
        if (!lesson || !target) return;
        const id = onImport(lesson, target);
        if (id) {
          setCopiedId(id);
          setLessonId('');
        }
      }}>Lektion in den Entwurf übernehmen</button>
    </> : <p>Dieser gespeicherte Entwurf enthält keine Lektionen.</p>)}
    {canImport && error && <p role="alert">{error}{' '}
      <button type="button" className={styles.secondary} disabled={disabled}
        onClick={() => sourceSlug ? selectSource(sourceSlug) : loadSources()}>Erneut laden</button>
    </p>}
    <div role="status">
      {loading ? 'Wird geladen …' : copyVisible ? 'Die Lektion wurde in den Entwurf übernommen.' : ''}
    </div>
    {copyVisible && <button type="button" className={styles.secondary} onClick={() => onJump(copiedId)}>Zur übernommenen Lektion</button>}
  </details>;
}
