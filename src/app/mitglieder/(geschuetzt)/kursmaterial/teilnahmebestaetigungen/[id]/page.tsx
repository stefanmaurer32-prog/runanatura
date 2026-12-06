import { memberNavigationItem } from '../../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import PrintWorkbook from '../../../../../../components/PrintWorkbook';
import { isLessonId } from '../../../../../../lib/course-curriculum';
import { getParticipationConfirmation, participationPath } from '../../../../../../lib/runa-course-participation';
import { requireRunaMember } from '../../../../../../lib/runa-member';
import styles from '../../../../members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Teilnahmebestätigung | RUNA NATURA',
  robots: { index: false, follow: false }
};

const swissDate = new Intl.DateTimeFormat('de-CH', { dateStyle: 'long', timeZone: 'Europe/Zurich' });

export default async function ParticipationConfirmationPage({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireRunaMember();
  const { id } = await params;
  if (!isLessonId(id)) notFound();
  const confirmation = await getParticipationConfirmation(member, id);
  if (!confirmation) notFound();

  return <section className={`${styles.members} ${styles.workbookPrint}`}>
    <div className={`${styles.materialActions} ${styles.workbookControls}`}>
      <Link href={participationPath} className={memberNavigationItem}>Meine Teilnahmebestätigungen</Link>
      <PrintWorkbook />
    </div>
    <article className={styles.completionDocument}>
      <header className={styles.completionHeader}>
        <img className={styles.workbookLogo} src="/images/logo.png" alt="Runa Natura" />
        <p className={styles.workbookBrand}>Runa Lernwelt</p>
        <h1>Teilnahmebestätigung</h1>
        <p>{confirmation.is_workbook ? 'Arbeitsbuch' : 'Online-Kurs'}</p>
        <h2>{confirmation.course_title}</h2>
      </header>
      <dl className={styles.completionDetails}>
        <div><dt>Name</dt><dd>{confirmation.participant_name}</dd></div>
        <div><dt>Lektionen abgeschlossen</dt><dd>{confirmation.lesson_count} von {confirmation.lesson_count}</dd></div>
        <div><dt>Kursfassung</dt><dd>{confirmation.course_version}</dd></div>
        <div><dt>Ausgestellt am</dt><dd>{swissDate.format(new Date(confirmation.issued_at))}</dd></div>
        <div><dt>Dokumentnummer</dt><dd className={styles.materialText}>RN-{confirmation.id.toUpperCase()}</dd></div>
      </dl>
      <p>Runa Natura bestätigt den dokumentierten Abschluss der Lektionen dieses Lernangebots.</p>
    </article>
  </section>;
}
