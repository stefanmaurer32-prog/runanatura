import { readInsightEmbed, readInsightSource, type AudioEntry } from '../lib/runa-audio';
import styles from '../app/mitglieder/members.module.css';
import InsightTimerPlayer from './InsightTimerPlayer';

export default function AudioEntryPlayer({ entry, preview = false }: { entry: AudioEntry; preview?: boolean }) {
  if (entry.kind === 'insight') {
    const widget = readInsightEmbed(entry.widget_url);
    if (!widget) return <p>Die Hörprobe ist zurzeit nicht verfügbar.</p>;
    const { widgetUrl } = widget;
    return (
      <InsightTimerPlayer
        key={widgetUrl}
        title={entry.title}
        widgetUrl={widgetUrl}
        sourceUrl={readInsightSource(entry.source_url, widgetUrl) ?? readInsightSource(null, widgetUrl) ?? null}
      />
    );
  }
  if (!entry.uploaded_at) return null;

  return (
    <audio
      className={styles.audioPlayer}
      controls
      preload="none"
      aria-label={entry.title}
      src={`/mitglieder/audiothek/${entry.id}/audio${preview ? '?vorschau=1' : ''}`}
    />
  );
}
