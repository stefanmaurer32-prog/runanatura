import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import PrintWorkbook from '../../../../../../components/PrintWorkbook';
import { isCourseFullyCompleted } from '../../../../../../lib/course-curriculum';
import { getVisibleMaterial, isMaterialSlug } from '../../../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../../../lib/runa-member';
import styles from '../../../../members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Persönliche Abschlussübersicht | RUNA NATURA',
  robots: { index: false, follow: false }
};

const swissDate = new Intl.DateTimeFormat('de-CH', { dateStyle: 'long', timeZone: 'Europe/Zurich' });

export default async function CourseCompletionPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ name?: string | string[]; lektionen?: string | string[] }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  if (!isMaterialSlug(slug)) notFound();
  const member = await requireRunaMember();
  const material = await getVisibleMaterial(member, slug);
  const chapters = material?.content.chapters;
  if (!material || !chapters || !isCourseFullyCompleted(chapters, material.completedLessons)) notFound();
  const showName = query.name !== 'aus';
  const showLessons = query.lektionen === 'ein';
  const profile = showName
    ? await member.supabase.from('profiles').select('first_name,last_name').eq('id', member.user.id).maybeSingle()
    : null;
  const name = [profile?.data?.first_name, profile?.data?.last_name]
    .filter((part): part is string => typeof part === 'string' && Boolean(part.trim()))
    .map(part => part.trim()).join(' ');
  const completedChapters = chapters.filter(chapter => chapter.lessons.length > 0);
  const lessonCount = completedChapters.reduce((total, chapter) => total + chapter.lessons.length, 0);
  const materialType = material.content.workbook ? 'Arbeitsbuch' : 'Online-Kurs';
  const printDate = swissDate.format(new Date());
  const base = `/mitglieder/kursmaterial/${slug}`;
  function optionsHref(withName: boolean, withLessons: boolean) {
    const options = new URLSearchParams();
    if (!withName) options.set('name', 'aus');
    if (withLessons) options.set('lektionen', 'ein');
    return `${base}/abschluss${options.size ? `?${options}` : ''}`;
  }

  return (
    <section className={`${styles.members} ${styles.workbookPrint}`}>
      <div className={`${styles.materialActions} ${styles.workbookControls}`}>
        <Link href={base}>Zurück zur Lernübersicht</Link>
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
          <h1>Persönliche Abschlussübersicht</h1>
          <p>{materialType}</p>
          <h2>{material.content.title}</h2>
        </header>
        <dl className={styles.completionDetails}>
          {name && <div><dt>Name</dt><dd>{name}</dd></div>}
          <div><dt>Lektionen abgeschlossen</dt><dd>{lessonCount} von {lessonCount}</dd></div>
          <div><dt>Stand der Übersicht</dt><dd>{printDate}</dd></div>
        </dl>
        <section aria-labelledby="completion-chapters">
          <h3 id="completion-chapters">Abgeschlossene Kapitel</h3>
          <ol className={styles.completionChapters}>
            {completedChapters.map(chapter => (
              <li key={chapter.id}>
                <div className={styles.completionChapterHeading}>
                  <strong>{chapter.title}</strong>
                  <span>{chapter.lessons.length} {chapter.lessons.length === 1 ? 'Lektion' : 'Lektionen'}</span>
                </div>
                {showLessons && <ul>{chapter.lessons.map(lesson => <li key={lesson.id}>{lesson.title}</li>)}</ul>}
              </li>
            ))}
          </ol>
        </section>
        <p className={styles.completionNote}>Diese Übersicht dokumentiert den persönlichen Lernfortschritt bei Runa Natura.</p>
      </article>
    </section>
  );
}
