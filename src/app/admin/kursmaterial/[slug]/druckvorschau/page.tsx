import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import PrintWorkbook from '../../../../../components/PrintWorkbook';
import WorkbookPrintNavigation from '../../../../../components/WorkbookPrintNavigation';
import WorkbookLayoutLink from '../../../../../components/WorkbookLayoutLink';
import WorkbookSolutionsLink from '../../../../../components/WorkbookSolutionsLink';
import WorkbookPrintContent from '../../../../../components/WorkbookPrintContent';
import { selectCoursePrintChapters } from '../../../../../lib/course-curriculum';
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
  searchParams: Promise<{ kapitel?: string | string[]; lektion?: string | string[]; loesungen?: string | string[]; layout?: string | string[] }>;
}) {
  const [{ slug }, { kapitel, lektion, loesungen, layout }] = await Promise.all([params, searchParams]);
  if (!isMaterialSlug(slug)) notFound();
  const admin = await requireCourseAdmin();
  const material = await getAdminMaterial(admin, slug);
  const workbook = material?.draft;
  if (!workbook?.workbook || !workbook.chapters?.some(chapter => chapter.lessons.length > 0)) notFound();
  const chapters = workbook.chapters;
  const selectedChapters = selectCoursePrintChapters(chapters, { chapterId: kapitel, lessonId: lektion });
  if (!selectedChapters) notFound();
  const excerpt = kapitel !== undefined || lektion !== undefined;
  const previewPath = `/admin/kursmaterial/${slug}/druckvorschau`;
  const separateLessons = layout === 'seiten';
  const printQuery = new URLSearchParams();
  if (loesungen === 'aus') printQuery.set('loesungen', 'aus');
  if (separateLessons) printQuery.set('layout', 'seiten');
  const fullWorkbookHref = printQuery.size ? `${previewPath}?${printQuery}` : previewPath;
  if (typeof kapitel === 'string') printQuery.set('kapitel', kapitel);
  if (typeof lektion === 'string') printQuery.set('lektion', lektion);
  const choices = await listCourseAudioChoices(admin).catch(() => []);
  const audioTitles = new Map(choices.map(choice => [choice.id, choice.title]));

  const downloadQuery = new URLSearchParams(printQuery);
  downloadQuery.delete('layout');
  downloadQuery.delete('antworten');

  return (
    <section className={`${styles.members} ${styles.workbookPrint} ${styles.workbookNumberedPrint} ${separateLessons ? styles.workbookSeparateLessons : ''}`}>
      <div className={`${styles.materialActions} ${styles.workbookControls}`}>
        <Link href={`/admin/kursmaterial/${slug}#material-preview`}>Zurück zum gespeicherten Entwurf</Link>
        {excerpt && <Link href={fullWorkbookHref}>Ganzes Arbeitsbuch anzeigen</Link>}
        <WorkbookLayoutLink path={previewPath} query={printQuery} lessonCount={selectedChapters.flatMap(chapter => chapter.lessons).length} />
        <WorkbookSolutionsLink path={previewPath} query={printQuery} chapters={selectedChapters} />
        <a href={`${previewPath}/download${downloadQuery.size ? `?${downloadQuery}` : ''}`} download>
          Entwurf als Text herunterladen
        </a>
        <PrintWorkbook />
      </div>
      <p className={styles.notice}>Druckvorschau · Gespeicherter Entwurf</p>
      <WorkbookPrintNavigation path={previewPath} chapters={chapters}
        activeChapter={typeof kapitel === 'string' ? kapitel : undefined}
        activeLesson={typeof lektion === 'string' ? lektion : undefined} showSolutions={loesungen !== 'aus'} separateLessons={separateLessons} />
      <WorkbookPrintContent workbook={workbook} chapters={selectedChapters} showIntroduction={!excerpt}
        showSolutions={loesungen !== 'aus'} audioTitles={audioTitles} />
    </section>
  );
}
