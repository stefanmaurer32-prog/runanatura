import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { readProbeHistory, readProbeTemplate } from '../../../../../lib/email-transport-probe';
import { probeLogPath } from '../../../../../lib/email-transport-probe-labels';
import styles from '../../../../mitglieder/members.module.css';
import TransportProbe from './TransportProbe';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Versandprobe | RUNA NATURA', robots: { index: false, follow: false } };

export default async function TransportProbePage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { supabase }] = await Promise.all([params, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const [template, history] = await Promise.all([
    readProbeTemplate(supabase, id).catch(() => false as const),
    readProbeHistory(supabase, id).catch(() => null)
  ]);
  if (template === null) notFound();
  return (
    <section className={styles.members}>
      <Link href={`/admin/e-mail/${id}`}>Zurück zur Vorlage</Link>
      <h1>Versandprobe</h1>
      {!template ? <p role="alert">Die Vorlage konnte gerade nicht geladen werden.</p> : <>
        <h2>{template.draft.title}</h2>
        <p><Link href={`${probeLogPath}?vorlage=${id}`}>Alle Proben zu dieser Vorlage</Link></p>
        <p className={styles.notice}>Die Probe verwendet Beispieldaten und simuliert die Anbieterantwort innerhalb von Runa Natura.</p>
        <TransportProbe id={id} hasRelease={Boolean(template.released)} history={history} />
      </>}
    </section>
  );
}
