import { memberNavigationItem } from '../../../../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CourseWorksheetTable from '../../../../../../../../components/CourseWorksheetTable';
import PrintWorkbook from '../../../../../../../../components/PrintWorkbook';
import { isLessonId } from '../../../../../../../../lib/course-curriculum';
import { requireRunaMember } from '../../../../../../../../lib/runa-member';
import { getArchivedWorkbookTable } from '../../../../../../../../lib/runa-workbook-answers';
import { isWorkbookArchiveSlug, readWorkbookTableSearch, workbookArchiveHref, workbookTableSearchQuery } from '../../../../../../../../lib/workbook-archive-paths';
import { workbookTableRows } from '../../../../../../../../lib/workbook-table-answers';
import styles from '../../../../../../members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Gespeicherte Tabelle drucken | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function ArchivedTablePrintPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ arbeitsbuch?: string | string[]; nach?: string | string[]; suche?: string | string[]; feld?: string | string[] }>;
}) {
  const [{ id }, { arbeitsbuch, nach, suche, feld }] = await Promise.all([params, searchParams]);
  if (!isLessonId(id)) notFound();
  const member = await requireRunaMember();
  const answer = await getArchivedWorkbookTable(member, id).catch(() => undefined);
  if (answer === null) notFound();
  const returnQuery = workbookTableSearchQuery(readWorkbookTableSearch(suche, feld), isLessonId(nach) ? nach : null);
  const archive = workbookArchiveHref('tables');
  const back = workbookArchiveHref('tables', isWorkbookArchiveSlug(arbeitsbuch) ? arbeitsbuch : undefined, returnQuery);

  return <section className={`${styles.members} ${styles.workbookPrint} ${styles.workbookNumberedPrint}`}>
    <div className={`${styles.materialActions} ${styles.workbookControls}`}>
      <Link href={back} className={memberNavigationItem}>Zurück zu meinen ausgefüllten Tabellen</Link>
      {answer && <>
        <a href={`${archive}/${id}/download`} download>Tabelle als Text herunterladen</a>
        <PrintWorkbook />
      </>}
    </div>
    {answer ? <>
      <img className={styles.workbookLogo} src="/images/logo.png" alt="Runa Natura" />
      <p className={styles.workbookBrand}>RUNA NATURA · Runa Lernwelt</p>
      <h1>{answer.workbook_title}</h1>
      <p>Gespeicherte Tabellenfassung</p>
      <CourseWorksheetTable title={answer.table_title}
        table={{ columns: answer.layout.columns, rows: workbookTableRows(answer.layout, answer.entries) }}
        interactive={false} download={false} />
    </> : <p className={styles.notice} role="alert">Die gespeicherte Tabelle konnte gerade nicht geladen werden.</p>}
  </section>;
}
