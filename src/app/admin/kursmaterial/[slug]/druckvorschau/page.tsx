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

export default async function AdminWorkbookPrintPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isMaterialSlug(slug)) notFound();
  const admin = await requireCourseAdmin();
  const material = await getAdminMaterial(admin, slug);
  const workbook = material?.draft;
  if (!workbook?.workbook || !workbook.chapters?.some(chapter => chapter.lessons.length > 0)) notFound();
  const choices = await listCourseAudioChoices(admin).catch(() => []);
  const audioTitles = new Map(choices.map(choice => [choice.id, choice.title]));

  return (
    <section className={`${styles.members} ${styles.workbookPrint}`}>
      <div className={`${styles.materialActions} ${styles.workbookControls}`}>
        <Link href={`/admin/kursmaterial/${slug}`}>Zurück zur Bearbeitung</Link>
        <PrintWorkbook />
      </div>
      <p className={styles.notice}>Druckvorschau · Gespeicherter Entwurf</p>
      <WorkbookPrintContent workbook={workbook} chapters={workbook.chapters} audioTitles={audioTitles} />
    </section>
  );
}
