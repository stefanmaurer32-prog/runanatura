import type { Metadata } from 'next';

import AudioEntryPlayer from '../../../../components/AudioEntryPlayer';
import { listAudioEntries } from '../../../../lib/runa-audio';
import { requireRunaMember } from '../../../../lib/runa-member';
import styles from '../../members.module.css';

export const metadata: Metadata = { title: 'Audiothek | RUNA NATURA', robots: { index: false, follow: false } };

export default async function AudioLibraryPage() {
  const member = await requireRunaMember();
  const entries = await listAudioEntries(member).catch(() => null);

  return (
    <section className={styles.members}>
      <a href="/mitglieder">Zum Mitgliederbereich</a>
      <h1>Audiothek</h1>
      {entries === null ? (
        <p role="alert">Die Audiothek konnte nicht geladen werden.</p>
      ) : entries.length === 0 ? (
        <p>Es sind noch keine Aufnahmen freigegeben.</p>
      ) : (
        <div className={styles.audioEntries}>
          {entries.map(entry => (
            <article className={styles.card} key={entry.id}>
              <h2>{entry.title}</h2>
              {entry.author && <p>{entry.author}</p>}
              {entry.description && <p>{entry.description}</p>}
              <AudioEntryPlayer entry={entry} />
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
