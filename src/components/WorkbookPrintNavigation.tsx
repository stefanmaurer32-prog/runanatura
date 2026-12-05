import Link from 'next/link';
import type { CourseChapter } from '../lib/course-curriculum';
import styles from '../app/mitglieder/members.module.css';

export default function WorkbookPrintNavigation({ path, chapters, activeChapter, activeLesson, showSolutions, separateLessons = false }: {
  path: string;
  chapters: CourseChapter[];
  activeChapter?: string;
  activeLesson?: string;
  showSolutions: boolean;
  separateLessons?: boolean;
}) {
  const available = chapters.filter(chapter => chapter.lessons.length > 0);
  if (!available.length) return null;

  function href(key?: 'kapitel' | 'lektion', value?: string) {
    const query = new URLSearchParams();
    if (key && value) query.set(key, value);
    if (!showSolutions) query.set('loesungen', 'aus');
    if (separateLessons) query.set('layout', 'seiten');
    return query.size ? `${path}?${query}` : path;
  }

  return (
    <details className={`${styles.savedPreview} ${styles.workbookControls}`}>
      <summary>Druckumfang auswählen</summary>
      <nav aria-label="Druckumfang">
        <ul>
          <li>
            <Link href={href()} prefetch={false} aria-current={!activeChapter && !activeLesson ? 'page' : undefined}>
              Ganzes Arbeitsbuch
            </Link>
          </li>
          {available.map(chapter => (
            <li key={chapter.id}>
              <Link href={href('kapitel', chapter.id)} prefetch={false}
                aria-label={`Ganzes Kapitel · ${chapter.title}`}
                aria-current={activeChapter === chapter.id ? 'page' : undefined}>
                {chapter.title}
              </Link>
              <ul>
                {chapter.lessons.map(lesson => (
                  <li key={lesson.id}>
                    <Link href={href('lektion', lesson.id)} prefetch={false}
                      aria-current={activeLesson === lesson.id ? 'page' : undefined}>
                      {lesson.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}
