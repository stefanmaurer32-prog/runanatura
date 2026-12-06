import { memberNavigationItem } from '../../../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import PrintWorkbook from '../../../../../../../components/PrintWorkbook';
import { isLessonId } from '../../../../../../../lib/course-curriculum';
import { requireRunaMember } from '../../../../../../../lib/runa-member';
import { getArchivedWorkbookAnswer, readWorkbookAnswerTitleSearch, workbookAnswerSearchQuery } from '../../../../../../../lib/runa-workbook-answers';
import { isWorkbookArchiveSlug, workbookArchiveHref } from '../../../../../../../lib/workbook-archive-paths';
import { formatCalendarTimestamp } from '../../../../../../../lib/zurich-calendar';
import styles from '../../../../../members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Arbeitsbuchantwort drucken | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function ArchivedAnswerPrintPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ arbeitsbuch?: string | string[]; ab?: string | string[]; suche?: string | string[]; feld?: string | string[] }>;
}) {
  const [{ id }, { arbeitsbuch, ab, suche, feld }] = await Promise.all([params, searchParams]);
  if (!isLessonId(id)) notFound();
  const member = await requireRunaMember();
  const answer = await getArchivedWorkbookAnswer(member, id).catch(() => undefined);
  if (answer === null) notFound();
  const query = workbookAnswerSearchQuery(readWorkbookAnswerTitleSearch(suche, feld), isLessonId(ab) ? ab : null);
  const back = workbookArchiveHref('answers', isWorkbookArchiveSlug(arbeitsbuch) ? arbeitsbuch : undefined, query);

  return <section className={`${styles.members} ${styles.workbookPrint} ${styles.workbookNumberedPrint}`}>
    <div className={`${styles.materialActions} ${styles.workbookControls}`}>
      <Link href={back} className={memberNavigationItem}>Zurück zu meinen Arbeitsbuchantworten</Link>
      {answer && <PrintWorkbook />}
    </div>
    {answer ? <>
      <img className={styles.workbookLogo} src="/images/logo.png" alt="Runa Natura" />
      <p className={styles.workbookBrand}>RUNA NATURA · Runa Lernwelt</p>
      <h1>{answer.workbook_title}</h1>
      <article className={styles.workbookLesson}>
        <h2>{answer.lesson_title}</h2>
        <p>Gespeichert am <time dateTime={answer.updated_at}>{formatCalendarTimestamp(answer.updated_at)}</time></p>
        <p className={styles.materialText}>{answer.answer}</p>
      </article>
    </> : <p className={styles.notice} role="alert">Die gespeicherte Antwort konnte gerade nicht geladen werden.</p>}
  </section>;
}
