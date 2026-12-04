import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAudioAdmin } from '../../../../../lib/runa-audio';
import styles from '../../../../mitglieder/members.module.css';
import ScriptEditor from '../ScriptEditor';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Neuer Meditationstext | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function NewMeditationScriptPage() {
  await requireAudioAdmin();
  return (
    <section className={styles.members}>
      <Link href="/admin/audio/skripte">Zu den Meditationstexten</Link>
      <h1>Neuer Textentwurf</h1>
      <ScriptEditor id={crypto.randomUUID()} revision={null}
        initialDraft={{ title: '', theme: 'natur', planned_minutes: 5, body: '' }} />
    </section>
  );
}
