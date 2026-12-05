import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import WorkbookSolutionsLink from '../../../../../../components/WorkbookSolutionsLink';
import WorkbookPrintContent from '../../../../../../components/WorkbookPrintContent';
import { getVisibleWorkbook, isMaterialSlug } from '../../../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../../../lib/runa-member';
import { courseAudioIds } from '../../../../../../lib/course-curriculum';
import { getCourseAudioTitles } from '../../../../../../lib/runa-audio';
import { getWorkbookPrintAnswers } from '../../../../../../lib/runa-workbook-answers';
import styles from '../../../../members.module.css';
import PrintWorkbook from '../../../../../../components/PrintWorkbook';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Arbeitsbuch drucken | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function WorkbookPrintPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ antworten?: string | string[]; lektion?: string | string[]; loesungen?: string | string[] }>;
}) {
  const [{ slug }, { antworten, lektion, loesungen }] = await Promise.all([params, searchParams]);
  if (!isMaterialSlug(slug)) notFound();
  const member = await requireRunaMember();
  const workbook = await getVisibleWorkbook(member, slug);
  if (!workbook) notFound();
  const includeAnswers = antworten === 'eigene';
  const chapters = lektion === undefined ? workbook.chapters : workbook.chapters
    .map(chapter => ({ ...chapter, lessons: chapter.lessons.filter(lesson => lesson.id === lektion) }))
    .filter(chapter => chapter.lessons.length > 0);
  const lessons = chapters.flatMap(chapter => chapter.lessons);
  if (lektion !== undefined && lessons.length === 0) notFound();
  const worksheet = lektion === undefined ? undefined : lessons[0];
  const [answers, audioTitles] = await Promise.all([
    includeAnswers ? getWorkbookPrintAnswers(member, slug, lessons.filter(lesson => lesson.exercise).map(lesson => lesson.id)).catch(() => null) : [],
    getCourseAudioTitles(member, courseAudioIds(lessons)).catch(() => undefined)
  ]);
  const workbookPath = `/mitglieder/kursmaterial/${slug}`;
  const printPath = `${workbookPath}/druckansicht`;
  const printQuery = new URLSearchParams();
  if (loesungen === 'aus') printQuery.set('loesungen', 'aus');
  const fullWorkbookHref = printQuery.size ? `${printPath}?${printQuery}` : printPath;
  if (worksheet) printQuery.set('lektion', worksheet.id);
  const downloadHref = `${workbookPath}/download${printQuery.size ? `?${printQuery}` : ''}`;
  if (includeAnswers) printQuery.set('antworten', 'eigene');
  const answerQuery = new URLSearchParams(printQuery);
  if (includeAnswers) answerQuery.delete('antworten');
  else answerQuery.set('antworten', 'eigene');
  const toggleHref = answerQuery.size ? `${printPath}?${answerQuery}` : printPath;

  return (
    <section className={`${styles.members} ${styles.workbookPrint}`}>
      <div className={`${styles.materialActions} ${styles.workbookControls}`}>
        <Link href={worksheet ? `${workbookPath}?lektion=${encodeURIComponent(worksheet.id)}` : workbookPath}>
          {worksheet ? 'Zurück zur Lektion' : 'Zurück zum Arbeitsbuch'}
        </Link>
        {worksheet && <Link href={fullWorkbookHref}>Ganzes Arbeitsbuch öffnen</Link>}
        <Link href={toggleHref} prefetch={false}>
          {includeAnswers ? 'Leere Druckansicht öffnen' : worksheet ? 'Meine Antwort einfügen' : 'Meine Antworten einfügen'}
        </Link>
        <WorkbookSolutionsLink path={printPath} query={printQuery} chapters={chapters} />
        <a href={downloadHref} download>
          {includeAnswers ? 'Text ohne eigene Antworten herunterladen' : 'Als Text herunterladen'}
        </a>
        {answers !== null && <PrintWorkbook />}
      </div>
      {answers === null && <p role="alert">Deine Antworten konnten gerade nicht geladen werden.</p>}
      <WorkbookPrintContent workbook={workbook} chapters={chapters} showIntroduction={!worksheet}
        showSolutions={loesungen !== 'aus'} answers={answers ?? []} audioTitles={audioTitles} />
    </section>
  );
}
