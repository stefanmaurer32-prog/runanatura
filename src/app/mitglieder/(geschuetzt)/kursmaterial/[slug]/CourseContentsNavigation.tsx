'use client';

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
    answer?: 'current' | 'previous';
  }[];
};

export default function CourseContentsNavigation({ slug, chapters, currentLesson, workbook, canFilterOpen }: {
  slug: string;
  chapters: ChapterNavigation[];
  currentLesson?: string;
  workbook: boolean;
  canFilterOpen: boolean;
}) {
  const [query, setQuery] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(false);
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
  const filterOpen = canFilterOpen && onlyOpen;
  const isFiltered = Boolean(term || filterOpen);
  const matches = createTextSearch(term);
  const visible = chapters.map(chapter => ({
    chapter,
    lessons: chapter.lessons.map((lesson, index) => ({ lesson, position: index + 1 })).filter(({ lesson }) =>
      (!filterOpen || !lesson.completed || lesson.id === currentLesson) &&
      matches(`${chapter.title} ${lesson.title}`)
    )
  })).filter(entry => !isFiltered || entry.lessons.length);
  const count = visible.reduce((total, entry) => total + entry.lessons.length, 0);

  return <>
    {chaptersWithLessons.length > 0 && <label className={styles.courseLessonSearch}>
      Kapitel oder Lektion suchen
      <input type="search" maxLength={120} value={query} onChange={event => setQuery(event.target.value)} />
    </label>}
    {canFilterOpen && <label className={styles.courseOpenFilter}>
      <input type="checkbox" checked={onlyOpen} onChange={event => setOnlyOpen(event.target.checked)} />
      Nur offene Lektionen anzeigen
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
        <h2>{!isFiltered && chapter.lessons.length > 0 ? <button className={styles.courseChapterToggle} type="button"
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
            <Link href={memberCourseLessonHref(slug, lesson.id)}
              aria-current={lesson.id === currentLesson ? 'page' : undefined}>{lesson.title}</Link>
            {lesson.completed ? <span className={styles.courseComplete}>Erledigt</span>
              : lesson.revised && <span className={styles.courseComplete}>Überarbeitet</span>}
            {lesson.answer === 'current' && <span className={styles.courseComplete}>Antwort gespeichert</span>}
            {lesson.answer === 'previous' && <span className={styles.courseComplete}>Antwort zu früherer Fassung</span>}
          </li>)}
        </ol>}
      </section>;
    })}
  </>;
}
