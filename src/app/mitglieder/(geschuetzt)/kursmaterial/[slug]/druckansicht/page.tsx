import { MemberNavigation } from '../../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import WorkbookPrintNavigation from '../../../../../../components/WorkbookPrintNavigation';
import WorkbookLayoutLink from '../../../../../../components/WorkbookLayoutLink';
import WorkbookSolutionsLink from '../../../../../../components/WorkbookSolutionsLink';
import WorkbookPrintContent from '../../../../../../components/WorkbookPrintContent';
import { getVisibleWorkbook, isMaterialSlug } from '../../../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../../../lib/runa-member';
import { courseAudioIds, isLessonId, selectCoursePrintChapters } from '../../../../../../lib/course-curriculum';
import { getCourseAudioTitles } from '../../../../../../lib/runa-audio';
import { getWorkbookPrintAnswers, getWorkbookTableAnswer, getWorkbookTableAnswers } from '../../../../../../lib/runa-workbook-answers';
import styles from '../../../../members.module.css';
import PrintWorkbook from '../../../../../../components/PrintWorkbook';
import WorkbookTablePrintPreview from './WorkbookTablePrintPreview';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Arbeitsbuch drucken | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function WorkbookPrintPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ antworten?: string | string[]; kapitel?: string | string[]; lektion?: string | string[]; loesungen?: string | string[]; layout?: string | string[]; tabelle?: string | string[] }>;
}) {
  const [{ slug }, { antworten, kapitel, lektion, loesungen, layout, tabelle }] = await Promise.all([params, searchParams]);
  if (!isMaterialSlug(slug)) notFound();
  const member = await requireRunaMember();
  const workbook = await getVisibleWorkbook(member, slug);
  if (!workbook) notFound();
  const includeAnswers = antworten === 'eigene';
  const chapters = selectCoursePrintChapters(workbook.chapters, { chapterId: kapitel, lessonId: lektion });
  if (!chapters) notFound();
  const lessons = chapters.flatMap(chapter => chapter.lessons);
  const worksheet = lektion === undefined ? undefined : lessons[0];
  const chapter = kapitel === undefined ? undefined : chapters[0];
  if (tabelle !== undefined) {
    if (!worksheet || !isLessonId(tabelle)) notFound();
    const block = worksheet.blocks?.find(block => block.id === tabelle && block.kind === 'table' && block.table?.fillable);
    if (!block?.table || !block.table.rows.some(row => row.includes(''))) notFound();
    const saved = includeAnswers ? await getWorkbookTableAnswer(member, slug, worksheet.id, block.id).catch(() => undefined) : null;
    return <WorkbookTablePrintPreview slug={slug} workbookTitle={workbook.title} lesson={worksheet}
      block={block} table={block.table} includeAnswers={includeAnswers} saved={saved} />;
  }
  const excerpt = Boolean(worksheet || chapter);
  const [answers, tableAnswers, audioTitles] = await Promise.all([
    includeAnswers ? getWorkbookPrintAnswers(member, slug, lessons.filter(lesson => lesson.exercise).map(lesson => lesson.id)).catch(() => null) : [],
    includeAnswers ? getWorkbookTableAnswers(member, slug, lessons).catch(() => null) : [],
    getCourseAudioTitles(member, courseAudioIds(lessons)).catch(() => undefined)
  ]);
  const workbookPath = `/mitglieder/kursmaterial/${slug}`;
  const printPath = `${workbookPath}/druckansicht`;
  const separateLessons = layout === 'seiten';
  const printQuery = new URLSearchParams();
  if (loesungen === 'aus') printQuery.set('loesungen', 'aus');
  if (separateLessons) printQuery.set('layout', 'seiten');
  const fullWorkbookHref = printQuery.size ? `${printPath}?${printQuery}` : printPath;
  if (worksheet) printQuery.set('lektion', worksheet.id);
  if (chapter) printQuery.set('kapitel', chapter.id);
  if (includeAnswers) printQuery.set('antworten', 'eigene');
  const answerQuery = new URLSearchParams(printQuery);
  if (includeAnswers) answerQuery.delete('antworten');
  else answerQuery.set('antworten', 'eigene');
  const toggleHref = answerQuery.size ? `${printPath}?${answerQuery}` : printPath;

  const downloadQuery = new URLSearchParams(printQuery);
  downloadQuery.delete('layout');
  downloadQuery.delete('antworten');

  return (
    <section className={`${styles.members} ${styles.workbookPrint} ${styles.workbookNumberedPrint} ${separateLessons ? styles.workbookSeparateLessons : ''}`}>
      <div className={`${styles.materialActions} ${styles.workbookControls}`}>
        <MemberNavigation aria-label="Arbeitsbuch und Druckoptionen">
          <Link href={worksheet ? `${workbookPath}?lektion=${encodeURIComponent(worksheet.id)}` : workbookPath}>
            {worksheet ? 'Zurück zur Lektion' : 'Zurück zum Arbeitsbuch'}
          </Link>
          {excerpt && <Link href={fullWorkbookHref}>Ganzes Arbeitsbuch öffnen</Link>}
          <Link href={toggleHref} prefetch={false}>
            {includeAnswers ? 'Leere Druckansicht öffnen' : worksheet ? 'Meine Antwort einfügen' : 'Meine Antworten einfügen'}
          </Link>
          <WorkbookLayoutLink path={printPath} query={printQuery} lessonCount={lessons.length} />
          <WorkbookSolutionsLink path={printPath} query={printQuery} chapters={chapters} />
          <a href={`${workbookPath}/download${downloadQuery.size ? `?${downloadQuery}` : ''}`} download>
            {includeAnswers ? 'Text ohne eigene Antworten herunterladen' : 'Als Text herunterladen'}
          </a>
        </MemberNavigation>
        {answers !== null && tableAnswers !== null && <PrintWorkbook />}
      </div>
      <WorkbookPrintNavigation path={printPath} chapters={workbook.chapters}
        activeChapter={chapter?.id} activeLesson={worksheet?.id} showSolutions={loesungen !== 'aus'} separateLessons={separateLessons} />
      {answers === null && <p role="alert">Deine Antworten konnten gerade nicht geladen werden.</p>}
      {tableAnswers === null && <p role="alert">Deine gespeicherten Tabellen konnten gerade nicht geladen werden.</p>}
      <WorkbookPrintContent workbook={workbook} chapters={chapters} showIntroduction={!excerpt}
        showSolutions={loesungen !== 'aus'} answers={answers ?? []} tableAnswers={tableAnswers ?? []} audioTitles={audioTitles} />
    </section>
  );
}
