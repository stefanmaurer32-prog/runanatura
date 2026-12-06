import { memberNavigationItem } from '../../../../../../components/navigation/MemberNavigation';
import Link from 'next/link';
import CourseBlocks from '../../../../../../components/CourseBlocks';
import PrintWorkbook from '../../../../../../components/PrintWorkbook';
import { memberCourseLessonHref } from '../../../../../../lib/course-links';
import type { CourseBlock, CourseLesson, CourseTable } from '../../../../../../lib/course-curriculum';
import { workbookTableArchivePrintHref } from '../../../../../../lib/workbook-archive-paths';
import { sameWorkbookTableLayout, type WorkbookTableAnswer } from '../../../../../../lib/workbook-table-answers';
import styles from '../../../../members.module.css';

export default function WorkbookTablePrintPreview({ slug, workbookTitle, lesson, block, table, includeAnswers, saved }: {
  slug: string;
  workbookTitle: string;
  lesson: CourseLesson;
  block: CourseBlock;
  table: CourseTable;
  includeAnswers: boolean;
  saved: WorkbookTableAnswer | null | undefined;
}) {
  const printPath = `/mitglieder/kursmaterial/${slug}/druckansicht`;
  const tableQuery = new URLSearchParams({ lektion: lesson.id, tabelle: block.id });
  if (!includeAnswers) tableQuery.set('antworten', 'eigene');
  const current = saved && sameWorkbookTableLayout(saved.layout, table) ? saved : null;
  const message = includeAnswers && !current && (
    saved === undefined ? 'Deine gespeicherte Tabelle konnte gerade nicht geladen werden.'
      : saved ? 'Deine gespeicherte Eingabe gehört zu einer früheren Fassung dieser Tabelle.'
        : 'Für diese Tabelle hast du noch keine Eingabe im Konto gespeichert.'
  );

  return <section className={`${styles.members} ${styles.workbookPrint} ${styles.workbookNumberedPrint}`}>
    <div className={`${styles.materialActions} ${styles.workbookControls}`}>
      <Link href={memberCourseLessonHref(slug, lesson.id, `tabelle-${block.id}`)} className={memberNavigationItem}>Zurück zur Tabelle</Link>
      <Link href={`${printPath}?lektion=${lesson.id}`}>Ganze Lektion drucken</Link>
      <Link href={`${printPath}?${tableQuery}`} prefetch={false}>
        {includeAnswers ? 'Leere Tabelle öffnen' : 'Meine Tabelleneingabe einfügen'}
      </Link>
      {includeAnswers && saved && !current && <Link href={workbookTableArchivePrintHref(saved.id)} prefetch={false}>
        Frühere Eingabe drucken
      </Link>}
      {(!includeAnswers || current) && <PrintWorkbook />}
    </div>
    {message && <p className={styles.notice} role={saved === undefined ? 'alert' : 'status'}>{message}</p>}
    <img className={styles.workbookLogo} src="/images/logo.png" alt="Runa Natura" />
    <p className={styles.workbookBrand}>RUNA NATURA · Runa Lernwelt</p>
    <h1>{workbookTitle}</h1>
    <article className={styles.workbookLesson}>
      <h2>{lesson.title}</h2>
      <CourseBlocks blocks={[block]} mode="print" printTableAnswers={current ? [current] : []} />
    </article>
  </section>;
}
