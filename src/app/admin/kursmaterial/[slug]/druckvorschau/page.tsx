import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import PrintWorkbook from '../../../../../components/PrintWorkbook';
import WorkbookPrintContent from '../../../../../components/WorkbookPrintContent';
import { listCourseAudioChoices } from '../../../../../lib/runa-audio';
import { getAdminMaterial, isMaterialSlug, requireCourseAdmin } from '../../../../../lib/runa-courses';
import styles from '../../../../mitglieder/members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Arbeitsbuch-Druckvorschau | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function AdminWorkbookPrintPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lektion?: string | string[] }>;
}) {
  const [{ slug }, { lektion }] = await Promise.all([params, searchParams]);
  if (!isMaterialSlug(slug)) notFound();
  const admin = await requireCourseAdmin();
  const material = await getAdminMaterial(admin, slug);
  const workbook = material?.draft;
  if (!workbook?.workbook || !workbook.chapters?.some(chapter => chapter.lessons.length > 0)) notFound();
  const chapters = workbook.chapters;
  const selectedChapters = lektion === undefined ? chapters : chapters.flatMap(chapter => {
    const lessons = chapter.lessons.filter(lesson => lesson.id === lektion);
    return lessons.length ? [{ ...chapter, lessons }] : [];
  });
  if (selectedChapters.length === 0) notFound();
  const previewPath = `/admin/kursmaterial/${slug}/druckvorschau`;
  const choices = await listCourseAudioChoices(admin).catch(() => []);
  const audioTitles = new Map(choices.map(choice => [choice.id, choice.title]));

  return (
    <section className={`${styles.members} ${styles.workbookPrint}`}>
      <div className={`${styles.materialActions} ${styles.workbookControls}`}>
        <Link href={`/admin/kursmaterial/${slug}#material-preview`}>Zurück zum gespeicherten Entwurf</Link>
        {lektion !== undefined && <Link href={previewPath}>Ganzes Arbeitsbuch anzeigen</Link>}
        <PrintWorkbook />
      </div>
      <p className={styles.notice}>Druckvorschau · Gespeicherter Entwurf</p>
      {lektion === undefined && (
        <details className={`${styles.savedPreview} ${styles.workbookControls}`}>
          <summary>Einzelnes Arbeitsblatt auswählen</summary>
          {chapters.filter(chapter => chapter.lessons.length > 0).map(chapter => (
            <section key={chapter.id}>
              <h2>{chapter.title}</h2>
              <ul>
                {chapter.lessons.map(lesson => (
                  <li key={lesson.id}>
                    <Link href={`${previewPath}?lektion=${encodeURIComponent(lesson.id)}`}>{lesson.title}</Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </details>
      )}
      <WorkbookPrintContent workbook={workbook} chapters={selectedChapters} showIntroduction={lektion === undefined}
        audioTitles={audioTitles} />
    </section>
  );
}
