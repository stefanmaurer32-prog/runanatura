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

export default async function CourseCompletionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isMaterialSlug(slug)) notFound();
  const member = await requireRunaMember();
  const material = await getVisibleMaterial(member, slug);
  const chapters = material?.content.chapters;
  if (!material || !chapters || !isCourseFullyCompleted(chapters, material.completedLessons)) notFound();
  const profile = await member.supabase.from('profiles').select('first_name,last_name').eq('id', member.user.id).maybeSingle();
  const name = [profile.data?.first_name, profile.data?.last_name]
    .filter((part): part is string => typeof part === 'string' && Boolean(part.trim()))
    .map(part => part.trim()).join(' ');
  const lessonCount = chapters.reduce((total, chapter) => total + chapter.lessons.length, 0);

  return (
    <section className={`${styles.members} ${styles.workbookPrint}`}>
      <div className={`${styles.materialActions} ${styles.workbookControls}`}>
        <Link href={`/mitglieder/kursmaterial/${slug}`}>Zurück zur Lernübersicht</Link>
        <PrintWorkbook />
      </div>
      <img className={styles.workbookLogo} src="/images/logo.png" alt="Runa Natura" />
      <p className={styles.workbookBrand}>RUNA NATURA · Runa Lernwelt</p>
      <h1>Persönliche Abschlussübersicht</h1>
      <h2>{material.content.title}</h2>
      {name && <p>{name}</p>}
      <p>{lessonCount} von {lessonCount} Lektionen abgeschlossen.</p>
      <p>Stand der Übersicht am {swissDate.format(new Date())}</p>
      <p>Diese Übersicht dokumentiert den persönlichen Lernfortschritt bei Runa Natura.</p>
      <ul>
        {chapters.filter(chapter => chapter.lessons.length > 0).map(chapter => (
          <li key={chapter.id}>{chapter.title}</li>
        ))}
      </ul>
    </section>
  );
}
