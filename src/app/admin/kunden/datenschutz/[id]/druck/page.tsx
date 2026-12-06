import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import PrintWorkbook from '../../../../../../components/PrintWorkbook';
import { requireAdminSectionUser } from '../../../../../../lib/admin-section-user';
import { path, validId } from '../../fields';
import styles from './print.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Druckansicht Datenschutzbericht | RUNA NATURA',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
const swissDate = new Intl.DateTimeFormat('de-CH', { dateStyle: 'long', timeZone: 'Europe/Zurich' });

export default async function PrivacyPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireAdminSectionUser();
  const { id } = await params;
  if (!validId(id)) notFound();
  const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.currentLevel !== 'aal2') notFound();

  const { data: report, error } = await supabase.rpc('runa_approved_privacy_report_for_print', { p_case: id });
  if (error || !report || typeof report.body !== 'string') notFound();

  return <article className={styles.sheet}>
    <div className={styles.controls}>
      <Link href={`${path}?fall=${encodeURIComponent(id)}`}>Zurück zum Datenschutzfall</Link>
      <PrintWorkbook />
    </div>
    <header className={styles.heading}>
      <p>Runa Natura</p>
      <h1>Datenschutzbericht</h1>
      <p>Vorgang {report.reference} · Revision {report.revision}</p>
      <p>Freigegeben am {swissDate.format(new Date(report.approved_at))}</p>
    </header>
    <p className={styles.body}>{report.body}</p>
  </article>;
}
