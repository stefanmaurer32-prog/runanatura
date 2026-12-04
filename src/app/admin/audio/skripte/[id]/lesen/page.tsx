import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { audioDurationLabel } from '../../../../../../lib/meditation-format';
import { isAudioUuid, listAudioCategories, requireAudioAdmin } from '../../../../../../lib/runa-audio';
import styles from '../../../../../mitglieder/members.module.css';
import DescriptionFields from '../../../DescriptionFields';
import MicrophoneRecorder from '../../../MicrophoneRecorder';
import { loadScript } from '../../script-database';
import { parseScript, scriptTiming } from '../../script-text';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Sprechansicht | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function ReadMeditationScriptPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAudioAdmin();
  const { id } = await params;
  if (!isAudioUuid(id)) notFound();
  const [script, categories] = await Promise.all([loadScript(admin, id), listAudioCategories(admin)]);
  if (!script) notFound();

  const timing = scriptTiming(script.body);
  return (
    <section className={styles.members}>
      <Link href={`/admin/audio/skripte/${id}`}>Zurück zum Textentwurf</Link>
      <h1>{script.title}</h1>
      <p>Geschätzte Dauer mit Pausen · {audioDurationLabel(timing.totalSeconds)}</p>
      <div className={styles.materialActions}>
        <a href="#microphone-heading">Zum Mikrofon</a>
        <a href={`/admin/audio/skripte/${id}/download`} download>Text herunterladen</a>
      </div>
      <div className={styles.scriptStudio}>
        <article className={styles.scriptReader} aria-label="Sprechtext" tabIndex={0}>
          {parseScript(script.body).map((line, index) => {
            if (line.type === 'pause') return <p className={styles.scriptPause} key={index}>Pause · {line.seconds} Sek.</p>;
            if (line.type === 'heading') return <h2 key={index}>{line.text}</h2>;
            return <p key={index}>{line.text}</p>;
          })}
        </article>
        <MicrophoneRecorder>
          <DescriptionFields entry={{ title: script.title, author: '', description: '', category_id: null }} categories={categories} />
        </MicrophoneRecorder>
      </div>
    </section>
  );
}
