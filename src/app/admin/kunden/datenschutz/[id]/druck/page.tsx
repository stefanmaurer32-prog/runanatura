import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import PrintWorkbook from '../../../../../../components/PrintWorkbook';
import { loadApprovedPrivacyReport } from '../../approved-report';
import { path } from '../../fields';
import styles from './print.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Druckansicht Datenschutzbericht | RUNA NATURA',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
const swissDate = new Intl.DateTimeFormat('de-CH', { dateStyle: 'long', timeZone: 'Europe/Zurich' });

export default async function PrivacyPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const report = await loadApprovedPrivacyReport(id);
  if (!report) notFound();

  return <article className={styles.sheet}>
    <div className={styles.controls}>
      <Link href={`${path}?fall=${encodeURIComponent(id)}`}>Zurück zum Datenschutzfall</Link>
      <PrintWorkbook />
      <a href={`${path}/${encodeURIComponent(id)}/export?format=csv`}>CSV herunterladen</a>
      <a href={`${path}/${encodeURIComponent(id)}/export?format=json`}>JSON herunterladen</a>
    </div>
    <header className={styles.heading}>
      <p>Runa Natura</p>
      <h1>Datenschutzbericht</h1>
      <p>Vorgang {report.reference} · Revision {report.revision}</p>
      <p>Freigegeben am {swissDate.format(new Date(report.approvedAt))}</p>
    </header>
    <p className={styles.body}>{report.body}</p>
  </article>;
}
