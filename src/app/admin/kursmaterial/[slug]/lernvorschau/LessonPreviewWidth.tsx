'use client';

import { useId, useState, type ReactNode } from 'react';
import styles from '../../../../mitglieder/members.module.css';

export default function LessonPreviewWidth({ children }: { children: ReactNode }) {
  const [narrow, setNarrow] = useState(false);
  const area = useId();

  return <>
    <div className={styles.materialActions} role="group" aria-label="Breite der Lektionsvorschau">
      <button type="button" className={styles.secondary} aria-controls={area} aria-pressed={!narrow}
        onClick={() => setNarrow(false)}>Verfügbare Breite</button>
      <button type="button" className={styles.secondary} aria-controls={area} aria-pressed={narrow}
        onClick={() => setNarrow(true)}>Schmale Vorschau</button>
    </div>
    <div className={styles.lessonPreviewFrame} data-narrow={narrow} id={area}>
      {children}
    </div>
  </>;
}
