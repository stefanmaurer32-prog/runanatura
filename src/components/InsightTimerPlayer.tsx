'use client';

import { useState } from 'react';

import styles from '../app/mitglieder/members.module.css';

export default function InsightTimerPlayer({
  title,
  widgetUrl,
  sourceUrl
}: {
  title: string;
  widgetUrl: string;
  sourceUrl: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const widgetType = new URL(widgetUrl).pathname.split('/')[1];
  const linkLabel = widgetType === 'track' ? 'Ganze Meditation bei Insight Timer öffnen'
    : widgetType === 'playlist' ? 'Playlist bei Insight Timer öffnen'
    : 'Inhalt bei Insight Timer öffnen';

  return (
    <div className={styles.audioPlayer}>
      {expanded ? (
        <iframe
          className={styles.insightFrame}
          src={widgetUrl}
          title={`Insight Timer · ${title}`}
          height={widgetType === 'track' ? 250 : 455}
          sandbox="allow-scripts allow-same-origin allow-popups"
          referrerPolicy="no-referrer"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          loading="lazy"
        />
      ) : (
        <button type="button" className={styles.secondary} onClick={() => setExpanded(true)}>
          Insight-Timer-Hörprobe laden
        </button>
      )}
      {sourceUrl && <a href={sourceUrl} target="_blank" rel="noopener noreferrer">{linkLabel}</a>}
    </div>
  );
}
