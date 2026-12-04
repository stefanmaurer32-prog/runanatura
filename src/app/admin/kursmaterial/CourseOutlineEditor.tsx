'use client';

import { courseLimits, type CourseChapter, type CourseLesson } from '../../../lib/course-curriculum';
import styles from '../../mitglieder/members.module.css';

function move<T>(items: T[], index: number, direction: -1 | 1) {
  const result = [...items];
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  [result[index], result[target]] = [result[target], result[index]];
  return result;
}

export default function CourseOutlineEditor({
  chapters, onChange
}: {
  chapters: CourseChapter[];
  onChange: (next: CourseChapter[]) => void;
}) {
  const total = chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0);

  function changeChapter(id: string, update: Partial<CourseChapter>) {
    onChange(chapters.map(chapter => chapter.id === id ? { ...chapter, ...update } : chapter));
  }

  function changeLesson(chapter: CourseChapter, id: string, update: Partial<CourseLesson>) {
    changeChapter(chapter.id, { lessons: chapter.lessons.map(lesson => lesson.id === id ? { ...lesson, ...update } : lesson) });
  }

  return (
    <section className={styles.courseOutlineEditor} aria-label="Kursaufbau">
      <h3>Kapitel und Lektionen</h3>
      {chapters.map((chapter, index) => (
        <fieldset className={styles.courseOutlineEditor} key={chapter.id}>
          <legend>Kapitel {index + 1}</legend>
          <label>
            <span>Kapiteltitel</span>
            <input value={chapter.title} onChange={event => changeChapter(chapter.id, { title: event.target.value })} required maxLength={courseLimits.title} />
          </label>
          <div className={styles.materialActions}>
            <button className={styles.secondary} type="button" disabled={index === 0} onClick={() => onChange(move(chapters, index, -1))}>Kapitel nach oben</button>
            <button className={styles.secondary} type="button" disabled={index === chapters.length - 1} onClick={() => onChange(move(chapters, index, 1))}>Kapitel nach unten</button>
            <button className={styles.secondary} type="button" onClick={() => {
              if (window.confirm('Dieses Kapitel mit seinen Lektionen aus dem Entwurf entfernen?')) onChange(chapters.filter(row => row.id !== chapter.id));
            }}>Kapitel entfernen</button>
          </div>
          {chapter.lessons.map((lesson, lessonIndex) => (
            <fieldset className={styles.courseOutlineEditor} key={lesson.id}>
              <legend>Lektion {lessonIndex + 1}</legend>
              <label>
                <span>Lektionstitel</span>
                <input value={lesson.title} onChange={event => changeLesson(chapter, lesson.id, { title: event.target.value })} required maxLength={courseLimits.title} />
              </label>
              <label>
                <span>Lernzeit in Minuten</span>
                <input type="number" min={1} max={600} value={lesson.minutes ?? ''} onChange={event => changeLesson(chapter, lesson.id, { minutes: event.target.value ? Number(event.target.value) : null })} />
              </label>
              <label>
                <span>Lerninhalt</span>
                <textarea value={lesson.text} onChange={event => changeLesson(chapter, lesson.id, { text: event.target.value })} required rows={5} maxLength={courseLimits.text} />
              </label>
              <label>
                <span>Praxisübung (optional)</span>
                <textarea value={lesson.exercise} onChange={event => changeLesson(chapter, lesson.id, { exercise: event.target.value })} rows={3} maxLength={courseLimits.exercise} />
              </label>
              <div className={styles.materialActions}>
                <button className={styles.secondary} type="button" disabled={lessonIndex === 0} onClick={() => changeChapter(chapter.id, { lessons: move(chapter.lessons, lessonIndex, -1) })}>Nach oben</button>
                <button className={styles.secondary} type="button" disabled={lessonIndex === chapter.lessons.length - 1} onClick={() => changeChapter(chapter.id, { lessons: move(chapter.lessons, lessonIndex, 1) })}>Nach unten</button>
                <button className={styles.secondary} type="button" onClick={() => {
                  if (window.confirm('Diese Lektion aus dem Entwurf entfernen?')) changeChapter(chapter.id, { lessons: chapter.lessons.filter(row => row.id !== lesson.id) });
                }}>Lektion entfernen</button>
              </div>
            </fieldset>
          ))}
          <button className={styles.secondary} type="button" disabled={total >= courseLimits.lessons || chapter.lessons.length >= courseLimits.lessonsPerChapter}
            onClick={() => changeChapter(chapter.id, { lessons: [...chapter.lessons, { id: crypto.randomUUID(), title: '', text: '', exercise: '', minutes: null }] })}>
            Lektion hinzufügen
          </button>
        </fieldset>
      ))}
      <button className={styles.secondary} type="button" disabled={chapters.length >= courseLimits.chapters}
        onClick={() => onChange([...chapters, { id: crypto.randomUUID(), title: '', lessons: [] }])}>
        Kapitel hinzufügen
      </button>
    </section>
  );
}
