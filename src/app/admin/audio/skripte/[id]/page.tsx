import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isAudioUuid, requireAudioAdmin } from '../../../../../lib/runa-audio';
import styles from '../../../../mitglieder/members.module.css';
import ScriptEditor from '../ScriptEditor';
import { loadScript } from '../script-database';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Meditationstext bearbeiten | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function EditMeditationScriptPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ gespeichert?: string | string[] }>;
}) {
  const admin = await requireAudioAdmin();
  const [{ id }, { gespeichert }] = await Promise.all([params, searchParams]);
  if (!isAudioUuid(id)) notFound();
  const script = await loadScript(admin, id);
  if (!script) notFound();

  return (
    <section className={styles.members}>
      <Link href="/admin/audio/skripte">Zu den Meditationstexten</Link>
      <h1>Textentwurf bearbeiten</h1>
      {gespeichert === '1' && <p className={styles.notice} role="status">Der Textentwurf wurde gespeichert.</p>}
      <div className={styles.materialActions}>
        <Link href={`/admin/audio/skripte/${id}/lesen`}>Sprechansicht und Mikrofonaufnahme</Link>
        <a href={`/admin/audio/skripte/${id}/download`} download>Text herunterladen</a>
      </div>
      <ScriptEditor key={script.revision} id={id} revision={script.revision} initialDraft={script} />
    </section>
  );
}
