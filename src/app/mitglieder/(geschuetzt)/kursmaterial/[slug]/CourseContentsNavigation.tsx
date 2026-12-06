'use client';

import { memberNavigationItem } from '../../../../../components/navigation/MemberNavigation';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { memberCourseLessonHref } from '../../../../../lib/course-links';
import { createTextSearch } from '../../../../../lib/search-text';
import styles from '../../../members.module.css';

type ChapterNavigation = {
  id: string;
  title: string;
  lessons: {
    id: string;
    title: string;
    completed: boolean;
    revised: boolean;
    needsAnswer: boolean;
    answer?: 'current' | 'previous';
    tables?: { total: number; current: number; previous: number };
  }[];
};

const lessonFilters = {
  all: 'Alle Lektionen',
  open: 'Nur offene Lektionen',
  revised: 'Überarbeitete Lektionen',
  answer: 'Aufgaben ohne aktuelle Eingabe'
};

type LessonFilter = keyof typeof lessonFilters;

export default function CourseContentsNavigation({ slug, chapters, currentLesson, workbook, canFilterAnswers }: {
  slug: string;
  chapters: ChapterNavigation[];
  currentLesson?: string;
  workbook: boolean;
  canFilterAnswers: boolean;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<LessonFilter>('all');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const prefix = useId();
  const activeChapter = currentLesson
    ? chapters.find(chapter => chapter.lessons.some(lesson => lesson.id === currentLesson))?.id
    : undefined;
  useEffect(() => {
    if (!activeChapter) return;
    setCollapsed(current => {
      if (!current.has(activeChapter)) return current;
      const updated = new Set(current);
      updated.delete(activeChapter);
      return updated;
    });
  }, [activeChapter, currentLesson]);

  const chaptersWithLessons = chapters.filter(chapter => chapter.lessons.length > 0);
  const allCollapsed = chaptersWithLessons.every(chapter => collapsed.has(chapter.id));
  const term = query.trim();
  const selectedFilter = filter === 'answer' && !canFilterAnswers ? 'all' : filter;
  const isFiltered = Boolean(term || selectedFilter !== 'all');
  const matches = createTextSearch(term);
  function matchesStatus(lesson: ChapterNavigation['lessons'][number]) {
    switch (selectedFilter) {
      case 'open': return !lesson.completed || lesson.id === currentLesson;
      case 'revised': return lesson.revised && !lesson.completed;
      case 'answer': return lesson.needsAnswer;
      default: return true;
    }
  }
  const visible = chapters.map(chapter => ({
    chapter,
    lessons: chapter.lessons.map((lesson, index) => ({ lesson, position: index + 1 })).filter(({ lesson }) =>
      matchesStatus(lesson) && matches(`${chapter.title} ${lesson.title}`)
    )
  })).filter(entry => !isFiltered || entry.lessons.length);
  const count = visible.reduce((total, entry) => total + entry.lessons.length, 0);

  return <>
    {chaptersWithLessons.length > 0 && <label className={styles.courseLessonSearch}>
      Kapitel oder Lektion suchen
      <input type="search" maxLength={120} value={query} onChange={event => setQuery(event.target.value)} />
    </label>}
    {chaptersWithLessons.length > 0 && <label className={styles.courseLessonSearch}>
      Lektionsfilter
      <select value={selectedFilter} onChange={event => setFilter(event.target.value as LessonFilter)}>
        {Object.entries(lessonFilters).filter(([value]) => value !== 'answer' || canFilterAnswers)
          .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>}
    {!isFiltered && chaptersWithLessons.length > 1 && <button type="button" className={styles.secondary}
      onClick={() => setCollapsed(new Set(allCollapsed ? [] : chaptersWithLessons.map(chapter => chapter.id)))}>
      {allCollapsed ? 'Alle Kapitel ausklappen' : 'Alle Kapitel einklappen'}
    </button>}
    {isFiltered && <p role="status">{count === 0 ? 'Keine passenden Lektionen.' : count === 1 ? '1 Lektion gefunden.' : `${count} Lektionen gefunden.`}</p>}
    {visible.map(({ chapter, lessons }) => {
      const done = chapter.lessons.filter(lesson => lesson.completed).length;
      const panelId = `${prefix}-${chapter.id}`;
      const expanded = isFiltered || !collapsed.has(chapter.id);
      return <section key={chapter.id} className={styles.courseChapter}>
        <h2>{!isFiltered && chapter.lessons.length > 0 ? <button className={`${styles.courseChapterToggle} ${memberNavigationItem}`} type="button"
          aria-expanded={expanded} aria-controls={panelId} onClick={() => setCollapsed(current => {
            const updated = new Set(current);
            if (updated.has(chapter.id)) updated.delete(chapter.id);
            else updated.add(chapter.id);
            return updated;
          })}>
          <span>{chapter.title}</span>
          <span aria-hidden="true">{expanded ? '−' : '+'}</span>
        </button> : chapter.title}</h2>
        {chapter.lessons.length > 0 && <p className={styles.meditationMeta}>
          {done === chapter.lessons.length ? 'Kapitel abgeschlossen' : `${done} von ${chapter.lessons.length} abgeschlossen`}
        </p>}
        {workbook && chapter.lessons.length > 0 && <Link
          href={`/mitglieder/kursmaterial/${slug}/druckansicht?kapitel=${encodeURIComponent(chapter.id)}`}
          aria-label={`Kapitel drucken · ${chapter.title}`}>Kapitel drucken</Link>}
        {lessons.length > 0 && <ol id={panelId} hidden={!expanded}>
          {lessons.map(({ lesson, position }) => <li key={lesson.id} value={position}>
            <Link className={memberNavigationItem} href={memberCourseLessonHref(slug, lesson.id)}
              aria-current={lesson.id === currentLesson ? 'page' : undefined}>{lesson.title}</Link>
            {lesson.completed ? <span className={styles.courseComplete}>Erledigt</span>
              : lesson.revised && <span className={styles.courseComplete}>Überarbeitet</span>}
            {lesson.answer === 'current' && <span className={styles.courseComplete}>Antwort gespeichert</span>}
            {lesson.answer === 'previous' && <span className={styles.courseComplete}>Antwort zu früherer Fassung</span>}
            {lesson.tables && <span className={styles.courseComplete}>
              {lesson.tables.current} von {lesson.tables.total} Tabellen mit aktueller Eingabe
              {lesson.tables.previous > 0 && ` · ${lesson.tables.previous} aus früherer Fassung`}
            </span>}
          </li>)}
        </ol>}
      </section>;
    })}
  </>;
}
