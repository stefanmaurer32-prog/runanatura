import Link from 'next/link';
import type { ReactNode } from 'react';
import type { CourseChapter } from '../lib/course-curriculum';
import styles from '../app/mitglieder/members.module.css';
import PrintWorkbook from './PrintWorkbook';

const swissDate = new Intl.DateTimeFormat('de-CH', { dateStyle: 'long', timeZone: 'Europe/Zurich' });

export default function CourseCompletionDocument({
  title, workbook, chapters, name, showName, showLessons, href, backHref, backLabel, previewVersion, afterDocument
}: {
  title: string;
  workbook: boolean;
  chapters: CourseChapter[];
  name: string;
  showName: boolean;
  showLessons: boolean;
  href: string;
  backHref: string;
  backLabel: string;
  previewVersion?: 'draft' | number;
  afterDocument?: ReactNode;
}) {
  const completedChapters = chapters.filter(chapter => chapter.lessons.length > 0);
  const lessonCount = completedChapters.reduce((total, chapter) => total + chapter.lessons.length, 0);

  function optionsHref(withName: boolean, withLessons: boolean) {
    const options = new URLSearchParams();
    if (typeof previewVersion === 'number') options.set('fassung', String(previewVersion));
    if (!withName) options.set('name', 'aus');
    if (withLessons) options.set('lektionen', 'ein');
    return `${href}${options.size ? `?${options}` : ''}`;
  }

  return <section className={`${styles.members} ${styles.workbookPrint}`}>
    <div className={`${styles.materialActions} ${styles.workbookControls}`}>
      <Link href={backHref}>{backLabel}</Link>
      {(name || !showName) && <Link href={optionsHref(!showName, showLessons)} prefetch={false}>
        {showName ? 'Namen ausblenden' : 'Namen anzeigen'}
      </Link>}
      <Link href={optionsHref(showName, !showLessons)} prefetch={false}>
        {showLessons ? 'Lektionsliste ausblenden' : 'Lektionsliste anzeigen'}
      </Link>
      <PrintWorkbook />
    </div>
    <article className={styles.completionDocument}>
      <header className={styles.completionHeader}>
        <img className={styles.workbookLogo} src="/images/logo.png" alt="Runa Natura" />
        <p className={styles.workbookBrand}>Runa Lernwelt</p>
        {previewVersion !== undefined && <p className={styles.completionSample}>Muster – Druckvorschau</p>}
        <h1>Persönliche Abschlussübersicht</h1>
        <p>{workbook ? 'Arbeitsbuch' : 'Online-Kurs'}</p>
        <h2>{title}</h2>
      </header>
      <dl className={styles.completionDetails}>
        {showName && name && <div><dt>Name</dt><dd>{name}</dd></div>}
        <div><dt>Lektionen abgeschlossen</dt><dd>{lessonCount} von {lessonCount}</dd></div>
        <div><dt>Stand der Übersicht</dt><dd>{swissDate.format(new Date())}</dd></div>
      </dl>
      <section aria-labelledby="completion-chapters">
        <h3 id="completion-chapters">Abgeschlossene Kapitel</h3>
        <ol className={styles.completionChapters}>
          {completedChapters.map(chapter => <li key={chapter.id}>
            <div className={styles.completionChapterHeading}>
              <strong>{chapter.title}</strong>
              <span>{chapter.lessons.length} {chapter.lessons.length === 1 ? 'Lektion' : 'Lektionen'}</span>
            </div>
            {showLessons && <ul>{chapter.lessons.map(lesson => <li key={lesson.id}>{lesson.title}</li>)}</ul>}
          </li>)}
        </ol>
      </section>
      <p className={styles.completionNote}>Diese Übersicht dokumentiert den persönlichen Lernfortschritt bei Runa Natura.</p>
    </article>
    {afterDocument}
  </section>;
}
