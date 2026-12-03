import type { Metadata } from 'next';

import InsightTimerPlayer from '../../../../components/InsightTimerPlayer';
import { requireRunaMember } from '../../../../lib/runa-member';
import styles from '../../members.module.css';

export const metadata: Metadata = { title: 'Audiothek | RUNA NATURA', robots: { index: false, follow: false } };

const entries = [
  {
    title: 'Waldspaziergang (auf Schweizerdeutsch)',
    author: 'Andrea - Qihappy',
    description: 'Geführte Meditation mit einem gedanklichen Spaziergang durch den Wald.',
    widgetUrl: 'https://widgets.insighttimer.com/track/waldspaziergang-in-schweizerdeutsch?created_at=1796313198&track-event=false',
    sourceUrl: 'https://insighttimer.com/de/qihappy/gefuehrte-meditation/waldspaziergang-in-schweizerdeutsch'
  },
  {
    title: 'Achtsamkeit auf Schweizerdeutsch',
    author: 'Insight Timer Deutsch',
    description: 'Eine Playlist mit geführten Meditationen im Schweizer Dialekt.',
    widgetUrl: 'https://widgets.insighttimer.com/playlist/a3ElqiRfDtyqHC7QpOQo?created_at=1796311608&track-event=false',
    sourceUrl: 'https://insighttimer.com/playlists/a3ElqiRfDtyqHC7QpOQo'
  }
];

export default async function AudioLibraryPage() {
  await requireRunaMember();

  return (
    <section className={styles.members}>
      <a href="/mitglieder">Zum Mitgliederbereich</a>
      <h1>Audiothek</h1>
      <div className={styles.audioEntries}>
        {entries.map(entry => (
          <article className={styles.card} key={entry.title}>
            <h2>{entry.title}</h2>
            <p>{entry.author}</p>
            <p>{entry.description}</p>
            <InsightTimerPlayer title={entry.title} widgetUrl={entry.widgetUrl} sourceUrl={entry.sourceUrl} />
          </article>
        ))}
      </div>
    </section>
  );
}
