import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getVisibleWorkbook, isMaterialSlug } from '../../../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../../../lib/runa-member';
import styles from '../../../../members.module.css';
import PrintWorkbook from './PrintWorkbook';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Arbeitsbuch drucken | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function WorkbookPrintPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isMaterialSlug(slug)) notFound();
  const member = await requireRunaMember();
  const workbook = await getVisibleWorkbook(member, slug);
  if (!workbook) notFound();

  return (
    <section className={`${styles.members} ${styles.workbookPrint}`}>
      <div className={`${styles.materialActions} ${styles.workbookControls}`}>
        <Link href={`/mitglieder/kursmaterial/${slug}`}>Zurück zum Arbeitsbuch</Link>
        <PrintWorkbook />
      </div>
      <p className={styles.workbookBrand}>RUNA NATURA · Runa Lernwelt</p>
      <h1>{workbook.title}</h1>
      {workbook.summary && <p>{workbook.summary}</p>}
      <p className={styles.materialText}>{workbook.text}</p>
      {workbook.chapters.map(chapter => (
        <section className={styles.workbookChapter} key={chapter.id}>
          <h2>{chapter.title}</h2>
          {chapter.lessons.map(lesson => (
            <article key={lesson.id}>
              <h3>{lesson.title}</h3>
              <p className={styles.materialText}>{lesson.text}</p>
              {lesson.exercise && (
                <section className={styles.workbookExercise}>
                  <h4>Praxisübung</h4>
                  <p className={styles.materialText}>{lesson.exercise}</p>
                  <p>Platz für deine Antworten</p>
                  <div className={styles.workbookLines} aria-hidden="true"><i /><i /><i /><i /></div>
                </section>
              )}
            </article>
          ))}
        </section>
      ))}
    </section>
  );
}
